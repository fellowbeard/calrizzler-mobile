import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  Drawer,
  DrawerContentScrollView,
  DrawerItem,
  DrawerItemList,
  type DrawerContentComponentProps,
} from "expo-router/drawer";

import { Pressable, StyleSheet, Text, View } from "react-native";

import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { useAuth } from "@/auth/useAuth";
import { useTheme } from "@/theme/useTheme";
import { brandColors } from "@/theme/colors";
import { typography, fontFamilies } from "@/theme/typography";
import { radii, spacing, sizes } from "@/theme/tokens";

const drawerRoutes = [
  {
    name: "dashboard",
    title: "Dashboard",
    path: "/dashboard",
    icon: "grid-outline",
    color: brandColors.midnightBlue,
  },
  {
    name: "search",
    title: "Search",
    path: "/search",
    icon: "search-outline",
    color: brandColors.royalBlue,
  },
  {
    name: "appointments",
    title: "Appointments",
    path: "/appointments",
    icon: "calendar-outline",
    color: brandColors.hotPink,
  },
  {
    name: "clients",
    title: "Clients",
    path: "/clients",
    icon: "people-outline",
    color: brandColors.yellow,
  },
  {
    name: "services",
    title: "Services",
    path: "/services",
    icon: "pricetag-outline",
    color: brandColors.orange,
  },
  {
    name: "resources",
    title: "Spaces",
    path: "/resources",
    icon: "business-outline",
    color: brandColors.purple,
  },
  {
    name: "settings",
    title: "Settings",
    path: "/settings",
    icon: "settings-outline",
    color: brandColors.deepTeal,
  },
] as const;

function CustomDrawerContent(props: DrawerContentComponentProps) {
  const { signOut, account } = useAuth();

  async function handleLogout() {
    await signOut();
    router.replace("/");
  }

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={styles.drawerContent}
    >
      <View style={styles.drawerBrand}>
        <Text style={styles.brand}>
          calrizzler
          <Text style={styles.brandPeriod}>.</Text>
        </Text>

        <Text style={styles.businessName}>{account?.business_name}</Text>
      </View>

      <DrawerItemList {...props} />

      <DrawerItem
        label="Logout"
        onPress={handleLogout}
        icon={({ size }) => (
          <Ionicons
            name="log-out-outline"
            size={size}
            color={brandColors.antiqueWhite}
          />
        )}
        inactiveTintColor={brandColors.antiqueWhite}
        labelStyle={styles.drawerLabel}
        style={styles.logout}
      />
    </DrawerContentScrollView>
  );
}

export default function AppLayout() {
  const { colors } = useTheme();

  return (
    <ProtectedRoute>
      <Drawer
        drawerContent={(props) => <CustomDrawerContent {...props} />}
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.background,
          },
          headerTintColor: colors.heading,
          headerShadowVisible: false,
          headerTitleStyle: {
            fontFamily: fontFamilies.bold,
          },
          drawerStyle: {
            backgroundColor: brandColors.midnightBlue,
          },
          drawerActiveTintColor: brandColors.black,
          drawerInactiveTintColor: brandColors.antiqueWhite,
          drawerActiveBackgroundColor: brandColors.yellow,
          drawerInactiveBackgroundColor: "transparent",
          drawerLabelStyle: styles.drawerLabel,
          drawerItemStyle: styles.drawerItem,
          sceneStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        {drawerRoutes.map((route) => (
          <Drawer.Screen
            key={route.name}
            name={route.name}
            options={{
              title: route.title,
              drawerLabel: route.title,
              drawerIcon: ({ focused, size }) => (
                <View
                  style={[
                    styles.drawerIcon,
                    {
                      backgroundColor: focused
                        ? brandColors.midnightBlue
                        : route.color,
                    },
                  ]}
                >
                  <Ionicons
                    name={route.icon}
                    size={size - 2}
                    color={
                      focused ||
                      route.name === "dashboard" ||
                      route.name === "search" ||
                      route.name === "resources" ||
                      route.name === "settings"
                        ? brandColors.antiqueWhite
                        : brandColors.black
                    }
                  />
                </View>
              ),
              headerTitle: () => {
                const isSectionIndex = [
                  "appointments",
                  "clients",
                  "services",
                  "resources",
                  "settings",
                ].includes(route.name);

                const title = (
                  <Text style={[styles.headerTitle, { color: colors.heading }]}>
                    {route.title}
                  </Text>
                );

                if (!isSectionIndex) {
                  return title;
                }

                return (
                  <Pressable
                    onPress={() => router.replace(route.path)}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to ${route.title}`}
                    style={styles.headerButton}
                  >
                    {title}
                  </Pressable>
                );
              },
            }}
            listeners={({ navigation }) => ({
              drawerItemPress: (event) => {
                event.preventDefault();
                navigation.closeDrawer();
                router.replace(route.path);
              },
            })}
          />
        ))}
      </Drawer>
    </ProtectedRoute>
  );
}

const styles = StyleSheet.create({
  drawerContent: {
    flexGrow: 1,
    paddingBottom: spacing.lg,
  },
  drawerBrand: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  brand: {
    ...typography.display,
    color: brandColors.antiqueWhite,
    letterSpacing: -1,
  },
  brandPeriod: {
    color: brandColors.hotPink,
  },
  businessName: {
    ...typography.small,
    color: brandColors.yellow,
  },
  drawerLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
  },
  drawerItem: {
    borderRadius: radii.input,
    marginHorizontal: spacing.sm,
  },
  drawerIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.input,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    ...typography.sectionHeading,
  },
  headerButton: {
    minHeight: sizes.minimumTouchTarget,
    justifyContent: "center",
  },
  logout: {
    marginTop: "auto",
    marginHorizontal: spacing.sm,
  },
});
