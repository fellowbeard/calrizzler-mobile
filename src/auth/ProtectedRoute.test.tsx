import { fireEvent, render } from "@testing-library/react-native";

import { Text } from "react-native";
import { Redirect, router } from "expo-router";

import { useAuth } from "@/auth/useAuth";
import { ProtectedRoute } from "./ProtectedRoute";

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("expo-router", () => ({
  Redirect: jest.fn(() => null),
  router: {
    replace: jest.fn(),
  },
}));

const mockedUseAuth = useAuth as jest.Mock;
const mockedRedirect = Redirect as jest.Mock;

const retrySession = jest.fn();
const signOut = jest.fn();

const USER = {
  id: 1,
  account_id: 1,
  role: "owner",
};

const ACCOUNT = {
  id: 1,
  onboarding_required: false,
};

function renderProtectedRoute() {
  return render(
    <ProtectedRoute>
      <Text>Protected Content</Text>
    </ProtectedRoute>
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockedRedirect.mockReturnValue(null);

    retrySession.mockResolvedValue(undefined);
    signOut.mockResolvedValue(undefined);

    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: USER,
      account: ACCOUNT,
      isLoading: false,
      sessionError: "",
      retrySession,
      signOut,
    });
  });

  it("waits for session restoration", async () => {
    mockedUseAuth.mockReturnValue({
      isLoading: true,
    });

    const screen = await renderProtectedRoute();

    expect(screen.getByText("Checking login...")).toBeTruthy();

    expect(screen.queryByText("Protected Content")).toBeNull();
  });

  it("redirects logged-out users to login", async () => {
    mockedUseAuth.mockReturnValue({
      token: null,
      isLoading: false,
    });

    const screen = await renderProtectedRoute();

    expect(mockedRedirect.mock.calls[0][0]).toEqual(
      expect.objectContaining({ href: "/" })
    );

    expect(screen.queryByText("Protected Content")).toBeNull();
  });

  it("redirects owners with incomplete onboarding", async () => {
    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: USER,
      account: {
        ...ACCOUNT,
        onboarding_required: true,
      },
      isLoading: false,
    });

    const screen = await renderProtectedRoute();

    expect(mockedRedirect.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        href: "/onboarding",
      })
    );

    expect(screen.queryByText("Protected Content")).toBeNull();
  });

  it("allows owners with completed onboarding", async () => {
    const screen = await renderProtectedRoute();

    expect(screen.getByText("Protected Content")).toBeTruthy();

    expect(mockedRedirect).not.toHaveBeenCalled();
  });

  it("allows staff without requiring owner onboarding", async () => {
    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: {
        ...USER,
        role: "staff",
      },
      account: {
        ...ACCOUNT,
        onboarding_required: true,
      },
      isLoading: false,
    });

    const screen = await renderProtectedRoute();

    expect(screen.getByText("Protected Content")).toBeTruthy();

    expect(mockedRedirect).not.toHaveBeenCalled();
  });

  it("blocks access when the account cannot be verified", async () => {
    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: USER,
      account: {
        ...ACCOUNT,
        id: 2,
      },
      isLoading: false,
      retrySession,
      signOut,
    });

    const screen = await renderProtectedRoute();

    expect(screen.getByText("Unable to load your business.")).toBeTruthy();

    expect(screen.queryByText("Protected Content")).toBeNull();
  });

  it("allows retrying a failed session restoration", async () => {
    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: null,
      account: null,
      isLoading: false,
      sessionError: "Network unavailable",
      retrySession,
      signOut,
    });

    const screen = await renderProtectedRoute();

    expect(screen.getByText("Network unavailable")).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Try Again",
      })
    );

    expect(retrySession).toHaveBeenCalledTimes(1);
  });

  it("allows logging out from session recovery", async () => {
    mockedUseAuth.mockReturnValue({
      token: "session-token",
      user: null,
      account: null,
      isLoading: false,
      retrySession,
      signOut,
    });

    const screen = await renderProtectedRoute();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Log Out",
      })
    );

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/");
  });
});
