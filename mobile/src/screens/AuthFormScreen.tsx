import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

export type AuthMode = "login" | "signUp";

interface AuthFormScreenProps {
  mode: AuthMode;
  onBack: () => void;
  onContinue: (details: { displayName?: string; email: string }) => void;
}

interface FormValues {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export function AuthFormScreen({
  mode,
  onBack,
  onContinue,
}: AuthFormScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const [values, setValues] = useState<FormValues>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const submitting = useRef(false);
  const isSignUp = mode === "signUp";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      submitting.current = false;
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  const updateValue = (key: keyof FormValues, value: string): void => {
    setValues((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const submit = (): void => {
    if (submitting.current) {
      return;
    }

    const email = values.email.trim();
    if (
      !email ||
      !values.password ||
      (isSignUp && (!values.name.trim() || !values.confirmPassword))
    ) {
      setError(t("errorRequired"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t("errorEmail"));
      return;
    }
    if (values.password.length < 8) {
      setError(t("errorPassword"));
      return;
    }
    if (isSignUp && values.password !== values.confirmPassword) {
      setError(t("errorPasswordMatch"));
      return;
    }

    submitting.current = true;
    setError(null);
    setLoading(true);
    timer.current = setTimeout(() => {
      if (mounted.current) {
        setLoading(false);
        onContinue({
          ...(isSignUp ? { displayName: values.name.trim() } : {}),
          email,
        });
      }
      submitting.current = false;
      timer.current = null;
    }, 350);
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top", "bottom", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("back")}
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹ {t("back")}</Text>
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>{t("appTitle")}</Text>
          <Text style={styles.title}>
            {isSignUp ? t("signUpTitle") : t("loginTitle")}
          </Text>
          <Text style={styles.subtitle}>{t("authSubtitle")}</Text>
        </View>

        <View style={styles.form}>
          {isSignUp && (
            <FormField
              label={t("name")}
              value={values.name}
              onChangeText={(value) => updateValue("name", value)}
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
            />
          )}
          <FormField
            label={t("email")}
            value={values.email}
            onChangeText={(value) => updateValue("email", value)}
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            autoCapitalize="none"
            returnKeyType="next"
          />
          <FormField
            label={t("password")}
            value={values.password}
            onChangeText={(value) => updateValue("password", value)}
            autoComplete={isSignUp ? "new-password" : "current-password"}
            textContentType={isSignUp ? "newPassword" : "password"}
            secureTextEntry
            returnKeyType={isSignUp ? "next" : "done"}
          />
          {isSignUp && (
            <FormField
              label={t("confirmPassword")}
              value={values.confirmPassword}
              onChangeText={(value) => updateValue("confirmPassword", value)}
              autoComplete="new-password"
              textContentType="newPassword"
              secureTextEntry
              returnKeyType="done"
            />
          )}
        </View>

        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={submit}
          style={({ pressed }) => [
            styles.submitButton,
            pressed && !loading && styles.submitPressed,
            loading && styles.submitDisabled,
          ]}
        >
          {loading ? (
            <View style={styles.loadingContent}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.submitText}>{t("loading")}</Text>
            </View>
          ) : (
            <Text style={styles.submitText}>
              {isSignUp ? t("submitSignUp") : t("submitLogin")}
            </Text>
          )}
        </Pressable>

        <Text style={styles.disclaimer}>{t("screeningDisclaimer")}</Text>
        <Text style={styles.localPreview}>
          {t("authLocalPreview", {
            defaultValue:
              "Local preview only: your credentials are not sent or saved.",
          })}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  autoComplete: "name" | "email" | "new-password" | "current-password";
  textContentType: "name" | "emailAddress" | "newPassword" | "password";
  keyboardType?: "email-address";
  autoCapitalize?: "none";
  secureTextEntry?: boolean;
  returnKeyType: "next" | "done";
}

function FormField({
  label,
  value,
  onChangeText,
  autoComplete,
  textContentType,
  keyboardType,
  autoCapitalize,
  secureTextEntry = false,
  returnKeyType,
}: FormFieldProps): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        autoComplete={autoComplete}
        textContentType={textContentType}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        secureTextEntry={secureTextEntry}
        returnKeyType={returnKeyType}
        editable
        style={styles.input}
        placeholderTextColor="#8A9B97"
      />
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
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 20,
  },
  backButton: {
    minHeight: 48,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingRight: 16,
  },
  backText: {
    color: "#147D72",
    fontSize: 15,
    fontWeight: "700",
  },
  heading: {
    marginTop: 22,
    marginBottom: 28,
  },
  eyebrow: {
    marginBottom: 10,
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  title: {
    color: "#173A36",
    fontSize: 29,
    lineHeight: 37,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 8,
    color: "#607772",
    fontSize: 15,
    lineHeight: 23,
  },
  form: {
    gap: 16,
  },
  field: {
    gap: 7,
  },
  label: {
    color: "#33544E",
    fontSize: 14,
    fontWeight: "600",
  },
  input: {
    minHeight: 52,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: "#DCE8E4",
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    color: "#173A36",
    fontSize: 16,
  },
  error: {
    marginTop: 14,
    color: "#A33B35",
    fontSize: 14,
    lineHeight: 20,
  },
  submitButton: {
    minHeight: 52,
    marginTop: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#147D72",
  },
  submitPressed: {
    opacity: 0.85,
  },
  submitDisabled: {
    opacity: 0.72,
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  loadingContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  disclaimer: {
    marginTop: 20,
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  localPreview: {
    marginTop: 8,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
