import { useState } from "react";
import { router } from "expo-router";
import {
  Button,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { ValidatedEmailInput } from "@/components/ValidatedEmailInput";
import type { RegisterResponse } from "@/types/auth";
import { isValidEmail } from "@/utils/formValidation";

const MINIMUM_PASSWORD_LENGTH = 15;

export default function RegisterScreen() {
  const { signIn } = useAuth();

  const [businessName, setBusinessName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleRegister() {
    if (isSaving) return;

    setError("");

    if (!businessName.trim()) {
      setError("Enter your business name.");
      return;
    }

    if (!firstName.trim() || !lastName.trim()) {
      setError("Enter your first and last name.");
      return;
    }

    if (!isValidEmail(email)) {
      setError("Enter a valid email address.");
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

    setIsSaving(true);

    let registrationSucceeded = false;

    try {
      const data = await apiFetch<RegisterResponse>("/api/v1/register", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          account: {
            business_name: businessName.trim(),
          },
          user: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            password,
            password_confirmation: passwordConfirmation,
          },
        }),
      });

      registrationSucceeded = true;

      await signIn(data.token);

      router.replace("/dashboard");
    } catch (error) {
      if (registrationSucceeded) {
        setError(
          "Your account was created, but automatic login failed. Please return to Log In."
        );
      } else {
        setError(errorMessage(error, "Unable to create account."));
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>Calrizzler</Text>

        <Text style={styles.heading}>Create Your Account</Text>

        <Text style={styles.description}>
          Let&apos;s get your business up and running.
        </Text>

        <View style={styles.field}>
          <Text>Business Name</Text>
          <TextInput
            accessibilityLabel="Business Name"
            placeholder="Business Name"
            value={businessName}
            onChangeText={setBusinessName}
            autoCapitalize="words"
            autoComplete="organization"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text>First Name</Text>
          <TextInput
            accessibilityLabel="First Name"
            placeholder="First Name"
            value={firstName}
            onChangeText={setFirstName}
            autoCapitalize="words"
            autoComplete="given-name"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text>Last Name</Text>
          <TextInput
            accessibilityLabel="Last Name"
            placeholder="Last Name"
            value={lastName}
            onChangeText={setLastName}
            autoCapitalize="words"
            autoComplete="family-name"
            style={styles.input}
          />
        </View>

        <ValidatedEmailInput value={email} onChangeText={setEmail} />

        <View style={styles.field}>
          <Text>Password</Text>
          <TextInput
            accessibilityLabel="Password"
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            style={styles.input}
          />

          <Text style={styles.hint}>
            Password must be at least 15 characters.
          </Text>
        </View>

        <View style={styles.field}>
          <Text>Confirm Password</Text>
          <TextInput
            accessibilityLabel="Confirm Password"
            placeholder="Confirm Password"
            value={passwordConfirmation}
            onChangeText={setPasswordConfirmation}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            style={styles.input}
          />
        </View>

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Button
          title={isSaving ? "Creating Account..." : "Create Account"}
          onPress={handleRegister}
          disabled={isSaving}
        />

        <Button
          title="Already have an account? Log In"
          onPress={() => router.replace("/")}
          disabled={isSaving}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  brand: {
    fontSize: 32,
    fontWeight: "bold",
  },
  heading: {
    fontSize: 24,
    fontWeight: "600",
  },
  description: {
    fontSize: 16,
  },
  field: {
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: "#999",
    padding: 12,
    borderRadius: 8,
  },
  hint: {
    fontSize: 12,
    color: "#666",
  },
  error: {
    color: "red",
  },
});
