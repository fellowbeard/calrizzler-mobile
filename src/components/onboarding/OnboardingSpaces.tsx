import { useRef, useState } from "react";
import { Button, ScrollView, Text, View } from "react-native";

import { ResourceForm } from "@/components/forms/ResourceForm";
import { LoadingState } from "@/components/LoadingState";
import { useResources } from "@/hooks/useResources";
import { useCreateResource } from "@/hooks/useCreateResource";

type OnboardingSpacesProps = {
  onComplete: () => Promise<void>;
  isAdvancing: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

export function OnboardingSpaces({
  onComplete,
  isAdvancing,
  onSaveStart,
  onSaveEnd,
}: OnboardingSpacesProps) {
  const {
    resources,
    error: loadError,
    isLoading,
    refreshResources,
  } = useResources();

  const { createResource, error: createError, isSaving } = useCreateResource();

  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);

  const isBusy = isSaving || isSubmitting || isAdvancing || isLoading;

  async function handleCreate(values: { name: string }) {
    if (isBusy || submittingRef.current) return;

    if (onSaveStart && !onSaveStart()) return;

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const resource = await createResource(values);

      if (!resource) return;

      setShowForm(false);

      await refreshResources();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      onSaveEnd?.();
    }
  }

  if (isLoading) {
    return <LoadingState message="Loading spaces..." />;
  }

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 16,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text>
        Spaces are the rooms, chairs, equipment, or other physical areas used
        for appointments.
      </Text>

      {loadError ? (
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="alert" style={{ color: "red" }}>
            {loadError}
          </Text>

          <Button
            title="Try Again"
            onPress={refreshResources}
            disabled={isBusy}
          />
        </View>
      ) : (
        <>
          {resources.length === 0 ? (
            <Text>No spaces yet.</Text>
          ) : (
            resources.map((resource) => (
              <View
                key={resource.id}
                style={{
                  padding: 16,
                  borderWidth: 1,
                  borderRadius: 8,
                }}
              >
                <Text style={{ fontSize: 18 }}>{resource.name}</Text>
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
                New Space
              </Text>

              <ResourceForm
                submitLabel="Create Space"
                isSaving={isBusy}
                error={createError}
                onSubmit={handleCreate}
              />

              <Button
                title="Cancel"
                onPress={() => setShowForm(false)}
                disabled={isBusy}
              />
            </View>
          ) : (
            <Button
              title="New Space"
              onPress={() => setShowForm(true)}
              disabled={isBusy}
            />
          )}

          {resources.length === 0 && (
            <Text>Add at least one space before continuing.</Text>
          )}

          <Button
            title={isAdvancing ? "Saving..." : "Continue"}
            onPress={onComplete}
            disabled={isBusy || showForm || resources.length === 0}
            color="#FF6B1A"
          />
        </>
      )}
    </ScrollView>
  );
}
