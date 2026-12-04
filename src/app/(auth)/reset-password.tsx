import { useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Text, TextInput, View } from "react-native";

import { apiFetch, errorMessage } from "@/api/client";

const MINIMUM_PASSWORD_LENGTH = 15;

export default function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const savingRef = useRef(false);

  async function handleResetPassword() {
    if (isLoading || savingRef.current || isComplete) return;

    setError("");

    if (!token) {
      setError("Invalid or missing password reset link.");
      return;
    }

    if (!password || !passwordConfirmation) {
      setError("Please enter and confirm your new password.");
      return;
    }

    if (password.length < MINIMUM_PASSWORD_LENGTH) {
      setError("Password must be at least 15 characters.");
      return;
    }

    if (password !== passwordConfirmation) {
      setError("Passwords do not match.");
      return;
    }

    savingRef.current = true;
    setIsLoading(true);

    try {
      await apiFetch<{ message: string }>("/api/v1/password_resets/confirm", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          token,
          password,
          password_confirmation: passwordConfirmation,
        }),
      });

      setPassword("");
      setPasswordConfirmation("");
      setIsComplete(true);
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to reset your password."));
    } finally {
      savingRef.current = false;
      setIsLoading(false);
    }
  }

  if (isComplete) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          gap: 16,
        }}
      >
        <Text style={{ fontSize: 28, fontWeight: "bold" }}>Password Reset</Text>

        <Text>Your password has been reset successfully.</Text>

        <Button title="Back to Login" onPress={() => router.replace("/")} />
      </View>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        gap: 16,
      }}
    >
      <Text style={{ fontSize: 28, fontWeight: "bold" }}>Reset Password</Text>

      {!token ? (
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          Invalid or missing password reset link.
        </Text>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Text>New Password</Text>

            <TextInput
              accessibilityLabel="New Password"
              placeholder="New Password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setError("");
              }}
              editable={!isLoading}
              style={inputStyle}
            />

            <Text style={hintStyle}>
              Password must be at least 15 characters.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text>Confirm New Password</Text>

            <TextInput
              accessibilityLabel="Confirm New Password"
              placeholder="Confirm New Password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              value={passwordConfirmation}
              onChangeText={(value) => {
                setPasswordConfirmation(value);
                setError("");
              }}
              editable={!isLoading}
              style={inputStyle}
            />
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={{ color: "red" }}>
              {error}
            </Text>
          ) : null}

          <Button
            title={isLoading ? "Resetting..." : "Reset Password"}
            onPress={handleResetPassword}
            disabled={isLoading}
          />
        </>
      )}

      <Button
        title="Back to Login"
        onPress={() => router.replace("/")}
        disabled={isLoading}
      />
    </View>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: "#999",
  padding: 12,
  borderRadius: 8,
};

const hintStyle = {
  fontSize: 12,
  color: "#666",
};
