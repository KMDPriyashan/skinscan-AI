import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

type LanguageCode = "en" | "si" | "ta";

const languages: { code: LanguageCode; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "si", label: "SI", name: "සිංහල" },
  { code: "ta", label: "TA", name: "தமிழ்" },
];

export function LanguageSelector({
  compact = false,
}: {
  compact?: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const activeLanguage =
    languages.find((language) => i18n.language.startsWith(language.code))
      ?.code ?? "en";

  return (
    <View style={styles.container}>
      {!compact ? (
        <Text style={styles.label}>
          {t("languageLabel", { defaultValue: "Language" })}
        </Text>
      ) : null}
      <View
        style={styles.pill}
        accessibilityLabel={t("languageLabel", {
          defaultValue: "Language",
        })}
      >
        {languages.map((language) => {
          const selected = activeLanguage === language.code;
          return (
            <Pressable
              key={language.code}
              accessibilityRole="button"
              accessibilityLabel={t("accessibilityLanguage", {
                language: language.name,
                defaultValue: `Select ${language.name}`,
              })}
              accessibilityState={{ selected }}
              onPress={() => void i18n.changeLanguage(language.code)}
              style={({ pressed }) => [
                styles.option,
                selected && styles.optionSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && styles.optionTextSelected,
                ]}
              >
                {language.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  label: {
    color: "#607772",
    fontSize: 12,
  },
  pill: {
    padding: 3,
    flexDirection: "row",
    borderRadius: 16,
    backgroundColor: "#EAF3F0",
  },
  option: {
    minWidth: 39,
    minHeight: 48,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
  },
  optionSelected: {
    backgroundColor: "#147D72",
  },
  optionText: {
    color: "#607772",
    fontSize: 10,
    fontWeight: "700",
  },
  optionTextSelected: {
    color: "#FFFFFF",
  },
  pressed: {
    opacity: 0.72,
  },
});
