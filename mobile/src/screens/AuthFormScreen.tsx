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
import { AuthServiceError } from "../services/auth";
import type { AuthCredentials } from "../services/auth";

export type AuthMode = "login" | "signUp";

interface AuthFormScreenProps {
  mode: AuthMode;
  initialFullName?: string;
  onBack: () => void;
  onSubmit: (
    credentials: AuthCredentials,
  ) => Promise<{ fullName?: string } | void>;
  onSuccess: (fullName: string) => void;
}

interface FormValues {
  fullName: string;
  password: string;
}

export function AuthFormScreen({
  mode,
  initialFullName = "",
  onBack,
  onSubmit,
  onSuccess,
}: AuthFormScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const [values, setValues] = useState<FormValues>({
    fullName: initialFullName,
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
    setNotice(null);
  };

  const getErrorMessage = (submissionError: unknown): string => {
    if (submissionError instanceof AuthServiceError) {
      switch (submissionError.code) {
        case "ACCOUNT_ALREADY_EXISTS":
          return t("authDuplicateName");
        case "INVALID_CREDENTIALS":
          return t("authLoginFailed");
        case "INVALID_INPUT":
          return t("authInputError");
        case "STORAGE_DATA_INVALID":
          return t("authStorageFailure");
      }
    }

    console.error("Authentication request failed:", submissionError);
    return t("authStorageFailure");
  };

  const submit = async (): Promise<void> => {
    if (submitting.current) {
      return;
    }

    const fullName = values.fullName.trim().replace(/\s+/g, " ");
    if (!fullName) {
      setError(t("authFullNameRequired"));
      return;
    }
    if (!values.password) {
      setError(t("authPasswordRequired"));
      return;
    }
    if (values.password.length < 8) {
      setError(t("authPasswordLength"));
      return;
    }

    submitting.current = true;
    setError(null);
    setNotice(null);
    setLoading(true);
    let redirectScheduled = false;

    try {
      const result = await onSubmit({
        fullName,
        password: values.password,
      });

      if (!mounted.current) {
        return;
      }

      const authenticatedName = result?.fullName ?? fullName;
      if (isSignUp) {
        setNotice(t("authSignupSuccess"));
        redirectScheduled = true;
        timer.current = setTimeout(() => {
          timer.current = null;
          submitting.current = false;
          if (mounted.current) {
            onSuccess(authenticatedName);
          }
        }, 900);
      } else {
        onSuccess(authenticatedName);
      }
    } catch (submissionError: unknown) {
      if (mounted.current) {
        setError(getErrorMessage(submissionError));
      }
    } finally {
      if (mounted.current) {
        setLoading(false);
      }
      if (!redirectScheduled) {
        submitting.current = false;
      }
    }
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
          <FormField
            label={t("name")}
            value={values.fullName}
            onChangeText={(value) => updateValue("fullName", value)}
            password={false}
          />
          <FormField
            label={t("password")}
            value={values.password}
            onChangeText={(value) => updateValue("password", value)}
            password
            isSignUp={isSignUp}
          />
        </View>

        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        {notice && (
          <Text accessibilityRole="text" style={styles.notice}>
            {notice}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void submit()}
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

        <Text style={styles.prototypeNote}>{t("authPrototypeNotice")}</Text>
        <Text style={styles.disclaimer}>{t("screeningDisclaimer")}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  password: boolean;
  isSignUp?: boolean;
}

function FormField({
  label,
  value,
  onChangeText,
  password,
  isSignUp = false,
}: FormFieldProps): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        autoComplete={
          password ? (isSignUp ? "new-password" : "current-password") : "name"
        }
        textContentType={
          password ? (isSignUp ? "newPassword" : "password") : "name"
        }
        autoCapitalize={password ? "none" : "words"}
        autoCorrect={false}
        secureTextEntry={password}
        returnKeyType={password ? "done" : "next"}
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
  notice: {
    marginTop: 14,
    color: "#147D72",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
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
  prototypeNote: {
    marginTop: 18,
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  disclaimer: {
    marginTop: 8,
    color: "#647A75",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
