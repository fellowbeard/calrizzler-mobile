export const fontFamilies = {
  regular: "Lexend-Regular",
  medium: "Lexend-Medium",
  bold: "Lexend-Bold",
} as const;

export const fontSizes = {
  caption: 12,
  small: 14,
  body: 16,
  sectionHeading: 18,
  screenHeading: 24,
  display: 32,
  brand: 36,
} as const;

export const typography = {
  caption: {
    fontFamily: fontFamilies.regular,
    fontSize: fontSizes.caption,
    lineHeight: 18,
  },
  small: {
    fontFamily: fontFamilies.regular,
    fontSize: fontSizes.small,
    lineHeight: 20,
  },
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: fontSizes.body,
    lineHeight: 24,
  },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: fontSizes.small,
    lineHeight: 20,
  },
  button: {
    fontFamily: fontFamilies.medium,
    fontSize: fontSizes.body,
    lineHeight: 24,
  },
  sectionHeading: {
    fontFamily: fontFamilies.bold,
    fontSize: fontSizes.sectionHeading,
    lineHeight: 26,
  },
  screenHeading: {
    fontFamily: fontFamilies.bold,
    fontSize: fontSizes.screenHeading,
    lineHeight: 32,
  },
  display: {
    fontFamily: fontFamilies.bold,
    fontSize: fontSizes.display,
    lineHeight: 40,
  },
  brand: {
    fontFamily: fontFamilies.bold,
    fontSize: fontSizes.brand,
    lineHeight: 44,
    letterSpacing: -1.5,
  },
} as const;
