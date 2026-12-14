import { getToken } from "@/auth/tokenStorage";
import { ApiError, apiFetch, errorMessage } from "./client";

jest.mock("@/auth/tokenStorage", () => ({
  getToken: jest.fn(),
}));

const originalFetch = global.fetch;

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

describe("apiFetch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getToken as jest.Mock).mockResolvedValue("token-123");
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("adds the token and parses a successful response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ id: 1 }));

    await expect(apiFetch<{ id: number }>("/api/v1/me")).resolves.toEqual({
      id: 1,
    });

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/v1/me",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer token-123",
          Accept: "application/json",
          "Content-Type": "application/json",
        }),
      })
    );
  });

  it("omits auth for public requests", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ token: "new-token" }));

    await apiFetch("/api/v1/login", {
      method: "POST",
      auth: false,
    });

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/v1/login",
      expect.objectContaining({
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      })
    );

    expect(getToken).not.toHaveBeenCalled();
  });

  it("turns API errors into ApiError with validation details", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "validation_failed",
            message: "Validation failed.",
            details: {
              first_name: [
                {
                  type: "blank",
                  message: "First name can't be blank",
                },
              ],
            },
          },
        },
        422
      )
    );

    await expect(
      apiFetch("/api/v1/clients", { method: "POST" })
    ).rejects.toEqual(
      expect.objectContaining({
        status: 422,
        code: "validation_failed",
        message: "Validation failed.",
        details: {
          first_name: [
            {
              type: "blank",
              message: "First name can't be blank",
            },
          ],
        },
      })
    );
  });

  it("uses a fallback error when the server returns no JSON", async () => {
    global.fetch = jest.fn().mockImplementation(async () => {
      return new Response("", {
        status: 503,
        statusText: "Unavailable",
      });
    });

    await expect(apiFetch("/api/v1/dashboard")).rejects.toEqual(
      expect.objectContaining({
        status: 503,
        code: "request_failed",
        message: "Unavailable",
      })
    );

    await expect(apiFetch("/api/v1/dashboard")).rejects.toBeInstanceOf(
      ApiError
    );
  });

  it("normalizes flat Rack::Attack rate-limit responses", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: "too_many_requests",
          message: "You have exceeded the rate limit. Please try again later.",
          retry_after_seconds: 120,
        },
        429
      )
    );

    await expect(
      apiFetch("/api/v1/password_resets", {
        method: "POST",
        auth: false,
      })
    ).rejects.toEqual(
      expect.objectContaining({
        status: 429,
        code: "too_many_requests",
        message: "You have exceeded the rate limit. Please try again later.",
        retryAfterSeconds: 120,
      })
    );
  });

  it("reads the Retry-After header when the body has no retry interval", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: "too_many_requests",
          message: "Please try again later.",
        },
        429,
        { "Retry-After": "60" }
      )
    );

    await expect(
      apiFetch("/api/v1/login", {
        method: "POST",
        auth: false,
      })
    ).rejects.toEqual(
      expect.objectContaining({
        status: 429,
        retryAfterSeconds: 60,
      })
    );
  });

  it("prefers the retry interval in the response body", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: "too_many_requests",
          retry_after_seconds: 120,
        },
        429,
        { "Retry-After": "60" }
      )
    );

    await expect(apiFetch("/api/v1/login")).rejects.toEqual(
      expect.objectContaining({
        retryAfterSeconds: 120,
      })
    );
  });

  it("provides a meaningful fallback for an empty rate-limit response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response("", { status: 429 }));

    await expect(apiFetch("/api/v1/login")).rejects.toEqual(
      expect.objectContaining({
        status: 429,
        code: "too_many_requests",
        message: "Too many requests. Please try again later.",
        retryAfterSeconds: null,
      })
    );
  });

  it.each([-10, "invalid", ""])(
    "ignores an invalid retry interval: %s",
    async (retryAfter) => {
      global.fetch = jest.fn().mockResolvedValue(
        jsonResponse(
          {
            error: "too_many_requests",
            retry_after_seconds: retryAfter,
          },
          429
        )
      );

      await expect(apiFetch("/api/v1/login")).rejects.toEqual(
        expect.objectContaining({
          status: 429,
          retryAfterSeconds: null,
        })
      );
    }
  );

  it("preserves structured invitation delivery errors", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "invitation_delivery_failed",
            message: "We could not send the invitation. Please try again.",
          },
        },
        503
      )
    );

    await expect(
      apiFetch("/api/v1/user_invitations", {
        method: "POST",
      })
    ).rejects.toEqual(
      expect.objectContaining({
        status: 503,
        code: "invitation_delivery_failed",
        message: "We could not send the invitation. Please try again.",
        retryAfterSeconds: null,
      })
    );
  });

  it("normalizes string and typed validation details", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "validation_failed",
            message: "Validation failed.",
            details: {
              email: ["already has a pending invitation"],
              password: [
                {
                  type: "too_short",
                  message: "Password is too short",
                },
              ],
              first_name: "can't be blank",
              last_name: [
                {
                  message: "Last name can't be blank",
                },
              ],
            },
          },
        },
        422
      )
    );

    await expect(apiFetch("/api/v1/user_invitations")).rejects.toEqual(
      expect.objectContaining({
        details: {
          email: [
            {
              type: "invalid",
              message: "already has a pending invitation",
            },
          ],
          password: [
            {
              type: "too_short",
              message: "Password is too short",
            },
          ],
          first_name: [
            {
              type: "invalid",
              message: "can't be blank",
            },
          ],
          last_name: [
            {
              type: "invalid",
              message: "Last name can't be blank",
            },
          ],
        },
      })
    );
  });

  it("does not manually set Content-Type for FormData uploads", async () => {
    const body = new FormData();

    body.append("user[first_name]", "Jane");

    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ id: 1 }));

    await apiFetch("/api/v1/users/1", {
      method: "PATCH",
      body,
    });

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/v1/users/1",
      expect.objectContaining({
        method: "PATCH",
        body,
        headers: {
          Accept: "application/json",
          Authorization: "Bearer token-123",
        },
      })
    );
  });

  it("returns null for a successful empty response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      apiFetch("/api/v1/clients/1", {
        method: "DELETE",
      })
    ).resolves.toBeNull();
  });

  it("preserves existing ApiError constructor and errorMessage behavior", () => {
    const error = new ApiError(422, "validation_failed", "Validation failed.", {
      email: [
        {
          type: "taken",
          message: "Email has already been taken",
        },
      ],
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error.retryAfterSeconds).toBeNull();

    expect(errorMessage(error)).toBe("Email has already been taken");

    expect(errorMessage(new Error("Network unavailable"))).toBe(
      "Network unavailable"
    );

    expect(errorMessage(null, "Unable to save.")).toBe("Unable to save.");
  });
});
