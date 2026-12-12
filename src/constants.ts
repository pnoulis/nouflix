export const ELanguage = {
  el: "el",
  en: "en",
} as const;
export type TLanguage = (typeof ELanguage)[keyof typeof ELanguage];
