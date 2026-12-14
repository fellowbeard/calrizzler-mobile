import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { ApiError, apiFetch } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { InviteStaffForm } from "./InviteStaffForm";

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

const mockedApiFetch = apiFetch as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;

describe("InviteStaffForm authentication errors", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockedUseAuth.mockReturnValue({
      user: { id: 1, role: "owner" },
    });
  });

  it.each([
    [
      "already has a pending invitation",
      "This email address already has a pending invitation.",
    ],
    [
      "has already been taken",
      "An account already exists for this email address.",
    ],
  ])("displays friendly email errors: %s", async (message, expected) => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(422, "validation_failed", "Validation failed.", {
        email: [{ type: "invalid", message }],
      })
    );

    const screen = await render(<InviteStaffForm />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "staff@example.com"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Send Invitation",
      })
    );

    expect(screen.getByText(expected)).toBeTruthy();

    expect(screen.getByLabelText("Email").props.value).toBe(
      "staff@example.com"
    );

    expect(
      screen.getByRole("button", {
        name: "Send Invitation",
      })
    ).toBeEnabled();
  });

  it("displays invitation delivery failures and permits retrying", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(
        new ApiError(
          503,
          "invitation_delivery_failed",
          "We could not send the invitation. Please try again."
        )
      )
      .mockResolvedValueOnce({});

    const screen = await render(<InviteStaffForm />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "staff@example.com"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Send Invitation",
      })
    );

    expect(
      screen.getByText("We could not send the invitation. Please try again.")
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Send Invitation",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(
      screen.getByText("Invitation sent to staff@example.com.")
    ).toBeTruthy();
  });

  it("disables email editing while sending an invitation", async () => {
    let resolveRequest!: (value: unknown) => void;

    mockedApiFetch.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const screen = await render(<InviteStaffForm />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "staff@example.com"
    );

    const pendingPress = fireEvent.press(
      screen.getByRole("button", {
        name: "Send Invitation",
      })
    );

    try {
      await waitFor(() => {
        expect(screen.getByLabelText("Email").props.editable).toBe(false);

        expect(
          screen.getByRole("button", {
            name: "Sending...",
          })
        ).toBeDisabled();
      });
    } finally {
      await act(async () => {
        resolveRequest({});
        await pendingPress;
      });
    }

    expect(screen.getByLabelText("Email").props.editable).toBe(true);
  });

  it("disables email editing while onboarding advances", async () => {
    const screen = await render(
      <InviteStaffForm isAdvancing onComplete={jest.fn()} />
    );

    expect(screen.getByLabelText("Email").props.editable).toBe(false);

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });
});
