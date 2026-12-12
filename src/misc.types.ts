export const Language = {
  el: "el",
  en: "en",
} as const;

export type Language = (typeof Language)[keyof typeof Language];
