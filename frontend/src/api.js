export const API_BASE = "http://127.0.0.1:8000";
const TOKEN_KEY = "auth_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Shared fetch helper:
 * - Automatically attaches the Authorization: Bearer <token> header.
 * - On 401 Unauthorized (except login/register), clears the token and
 *   notifies the app to redirect to /login.
 */
export async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (
    response.status === 401 &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/register")
  ) {
    clearToken();
    window.dispatchEvent(new Event("auth-expired"));
  }

  return response;
}
