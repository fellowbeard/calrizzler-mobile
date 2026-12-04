import { ScrollView, Text } from "react-native";

import { InviteStaffForm } from "@/components/settings/InviteStaffForm";

type OnboardingInviteTeamProps = {
  onComplete: () => Promise<void>;
  isAdvancing: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

export function OnboardingInviteTeam({
  onComplete,
  isAdvancing,
  onSaveStart,
  onSaveEnd,
}: OnboardingInviteTeamProps) {
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 20,
        paddingBottom: 48,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text>Invite your team to join your business on Calrizzler.</Text>

      <Text>
        Each staff member will receive an email with instructions to create
        their account.
      </Text>

      <InviteStaffForm
        onComplete={onComplete}
        isAdvancing={isAdvancing}
        onSaveStart={onSaveStart}
        onSaveEnd={onSaveEnd}
      />

      <Text style={{ color: "#666" }}>
        You can always invite additional staff members later from Settings.
      </Text>
    </ScrollView>
  );
}
