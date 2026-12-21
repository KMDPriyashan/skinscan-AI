import { useEffect, useRef } from "react";
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import i18n from "../i18n";
import { authService, PROTOTYPE_MODE } from "../services/auth";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;
type LanguageCode = "en" | "si" | "ta";
type HomeDestination = "ScreeningCapture" | "History" | "FollowUp";

const languages: { code: LanguageCode; label: string; name: string }[] = [
  { code: "en", label: "EN", name: "English" },
  { code: "si", label: "SI", name: "සිංහල" },
  { code: "ta", label: "TA", name: "தமிழ்" },
];

export function HomeScreen({ navigation, route }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const entranceOffset = useRef(new Animated.Value(12)).current;
  const entranceAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const navigationLocked = useRef(false);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guest = route.params?.guest === true;
  const authenticated = route.params?.authenticated === true;
  const fullName =
    route.params?.fullName?.trim() || route.params?.displayName?.trim();
  const email = route.params?.email?.trim();
  const activeLanguage =
    languages.find((language) => i18n.language.startsWith(language.code))
      ?.code ?? "en";

  useEffect(() => {
    entranceAnimation.current = Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.timing(entranceOffset, {
        toValue: 0,
        duration: 420,
        useNativeDriver: true,
      }),
    ]);
    entranceAnimation.current.start();

    return () => {
      entranceAnimation.current?.stop();
      if (navigationTimer.current) {
        clearTimeout(navigationTimer.current);
      }
    };
  }, [entranceOpacity, entranceOffset]);

  const navigateOnce = (destination: HomeDestination): void => {
    if (navigationLocked.current) {
      return;
    }

    navigationLocked.current = true;
    navigation.navigate(destination);
    navigationTimer.current = setTimeout(() => {
      navigationLocked.current = false;
      navigationTimer.current = null;
    }, 500);
  };

  const signOut = async (): Promise<void> => {
    if (navigationLocked.current) {
      return;
    }

    navigationLocked.current = true;
    try {
      await authService.logout();
      navigation.reset({
        index: 0,
        routes: [{ name: "AuthChoice" }],
      });
    } catch (error: unknown) {
      navigationLocked.current = false;
      console.error("Unable to clear the local prototype session:", error);
      Alert.alert(t("homeSignOutFailedTitle"), t("homeSignOutFailedMessage"));
    }
  };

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
            <View style={styles.greeting}>
              <Text style={styles.eyebrow}>{t("appTitle")}</Text>
              <Text style={styles.greetingTitle} maxFontSizeMultiplier={1.3}>
                {t("homeGreeting", { defaultValue: "Welcome back" })}
              </Text>
              <Text
                style={styles.userName}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                {fullName ||
                  email ||
                  t("homeDefaultName", { defaultValue: "there" })}
              </Text>
              {fullName && email && fullName !== email && (
                <Text style={styles.userEmail} numberOfLines={1}>
                  {email}
                </Text>
              )}
              {authenticated && PROTOTYPE_MODE && (
                <Text style={styles.prototypeBadge}>
                  {t("homePrototypeBadge", {
                    defaultValue: "Prototype Local Auth",
                  })}
                </Text>
              )}
            </View>
            <View style={styles.headerControls}>
              <View
                style={styles.statusPill}
                accessibilityLabel={t("homeLocalStatus", {
                  defaultValue: "Offline ready",
                })}
              >
                <View style={styles.statusDot} />
                <Text style={styles.statusText} numberOfLines={1}>
                  {t("homeLocalStatus", { defaultValue: "Offline ready" })}
                </Text>
              </View>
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
                      onPress={() => {
                        void i18n.changeLanguage(language.code);
                      }}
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

          {guest && (
            <Text style={styles.guestNote}>
              {t("homeGuestNote", { defaultValue: "Offline guest mode" })}
            </Text>
          )}

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
              {t("homeTitle", { defaultValue: "Skin screening support" })}
            </Text>
            <Text style={styles.sectionDescription}>
              {t("homeSubtitle", {
                defaultValue:
                  "A simple way to keep track of changes in your skin.",
              })}
            </Text>
          </View>

          <ActionCard
            title={t("homeStartTitle", {
              defaultValue: "Start Skin Screening",
            })}
            description={t("homeStartDescription", {
              defaultValue:
                "Capture an image with a reference guide for a calibrated view and lesion size.",
            })}
            icon="＋"
            primary
            onPress={() => navigateOnce("ScreeningCapture")}
          />

          <View style={styles.quickActions}>
            <ActionCard
              title={t("homeHistoryTitle", {
                defaultValue: "Screening History",
              })}
              description={t("homeHistoryDescription", {
                defaultValue: "View past checks and saved results.",
              })}
              icon="◷"
              onPress={() => navigateOnce("History")}
            />
            <ActionCard
              title={t("homeFollowUpTitle", {
                defaultValue: "Follow-Up Reminders",
              })}
              description={t("homeFollowUpDescription", {
                defaultValue: "Keep track of check-ins and reminders.",
              })}
              icon="✓"
              onPress={() => navigateOnce("FollowUp")}
            />
          </View>

          <View style={styles.stepsCard}>
            <Text style={styles.stepsTitle}>
              {t("homeHowItWorks", { defaultValue: "How it works" })}
            </Text>
            <Step
              number="1"
              text={t("homeStepOne", {
                defaultValue: "Frame the spot with a reference object.",
              })}
            />
            <Step
              number="2"
              text={t("homeStepTwo", {
                defaultValue:
                  "Get an on-device calibrated view and measurement.",
              })}
            />
            <Step
              number="3"
              text={t("homeStepThree", {
                defaultValue: "Review guidance and save it locally.",
              })}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.prototypeNote}>
              {t("homePrototypeNote", {
                defaultValue:
                  "Local prototype only. This screening support is not a medical diagnosis.",
              })}
            </Text>
            <Text style={styles.disclaimer}>
              {t("screeningDisclaimer", {
                defaultValue:
                  "Research screening support only — not a medical diagnosis",
              })}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void signOut()}
              style={({ pressed }) => [
                styles.accountButton,
                pressed && styles.accountButtonPressed,
              ]}
            >
              <Text style={styles.accountButtonText}>
                {t("homeSwitchAccount", {
                  defaultValue: "Sign Out / Switch Account",
                })}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

interface ActionCardProps {
  title: string;
  description: string;
  icon: string;
  onPress: () => void;
  primary?: boolean;
}

function ActionCard({
  title,
  description,
  icon,
  onPress,
  primary = false,
}: ActionCardProps): React.JSX.Element {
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
      onPress={onPress}
      onPressIn={() => animateScale(0.98)}
      onPressOut={() => animateScale(1)}
      style={styles.cardPressable}
    >
      <Animated.View
        style={[
          styles.actionCard,
          primary && styles.primaryCard,
          { transform: [{ scale }] },
        ]}
      >
        <View
          style={[styles.cardIcon, primary && styles.primaryCardIcon]}
          accessible={false}
        >
          <Text
            style={[styles.cardIconText, primary && styles.primaryIconText]}
          >
            {icon}
          </Text>
        </View>
        <View style={styles.cardCopy}>
          <Text
            style={[styles.cardTitle, primary && styles.primaryCardTitle]}
            maxFontSizeMultiplier={1.3}
          >
            {title}
          </Text>
          <Text
            style={[
              styles.cardDescription,
              primary && styles.primaryCardDescription,
            ]}
          >
            {description}
          </Text>
        </View>
        <Text style={[styles.cardArrow, primary && styles.primaryCardTitle]}>
          ›
        </Text>
      </Animated.View>
    </Pressable>
  );
}

interface StepProps {
  number: string;
  text: string;
}

function Step({ number, text }: StepProps): React.JSX.Element {
  return (
    <View style={styles.step}>
      <View style={styles.stepNumber}>
        <Text style={styles.stepNumberText}>{number}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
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
    paddingBottom: 10,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  header: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  greeting: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    marginBottom: 5,
    color: "#147D72",
    fontSize: 13,
    fontWeight: "700",
  },
  greetingTitle: {
    color: "#173A36",
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "700",
  },
  userName: {
    marginTop: 2,
    color: "#607772",
    fontSize: 14,
    lineHeight: 20,
  },
  userEmail: {
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
  },
  prototypeBadge: {
    alignSelf: "flex-start",
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: "#FFF1D8",
    color: "#785521",
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
  },
  headerControls: {
    alignItems: "flex-end",
    gap: 8,
  },
  statusPill: {
    minHeight: 30,
    maxWidth: 150,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 18,
    backgroundColor: "#E4F1ED",
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#147D72",
  },
  statusText: {
    flexShrink: 1,
    color: "#147D72",
    fontSize: 11,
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
  guestNote: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
    overflow: "hidden",
    borderRadius: 16,
    backgroundColor: "#E4F1ED",
    color: "#147D72",
    fontSize: 12,
    fontWeight: "600",
  },
  sectionHeading: {
    marginTop: 18,
    marginBottom: 14,
  },
  sectionTitle: {
    color: "#173A36",
    fontSize: 25,
    lineHeight: 32,
    fontWeight: "700",
  },
  sectionDescription: {
    marginTop: 5,
    color: "#607772",
    fontSize: 14,
    lineHeight: 21,
  },
  cardPressable: {
    marginBottom: 10,
    borderRadius: 18,
  },
  actionCard: {
    minHeight: 88,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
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
  primaryCard: {
    minHeight: 112,
    borderColor: "#147D72",
    backgroundColor: "#147D72",
  },
  cardIcon: {
    width: 42,
    height: 42,
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#E4F1ED",
  },
  primaryCardIcon: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  cardIconText: {
    color: "#147D72",
    fontSize: 23,
    fontWeight: "600",
  },
  primaryIconText: {
    color: "#FFFFFF",
  },
  cardCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 7,
  },
  cardTitle: {
    color: "#173A36",
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
  },
  primaryCardTitle: {
    color: "#FFFFFF",
  },
  cardDescription: {
    marginTop: 4,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  primaryCardDescription: {
    color: "#E1F2ED",
  },
  cardArrow: {
    color: "#147D72",
    fontSize: 25,
    lineHeight: 28,
  },
  quickActions: {
    gap: 0,
  },
  stepsCard: {
    marginTop: 1,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  stepsTitle: {
    marginBottom: 11,
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  step: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stepNumber: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#E4F1ED",
  },
  stepNumberText: {
    color: "#147D72",
    fontSize: 12,
    fontWeight: "700",
  },
  stepText: {
    flex: 1,
    color: "#33544E",
    fontSize: 12,
    lineHeight: 18,
  },
  footer: {
    marginTop: 12,
    alignItems: "center",
  },
  prototypeNote: {
    marginBottom: 8,
    color: "#607772",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  disclaimer: {
    color: "#647A75",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
  },
  accountButton: {
    minHeight: 48,
    marginTop: 5,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  accountButtonPressed: {
    opacity: 0.7,
  },
  accountButtonText: {
    color: "#147D72",
    fontSize: 13,
    fontWeight: "700",
  },
});
