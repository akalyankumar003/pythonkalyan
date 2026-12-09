"""Exercise the desktop server with a disposable user-data folder (no UI required)."""
import json
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request


class DesktopStartupTests(unittest.TestCase):
    def test_first_run_restart_and_private_shutdown(self):
        script = Path(__file__).with_name('server.py')
        with tempfile.TemporaryDirectory(prefix='ShopIntel desktop ü ') as directory:
            data = Path(directory)
            token = secrets.token_hex(32)
            secret = None
            for run in range(2):
                ready = data / 'ready.json'
                env = dict(os.environ, SHOPINTEL_SHUTDOWN_TOKEN=token)
                with (data / 'test.log').open('ab') as log:
                    proc = subprocess.Popen([sys.executable, str(script), '--data-dir', str(data), '--ready-file', str(ready)], env=env, stdout=log, stderr=log)
                    try:
                        deadline = time.monotonic() + 60
                        while time.monotonic() < deadline:
                            self.assertIsNone(proc.poll(), (data/'test.log').read_text())
                            try:
                                port = json.loads(ready.read_text())['port']
                                base = f'http://127.0.0.1:{port}'
                                with urllib.request.urlopen(base+'/api/health', timeout=1) as r:
                                    self.assertEqual(json.load(r)['app'], 'ShopIntel')
                                break
                            except (OSError, ValueError):
                                time.sleep(0.1)
                        else:
                            self.fail('Desktop server did not become ready')
                        with urllib.request.urlopen(base+'/') as response:
                            self.assertIn(b'ShopIntel', response.read())
                        with urllib.request.urlopen(base+'/api/products') as response:
                            self.assertEqual(response.status, 200)
                        login = urllib.request.Request(base+'/api/auth/login', data=b'{"username":"admin","password":"admin","role":"admin"}', headers={'Content-Type':'application/json'})
                        with urllib.request.urlopen(login) as response:
                            self.assertTrue(json.load(response)['token'])
                        self.assertTrue((data/'uploads').is_dir())
                        current_secret = (data/'jwt-secret.txt').read_text()
                        if run == 0:
                            secret = current_secret
                            with sqlite3.connect(data/'shopintel.db') as db:
                                db.execute('CREATE TABLE desktop_persistence_probe (value TEXT)')
                                db.execute("INSERT INTO desktop_persistence_probe VALUES ('preserved')")
                        else:
                            self.assertEqual(secret, current_secret)
                            with sqlite3.connect(data/'shopintel.db') as db:
                                self.assertEqual(db.execute('SELECT value FROM desktop_persistence_probe').fetchone()[0], 'preserved')
                        with self.assertRaises(urllib.error.HTTPError) as denied:
                            urllib.request.urlopen(urllib.request.Request(base+'/_desktop/shutdown', data=b''))
                        self.assertEqual(denied.exception.code, 403)
                        stop = urllib.request.Request(base+'/_desktop/shutdown', data=b'', headers={'X-ShopIntel-Desktop':token})
                        with urllib.request.urlopen(stop) as response:
                            self.assertTrue(json.load(response)['stopping'])
                        self.assertEqual(proc.wait(timeout=10), 0)
                        self.assertFalse(ready.exists())
                    finally:
                        if proc.poll() is None:
                            proc.kill()
                        proc.wait()


if __name__ == '__main__':
    unittest.main()
