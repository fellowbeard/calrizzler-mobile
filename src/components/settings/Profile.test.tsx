import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import * as ImagePicker from "expo-image-picker";

import { ApiError, apiFetch } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import ProfileScreen from "@/app/(app)/settings/profile";

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

jest.mock("@/auth/useAuth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    name: "avatar.jpg",
    type: "image/jpeg",
  })),
}));

const mockedApiFetch = apiFetch as jest.Mock;
const mockedUseAuth = useAuth as jest.Mock;

const refreshUser = jest.fn();

const USER = {
  id: 1,
  account_id: 1,
  role: "owner",
  first_name: "Jane",
  last_name: "Doe",
  email: "jane@example.com",
  phone: "5045551234",
  bio: "Stylist",
  avatar_url: null,
};

describe("ProfileScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    refreshUser.mockResolvedValue(undefined);

    mockedUseAuth.mockReturnValue({
      user: USER,
      refreshUser,
    });
  });

  it("populates the existing profile", async () => {
    const screen = await render(<ProfileScreen />);

    expect(screen.getByLabelText("First Name").props.value).toBe("Jane");

    expect(screen.getByLabelText("Email").props.value).toBe("jane@example.com");

    expect(screen.getByLabelText("Bio").props.value).toBe("Stylist");
  });

  it("saves profile changes and displays normalized server values", async () => {
    mockedApiFetch.mockResolvedValue({
      ...USER,
      first_name: "Janet",
      email: "janet@example.com",
    });

    const screen = await render(<ProfileScreen />);

    await fireEvent.changeText(screen.getByLabelText("First Name"), "janet");

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "JANET@example.com"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    );

    expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/users/1", {
      method: "PATCH",
      body: expect.any(FormData),
    });

    expect(screen.getByLabelText("First Name").props.value).toBe("Janet");

    expect(screen.getByLabelText("Email").props.value).toBe(
      "janet@example.com"
    );

    expect(refreshUser).toHaveBeenCalledTimes(1);

    expect(screen.getByText("Profile updated successfully.")).toBeTruthy();
  });

  it("preserves entered values after a validation error", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(422, "validation_failed", "Validation failed.", {
        email: [
          {
            type: "taken",
            message: "Email has already been taken",
          },
        ],
      })
    );

    const screen = await render(<ProfileScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "taken@example.com"
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    );

    expect(screen.getByText("Email has already been taken")).toBeTruthy();

    expect(screen.getByLabelText("Email").props.value).toBe(
      "taken@example.com"
    );

    expect(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    ).toBeEnabled();

    expect(refreshUser).not.toHaveBeenCalled();
  });

  it("distinguishes a successful save from a failed session refresh", async () => {
    mockedApiFetch.mockResolvedValue(USER);

    refreshUser.mockRejectedValue(new Error("Network unavailable"));

    const screen = await render(<ProfileScreen />);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    );

    expect(screen.getByText("Profile updated successfully.")).toBeTruthy();

    expect(
      screen.getByText(
        "Your profile was saved, but we could not refresh your session information. Reopen the app to refresh it."
      )
    ).toBeTruthy();
  });

  it("prevents duplicate saves and disables profile editing", async () => {
    let resolveRequest!: (value: unknown) => void;

    mockedApiFetch.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    const screen = await render(<ProfileScreen />);

    const pendingPress = fireEvent.press(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    );

    try {
      await waitFor(() => {
        const button = screen.getByRole("button", {
          name: "Saving Profile",
        });

        expect(button).toBeDisabled();

        expect(screen.getByLabelText("First Name").props.editable).toBe(false);

        expect(
          screen.getByRole("button", {
            name: "Choose Profile Photo",
          })
        ).toBeDisabled();
      });

      const button = screen.getByRole("button", {
        name: "Saving Profile",
      });

      await fireEvent.press(button);

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        resolveRequest(USER);
        await pendingPress;
      });
    }

    expect(screen.getByLabelText("First Name").props.editable).toBe(true);
  });

  it("handles image picker failures and restores the controls", async () => {
    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockRejectedValue(new Error("Photo library unavailable"));

    const screen = await render(<ProfileScreen />);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Choose Profile Photo",
      })
    );

    expect(screen.getByText("Photo library unavailable")).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    ).toBeEnabled();
  });

  it("prevents saving while the image picker is active", async () => {
    let resolvePermission!: (value: unknown) => void;

    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockReturnValue(
      new Promise((resolve) => {
        resolvePermission = resolve;
      })
    );

    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: true,
      assets: null,
    });

    const screen = await render(<ProfileScreen />);

    const pendingPress = fireEvent.press(
      screen.getByRole("button", {
        name: "Choose Profile Photo",
      })
    );

    try {
      await waitFor(() => {
        expect(
          screen.getByRole("button", {
            name: "Save Profile",
          })
        ).toBeDisabled();

        expect(screen.getByLabelText("Email").props.editable).toBe(false);

        expect(mockedApiFetch).not.toHaveBeenCalled();
      });
    } finally {
      await act(async () => {
        resolvePermission({ granted: true });
        await pendingPress;
      });
    }

    expect(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    ).toBeEnabled();
  });

  it("previews a selected avatar and displays the persisted avatar after saving", async () => {
    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockResolvedValue({ granted: true });

    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///avatar.jpg",
          fileName: "avatar.jpg",
          mimeType: "image/jpeg",
          fileSize: 1024,
        },
      ],
    });

    mockedApiFetch.mockResolvedValue({
      ...USER,
      avatar_url: "https://example.com/avatar.jpg",
    });

    const screen = await render(<ProfileScreen />);

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Choose Profile Photo",
      })
    );

    expect(screen.getByLabelText("Profile Photo").props.source).toEqual({
      uri: "file:///avatar.jpg",
    });

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Save Profile",
      })
    );

    expect(screen.getByLabelText("Profile Photo").props.source).toEqual({
      uri: "https://example.com/avatar.jpg",
    });

    expect(screen.getByText("Profile updated successfully.")).toBeTruthy();
  });
});
