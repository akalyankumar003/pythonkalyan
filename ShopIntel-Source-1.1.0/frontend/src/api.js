import { createContext, useContext } from "react";
export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
const formatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
export const money = (value) => formatter.format(Number(value) || 0);
export function notify(message, type = "success") {
  window.dispatchEvent(
    new CustomEvent("shopintel-toast", { detail: { message, type } }),
  );
}
async function request(path, options = {}) {
  const { body, headers: suppliedHeaders, ...rest } = options;
  const token = localStorage.getItem("shopintel_token");
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...suppliedHeaders,
  };
  let payload = body;
  if (body && !(body instanceof FormData) && typeof body !== "string") {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch("/api" + path, { ...rest, headers, body: payload });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Couldn’t connect to ShopIntel. Check that the app is running, then try again.",
    );
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      window.dispatchEvent(new Event("shopintel-auth-expired"));
    }
    const data = await response.json().catch(() => ({}));
    const detail = Array.isArray(data.detail)
      ? data.detail.map((item) => item.msg).join("; ")
      : data.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : response.status >= 500
          ? "Something went wrong while saving or loading this page. Please try again."
          : "This request couldn’t be completed. Check your details and try again.",
    );
  }
  return response;
}
export async function api(path, options = {}) {
  const response = await request(path, options);
  if (response.status === 204) return null;
  return response.json();
}
export async function download(path, filename) {
  const response = await request(path);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
