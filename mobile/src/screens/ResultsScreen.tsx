import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { getClassLabel } from "../ml/modelRegistry";
import type { PipelineErrorCode } from "../ml/inferencePipeline";
import type { ScreeningPipelineStatus } from "../hooks/useScreeningPipeline";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { useScreeningPipeline } from "../hooks/useScreeningPipeline";

type Props = NativeStackScreenProps<RootStackParamList, "Results">;
type LanguageCode = "en" | "si" | "ta";

const errorTranslations: Record<
  PipelineErrorCode,
  { key: string; fallback: string }
> = {
  MODEL_LOAD_FAILED: {
    key: "pipelineErrorModelLoad",
    fallback:
      "Screening models could not start. Check the app installation and try again.",
  },
  PREPROCESS_FAILED: {
    key: "pipelineErrorPreprocess",
    fallback:
      "This photo could not be prepared. Retake it in clear, even light.",
  },
  CLASSIFY_FAILED: {
    key: "pipelineErrorClassify",
    fallback:
      "The image could not be reviewed. Retake the photo and try again.",
  },
  SEGMENT_FAILED: {
    key: "pipelineErrorSegment",
    fallback:
      "The visible area could not be located. Try a clearer, closer photo.",
  },
  MEASUREMENT_FAILED: {
    key: "pipelineErrorMeasurement",
    fallback:
      "The size could not be calculated. Check that the reference object is visible.",
  },
  INVALID_REFERENCE: {
    key: "pipelineErrorReference",
    fallback:
      "The reference object or its size is missing. Retake with the reference fully in frame.",
  },
  PIPELINE_BUSY: {
    key: "pipelineErrorBusy",
    fallback: "Another analysis is running. Please wait a moment and retry.",
  },
};

const warningTranslations: Record<string, { key: string; fallback: string }> = {
  LOW_CLASSIFICATION_CONFIDENCE: {
    key: "pipelineWarningConfidence",
    fallback:
      "The image pattern was not clear. Treat this screening support cautiously.",
  },
  SMALL_SEGMENTED_AREA: {
    key: "pipelineWarningSmallArea",
    fallback:
      "The measured area is very small; the boundary may be less precise.",
  },
  NO_LESION_PIXELS: {
    key: "pipelineWarningNoArea",
    fallback:
      "No clear area was outlined. Consider retaking with the spot in focus.",
  },
};

const stageOrder: ScreeningPipelineStatus[] = [
  "loading_models",
  "preprocess",
  "classifying",
  "segmenting",
  "measuring",
  "done",
];

export function ResultsScreen({ navigation, route }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { status, progressLabel, result, error, runPipeline, resetPipeline } =
    useScreeningPipeline();
  const navigationLocked = useRef(false);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulse = useRef(new Animated.Value(0.7)).current;
  const pulseAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const activeLanguage =
    (["en", "si", "ta"] as const).find((code) =>
      i18n.language.startsWith(code),
    ) ?? "en";
  const busy = status !== "idle" && status !== "done" && status !== "error";
  const errorTranslation = error ? errorTranslations[error.code] : null;

  useEffect(() => {
    void runPipeline(route.params.payload);
  }, [route.params.payload, runPipeline]);

  useEffect(() => {
    if (busy) {
      pulseAnimation.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1,
            duration: 650,
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 0.7,
            duration: 650,
            useNativeDriver: true,
          }),
        ]),
      );
      pulseAnimation.current.start();
    } else {
      pulseAnimation.current?.stop();
      pulse.setValue(0.7);
    }

    return () => {
      pulseAnimation.current?.stop();
    };
  }, [busy, pulse]);

  useEffect(
    () => () => {
      if (navigationTimer.current) {
        clearTimeout(navigationTimer.current);
      }
    },
    [],
  );

  const goBackToCapture = (): void => {
    if (navigationLocked.current) {
      return;
    }
    navigationLocked.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate("Home");
    }
    navigationTimer.current = setTimeout(() => {
      navigationLocked.current = false;
      navigationTimer.current = null;
    }, 600);
  };

  const retryPipeline = (): void => {
    if (busy) {
      return;
    }
    resetPipeline();
    void runPipeline(route.params.payload);
  };

  const classLabel = result
    ? getClassLabel(result.classification.className, activeLanguage)
    : "";
  const completedStageIndex =
    status === "error" || status === "idle" ? -1 : stageOrder.indexOf(status);

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top + 6,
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
          accessibilityLabel={t("captureRetake", {
            defaultValue: "Back / Retake",
          })}
          onPress={goBackToCapture}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.backText}>
            ‹ {t("captureRetake", { defaultValue: "Back / Retake" })}
          </Text>
        </Pressable>

        <Text style={styles.eyebrow}>
          {t("appTitle", { defaultValue: "SkinScan LK" })}
        </Text>
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {t(
            status === "done"
              ? "pipelineResultTitle"
              : "resultsPlaceholderTitle",
            {
              defaultValue:
                status === "done"
                  ? "Screening support summary"
                  : "On-device screening",
            },
          )}
        </Text>

        <View style={styles.imageCard}>
          <Image
            source={{ uri: route.params.payload.imageUri }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={t("capturePhotoPreview", {
              defaultValue: "Captured skin screening photo",
            })}
          />
          {busy && (
            <View style={styles.imageOverlay}>
              <Animated.View
                style={[styles.pulseRing, { transform: [{ scale: pulse }] }]}
              />
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
        </View>

        {busy && (
          <View
            style={styles.progressCard}
            accessibilityLiveRegion="polite"
            accessibilityLabel={progressLabel}
          >
            <View style={styles.progressHeading}>
              <View style={styles.progressIcon}>
                <ActivityIndicator color="#147D72" />
              </View>
              <View style={styles.progressCopy}>
                <Text style={styles.progressTitle}>
                  {t("pipelineRunningTitle", {
                    defaultValue: "Analyzing on this device",
                  })}
                </Text>
                <Text style={styles.progressDescription}>{progressLabel}</Text>
              </View>
            </View>
            <View style={styles.stageList}>
              {stageOrder.slice(0, -1).map((stage, index) => {
                const active = status === stage;
                const complete = completedStageIndex > index;
                const label = t(`pipelineStage_${stage}`, {
                  defaultValue: stageLabelFallback(stage),
                });
                return (
                  <View key={stage} style={styles.stageRow}>
                    <View
                      style={[
                        styles.stageMarker,
                        complete && styles.stageMarkerComplete,
                        active && styles.stageMarkerActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.stageMarkerText,
                          (complete || active) && styles.stageMarkerTextActive,
                        ]}
                      >
                        {complete ? "✓" : String(index + 1)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.stageLabel,
                        active && styles.stageLabelActive,
                        complete && styles.stageLabelComplete,
                      ]}
                    >
                      {label}
                    </Text>
                    {active && (
                      <ActivityIndicator size="small" color="#147D72" />
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {status === "error" && error && errorTranslation && (
          <View style={styles.errorCard}>
            <View style={styles.errorIcon}>
              <Text style={styles.errorIconText}>!</Text>
            </View>
            <Text style={styles.errorTitle}>
              {t("pipelineErrorTitle", {
                defaultValue: "Screening could not be completed",
              })}
            </Text>
            <Text style={styles.errorDescription}>
              {t(errorTranslation.key, {
                defaultValue: errorTranslation.fallback,
              })}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={retryPipeline}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {t("pipelineRetry", { defaultValue: "Try Again" })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={goBackToCapture}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {t("captureRetake", { defaultValue: "Retake" })}
              </Text>
            </Pressable>
          </View>
        )}

        {status === "done" && result && (
          <>
            <View style={styles.successCard}>
              <View style={styles.successHeading}>
                <View style={styles.successDot} />
                <Text style={styles.successLabel}>
                  {t("pipelineOfflineComplete", {
                    defaultValue: "Completed offline",
                  })}
                </Text>
              </View>
              <Text style={styles.classLabel}>{classLabel}</Text>
              <Text style={styles.confidenceText}>
                {t("pipelineConfidence", {
                  percent: Math.round(
                    result.classification.calibratedConfidence * 100,
                  ),
                  defaultValue: `${Math.round(result.classification.calibratedConfidence * 100)}% calibrated confidence`,
                })}
              </Text>
              <Text style={styles.medicalDisclaimer}>
                {t("pipelineMedicalCaution", {
                  defaultValue:
                    "This model output is screening support only, not a diagnosis. Please consult a qualified health professional for concerns.",
                })}
              </Text>
            </View>

            <View style={styles.measurementCard}>
              <Text style={styles.measurementTitle}>
                {t("pipelineMeasurementTitle", {
                  defaultValue: "Estimated size",
                })}
              </Text>
              <View style={styles.measurementValues}>
                <MeasurementValue
                  label={t("pipelineLength", {
                    defaultValue: "Longest length",
                  })}
                  value={`${result.measurement.lengthMM.toFixed(1)} mm`}
                />
                <View style={styles.valueDivider} />
                <MeasurementValue
                  label={t("pipelineArea", { defaultValue: "Area" })}
                  value={`${result.measurement.areaMM2.toFixed(1)} mm²`}
                />
              </View>
              <Text style={styles.pixelCount}>
                {t("pipelinePixels", {
                  count: result.measurement.lesionPixelCount,
                  defaultValue: `${result.measurement.lesionPixelCount} segmented pixels`,
                })}
              </Text>
            </View>

            {result.warnings.length > 0 && (
              <View style={styles.warningCard}>
                <Text style={styles.warningTitle}>
                  {t("pipelineWarningsTitle", {
                    defaultValue: "Please note",
                  })}
                </Text>
                {result.warnings.map((warning) => {
                  const warningTranslation = warningTranslations[warning];
                  if (!warningTranslation) {
                    return null;
                  }
                  return (
                    <Text key={warning} style={styles.warningText}>
                      {t(warningTranslation.key, {
                        defaultValue: warningTranslation.fallback,
                      })}
                    </Text>
                  );
                })}
              </View>
            )}

            <View style={styles.timingCard}>
              <Text style={styles.timingTitle}>
                {t("pipelineTimingTitle", { defaultValue: "Analysis timing" })}
              </Text>
              <Text style={styles.timingText}>
                {t("pipelineTiming", {
                  total: Math.round(result.timing.totalMs),
                  preprocess: Math.round(result.timing.preprocessMs),
                  classify: Math.round(result.timing.classifyMs),
                  segment: Math.round(result.timing.segmentMs),
                  measure: Math.round(result.timing.measureMs),
                  defaultValue: `${Math.round(result.timing.totalMs)} ms total · prepare ${Math.round(result.timing.preprocessMs)} · classify ${Math.round(result.timing.classifyMs)} · segment ${Math.round(result.timing.segmentMs)} · measure ${Math.round(result.timing.measureMs)}`,
                })}
              </Text>
            </View>
          </>
        )}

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

function stageLabelFallback(stage: ScreeningPipelineStatus): string {
  switch (stage) {
    case "loading_models":
      return "Loading models";
    case "preprocess":
      return "Preparing photo";
    case "classifying":
      return "Classifying image";
    case "segmenting":
      return "Locating visible area";
    case "measuring":
      return "Measuring";
    default:
      return "Done";
  }
}

interface MeasurementValueProps {
  label: string;
  value: string;
}

function MeasurementValue({
  label,
  value,
}: MeasurementValueProps): React.JSX.Element {
  return (
    <View style={styles.measurementValue}>
      <Text style={styles.measurementValueNumber}>{value}</Text>
      <Text style={styles.measurementValueLabel}>{label}</Text>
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
    opacity: 0.72,
  },
  eyebrow: {
    marginTop: 7,
    color: "#147D72",
    fontSize: 13,
    fontWeight: "700",
  },
  title: {
    marginTop: 3,
    marginBottom: 13,
    color: "#173A36",
    fontSize: 25,
    lineHeight: 32,
    fontWeight: "700",
  },
  imageCard: {
    height: 245,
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
  imageOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(23,58,54,0.42)",
  },
  pulseRing: {
    position: "absolute",
    width: 90,
    height: 90,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.65)",
    borderRadius: 45,
  },
  progressCard: {
    marginTop: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  progressHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  progressIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#E4F1ED",
  },
  progressCopy: {
    flex: 1,
    minWidth: 0,
  },
  progressTitle: {
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  progressDescription: {
    marginTop: 3,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  stageList: {
    marginTop: 13,
  },
  stageRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5EEEA",
  },
  stageMarker: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#EDF3F1",
  },
  stageMarkerActive: {
    backgroundColor: "#E4F1ED",
  },
  stageMarkerComplete: {
    backgroundColor: "#147D72",
  },
  stageMarkerText: {
    color: "#607772",
    fontSize: 10,
    fontWeight: "700",
  },
  stageMarkerTextActive: {
    color: "#147D72",
  },
  stageLabel: {
    flex: 1,
    color: "#7A8D88",
    fontSize: 12,
  },
  stageLabelActive: {
    color: "#147D72",
    fontWeight: "700",
  },
  stageLabelComplete: {
    color: "#33544E",
  },
  errorCard: {
    marginTop: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F0D8D4",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  errorIcon: {
    width: 36,
    height: 36,
    marginBottom: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#FCEDEA",
  },
  errorIconText: {
    color: "#9E3D36",
    fontSize: 19,
    fontWeight: "700",
  },
  errorTitle: {
    color: "#173A36",
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "700",
  },
  errorDescription: {
    marginTop: 6,
    marginBottom: 8,
    color: "#607772",
    fontSize: 13,
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 48,
    marginTop: 7,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#147D72",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButton: {
    minHeight: 48,
    marginTop: 5,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#EAF3F0",
  },
  secondaryButtonText: {
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  successCard: {
    marginTop: 12,
    padding: 17,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  successHeading: {
    minHeight: 26,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  successDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#147D72",
  },
  successLabel: {
    color: "#147D72",
    fontSize: 12,
    fontWeight: "700",
  },
  classLabel: {
    marginTop: 8,
    color: "#173A36",
    fontSize: 20,
    lineHeight: 27,
    fontWeight: "700",
  },
  confidenceText: {
    marginTop: 3,
    color: "#147D72",
    fontSize: 13,
    fontWeight: "700",
  },
  medicalDisclaimer: {
    marginTop: 12,
    color: "#607772",
    fontSize: 12,
    lineHeight: 19,
  },
  measurementCard: {
    marginTop: 11,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  measurementTitle: {
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  measurementValues: {
    minHeight: 76,
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  measurementValue: {
    flex: 1,
    minWidth: 0,
  },
  measurementValueNumber: {
    color: "#147D72",
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "700",
  },
  measurementValueLabel: {
    marginTop: 3,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  valueDivider: {
    width: 1,
    height: 42,
    marginHorizontal: 14,
    backgroundColor: "#DFEAE6",
  },
  pixelCount: {
    marginTop: 6,
    color: "#607772",
    fontSize: 11,
  },
  warningCard: {
    marginTop: 11,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFF7E9",
  },
  warningTitle: {
    marginBottom: 5,
    color: "#785521",
    fontSize: 13,
    fontWeight: "700",
  },
  warningText: {
    marginTop: 4,
    color: "#785521",
    fontSize: 12,
    lineHeight: 18,
  },
  timingCard: {
    marginTop: 11,
    padding: 14,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
  },
  timingTitle: {
    color: "#33544E",
    fontSize: 12,
    fontWeight: "700",
  },
  timingText: {
    marginTop: 5,
    color: "#607772",
    fontSize: 11,
    lineHeight: 17,
  },
  disclaimer: {
    marginTop: 15,
    color: "#647A75",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
  },
});
