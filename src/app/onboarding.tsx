import { useRef, useState } from "react";
import { Redirect, router } from "expo-router";
import { Button, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { LoadingState } from "@/components/LoadingState";

import BusinessInformation from "@/components/settings/BusinessInformation";
import BusinessHours from "@/components/settings/BusinessHours";

import { OnboardingSpaces } from "@/components/onboarding/OnboardingSpaces";
import { OnboardingServices } from "@/components/onboarding/OnboardingServices";
import { OnboardingInviteTeam } from "@/components/onboarding/OnboardingInviteTeam";

import type { Account } from "@/types/account";

const STEPS = [
  {
    title: "Welcome",
    description: "",
  },
  {
    title: "Business Information",
    description: "Tell us a little more about your business.",
  },
  {
    title: "Business Hours",
    description: "Let us know when your business is open.",
  },
  {
    title: "Spaces",
    description: "Add the spaces or equipment used for appointments.",
  },
  {
    title: "Services",
    description: "Add the services your business offers.",
  },
  {
    title: "Invite Your Team",
    description: "Bring your team on board, or do this later.",
  },
  {
    title: "You're All Set!",
    description: "You're ready to start using Calrizzler.",
  },
];

type AdvancementError = {
  step: number;
  message: string;
};

export default function OnboardingScreen() {
  const {
    token,
    user,
    account,
    isLoading,
    sessionError,
    retrySession,
    updateAccount,
    signOut,
  } = useAuth();

  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isChildSaving, setIsChildSaving] = useState(false);

  const [advancementError, setAdvancementError] =
    useState<AdvancementError | null>(null);

  const [logoutError, setLogoutError] = useState("");

  const advancingRef = useRef(false);
  const loggingOutRef = useRef(false);
  const childSavingRef = useRef(false);

  const step = account?.onboarding_step;

  const isBusy = isAdvancing || isLoggingOut;
  const isLogoutDisabled = isBusy || isChildSaving;

  const currentAdvancementError =
    advancementError?.step === step ? advancementError : null;

  function handleSaveStart(): boolean {
    if (
      advancingRef.current ||
      loggingOutRef.current ||
      childSavingRef.current
    ) {
      return false;
    }

    childSavingRef.current = true;
    setIsChildSaving(true);

    return true;
  }

  function handleSaveEnd() {
    childSavingRef.current = false;
    setIsChildSaving(false);
  }

  async function nextStep() {
    if (
      advancingRef.current ||
      loggingOutRef.current ||
      !token ||
      user?.role !== "owner" ||
      !account?.onboarding_required ||
      typeof step !== "number" ||
      !Number.isInteger(step) ||
      !STEPS[step]
    ) {
      return;
    }

    const attemptedStep = step;

    advancingRef.current = true;
    setIsAdvancing(true);
    setAdvancementError(null);
    setLogoutError("");

    try {
      const updatedAccount = await apiFetch<Account>(
        "/api/v1/account/advance_onboarding",
        {
          method: "PATCH",
          body: JSON.stringify({
            current_step: attemptedStep,
          }),
        }
      );

      updateAccount(updatedAccount);
    } catch (requestError) {
      if (
        requestError instanceof ApiError &&
        (requestError.code === "onboarding_step_mismatch" ||
          requestError.code === "onboarding_already_completed")
      ) {
        try {
          const updatedAccount = await apiFetch<Account>("/api/v1/account");

          updateAccount(updatedAccount);

          if (
            updatedAccount.onboarding_step === attemptedStep &&
            updatedAccount.onboarding_required
          ) {
            setAdvancementError({
              step: attemptedStep,
              message: "Unable to advance onboarding. Please try again.",
            });
          }
        } catch (refreshError) {
          setAdvancementError({
            step: attemptedStep,
            message: errorMessage(
              refreshError,
              "Unable to refresh your onboarding progress."
            ),
          });
        }
      } else {
        setAdvancementError({
          step: attemptedStep,
          message: errorMessage(
            requestError,
            "Unable to save your onboarding progress."
          ),
        });
      }
    } finally {
      advancingRef.current = false;
      setIsAdvancing(false);
    }
  }

  async function retryAdvance() {
    if (
      !currentAdvancementError ||
      currentAdvancementError.step !== step ||
      isBusy ||
      childSavingRef.current
    ) {
      return;
    }

    await nextStep();
  }

  async function handleLogout() {
    if (
      advancingRef.current ||
      loggingOutRef.current ||
      childSavingRef.current
    ) {
      return;
    }

    loggingOutRef.current = true;
    setIsLoggingOut(true);
    setLogoutError("");

    try {
      await signOut();

      setAdvancementError(null);

      router.replace("/");
    } catch (requestError) {
      setLogoutError(errorMessage(requestError, "Unable to log out."));
    } finally {
      loggingOutRef.current = false;
      setIsLoggingOut(false);
    }
  }

  if (isLoading) {
    return <LoadingState message="Checking login..." />;
  }

  if (!token) {
    return <Redirect href="/" />;
  }

  if (!user || !account || user.account_id !== account.id) {
    return (
      <SafeAreaView style={styles.recovery}>
        <Text>{sessionError || "Unable to load your business."}</Text>

        {logoutError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {logoutError}
          </Text>
        ) : null}

        <Button
          title="Try Again"
          onPress={retrySession}
          disabled={isLogoutDisabled}
        />

        <Button
          title={isLoggingOut ? "Logging Out..." : "Log Out"}
          onPress={handleLogout}
          disabled={isLogoutDisabled}
        />
      </SafeAreaView>
    );
  }

  if (user.role !== "owner" || !account.onboarding_required) {
    return <Redirect href="/dashboard" />;
  }

  if (typeof step !== "number" || !Number.isInteger(step) || !STEPS[step]) {
    return (
      <SafeAreaView style={styles.recovery}>
        <Text accessibilityRole="alert">
          Unable to load your onboarding step.
        </Text>

        {logoutError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {logoutError}
          </Text>
        ) : null}

        <Button
          title="Try Again"
          onPress={retrySession}
          disabled={isLogoutDisabled}
        />

        <Button
          title={isLoggingOut ? "Logging Out..." : "Log Out"}
          onPress={handleLogout}
          disabled={isLogoutDisabled}
        />
      </SafeAreaView>
    );
  }

  const currentStep = STEPS[step];

  function renderStep() {
    switch (step) {
      case 0:
        return (
          <ScrollView contentContainerStyle={styles.stepContent}>
            <Text style={styles.bodyText}>
              Your account for{" "}
              <Text style={styles.bold}>{account?.business_name}</Text> is
              ready.
            </Text>

            <Text style={styles.bodyText}>
              We&apos;ll walk you through a few simple steps to get your
              business up and running.
            </Text>

            <View style={styles.checklist}>
              <Text>✓ Personalize your business</Text>
              <Text>✓ Set your business hours</Text>
              <Text>✓ Add your spaces</Text>
              <Text>✓ Create your services</Text>
              <Text>✓ Invite your team</Text>
            </View>

            <Button
              title="Let's Get Started"
              onPress={nextStep}
              disabled={isBusy}
              color="#FF6B1A"
            />
          </ScrollView>
        );

      case 1:
        return (
          <BusinessInformation
            onboarding
            onComplete={nextStep}
            isAdvancing={isBusy}
            onSaveStart={handleSaveStart}
            onSaveEnd={handleSaveEnd}
          />
        );

      case 2:
        return (
          <BusinessHours
            onboarding
            onComplete={nextStep}
            isAdvancing={isBusy}
            onSaveStart={handleSaveStart}
            onSaveEnd={handleSaveEnd}
          />
        );

      case 3:
        return (
          <OnboardingSpaces
            onComplete={nextStep}
            isAdvancing={isBusy}
            onSaveStart={handleSaveStart}
            onSaveEnd={handleSaveEnd}
          />
        );

      case 4:
        return (
          <OnboardingServices
            onComplete={nextStep}
            isAdvancing={isBusy}
            onSaveStart={handleSaveStart}
            onSaveEnd={handleSaveEnd}
          />
        );

      case 5:
        return (
          <OnboardingInviteTeam
            onComplete={nextStep}
            isAdvancing={isBusy}
            onSaveStart={handleSaveStart}
            onSaveEnd={handleSaveEnd}
          />
        );

      case 6:
        return (
          <ScrollView contentContainerStyle={styles.stepContent}>
            <Text style={styles.bodyText}>
              <Text style={styles.bold}>{account?.business_name}</Text> is set
              up and ready to go.
            </Text>

            <Text style={styles.bodyText}>
              You can now start adding clients, scheduling appointments, and
              managing your business.
            </Text>

            <Button
              title="Go to My Dashboard"
              onPress={nextStep}
              disabled={isBusy}
              color="#FF6B1A"
            />
          </ScrollView>
        );

      default:
        return (
          <View style={styles.stepContent}>
            <Text accessibilityRole="alert">
              Unable to display this onboarding step.
            </Text>

            <Button
              title="Try Again"
              onPress={retrySession}
              disabled={isLogoutDisabled}
            />
          </View>
        );
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brand}>calrizzler.</Text>

        <View style={styles.headerActions}>
          <Text>
            Step {step + 1} of {STEPS.length}
          </Text>

          <Button
            title={isLoggingOut ? "Logging Out..." : "Log Out"}
            onPress={handleLogout}
            disabled={isLogoutDisabled}
          />
        </View>
      </View>

      <View
        style={styles.progress}
        accessibilityRole="progressbar"
        accessibilityLabel="Onboarding progress"
        accessibilityValue={{
          min: 0,
          max: STEPS.length,
          now: step + 1,
        }}
      >
        {STEPS.map((item, index) => (
          <View
            key={item.title}
            style={[
              styles.progressSegment,
              index <= step && styles.activeSegment,
            ]}
          />
        ))}
      </View>

      <View style={styles.stepHeader}>
        <Text accessibilityRole="header" style={styles.heading}>
          {step === 0
            ? `Welcome to Calrizzler, ${user.first_name}!`
            : currentStep.title}
        </Text>

        {currentStep.description ? (
          <Text style={styles.bodyText}>{currentStep.description}</Text>
        ) : null}
      </View>

      {logoutError ? (
        <View style={styles.messages}>
          <Text accessibilityRole="alert" style={styles.error}>
            {logoutError}
          </Text>
        </View>
      ) : null}

      {currentAdvancementError ? (
        <View style={styles.messages}>
          <Text accessibilityRole="alert" style={styles.error}>
            {currentAdvancementError.message}
          </Text>

          <Button
            title="Retry Continue"
            onPress={retryAdvance}
            disabled={isBusy || isChildSaving}
          />
        </View>
      ) : null}

      {isAdvancing ? (
        <Text style={styles.saving}>Saving your progress...</Text>
      ) : null}

      <View style={styles.content} key={step}>
        {renderStep()}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  recovery: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  brand: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#FF6B1A",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progress: {
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 4,
    backgroundColor: "#D1D1D1",
  },
  activeSegment: {
    backgroundColor: "#FF6B1A",
  },
  stepHeader: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    gap: 8,
  },
  heading: {
    fontSize: 26,
    fontWeight: "bold",
  },
  bodyText: {
    fontSize: 16,
    lineHeight: 24,
  },
  bold: {
    fontWeight: "bold",
  },
  content: {
    flex: 1,
  },
  stepContent: {
    padding: 24,
    paddingBottom: 48,
    gap: 20,
  },
  checklist: {
    gap: 12,
  },
  messages: {
    paddingHorizontal: 24,
    gap: 8,
  },
  error: {
    color: "red",
  },
  saving: {
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
});
