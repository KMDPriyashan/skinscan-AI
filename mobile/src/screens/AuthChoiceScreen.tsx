import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import i18n from "../i18n";

type Props = NativeStackScreenProps<RootStackParamList, "AuthChoice">;
type LanguageCode = "en" | "si" | "ta";

const languages: { code: LanguageCode; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "si", label: "SI", name: "සිංහල" },
  { code: "ta", label: "TA", name: "தமிழ்" },
];

export function AuthChoiceScreen({ navigation }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const activeLanguage =
    languages.find((language) => i18n.language.startsWith(language.code))
      ?.code ?? "en";

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "bottom", "left", "right"]}
    >
      <View style={styles.container}>
        <View style={styles.languageRow}>
          <Text style={styles.languageLabel}>{t("languageLabel")}</Text>
          <View style={styles.languagePill}>
            {languages.map((language) => (
              <Pressable
                key={language.code}
                accessibilityRole="button"
                accessibilityLabel={t("accessibilityLanguage", {
                  language: language.name,
                })}
                accessibilityState={{
                  selected: activeLanguage === language.code,
                }}
                onPress={() => {
                  void i18n.changeLanguage(language.code);
                }}
                style={[
                  styles.languageOption,
                  activeLanguage === language.code &&
                    styles.languageOptionActive,
                ]}
              >
                <Text
                  style={[
                    styles.languageText,
                    activeLanguage === language.code &&
                      styles.languageTextActive,
                  ]}
                >
                  {language.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{t("appTitle")}</Text>
          <Text style={styles.title}>{t("choiceTitle")}</Text>
          <Text style={styles.subtitle}>{t("choiceSubtitle")}</Text>
          <Text style={styles.subtitle}>{t("ContinueTo")}</Text>
        </View>

        <View style={styles.choices}>
          <ChoiceCard
            title={t("login")}
            description={t("loginDescription")}
            onPress={() => navigation.navigate("Login")}
            primary
          />
          <ChoiceCard
            title={t("signUp")}
            description={t("signUpDescription")}
            onPress={() => navigation.navigate("SignUp")}
          />
          <ChoiceCard
            title={t("guest")}
            description={t("guestDescription")}
            onPress={() => navigation.navigate("Home", { guest: true })}
            secondary
          />
        </View>

        <Text style={styles.disclaimer}>{t("screeningDisclaimer")}</Text>
      </View>
    </SafeAreaView>
  );
}

interface ChoiceCardProps {
  title: string;
  description: string;
  onPress: () => void;
  primary?: boolean;
  secondary?: boolean;
}

function ChoiceCard({
  title,
  description,
  onPress,
  primary = false,
  secondary = false,
}: ChoiceCardProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        primary && styles.choicePrimary,
        secondary && styles.choiceSecondary,
        pressed && styles.choicePressed,
      ]}
    >
      <View style={styles.choiceCopy}>
        <Text
          style={[styles.choiceTitle, primary && styles.choiceTitlePrimary]}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.choiceDescription,
            primary && styles.choiceDescriptionPrimary,
          ]}
        >
          {description}
        </Text>
      </View>
      <Text style={[styles.arrow, primary && styles.arrowPrimary]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
    justifyContent: "space-between",
  },
  languageRow: {
    minHeight: 48,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
  },
  languageLabel: {
    color: "#607772",
    fontSize: 13,
  },
  languagePill: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 24,
    backgroundColor: "#E7F0ED",
  },
  languageOption: {
    minWidth: 42,
    minHeight: 38,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  languageOptionActive: {
    backgroundColor: "#FFFFFF",
  },
  languageText: {
    color: "#607772",
    fontSize: 12,
    fontWeight: "700",
  },
  languageTextActive: {
    color: "#147D72",
  },
  heading: {
    marginTop: 14,
    marginBottom: 18,
  },
  eyebrow: {
    marginBottom: 12,
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  title: {
    color: "#173A36",
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 8,
    color: "#607772",
    fontSize: 16,
    lineHeight: 24,
  },
  choices: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 12,
  },
  choice: {
    minHeight: 76,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  choicePrimary: {
    borderColor: "#147D72",
    backgroundColor: "#147D72",
  },
  choiceSecondary: {
    backgroundColor: "#EDF5F2",
    borderColor: "#EDF5F2",
  },
  choicePressed: {
    opacity: 0.82,
  },
  choiceCopy: {
    flex: 1,
    paddingRight: 12,
  },
  choiceTitle: {
    color: "#173A36",
    fontSize: 16,
    fontWeight: "700",
  },
  choiceTitlePrimary: {
    color: "#FFFFFF",
  },
  choiceDescription: {
    marginTop: 4,
    color: "#607772",
    fontSize: 13,
    lineHeight: 19,
  },
  choiceDescriptionPrimary: {
    color: "#E1F2ED",
  },
  arrow: {
    color: "#147D72",
    fontSize: 26,
  },
  arrowPrimary: {
    color: "#FFFFFF",
  },
  disclaimer: {
    marginTop: 16,
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
