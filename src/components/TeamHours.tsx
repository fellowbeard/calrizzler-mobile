import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { apiFetch, errorMessage } from "@/api/client";
import { getCalendarDateParts } from "@/utils/dateFormatting";
import type { DashboardTeamMember } from "@/types/dashboard";
import { useTheme } from "@/theme/useTheme";
import { brandColors } from "@/theme/colors";
import { typography } from "@/theme/typography";
import { radii, spacing, sizes } from "@/theme/tokens";

type WorkingHour = {
  id?: number;
  day_of_week: number | string;
  opens_at: string;
  closes_at: string;
  is_closed: boolean;
};

type TeamHoursProps = {
  users?: DashboardTeamMember[];
  timezone: string;
};

const EMPTY_USERS: DashboardTeamMember[] = [];

const DAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

const AVATAR_COLORS = [
  brandColors.yellow,
  brandColors.hotPink,
  brandColors.orange,
  brandColors.antiqueWhite,
];

function getDayHours(
  day: number,
  providerHours: WorkingHour[],
  businessHours: WorkingHour[]
) {
  const overrides = providerHours.filter(
    (hour) => Number(hour.day_of_week) === day
  );

  if (overrides.some((hour) => hour.is_closed)) {
    return [];
  }

  if (overrides.length > 0) {
    return overrides;
  }

  const inheritedHours = businessHours.filter(
    (hour) => Number(hour.day_of_week) === day
  );

  if (inheritedHours.some((hour) => hour.is_closed)) {
    return [];
  }

  return inheritedHours;
}

function getTodayIndex(timezone: string) {
  const now = new Date();

  if (!timezone) {
    return now.getDay();
  }

  const { year, month, day } = getCalendarDateParts(
    now.toISOString(),
    timezone
  );

  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function formatWorkingTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);

  const period = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;

  return `${displayHours}:${String(minutes).padStart(2, "0")} ${period}`;
}

function HoursDisplay({ hours }: { hours: WorkingHour[] }) {
  if (hours.length === 0) {
    return <Text style={styles.closed}>Closed</Text>;
  }

  const sortedHours = [...hours].sort((a, b) =>
    a.opens_at.localeCompare(b.opens_at)
  );

  return (
    <View style={styles.ranges}>
      {sortedHours.map((range, index) => (
        <Text key={range.id ?? index} style={styles.time}>
          {formatWorkingTime(range.opens_at)}
          {" – "}
          {formatWorkingTime(range.closes_at)}
        </Text>
      ))}
    </View>
  );
}

export function TeamHours({ users = EMPTY_USERS, timezone }: TeamHoursProps) {
  const { isDark } = useTheme();

  const [expanded, setExpanded] = useState(false);

  const [expandedUsers, setExpandedUsers] = useState<number[]>([]);

  const [businessHours, setBusinessHours] = useState<WorkingHour[]>([]);

  const [providerHours, setProviderHours] = useState<
    Record<number, WorkingHour[]>
  >({});

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      if (!expanded) return;

      let active = true;

      async function loadHours() {
        setIsLoading(true);
        setError("");

        try {
          const [business, ...providerSchedules] = await Promise.all([
            apiFetch<WorkingHour[]>("/api/v1/working_hours"),

            ...users.map((user) =>
              apiFetch<WorkingHour[]>(
                `/api/v1/users/${user.id}/user_working_hours`
              )
            ),
          ]);

          if (!active) return;

          const schedules: Record<number, WorkingHour[]> = {};

          users.forEach((user, index) => {
            schedules[user.id] = providerSchedules[index];
          });

          setBusinessHours(business);
          setProviderHours(schedules);
        } catch (requestError) {
          if (active) {
            setError(errorMessage(requestError, "Unable to load team hours."));
          }
        } finally {
          if (active) {
            setIsLoading(false);
          }
        }
      }

      void loadHours();

      return () => {
        active = false;
      };
    }, [users, expanded])
  );

  function toggleUser(userId: number) {
    setExpandedUsers((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
    );
  }

  const todayIndex = getTodayIndex(timezone);

  const todayLabel = DAYS.find((day) => day.value === todayIndex)?.label;

  return (
    <View style={[styles.container, isDark && styles.darkContainer]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={styles.summary}
      >
        <View style={styles.summaryText}>
          <Text style={styles.heading}>Team Hours</Text>

          <Text style={styles.description}>
            View your team&apos;s working schedules.
          </Text>
        </View>

        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={24}
          color={brandColors.yellow}
        />
      </Pressable>

      {expanded && (
        <View style={styles.content}>
          {isLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={brandColors.yellow} />

              <Text style={styles.description}>Loading team hours...</Text>
            </View>
          ) : error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : users.length === 0 ? (
            <Text style={styles.description}>No team members found.</Text>
          ) : (
            users.map((user, index) => {
              const schedule = providerHours[user.id] || [];

              const todayHours = getDayHours(
                todayIndex,
                schedule,
                businessHours
              );

              const initials = [
                user.first_name?.charAt(0),
                user.last_name?.charAt(0),
              ]
                .filter(Boolean)
                .join("")
                .toUpperCase();

              const isExpanded = expandedUsers.includes(user.id);

              return (
                <View key={user.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View
                      style={[
                        styles.avatar,
                        {
                          backgroundColor:
                            AVATAR_COLORS[index % AVATAR_COLORS.length],
                        },
                      ]}
                    >
                      <Text style={styles.initials}>{initials}</Text>
                    </View>

                    <Text style={styles.name}>
                      {user.first_name} {user.last_name}
                    </Text>
                  </View>

                  <View style={styles.todayPanel}>
                    <Text style={styles.todayLabel}>{todayLabel} · Today</Text>

                    <HoursDisplay hours={todayHours} />
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                    accessibilityLabel={`${isExpanded ? "Hide" : "View"} weekly hours for ${user.first_name} ${user.last_name}`}
                    onPress={() => toggleUser(user.id)}
                    style={styles.weekButton}
                  >
                    <Text style={styles.weekButtonText}>
                      {isExpanded ? "Hide weekly hours" : "View weekly hours"}
                    </Text>

                    <Ionicons
                      name={isExpanded ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={brandColors.yellow}
                    />
                  </Pressable>

                  {isExpanded && (
                    <View style={styles.weekContent}>
                      {DAYS.map((day) => {
                        const hours = getDayHours(
                          day.value,
                          schedule,
                          businessHours
                        );

                        return (
                          <View key={day.value} style={styles.dayRow}>
                            <Text style={styles.dayLabel}>{day.label}</Text>

                            <HoursDisplay hours={hours} />
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.card,
    padding: sizes.cardPadding,
    gap: spacing.lg,
  },
  darkContainer: {
    backgroundColor: brandColors.black,
    borderWidth: 1,
    borderColor: brandColors.royalBlue,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: sizes.minimumTouchTarget,
    gap: spacing.md,
  },
  summaryText: {
    flex: 1,
    gap: spacing.xs,
  },
  heading: {
    ...typography.sectionHeading,
    color: brandColors.antiqueWhite,
  },
  description: {
    ...typography.small,
    color: brandColors.antiqueWhite,
  },
  content: {
    gap: spacing.md,
  },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  card: {
    backgroundColor: brandColors.royalBlue,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: sizes.avatarMedium,
    height: sizes.avatarMedium,
    borderRadius: radii.round,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    ...typography.button,
    color: brandColors.black,
  },
  name: {
    ...typography.sectionHeading,
    color: brandColors.antiqueWhite,
    flex: 1,
  },
  todayPanel: {
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.input,
    padding: spacing.md,
    gap: spacing.sm,
  },
  todayLabel: {
    ...typography.label,
    color: brandColors.yellow,
  },
  ranges: {
    gap: spacing.xs,
  },
  time: {
    ...typography.small,
    color: brandColors.antiqueWhite,
  },
  closed: {
    ...typography.small,
    color: "#FFB88F",
  },
  weekButton: {
    minHeight: sizes.minimumTouchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  weekButtonText: {
    ...typography.label,
    color: brandColors.yellow,
  },
  weekContent: {
    gap: spacing.sm,
  },
  dayRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brandColors.antiqueWhite,
    paddingVertical: spacing.sm,
  },
  dayLabel: {
    ...typography.label,
    color: brandColors.antiqueWhite,
  },
  error: {
    ...typography.small,
    color: "#FFB4C2",
  },
});
