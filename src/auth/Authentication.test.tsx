import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";

import { ApiError, apiFetch } from "@/api/client";
import { useAuth } from "@/auth/useAuth";

import LoginScreen from "@/app/(auth)/index";
import ForgotPasswordScreen from "@/app/(auth)/forgot-password";
import ResetPasswordScreen from "@/app/(auth)/reset-password";
import AcceptInvitationScreen from "@/app/(auth)/accept-invitation";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("expo-router", () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
  },
  Redirect: () => null,
  useLocalSearchParams: jest.fn(),
}));

const mockedApiFetch = apiFetch as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;
const mockedSearchParams = useLocalSearchParams as jest.Mock;

const signIn = jest.fn();
const PASSWORD = "TestingPassword123!";

const RESET_MESSAGE =
  "If an account exists for that email, password reset instructions have been sent.";

type RenderedScreen = Awaited<ReturnType<typeof render>>;

type RenderedElement = ReturnType<RenderedScreen["getByRole"]>;

function deferredRequest() {
  let resolve!: (value: unknown) => void;

  const promise = new Promise<unknown>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

async function pressWithoutWaiting(element: RenderedElement) {
  let fiber = element.unstable_fiber;

  while (fiber) {
    const handler = fiber.memoizedProps?.onPress;

    if (typeof handler === "function") {
      await act(async () => {
        void handler();
      });

      return;
    }

    fiber = fiber.return;
  }

  throw new Error("Unable to locate the press handler.");
}

beforeEach(() => {
  jest.resetAllMocks();

  signIn.mockResolvedValue(undefined);

  mockedUseAuth.mockReturnValue({
    token: null,
    user: null,
    isLoading: false,
    signIn,
  });

  mockedSearchParams.mockReturnValue({
    token: "valid-token",
  });
});

describe("LoginScreen", () => {
  const EMAIL = "owner@example.com";

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(async () => {
    await cleanup();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  async function enterExistingEmail(screen: RenderedScreen, email = EMAIL) {
    await fireEvent.changeText(screen.getByLabelText("Email address"), email);

    await screen.findByLabelText("Password");
  }

  it("initially displays only the email field", async () => {
    const screen = await render(<LoginScreen />);

    expect(screen.getByLabelText("Email address")).toBeTruthy();
    expect(screen.queryByLabelText("Password")).toBeNull();

    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it.each(["", "invalid-email"])(
    "requires a valid email address: %j",
    async (email) => {
      const screen = await render(<LoginScreen />);

      await fireEvent.changeText(screen.getByLabelText("Email address"), email);

      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

      expect(
        screen.getByText("Please enter a valid email address.")
      ).toBeTruthy();

      expect(mockedApiFetch).not.toHaveBeenCalled();
    }
  );

  it("identifies an email after the 200ms debounce", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText("Email address"), EMAIL);

    await act(async () => {
      jest.advanceTimersByTime(199);
    });

    expect(mockedApiFetch).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });

    expect(mockedApiFetch).toHaveBeenCalledTimes(1);

    expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/auth/identify", {
      method: "POST",
      auth: false,
      body: JSON.stringify({
        email: EMAIL,
      }),
    });

    expect(screen.getByLabelText("Password")).toBeTruthy();
  });

  it("reveals the password field for an existing account", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    expect(screen.getByLabelText("Password")).toBeTruthy();

    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();

    expect(
      screen.getByRole("button", {
        name: "Forgot your password?",
      })
    ).toBeEnabled();

    expect(router.push).not.toHaveBeenCalled();
  });

  it("requires a password before authenticating", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(screen.getByText("Please enter your password.")).toBeTruthy();

    expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("normalizes email and supports legacy passwords", async () => {
    mockedApiFetch
      .mockResolvedValueOnce({
        next_step: "login",
      })
      .mockResolvedValueOnce({
        token: "session-token",
      });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen, " OWNER@example.com ");

    await fireEvent.changeText(
      screen.getByLabelText("Password"),
      "legacy-password"
    );

    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(mockedApiFetch).toHaveBeenNthCalledWith(1, "/api/v1/auth/identify", {
      method: "POST",
      auth: false,
      body: JSON.stringify({
        email: EMAIL,
      }),
    });

    expect(mockedApiFetch).toHaveBeenNthCalledWith(2, "/api/v1/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify({
        email: EMAIL,
        password: "legacy-password",
      }),
    });

    expect(signIn).toHaveBeenCalledWith("session-token");
  });

  it("displays authentication errors and allows retrying", async () => {
    mockedApiFetch
      .mockResolvedValueOnce({
        next_step: "login",
      })
      .mockRejectedValueOnce(
        new ApiError(401, "invalid_credentials", "Invalid email or password.")
      )
      .mockResolvedValueOnce({
        token: "session-token",
      });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);

    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(screen.getByText("Invalid email or password.")).toBeTruthy();

    expect(signIn).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

    expect(mockedApiFetch).toHaveBeenCalledTimes(3);
    expect(signIn).toHaveBeenCalledWith("session-token");
  });

  it("disables inputs and prevents repeated login submissions", async () => {
    const request = deferredRequest();

    mockedApiFetch
      .mockResolvedValueOnce({
        next_step: "login",
      })
      .mockReturnValueOnce(request.promise);

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);

    try {
      await pressWithoutWaiting(screen.getByRole("button", { name: "Log in" }));

      const button = screen.getByRole("button", {
        name: "Logging in...",
      });

      expect(button).toBeDisabled();

      expect(screen.getByLabelText("Email address").props.editable).toBe(false);

      expect(screen.getByLabelText("Password").props.editable).toBe(false);

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => {
        request.resolve({
          token: "session-token",
        });
      });
    }

    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it("allows toggling password visibility", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Show password",
      })
    );

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Hide password",
      })
    );

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });

  it("clears the password when the email changes", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    await fireEvent.changeText(screen.getByLabelText("Password"), PASSWORD);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Show password",
      })
    );

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "another@example.com"
    );

    expect(screen.queryByLabelText("Password")).toBeNull();

    const passwordInput = await screen.findByLabelText("Password");

    expect(passwordInput.props.value).toBe("");
    expect(passwordInput.props.secureTextEntry).toBe(true);
  });

  it("waits for Continue before navigating to registration", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "register",
    });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      " NEW@example.com "
    );

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    });

    expect(router.push).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Password")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/register",
      params: {
        email: "new@example.com",
      },
    });

    expect(mockedApiFetch).toHaveBeenCalledTimes(1);
  });

  it("supports Continue before the automatic lookup starts", async () => {
    const request = deferredRequest();

    mockedApiFetch.mockReturnValue(request.promise);

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "new@example.com"
    );

    expect(mockedApiFetch).not.toHaveBeenCalled();

    try {
      await pressWithoutWaiting(
        screen.getByRole("button", { name: "Continue" })
      );

      await act(async () => {
        jest.advanceTimersByTime(200);
      });

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
      expect(router.push).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        request.resolve({
          next_step: "register",
        });
      });
    }

    expect(router.push).toHaveBeenCalledTimes(1);

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/register",
      params: {
        email: "new@example.com",
      },
    });
  });

  it("displays pending invitation instructions", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "invitation",
    });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "invited@example.com"
    );

    expect(await screen.findByText("You've been invited!")).toBeTruthy();

    expect(screen.queryByLabelText("Password")).toBeNull();

    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();

    expect(router.push).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("displays identification errors and allows retrying", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        next_step: "login",
      });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText("Email address"), EMAIL);

    expect(await screen.findByText("Network unavailable")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByLabelText("Password")).toBeTruthy();

    expect(screen.queryByText("Network unavailable")).toBeNull();

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });

  it("ignores a stale identification response", async () => {
    const firstRequest = deferredRequest();

    mockedApiFetch
      .mockReturnValueOnce(firstRequest.promise)
      .mockResolvedValueOnce({
        next_step: "register",
      });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText("Email address"), EMAIL);

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    });

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "new@example.com"
    );

    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      firstRequest.resolve({
        next_step: "login",
      });
    });

    expect(screen.queryByLabelText("Password")).toBeNull();

    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();

    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/register",
      params: {
        email: "new@example.com",
      },
    });
  });

  it("prevents duplicate identification requests while checking", async () => {
    const request = deferredRequest();

    mockedApiFetch.mockReturnValue(request.promise);

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByLabelText("Email address"), EMAIL);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    });

    try {
      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        request.resolve({
          next_step: "login",
        });
      });
    }

    expect(await screen.findByLabelText("Password")).toBeTruthy();
  });

  it("navigates to password recovery", async () => {
    mockedApiFetch.mockResolvedValue({
      next_step: "login",
    });

    const screen = await render(<LoginScreen />);

    await enterExistingEmail(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Forgot your password?",
      })
    );

    expect(router.push).toHaveBeenCalledWith("/forgot-password");
  });
});

describe("ForgotPasswordScreen", () => {
  it("requires an email address", async () => {
    const screen = await render(<ForgotPasswordScreen />);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Send Reset Instructions",
      })
    );

    expect(screen.getByText("Please enter your email address.")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it.each(["owner@example.com", "unknown@example.com"])(
    "displays the generic reset response for %s",
    async (email) => {
      mockedApiFetch.mockResolvedValue({
        message: RESET_MESSAGE,
      });

      const screen = await render(<ForgotPasswordScreen />);

      await fireEvent.changeText(screen.getByLabelText("Email"), ` ${email} `);

      await fireEvent.press(
        screen.getByRole("button", {
          name: "Send Reset Instructions",
        })
      );

      expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/password_resets", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          email,
        }),
      });

      expect(screen.getByText(RESET_MESSAGE)).toBeTruthy();
    }
  );

  it("displays rate-limit errors and restores the form", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(
        429,
        "too_many_requests",
        "Please try again later.",
        undefined,
        60
      )
    );

    const screen = await render(<ForgotPasswordScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "owner@example.com"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Send Reset Instructions",
      })
    );

    expect(screen.getByText("Please try again later.")).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Send Reset Instructions",
      })
    ).toBeEnabled();
  });

  it("prevents duplicate reset requests while sending", async () => {
    const request = deferredRequest();

    mockedApiFetch.mockReturnValue(request.promise);

    const screen = await render(<ForgotPasswordScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "owner@example.com"
    );

    try {
      await pressWithoutWaiting(
        screen.getByRole("button", {
          name: "Send Reset Instructions",
        })
      );

      const button = screen.getByRole("button", {
        name: "Sending...",
      });

      expect(button).toBeDisabled();

      expect(screen.getByLabelText("Email").props.editable).toBe(false);

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        request.resolve({
          message: RESET_MESSAGE,
        });
      });
    }

    expect(screen.getByText(RESET_MESSAGE)).toBeTruthy();
  });
});

describe("ResetPasswordScreen", () => {
  async function fillPasswords(
    screen: RenderedScreen,
    password = PASSWORD,
    confirmation = password
  ) {
    await fireEvent.changeText(screen.getByLabelText("New Password"), password);

    await fireEvent.changeText(
      screen.getByLabelText("Confirm New Password"),
      confirmation
    );
  }

  it.each([undefined, "", ["first-token", "second-token"]])(
    "rejects a missing or malformed token: %j",
    async (token) => {
      mockedSearchParams.mockReturnValue({
        token,
      });

      const screen = await render(<ResetPasswordScreen />);

      expect(
        screen.getByText("Invalid or missing password reset link.")
      ).toBeTruthy();

      expect(screen.queryByLabelText("New Password")).toBeNull();

      await fireEvent.press(
        screen.getByRole("button", {
          name: "Request a New Reset Link",
        })
      );

      expect(router.replace).toHaveBeenCalledWith("/forgot-password");

      expect(mockedApiFetch).not.toHaveBeenCalled();
    }
  );

  it("requires both password fields", async () => {
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(
      screen.getByText("Please enter and confirm your new password.")
    ).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than 15 characters", async () => {
    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen, "12345678901234");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(
      screen.getAllByText("Password must be at least 15 characters.")
    ).toHaveLength(2);

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords", async () => {
    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen, PASSWORD, "DifferentPassword123!");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(screen.getByText("Passwords do not match.")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("resets the password and removes the completed form", async () => {
    mockedApiFetch.mockResolvedValue({
      message: "Password has been reset successfully.",
    });

    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledWith(
      "/api/v1/password_resets/confirm",
      {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          token: "valid-token",
          password: PASSWORD,
          password_confirmation: PASSWORD,
        }),
      }
    );

    expect(
      screen.getByText("Password has been reset successfully.")
    ).toBeTruthy();

    expect(screen.queryByLabelText("New Password")).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Back to Login",
      })
    );

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("removes the form when the token is invalid or consumed", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(
        422,
        "invalid_token",
        "Invalid or expired password reset token."
      )
    );

    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(
      screen.getByText("Invalid or expired password reset token.")
    ).toBeTruthy();

    expect(screen.queryByLabelText("New Password")).toBeNull();

    expect(
      screen.getByRole("button", {
        name: "Request a New Reset Link",
      })
    ).toBeEnabled();
  });

  it("allows retrying after a recoverable server error", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        message: "Password has been reset successfully.",
      });

    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(screen.getByText("Network unavailable")).toBeTruthy();

    expect(screen.getByLabelText("New Password").props.value).toBe(PASSWORD);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Reset Password",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(
      screen.getByText("Password has been reset successfully.")
    ).toBeTruthy();
  });

  it("prevents duplicate password reset submissions", async () => {
    const request = deferredRequest();

    mockedApiFetch.mockReturnValue(request.promise);

    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen);

    try {
      await pressWithoutWaiting(
        screen.getByRole("button", {
          name: "Reset Password",
        })
      );

      const button = screen.getByRole("button", {
        name: "Resetting...",
      });

      expect(button).toBeDisabled();

      expect(screen.getByLabelText("New Password").props.editable).toBe(false);

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        request.resolve({
          message: "Password has been reset successfully.",
        });
      });
    }

    expect(
      screen.getByText("Password has been reset successfully.")
    ).toBeTruthy();
  });

  it("clears stale form state when a different token is opened", async () => {
    const screen = await render(<ResetPasswordScreen />);

    await fillPasswords(screen);

    mockedSearchParams.mockReturnValue({
      token: "another-token",
    });

    await screen.rerender(<ResetPasswordScreen />);

    expect(screen.getByLabelText("New Password").props.value).toBe("");

    expect(screen.getByLabelText("Confirm New Password").props.value).toBe("");
  });
});

describe("AcceptInvitationScreen", () => {
  async function fillInvitation(
    screen: RenderedScreen,
    values: {
      firstName?: string;
      lastName?: string;
      password?: string;
      confirmation?: string;
    } = {}
  ) {
    const password = values.password ?? PASSWORD;

    await fireEvent.changeText(
      screen.getByLabelText("First Name"),
      values.firstName ?? " Jane "
    );

    await fireEvent.changeText(
      screen.getByLabelText("Last Name"),
      values.lastName ?? " Doe "
    );

    await fireEvent.changeText(screen.getByLabelText("Password"), password);

    await fireEvent.changeText(
      screen.getByLabelText("Confirm Password"),
      values.confirmation ?? password
    );
  }

  it.each([undefined, "", ["first-token", "second-token"]])(
    "rejects a missing or malformed invitation: %j",
    async (token) => {
      mockedSearchParams.mockReturnValue({
        token,
      });

      const screen = await render(<AcceptInvitationScreen />);

      expect(screen.getByText("Invalid Invitation")).toBeTruthy();

      expect(screen.queryByLabelText("Password")).toBeNull();

      expect(mockedApiFetch).not.toHaveBeenCalled();
    }
  );

  it.each([
    [{ firstName: "" }, "Please enter your first name."],
    [{ lastName: "" }, "Please enter your last name."],
    [{ confirmation: "DifferentPassword123!" }, "Passwords do not match."],
  ] as const)("validates invitation fields: %j", async (values, message) => {
    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen, values);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(screen.getByText(message)).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects passwords shorter than 15 characters", async () => {
    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen, {
      password: "12345678901234",
    });

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(
      screen.getAllByText("Password must be at least 15 characters.")
    ).toHaveLength(2);

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("accepts an invitation without automatically signing in", async () => {
    mockedApiFetch.mockResolvedValue({
      id: 2,
    });

    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledWith(
      "/api/v1/user_invitations/accept",
      {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          token: "valid-token",
          user: {
            first_name: "Jane",
            last_name: "Doe",
            password: PASSWORD,
            password_confirmation: PASSWORD,
          },
        }),
      }
    );

    expect(
      screen.getByText("Your account has been created successfully.")
    ).toBeTruthy();

    expect(screen.queryByLabelText("Password")).toBeNull();

    expect(signIn).not.toHaveBeenCalled();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Log In",
      })
    );

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("removes the form after an invalid invitation response", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(
        422,
        "invalid_invitation",
        "Invitation has expired or has already been accepted."
      )
    );

    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(screen.getByText("Invalid Invitation")).toBeTruthy();

    expect(
      screen.getByText("Invitation has expired or has already been accepted.")
    ).toBeTruthy();

    expect(screen.queryByLabelText("Password")).toBeNull();
  });

  it("allows retrying after a recoverable invitation error", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        id: 2,
      });

    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(screen.getByText("Network unavailable")).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Accept Invitation",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(
      screen.getByText("Your account has been created successfully.")
    ).toBeTruthy();
  });

  it("prevents duplicate invitation acceptance submissions", async () => {
    const request = deferredRequest();

    mockedApiFetch.mockReturnValue(request.promise);

    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen);

    try {
      await pressWithoutWaiting(
        screen.getByRole("button", {
          name: "Accept Invitation",
        })
      );

      const button = screen.getByRole("button", {
        name: "Creating Account...",
      });

      expect(button).toBeDisabled();

      expect(screen.getByLabelText("First Name").props.editable).toBe(false);

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        request.resolve({
          id: 2,
        });
      });
    }

    expect(
      screen.getByText("Your account has been created successfully.")
    ).toBeTruthy();
  });

  it("renders invitation acceptance during session restoration", async () => {
    mockedUseAuth.mockReturnValue({
      token: "existing-session",
      isLoading: true,
      signIn,
    });

    const screen = await render(<AcceptInvitationScreen />);

    expect(screen.getByLabelText("First Name")).toBeTruthy();

    expect(screen.getByLabelText("Password")).toBeTruthy();
  });

  it("clears stale invitation state when a different token is opened", async () => {
    const screen = await render(<AcceptInvitationScreen />);

    await fillInvitation(screen);

    mockedSearchParams.mockReturnValue({
      token: "another-invitation",
    });

    await screen.rerender(<AcceptInvitationScreen />);

    await waitFor(() => {
      expect(screen.getByLabelText("First Name").props.value).toBe("");

      expect(screen.getByLabelText("Password").props.value).toBe("");
    });
  });
});
