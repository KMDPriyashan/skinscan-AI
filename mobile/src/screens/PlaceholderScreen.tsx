import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

interface PlaceholderScreenProps {
  title: string;
  description: string;
  onBack: () => void;
}

export function PlaceholderScreen({
  title,
  description,
  onBack,
}: PlaceholderScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("back", { defaultValue: "Back" })}
        onPress={onBack}
        style={styles.backButton}
      >
        <Text style={styles.backText}>
          ‹ {t("back", { defaultValue: "Back" })}
        </Text>
      </Pressable>
      <View style={styles.content}>
        <Text style={styles.eyebrow}>
          {t("appTitle", { defaultValue: "SkinScan LK" })}
        </Text>
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        <Text style={styles.description}>{description}</Text>
        <Text style={styles.disclaimer}>
          {t("screeningDisclaimer", {
            defaultValue:
              "Research screening support only — not a medical diagnosis",
          })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    backgroundColor: "#F5FAF8",
  },
  backButton: {
    minHeight: 48,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingRight: 16,
  },
  backText: {
    color: "#147D72",
    fontSize: 15,
    fontWeight: "700",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 48,
  },
  eyebrow: {
    marginBottom: 10,
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  title: {
    color: "#173A36",
    fontSize: 27,
    lineHeight: 35,
    fontWeight: "700",
  },
  description: {
    marginTop: 10,
    color: "#607772",
    fontSize: 15,
    lineHeight: 23,
  },
  disclaimer: {
    marginTop: 24,
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
  },
});
