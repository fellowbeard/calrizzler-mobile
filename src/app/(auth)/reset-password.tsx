import { useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Text, TextInput, View } from "react-native";

import { ApiError, apiFetch, errorMessage } from "@/api/client";

const MINIMUM_PASSWORD_LENGTH = 15;

export default function ResetPasswordScreen() {
  const { token: tokenParam } = useLocalSearchParams<{
    token?: string | string[];
  }>();

  const token =
    typeof tokenParam === "string" && tokenParam.trim() ? tokenParam : null;

  return <ResetPasswordForm key={token ?? "missing-token"} token={token} />;
}

type ResetPasswordFormProps = {
  token: string | null;
};

function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [isInvalidToken, setIsInvalidToken] = useState(false);

  const savingRef = useRef(false);

  async function handleResetPassword() {
    if (savingRef.current || !token || isComplete || isInvalidToken) {
      return;
    }

    setError("");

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
      const response = await apiFetch<{ message: string }>(
        "/api/v1/password_resets/confirm",
        {
          method: "POST",
          auth: false,
          body: JSON.stringify({
            token,
            password,
            password_confirmation: passwordConfirmation,
          }),
        }
      );

      setPassword("");
      setPasswordConfirmation("");
      setMessage(
        response.message || "Your password has been reset successfully."
      );
      setIsComplete(true);
    } catch (requestError) {
      if (
        requestError instanceof ApiError &&
        requestError.code === "invalid_token"
      ) {
        setIsInvalidToken(true);
        setPassword("");
        setPasswordConfirmation("");
      }

      setError(errorMessage(requestError, "Unable to reset your password."));
    } finally {
      savingRef.current = false;
      setIsLoading(false);
    }
  }

  if (isComplete) {
    return (
      <View style={containerStyle}>
        <Text style={headingStyle}>Password Reset</Text>

        <Text accessibilityRole="alert">{message}</Text>

        <Button title="Back to Login" onPress={() => router.replace("/")} />
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      <Text style={headingStyle}>Reset Password</Text>

      {!token || isInvalidToken ? (
        <>
          <Text accessibilityRole="alert" style={{ color: "red" }}>
            {error || "Invalid or missing password reset link."}
          </Text>

          <Button
            title="Request a New Reset Link"
            onPress={() => router.replace("/forgot-password")}
          />
        </>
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

const containerStyle = {
  flex: 1,
  justifyContent: "center" as const,
  padding: 24,
  gap: 16,
};

const headingStyle = {
  fontSize: 28,
  fontWeight: "bold" as const,
};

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
