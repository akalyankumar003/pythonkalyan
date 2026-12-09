//go:build windows

package main

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

func message(text string) {
	user32 := windows.NewLazySystemDLL("user32.dll")
	user32.NewProc("MessageBoxW").Call(0,
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(text))),
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr("ShopIntel"))), 0x10)
}

func main() {
	runtime.LockOSThread()
	selfTest := len(os.Args) > 1 && os.Args[1] == "--self-test"
	if err := run(selfTest); err != nil {
		log.Print(err)
		if !selfTest {
			message(err.Error())
		}
		os.Exit(1)
	}
}

func run(selfTest bool) (resultErr error) {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	root := filepath.Dir(exe)
	cache, err := os.UserCacheDir()
	if err != nil {
		return err
	}
	data := filepath.Join(cache, "ShopIntel")
	if selfTest {
		data, err = os.MkdirTemp("", "shopintel-selftest-")
		if err != nil {
			return err
		}
		defer os.RemoveAll(data)
	}
	if err = os.MkdirAll(data, 0700); err != nil {
		return err
	}
	logfile, err := os.OpenFile(filepath.Join(data, "desktop.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	defer func() {
		if resultErr != nil {
			log.Printf("Startup failed: %v", resultErr)
		}
		logfile.Close()
		if selfTest {
			if contents, err := os.ReadFile(filepath.Join(data, "desktop.log")); err == nil {
				os.WriteFile(filepath.Join(cache, "ShopIntel-diagnostics.log"), contents, 0600)
			}
		}
	}()
	log.SetOutput(logfile)
	log.Println("Starting ShopIntel desktop 1.1.0")

	digest := sha256.Sum256([]byte(strings.ToLower(data)))
	mutex, mutexErr := windows.CreateMutex(nil, false, windows.StringToUTF16Ptr(fmt.Sprintf("Local\\ShopIntel-%x", digest[:12])))
	if mutex != 0 {
		defer windows.CloseHandle(mutex)
	}
	if mutexErr == windows.ERROR_ALREADY_EXISTS {
		return fmt.Errorf("ShopIntel is already running. Switch to its open window before opening another copy.")
	}
	if mutexErr != nil {
		return fmt.Errorf("Cannot create application lock: %w", mutexErr)
	}

	if !selfTest {
		version, err := webviewloader.GetInstalledVersion()
		if err != nil || version == "" {
			return fmt.Errorf("Microsoft Edge WebView2 Runtime is required. Install the Evergreen x64 runtime from Microsoft's official website, then open ShopIntel.exe again.\n\nhttps://developer.microsoft.com/microsoft-edge/webview2/\n\nNo Python or Node.js installation is needed.")
		}
	}
	python := filepath.Join(root, "runtime", "python.exe")
	script := filepath.Join(root, "app", "desktop", "server.py")
	for _, path := range []string{python, script, filepath.Join(root, "app", "frontend", "dist", "index.html")} {
		if _, err := os.Stat(path); err != nil {
			return fmt.Errorf("An application file is missing: %s\nExtract the entire ZIP before running ShopIntel.exe.", path)
		}
	}
	random := make([]byte, 32)
	if _, err := rand.Read(random); err != nil {
		return err
	}
	token := hex.EncodeToString(random)
	ready := filepath.Join(data, "ready-"+token[:16]+".json")
	defer os.Remove(ready)
	cmd := exec.Command(python, "-u", script, "--data-dir", data, "--ready-file", ready)
	cmd.Dir = root
	cmd.Env = append(os.Environ(), "SHOPINTEL_SHUTDOWN_TOKEN="+token, "PYTHONUTF8=1")
	cmd.Stdout, cmd.Stderr = logfile, logfile
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}

	// Windows closes the child server even if the desktop process crashes.
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return err
	}
	defer windows.CloseHandle(job)
	limits := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{}
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	if _, err = windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits))); err != nil {
		return err
	}
	if err = cmd.Start(); err != nil {
		return fmt.Errorf("Cannot start bundled Python: %w", err)
	}
	defer cmd.Process.Kill()
	process, err := windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(cmd.Process.Pid))
	if err != nil {
		return err
	}
	err = windows.AssignProcessToJobObject(job, process)
	windows.CloseHandle(process)
	if err != nil {
		return fmt.Errorf("Cannot attach the local server to the application: %w", err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	client := &http.Client{Timeout: 2 * time.Second, Transport: &http.Transport{Proxy: nil}}
	base := ""
	for deadline := time.Now().Add(90 * time.Second); time.Now().Before(deadline); {
		select {
		case err := <-done:
			return fmt.Errorf("Local server stopped during startup (%v). See %s", err, filepath.Join(data, "desktop.log"))
		default:
		}
		var state struct {
			Port int `json:"port"`
		}
		if b, err := os.ReadFile(ready); err == nil && json.Unmarshal(b, &state) == nil && state.Port > 0 && state.Port < 65536 {
			candidate := fmt.Sprintf("http://127.0.0.1:%d", state.Port)
			if resp, err := client.Get(candidate + "/api/health"); err == nil {
				var health struct {
					Status string
					App    string
				}
				decodeErr := json.NewDecoder(resp.Body).Decode(&health)
				resp.Body.Close()
				if decodeErr == nil && resp.StatusCode == 200 && health.Status == "ok" && health.App == "ShopIntel" {
					base = candidate
					break
				}
			}
		}
		time.Sleep(150 * time.Millisecond)
	}
	if base == "" {
		return fmt.Errorf("ShopIntel took too long to start. See %s", filepath.Join(data, "desktop.log"))
	}
	defer func() {
		req, _ := http.NewRequest("POST", base+"/_desktop/shutdown", nil)
		req.Header.Set("X-ShopIntel-Desktop", token)
		if resp, err := client.Do(req); err == nil {
			resp.Body.Close()
		}
		select {
		case <-done:
		case <-time.After(5 * time.Second):
			cmd.Process.Kill()
		}
		log.Println("ShopIntel stopped")
	}()

	if selfTest {
		resp, err := client.Get(base + "/")
		if err != nil {
			return err
		}
		page, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode != 200 || !bytes.Contains(page, []byte("ShopIntel")) {
			return fmt.Errorf("Frontend self-test failed")
		}
		resp, err = client.Post(base+"/api/auth/login", "application/json", strings.NewReader(`{"username":"admin","password":"admin","role":"admin"}`))
		if err != nil {
			return err
		}
		resp.Body.Close()
		if resp.StatusCode != 200 {
			return fmt.Errorf("Admin login self-test failed: %d", resp.StatusCode)
		}
		log.Println("SELF-TEST PASSED: backend, frontend, database seed and admin login")
		return nil
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug: false, AutoFocus: true, DataPath: filepath.Join(data, "webview"),
		WindowOptions: webview2.WindowOptions{Title: "ShopIntel", Width: 1280, Height: 840, Center: true},
	})
	if w == nil {
		return fmt.Errorf("Could not create the desktop window. Check Microsoft Edge WebView2 Runtime and see %s", filepath.Join(data, "desktop.log"))
	}
	defer w.Destroy()
	w.SetSize(900, 650, webview2.HintMin)
	w.Navigate(base)
	w.Run()
	return nil
}
