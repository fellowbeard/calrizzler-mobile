import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";

import { apiFetch } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { formatDuration } from "@/utils/durationFormatting";
import { formatTime, getCalendarDateParts } from "@/utils/dateFormatting";
import { useTheme } from "@/theme/useTheme";
import { brandColors } from "@/theme/colors";
import { typography, fontFamilies } from "@/theme/typography";
import { radii, spacing, sizes } from "@/theme/tokens";

type CalendarAppointment = {
  id: number;
  user_id: number;
  user_name: string;
  resource_id: number;
  resource_name: string | null;
  scheduled_at: string;
  duration_minutes: number;
  services?: { id: number; title: string }[];
  status: "scheduled" | "completed" | "canceled";
  notes?: string | null;
};

type AppointmentCalendarProps = {
  timezone: string;
};

type CalendarFilter = "all" | "mine";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AppointmentCalendar({ timezone }: AppointmentCalendarProps) {
  const { user } = useAuth();
  const { isDark } = useTheme();

  const [currentDate, setCurrentDate] = useState(() => {
    const parts = getCalendarDateParts(new Date().toISOString(), timezone);

    return new Date(parts.year, parts.month - 1, 1);
  });

  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [filter, setFilter] = useState<CalendarFilter>("all");
  const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const fetchCalendar = useCallback(async () => {
    try {
      const data = await apiFetch<CalendarAppointment[]>("/api/v1/calendar");

      setAppointments(data);
      setError("");
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load calendar."
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchCalendar();
    }, [fetchCalendar])
  );

  useEffect(() => {
    const updateNow = () => setNow(Date.now());

    const interval = setInterval(updateNow, 60_000);

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        updateNow();
        void fetchCalendar();
      }
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [fetchCalendar]);

  const visibleAppointments = useMemo(() => {
    return appointments.filter(
      (appointment) =>
        appointment.status !== "canceled" &&
        (filter === "all" || appointment.user_id === user?.id)
    );
  }, [appointments, filter, user?.id]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days: (Date | null)[] = [];

    for (let i = 0; i < firstDay.getDay(); i += 1) {
      days.push(null);
    }

    for (let day = 1; day <= lastDay.getDate(); day += 1) {
      days.push(new Date(year, month, day));
    }

    while (days.length % 7 !== 0) {
      days.push(null);
    }

    return days;
  }, [year, month]);

  const todayParts = useMemo(
    () => getCalendarDateParts(new Date(now).toISOString(), timezone),
    [now, timezone]
  );

  function appointmentsForDay(dayDate: Date | null) {
    if (!dayDate) return [];

    return visibleAppointments
      .filter((appointment) => {
        const parts = getCalendarDateParts(appointment.scheduled_at, timezone);

        return (
          parts.year === dayDate.getFullYear() &&
          parts.month === dayDate.getMonth() + 1 &&
          parts.day === dayDate.getDate()
        );
      })
      .sort(
        (a, b) =>
          new Date(a.scheduled_at).getTime() -
          new Date(b.scheduled_at).getTime()
      );
  }

  function isToday(dayDate: Date) {
    return (
      dayDate.getFullYear() === todayParts.year &&
      dayDate.getMonth() + 1 === todayParts.month &&
      dayDate.getDate() === todayParts.day
    );
  }

  function isPastDay(dayDate: Date) {
    const dateValue =
      dayDate.getFullYear() * 10000 +
      (dayDate.getMonth() + 1) * 100 +
      dayDate.getDate();

    const todayValue =
      todayParts.year * 10000 + todayParts.month * 100 + todayParts.day;

    return dateValue < todayValue;
  }

  function isPastAppointment(appointment: CalendarAppointment) {
    const endTime =
      new Date(appointment.scheduled_at).getTime() +
      appointment.duration_minutes * 60000;

    return endTime < now;
  }

  function canOpenAppointment(appointment: CalendarAppointment) {
    return appointment.user_id === user?.id && !isPastAppointment(appointment);
  }

  function appointmentEndTime(appointment: CalendarAppointment) {
    const end = new Date(
      new Date(appointment.scheduled_at).getTime() +
        appointment.duration_minutes * 60000
    );

    return formatTime(end.toISOString(), timezone);
  }

  function changeMonth(offset: number) {
    setCurrentDate(new Date(year, month + offset, 1));
  }

  function changeDay(offset: number) {
    if (!selectedDay) return;

    const nextDay = new Date(
      selectedDay.getFullYear(),
      selectedDay.getMonth(),
      selectedDay.getDate() + offset
    );

    setSelectedDay(nextDay);
    setCurrentDate(new Date(nextDay.getFullYear(), nextDay.getMonth(), 1));
  }

  const selectedDayAppointments = selectedDay
    ? appointmentsForDay(selectedDay)
    : [];

  return (
    <View style={styles.wrapper}>
      <View style={styles.filterRow}>
        {(["mine", "all"] as const).map((option) => (
          <Pressable
            key={option}
            onPress={() => setFilter(option)}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === option }}
            style={[
              styles.filterButton,
              filter === option && styles.activeFilter,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === option && styles.activeFilterText,
              ]}
            >
              {option === "mine" ? "My Appointments" : "All Appointments"}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.container, isDark && styles.darkContainer]}>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        {selectedDay ? (
          <View style={styles.dayView}>
            <Pressable
              onPress={() => setSelectedDay(null)}
              accessibilityRole="button"
              style={styles.backButton}
            >
              <Ionicons
                name="arrow-back"
                size={18}
                color={brandColors.yellow}
              />

              <Text style={styles.backButtonText}>Back to Month</Text>
            </Pressable>

            <View style={styles.header}>
              <NavigationButton
                label="Previous day"
                direction="back"
                onPress={() => changeDay(-1)}
              />

              <Text style={styles.dayTitle}>
                {selectedDay.toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </Text>

              <NavigationButton
                label="Next day"
                direction="forward"
                onPress={() => changeDay(1)}
              />
            </View>

            <Text style={styles.countHeading}>
              {selectedDayAppointments.length}{" "}
              {selectedDayAppointments.length === 1
                ? "Appointment"
                : "Appointments"}
            </Text>

            {selectedDayAppointments.length === 0 ? (
              <Text style={styles.emptyMessage}>
                No appointments for this day.
              </Text>
            ) : (
              selectedDayAppointments.map((appointment) => {
                const isOwn = appointment.user_id === user?.id;
                const canOpen = canOpenAppointment(appointment);
                const isPast = isPastAppointment(appointment);

                return (
                  <Pressable
                    key={appointment.id}
                    disabled={!canOpen}
                    onPress={() =>
                      router.push(`/appointments/${appointment.id}`)
                    }
                    accessibilityRole={canOpen ? "button" : undefined}
                    style={({ pressed }) => [
                      styles.dayAppointment,
                      isPast && styles.pastAppointment,
                      pressed && canOpen && styles.pressed,
                    ]}
                  >
                    <View style={styles.appointmentHeader}>
                      <Text style={styles.appointmentTime}>
                        {formatTime(appointment.scheduled_at, timezone)}
                        {" – "}
                        {appointmentEndTime(appointment)}
                      </Text>

                      {canOpen && (
                        <Ionicons
                          name="chevron-forward"
                          size={20}
                          color={brandColors.antiqueWhite}
                        />
                      )}
                    </View>

                    {!isOwn && (
                      <Text style={styles.appointmentDetail}>
                        Provider: {appointment.user_name}
                      </Text>
                    )}

                    {isOwn && (
                      <Text style={styles.appointmentDetail}>
                        Services:{" "}
                        {appointment.services
                          ?.map((service) => service.title)
                          .join(", ") || "None"}
                      </Text>
                    )}

                    <Text style={styles.appointmentDetail}>
                      Space: {appointment.resource_name ?? "Unassigned"}
                    </Text>

                    <Text style={styles.appointmentDetail}>
                      Duration: {formatDuration(appointment.duration_minutes)}
                    </Text>

                    {isOwn && appointment.notes?.trim() ? (
                      <Text style={styles.appointmentDetail}>
                        Notes: {appointment.notes}
                      </Text>
                    ) : null}

                    {!isOwn ? (
                      <Text style={styles.appointmentStatus}>
                        Taken · Other provider
                      </Text>
                    ) : isPast ? (
                      <Text style={styles.appointmentStatus}>
                        Past appointment
                      </Text>
                    ) : (
                      <Text style={styles.appointmentStatus}>
                        Tap to open appointment
                      </Text>
                    )}
                  </Pressable>
                );
              })
            )}
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <NavigationButton
                label="Previous month"
                direction="back"
                onPress={() => changeMonth(-1)}
              />

              <Text
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={styles.monthTitle}
              >
                {currentDate.toLocaleString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </Text>

              <NavigationButton
                label="Next month"
                direction="forward"
                onPress={() => changeMonth(1)}
              />
            </View>

            <View style={styles.weekdayRow}>
              {WEEKDAYS.map((weekday) => (
                <View key={weekday} style={styles.weekdayCell}>
                  <Text style={styles.weekdayText}>{weekday}</Text>
                </View>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarDays.map((dayDate, index) => {
                if (!dayDate) {
                  return <View key={`empty-${index}`} style={styles.daySlot} />;
                }

                const count = appointmentsForDay(dayDate).length;
                const today = isToday(dayDate);
                const past = isPastDay(dayDate);

                return (
                  <View
                    key={`${year}-${month}-${dayDate.getDate()}`}
                    style={styles.daySlot}
                  >
                    <Pressable
                      onPress={() => setSelectedDay(dayDate)}
                      accessibilityRole="button"
                      accessibilityLabel={`${dayDate.toDateString()}, ${count} appointments${today ? ", today" : ""}`}
                      style={({ pressed }) => [
                        styles.dayCell,
                        past && styles.pastDayCell,
                        today && styles.todayCell,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumber,
                          today && styles.todayDayNumber,
                        ]}
                      >
                        {dayDate.getDate()}
                      </Text>

                      {count > 0 && (
                        <View
                          style={[
                            styles.countPill,
                            past && styles.pastCountPill,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayCount,
                              past && styles.pastDayCount,
                            ]}
                          >
                            {count} {count === 1 ? "appt" : "appts"}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function NavigationButton({
  label,
  direction,
  onPress,
}: {
  label: string;
  direction: "back" | "forward";
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.navigationButton,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        name={direction === "back" ? "chevron-back" : "chevron-forward"}
        size={22}
        color={brandColors.black}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  container: {
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.card,
    padding: spacing.sm,
    gap: spacing.md,
  },
  darkContainer: {
    backgroundColor: brandColors.black,
    borderWidth: 1,
    borderColor: brandColors.royalBlue,
  },
  filterRow: {
    flexDirection: "row",
    backgroundColor: brandColors.midnightBlue,
    borderRadius: radii.card,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    minHeight: sizes.minimumTouchTarget,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: brandColors.antiqueWhite,
    alignItems: "center",
    justifyContent: "center",
  },
  activeFilter: {
    backgroundColor: brandColors.orange,
    borderColor: brandColors.orange,
  },
  filterText: {
    ...typography.caption,
    fontFamily: fontFamilies.medium,
    color: brandColors.antiqueWhite,
    textAlign: "center",
  },
  activeFilterText: {
    color: brandColors.black,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  navigationButton: {
    width: sizes.minimumTouchTarget,
    height: sizes.minimumTouchTarget,
    borderRadius: radii.input,
    backgroundColor: brandColors.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  monthTitle: {
    ...typography.sectionHeading,
    color: brandColors.antiqueWhite,
    flex: 1,
    textAlign: "center",
  },
  weekdayRow: {
    flexDirection: "row",
  },
  weekdayCell: {
    width: "14.2857%",
    alignItems: "center",
  },
  weekdayText: {
    ...typography.caption,
    fontFamily: fontFamilies.medium,
    color: brandColors.antiqueWhite,
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  daySlot: {
    width: "14.2857%",
    padding: 2,
  },
  dayCell: {
    minHeight: 62,
    paddingVertical: spacing.xs,
    paddingHorizontal: 1,
    borderRadius: radii.small,
    backgroundColor: brandColors.royalBlue,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  pastDayCell: {
    backgroundColor: brandColors.deepTeal,
  },
  todayCell: {
    borderColor: brandColors.yellow,
  },
  dayNumber: {
    ...typography.small,
    fontFamily: fontFamilies.bold,
    color: brandColors.antiqueWhite,
  },
  todayDayNumber: {
    color: brandColors.yellow,
  },
  countPill: {
    backgroundColor: brandColors.purple,
    borderRadius: radii.small,
    paddingHorizontal: 2,
    paddingVertical: 3,
    alignSelf: "stretch",
  },
  pastCountPill: {
    backgroundColor: brandColors.antiqueWhite,
  },
  dayCount: {
    fontFamily: fontFamilies.medium,
    fontSize: 9,
    color: brandColors.white,
    textAlign: "center",
  },
  pastDayCount: {
    color: brandColors.deepTeal,
  },
  dayView: {
    gap: spacing.md,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    minHeight: sizes.minimumTouchTarget,
    gap: spacing.sm,
  },
  backButtonText: {
    ...typography.label,
    color: brandColors.yellow,
  },
  dayTitle: {
    ...typography.label,
    color: brandColors.antiqueWhite,
    flex: 1,
    textAlign: "center",
  },
  countHeading: {
    ...typography.sectionHeading,
    color: brandColors.antiqueWhite,
  },
  dayAppointment: {
    backgroundColor: brandColors.purple,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pastAppointment: {
    backgroundColor: brandColors.deepTeal,
  },
  appointmentHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  appointmentTime: {
    ...typography.button,
    color: brandColors.white,
    flex: 1,
  },
  appointmentDetail: {
    ...typography.small,
    color: brandColors.white,
  },
  appointmentStatus: {
    ...typography.caption,
    fontFamily: fontFamilies.medium,
    color: brandColors.white,
  },
  pressed: {
    opacity: 0.75,
  },
  emptyMessage: {
    ...typography.small,
    paddingVertical: spacing.xxl,
    textAlign: "center",
    color: brandColors.antiqueWhite,
  },
  error: {
    ...typography.small,
    color: "#FFB4C2",
  },
});
