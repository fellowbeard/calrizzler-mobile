import { getToken } from "@/auth/tokenStorage";

// Set EXPO_PUBLIC_API_URL in .env.local (gitignored) to reach the API from a phone,
// e.g. EXPO_PUBLIC_API_URL=http://192.168.1.20:3000. Must be read with dot notation
// so Expo can inline it at build time.
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export type ValidationErrorDetail = {
  type: string;
  message: string;
};

export type ValidationDetails = Record<string, ValidationErrorDetail[]>;

export class ApiError extends Error {
  status: number;
  code: string;
  details?: ValidationDetails;
  retryAfterSeconds: number | null;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ValidationDetails,
    retryAfterSeconds: number | null = null
  ) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type ApiOptions = RequestInit & {
  auth?: boolean;
};

type ApiErrorResponse = {
  error?:
    | string
    | {
        code?: string;
        message?: string;
        details?: unknown;
      };
  message?: string;
  retry_after_seconds?: number | string | null;
};

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiOptions = {}
): Promise<T> {
  const { auth = true, headers, ...fetchOptions } = options;

  const token = auth ? await getToken() : null;
  const isFormData = fetchOptions.body instanceof FormData;

  const requestHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(!isFormData ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  if (isFormData) {
    delete requestHeaders["Content-Type"];
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...fetchOptions,
    headers: requestHeaders,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw buildApiError(response, data);
  }

  return data as T;
}

// Supports both structured Rails errors and flat Rack::Attack errors.
function buildApiError(
  response: Response,
  data: ApiErrorResponse | null
): ApiError {
  const error = data?.error;

  const structuredError =
    error !== null && typeof error === "object" ? error : undefined;

  const code =
    structuredError?.code ||
    (typeof error === "string" ? error : undefined) ||
    (response.status === 429 ? "too_many_requests" : "request_failed");

  const message =
    structuredError?.message ||
    data?.message ||
    (response.status === 429
      ? "Too many requests. Please try again later."
      : response.statusText || "Request failed.");

  const retryAfter =
    data?.retry_after_seconds ?? response.headers.get("Retry-After");

  const retryAfterSeconds = normalizeRetryAfter(retryAfter);

  return new ApiError(
    response.status,
    code,
    message,
    normalizeValidationDetails(structuredError?.details),
    retryAfterSeconds
  );
}

function normalizeRetryAfter(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  if (typeof value === "string" && !value.trim()) {
    return null;
  }

  const seconds = Number(value);

  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function normalizeValidationDetails(
  details: unknown
): ValidationDetails | undefined {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(details).map(([field, entries]) => {
      const errors = Array.isArray(entries) ? entries : [entries];

      return [
        field,
        errors.map((error): ValidationErrorDetail => {
          if (
            error &&
            typeof error === "object" &&
            typeof error.message === "string"
          ) {
            return {
              type:
                typeof error.type === "string" && error.type
                  ? error.type
                  : "invalid",
              message: error.message,
            };
          }

          return {
            type: "invalid",
            message: String(error),
          };
        }),
      ];
    })
  );
}

// A user-facing message for any thrown error.
// For validation failures, joins the individual field messages.
export function errorMessage(
  error: unknown,
  fallback = "Something went wrong."
) {
  if (error instanceof ApiError) {
    const fieldMessages = Object.values(error.details ?? {})
      .flat()
      .map((detail) => detail.message);

    return fieldMessages.join(", ") || error.message || fallback;
  }

  return error instanceof Error && error.message ? error.message : fallback;
}
