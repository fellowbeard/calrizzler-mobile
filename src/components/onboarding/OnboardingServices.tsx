import { useRef, useState } from "react";
import { Button, Keyboard, ScrollView, Text, View } from "react-native";

import {
  ServiceForm,
  type ServiceFormValues,
} from "@/components/forms/ServiceForm";
import { LoadingState } from "@/components/LoadingState";
import { useServices } from "@/hooks/useServices";
import { useCreateService } from "@/hooks/useCreateService";
import { formatDuration } from "@/utils/durationFormatting";

type OnboardingServicesProps = {
  onComplete: () => Promise<void>;
  isAdvancing: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

export function OnboardingServices({
  onComplete,
  isAdvancing,
  onSaveStart,
  onSaveEnd,
}: OnboardingServicesProps) {
  const {
    services,
    error: loadError,
    isLoading,
    refreshServices,
  } = useServices();

  const { createService, error: createError, isSaving } = useCreateService();

  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);

  const isBusy = isSaving || isSubmitting || isAdvancing || isLoading;

  async function handleCreate(values: ServiceFormValues) {
    if (isBusy || submittingRef.current) return;

    if (onSaveStart && !onSaveStart()) return;

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const service = await createService(values);

      if (!service) return;

      Keyboard.dismiss();
      setShowForm(false);

      await refreshServices();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      onSaveEnd?.();
    }
  }

  function handleCancel() {
    if (isBusy || submittingRef.current) return;

    Keyboard.dismiss();
    setShowForm(false);
  }

  if (isLoading) {
    return <LoadingState message="Loading services..." />;
  }

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 16,
        paddingBottom: 48,
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <Text>
        Add the services your business offers, including their prices and
        appointment durations.
      </Text>

      {loadError ? (
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="alert" style={{ color: "red" }}>
            {loadError}
          </Text>

          <Button
            title="Try Again"
            onPress={() => refreshServices()}
            disabled={isBusy}
          />
        </View>
      ) : (
        <>
          {services.length === 0 ? (
            <Text>No services yet.</Text>
          ) : (
            services.map((service) => (
              <View
                key={service.id}
                style={{
                  padding: 16,
                  borderWidth: 1,
                  borderRadius: 8,
                  gap: 6,
                }}
              >
                <Text style={{ fontSize: 18 }}>{service.title}</Text>

                <Text>
                  ${service.price} —{" "}
                  {formatDuration(Number(service.duration_minutes))}
                </Text>
              </View>
            ))
          )}

          {showForm ? (
            <View style={{ gap: 12 }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "600",
                }}
              >
                New Service
              </Text>

              <ServiceForm
                submitLabel="Create Service"
                isSaving={isBusy}
                error={createError}
                onSubmit={handleCreate}
              />

              <Button title="Cancel" onPress={handleCancel} disabled={isBusy} />
            </View>
          ) : (
            <Button
              title="New Service"
              onPress={() => setShowForm(true)}
              disabled={isBusy}
            />
          )}

          {services.length === 0 && (
            <Text>Add at least one service before continuing.</Text>
          )}

          <Button
            title={isAdvancing ? "Saving..." : "Continue"}
            onPress={onComplete}
            disabled={isBusy || showForm || services.length === 0}
            color="#FF6B1A"
          />
        </>
      )}
    </ScrollView>
  );
}
