import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, router } from "expo-router";
import {
  ActivityIndicator,
  Button,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { useZipLookup } from "@/hooks/useZipLookup";
import { TIMEZONE_OPTIONS } from "@/utils/dateFormatting";
import { DAYS, formatTime, sortRanges } from "@/utils/hours";

type WorkingHour = {
  id: number;
  day_of_week: number;
  opens_at: string;
  closes_at: string;
};

function formatStreetAddress(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

type BusinessInformationProps = {
  onboarding?: boolean;
  onComplete?: () => Promise<void>;
  isAdvancing?: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

export default function BusinessInformation({
  onboarding = false,
  onComplete,
  isAdvancing = false,
  onSaveStart,
  onSaveEnd,
}: BusinessInformationProps) {
  const { user, account, refreshAccount } = useAuth();

  const isOwner = user?.role === "owner";

  const [isEditing, setIsEditing] = useState(onboarding);

  const [businessName, setBusinessName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");

  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccessMessage, setSettingsSuccessMessage] = useState("");
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const savingRef = useRef(false);

  const { lookupZip, cancelLookup, isLookingUpZip, zipError } = useZipLookup();

  const [workingHours, setWorkingHours] = useState<WorkingHour[]>([]);
  const [isLoadingHours, setIsLoadingHours] = useState(true);
  const [hoursError, setHoursError] = useState("");

  useEffect(() => {
    if (!account) return;

    cancelLookup();

    setBusinessName(account.business_name ?? "");
    setTimezone(account.timezone ?? "America/Denver");
    setPhone(account.phone ?? "");
    setAddressLine1(account.address_line1 ?? "");
    setAddressLine2(account.address_line2 ?? "");
    setCity(account.city ?? "");
    setState(account.state ?? "");
    setPostalCode(account.postal_code ?? "");
  }, [account, cancelLookup]);

  useFocusEffect(
    useCallback(() => {
      if (onboarding) return;

      let active = true;

      setIsLoadingHours(true);
      setHoursError("");

      apiFetch("/api/v1/working_hours")
        .then((response) => {
          if (!active) return;
          setWorkingHours(response as WorkingHour[]);
        })
        .catch((requestError: Error) => {
          if (active) setHoursError(requestError.message);
        })
        .finally(() => {
          if (active) setIsLoadingHours(false);
        });

      return () => {
        active = false;
      };
    }, [onboarding])
  );

  function resetForm() {
    if (!account) return;

    setBusinessName(account.business_name ?? "");
    setTimezone(account.timezone ?? "America/Denver");
    setPhone(account.phone ?? "");
    setAddressLine1(account.address_line1 ?? "");
    setAddressLine2(account.address_line2 ?? "");
    setCity(account.city ?? "");
    setState(account.state ?? "");
    setPostalCode(account.postal_code ?? "");
  }

  function handleCancelEditing() {
    cancelLookup();
    resetForm();
    setSettingsError("");
    setIsEditing(false);
  }

  function handleZipChange(value: string) {
    const zip = value.replace(/\D/g, "").slice(0, 5);

    setPostalCode(zip);

    void lookupZip(zip, ({ city, state }) => {
      setCity(city);
      setState(state);
    });
  }

  function handleCityChange(value: string) {
    cancelLookup();
    setCity(value);
  }

  function handleStateChange(value: string) {
    cancelLookup();
    setState(value);
  }

  async function handleSaveSettings() {
    if (!isOwner || isSavingSettings || isAdvancing || savingRef.current) {
      return;
    }

    if (onSaveStart && !onSaveStart()) return;

    savingRef.current = true;

    try {
      cancelLookup();

      setSettingsError("");
      setSettingsSuccessMessage("");
      setIsSavingSettings(true);

      await apiFetch("/api/v1/account", {
        method: "PATCH",
        body: JSON.stringify({
          account: {
            business_name: businessName,
            timezone,
            phone,
            address_line1: formatStreetAddress(addressLine1),
            address_line2: addressLine2.trim(),
            city: city.trim(),
            state: state.trim().toUpperCase(),
            postal_code: postalCode,
          },
        }),
      });

      await refreshAccount();

      if (onboarding) {
        await onComplete?.();
      } else {
        setIsEditing(false);
        setSettingsSuccessMessage("Business information updated.");
      }
    } catch (requestError) {
      setSettingsError(
        errorMessage(requestError, "Unable to update business information.")
      );
    } finally {
      savingRef.current = false;
      setIsSavingSettings(false);
      onSaveEnd?.();
    }
  }

  const hasContactInformation = Boolean(
    account?.phone ||
    account?.address_line1 ||
    account?.address_line2 ||
    account?.city ||
    account?.state ||
    account?.postal_code
  );

  const cityState = [account?.city, account?.state].filter(Boolean).join(", ");

  const cityStateZip = [cityState, account?.postal_code]
    .filter(Boolean)
    .join(" ");

  const addressLines = [
    account?.address_line1,
    account?.address_line2,
    cityStateZip,
  ].filter(Boolean);

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 24,
        paddingBottom: 48,
      }}
      keyboardShouldPersistTaps="handled"
    >
      {!onboarding && (
        <Text style={{ fontSize: 24, fontWeight: "bold" }}>
          Business Information
        </Text>
      )}

      {!isOwner && (
        <Text>Only account owners can edit business information.</Text>
      )}

      {!isEditing ? (
        <View style={{ gap: 18 }}>
          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Business Name</Text>
            <Text style={valueStyle}>
              {account?.business_name || "Not provided"}
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Timezone</Text>
            <Text style={valueStyle}>
              {TIMEZONE_OPTIONS.find(
                (option) => option.value === account?.timezone
              )?.label ??
                account?.timezone ??
                "Not provided"}
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Business Phone</Text>
            <Text style={valueStyle}>{account?.phone || "Not provided"}</Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Business Address</Text>

            {addressLines.length > 0 ? (
              <View>
                {addressLines.map((line, index) => (
                  <Text key={index} style={valueStyle}>
                    {line}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={valueStyle}>Not provided</Text>
            )}
          </View>

          {settingsSuccessMessage ? (
            <Text style={{ color: "#1A4040" }} accessibilityRole="alert">
              {settingsSuccessMessage}
            </Text>
          ) : null}

          {isOwner && (
            <Pressable
              onPress={() => {
                cancelLookup();
                resetForm();
                setSettingsError("");
                setSettingsSuccessMessage("");
                setIsEditing(true);
              }}
              accessibilityRole="button"
              style={primaryButtonStyle}
            >
              <Text style={primaryButtonTextStyle}>
                {hasContactInformation
                  ? "Update Business Information"
                  : "Add Business Information"}
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Business Name</Text>
            <TextInput
              value={businessName}
              onChangeText={setBusinessName}
              editable={!isSavingSettings && !isAdvancing}
              placeholder="Business name"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Timezone</Text>
            <View style={{ borderWidth: 1, borderRadius: 8 }}>
              <Picker
                selectedValue={timezone}
                onValueChange={setTimezone}
                enabled={!isSavingSettings && !isAdvancing}
              >
                {TIMEZONE_OPTIONS.map((option) => (
                  <Picker.Item
                    key={option.value}
                    label={option.label}
                    value={option.value}
                  />
                ))}
              </Picker>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Business Phone</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              editable={!isSavingSettings && !isAdvancing}
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="Business phone number"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Street Address</Text>
            <TextInput
              value={addressLine1}
              onChangeText={setAddressLine1}
              editable={!isSavingSettings && !isAdvancing}
              autoCapitalize="words"
              autoComplete="street-address"
              placeholder="123 Main Street"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>Address Line 2</Text>
            <TextInput
              value={addressLine2}
              onChangeText={setAddressLine2}
              editable={!isSavingSettings && !isAdvancing}
              autoCapitalize="words"
              placeholder="Suite, unit, etc. (optional)"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>ZIP Code</Text>
            <TextInput
              value={postalCode}
              onChangeText={handleZipChange}
              editable={!isSavingSettings && !isAdvancing}
              keyboardType="number-pad"
              maxLength={5}
              placeholder="70130"
              style={inputStyle}
            />

            {isLookingUpZip ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ActivityIndicator size="small" />
                <Text>Looking up ZIP code...</Text>
              </View>
            ) : null}

            {zipError ? (
              <Text style={{ color: "red" }}>
                {zipError} You can enter the city and state manually.
              </Text>
            ) : null}
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>City</Text>
            <TextInput
              value={city}
              onChangeText={handleCityChange}
              editable={!isSavingSettings && !isAdvancing}
              autoCapitalize="words"
              placeholder="City"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={labelStyle}>State</Text>
            <TextInput
              value={state}
              onChangeText={handleStateChange}
              editable={!isSavingSettings && !isAdvancing}
              autoCapitalize="characters"
              maxLength={2}
              placeholder="LA"
              style={inputStyle}
            />
          </View>

          {settingsError ? (
            <Text style={{ color: "red" }} accessibilityRole="alert">
              {settingsError}
            </Text>
          ) : null}

          <Button
            title={
              isSavingSettings || isAdvancing
                ? "Saving..."
                : onboarding
                  ? "Save & Continue"
                  : "Save Changes"
            }
            onPress={handleSaveSettings}
            disabled={isSavingSettings || isAdvancing}
          />

          {!onboarding && (
            <Button
              title="Cancel"
              onPress={handleCancelEditing}
              disabled={isSavingSettings || isAdvancing}
            />
          )}
        </View>
      )}

      {!onboarding && (
        <View
          style={{
            borderTopWidth: 1,
            paddingTop: 24,
            gap: 16,
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: "600" }}>
            Business Hours
          </Text>

          {isLoadingHours ? (
            <Text>Loading business hours...</Text>
          ) : hoursError ? (
            <Text style={{ color: "red" }}>{hoursError}</Text>
          ) : workingHours.length === 0 ? (
            <Text>No business hours configured.</Text>
          ) : (
            DAYS.map((day) => {
              const ranges = sortRanges(
                workingHours.filter(
                  (record) => Number(record.day_of_week) === day.value
                )
              );

              return (
                <View
                  key={day.value}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <Text style={{ fontWeight: "600", flex: 1 }}>
                    {day.label}
                  </Text>

                  <View
                    style={{
                      flex: 2,
                      alignItems: "flex-end",
                    }}
                  >
                    {ranges.length === 0 ? (
                      <Text>Closed</Text>
                    ) : (
                      ranges.map((range) => (
                        <Text key={range.id}>
                          {formatTime(range.opens_at)} –{" "}
                          {formatTime(range.closes_at)}
                        </Text>
                      ))
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}

      {!onboarding && isOwner && (
        <Pressable
          onPress={() => router.push("/settings/business-hours")}
          accessibilityRole="button"
          style={{
            alignSelf: "flex-start",
            paddingVertical: 12,
          }}
        >
          <Text
            style={{
              color: "#007AFF",
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            {workingHours.length > 0
              ? "Update Business Hours"
              : "Add Business Hours"}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderRadius: 8,
  padding: 12,
  fontSize: 16,
};

const labelStyle = {
  fontSize: 14,
  fontWeight: "600" as const,
};

const valueStyle = {
  fontSize: 16,
};

const primaryButtonStyle = {
  backgroundColor: "#0D0D5B",
  padding: 14,
  borderRadius: 8,
  alignItems: "center" as const,
};

const primaryButtonTextStyle = {
  color: "white",
  fontWeight: "600" as const,
};
