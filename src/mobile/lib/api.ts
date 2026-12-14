import { secretGet, secretSet, secretDelete } from "./vault";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:4000";
let accessToken = "";
let refreshing: Promise<void> | null = null;
export async function setSession(data: {
  accessToken: string;
  refreshToken: string;
  user: { id: string };
}) {
  accessToken = data.accessToken;
  await secretSet("refresh", data.refreshToken);
  await secretSet("owner", data.user.id);
}
export async function clearSession() {
  accessToken = "";
  await secretDelete("refresh");
  await secretDelete("owner");
}
export async function api<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    anonymous?: boolean;
    retry?: boolean;
  } = {},
): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    response = await fetch(API_URL + path, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(!options.anonymous && accessToken
          ? { Authorization: "Bearer " + accessToken }
          : {}),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch (error) {
    if (__DEV__) console.warn("SafeEat API request failed:", error);
    throw new ApiError(
      "Cannot reach SafeEat. Check your connection or continue offline.",
      0,
      "offline",
    );
  } finally {
    clearTimeout(timeout);
  }
  if (
    response.status === 401 &&
    !options.anonymous &&
    options.retry !== false
  ) {
    if (!refreshing)
      refreshing = (async () => {
        const token = await secretGet("refresh");
        if (!token)
          throw new ApiError(
            "Sign in to use online features.",
            401,
            "session_expired",
          );
        const data = await api("/auth/refresh", {
          method: "POST",
          body: { refreshToken: token },
          anonymous: true,
        });
        await setSession(data);
      })().finally(() => {
        refreshing = null;
      });
    await refreshing;
    return api(path, { ...options, retry: false });
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(
      data?.error?.message ?? "Request failed. Try again.",
      response.status,
      data?.error?.code ?? "request_failed",
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
