import { useEffect, useRef, useState } from "react";
import { Button, Text, TextInput, View } from "react-native";
import { Picker } from "@react-native-picker/picker";

import { formatDuration } from "@/utils/durationFormatting";

const HOUR_OPTIONS = Array.from({ length: 13 }, (_, index) => index);

const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, index) => index);

export type ServiceFormValues = {
  title: string;
  price: string;
  duration_minutes: string;
  description: string;
};

type ServiceFormInitialValues = {
  title?: string | null;
  price?: string | number | null;
  duration_minutes?: string | number;
  description?: string | null;
};

type ServiceFormProps = {
  initialValues?: ServiceFormInitialValues;
  submitLabel: string;
  isSaving: boolean;
  error?: string;
  onSubmit: (values: ServiceFormValues) => void | Promise<void>;
};

type FieldErrors = {
  title?: string;
  price?: string;
  duration?: string;
};

export function ServiceForm({
  initialValues,
  submitLabel,
  isSaving,
  error,
  onSubmit,
}: ServiceFormProps) {
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [durationHours, setDurationHours] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [description, setDescription] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [showServerError, setShowServerError] = useState(true);

  const titleRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!initialValues) return;

    setTitle(initialValues.title || "");
    setPrice(String(initialValues.price ?? ""));

    const initialDuration = Number(initialValues.duration_minutes ?? 0);

    setDurationHours(Math.floor(initialDuration / 60));
    setDurationMinutes(initialDuration % 60);
    setDescription(initialValues.description || "");
  }, [initialValues]);

  const totalDurationMinutes = durationHours * 60 + durationMinutes;

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));

    setShowServerError(false);
  }

  function handleTitleChange(value: string) {
    setTitle(value);
    clearFieldError("title");
  }

  function handlePriceChange(value: string) {
    setPrice(value);
    clearFieldError("price");
  }

  function validateForm(): boolean {
    const errors: FieldErrors = {};
    const normalizedPrice = price.trim();

    if (!title.trim()) {
      errors.title = "Service name can't be blank.";
    }

    if (!normalizedPrice) {
      errors.price = "Price is required.";
    } else if (
      !/^\d+(\.\d{1,2})?$/.test(normalizedPrice) ||
      !Number.isFinite(Number(normalizedPrice))
    ) {
      errors.price = "Please enter a valid price (e.g. 25.00).";
    }

    if (totalDurationMinutes <= 0) {
      errors.duration = "Duration must be greater than 0 minutes.";
    }

    setFieldErrors(errors);

    if (errors.title) {
      titleRef.current?.focus();
    } else if (errors.price) {
      priceRef.current?.focus();
    }

    return Object.keys(errors).length === 0;
  }

  function handleSubmit() {
    if (isSaving) return;

    setShowServerError(false);

    if (!validateForm()) return;

    setShowServerError(true);

    onSubmit({
      title: title.trim(),
      price: price.trim(),
      duration_minutes: String(totalDurationMinutes),
      description: description.trim(),
    });
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Text>Title</Text>

        <TextInput
          ref={titleRef}
          placeholder="Title"
          value={title}
          onChangeText={handleTitleChange}
          editable={!isSaving}
          accessibilityLabel="Service title"
          style={{
            borderWidth: 1,
            borderColor: fieldErrors.title ? "#DC2626" : "#000000",
            padding: 12,
            borderRadius: 8,
          }}
        />

        {fieldErrors.title ? (
          <Text accessibilityRole="alert" style={{ color: "#DC2626" }}>
            {fieldErrors.title}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 6 }}>
        <Text>Price</Text>

        <TextInput
          ref={priceRef}
          placeholder="0.00"
          value={price}
          onChangeText={handlePriceChange}
          keyboardType="decimal-pad"
          editable={!isSaving}
          accessibilityLabel="Service price"
          style={{
            borderWidth: 1,
            borderColor: fieldErrors.price ? "#DC2626" : "#000000",
            padding: 12,
            borderRadius: 8,
          }}
        />

        {fieldErrors.price ? (
          <Text accessibilityRole="alert" style={{ color: "#DC2626" }}>
            {fieldErrors.price}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 6 }}>
        <Text>Duration</Text>

        <View
          style={{
            flexDirection: "row",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 6 }}>
            <Text>Hours</Text>

            <View
              style={{
                borderWidth: 1,
                borderColor: fieldErrors.duration ? "#DC2626" : "#000000",
                borderRadius: 8,
              }}
            >
              <Picker
                selectedValue={durationHours}
                enabled={!isSaving}
                onValueChange={(value) => {
                  setDurationHours(Number(value));
                  clearFieldError("duration");
                }}
              >
                {HOUR_OPTIONS.map((hour) => (
                  <Picker.Item key={hour} label={String(hour)} value={hour} />
                ))}
              </Picker>
            </View>
          </View>

          <View style={{ flex: 1, gap: 6 }}>
            <Text>Minutes</Text>

            <View
              style={{
                borderWidth: 1,
                borderColor: fieldErrors.duration ? "#DC2626" : "#000000",
                borderRadius: 8,
              }}
            >
              <Picker
                selectedValue={durationMinutes}
                enabled={!isSaving}
                onValueChange={(value) => {
                  setDurationMinutes(Number(value));
                  clearFieldError("duration");
                }}
              >
                {MINUTE_OPTIONS.map((minute) => (
                  <Picker.Item
                    key={minute}
                    label={String(minute)}
                    value={minute}
                  />
                ))}
              </Picker>
            </View>
          </View>
        </View>

        {totalDurationMinutes > 0 ? (
          <Text>Duration: {formatDuration(totalDurationMinutes)}</Text>
        ) : (
          <Text accessibilityRole="alert" style={{ color: "#DC2626" }}>
            Duration must be greater than 0 minutes.
          </Text>
        )}
      </View>

      <View style={{ gap: 6 }}>
        <Text>Description</Text>

        <TextInput
          placeholder="Description"
          value={description}
          onChangeText={(value) => {
            setDescription(value);
            setShowServerError(false);
          }}
          editable={!isSaving}
          multiline
          style={{
            borderWidth: 1,
            padding: 12,
            borderRadius: 8,
            minHeight: 100,
            textAlignVertical: "top",
          }}
        />
      </View>

      {error && showServerError ? (
        <Text accessibilityRole="alert" style={{ color: "#DC2626" }}>
          {error}
        </Text>
      ) : null}

      <Button
        title={isSaving ? "Saving..." : submitLabel}
        onPress={handleSubmit}
        disabled={isSaving}
      />
    </View>
  );
}
