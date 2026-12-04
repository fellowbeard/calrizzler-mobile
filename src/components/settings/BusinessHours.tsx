import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import {
  Button,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { Ionicons } from "@expo/vector-icons";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import {
  DAYS,
  DEFAULT_RANGE,
  TIME_OPTIONS,
  formatRanges,
  normalizeTime,
  validateRanges,
  type TimeRange,
} from "@/utils/hours";

type WorkingHour = {
  id: number;
  day_of_week: number;
  opens_at: string;
  closes_at: string;
};

type ScheduleDay = {
  label: string;
  value: number;
  isOpen: boolean;
  customized: boolean;
  ranges: TimeRange[];
};

type ScheduleError = {
  day: number;
  message: string;
};

type BusinessHoursProps = {
  onboarding?: boolean;
  onComplete?: () => Promise<void>;
  isAdvancing?: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

function initialSchedule(): ScheduleDay[] {
  return DAYS.map((day, index) => ({
    ...day,
    isOpen: index < 5,
    customized: false,
    ranges: [{ ...DEFAULT_RANGE }],
  }));
}

function buildSchedule(records: WorkingHour[]): ScheduleDay[] {
  return DAYS.map((day) => {
    const ranges = records
      .filter((record) => Number(record.day_of_week) === day.value)
      .map((record) => ({
        opens_at: normalizeTime(record.opens_at),
        closes_at: normalizeTime(record.closes_at),
      }))
      .sort((a, b) => a.opens_at.localeCompare(b.opens_at));

    return {
      ...day,
      isOpen: ranges.length > 0,
      customized: true,
      ranges: ranges.length ? ranges : [{ ...DEFAULT_RANGE }],
    };
  });
}

function serializeSchedule(schedule: ScheduleDay[]) {
  return schedule.flatMap((day) =>
    day.isOpen
      ? day.ranges.map(({ opens_at, closes_at }) => ({
          day_of_week: day.value,
          opens_at,
          closes_at,
        }))
      : []
  );
}

function validateSchedule(schedule: ScheduleDay[]): ScheduleError | null {
  for (const day of schedule) {
    if (!day.isOpen) continue;

    const message = validateRanges(day.ranges);

    if (message) {
      return {
        day: day.value,
        message: `${day.label}: ${message}`,
      };
    }
  }

  return null;
}

function dayHasChanges(day: ScheduleDay, savedDay: ScheduleDay) {
  return (
    JSON.stringify(serializeSchedule([day])) !==
    JSON.stringify(serializeSchedule([savedDay]))
  );
}

export default function BusinessHours({
  onboarding = false,
  onComplete,
  isAdvancing = false,
  onSaveStart,
  onSaveEnd,
}: BusinessHoursProps) {
  const { user } = useAuth();

  const isOwner = user?.role === "owner";

  const [schedule, setSchedule] = useState(initialSchedule);

  const [savedSchedule, setSavedSchedule] = useState<ScheduleDay[]>(() =>
    buildSchedule([])
  );

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState("");
  const [errorDay, setErrorDay] = useState<number | null>(null);

  const [expandedDay, setExpandedDay] = useState<number | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const dayPositions = useRef<Record<number, number>>({});
  const savingRef = useRef(false);

  const isBusy = isSaving || isAdvancing;

  useEffect(() => {
    let active = true;

    async function loadHours() {
      setIsLoading(true);
      setLoadError("");

      try {
        const records = await apiFetch<WorkingHour[]>("/api/v1/working_hours");

        if (!active) return;

        const persistedSchedule = buildSchedule(records);

        setSavedSchedule(persistedSchedule);

        setSchedule(
          records.length
            ? persistedSchedule
            : onboarding
              ? initialSchedule()
              : persistedSchedule
        );

        setExpandedDay(null);
      } catch (requestError) {
        if (active) {
          setLoadError(
            errorMessage(requestError, "Unable to load business hours.")
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadHours();

    return () => {
      active = false;
    };
  }, [loadAttempt, onboarding]);

  function clearMessages() {
    setError("");
    setErrorDay(null);
  }

  function scrollToDay(day: number) {
    const position = dayPositions.current[day];

    if (position === undefined) return;

    scrollRef.current?.scrollTo({
      y: Math.max(0, position - 20),
      animated: true,
    });
  }

  function showValidationError(validationError: ScheduleError) {
    setError(validationError.message);
    setErrorDay(validationError.day);
    setExpandedDay(validationError.day);
    scrollToDay(validationError.day);
  }

  function updateDay(
    dayIndex: number,
    updater: (day: ScheduleDay) => ScheduleDay
  ) {
    if (isBusy) return;

    clearMessages();

    setSchedule((previous) => {
      const updated = previous.map((day) => ({
        ...day,
        ranges: day.ranges.map((range) => ({ ...range })),
      }));

      updated[dayIndex] = updater(updated[dayIndex]);

      if (dayIndex === 0) {
        const monday = updated[0];

        return updated.map((day, index) => {
          if (index === 0 || day.customized) return day;

          return {
            ...day,
            isOpen: monday.isOpen,
            ranges: monday.ranges.map((range) => ({
              ...range,
            })),
          };
        });
      }

      updated[dayIndex] = {
        ...updated[dayIndex],
        customized: true,
      };

      return updated;
    });
  }

  function updateRange(
    dayIndex: number,
    rangeIndex: number,
    field: "opens_at" | "closes_at",
    value: string
  ) {
    updateDay(dayIndex, (day) => ({
      ...day,
      ranges: day.ranges.map((range, index) =>
        index === rangeIndex ? { ...range, [field]: value } : range
      ),
    }));
  }

  function toggleDay(dayIndex: number, isOpen: boolean) {
    updateDay(dayIndex, (day) => ({
      ...day,
      isOpen,
      ranges:
        isOpen && !day.ranges.length ? [{ ...DEFAULT_RANGE }] : day.ranges,
    }));
  }

  function addRange(dayIndex: number) {
    updateDay(dayIndex, (day) => ({
      ...day,
      ranges: [
        ...day.ranges,
        {
          opens_at: "13:00",
          closes_at: "17:00",
        },
      ],
    }));
  }

  function removeRange(dayIndex: number, rangeIndex: number) {
    updateDay(dayIndex, (day) => {
      const ranges = day.ranges.filter((_, index) => index !== rangeIndex);

      return {
        ...day,
        isOpen: ranges.length > 0,
        ranges,
      };
    });
  }

  function resetToMonday(dayIndex: number) {
    if (isBusy) return;

    clearMessages();

    setSchedule((previous) =>
      previous.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              isOpen: previous[0].isOpen,
              customized: false,
              ranges: previous[0].ranges.map((range) => ({
                ...range,
              })),
            }
          : day
      )
    );
  }

  async function persistSchedule(nextSchedule: ScheduleDay[]) {
    await apiFetch("/api/v1/working_hours/replace", {
      method: "PUT",
      body: JSON.stringify({
        working_hours: serializeSchedule(nextSchedule),
      }),
    });

    setSavedSchedule(nextSchedule);
  }

  async function handleSaveDay(dayIndex: number) {
    if (!isOwner || isBusy || savingRef.current || loadError) {
      return;
    }

    const editedDay = schedule[dayIndex];

    // Monday also saves days currently inheriting its hours.
    const affectedDays = new Set(
      schedule
        .filter(
          (day, index) =>
            index === dayIndex || (dayIndex === 0 && !day.customized)
        )
        .map((day) => day.value)
    );

    const nextSchedule = savedSchedule.map((savedDay) => {
      if (!affectedDays.has(savedDay.value)) {
        return savedDay;
      }

      return schedule.find((day) => day.value === savedDay.value) ?? savedDay;
    });

    const validationError = validateSchedule(nextSchedule);

    if (validationError) {
      showValidationError(validationError);
      return;
    }

    if (onSaveStart && !onSaveStart()) return;

    savingRef.current = true;
    setIsSaving(true);
    clearMessages();

    try {
      await persistSchedule(nextSchedule);

      // Keep unrelated unsaved edits in the current schedule.
      setExpandedDay(null);
    } catch (requestError) {
      setError(errorMessage(requestError));
      setErrorDay(editedDay.value);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      onSaveEnd?.();
    }
  }

  async function handleSave() {
    if (!isOwner || isBusy || savingRef.current || loadError) {
      return;
    }

    const validationError = validateSchedule(schedule);

    if (validationError) {
      showValidationError(validationError);
      return;
    }

    if (onSaveStart && !onSaveStart()) return;

    savingRef.current = true;
    setIsSaving(true);
    clearMessages();

    try {
      await persistSchedule(schedule);

      setExpandedDay(null);

      if (onboarding) {
        await onComplete?.();
      } else {
        router.replace("/settings");
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
      onSaveEnd?.();
    }
  }

  if (isLoading) {
    return (
      <View style={{ padding: 24 }}>
        <Text>Loading business hours...</Text>
      </View>
    );
  }

  if (loadError) {
    return (
      <View style={{ padding: 24, gap: 12 }}>
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {loadError}
        </Text>

        <Button
          title="Try Again"
          onPress={() => setLoadAttempt((previous) => previous + 1)}
        />
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={{
        padding: 24,
        gap: 20,
        paddingBottom: 48,
      }}
    >
      {!onboarding && (
        <Text style={{ fontSize: 24, fontWeight: "bold" }}>Business Hours</Text>
      )}

      <Text>
        {isOwner
          ? "Set Monday's hours first. Other days inherit changes until customized."
          : "These are the business's regular operating hours."}
      </Text>

      {error && errorDay === null ? (
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {error}
        </Text>
      ) : null}

      {schedule.map((day, dayIndex) => {
        const isExpanded = expandedDay === day.value;

        const savedDay = savedSchedule[dayIndex];

        const hasChanges = dayHasChanges(day, savedDay);

        return (
          <View
            key={day.value}
            onLayout={(event) => {
              dayPositions.current[day.value] = event.nativeEvent.layout.y;
            }}
            style={{
              borderWidth: 1,
              borderRadius: 8,
              padding: 16,
              gap: 12,
            }}
          >
            {isOwner ? (
              <Pressable
                disabled={isBusy}
                onPress={() =>
                  setExpandedDay((current) =>
                    current === day.value ? null : day.value
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`${day.label} business hours`}
                accessibilityState={{
                  expanded: isExpanded,
                }}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingVertical: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: "600",
                  }}
                >
                  {day.label}
                </Text>

                <Ionicons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={22}
                  color="#000"
                />
              </Pressable>
            ) : (
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "600",
                }}
              >
                {day.label}
              </Text>
            )}

            {!isExpanded && (
              <View style={{ gap: 4 }}>
                <Text style={{ color: "#666" }}>
                  {day.isOpen ? formatRanges(day.ranges) : "Closed"}
                </Text>

                {isOwner && hasChanges && (
                  <Text style={{ color: "#B45309" }}>Unsaved changes</Text>
                )}
              </View>
            )}

            {isOwner && isExpanded && (
              <>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text>{day.isOpen ? "Open" : "Closed"}</Text>

                  <Switch
                    value={day.isOpen}
                    onValueChange={(value) => toggleDay(dayIndex, value)}
                    disabled={isBusy}
                  />
                </View>

                {errorDay === day.value && error ? (
                  <Text accessibilityRole="alert" style={{ color: "red" }}>
                    {error}
                  </Text>
                ) : null}

                {day.isOpen &&
                  day.ranges.map((range, rangeIndex) => (
                    <View
                      key={rangeIndex}
                      style={{
                        borderTopWidth: rangeIndex > 0 ? 1 : 0,
                        paddingTop: rangeIndex > 0 ? 12 : 0,
                        gap: 8,
                      }}
                    >
                      <Text>Opens</Text>

                      <Picker
                        selectedValue={range.opens_at}
                        enabled={!isBusy}
                        onValueChange={(value) =>
                          updateRange(dayIndex, rangeIndex, "opens_at", value)
                        }
                      >
                        {TIME_OPTIONS.map((option) => (
                          <Picker.Item
                            key={option.value}
                            label={option.label}
                            value={option.value}
                          />
                        ))}
                      </Picker>

                      <Text>Closes</Text>

                      <Picker
                        selectedValue={range.closes_at}
                        enabled={!isBusy}
                        onValueChange={(value) =>
                          updateRange(dayIndex, rangeIndex, "closes_at", value)
                        }
                      >
                        {TIME_OPTIONS.map((option) => (
                          <Picker.Item
                            key={option.value}
                            label={option.label}
                            value={option.value}
                          />
                        ))}
                      </Picker>

                      <Button
                        title="Remove Range"
                        disabled={isBusy}
                        onPress={() => removeRange(dayIndex, rangeIndex)}
                      />
                    </View>
                  ))}

                {day.isOpen && (
                  <Button
                    title="+ Add Hours"
                    disabled={isBusy}
                    onPress={() => addRange(dayIndex)}
                  />
                )}

                {dayIndex > 0 && day.customized && (
                  <Button
                    title="Use Monday's Hours"
                    disabled={isBusy}
                    onPress={() => resetToMonday(dayIndex)}
                  />
                )}

                <Button
                  title={isSaving ? "Saving..." : "Save Range"}
                  disabled={isBusy}
                  onPress={() => handleSaveDay(dayIndex)}
                />
              </>
            )}
          </View>
        );
      })}

      {isOwner && (
        <Button
          title={
            isBusy
              ? "Saving..."
              : onboarding
                ? "Save & Continue"
                : "Save Business Hours"
          }
          disabled={isBusy}
          onPress={handleSave}
        />
      )}
    </ScrollView>
  );
}
