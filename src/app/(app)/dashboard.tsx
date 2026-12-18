import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScrollView, Pressable, StyleSheet, Text, View } from "react-native";

import { AppointmentCalendar } from "@/components/AppointmentCalendar";
import { TeamHours } from "@/components/TeamHours";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { useAuth } from "@/auth/useAuth";
import { useDashboard } from "@/hooks/useDashboard";
import { useTheme } from "@/theme/useTheme";
import { brandColors } from "@/theme/colors";
import { typography } from "@/theme/typography";
import { radii, sizes, spacing } from "@/theme/tokens";

export default function DashboardScreen() {
  const { dashboard, error } = useDashboard();
  const { account, user } = useAuth();
  const { colors } = useTheme();

  if (error) {
    return <ErrorState message={error} />;
  }

  if (!dashboard) {
    return <LoadingState message="Loading dashboard..." />;
  }

  if (!account) {
    return <LoadingState message="Loading account settings..." />;
  }

  const canWrite = user?.role === "owner" || user?.role === "staff";

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.welcomePanel}>
        <Text style={styles.brand}>
          calrizzler
          <Text style={styles.brandPeriod}>.</Text>
        </Text>

        <View style={styles.greeting}>
          <Text accessibilityRole="header" style={styles.greetingText}>
            Hello, {dashboard.user.first_name || "there"}.
          </Text>

          <Text style={styles.businessName}>
            {dashboard.account.business_name}
          </Text>
        </View>

        {canWrite && (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: "/appointments/new",
                  params: { returnTo: "dashboard" },
                })
              }
              style={({ pressed }) => [
                styles.actionButton,
                styles.appointmentButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={24}
                color={brandColors.black}
              />

              <Text style={styles.actionText}>New Appointment</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/clients/new")}
              style={({ pressed }) => [
                styles.actionButton,
                styles.clientButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="person-add-outline"
                size={24}
                color={brandColors.black}
              />

              <Text style={styles.actionText}>New Client</Text>
            </Pressable>
          </View>
        )}
      </View>

      <AppointmentCalendar timezone={account.timezone} />

      <View style={styles.recentClientsPanel}>
        <View style={styles.recentClientsHeader}>
          <Text accessibilityRole="header" style={styles.panelHeading}>
            Recent Clients
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/clients")}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>View all clients</Text>
          </Pressable>
        </View>

        {dashboard.recent_clients.length > 0 ? (
          dashboard.recent_clients.map((client) => {
            const initials = [
              client.first_name?.charAt(0),
              client.last_name?.charAt(0),
            ]
              .filter(Boolean)
              .join("")
              .toUpperCase();

            return (
              <Pressable
                key={client.id}
                accessibilityRole="button"
                accessibilityLabel={`Open client ${client.first_name} ${client.last_name}`}
                onPress={() => router.push(`/clients/${client.id}`)}
                style={({ pressed }) => [
                  styles.clientCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.initials}>{initials}</Text>
                </View>

                <Text style={styles.clientName}>
                  {client.first_name} {client.last_name}
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={brandColors.black}
                />
              </Pressable>
            );
          })
        ) : (
          <Text style={styles.emptyText}>No recent clients.</Text>
        )}
      </View>

      <TeamHours users={dashboard.users} timezone={account.timezone} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: sizes.screenPadding,
    paddingBottom: spacing.huge,
    gap: sizes.sectionGap,
  },
  welcomePanel: {
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.card,
    padding: spacing.xl,
    gap: spacing.xl,
  },
  brand: {
    ...typography.screenHeading,
    letterSpacing: -1,
    color: brandColors.antiqueWhite,
  },
  brandPeriod: {
    color: brandColors.hotPink,
  },
  greeting: {
    gap: spacing.sm,
  },
  greetingText: {
    ...typography.display,
    color: brandColors.yellow,
  },
  businessName: {
    ...typography.body,
    color: brandColors.antiqueWhite,
  },
  actions: {
    gap: spacing.md,
  },
  actionButton: {
    minHeight: sizes.buttonHeight,
    borderRadius: radii.button,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
    gap: spacing.sm,
  },
  appointmentButton: {
    backgroundColor: brandColors.hotPink,
  },
  clientButton: {
    backgroundColor: brandColors.yellow,
  },
  actionText: {
    ...typography.button,
    color: brandColors.black,
  },
  recentClientsPanel: {
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.card,
    padding: sizes.cardPadding,
    gap: spacing.md,
  },
  recentClientsHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  panelHeading: {
    ...typography.sectionHeading,
    color: brandColors.antiqueWhite,
  },
  linkButton: {
    minHeight: sizes.minimumTouchTarget,
    justifyContent: "center",
  },
  linkText: {
    ...typography.label,
    color: brandColors.yellow,
  },
  clientCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: brandColors.yellow,
    borderRadius: radii.input,
    padding: spacing.md,
    gap: spacing.md,
  },
  avatar: {
    width: sizes.avatarMedium,
    height: sizes.avatarMedium,
    borderRadius: radii.round,
    backgroundColor: brandColors.midnightBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    ...typography.label,
    color: brandColors.yellow,
  },
  clientName: {
    ...typography.button,
    color: brandColors.black,
    flex: 1,
  },
  emptyText: {
    ...typography.body,
    color: brandColors.antiqueWhite,
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: 0.8,
  },
});
