import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { ApiError, apiFetch } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import SecurityScreen from "@/app/(app)/settings/security";

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

const mockedApiFetch = apiFetch as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;

const CURRENT_PASSWORD = "CurrentPassword123!";
const NEW_PASSWORD = "UpdatedPassword123!";

describe("SecurityScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockedUseAuth.mockReturnValue({
      user: { id: 1, role: "owner" },
    });
  });

  async function fillPasswords(
    screen: Awaited<ReturnType<typeof render>>,
    currentPassword = CURRENT_PASSWORD,
    newPassword = NEW_PASSWORD,
    confirmation = newPassword
  ) {
    await fireEvent.changeText(
      screen.getByLabelText("Current Password"),
      currentPassword
    );

    await fireEvent.changeText(
      screen.getByLabelText("New Password"),
      newPassword
    );

    await fireEvent.changeText(
      screen.getByLabelText("Confirm New Password"),
      confirmation
    );
  }

  it("requires the current password", async () => {
    const screen = await render(<SecurityScreen />);

    await fillPasswords(screen, "");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(screen.getByText("Enter your current password.")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than 15 characters", async () => {
    const screen = await render(<SecurityScreen />);

    await fillPasswords(screen, CURRENT_PASSWORD, "12345678901234");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(
      screen.getAllByText("Password must be at least 15 characters.")
    ).toHaveLength(2);

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords", async () => {
    const screen = await render(<SecurityScreen />);

    await fillPasswords(
      screen,
      CURRENT_PASSWORD,
      NEW_PASSWORD,
      "DifferentPassword123!"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(screen.getByText("Passwords do not match.")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("updates the password and clears sensitive fields", async () => {
    mockedApiFetch.mockResolvedValue({ id: 1 });

    const screen = await render(<SecurityScreen />);

    await fillPasswords(screen);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/users/1", {
      method: "PATCH",
      body: JSON.stringify({
        user: {
          current_password: CURRENT_PASSWORD,
          password: NEW_PASSWORD,
          password_confirmation: NEW_PASSWORD,
        },
      }),
    });

    expect(screen.getByText("Password updated successfully.")).toBeTruthy();

    for (const label of [
      "Current Password",
      "New Password",
      "Confirm New Password",
    ]) {
      expect(screen.getByLabelText(label).props.value).toBe("");
    }
  });

  it("displays incorrect current password errors and permits retrying", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(
        new ApiError(
          422,
          "invalid_current_password",
          "Current password is incorrect."
        )
      )
      .mockResolvedValueOnce({ id: 1 });

    const screen = await render(<SecurityScreen />);

    await fillPasswords(screen, "IncorrectPassword123!");

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(screen.getByText("Current password is incorrect.")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Current Password"),
      CURRENT_PASSWORD
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(screen.getByText("Password updated successfully.")).toBeTruthy();
  });

  it("prevents duplicate password changes while saving", async () => {
    let resolveRequest!: (value: unknown) => void;

    mockedApiFetch.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const screen = await render(<SecurityScreen />);

    await fillPasswords(screen);

    const pendingPress = fireEvent.press(
      screen.getByRole("button", {
        name: "Update Password",
      })
    );

    try {
      await waitFor(() => {
        const button = screen.getByRole("button", {
          name: "Updating Password",
        });

        expect(button).toBeDisabled();

        for (const label of [
          "Current Password",
          "New Password",
          "Confirm New Password",
        ]) {
          expect(screen.getByLabelText(label).props.editable).toBe(false);
        }
      });

      const button = screen.getByRole("button", {
        name: "Updating Password",
      });

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        resolveRequest({ id: 1 });
        await pendingPress;
      });
    }

    expect(screen.getByText("Password updated successfully.")).toBeTruthy();
  });
});
