import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { apiFetch } from "@/api/client";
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

describe("InviteStaffForm", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockedUseAuth.mockReturnValue({
      user: { id: 1, role: "owner" },
    });
  });

  it("allows onboarding to continue without invitations", async () => {
    const onComplete = jest.fn().mockResolvedValue(undefined);

    const { getByRole } = await render(
      <InviteStaffForm onComplete={onComplete} />
    );

    await fireEvent.press(getByRole("button", { name: "Skip for Now" }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("rejects an invalid email address", async () => {
    const { getByRole, getByDisplayValue, getByText } = await render(
      <InviteStaffForm />
    );

    await fireEvent.changeText(getByDisplayValue(""), "invalid-email");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(getByText("Please enter a valid email address.")).toBeTruthy();

    expect(mockedApiFetch).not.toHaveBeenCalled();
  });

  it("sends an invitation with a normalized email and staff role", async () => {
    mockedApiFetch.mockResolvedValue({});

    const { getByRole, getByDisplayValue, getByText } = await render(
      <InviteStaffForm />
    );

    await fireEvent.changeText(getByDisplayValue(""), "Staff@Example.com");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/user_invitations", {
      method: "POST",
      body: JSON.stringify({
        invitation: {
          email: "staff@example.com",
          role: "staff",
        },
      }),
    });

    expect(getByText("Invitation sent to staff@example.com.")).toBeTruthy();

    expect(getByDisplayValue("")).toBeTruthy();
  });

  it("prevents continuation with an unfinished email", async () => {
    const onComplete = jest.fn().mockResolvedValue(undefined);

    const { getByRole, getByDisplayValue } = await render(
      <InviteStaffForm onComplete={onComplete} />
    );

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    const skipButton = getByRole("button", {
      name: "Skip for Now",
    });

    expect(skipButton).toBeDisabled();

    await fireEvent.press(skipButton);

    expect(onComplete).not.toHaveBeenCalled();

    await fireEvent.press(getByRole("button", { name: "Clear Email" }));

    expect(getByRole("button", { name: "Skip for Now" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Skip for Now" }));

    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("supports multiple invitations during onboarding", async () => {
    mockedApiFetch.mockResolvedValue({});

    const onComplete = jest.fn().mockResolvedValue(undefined);

    const { getByRole, getByDisplayValue, getByText } = await render(
      <InviteStaffForm onComplete={onComplete} />
    );

    for (const email of ["first@example.com", "second@example.com"]) {
      await fireEvent.changeText(getByDisplayValue(""), email);

      await fireEvent.press(
        getByRole("button", {
          name: "Send Invitation",
        })
      );
    }

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(getByText("2 invitations sent during this session.")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Continue" }));

    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("preserves the email after a failed invitation and allows retrying", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce({});

    const { getByRole, getByDisplayValue, getByText, queryByText } =
      await render(<InviteStaffForm />);

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(getByText("Network request failed")).toBeTruthy();

    expect(getByDisplayValue("staff@example.com")).toBeTruthy();

    expect(getByRole("button", { name: "Send Invitation" })).toBeEnabled();

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(queryByText("Network request failed")).toBeNull();

    expect(getByText("Invitation sent to staff@example.com.")).toBeTruthy();
  });

  it("disables invitation and continuation while advancing", async () => {
    const onComplete = jest.fn().mockResolvedValue(undefined);

    const { getByRole } = await render(
      <InviteStaffForm onComplete={onComplete} isAdvancing />
    );

    expect(getByRole("button", { name: "Send Invitation" })).toBeDisabled();

    expect(getByRole("button", { name: "Saving..." })).toBeDisabled();

    expect(mockedApiFetch).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("does not display the invitation form for staff", async () => {
    mockedUseAuth.mockReturnValue({
      user: { id: 2, role: "staff" },
    });

    const { queryByText, queryByRole } = await render(<InviteStaffForm />);

    expect(queryByText("Invite Staff")).toBeNull();

    expect(queryByRole("button", { name: "Send Invitation" })).toBeNull();
  });

  it("does not display onboarding controls in regular settings", async () => {
    const { queryByRole, getByRole } = await render(<InviteStaffForm />);

    expect(getByRole("button", { name: "Send Invitation" })).toBeTruthy();

    expect(queryByRole("button", { name: "Skip for Now" })).toBeNull();

    expect(queryByRole("button", { name: "Continue" })).toBeNull();
  });

  it("acquires and releases the save lock around a successful invitation", async () => {
    const events: string[] = [];

    const onSaveStart = jest.fn(() => {
      events.push("start");
      return true;
    });

    const onSaveEnd = jest.fn(() => {
      events.push("end");
    });

    mockedApiFetch.mockImplementation(async () => {
      events.push("request");
      return {};
    });

    const { getByRole, getByDisplayValue } = await render(
      <InviteStaffForm onSaveStart={onSaveStart} onSaveEnd={onSaveEnd} />
    );

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(onSaveStart).toHaveBeenCalledTimes(1);
    expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    expect(onSaveEnd).toHaveBeenCalledTimes(1);

    expect(events).toEqual(["start", "request", "end"]);
  });

  it("does not send an invitation when the save lock is unavailable", async () => {
    const onSaveStart = jest.fn().mockReturnValue(false);
    const onSaveEnd = jest.fn();

    const { getByRole, getByDisplayValue } = await render(
      <InviteStaffForm onSaveStart={onSaveStart} onSaveEnd={onSaveEnd} />
    );

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(onSaveStart).toHaveBeenCalledTimes(1);

    expect(mockedApiFetch).not.toHaveBeenCalled();
    expect(onSaveEnd).not.toHaveBeenCalled();

    expect(getByDisplayValue("staff@example.com")).toBeTruthy();

    expect(getByRole("button", { name: "Send Invitation" })).toBeEnabled();
  });

  it("releases the save lock after failure and allows another attempt", async () => {
    const onSaveStart = jest.fn().mockReturnValue(true);
    const onSaveEnd = jest.fn();

    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce({});

    const { getByRole, getByDisplayValue, getByText } = await render(
      <InviteStaffForm onSaveStart={onSaveStart} onSaveEnd={onSaveEnd} />
    );

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(getByText("Network request failed")).toBeTruthy();

    expect(onSaveStart).toHaveBeenCalledTimes(1);
    expect(onSaveEnd).toHaveBeenCalledTimes(1);

    expect(getByDisplayValue("staff@example.com")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(onSaveStart).toHaveBeenCalledTimes(2);
    expect(onSaveEnd).toHaveBeenCalledTimes(2);
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);

    expect(getByText("Invitation sent to staff@example.com.")).toBeTruthy();
  });

  it("keeps the save lock active and disables duplicate submissions while sending", async () => {
    let resolveRequest!: (value: object) => void;

    const onSaveStart = jest.fn().mockReturnValue(true);
    const onSaveEnd = jest.fn();
    const onComplete = jest.fn().mockResolvedValue(undefined);

    mockedApiFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    const { getByRole, getByDisplayValue } = await render(
      <InviteStaffForm
        onComplete={onComplete}
        onSaveStart={onSaveStart}
        onSaveEnd={onSaveEnd}
      />
    );

    await fireEvent.changeText(getByDisplayValue(""), "staff@example.com");

    const pressPromise = fireEvent.press(
      getByRole("button", { name: "Send Invitation" })
    );

    try {
      await waitFor(() => {
        expect(onSaveStart).toHaveBeenCalledTimes(1);
        expect(mockedApiFetch).toHaveBeenCalledTimes(1);

        expect(getByRole("button", { name: "Sending..." })).toBeDisabled();

        expect(getByRole("button", { name: "Clear Email" })).toBeDisabled();

        expect(getByRole("button", { name: "Skip for Now" })).toBeDisabled();
      });

      expect(onSaveEnd).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();

      await fireEvent.press(getByRole("button", { name: "Sending..." }));

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        resolveRequest?.({});
        await pressPromise;
      });
    }

    await waitFor(() => {
      expect(onSaveEnd).toHaveBeenCalledTimes(1);

      expect(getByRole("button", { name: "Continue" })).toBeEnabled();
    });

    await fireEvent.press(getByRole("button", { name: "Continue" }));

    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("validates the email before attempting to acquire the save lock", async () => {
    const onSaveStart = jest.fn().mockReturnValue(true);
    const onSaveEnd = jest.fn();

    const { getByRole, getByDisplayValue, getByText } = await render(
      <InviteStaffForm onSaveStart={onSaveStart} onSaveEnd={onSaveEnd} />
    );

    await fireEvent.changeText(getByDisplayValue(""), "invalid-email");

    await fireEvent.press(getByRole("button", { name: "Send Invitation" }));

    expect(getByText("Please enter a valid email address.")).toBeTruthy();

    expect(onSaveStart).not.toHaveBeenCalled();
    expect(onSaveEnd).not.toHaveBeenCalled();
    expect(mockedApiFetch).not.toHaveBeenCalled();
  });
});
