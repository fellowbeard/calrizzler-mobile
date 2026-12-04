import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import type { User } from "@/types/user";

const MINIMUM_PASSWORD_LENGTH = 15;

export default function SecurityScreen() {
  const { user } = useAuth();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const savingRef = useRef(false);

  async function changePassword() {
    if (!user || isSaving || savingRef.current) return;

    setError("");

    if (!currentPassword || !newPassword || !passwordConfirmation) {
      setError("All password fields are required.");
      return;
    }

    if (newPassword.length < MINIMUM_PASSWORD_LENGTH) {
      setError("Password must be at least 15 characters.");
      return;
    }

    if (newPassword !== passwordConfirmation) {
      setError("New password and confirmation do not match.");
      return;
    }

    savingRef.current = true;
    setIsSaving(true);

    try {
      await apiFetch<User>(`/api/v1/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          user: {
            current_password: currentPassword,
            password: newPassword,
            password_confirmation: passwordConfirmation,
          },
        }),
      });

      setCurrentPassword("");
      setNewPassword("");
      setPasswordConfirmation("");

      Alert.alert("Success", "Your password has been updated.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to update your password."));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 16,
        paddingBottom: 48,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ fontSize: 24, fontWeight: "bold" }}>
        Password & Security
      </Text>

      <View style={{ gap: 6 }}>
        <Text>Current Password</Text>

        <TextInput
          accessibilityLabel="Current Password"
          value={currentPassword}
          onChangeText={(value) => {
            setCurrentPassword(value);
            setError("");
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          editable={!isSaving}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>New Password</Text>

        <TextInput
          accessibilityLabel="New Password"
          value={newPassword}
          onChangeText={(value) => {
            setNewPassword(value);
            setError("");
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          editable={!isSaving}
          style={inputStyle}
        />

        <Text style={hintStyle}>Password must be at least 15 characters.</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text>Confirm New Password</Text>

        <TextInput
          accessibilityLabel="Confirm New Password"
          value={passwordConfirmation}
          onChangeText={(value) => {
            setPasswordConfirmation(value);
            setError("");
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          editable={!isSaving}
          style={inputStyle}
        />
      </View>

      {error ? (
        <Text style={{ color: "red" }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        onPress={changePassword}
        disabled={isSaving}
        accessibilityRole="button"
        accessibilityLabel={isSaving ? "Updating Password" : "Update Password"}
        accessibilityState={{
          disabled: isSaving,
          busy: isSaving,
        }}
        style={{
          backgroundColor: "#0D0D5B",
          padding: 16,
          borderRadius: 8,
          alignItems: "center",
          opacity: isSaving ? 0.6 : 1,
        }}
      >
        {isSaving ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={{ color: "white", fontWeight: "600" }}>
            Update Password
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: "#999",
  borderRadius: 8,
  padding: 12,
  fontSize: 16,
};

const hintStyle = {
  fontSize: 12,
  color: "#666",
};
