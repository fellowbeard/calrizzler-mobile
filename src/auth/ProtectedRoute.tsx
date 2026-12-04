import { Redirect, router } from "expo-router";
import { Button, Text, View } from "react-native";

import { LoadingState } from "@/components/LoadingState";
import { useAuth } from "@/auth/useAuth";

type ProtectedRouteProps = {
  children: React.ReactNode;
};

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const {
    token,
    user,
    account,
    isLoading,
    sessionError,
    retrySession,
    signOut,
  } = useAuth();

  async function handleLogout() {
    await signOut();
    router.replace("/");
  }

  if (isLoading) {
    return <LoadingState message="Checking login..." />;
  }

  if (!token) {
    return <Redirect href="/" />;
  }

  if (!user || !account || user.account_id !== account.id) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 24,
          gap: 16,
        }}
      >
        <Text accessibilityRole="alert">
          {sessionError || "Unable to load your business."}
        </Text>

        <Button title="Try Again" onPress={retrySession} />

        <Button title="Log Out" onPress={handleLogout} />
      </View>
    );
  }

  if (user.role === "owner" && account.onboarding_required) {
    return <Redirect href="/onboarding" />;
  }

  return <>{children}</>;
}
