import { useColorScheme } from "react-native";

import { brandColors, darkColors, lightColors, sectionColors } from "./colors";

import { fontFamilies, fontSizes, typography } from "./typography";

import { radii, sizes, spacing } from "./tokens";

export function useTheme() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";

  return {
    isDark,
    colors: isDark ? darkColors : lightColors,
    brandColors,
    sectionColors,
    fontFamilies,
    fontSizes,
    typography,
    spacing,
    radii,
    sizes,
  };
}
