import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useRef, useState } from "react";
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
import { LesionMaskOverlay } from "../components/LesionMaskOverlay";
import { FollowUpIntervalModal } from "../components/FollowUpIntervalModal";
import i18n from "../i18n";
import { getClassLabel } from "../ml/modelRegistry";
import type { PipelineErrorCode } from "../ml/inferencePipeline";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { useScreeningPipeline } from "../hooks/useScreeningPipeline";
import { saveScreeningRecord } from "../storage/screeningDatabase";
import { scheduleFollowUpReminder } from "../storage/followUpService";

type Props = NativeStackScreenProps<RootStackParamList, "Results">;
type LanguageCode = "en" | "si" | "ta";
type ConfidenceTone = "good" | "caution" | "low";

const languages: { code: LanguageCode; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "si", label: "SI", name: "සිංහල" },
  { code: "ta", label: "TA", name: "தமிழ்" },
];

const errorTranslations: Record<
  PipelineErrorCode,
  { key: string; fallback: string }
> = {
  MODEL_LOAD_FAILED: {
    key: "resultsErrorModelLoad",
    fallback:
      "On-device screening could not start. Please try again or update the app.",
  },
  PREPROCESS_FAILED: {
    key: "resultsErrorPreprocess",
    fallback:
      "This photo could not be prepared. Retake it in clear, even light.",
  },
  CLASSIFY_FAILED: {
    key: "resultsErrorClassify",
    fallback:
      "The image could not be reviewed. Retake the photo and try again.",
  },
  SEGMENT_FAILED: {
    key: "resultsErrorSegment",
    fallback:
      "The visible area could not be outlined. Try a clearer, closer photo.",
  },
  MEASUREMENT_FAILED: {
    key: "resultsErrorMeasurement",
    fallback:
      "The size could not be estimated. Check that the reference object is visible.",
  },
  INVALID_REFERENCE: {
    key: "resultsErrorReference",
    fallback:
      "The reference object or its size is missing. Retake with the reference fully in frame.",
  },
  PIPELINE_BUSY: {
    key: "resultsErrorBusy",
    fallback: "Another analysis is running. Please wait a moment and retry.",
  },
};

const warningTranslations: Record<string, { key: string; fallback: string }> = {
  LOW_CLASSIFICATION_CONFIDENCE: {
    key: "resultsWarningConfidence",
    fallback:
      "The image pattern was not clear. Treat this screening support cautiously.",
  },
  SMALL_SEGMENTED_AREA: {
    key: "resultsWarningSmallArea",
    fallback:
      "The outlined area is very small, so its boundary may be less precise.",
  },
  NO_LESION_PIXELS: {
    key: "resultsWarningNoArea",
    fallback:
      "No distinct area was outlined. Consider retaking with the spot in focus.",
  },
};

const stageOrder = [
  "loading_models",
  "preprocess",
  "classifying",
  "segmenting",
  "measuring",
] as const;

export function ResultsScreen({ navigation, route }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { status, progressLabel, result, error, runPipeline, resetPipeline } =
    useScreeningPipeline();
  const [showMask, setShowMask] = useState(false);
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [reminderModalVisible, setReminderModalVisible] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const navigationLocked = useRef(false);
  const actionLock = useRef(false);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceOffset = useRef(new Animated.Value(10)).current;
  const pulse = useRef(new Animated.Value(0.7)).current;
  const entranceAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const pulseAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const activeLanguage =
    languages.find((language) => i18n.language.startsWith(language.code))
      ?.code ?? "en";
  const busy = status !== "idle" && status !== "done" && status !== "error";
  const errorTranslation = error ? errorTranslations[error.code] : null;
  const confidence = result?.classification.calibratedConfidence ?? 0;
  const confidencePercent = Math.round(confidence * 100);
  const confidenceTone: ConfidenceTone =
    confidence >= 0.8 ? "good" : confidence >= 0.6 ? "caution" : "low";
  const className = result?.classification.className ?? "";
  const classLabel = result
    ? getClassLabel(className, activeLanguage) === className
      ? t("resultsUnknownClass", {
          defaultValue: "Unclassified screening pattern",
        })
      : getClassLabel(className, activeLanguage)
    : "";
  const higherRiskPattern =
    className === "mel" || className === "bcc" || className === "akiec";
  const hasMeasuredArea =
    result !== null &&
    result.measurement.lesionPixelCount > 0 &&
    result.measurement.lengthMM > 0;
  const completedStageIndex =
    status === "done"
      ? stageOrder.length
      : stageOrder.findIndex((stage) => stage === status);
  const referenceLabel =
    route.params.payload.referenceObjectLabel.trim().toLowerCase() ===
    "lkr 5 coin"
      ? t("resultsLkr5Coin", { defaultValue: "LKR 5 coin" })
      : route.params.payload.referenceObjectLabel;

  useEffect(() => {
    void runPipeline(route.params.payload);
  }, [route.params.payload, runPipeline]);

  useEffect(() => {
    mountedRef.current = true;
    entranceAnimation.current = Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 380,
        useNativeDriver: true,
      }),
      Animated.timing(entranceOffset, {
        toValue: 0,
        duration: 380,
        useNativeDriver: true,
      }),
    ]);
    entranceAnimation.current.start();

    return () => {
      entranceAnimation.current?.stop();
      pulseAnimation.current?.stop();
      mountedRef.current = false;
      if (navigationTimer.current) {
        clearTimeout(navigationTimer.current);
      }
    };
  }, [entranceOpacity, entranceOffset]);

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

  const selectLanguage = (language: LanguageCode): void => {
    void i18n.changeLanguage(language);
  };

  const goBack = (): void => {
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

  const startNewScreening = (): void => {
    if (navigationLocked.current) {
      return;
    }
    navigationLocked.current = true;
    navigation.popToTop();
    navigation.navigate("ScreeningCapture");
    navigationTimer.current = setTimeout(() => {
      navigationLocked.current = false;
      navigationTimer.current = null;
    }, 700);
  };

  const retryPipeline = (): void => {
    if (busy) {
      return;
    }
    resetPipeline();
    void runPipeline(route.params.payload);
  };

  const capture = route.params.payload;
  const ensureSavedRecord = async (): Promise<string> => {
    if (savedRecordId) {
      return savedRecordId;
    }
    if (!result) {
      throw new Error("The screening result is not ready to save.");
    }

    const id = await saveScreeningRecord({
      imageUri: capture.imageUri,
      classIndex: result.classification.classIndex,
      className: result.classification.className,
      rawConfidence: result.classification.rawConfidence,
      calibratedConfidence: result.classification.calibratedConfidence,
      lengthMM: result.measurement.lengthMM,
      areaMM2: result.measurement.areaMM2,
      referenceObjectLabel: capture.referenceObjectLabel,
      referenceDiameterMM: capture.referenceDiameterMM,
      languageCode: activeLanguage,
      notes: null,
    });
    if (mountedRef.current) {
      setSavedRecordId(id);
      setSaveState("saved");
    }
    return id;
  };

  const saveResult = async (): Promise<void> => {
    if (actionLock.current || status !== "done" || !result || savedRecordId) {
      return;
    }
    actionLock.current = true;
    setSaveState("saving");
    setActionFeedback(null);
    try {
      await ensureSavedRecord();
      if (mountedRef.current) {
        setActionFeedback({
          kind: "success",
          message: t("resultsSaveSuccess", {
            defaultValue: "This screening was saved on this device.",
          }),
        });
      }
    } catch (cause: unknown) {
      console.error("Could not save this screening locally:", cause);
      if (mountedRef.current) {
        setSaveState("error");
        setActionFeedback({
          kind: "error",
          message: t("resultsSaveError", {
            defaultValue:
              "This screening could not be saved. Check available device storage and try again.",
          }),
        });
      }
    } finally {
      actionLock.current = false;
    }
  };

  const setReminder = async (days: number): Promise<void> => {
    if (actionLock.current || status !== "done" || !result) {
      return;
    }
    actionLock.current = true;
    setReminderBusy(true);
    setActionFeedback(null);
    try {
      const screeningId = await ensureSavedRecord();
      const reminder = await scheduleFollowUpReminder(
        screeningId,
        days,
        classLabel,
      );
      if (mountedRef.current) {
        setActionFeedback({
          kind: "success",
          message: reminder.message,
        });
        setReminderModalVisible(false);
      }
    } catch (cause: unknown) {
      console.error("Could not set a local follow-up reminder:", cause);
      if (mountedRef.current) {
        setActionFeedback({
          kind: "error",
          message: t("followUpUpdateError", {
            defaultValue: "This reminder could not be set. Please try again.",
          }),
        });
      }
    } finally {
      actionLock.current = false;
      if (mountedRef.current) {
        setReminderBusy(false);
      }
    }
  };

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingTop: insets.top + 6,
        },
      ]}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={[
            styles.content,
            {
              opacity: entranceOpacity,
              transform: [{ translateY: entranceOffset }],
            },
          ]}
        >
          <View style={styles.headerTop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("back", { defaultValue: "Back" })}
              onPress={goBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.backText}>
                ‹ {t("back", { defaultValue: "Back" })}
              </Text>
            </Pressable>
            <View style={styles.headerControls}>
              <View
                style={styles.languagePill}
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
                      onPress={() => selectLanguage(language.code)}
                      style={[
                        styles.languageOption,
                        selected && styles.languageOptionActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.languageText,
                          selected && styles.languageTextActive,
                        ]}
                      >
                        {language.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <View style={styles.titleRow}>
            <View style={styles.titleCopy}>
              <Text style={styles.eyebrow}>
                {t("appTitle", { defaultValue: "SkinScan LK" })}
              </Text>
              <Text style={styles.title} maxFontSizeMultiplier={1.3}>
                {t("resultsTitle", { defaultValue: "Screening Result" })}
              </Text>
            </View>
            <View style={styles.offlinePill}>
              <View style={styles.offlineDot} />
              <Text style={styles.offlineText}>
                {t("resultsOffline", { defaultValue: "On-device · Offline" })}
              </Text>
            </View>
          </View>

          {status === "done" && result ? (
            <LesionMaskOverlay
              imageUri={capture.imageUri}
              imageWidth={capture.originalWidth}
              imageHeight={capture.originalHeight}
              mask={result.segmentation.mask}
              maskSize={result.segmentation.maskSize}
              showMask={showMask}
              onShowMaskChange={setShowMask}
              originalLabel={t("resultsOriginal", {
                defaultValue: "Original",
              })}
              maskLabel={t("resultsMaskOverlay", {
                defaultValue: "Mask Overlay",
              })}
              unavailableLabel={t("resultsMaskUnavailable", {
                defaultValue: "Mask overlay is unavailable for this image.",
              })}
              imageAccessibilityLabel={t("capturePhotoPreview", {
                defaultValue: "Captured skin screening photo",
              })}
            />
          ) : (
            <View style={styles.imageCard}>
              <Image
                source={{ uri: capture.imageUri }}
                style={styles.image}
                resizeMode="contain"
                accessibilityLabel={t("capturePhotoPreview", {
                  defaultValue: "Captured skin screening photo",
                })}
              />
              {busy && (
                <View style={styles.imageOverlay}>
                  <Animated.View
                    style={[
                      styles.pulseRing,
                      { transform: [{ scale: pulse }] },
                    ]}
                  />
                  <ActivityIndicator size="large" color="#FFFFFF" />
                </View>
              )}
            </View>
          )}

          <View style={styles.captureCaption}>
            <Text style={styles.referenceCaption} numberOfLines={2}>
              {t("resultsReferenceCaption", {
                label: referenceLabel,
                diameter: capture.referenceDiameterMM,
                defaultValue: `Reference: ${capture.referenceObjectLabel} (${capture.referenceDiameterMM} mm)`,
              })}
            </Text>
            <Text style={styles.dimensionCaption}>
              {t("resultsImageDimensions", {
                width: capture.originalWidth,
                height: capture.originalHeight,
                defaultValue: `${capture.originalWidth} × ${capture.originalHeight} px`,
              })}
            </Text>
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
                  <Text style={styles.progressDescription}>
                    {progressLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.stageList}>
                {stageOrder.map((stage, index) => {
                  const active = status === stage;
                  const complete = completedStageIndex > index;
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
                            (complete || active) &&
                              styles.stageMarkerTextActive,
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
                        {t(`pipelineStage_${stage}`, {
                          defaultValue: stageLabelFallback(stage),
                        })}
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

          {status === "error" && errorTranslation && (
            <View style={styles.errorCard}>
              <View style={styles.errorIcon}>
                <Text style={styles.errorIconText}>!</Text>
              </View>
              <Text style={styles.errorTitle}>
                {t("resultsErrorTitle", {
                  defaultValue: "Screening could not be completed",
                })}
              </Text>
              <Text style={styles.errorDescription}>
                {t(errorTranslation.key, {
                  defaultValue: errorTranslation.fallback,
                })}
              </Text>
              <ResultButton
                label={t("resultsRetry", { defaultValue: "Try Again" })}
                onPress={retryPipeline}
                disabled={busy}
              />
              <ResultButton
                label={t("captureRetake", { defaultValue: "Retake" })}
                onPress={goBack}
                secondary
              />
            </View>
          )}

          {status === "done" && result && (
            <>
              <View style={styles.classificationCard}>
                <View style={styles.cardEyebrowRow}>
                  <Text style={styles.cardEyebrow}>
                    {t("resultsScreeningPattern", {
                      defaultValue: "Screening pattern",
                    })}
                  </Text>
                  {confidence < 0.6 && (
                    <View style={styles.confidenceWarningBadge}>
                      <Text style={styles.confidenceWarningText}>
                        {t("resultsLowConfidence", {
                          defaultValue: "Low confidence",
                        })}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.classLabel} maxFontSizeMultiplier={1.3}>
                  {classLabel}
                </Text>
                <View style={styles.confidenceRow}>
                  <Text
                    style={[
                      styles.confidencePercent,
                      confidenceTextStyles[confidenceTone],
                    ]}
                  >
                    {confidencePercent}%
                  </Text>
                  <Text style={styles.confidenceName}>
                    {t("resultsCalibratedConfidence", {
                      defaultValue: "calibrated confidence",
                    })}
                  </Text>
                </View>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={t("resultsConfidenceMeter", {
                    defaultValue: "Calibrated confidence",
                  })}
                  accessibilityValue={{
                    min: 0,
                    max: 100,
                    now: confidencePercent,
                  }}
                  style={styles.confidenceTrack}
                >
                  <View
                    style={[
                      styles.confidenceFill,
                      confidenceFillStyles[confidenceTone],
                      { width: `${confidencePercent}%` },
                    ]}
                  />
                </View>
                <Text style={styles.confidenceExplain}>
                  {t("resultsConfidenceExplanation", {
                    defaultValue:
                      "This estimate is adjusted to be more reliable. It is not a guarantee or diagnosis.",
                  })}
                </Text>
                <Text style={styles.rawConfidence}>
                  {t("resultsRawVsCalibrated", {
                    raw: Math.round(result.classification.rawConfidence * 100),
                    calibrated: confidencePercent,
                    defaultValue: `Raw ${Math.round(result.classification.rawConfidence * 100)}% → Calibrated ${confidencePercent}%`,
                  })}
                </Text>
              </View>

              <View style={styles.measurementCard}>
                <Text style={styles.sectionTitle}>
                  {t("resultsMeasurementTitle", {
                    defaultValue: "Estimated measurement",
                  })}
                </Text>
                {hasMeasuredArea ? (
                  <>
                    <View style={styles.measurementTiles}>
                      <MeasurementTile
                        label={t("resultsLength", {
                          defaultValue: "Length",
                        })}
                        value={`${result.measurement.lengthMM.toFixed(1)} mm`}
                      />
                      <MeasurementTile
                        label={t("resultsArea", { defaultValue: "Area" })}
                        value={`${result.measurement.areaMM2.toFixed(1)} mm²`}
                      />
                    </View>
                    <Text style={styles.measurementFootnote}>
                      {t("resultsMeasurementScale", {
                        count: result.measurement.lesionPixelCount,
                        scale: result.measurement.mmPerPixel.toFixed(3),
                        defaultValue: `${result.measurement.lesionPixelCount} mask pixels · ${result.measurement.mmPerPixel.toFixed(3)} mm per pixel`,
                      })}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.emptyMeasurement}>
                    {t("resultsNoDistinctRegion", {
                      defaultValue:
                        "No distinct region was detected. Try a clearer photo with the spot centered and in focus.",
                    })}
                  </Text>
                )}
              </View>

              {result.warnings.length > 0 && (
                <View style={styles.warningCard}>
                  <Text style={styles.warningTitle}>
                    {t("resultsPleaseNote", { defaultValue: "Please note" })}
                  </Text>
                  {result.warnings.map((warning) => {
                    const warningTranslation = warningTranslations[warning];
                    return warningTranslation ? (
                      <Text key={warning} style={styles.warningText}>
                        {t(warningTranslation.key, {
                          defaultValue: warningTranslation.fallback,
                        })}
                      </Text>
                    ) : null;
                  })}
                </View>
              )}

              <View style={styles.guidanceCard}>
                <View style={styles.guidanceIcon}>
                  <Text style={styles.guidanceIconText}>i</Text>
                </View>
                <View style={styles.guidanceCopy}>
                  <Text style={styles.sectionTitle}>
                    {t("resultsGuidanceTitle", {
                      defaultValue: "What to do next",
                    })}
                  </Text>
                  <Text style={styles.guidanceText}>
                    {t(
                      higherRiskPattern
                        ? "resultsHigherRiskGuidance"
                        : "resultsRoutineGuidance",
                      {
                        defaultValue: higherRiskPattern
                          ? "This pattern may benefit from prompt review by a dermatologist. Please arrange professional advice soon."
                          : "Keep an eye on changes and consider routine professional advice, especially if the area changes, grows, or bothers you.",
                      },
                    )}
                  </Text>
                  <Text style={styles.professionalReferral}>
                    {t("resultsProfessionalConfirmation", {
                      defaultValue:
                        "A healthcare professional must confirm any concern.",
                    })}
                  </Text>
                </View>
              </View>

              <View style={styles.disclaimerBanner}>
                <Text style={styles.disclaimerBannerText}>
                  {t("screeningDisclaimer", {
                    defaultValue:
                      "Research screening support only — not a medical diagnosis",
                  })}
                </Text>
              </View>

              <View style={styles.timingCard}>
                <Text style={styles.timingTitle}>
                  {t("resultsTimingTitle", {
                    defaultValue: "On-device analysis time",
                  })}
                </Text>
                <Text style={styles.timingText}>
                  {t("resultsTiming", {
                    ms: Math.round(result.timing.totalMs),
                    defaultValue: `${Math.round(result.timing.totalMs)} ms`,
                  })}
                </Text>
              </View>
            </>
          )}
        </Animated.View>
      </ScrollView>

      {actionFeedback ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.actionFeedback,
            actionFeedback.kind === "error" && styles.actionFeedbackError,
          ]}
        >
          <Text
            style={[
              styles.actionFeedbackText,
              actionFeedback.kind === "error" && styles.actionFeedbackTextError,
            ]}
          >
            {actionFeedback.message}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.actionBar,
          {
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}
      >
        <View style={styles.actionButtonsRow}>
          <View style={styles.actionHalf}>
            <ResultButton
              label={
                saveState === "saving"
                  ? t("resultsSaving", { defaultValue: "Saving…" })
                  : savedRecordId
                    ? t("resultsSaved", { defaultValue: "Saved to History" })
                    : t("resultsSaveHistory", {
                        defaultValue: "Save to History",
                      })
              }
              onPress={() => void saveResult()}
              disabled={
                status !== "done" ||
                saveState === "saving" ||
                savedRecordId !== null
              }
              small
            />
          </View>
          <View style={styles.actionHalf}>
            <ResultButton
              label={t("resultsSetReminder", {
                defaultValue: "Set Follow-Up",
              })}
              onPress={() => setReminderModalVisible(true)}
              disabled={status !== "done" || reminderBusy}
              secondary
              small
            />
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={startNewScreening}
          style={({ pressed }) => [
            styles.newScreeningButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.newScreeningText}>
            {t("resultsNewScreening", {
              defaultValue: "New Screening",
            })}
          </Text>
        </Pressable>
      </View>

      <FollowUpIntervalModal
        visible={reminderModalVisible}
        busy={reminderBusy}
        onClose={() => {
          if (!reminderBusy) {
            setReminderModalVisible(false);
          }
        }}
        onSelect={(days) => void setReminder(days)}
      />
    </View>
  );
}

function stageLabelFallback(stage: (typeof stageOrder)[number]): string {
  switch (stage) {
    case "loading_models":
      return "Load offline models";
    case "preprocess":
      return "Prepare photo";
    case "classifying":
      return "Review image patterns";
    case "segmenting":
      return "Outline visible area";
    case "measuring":
      return "Measure with reference";
  }
}

interface MeasurementTileProps {
  label: string;
  value: string;
}

function MeasurementTile({
  label,
  value,
}: MeasurementTileProps): React.JSX.Element {
  return (
    <View style={styles.measurementTile}>
      <Text style={styles.measurementValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.measurementLabel}>{label}</Text>
    </View>
  );
}

interface ResultButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  small?: boolean;
}

function ResultButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
  small = false,
}: ResultButtonProps): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(
    () => () => {
      animation.current?.stop();
    },
    [],
  );

  const animate = (toValue: number): void => {
    animation.current?.stop();
    animation.current = Animated.spring(scale, {
      toValue,
      damping: 16,
      stiffness: 220,
      useNativeDriver: true,
    });
    animation.current.start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => animate(0.98)}
      onPressOut={() => animate(1)}
      style={styles.buttonPressable}
    >
      <Animated.View
        style={[
          styles.button,
          secondary && styles.buttonSecondary,
          disabled && styles.buttonDisabled,
          small && styles.buttonSmall,
          { transform: [{ scale }] },
        ]}
      >
        <Text
          style={[
            styles.buttonText,
            secondary && styles.buttonTextSecondary,
            disabled && styles.buttonTextDisabled,
          ]}
          maxFontSizeMultiplier={1.25}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 22,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  headerTop: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  backButton: {
    minHeight: 48,
    justifyContent: "center",
    paddingRight: 10,
  },
  backText: {
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.72,
  },
  headerControls: {
    alignItems: "flex-end",
  },
  languagePill: {
    minHeight: 54,
    padding: 3,
    flexDirection: "row",
    borderRadius: 22,
    backgroundColor: "#E7F0ED",
  },
  languageOption: {
    minWidth: 40,
    minHeight: 48,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  languageOptionActive: {
    backgroundColor: "#FFFFFF",
  },
  languageText: {
    color: "#607772",
    fontSize: 11,
    fontWeight: "700",
  },
  languageTextActive: {
    color: "#147D72",
  },
  titleRow: {
    minHeight: 72,
    marginTop: 5,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 9,
  },
  titleCopy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    marginBottom: 3,
    color: "#147D72",
    fontSize: 12,
    fontWeight: "700",
  },
  title: {
    color: "#173A36",
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "700",
  },
  offlinePill: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: 17,
    backgroundColor: "#E4F1ED",
  },
  offlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#147D72",
  },
  offlineText: {
    flexShrink: 1,
    color: "#147D72",
    fontSize: 10,
    fontWeight: "700",
  },
  imageCard: {
    height: 270,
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
  captureCaption: {
    minHeight: 42,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  referenceCaption: {
    flex: 1,
    color: "#33544E",
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
  },
  dimensionCaption: {
    color: "#607772",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "right",
  },
  progressCard: {
    marginTop: 8,
    padding: 15,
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
    gap: 11,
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
    fontSize: 14,
    fontWeight: "700",
  },
  progressDescription: {
    marginTop: 3,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  stageList: {
    marginTop: 11,
  },
  stageRow: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5EEEA",
  },
  stageMarker: {
    width: 23,
    height: 23,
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
    fontSize: 11,
  },
  stageLabelActive: {
    color: "#147D72",
    fontWeight: "700",
  },
  stageLabelComplete: {
    color: "#33544E",
  },
  classificationCard: {
    marginTop: 8,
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
  cardEyebrowRow: {
    minHeight: 27,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardEyebrow: {
    color: "#607772",
    fontSize: 12,
    fontWeight: "700",
  },
  confidenceWarningBadge: {
    minHeight: 25,
    paddingHorizontal: 9,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#FFF1D8",
  },
  confidenceWarningText: {
    color: "#785521",
    fontSize: 10,
    fontWeight: "700",
  },
  classLabel: {
    marginTop: 5,
    color: "#173A36",
    fontSize: 19,
    lineHeight: 26,
    fontWeight: "700",
  },
  confidenceRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 7,
  },
  confidencePercent: {
    fontSize: 27,
    lineHeight: 34,
    fontWeight: "700",
  },
  confidenceGood: {
    color: "#147D72",
  },
  confidenceCaution: {
    color: "#A36B14",
  },
  confidenceLow: {
    color: "#A33F38",
  },
  confidenceName: {
    color: "#607772",
    fontSize: 12,
  },
  confidenceTrack: {
    height: 9,
    marginTop: 4,
    overflow: "hidden",
    borderRadius: 5,
    backgroundColor: "#E7EFEC",
  },
  confidenceFill: {
    height: "100%",
    borderRadius: 5,
  },
  confidenceFillGood: {
    backgroundColor: "#258A78",
  },
  confidenceFillCaution: {
    backgroundColor: "#D19A36",
  },
  confidenceFillLow: {
    backgroundColor: "#C65B53",
  },
  confidenceExplain: {
    marginTop: 8,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  rawConfidence: {
    marginTop: 6,
    color: "#748681",
    fontSize: 11,
    lineHeight: 16,
  },
  measurementCard: {
    marginTop: 11,
    padding: 15,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  sectionTitle: {
    color: "#173A36",
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
  },
  measurementTiles: {
    marginTop: 10,
    flexDirection: "row",
    gap: 9,
  },
  measurementTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 76,
    padding: 12,
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#F0F6F4",
  },
  measurementValue: {
    color: "#147D72",
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
  },
  measurementLabel: {
    marginTop: 3,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  measurementFootnote: {
    marginTop: 9,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  emptyMeasurement: {
    marginTop: 8,
    color: "#785521",
    fontSize: 13,
    lineHeight: 20,
  },
  warningCard: {
    marginTop: 11,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFF7E9",
  },
  warningTitle: {
    marginBottom: 4,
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
  guidanceCard: {
    marginTop: 11,
    padding: 15,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  guidanceIcon: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#E4F1ED",
  },
  guidanceIconText: {
    color: "#147D72",
    fontSize: 15,
    fontWeight: "700",
  },
  guidanceCopy: {
    flex: 1,
    minWidth: 0,
  },
  guidanceText: {
    marginTop: 6,
    color: "#33544E",
    fontSize: 12,
    lineHeight: 19,
  },
  professionalReferral: {
    marginTop: 8,
    color: "#173A36",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
  },
  disclaimerBanner: {
    marginTop: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#D8E6E1",
    borderRadius: 15,
    backgroundColor: "#EAF3F0",
  },
  disclaimerBannerText: {
    color: "#33544E",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  timingCard: {
    marginTop: 10,
    padding: 13,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
  },
  timingTitle: {
    color: "#607772",
    fontSize: 11,
    fontWeight: "700",
  },
  timingText: {
    marginTop: 3,
    color: "#748681",
    fontSize: 11,
  },
  errorCard: {
    marginTop: 11,
    padding: 17,
    borderWidth: 1,
    borderColor: "#F0D8D4",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  errorIcon: {
    width: 35,
    height: 35,
    marginBottom: 9,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#FCEDEA",
  },
  errorIconText: {
    color: "#9E3D36",
    fontSize: 18,
    fontWeight: "700",
  },
  errorTitle: {
    color: "#173A36",
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
  },
  errorDescription: {
    marginTop: 6,
    marginBottom: 8,
    color: "#607772",
    fontSize: 13,
    lineHeight: 20,
  },
  buttonPressable: {
    marginTop: 6,
    borderRadius: 15,
  },
  button: {
    minHeight: 50,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#147D72",
    borderRadius: 15,
    backgroundColor: "#147D72",
  },
  buttonSecondary: {
    borderColor: "#D8E6E1",
    backgroundColor: "#FFFFFF",
  },
  buttonDisabled: {
    borderColor: "#D8E3DF",
    backgroundColor: "#D8E3DF",
  },
  buttonSmall: {
    minHeight: 48,
    paddingHorizontal: 7,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  buttonTextSecondary: {
    color: "#147D72",
  },
  buttonTextDisabled: {
    color: "#748681",
  },
  actionFeedback: {
    marginHorizontal: 16,
    marginBottom: 6,
    padding: 11,
    borderRadius: 13,
    backgroundColor: "#EAF3F0",
  },
  actionFeedbackError: {
    backgroundColor: "#FFF0EB",
  },
  actionFeedbackText: {
    color: "#147D72",
    fontSize: 12,
    lineHeight: 18,
  },
  actionFeedbackTextError: {
    color: "#93432F",
  },
  actionBar: {
    paddingTop: 9,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: "#DFEAE6",
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },
  actionButtonsRow: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    flexDirection: "row",
    gap: 8,
  },
  actionHalf: {
    flex: 1,
    minWidth: 0,
  },
  newScreeningButton: {
    width: "100%",
    maxWidth: 560,
    minHeight: 48,
    marginTop: 5,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  newScreeningText: {
    color: "#607772",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
  },
});

const confidenceTextStyles = {
  good: styles.confidenceGood,
  caution: styles.confidenceCaution,
  low: styles.confidenceLow,
};

const confidenceFillStyles = {
  good: styles.confidenceFillGood,
  caution: styles.confidenceFillCaution,
  low: styles.confidenceFillLow,
};
