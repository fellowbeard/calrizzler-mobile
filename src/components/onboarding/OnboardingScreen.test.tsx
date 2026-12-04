import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { router } from "expo-router";

import { apiFetch, ApiError } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import OnboardingScreen from "@/app/onboarding";

type MockChildProps = {
  onComplete: () => Promise<void>;
  isAdvancing: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

function mockRenderChild(label: string, props: MockChildProps) {
  const { Button, Text, View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return (
    <View>
      <Text>{label}</Text>

      <Button
        title="Start Child Save"
        onPress={() => {
          mockSaveResults.push(props.onSaveStart?.());
        }}
      />

      <Button title="Finish Child Save" onPress={() => props.onSaveEnd?.()} />

      <Button
        title="Save and Continue"
        onPress={async () => {
          if (props.onSaveStart && !props.onSaveStart()) return;

          try {
            await props.onComplete();
          } finally {
            props.onSaveEnd?.();
          }
        }}
        disabled={props.isAdvancing}
      />
    </View>
  );
}

const mockSaveResults: (boolean | undefined)[] = [];

jest.mock("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } =
      jest.requireActual<typeof import("react-native")>("react-native");

    return <Text>{`Redirect: ${href}`}</Text>;
  },
  router: {
    replace: jest.fn(),
  },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView:
    jest.requireActual<typeof import("react-native")>("react-native").View,
}));

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/settings/BusinessInformation", () => ({
  __esModule: true,
  default: (props: MockChildProps) =>
    mockRenderChild("Business Information Form", props),
}));

jest.mock("@/components/settings/BusinessHours", () => ({
  __esModule: true,
  default: (props: MockChildProps) =>
    mockRenderChild("Business Hours Form", props),
}));

jest.mock("@/components/onboarding/OnboardingSpaces", () => ({
  OnboardingSpaces: (props: MockChildProps) =>
    mockRenderChild("Spaces Form", props),
}));

jest.mock("@/components/onboarding/OnboardingServices", () => ({
  OnboardingServices: (props: MockChildProps) =>
    mockRenderChild("Services Form", props),
}));

jest.mock("@/components/onboarding/OnboardingInviteTeam", () => ({
  OnboardingInviteTeam: (props: MockChildProps) =>
    mockRenderChild("Invite Team Form", props),
}));

const mockedApiFetch = apiFetch as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;

function buildAccount(step: number | null = 0) {
  return {
    id: 1,
    business_name: "Test Business",
    timezone: "America/Chicago",
    resources: [],
    onboarding_step: step,
    onboarding_required: step !== null,
  };
}

function buildAuth() {
  return {
    token: "test-token",
    user: {
      id: 1,
      account_id: 1,
      first_name: "Jane",
      role: "owner",
    },
    account: buildAccount(),
    isLoading: false,
    sessionError: "",
    retrySession: jest.fn().mockResolvedValue(undefined),
    updateAccount: jest.fn(),
    signOut: jest.fn().mockResolvedValue(undefined),
  };
}

describe("OnboardingScreen", () => {
  let auth: ReturnType<typeof buildAuth>;

  beforeEach(() => {
    jest.resetAllMocks();

    mockSaveResults.length = 0;

    auth = buildAuth();

    mockedUseAuth.mockImplementation(() => auth);
  });

  it("displays the welcome screen for a new account", async () => {
    const { getByText, getByRole } = await render(<OnboardingScreen />);

    expect(getByText("Welcome to Calrizzler, Jane!")).toBeTruthy();

    expect(getByText("Step 1 of 7")).toBeTruthy();

    expect(getByRole("button", { name: "Let's Get Started" })).toBeEnabled();
  });

  it.each([
    [1, "Business Information Form"],
    [2, "Business Hours Form"],
    [3, "Spaces Form"],
    [4, "Services Form"],
    [5, "Invite Team Form"],
  ])("resumes persisted onboarding step %i", async (step, formText) => {
    auth.account = buildAccount(step);

    const { getByText } = await render(<OnboardingScreen />);

    expect(getByText(`Step ${step + 1} of 7`)).toBeTruthy();

    expect(getByText(formText)).toBeTruthy();
  });

  it("advances using the current persisted step", async () => {
    const updatedAccount = buildAccount(1);

    mockedApiFetch.mockResolvedValue(updatedAccount);

    const { getByRole, getByText, rerender } = await render(
      <OnboardingScreen />
    );

    await fireEvent.press(getByRole("button", { name: "Let's Get Started" }));

    expect(mockedApiFetch).toHaveBeenCalledWith(
      "/api/v1/account/advance_onboarding",
      {
        method: "PATCH",
        body: JSON.stringify({
          current_step: 0,
        }),
      }
    );

    expect(auth.updateAccount).toHaveBeenCalledWith(updatedAccount);

    auth.account = updatedAccount;

    await rerender(<OnboardingScreen />);

    expect(getByText("Step 2 of 7")).toBeTruthy();

    expect(getByText("Business Information Form")).toBeTruthy();
  });

  it("allows retrying after an advancement failure", async () => {
    const updatedAccount = buildAccount(1);

    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(updatedAccount);

    const { getByRole, getByText, queryByText } = await render(
      <OnboardingScreen />
    );

    await fireEvent.press(getByRole("button", { name: "Let's Get Started" }));

    expect(getByText("Network request failed")).toBeTruthy();

    expect(getByText("Step 1 of 7")).toBeTruthy();

    expect(auth.updateAccount).not.toHaveBeenCalled();

    await fireEvent.press(getByRole("button", { name: "Retry Continue" }));

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(auth.updateAccount).toHaveBeenCalledWith(updatedAccount);

    expect(queryByText("Network request failed")).toBeNull();
  });

  it("refreshes persisted progress after a step mismatch", async () => {
    const updatedAccount = buildAccount(2);

    mockedApiFetch
      .mockRejectedValueOnce(
        new ApiError(
          409,
          "onboarding_step_mismatch",
          "Onboarding step has changed."
        )
      )
      .mockResolvedValueOnce(updatedAccount);

    const { getByRole, getByText, rerender } = await render(
      <OnboardingScreen />
    );

    await fireEvent.press(getByRole("button", { name: "Let's Get Started" }));

    expect(mockedApiFetch).toHaveBeenNthCalledWith(2, "/api/v1/account");

    expect(auth.updateAccount).toHaveBeenCalledWith(updatedAccount);

    auth.account = updatedAccount;

    await rerender(<OnboardingScreen />);

    expect(getByText("Step 3 of 7")).toBeTruthy();

    expect(getByText("Business Hours Form")).toBeTruthy();
  });

  it("recovers when onboarding was already completed", async () => {
    const completedAccount = buildAccount(null);

    auth.account = buildAccount(6);

    mockedApiFetch
      .mockRejectedValueOnce(
        new ApiError(
          422,
          "onboarding_already_completed",
          "Onboarding is already completed."
        )
      )
      .mockResolvedValueOnce(completedAccount);

    const { getByRole, getByText, rerender } = await render(
      <OnboardingScreen />
    );

    await fireEvent.press(getByRole("button", { name: "Go to My Dashboard" }));

    expect(mockedApiFetch).toHaveBeenNthCalledWith(2, "/api/v1/account");

    expect(auth.updateAccount).toHaveBeenCalledWith(completedAccount);

    auth.account = completedAccount;

    await rerender(<OnboardingScreen />);

    expect(getByText("Redirect: /dashboard")).toBeTruthy();
  });

  it("completes onboarding and redirects to the dashboard", async () => {
    auth.account = buildAccount(6);

    const completedAccount = buildAccount(null);

    mockedApiFetch.mockResolvedValue(completedAccount);

    const { getByRole, getByText, rerender } = await render(
      <OnboardingScreen />
    );

    expect(getByText("You're All Set!")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Go to My Dashboard" }));

    expect(mockedApiFetch).toHaveBeenCalledWith(
      "/api/v1/account/advance_onboarding",
      {
        method: "PATCH",
        body: JSON.stringify({
          current_step: 6,
        }),
      }
    );

    expect(auth.updateAccount).toHaveBeenCalledWith(completedAccount);

    auth.account = completedAccount;

    await rerender(<OnboardingScreen />);

    expect(getByText("Redirect: /dashboard")).toBeTruthy();
  });

  it("redirects completed accounts away from onboarding", async () => {
    auth.account = buildAccount(null);

    const { getByText } = await render(<OnboardingScreen />);

    expect(getByText("Redirect: /dashboard")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("redirects staff away from onboarding", async () => {
    auth.user.role = "staff";

    const { getByText } = await render(<OnboardingScreen />);

    expect(getByText("Redirect: /dashboard")).toBeTruthy();
  });

  it("redirects unauthenticated users to login", async () => {
    mockedUseAuth.mockReturnValue({
      ...auth,
      token: null,
      user: null,
      account: null,
    });

    const { getByText } = await render(<OnboardingScreen />);

    expect(getByText("Redirect: /")).toBeTruthy();
  });

  it("displays session recovery when account loading fails", async () => {
    mockedUseAuth.mockReturnValue({
      ...auth,
      account: null,
      sessionError: "Unable to restore your session.",
    });

    const { getByText, getByRole } = await render(<OnboardingScreen />);

    expect(getByText("Unable to restore your session.")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Try Again" }));

    expect(auth.retrySession).toHaveBeenCalledTimes(1);
  });

  it("handles an invalid persisted onboarding step", async () => {
    auth.account = buildAccount(99);

    const { getByText, getByRole } = await render(<OnboardingScreen />);

    expect(getByText("Unable to load your onboarding step.")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Try Again" }));

    expect(auth.retrySession).toHaveBeenCalledTimes(1);

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("allows logging out during onboarding", async () => {
    const { getByRole } = await render(<OnboardingScreen />);

    await fireEvent.press(getByRole("button", { name: "Log Out" }));

    expect(auth.signOut).toHaveBeenCalledTimes(1);

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("allows retrying after a logout failure", async () => {
    auth.signOut
      .mockRejectedValueOnce(new Error("Unable to remove token"))
      .mockResolvedValueOnce(undefined);

    const { getByRole, getByText } = await render(<OnboardingScreen />);

    await fireEvent.press(getByRole("button", { name: "Log Out" }));

    expect(getByText("Unable to remove token")).toBeTruthy();

    expect(router.replace).not.toHaveBeenCalled();

    await fireEvent.press(getByRole("button", { name: "Log Out" }));

    expect(auth.signOut).toHaveBeenCalledTimes(2);

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("disables logout and advancement while saving progress", async () => {
    let resolveRequest!: (account: ReturnType<typeof buildAccount>) => void;

    mockedApiFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    const { getByRole, getByText } = await render(<OnboardingScreen />);

    const startButton = getByRole("button", {
      name: "Let's Get Started",
    });

    const pressPromise = fireEvent.press(startButton);

    try {
      await waitFor(() => {
        expect(mockedApiFetch).toHaveBeenCalledTimes(1);

        expect(getByText("Saving your progress...")).toBeTruthy();

        expect(getByRole("button", { name: "Log Out" })).toBeDisabled();

        expect(
          getByRole("button", { name: "Let's Get Started" })
        ).toBeDisabled();
      });

      expect(auth.signOut).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        resolveRequest?.(buildAccount(1));
        await pressPromise;
      });
    }

    await waitFor(() => {
      expect(auth.updateAccount).toHaveBeenCalledWith(buildAccount(1));

      expect(getByRole("button", { name: "Log Out" })).toBeEnabled();
    });
  });

  it.each([
    [1, "Business Information"],
    [2, "Business Hours"],
    [3, "Spaces"],
    [4, "Services"],
    [5, "Invite Team"],
  ])("protects logout during a child save at step %i (%s)", async (step) => {
    auth.account = buildAccount(step);

    const { getByRole } = await render(<OnboardingScreen />);

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

    expect(mockSaveResults).toEqual([true]);

    expect(getByRole("button", { name: "Log Out" })).toBeDisabled();

    await fireEvent.press(getByRole("button", { name: "Log Out" }));

    expect(auth.signOut).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();

    await fireEvent.press(getByRole("button", { name: "Finish Child Save" }));

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Log Out" }));

    expect(auth.signOut).toHaveBeenCalledTimes(1);

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("rejects another child save while a save lock is already active", async () => {
    auth.account = buildAccount(4);

    const { getByRole } = await render(<OnboardingScreen />);

    await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

    await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

    expect(mockSaveResults).toEqual([true, false]);

    expect(getByRole("button", { name: "Log Out" })).toBeDisabled();

    await fireEvent.press(getByRole("button", { name: "Finish Child Save" }));

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

    expect(mockSaveResults).toEqual([true, false, true]);

    await fireEvent.press(getByRole("button", { name: "Finish Child Save" }));
  });

  it("rejects a child save while logout is in progress", async () => {
    auth.account = buildAccount(1);

    let resolveLogout!: () => void;

    auth.signOut.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveLogout = resolve;
        })
    );

    const { getByRole } = await render(<OnboardingScreen />);

    const logoutPromise = fireEvent.press(
      getByRole("button", { name: "Log Out" })
    );

    try {
      await waitFor(() => {
        expect(auth.signOut).toHaveBeenCalledTimes(1);

        expect(getByRole("button", { name: "Logging Out..." })).toBeDisabled();
      });

      await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

      expect(mockSaveResults).toEqual([false]);

      expect(mockedApiFetch).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        resolveLogout?.();
        await logoutPromise;
      });
    }

    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("allows save and continue while the child owns the save lock", async () => {
    auth.account = buildAccount(1);

    const updatedAccount = buildAccount(2);

    mockedApiFetch.mockResolvedValue(updatedAccount);

    const { getByRole, getByText, rerender } = await render(
      <OnboardingScreen />
    );

    await fireEvent.press(getByRole("button", { name: "Save and Continue" }));

    expect(mockedApiFetch).toHaveBeenCalledWith(
      "/api/v1/account/advance_onboarding",
      {
        method: "PATCH",
        body: JSON.stringify({
          current_step: 1,
        }),
      }
    );

    expect(auth.updateAccount).toHaveBeenCalledWith(updatedAccount);

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    auth.account = updatedAccount;

    await rerender(<OnboardingScreen />);

    expect(getByText("Business Hours Form")).toBeTruthy();
  });

  it("blocks advancement retry during a child save and restores it afterward", async () => {
    auth.account = buildAccount(2);

    const updatedAccount = buildAccount(3);

    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(updatedAccount);

    const { getByRole, getByText } = await render(<OnboardingScreen />);

    await fireEvent.press(getByRole("button", { name: "Save and Continue" }));

    expect(getByText("Network request failed")).toBeTruthy();

    expect(getByRole("button", { name: "Retry Continue" })).toBeEnabled();

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Start Child Save" }));

    expect(mockSaveResults).toEqual([true]);

    expect(getByRole("button", { name: "Retry Continue" })).toBeDisabled();

    expect(getByRole("button", { name: "Log Out" })).toBeDisabled();

    await fireEvent.press(getByRole("button", { name: "Retry Continue" }));

    expect(mockedApiFetch).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByRole("button", { name: "Finish Child Save" }));

    expect(getByRole("button", { name: "Retry Continue" })).toBeEnabled();

    expect(getByRole("button", { name: "Log Out" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Retry Continue" }));

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(auth.updateAccount).toHaveBeenCalledWith(updatedAccount);
  });
});
