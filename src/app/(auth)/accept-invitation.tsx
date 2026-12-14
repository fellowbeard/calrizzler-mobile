import { useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button, ScrollView, Text, TextInput, View } from "react-native";

import { ApiError, apiFetch, errorMessage } from "@/api/client";

const MINIMUM_PASSWORD_LENGTH = 15;

export default function AcceptInvitationScreen() {
  const { token: tokenParam } = useLocalSearchParams<{
    token?: string | string[];
  }>();

  const token =
    typeof tokenParam === "string" && tokenParam.trim() ? tokenParam : null;

  return <AcceptInvitationForm key={token ?? "missing-token"} token={token} />;
}

type AcceptInvitationFormProps = {
  token: string | null;
};

function AcceptInvitationForm({ token }: AcceptInvitationFormProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");

  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isInvalidInvitation, setIsInvalidInvitation] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  const savingRef = useRef(false);

  async function handleAcceptInvitation() {
    if (savingRef.current || !token || isInvalidInvitation || isComplete) {
      return;
    }

    setError("");

    if (!firstName.trim()) {
      setError("Please enter your first name.");
      return;
    }

    if (!lastName.trim()) {
      setError("Please enter your last name.");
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
    setIsSaving(true);

    try {
      await apiFetch("/api/v1/user_invitations/accept", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          token,
          user: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            password,
            password_confirmation: passwordConfirmation,
          },
        }),
      });

      setPassword("");
      setPasswordConfirmation("");
      setIsComplete(true);
    } catch (requestError) {
      if (
        requestError instanceof ApiError &&
        requestError.code === "invalid_invitation"
      ) {
        setIsInvalidInvitation(true);
        setPassword("");
        setPasswordConfirmation("");
      }

      setError(errorMessage(requestError, "Unable to accept the invitation."));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  if (isComplete) {
    return (
      <View style={containerStyle}>
        <Text style={headingStyle}>Welcome to Calrizzler!</Text>

        <Text accessibilityRole="alert">
          Your account has been created successfully.
        </Text>

        <Text>Log in to get started with your team.</Text>

        <Button title="Log In" onPress={() => router.replace("/")} />
      </View>
    );
  }

  if (!token || isInvalidInvitation) {
    return (
      <View style={containerStyle}>
        <Text style={headingStyle}>Invalid Invitation</Text>

        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {error || "Invalid or missing invitation link."}
        </Text>

        <Text>
          Please contact your business owner to request a new invitation.
        </Text>

        <Button title="Back to Login" onPress={() => router.replace("/")} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        padding: 24,
        gap: 16,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={headingStyle}>Welcome to Calrizzler!</Text>

      <Text>Create your account to get started with your team.</Text>

      <View style={{ gap: 6 }}>
        <Text>First Name</Text>

        <TextInput
          accessibilityLabel="First Name"
          placeholder="First Name"
          autoCapitalize="words"
          autoComplete="given-name"
          value={firstName}
          onChangeText={(value) => {
            setFirstName(value);
            setError("");
          }}
          editable={!isSaving}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Last Name</Text>

        <TextInput
          accessibilityLabel="Last Name"
          placeholder="Last Name"
          autoCapitalize="words"
          autoComplete="family-name"
          value={lastName}
          onChangeText={(value) => {
            setLastName(value);
            setError("");
          }}
          editable={!isSaving}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Password</Text>

        <TextInput
          accessibilityLabel="Password"
          placeholder="Password"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            setError("");
          }}
          editable={!isSaving}
          style={inputStyle}
        />

        <Text style={hintStyle}>Password must be at least 15 characters.</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text>Confirm Password</Text>

        <TextInput
          accessibilityLabel="Confirm Password"
          placeholder="Confirm Password"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          value={passwordConfirmation}
          onChangeText={(value) => {
            setPasswordConfirmation(value);
            setError("");
          }}
          editable={!isSaving}
          style={inputStyle}
        />
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {error}
        </Text>
      ) : null}

      <Button
        title={isSaving ? "Creating Account..." : "Accept Invitation"}
        onPress={handleAcceptInvitation}
        disabled={isSaving}
      />

      <Button
        title="Back to Login"
        onPress={() => router.replace("/")}
        disabled={isSaving}
      />
    </ScrollView>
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
