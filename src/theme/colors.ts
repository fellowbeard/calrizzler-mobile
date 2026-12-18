export const brandColors = {
  midnightBlue: "#0D0D5B",
  orange: "#FF6B1A",
  hotPink: "#FF1493",
  yellow: "#FFD700",
  antiqueWhite: "#F5F5F0",
  royalBlue: "#2424B0",
  black: "#000000",
  deepTeal: "#1A4040",
  purple: "#8B00FF",
  white: "#FFFFFF",
} as const;

export const lightColors = {
  background: brandColors.antiqueWhite,
  surface: brandColors.white,
  text: brandColors.deepTeal,
  heading: brandColors.black,
  border: "#D8D8D2",
  controlBorder: brandColors.deepTeal,
  muted: "#626D6D",
  primary: brandColors.midnightBlue,
  accent: brandColors.royalBlue,
  action: brandColors.orange,
  highlight: brandColors.hotPink,
  warning: brandColors.yellow,
  success: brandColors.deepTeal,
  danger: "#B4233D",
  link: brandColors.royalBlue,
  focus: brandColors.royalBlue,
  inputBackground: brandColors.white,
};

export const darkColors = {
  background: brandColors.black,
  surface: "#15156F",
  text: brandColors.antiqueWhite,
  heading: brandColors.white,
  border: brandColors.royalBlue,
  controlBorder: brandColors.antiqueWhite,
  muted: "#B8B8CD",
  primary: brandColors.midnightBlue,
  accent: brandColors.orange,
  action: brandColors.orange,
  highlight: brandColors.hotPink,
  warning: brandColors.yellow,
  success: "#A6E3B5",
  danger: "#FFB4C2",
  link: brandColors.yellow,
  focus: brandColors.yellow,
  inputBackground: "#181875",
};

export const sectionColors = {
  dashboard: brandColors.midnightBlue,
  appointments: brandColors.hotPink,
  clients: brandColors.yellow,
  services: brandColors.orange,
  resources: brandColors.purple,
  settings: brandColors.deepTeal,
} as const;

export type ThemeColors = typeof lightColors;
