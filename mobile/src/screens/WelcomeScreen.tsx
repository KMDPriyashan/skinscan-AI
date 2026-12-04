import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";

type Props = NativeStackScreenProps<RootStackParamList, "Welcome">;

export function WelcomeScreen({ navigation }: Props): React.JSX.Element {
  const { t } = useTranslation();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.82)).current;
  const translateY = useRef(new Animated.Value(18)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitioned = useRef(false);

  const continueToAuth = (): void => {
    if (transitioned.current) {
      return;
    }

    transitioned.current = true;
    if (timer.current) {
      clearTimeout(timer.current);
    }
    animation.current?.stop();
    navigation.replace("AuthChoice");
  };

  useEffect(() => {
    animation.current = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        damping: 12,
        stiffness: 100,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 650,
        useNativeDriver: true,
      }),
    ]);

    animation.current.start(({ finished }) => {
      if (finished && !transitioned.current) {
        timer.current = setTimeout(continueToAuth, 1700);
      }
    });

    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
      animation.current?.stop();
    };
  }, [opacity, scale, translateY]);

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "bottom", "left", "right"]}
    >
      <Pressable
        style={styles.container}
        onPress={continueToAuth}
        accessibilityRole="button"
        accessibilityLabel={t("welcomeContinue")}
      >
        <Animated.View
          style={[
            styles.content,
            {
              opacity,
              transform: [{ scale }, { translateY }],
            },
          ]}
        >
          <View
            style={styles.logo}
            accessible
            accessibilityLabel={t("appTitle")}
          >
            <View style={styles.logoInner}>
              <View style={styles.markVertical} />
              <View style={styles.markHorizontal} />
            </View>
            <View style={styles.logoDot} />
          </View>
          <Text style={styles.title}>{t("appTitle")}</Text>
          <Text style={styles.subtitle}>{t("welcomeSubtitle")}</Text>
        </Animated.View>

        <View style={styles.footer}>
          <Text style={styles.disclaimer}>{t("screeningDisclaimer")}</Text>
          <Text style={styles.continue}>{t("welcomeContinue")}</Text>
        </View>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  content: {
    alignItems: "center",
  },
  logo: {
    width: 116,
    height: 116,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DDF2EC",
    marginBottom: 28,
  },
  logoInner: {
    width: 64,
    height: 64,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#147D72",
  },
  markVertical: {
    position: "absolute",
    width: 10,
    height: 38,
    borderRadius: 5,
    backgroundColor: "#FFFFFF",
  },
  markHorizontal: {
    position: "absolute",
    width: 38,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#FFFFFF",
  },
  logoDot: {
    position: "absolute",
    width: 17,
    height: 17,
    right: 12,
    top: 12,
    borderRadius: 9,
    backgroundColor: "#E8A76B",
    borderWidth: 3,
    borderColor: "#DDF2EC",
  },
  title: {
    color: "#173A36",
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  subtitle: {
    maxWidth: 300,
    marginTop: 12,
    color: "#607772",
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 8,
    alignItems: "center",
    gap: 12,
  },
  disclaimer: {
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  continue: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 13,
    color: "#147D72",
    fontSize: 15,
    fontWeight: "700",
  },
});
