import { useRef, useState } from "react";
import { Button, Text, View } from "react-native";

import { ApiError, apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import { ValidatedEmailInput } from "@/components/ValidatedEmailInput";
import { isValidEmail } from "@/utils/formValidation";

type InviteStaffFormProps = {
  onComplete?: () => Promise<void>;
  isAdvancing?: boolean;
  onSaveStart?: () => boolean;
  onSaveEnd?: () => void;
};

export function InviteStaffForm({
  onComplete,
  isAdvancing = false,
  onSaveStart,
  onSaveEnd,
}: InviteStaffFormProps) {
  const { user } = useAuth();

  const [email, setEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccessMessage, setInviteSuccessMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);

  const sendingRef = useRef(false);

  const isBusy = isSending || isAdvancing;

  function handleEmailChange(value: string) {
    if (isBusy || sendingRef.current) return;

    setEmail(value);
    setInviteError("");
    setInviteSuccessMessage("");
  }

  async function handleInvite() {
    if (user?.role !== "owner" || isBusy || sendingRef.current) {
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    setInviteError("");
    setInviteSuccessMessage("");

    if (!isValidEmail(normalizedEmail)) {
      setInviteError("Please enter a valid email address.");
      return;
    }

    if (onSaveStart && !onSaveStart()) return;

    sendingRef.current = true;
    setIsSending(true);

    try {
      await apiFetch("/api/v1/user_invitations", {
        method: "POST",
        body: JSON.stringify({
          invitation: {
            email: normalizedEmail,
            role: "staff",
          },
        }),
      });

      setEmail("");
      setSentCount((previous) => previous + 1);
      setInviteSuccessMessage(`Invitation sent to ${normalizedEmail}.`);
    } catch (requestError) {
      setInviteError(invitationErrorMessage(requestError));
    } finally {
      sendingRef.current = false;
      setIsSending(false);
      onSaveEnd?.();
    }
  }

  async function handleContinue() {
    if (
      user?.role !== "owner" ||
      isBusy ||
      sendingRef.current ||
      email.trim()
    ) {
      return;
    }

    await onComplete?.();
  }

  if (user?.role !== "owner") {
    return null;
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: 18, fontWeight: "600" }}>Invite Staff</Text>

      <ValidatedEmailInput
        value={email}
        onChangeText={handleEmailChange}
        editable={!isBusy}
      />

      {inviteError ? (
        <Text accessibilityRole="alert" style={{ color: "red" }}>
          {inviteError}
        </Text>
      ) : null}

      {inviteSuccessMessage ? (
        <Text accessibilityRole="alert" style={{ color: "#1A4040" }}>
          {inviteSuccessMessage}
        </Text>
      ) : null}

      <Button
        title={isSending ? "Sending..." : "Send Invitation"}
        onPress={handleInvite}
        disabled={isBusy || !email.trim()}
      />

      {onComplete && (
        <View style={{ gap: 12, marginTop: 12 }}>
          {sentCount > 0 && (
            <Text>
              {sentCount} {sentCount === 1 ? "invitation" : "invitations"} sent
              during this session.
            </Text>
          )}

          {email.trim() ? (
            <>
              <Text>
                Send the invitation or clear the email address before
                continuing.
              </Text>

              <Button
                title="Clear Email"
                disabled={isBusy}
                onPress={() => handleEmailChange("")}
              />
            </>
          ) : null}

          <Button
            title={
              isAdvancing
                ? "Saving..."
                : sentCount > 0
                  ? "Continue"
                  : "Skip for Now"
            }
            onPress={handleContinue}
            disabled={isBusy || !!email.trim()}
            color="#FF6B1A"
          />
        </View>
      )}
    </View>
  );
}

function invitationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const emailErrors = error.details?.email ?? [];

    if (
      emailErrors.some(
        (detail) => detail.message === "already has a pending invitation"
      )
    ) {
      return "This email address already has a pending invitation.";
    }

    if (
      emailErrors.some((detail) => detail.message === "has already been taken")
    ) {
      return "An account already exists for this email address.";
    }
  }

  return errorMessage(error, "Unable to send the invitation.");
}
