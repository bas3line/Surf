import axios from "axios";

// Helper to get CSRF token from cookie
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/csrf_token=([^;]+)/);
  return match?.[1] ?? null;
}

export const apiClient = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_BACKEND_URL}/api`,
  headers: {},
  withCredentials: true,
});

// Add CSRF token to all mutating requests
apiClient.interceptors.request.use((config) => {
  const method = config.method?.toUpperCase();
  
  // Add CSRF token for POST, PUT, PATCH, DELETE requests
  if (method && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      config.headers["x-csrf-token"] = csrfToken;
    }
  }
  
  return config;
});
