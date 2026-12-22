import { CameraView, useCameraPermissions } from "expo-camera";
import type { CameraMountError } from "expo-camera";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { GestureResponderEvent, LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import i18n from "../i18n";
import { REFERENCE_OBJECT } from "../ml/modelRegistry";
import {
  mapOverlayCircleToImagePixels,
  type ScreeningCapturePayload,
} from "../ml/captureMath";
import { prepareImageTensor } from "../ml/imagePreprocess";
import type { RootStackParamList } from "../navigation/RootNavigator";

type Props = NativeStackScreenProps<RootStackParamList, "ScreeningCapture">;
type LanguageCode = "en" | "si" | "ta";
type CaptureStep = "permission" | "camera" | "preview";

interface PreviewSize {
  width: number;
  height: number;
}

interface QualityChecks {
  resolution: boolean;
  brightness: boolean;
  reference: boolean;
}

const languages: { code: LanguageCode; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "si", label: "SI", name: "සිංහල" },
  { code: "ta", label: "TA", name: "தமிழ்" },
];
const MIN_CIRCLE_DIAMETER_DP = 24;
const MAX_CIRCLE_DIAMETER_DP = 180;
const MIN_REFERENCE_PIXELS = 20;
const referenceDiameterMM =
  REFERENCE_OBJECT.kind === "coin" ? REFERENCE_OBJECT.diameterMm : 23;

export function ScreeningCaptureScreen({
  navigation,
  route,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [step, setStep] = useState<CaptureStep>("permission");
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [permissionError, setPermissionError] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [captureFailed, setCaptureFailed] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [circleDiameterDp, setCircleDiameterDp] = useState(84);
  const [sliderWidth, setSliderWidth] = useState(0);
  const [previewSize, setPreviewSize] = useState<PreviewSize>({
    width: 0,
    height: 0,
  });
  const [capturing, setCapturing] = useState(false);
  const [payload, setPayload] = useState<ScreeningCapturePayload | null>(null);
  const [quality, setQuality] = useState<QualityChecks | null>(null);
  const [qualityLoading, setQualityLoading] = useState(false);
  const [qualityFailed, setQualityFailed] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const mounted = useRef(true);
  const captureLocked = useRef(false);
  const permissionRequestLocked = useRef(false);
  const navigationLocked = useRef(false);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceOffset = useRef(new Animated.Value(10)).current;
  const entranceAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const activeLanguage =
    languages.find((language) => i18n.language.startsWith(language.code))
      ?.code ?? "en";
  const cameraHeight = Math.min(Math.max(window.height * 0.4, 250), 400);

  useEffect(() => {
    mounted.current = true;
    entranceAnimation.current = Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 360,
        useNativeDriver: true,
      }),
      Animated.timing(entranceOffset, {
        toValue: 0,
        duration: 360,
        useNativeDriver: true,
      }),
    ]);
    entranceAnimation.current.start();

    return () => {
      mounted.current = false;
      entranceAnimation.current?.stop();
      if (navigationTimer.current) {
        clearTimeout(navigationTimer.current);
      }
    };
  }, [entranceOpacity, entranceOffset]);

  useEffect(() => {
    if (permission?.granted && step === "permission") {
      setStep("camera");
      setPermissionError(false);
    }
  }, [permission?.granted, step]);

  const navigateBack = useCallback((): void => {
    if (navigationLocked.current) {
      return;
    }

    navigationLocked.current = true;
    if (route.params?.returnTo === "Home" || !navigation.canGoBack()) {
      navigation.navigate("Home");
    } else {
      navigation.goBack();
    }
    navigationTimer.current = setTimeout(() => {
      navigationLocked.current = false;
      navigationTimer.current = null;
    }, 600);
  }, [navigation, route.params?.returnTo]);

  const requestCameraAccess = async (): Promise<void> => {
    if (permissionRequestLocked.current) {
      return;
    }

    permissionRequestLocked.current = true;
    setPermissionBusy(true);
    setPermissionError(false);
    try {
      const response = await requestPermission();
      if (response.granted && mounted.current) {
        setStep("camera");
      } else if (mounted.current) {
        setPermissionError(true);
      }
    } catch (error: unknown) {
      console.error("Unable to request camera permission:", error);
      if (mounted.current) {
        setPermissionError(true);
      }
    } finally {
      permissionRequestLocked.current = false;
      if (mounted.current) {
        setPermissionBusy(false);
      }
    }
  };

  const openSystemSettings = async (): Promise<void> => {
    try {
      await Linking.openSettings();
    } catch (error: unknown) {
      console.error("Unable to open app settings:", error);
      if (mounted.current) {
        setPermissionError(true);
      }
    }
  };

  const updatePreviewSize = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setPreviewSize({ width, height });
  };

  const updateSliderWidth = (event: LayoutChangeEvent): void => {
    setSliderWidth(event.nativeEvent.layout.width);
  };

  const setCircleDiameter = (diameter: number): void => {
    const bounded = Math.min(
      MAX_CIRCLE_DIAMETER_DP,
      Math.max(MIN_CIRCLE_DIAMETER_DP, diameter),
    );
    setCircleDiameterDp(Math.round(bounded / 4) * 4);
  };

  const handleSliderPress = (event: GestureResponderEvent): void => {
    if (sliderWidth <= 0) {
      return;
    }

    const ratio = Math.min(
      1,
      Math.max(0, event.nativeEvent.locationX / sliderWidth),
    );
    setCircleDiameter(
      MIN_CIRCLE_DIAMETER_DP +
        ratio * (MAX_CIRCLE_DIAMETER_DP - MIN_CIRCLE_DIAMETER_DP),
    );
  };

  const assessImageQuality = async (
    capture: ScreeningCapturePayload,
  ): Promise<void> => {
    setQuality(null);
    setQualityFailed(false);
    setQualityLoading(true);
    try {
      const prepared = await prepareImageTensor(capture.imageUri, 224);
      const tensor = prepared.tensor;
      const pixelCount = tensor.length / 3;
      let totalBrightness = 0;
      let clippedPixelCount = 0;

      for (let index = 0; index < tensor.length; index += 3) {
        const brightness =
          tensor[index] * 0.2126 +
          tensor[index + 1] * 0.7152 +
          tensor[index + 2] * 0.0722;
        totalBrightness += brightness;
        if (brightness < 0.025 || brightness > 0.975) {
          clippedPixelCount += 1;
        }
      }

      tensor.fill(0);
      const averageBrightness = totalBrightness / pixelCount;
      const clippedRatio = clippedPixelCount / pixelCount;
      const checks: QualityChecks = {
        resolution:
          capture.originalWidth >= 640 && capture.originalHeight >= 640,
        brightness:
          averageBrightness >= 0.12 &&
          averageBrightness <= 0.88 &&
          clippedRatio <= 0.4,
        reference:
          capture.referencePixelDiameterOriginal >= MIN_REFERENCE_PIXELS &&
          capture.referencePixelDiameterOriginal <=
            Math.min(capture.originalWidth, capture.originalHeight) * 0.4,
      };

      if (mounted.current) {
        setQuality(checks);
      }
    } catch (error: unknown) {
      console.error("Unable to check the captured image quality:", error);
      if (mounted.current) {
        setQualityFailed(true);
      }
    } finally {
      if (mounted.current) {
        setQualityLoading(false);
      }
    }
  };

  const capturePhoto = async (): Promise<void> => {
    if (
      captureLocked.current ||
      !cameraReady ||
      previewSize.width <= 0 ||
      previewSize.height <= 0 ||
      circleDiameterDp < MIN_REFERENCE_PIXELS
    ) {
      return;
    }

    captureLocked.current = true;
    setCapturing(true);
    setCameraError(false);
    setCaptureFailed(false);
    try {
      const picture = await cameraRef.current?.takePictureAsync({
        quality: 0.9,
      });
      if (!picture?.uri || picture.width <= 0 || picture.height <= 0) {
        throw new Error("Camera returned an empty or invalid picture.");
      }

      const referencePixelDiameterOriginal = mapOverlayCircleToImagePixels(
        circleDiameterDp,
        previewSize.width,
        previewSize.height,
        picture.width,
        picture.height,
      );
      if (referencePixelDiameterOriginal < MIN_REFERENCE_PIXELS) {
        throw new Error("Reference circle is too small in the captured image.");
      }

      const nextPayload: ScreeningCapturePayload = {
        imageUri: picture.uri,
        originalWidth: picture.width,
        originalHeight: picture.height,
        referencePixelDiameterOriginal,
        referenceDiameterMM,
        referenceObjectLabel: REFERENCE_OBJECT.label,
      };

      if (!mounted.current) {
        return;
      }
      setPayload(nextPayload);
      setStep("preview");
      void assessImageQuality(nextPayload);
    } catch (error: unknown) {
      console.error("Unable to capture an image:", error);
      if (mounted.current) {
        setCaptureFailed(true);
      }
    } finally {
      captureLocked.current = false;
      if (mounted.current) {
        setCapturing(false);
      }
    }
  };

  const retakePhoto = (): void => {
    setPayload(null);
    setQuality(null);
    setQualityFailed(false);
    setCameraError(false);
    setCaptureFailed(false);
    setCameraReady(false);
    setStep(permission?.granted ? "camera" : "permission");
  };

  const continueToResults = (): void => {
    if (navigationLocked.current || !payload || !quality) {
      return;
    }
    if (!quality.resolution || !quality.brightness || !quality.reference) {
      return;
    }

    navigationLocked.current = true;
    navigation.navigate("Results", { payload });
    navigationTimer.current = setTimeout(() => {
      navigationLocked.current = false;
      navigationTimer.current = null;
    }, 600);
  };

  const handleCameraMountError = (event: CameraMountError): void => {
    console.error("Camera could not be mounted:", event.message);
    if (!mounted.current) {
      return;
    }
    setCameraReady(false);
    setCameraError(true);
  };

  const retryCamera = (): void => {
    setCameraError(false);
    setCameraReady(false);
    setCameraKey((current) => current + 1);
  };

  const selectLanguage = (language: LanguageCode): void => {
    void i18n.changeLanguage(language);
  };

  const allChecksPassed =
    quality !== null &&
    quality.resolution &&
    quality.brightness &&
    quality.reference;
  const previewCircleDiameter =
    payload && previewSize.width > 0 && previewSize.height > 0
      ? payload.referencePixelDiameterOriginal *
        Math.min(
          previewSize.width / payload.originalWidth,
          previewSize.height / payload.originalHeight,
        )
      : 0;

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
        keyboardShouldPersistTaps="handled"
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
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("back", { defaultValue: "Back" })}
              onPress={navigateBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.buttonPressed,
              ]}
            >
              <Text style={styles.backButtonText}>
                ‹ {t("back", { defaultValue: "Back" })}
              </Text>
            </Pressable>
            <View style={styles.languagePill}>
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

          <View style={styles.titleRow}>
            <View style={styles.titleCopy}>
              <Text style={styles.eyebrow}>
                {t("appTitle", { defaultValue: "SkinScan LK" })}
              </Text>
              <Text style={styles.title} maxFontSizeMultiplier={1.3}>
                {t("captureTitle", { defaultValue: "Capture Lesion" })}
              </Text>
              <Text style={styles.subtitle}>
                {t("captureSubtitle", {
                  defaultValue:
                    "Frame the spot and a familiar reference object.",
                })}
              </Text>
            </View>
            {step === "camera" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  flashEnabled
                    ? t("captureFlashOff", { defaultValue: "Turn flash off" })
                    : t("captureFlashOn", { defaultValue: "Turn flash on" })
                }
                accessibilityState={{ selected: flashEnabled }}
                onPress={() => setFlashEnabled((enabled) => !enabled)}
                style={({ pressed }) => [
                  styles.flashButton,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.flashText}>
                  {flashEnabled ? "⚡" : "◉"}{" "}
                  {flashEnabled
                    ? t("captureFlashOnShort", { defaultValue: "Flash on" })
                    : t("captureFlashOffShort", { defaultValue: "Flash off" })}
                </Text>
              </Pressable>
            )}
          </View>

          {step === "permission" && (
            <View style={styles.permissionCard}>
              <View style={styles.permissionIcon}>
                <Text style={styles.permissionIconText}>⌕</Text>
              </View>
              <Text style={styles.cardTitle}>
                {t("capturePermissionTitle", {
                  defaultValue: "Camera access needed",
                })}
              </Text>
              <Text style={styles.cardDescription}>
                {t("capturePermissionDescription", {
                  defaultValue:
                    "Camera access lets you take a photo on this device. Your image is not sent to a server.",
                })}
              </Text>
              {(permissionError || permission?.canAskAgain === false) && (
                <Text style={styles.errorText} accessibilityRole="alert">
                  {permission?.canAskAgain
                    ? t("capturePermissionError", {
                        defaultValue:
                          "Camera access was not granted. You can try again.",
                      })
                    : t("capturePermissionSettingsHint", {
                        defaultValue:
                          "Camera access is blocked. Allow it in your device settings to continue.",
                      })}
                </Text>
              )}
              {permission?.granted ? (
                <AnimatedButton
                  label={t("captureOpenCamera", {
                    defaultValue: "Open Camera",
                  })}
                  onPress={() => setStep("camera")}
                  disabled={permissionBusy}
                />
              ) : permission?.canAskAgain === false ? (
                <AnimatedButton
                  label={t("captureOpenSettings", {
                    defaultValue: "Open Settings",
                  })}
                  onPress={() => void openSystemSettings()}
                  disabled={permissionBusy}
                />
              ) : (
                <AnimatedButton
                  label={
                    permissionBusy
                      ? t("loading", { defaultValue: "Please wait…" })
                      : t("captureAllowCamera", {
                          defaultValue: "Allow Camera",
                        })
                  }
                  onPress={() => void requestCameraAccess()}
                  disabled={permissionBusy}
                />
              )}
              <Text style={styles.disclaimer}>
                {t("screeningDisclaimer", {
                  defaultValue:
                    "Research screening support only — not a medical diagnosis",
                })}
              </Text>
            </View>
          )}

          {step === "camera" && (
            <>
              <View style={styles.referenceChip}>
                <View style={styles.referenceDot} />
                <Text style={styles.referenceText} numberOfLines={2}>
                  {t("captureReference", {
                    diameter: referenceDiameterMM,
                    defaultValue: `Reference: LKR 5 Coin (${referenceDiameterMM} mm)`,
                  })}
                </Text>
              </View>

              {cameraError ? (
                <View style={[styles.cameraFrame, styles.cameraErrorFrame]}>
                  <Text style={styles.cameraErrorTitle}>
                    {t("captureCameraUnavailable", {
                      defaultValue: "Camera unavailable",
                    })}
                  </Text>
                  <Text style={styles.cameraErrorDescription}>
                    {t("captureCameraUnavailableHint", {
                      defaultValue:
                        "Check camera permission or try opening the camera again.",
                    })}
                  </Text>
                  <AnimatedButton
                    label={t("captureRetryCamera", {
                      defaultValue: "Try Camera Again",
                    })}
                    onPress={retryCamera}
                    secondary
                  />
                </View>
              ) : (
                <View
                  style={[styles.cameraFrame, { height: cameraHeight }]}
                  onLayout={updatePreviewSize}
                >
                  <CameraView
                    key={cameraKey}
                    ref={cameraRef}
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    mode="picture"
                    flash={flashEnabled ? "on" : "off"}
                    onCameraReady={() => setCameraReady(true)}
                    onMountError={handleCameraMountError}
                  />
                  <View
                    pointerEvents="none"
                    style={styles.cameraGuide}
                    accessible
                    accessibilityLabel={t("captureFrameGuide", {
                      defaultValue:
                        "Frame the skin spot inside the rounded guide.",
                    })}
                  >
                    <View
                      style={[
                        styles.referenceCircleOuter,
                        {
                          width: circleDiameterDp,
                          height: circleDiameterDp,
                          borderRadius: circleDiameterDp / 2,
                        },
                      ]}
                    >
                      <View style={styles.referenceCircleInner} />
                    </View>
                  </View>
                  {!cameraReady && (
                    <View style={styles.cameraLoading}>
                      <ActivityIndicator color="#FFFFFF" />
                      <Text style={styles.cameraLoadingText}>
                        {t("captureCameraStarting", {
                          defaultValue: "Starting camera…",
                        })}
                      </Text>
                    </View>
                  )}
                  {cameraError && (
                    <View style={styles.cameraOverlayError}>
                      <Text style={styles.cameraErrorDescription}>
                        {t("captureCameraUnavailable", {
                          defaultValue: "Camera unavailable",
                        })}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <View style={styles.measurementCard}>
                <View style={styles.measurementHeading}>
                  <View style={styles.measurementCopy}>
                    <Text style={styles.measurementTitle}>
                      {t("captureAdjustCircle", {
                        defaultValue: "Fit the circle to your coin",
                      })}
                    </Text>
                    <Text style={styles.measurementSubtitle}>
                      {t("captureCircleSize", {
                        size: circleDiameterDp,
                        defaultValue: `Overlay size: ${circleDiameterDp} dp`,
                      })}
                    </Text>
                  </View>
                  <View style={styles.scalePill}>
                    <View style={styles.scaleDot} />
                    <Text style={styles.scaleText}>
                      {t("captureScaleReady", {
                        defaultValue: "Scale ready",
                      })}
                    </Text>
                  </View>
                </View>
                <View style={styles.sliderRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("captureCircleSmaller", {
                      defaultValue: "Make reference circle smaller",
                    })}
                    onPress={() => setCircleDiameter(circleDiameterDp - 8)}
                    style={({ pressed }) => [
                      styles.adjustButton,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Text style={styles.adjustButtonText}>−</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="adjustable"
                    accessibilityLabel={t("captureCircleControl", {
                      defaultValue: "Reference circle size",
                    })}
                    accessibilityValue={{
                      min: MIN_CIRCLE_DIAMETER_DP,
                      max: MAX_CIRCLE_DIAMETER_DP,
                      now: circleDiameterDp,
                    }}
                    accessibilityActions={[
                      { name: "increment" },
                      { name: "decrement" },
                    ]}
                    onAccessibilityAction={(event) => {
                      if (event.nativeEvent.actionName === "increment") {
                        setCircleDiameter(circleDiameterDp + 8);
                      } else if (event.nativeEvent.actionName === "decrement") {
                        setCircleDiameter(circleDiameterDp - 8);
                      }
                    }}
                    onLayout={updateSliderWidth}
                    onPress={handleSliderPress}
                    style={styles.sliderTouchArea}
                  >
                    <View style={styles.sliderTrack}>
                      <View
                        style={[
                          styles.sliderFill,
                          {
                            width: `${
                              ((circleDiameterDp - MIN_CIRCLE_DIAMETER_DP) /
                                (MAX_CIRCLE_DIAMETER_DP -
                                  MIN_CIRCLE_DIAMETER_DP)) *
                              100
                            }%`,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.sliderThumb,
                          {
                            left: `${
                              ((circleDiameterDp - MIN_CIRCLE_DIAMETER_DP) /
                                (MAX_CIRCLE_DIAMETER_DP -
                                  MIN_CIRCLE_DIAMETER_DP)) *
                              100
                            }%`,
                          },
                        ]}
                      />
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("captureCircleLarger", {
                      defaultValue: "Make reference circle larger",
                    })}
                    onPress={() => setCircleDiameter(circleDiameterDp + 8)}
                    style={({ pressed }) => [
                      styles.adjustButton,
                      pressed && styles.buttonPressed,
                    ]}
                  >
                    <Text style={styles.adjustButtonText}>+</Text>
                  </Pressable>
                </View>
                {cameraError && (
                  <Text style={styles.errorText} accessibilityRole="alert">
                    {t("captureCameraUnavailableHint", {
                      defaultValue:
                        "Check camera permission or try opening the camera again.",
                    })}
                  </Text>
                )}
                {captureFailed && (
                  <Text style={styles.errorText} accessibilityRole="alert">
                    {t("captureFailure", {
                      defaultValue:
                        "The photo could not be captured. Keep the camera steady and try again.",
                    })}
                  </Text>
                )}
              </View>

              <View style={styles.tipCard}>
                <Text style={styles.tipIcon}>✦</Text>
                <Text style={styles.tipText}>
                  {t("captureTips", {
                    defaultValue:
                      "Use bright, even light. Keep the coin flat beside the spot.",
                  })}
                </Text>
              </View>
              <AnimatedButton
                label={
                  capturing
                    ? t("captureTakingPhoto", {
                        defaultValue: "Taking photo…",
                      })
                    : t("captureTakePhoto", {
                        defaultValue: "Capture Photo",
                      })
                }
                onPress={() => void capturePhoto()}
                disabled={
                  capturing ||
                  !cameraReady ||
                  cameraError ||
                  circleDiameterDp < MIN_REFERENCE_PIXELS
                }
              />
              <Text style={styles.disclaimer}>
                {t("screeningDisclaimer", {
                  defaultValue:
                    "Research screening support only — not a medical diagnosis",
                })}
              </Text>
            </>
          )}

          {step === "preview" && payload && (
            <>
              <View style={styles.previewFrame} onLayout={updatePreviewSize}>
                <Image
                  source={{ uri: payload.imageUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="contain"
                  accessibilityLabel={t("capturePhotoPreview", {
                    defaultValue: "Captured skin screening photo",
                  })}
                />
                {previewCircleDiameter > 0 && (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.previewCircle,
                      {
                        width: previewCircleDiameter,
                        height: previewCircleDiameter,
                        borderRadius: previewCircleDiameter / 2,
                      },
                    ]}
                  />
                )}
              </View>

              <View style={styles.qualityCard}>
                <View style={styles.qualityHeading}>
                  <Text style={styles.qualityTitle}>
                    {t("captureQualityTitle", {
                      defaultValue: "Photo quality",
                    })}
                  </Text>
                  {qualityLoading ? (
                    <ActivityIndicator color="#147D72" />
                  ) : (
                    <View
                      style={[
                        styles.qualityBadge,
                        allChecksPassed
                          ? styles.qualityBadgePass
                          : styles.qualityBadgeWarning,
                      ]}
                    >
                      <Text
                        style={[
                          styles.qualityBadgeText,
                          allChecksPassed
                            ? styles.qualityPassText
                            : styles.qualityWarningText,
                        ]}
                      >
                        {allChecksPassed
                          ? t("captureQualityPass", {
                              defaultValue: "Looks good",
                            })
                          : t("captureQualityWarning", {
                              defaultValue: "Needs attention",
                            })}
                      </Text>
                    </View>
                  )}
                </View>
                {qualityLoading ? (
                  <Text style={styles.cardDescription}>
                    {t("captureQualityChecking", {
                      defaultValue: "Checking light, size, and reference…",
                    })}
                  </Text>
                ) : qualityFailed ? (
                  <Text style={styles.qualityGuidance}>
                    {t("captureQualityCheckFailed", {
                      defaultValue:
                        "The photo could not be checked. Retake it in brighter, even light.",
                    })}
                  </Text>
                ) : quality ? (
                  <>
                    <QualityRow
                      passed={quality.resolution}
                      label={t("captureQualityResolution", {
                        defaultValue: "Photo resolution",
                      })}
                      detail={t(
                        quality.resolution
                          ? "captureQualityResolutionPass"
                          : "captureQualityResolutionFail",
                        {
                          defaultValue: quality.resolution
                            ? "Suitable for a closer look"
                            : "Move closer and keep the photo steady",
                        },
                      )}
                    />
                    <QualityRow
                      passed={quality.brightness}
                      label={t("captureQualityBrightness", {
                        defaultValue: "Lighting",
                      })}
                      detail={t(
                        quality.brightness
                          ? "captureQualityBrightnessPass"
                          : "captureQualityBrightnessFail",
                        {
                          defaultValue: quality.brightness
                            ? "Exposure looks balanced"
                            : "Avoid shadows or very bright glare",
                        },
                      )}
                    />
                    <QualityRow
                      passed={quality.reference}
                      label={t("captureQualityReference", {
                        defaultValue: "Reference circle",
                      })}
                      detail={t(
                        quality.reference
                          ? "captureQualityReferencePass"
                          : "captureQualityReferenceFail",
                        {
                          pixels: Math.round(
                            payload.referencePixelDiameterOriginal,
                          ),
                          defaultValue: quality.reference
                            ? `Measured at ${Math.round(payload.referencePixelDiameterOriginal)} px`
                            : "Make sure the coin is fully visible and circle-sized",
                        },
                      )}
                    />
                    {!allChecksPassed && (
                      <Text style={styles.qualityGuidance}>
                        {t("captureQualityRetakeTip", {
                          defaultValue:
                            "Retake with even light, a steady camera, and the coin fully visible.",
                        })}
                      </Text>
                    )}
                  </>
                ) : null}
                <Text style={styles.referenceMeasurement}>
                  {t("captureReferenceMeasured", {
                    pixels: Math.round(payload.referencePixelDiameterOriginal),
                    defaultValue: `Reference measured: ${Math.round(payload.referencePixelDiameterOriginal)} px`,
                  })}
                </Text>
              </View>

              <View style={styles.previewActions}>
                <AnimatedButton
                  label={t("captureRetake", { defaultValue: "Retake" })}
                  onPress={retakePhoto}
                  secondary
                />
                <AnimatedButton
                  label={t("captureAnalyze", {
                    defaultValue: "Analyze Screening",
                  })}
                  onPress={continueToResults}
                  disabled={!allChecksPassed || qualityLoading}
                />
              </View>
              <Text style={styles.disclaimer}>
                {t("screeningDisclaimer", {
                  defaultValue:
                    "Research screening support only — not a medical diagnosis",
                })}
              </Text>
            </>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

interface AnimatedButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}

function AnimatedButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: AnimatedButtonProps): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(
    () => () => {
      animation.current?.stop();
    },
    [],
  );

  const animateScale = (toValue: number): void => {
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
      onPressIn={() => animateScale(0.98)}
      onPressOut={() => animateScale(1)}
      style={styles.actionPressable}
    >
      <Animated.View
        style={[
          styles.actionButton,
          secondary && styles.actionButtonSecondary,
          disabled && styles.actionButtonDisabled,
          { transform: [{ scale }] },
        ]}
      >
        <Text
          style={[
            styles.actionButtonText,
            secondary && styles.actionButtonSecondaryText,
            disabled && styles.actionButtonDisabledText,
          ]}
          maxFontSizeMultiplier={1.3}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

interface QualityRowProps {
  passed: boolean;
  label: string;
  detail: string;
}

function QualityRow({
  passed,
  label,
  detail,
}: QualityRowProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <View style={styles.qualityRow}>
      <View
        style={[
          styles.qualityStatusDot,
          passed ? styles.qualityStatusPass : styles.qualityStatusWarning,
        ]}
      />
      <View style={styles.qualityRowCopy}>
        <Text style={styles.qualityRowTitle}>{label}</Text>
        <Text style={styles.qualityRowDetail}>{detail}</Text>
      </View>
      <Text
        style={[
          styles.qualityRowStatus,
          passed ? styles.qualityPassText : styles.qualityWarningText,
        ]}
      >
        {passed
          ? t("capturePassLabel", { defaultValue: "Pass" })
          : t("captureWarningLabel", { defaultValue: "Check" })}
      </Text>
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
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  header: {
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
  backButtonText: {
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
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
    marginTop: 6,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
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
    fontSize: 25,
    lineHeight: 32,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 3,
    color: "#607772",
    fontSize: 13,
    lineHeight: 19,
  },
  flashButton: {
    minHeight: 48,
    paddingHorizontal: 10,
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#E4F1ED",
  },
  flashText: {
    color: "#147D72",
    fontSize: 11,
    fontWeight: "700",
  },
  buttonPressed: {
    opacity: 0.72,
  },
  permissionCard: {
    marginTop: 16,
    padding: 20,
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  permissionIcon: {
    width: 48,
    height: 48,
    marginBottom: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "#E4F1ED",
  },
  permissionIconText: {
    color: "#147D72",
    fontSize: 29,
    fontWeight: "600",
  },
  cardTitle: {
    color: "#173A36",
    fontSize: 18,
    lineHeight: 25,
    fontWeight: "700",
  },
  cardDescription: {
    marginTop: 7,
    color: "#607772",
    fontSize: 14,
    lineHeight: 21,
  },
  errorText: {
    marginTop: 12,
    color: "#9E3D36",
    fontSize: 13,
    lineHeight: 19,
  },
  disclaimer: {
    marginTop: 14,
    color: "#647A75",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    alignSelf: "stretch",
  },
  referenceChip: {
    minHeight: 38,
    marginBottom: 9,
    paddingHorizontal: 12,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 18,
    backgroundColor: "#E4F1ED",
  },
  referenceDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#147D72",
  },
  referenceText: {
    flexShrink: 1,
    color: "#147D72",
    fontSize: 12,
    fontWeight: "700",
  },
  cameraFrame: {
    width: "100%",
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 22,
    backgroundColor: "#173A36",
  },
  cameraGuide: {
    ...StyleSheet.absoluteFill,
    margin: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.75)",
    borderRadius: 28,
  },
  referenceCircleOuter: {
    width: 84,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    borderRadius: 44,
    backgroundColor: "rgba(20,125,114,0.12)",
  },
  referenceCircleInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FFFFFF",
  },
  cameraLoading: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(23,58,54,0.44)",
  },
  cameraLoadingText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  cameraErrorFrame: {
    minHeight: 220,
    padding: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  cameraErrorTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    lineHeight: 25,
    fontWeight: "700",
    textAlign: "center",
  },
  cameraErrorDescription: {
    marginTop: 8,
    color: "#E1F2ED",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
  cameraOverlayError: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(23,58,54,0.9)",
  },
  measurementCard: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  measurementHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  measurementCopy: {
    flex: 1,
    minWidth: 0,
  },
  measurementTitle: {
    color: "#173A36",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
  },
  measurementSubtitle: {
    marginTop: 2,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  scalePill: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: "#E4F1ED",
  },
  scaleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#147D72",
  },
  scaleText: {
    color: "#147D72",
    fontSize: 10,
    fontWeight: "700",
  },
  sliderRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  adjustButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#F0F6F4",
  },
  adjustButtonText: {
    color: "#147D72",
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "600",
  },
  sliderTouchArea: {
    flex: 1,
    height: 48,
    justifyContent: "center",
  },
  sliderTrack: {
    height: 6,
    borderRadius: 4,
    backgroundColor: "#DFEAE6",
  },
  sliderFill: {
    height: 6,
    borderRadius: 4,
    backgroundColor: "#147D72",
  },
  sliderThumb: {
    position: "absolute",
    top: -6,
    width: 18,
    height: 18,
    marginLeft: -9,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    borderRadius: 9,
    backgroundColor: "#147D72",
    elevation: 2,
  },
  tipCard: {
    minHeight: 48,
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    backgroundColor: "#EAF3F0",
  },
  tipIcon: {
    color: "#147D72",
    fontSize: 17,
    fontWeight: "700",
  },
  tipText: {
    flex: 1,
    color: "#33544E",
    fontSize: 12,
    lineHeight: 18,
  },
  actionPressable: {
    marginTop: 7,
    borderRadius: 16,
  },
  actionButton: {
    minHeight: 52,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#147D72",
    borderRadius: 16,
    backgroundColor: "#147D72",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  actionButtonSecondary: {
    borderColor: "#D8E6E1",
    backgroundColor: "#FFFFFF",
  },
  actionButtonDisabled: {
    borderColor: "#D8E3DF",
    backgroundColor: "#D8E3DF",
    shadowOpacity: 0,
    elevation: 0,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
    textAlign: "center",
  },
  actionButtonSecondaryText: {
    color: "#147D72",
  },
  actionButtonDisabledText: {
    color: "#748681",
  },
  previewFrame: {
    height: 330,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "#173A36",
  },
  previewCircle: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    backgroundColor: "rgba(20,125,114,0.12)",
  },
  qualityCard: {
    marginTop: 12,
    padding: 15,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  qualityHeading: {
    minHeight: 34,
    marginBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  qualityTitle: {
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  qualityBadge: {
    minHeight: 28,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  qualityBadgePass: {
    backgroundColor: "#E4F1ED",
  },
  qualityBadgeWarning: {
    backgroundColor: "#FFF1D8",
  },
  qualityBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  qualityPassText: {
    color: "#147D72",
  },
  qualityWarningText: {
    color: "#785521",
  },
  qualityRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5EEEA",
  },
  qualityStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  qualityStatusPass: {
    backgroundColor: "#147D72",
  },
  qualityStatusWarning: {
    backgroundColor: "#C58B2B",
  },
  qualityRowCopy: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 6,
  },
  qualityRowTitle: {
    color: "#33544E",
    fontSize: 12,
    fontWeight: "700",
  },
  qualityRowDetail: {
    marginTop: 2,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  qualityRowStatus: {
    fontSize: 10,
    fontWeight: "700",
  },
  qualityGuidance: {
    marginTop: 8,
    color: "#785521",
    fontSize: 12,
    lineHeight: 18,
  },
  referenceMeasurement: {
    marginTop: 8,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  previewActions: {
    marginTop: 5,
    gap: 2,
  },
});
