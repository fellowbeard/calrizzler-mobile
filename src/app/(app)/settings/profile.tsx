import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";

import { apiFetch, errorMessage } from "@/api/client";
import { useAuth } from "@/auth/useAuth";
import type { User } from "@/types/user";

type AvatarFile = {
  uri: string;
  name: string;
  type: string;
};

export default function ProfileScreen() {
  const { user, refreshUser } = useAuth();

  const [firstName, setFirstName] = useState(user?.first_name ?? "");
  const [lastName, setLastName] = useState(user?.last_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");

  const [avatar, setAvatar] = useState<AvatarFile | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url ?? null);

  const [isSaving, setIsSaving] = useState(false);
  const [isPickingAvatar, setIsPickingAvatar] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const savingRef = useRef(false);
  const pickingAvatarRef = useRef(false);

  const isBusy = isSaving || isPickingAvatar;

  function clearFeedback() {
    setError("");
    setSuccessMessage("");
  }

  async function pickAvatar() {
    if (savingRef.current || pickingAvatarRef.current) return;

    pickingAvatarRef.current = true;
    setIsPickingAvatar(true);
    clearFeedback();

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Permission required",
          "Please allow access to your photos to select an avatar."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets.length) return;

      const image = result.assets[0];
      const mimeType = image.mimeType ?? "image/jpeg";

      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        Alert.alert("Unsupported image", "Choose a JPEG, PNG, or WebP image.");
        return;
      }

      if (image.fileSize && image.fileSize > 5 * 1024 * 1024) {
        Alert.alert("Image too large", "Choose an image smaller than 5 MB.");
        return;
      }

      setAvatar({
        uri: image.uri,
        name: image.fileName ?? `avatar.${mimeType.split("/")[1]}`,
        type: mimeType,
      });

      setAvatarPreview(image.uri);
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to select a profile photo."));
    } finally {
      pickingAvatarRef.current = false;
      setIsPickingAvatar(false);
    }
  }

  async function saveProfile() {
    if (!user || savingRef.current || pickingAvatarRef.current) {
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    clearFeedback();

    try {
      const formData = new FormData();

      formData.append("user[first_name]", firstName);
      formData.append("user[last_name]", lastName);
      formData.append("user[email]", email);
      formData.append("user[phone]", phone);
      formData.append("user[bio]", bio);

      if (avatar) {
        const file = new File(avatar.uri);

        formData.append("user[avatar]", file);
      }

      const updatedUser = await apiFetch<User>(`/api/v1/users/${user.id}`, {
        method: "PATCH",
        body: formData,
      });

      setFirstName(updatedUser.first_name ?? "");
      setLastName(updatedUser.last_name ?? "");
      setEmail(updatedUser.email ?? "");
      setPhone(updatedUser.phone ?? "");
      setBio(updatedUser.bio ?? "");
      setAvatarPreview(updatedUser.avatar_url ?? null);
      setAvatar(null);

      setSuccessMessage("Profile updated successfully.");

      try {
        await refreshUser();
      } catch {
        setError(
          "Your profile was saved, but we could not refresh your session information. Reopen the app to refresh it."
        );
      }
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to update your profile."));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  if (!user) {
    return (
      <View style={{ padding: 24 }}>
        <Text>Please log in first.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{
        padding: 24,
        gap: 16,
        paddingBottom: 48,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ fontSize: 24, fontWeight: "bold" }}>My Profile</Text>

      <View style={{ alignItems: "center", gap: 12 }}>
        {avatarPreview ? (
          <Image
            accessibilityLabel="Profile Photo"
            source={{ uri: avatarPreview }}
            style={{
              width: 110,
              height: 110,
              borderRadius: 55,
            }}
          />
        ) : (
          <View
            style={{
              width: 110,
              height: 110,
              borderRadius: 55,
              backgroundColor: "#ddd",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text>No Photo</Text>
          </View>
        )}

        <Pressable
          onPress={pickAvatar}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityState={{
            disabled: isBusy,
            busy: isPickingAvatar,
          }}
          style={{
            padding: 12,
            borderWidth: 1,
            borderRadius: 8,
            opacity: isBusy ? 0.6 : 1,
          }}
        >
          <Text>
            {isPickingAvatar ? "Selecting Photo..." : "Choose Profile Photo"}
          </Text>
        </Pressable>
      </View>

      <View style={{ gap: 6 }}>
        <Text>First Name</Text>

        <TextInput
          accessibilityLabel="First Name"
          value={firstName}
          onChangeText={(value) => {
            setFirstName(value);
            clearFeedback();
          }}
          autoCapitalize="words"
          autoComplete="given-name"
          editable={!isBusy}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Last Name</Text>

        <TextInput
          accessibilityLabel="Last Name"
          value={lastName}
          onChangeText={(value) => {
            setLastName(value);
            clearFeedback();
          }}
          autoCapitalize="words"
          autoComplete="family-name"
          editable={!isBusy}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Email</Text>

        <TextInput
          accessibilityLabel="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            clearFeedback();
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          editable={!isBusy}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Phone</Text>

        <TextInput
          accessibilityLabel="Phone"
          value={phone}
          onChangeText={(value) => {
            setPhone(value);
            clearFeedback();
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          editable={!isBusy}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text>Bio</Text>

        <TextInput
          accessibilityLabel="Bio"
          value={bio}
          onChangeText={(value) => {
            setBio(value);
            clearFeedback();
          }}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          editable={!isBusy}
          style={[inputStyle, { minHeight: 100 }]}
        />
      </View>

      {error ? (
        <Text style={{ color: "red" }} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {successMessage ? (
        <Text style={{ color: "#1A4040" }} accessibilityRole="alert">
          {successMessage}
        </Text>
      ) : null}

      <Pressable
        onPress={saveProfile}
        disabled={isBusy}
        accessibilityRole="button"
        accessibilityLabel={isSaving ? "Saving Profile" : "Save Profile"}
        accessibilityState={{
          disabled: isBusy,
          busy: isSaving,
        }}
        style={{
          backgroundColor: "#0D0D5B",
          padding: 16,
          borderRadius: 8,
          alignItems: "center",
          opacity: isBusy ? 0.6 : 1,
        }}
      >
        {isSaving ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={{ color: "white", fontWeight: "600" }}>
            Save Profile
          </Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: "#999",
  borderRadius: 8,
  padding: 12,
  fontSize: 16,
};
