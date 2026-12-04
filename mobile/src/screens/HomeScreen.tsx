import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

export function HomeScreen({ navigation, route }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const guest = route.params?.guest === true;

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "bottom", "left", "right"]}
    >
      <View style={styles.content}>
        <Text style={styles.eyebrow}>{t("appTitle")}</Text>
        <Text style={styles.title}>{t("homeTitle")}</Text>
        <Text style={styles.subtitle}>{t("homeSubtitle")}</Text>
        {guest && <Text style={styles.guestNote}>{t("homeGuestNote")}</Text>}
        <Text style={styles.disclaimer}>{t("screeningDisclaimer")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("AuthChoice")}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{t("back")}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
  },
  eyebrow: {
    marginBottom: 10,
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  title: {
    color: "#173A36",
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 10,
    color: "#607772",
    fontSize: 16,
    lineHeight: 24,
  },
  guestNote: {
    alignSelf: "flex-start",
    marginTop: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    overflow: "hidden",
    borderRadius: 18,
    backgroundColor: "#E4F1ED",
    color: "#147D72",
    fontSize: 13,
    fontWeight: "600",
  },
  disclaimer: {
    marginTop: 24,
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
  },
  button: {
    minHeight: 48,
    marginTop: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#147D72",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
