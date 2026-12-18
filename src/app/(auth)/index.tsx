import { useEffect, useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { LoadingState } from "@/components/LoadingState";
import type { LoginResponse } from "@/types/auth";
import { isValidEmail } from "@/utils/formValidation";
import { brandColors } from "@/theme/colors";
import { typography } from "@/theme/typography";
import { radii, sizes, spacing } from "@/theme/tokens";

type NextStep = "login" | "register" | "invitation";

type IdentifyResponse = {
  next_step: NextStep;
};

type Identification = {
  email: string;
  nextStep: NextStep;
};

const EMAIL_CHECK_DELAY = 200;

export default function WelcomeScreen() {
  const { token, isLoading, signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [identification, setIdentification] = useState<Identification | null>(
    null
  );

  const normalizedEmail = email.trim().toLowerCase();

  const currentEmailRef = useRef("");
  const mountedRef = useRef(true);
  const loggingInRef = useRef(false);
  const requestVersionRef = useRef(0);
  const emailCheckTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const continuingRef = useRef(false);

  const lookupCacheRef = useRef(new Map<string, NextStep>());

  const pendingRequestsRef = useRef(new Map<string, Promise<NextStep>>());

  const passwordInputRef = useRef<TextInput>(null);

  const nextStep =
    identification?.email === normalizedEmail ? identification.nextStep : null;

  const isExistingAccount = nextStep === "login";
  const hasInvitation = nextStep === "invitation";

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, []);

  async function identifyEmail(address: string): Promise<NextStep> {
    const cached = lookupCacheRef.current.get(address);

    if (cached) {
      return cached;
    }

    const pending = pendingRequestsRef.current.get(address);

    if (pending) {
      return pending;
    }

    const request = apiFetch<IdentifyResponse>("/api/v1/auth/identify", {
      method: "POST",
      auth: false,
      body: JSON.stringify({
        email: address,
      }),
    })
      .then((data) => {
        if (
          data.next_step !== "login" &&
          data.next_step !== "register" &&
          data.next_step !== "invitation"
        ) {
          throw new Error("Unable to identify your account.");
        }

        lookupCacheRef.current.set(address, data.next_step);

        return data.next_step;
      })
      .finally(() => {
        pendingRequestsRef.current.delete(address);
      });

    pendingRequestsRef.current.set(address, request);

    return request;
  }

  async function checkEmail(address: string): Promise<NextStep | null> {
    if (!isValidEmail(address)) {
      return null;
    }

    const requestVersion = ++requestVersionRef.current;

    setIsChecking(true);
    setError("");

    try {
      const result = await identifyEmail(address);

      if (
        !mountedRef.current ||
        currentEmailRef.current !== address ||
        requestVersionRef.current !== requestVersion
      ) {
        return null;
      }

      setIdentification({
        email: address,
        nextStep: result,
      });

      return result;
    } catch (error) {
      if (
        mountedRef.current &&
        currentEmailRef.current === address &&
        requestVersionRef.current === requestVersion
      ) {
        setError(
          errorMessage(error, "Unable to check your email. Please try again.")
        );
      }

      return null;
    } finally {
      if (mountedRef.current && requestVersionRef.current === requestVersion) {
        setIsChecking(false);
      }
    }
  }

  useEffect(() => {
    if (isLoading || token || !isValidEmail(normalizedEmail)) {
      return;
    }

    emailCheckTimeoutRef.current = setTimeout(() => {
      emailCheckTimeoutRef.current = null;
      void checkEmail(normalizedEmail);
    }, EMAIL_CHECK_DELAY);

    return () => {
      if (emailCheckTimeoutRef.current !== null) {
        clearTimeout(emailCheckTimeoutRef.current);
        emailCheckTimeoutRef.current = null;
      }
    };

    // Email discovery only runs when the normalized
    // address or authentication state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedEmail, isLoading, token]);

  function handleEmailChange(value: string) {
    const address = value.trim().toLowerCase();

    setEmail(value);

    if (address === currentEmailRef.current) {
      return;
    }

    currentEmailRef.current = address;
    requestVersionRef.current += 1;

    setIdentification(null);
    setPassword("");
    setShowPassword(false);
    setIsChecking(false);
    setError("");
  }

  function handlePasswordChange(value: string) {
    setPassword(value);
    setError("");
  }

  async function handleLogin() {
    if (loggingInRef.current) return;

    setError("");

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    loggingInRef.current = true;
    setIsLoggingIn(true);

    try {
      const data = await apiFetch<LoginResponse>("/api/v1/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });

      await signIn(data.token);
    } catch (error) {
      if (mountedRef.current) {
        setError(errorMessage(error, "Unable to log in."));
      }
    } finally {
      loggingInRef.current = false;

      if (mountedRef.current) {
        setIsLoggingIn(false);
      }
    }
  }

  async function handleContinue() {
    if (isChecking || loggingInRef.current || continuingRef.current) {
      return;
    }

    setError("");

    if (!isValidEmail(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (isExistingAccount) {
      await handleLogin();
      return;
    }

    if (emailCheckTimeoutRef.current !== null) {
      clearTimeout(emailCheckTimeoutRef.current);
      emailCheckTimeoutRef.current = null;
    }

    continuingRef.current = true;

    try {
      const result = nextStep ?? (await checkEmail(normalizedEmail));

      if (!mountedRef.current || currentEmailRef.current !== normalizedEmail) {
        return;
      }

      if (result === "register") {
        router.push({
          pathname: "/register",
          params: {
            email: normalizedEmail,
          },
        });
      }
    } finally {
      continuingRef.current = false;
    }
  }

  const buttonLabel = isLoggingIn
    ? "Logging in..."
    : isExistingAccount
      ? "Log in"
      : "Continue";

  const isBusy = isChecking || isLoggingIn;

  if (isLoading) {
    return <LoadingState message="Checking login..." />;
  }

  if (token) {
    return <Redirect href="/dashboard" />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandSection}>
            <Text accessibilityLabel="Calrizzler" style={styles.brand}>
              calrizzler
              <Text style={styles.brandPeriod}>.</Text>
            </Text>

            <Image
              source={require("../../../assets/images/brand-calendar.svg")}
              style={styles.artwork}
              contentFit="contain"
              accessible={false}
            />

            <View style={styles.tagline}>
              <Text style={styles.taglineText}>Your time.</Text>

              <Text style={styles.taglineText}>Your people.</Text>

              <Text style={styles.taglineText}>Your business.</Text>
            </View>
          </View>

          <View style={styles.form}>
            <Text accessibilityRole="header" style={styles.heading}>
              Sign in or Join now...
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Email address</Text>

              <View style={styles.inputContainer}>
                <TextInput
                  accessibilityLabel="Email address"
                  placeholder="you@example.com"
                  placeholderTextColor="#626D6D"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  keyboardType="email-address"
                  returnKeyType={isExistingAccount ? "next" : "go"}
                  value={email}
                  onChangeText={handleEmailChange}
                  onSubmitEditing={() => {
                    if (isExistingAccount) {
                      passwordInputRef.current?.focus();
                    } else {
                      void handleContinue();
                    }
                  }}
                  editable={!isLoggingIn}
                  style={styles.input}
                />

                {isChecking ? (
                  <View
                    accessibilityLabel="Checking email"
                    style={styles.inputAccessory}
                  >
                    <ActivityIndicator
                      size="small"
                      color={brandColors.deepTeal}
                    />
                  </View>
                ) : null}
              </View>
            </View>

            {isExistingAccount ? (
              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>

                <View style={styles.inputContainer}>
                  <TextInput
                    ref={passwordInputRef}
                    accessibilityLabel="Password"
                    placeholder="Enter your password"
                    placeholderTextColor="#626D6D"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    returnKeyType="go"
                    value={password}
                    onChangeText={handlePasswordChange}
                    onSubmitEditing={handleLogin}
                    editable={!isLoggingIn}
                    style={styles.input}
                  />

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? "Hide password" : "Show password"
                    }
                    disabled={isLoggingIn}
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.inputAccessory}
                  >
                    <Ionicons
                      name={showPassword ? "eye-off-outline" : "eye-outline"}
                      size={22}
                      color={brandColors.deepTeal}
                    />
                  </Pressable>
                </View>
              </View>
            ) : null}

            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}

            {hasInvitation ? (
              <View accessibilityLiveRegion="polite" style={styles.invitation}>
                <Text style={styles.invitationHeading}>
                  You&apos;ve been invited!
                </Text>

                <Text style={styles.invitationText}>
                  Check your email for your Calrizzler invitation to finish
                  setting up your account.
                </Text>

                <Text style={styles.invitationText}>
                  Can&apos;t find it? Contact the person who invited you.
                </Text>
              </View>
            ) : null}

            {!hasInvitation ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={buttonLabel}
                accessibilityState={{
                  disabled: isBusy,
                  busy: isBusy,
                }}
                disabled={isBusy}
                onPress={handleContinue}
                style={({ pressed }) => [
                  styles.button,
                  pressed && styles.buttonPressed,
                  isBusy && styles.buttonDisabled,
                ]}
              >
                {isLoggingIn ? (
                  <ActivityIndicator color={brandColors.black} />
                ) : null}

                <Text style={styles.buttonText}>{buttonLabel}</Text>
              </Pressable>
            ) : null}

            {isExistingAccount ? (
              <Pressable
                accessibilityRole="button"
                disabled={isLoggingIn}
                onPress={() => router.push("/forgot-password")}
                style={styles.forgotPassword}
              >
                <Text style={styles.link}>Forgot your password?</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: brandColors.midnightBlue,
  },
  keyboardContainer: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    alignSelf: "center",
    width: "100%",
    maxWidth: 480,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
    gap: spacing.xxxl,
  },
  brandSection: {
    gap: spacing.xl,
  },
  brand: {
    ...typography.brand,
    color: brandColors.antiqueWhite,
  },
  brandPeriod: {
    color: brandColors.hotPink,
  },
  artwork: {
    width: "100%",
    aspectRatio: 350 / 250,
    borderRadius: radii.input,
  },
  tagline: {
    gap: 0,
  },
  taglineText: {
    ...typography.display,
    color: brandColors.yellow,
  },
  form: {
    gap: spacing.lg,
  },
  heading: {
    ...typography.screenHeading,
    color: brandColors.antiqueWhite,
  },
  field: {
    gap: spacing.sm,
  },
  label: {
    ...typography.label,
    color: brandColors.antiqueWhite,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: sizes.inputHeight,
    backgroundColor: brandColors.antiqueWhite,
    borderRadius: radii.input,
  },
  input: {
    ...typography.body,
    flex: 1,
    minHeight: sizes.inputHeight,
    color: brandColors.black,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  inputAccessory: {
    width: sizes.inputHeight,
    minHeight: sizes.inputHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    ...typography.small,
    color: "#FFB4C2",
  },
  button: {
    minHeight: sizes.buttonHeight,
    borderRadius: radii.button,
    backgroundColor: brandColors.hotPink,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    padding: spacing.md,
    gap: spacing.sm,
  },
  buttonText: {
    ...typography.button,
    color: brandColors.black,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  forgotPassword: {
    minHeight: sizes.minimumTouchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  link: {
    ...typography.label,
    color: brandColors.yellow,
  },
  invitation: {
    backgroundColor: brandColors.deepTeal,
    padding: spacing.lg,
    borderRadius: radii.card,
    gap: spacing.sm,
  },
  invitationHeading: {
    ...typography.sectionHeading,
    color: brandColors.yellow,
  },
  invitationText: {
    ...typography.small,
    color: brandColors.antiqueWhite,
  },
});
