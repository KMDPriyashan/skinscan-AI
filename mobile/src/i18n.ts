import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { getLocales } from "expo-localization";
import en from "./locales/en.json";
import si from "./locales/si.json";
import ta from "./locales/ta.json";

const resources = {
  en: { translation: en },
  si: { translation: si },
  ta: { translation: ta },
};

function getDeviceLanguage(): keyof typeof resources {
  try {
    const languageCode = getLocales()[0]?.languageCode;
    return languageCode === "si" || languageCode === "ta" ? languageCode : "en";
  } catch (error: unknown) {
    console.warn("Unable to detect device language; using English.", error);
    return "en";
  }
}

export function initializeI18n(): Promise<unknown> {
  if (i18n.isInitialized) {
    return Promise.resolve(i18n);
  }

  return i18n.use(initReactI18next).init({
    resources,
    lng: getDeviceLanguage(),
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

export default i18n;
