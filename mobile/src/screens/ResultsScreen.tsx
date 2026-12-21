import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { RootStackParamList } from "../navigation/RootNavigator";

type Props = NativeStackScreenProps<RootStackParamList, "Results">;

export function ResultsScreen({ navigation, route }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { payload } = route.params;

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("back", { defaultValue: "Back" })}
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.backText}>
            ‹ {t("back", { defaultValue: "Back" })}
          </Text>
        </Pressable>

        <Text style={styles.eyebrow}>
          {t("appTitle", { defaultValue: "SkinScan LK" })}
        </Text>
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {t("resultsPlaceholderTitle", {
            defaultValue: "Capture ready",
          })}
        </Text>
        <Text style={styles.description}>
          {t("resultsPlaceholderDescription", {
            defaultValue:
              "Your photo and reference measurement were received. On-device screening analysis will be added in a later step.",
          })}
        </Text>

        <View style={styles.imageCard}>
          <Image
            source={{ uri: payload.imageUri }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={t("capturePhotoPreview", {
              defaultValue: "Captured skin screening photo",
            })}
          />
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>
            {t("resultsCaptureDetails", {
              defaultValue: "Capture details",
            })}
          </Text>
          <DetailRow
            label={t("resultsReferenceObject", {
              defaultValue: "Reference object",
            })}
            value={payload.referenceObjectLabel}
          />
          <DetailRow
            label={t("resultsReferenceScale", {
              defaultValue: "Reference measurement",
            })}
            value={t("resultsReferenceValue", {
              pixels: Math.round(payload.referencePixelDiameterOriginal),
              millimeters: payload.referenceDiameterMM,
              defaultValue: `${Math.round(payload.referencePixelDiameterOriginal)} px · ${payload.referenceDiameterMM} mm`,
            })}
          />
          <DetailRow
            label={t("resultsImageSize", {
              defaultValue: "Image size",
            })}
            value={`${payload.originalWidth} × ${payload.originalHeight}`}
          />
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {t("resultsNotAnalyzed", {
              defaultValue:
                "No model has analyzed this image yet. This screen is a prototype handoff only.",
            })}
          </Text>
        </View>
        <Text style={styles.disclaimer}>
          {t("screeningDisclaimer", {
            defaultValue:
              "Research screening support only — not a medical diagnosis",
          })}
        </Text>
      </ScrollView>
    </View>
  );
}

interface DetailRowProps {
  label: string;
  value: string;
}

function DetailRow({ label, value }: DetailRowProps): React.JSX.Element {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingBottom: 16,
  },
  backButton: {
    minHeight: 48,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingRight: 14,
  },
  backText: {
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.7,
  },
  eyebrow: {
    marginTop: 12,
    color: "#147D72",
    fontSize: 13,
    fontWeight: "700",
  },
  title: {
    marginTop: 4,
    color: "#173A36",
    fontSize: 26,
    lineHeight: 34,
    fontWeight: "700",
  },
  description: {
    marginTop: 7,
    marginBottom: 15,
    color: "#607772",
    fontSize: 14,
    lineHeight: 21,
  },
  imageCard: {
    height: 300,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "#173A36",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  detailsCard: {
    marginTop: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  detailsTitle: {
    marginBottom: 8,
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  detailRow: {
    minHeight: 42,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5EEEA",
  },
  detailLabel: {
    flex: 1,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  detailValue: {
    flex: 1,
    color: "#33544E",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    textAlign: "right",
  },
  notice: {
    marginTop: 12,
    padding: 13,
    borderRadius: 14,
    backgroundColor: "#EAF3F0",
  },
  noticeText: {
    color: "#33544E",
    fontSize: 12,
    lineHeight: 18,
  },
  disclaimer: {
    marginTop: 15,
    color: "#647A75",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
  },
});
