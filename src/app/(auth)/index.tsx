import { useState } from "react";
import { Redirect, router } from "expo-router";
import { Button, Text, TextInput, View } from "react-native";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { LoadingState } from "@/components/LoadingState";
import type { LoginResponse } from "@/types/auth";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const { token, isLoading, signIn } = useAuth();

  async function handleLogin() {
    if (isLoggingIn) return;

    setError("");
    setIsLoggingIn(true);

    try {
      const data = await apiFetch<LoginResponse>("/api/v1/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          email,
          password,
        }),
      });

      await signIn(data.token);
    } catch (error) {
      setError(errorMessage(error, "Unable to log in."));
    } finally {
      setIsLoggingIn(false);
    }
  }

  if (isLoading) {
    return <LoadingState message="Checking login..." />;
  }

  if (token) {
    return <Redirect href="/dashboard" />;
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
      <Text style={{ fontSize: 32, fontWeight: "bold" }}>Calrizzler</Text>

      <TextInput
        accessibilityLabel="Email"
        placeholder="Email"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={{
          borderWidth: 1,
          padding: 12,
          borderRadius: 8,
        }}
      />

      <TextInput
        accessibilityLabel="Password"
        placeholder="Password"
        secureTextEntry
        autoComplete="current-password"
        value={password}
        onChangeText={setPassword}
        style={{
          borderWidth: 1,
          padding: 12,
          borderRadius: 8,
        }}
      />

      {error ? (
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {error}
        </Text>
      ) : null}

      <Button
        title={isLoggingIn ? "Logging in..." : "Log In"}
        onPress={handleLogin}
        disabled={isLoggingIn}
      />

      <Button
        title="Forgot Password?"
        onPress={() => router.push("/forgot-password")}
        disabled={isLoggingIn}
      />

      <Button
        title="Create an Account"
        onPress={() => router.push("/register")}
        disabled={isLoggingIn}
      />
    </View>
  );
}
