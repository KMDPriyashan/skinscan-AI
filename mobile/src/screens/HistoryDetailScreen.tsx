import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { LanguageSelector } from "../components/LanguageSelector";
import { getClassLabel } from "../ml/modelRegistry";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  deleteScreeningById,
  getScreeningById,
  type ScreeningRecord,
} from "../storage/screeningDatabase";
import { cancelFollowUpReminder } from "../storage/followUpService";

type Props = NativeStackScreenProps<RootStackParamList, "HistoryDetail">;

function formatDetailDate(value: string, language: string): string {
  try {
    return new Date(value).toLocaleString(language, {
      dateStyle: "long",
      timeStyle: "short",
    });
  } catch (error: unknown) {
    console.warn("Could not format the screening date:", error);
    return value;
  }
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

export default function HistoryDetailScreen({
  navigation,
  route,
}: Props): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [record, setRecord] = useState<ScreeningRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef(false);
  const actionLock = useRef(false);

  const loadRecord = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const loaded = await getScreeningById(route.params.screeningId);
      if (activeRef.current) {
        setRecord(loaded);
      }
    } catch (cause: unknown) {
      console.error("Could not load screening detail:", cause);
      if (activeRef.current) {
        setError(
          t("historyDetailLoadError", {
            defaultValue: "This saved screening could not be opened.",
          }),
        );
      }
    } finally {
      if (activeRef.current) {
        setLoading(false);
      }
    }
  }, [route.params.screeningId, t]);

  useFocusEffect(
    useCallback(() => {
      activeRef.current = true;
      void loadRecord();
      return () => {
        activeRef.current = false;
        actionLock.current = false;
      };
    }, [loadRecord]),
  );

  const confirmDelete = (): void => {
    if (!record || actionLock.current) {
      return;
    }
    Alert.alert(
      t("historyDeleteTitle", { defaultValue: "Delete this screening?" }),
      t("historyDeleteConfirmation", {
        defaultValue:
          "This saved result and its copied image will be removed from this device.",
      }),
      [
        {
          text: t("cancel", { defaultValue: "Cancel" }),
          style: "cancel",
        },
        {
          text: t("delete", { defaultValue: "Delete" }),
          style: "destructive",
          onPress: () => {
            void deleteRecord();
          },
        },
      ],
    );
  };

  const deleteRecord = async (): Promise<void> => {
    if (!record || actionLock.current) {
      return;
    }
    actionLock.current = true;
    setDeleting(true);
    try {
      await cancelFollowUpReminder(record.id);
      await deleteScreeningById(record.id);
      navigation.goBack();
    } catch (cause: unknown) {
      console.error("Could not delete the saved screening:", cause);
      setError(
        t("historyDeleteError", {
          defaultValue: "The saved screening could not be deleted. Try again.",
        }),
      );
      actionLock.current = false;
      setDeleting(false);
    }
  };

  const goBack = (): void => {
    if (actionLock.current && deleting) {
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace("History");
    }
  };

  const classLabel = record
    ? getClassLabel(
        record.className,
        i18n.language.startsWith("si")
          ? "si"
          : i18n.language.startsWith("ta")
            ? "ta"
            : "en",
      ) || record.className
    : "";

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("back", { defaultValue: "Back" })}
          onPress={goBack}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text numberOfLines={1} style={styles.headerTitle}>
          {t("historyDetailTitle", { defaultValue: "Saved screening" })}
        </Text>
        <LanguageSelector compact />
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#147D72" />
        </View>
      ) : record ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {error ? (
            <View accessibilityRole="alert" style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          <Image
            source={{ uri: record.imageUri }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={t("historySavedPhoto", {
              defaultValue: "Saved screening photo",
            })}
          />
          <View style={styles.card}>
            <Text style={styles.classLabel}>{classLabel}</Text>
            <Text style={styles.date}>
              {formatDetailDate(record.createdAtIso, i18n.language)}
            </Text>
            <View style={styles.metrics}>
              <Metric
                label={t("resultsCalibratedConfidence", {
                  defaultValue: "calibrated confidence",
                })}
                value={`${Math.round(record.calibratedConfidence * 100)}%`}
              />
              <Metric
                label={t("historyRawConfidence", {
                  defaultValue: "Raw confidence",
                })}
                value={`${Math.round(record.rawConfidence * 100)}%`}
              />
              <Metric
                label={t("resultsLength", { defaultValue: "Length" })}
                value={`${record.lengthMM.toFixed(1)} mm`}
              />
              <Metric
                label={t("resultsArea", { defaultValue: "Area" })}
                value={`${record.areaMM2.toFixed(1)} mm²`}
              />
            </View>
            <Text style={styles.reference}>
              {t("resultsReferenceCaption", {
                label: record.referenceObjectLabel,
                diameter: record.referenceDiameterMM,
                defaultValue: `Reference: ${record.referenceObjectLabel} (${record.referenceDiameterMM} mm)`,
              })}
            </Text>
            {record.followUpAtIso ? (
              <Text style={styles.followUp}>
                {t("historyFollowUpDate", {
                  date: formatDetailDate(record.followUpAtIso, i18n.language),
                  defaultValue: `Follow-up: ${formatDetailDate(record.followUpAtIso, i18n.language)}`,
                })}
              </Text>
            ) : null}
            <Text style={styles.disclaimer}>
              {t("screeningDisclaimer", {
                defaultValue:
                  "Research screening support only — not a medical diagnosis",
              })}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={deleting}
            onPress={confirmDelete}
            style={({ pressed }) => [
              styles.deleteButton,
              pressed && styles.pressed,
              deleting && styles.disabled,
            ]}
          >
            {deleting ? (
              <ActivityIndicator color="#A63B2A" />
            ) : (
              <Text style={styles.deleteText}>
                {t("historyDeleteAction", {
                  defaultValue: "Delete saved screening",
                })}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      ) : (
        <View style={styles.notFound}>
          <Text style={styles.notFoundText}>
            {error ??
              t("historyRecordMissing", {
                defaultValue: "This saved screening is no longer available.",
              })}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={goBack}
            style={styles.backToHistory}
          >
            <Text style={styles.backToHistoryText}>
              {t("back", { defaultValue: "Back" })}
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5F9F7",
  },
  header: {
    minHeight: 64,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
  },
  backText: {
    color: "#173A36",
    fontSize: 30,
    lineHeight: 34,
  },
  headerTitle: {
    flex: 1,
    color: "#173A36",
    fontSize: 18,
    fontWeight: "700",
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 13,
  },
  image: {
    width: "100%",
    height: 260,
    borderRadius: 20,
    backgroundColor: "#EAF3F0",
  },
  card: {
    padding: 17,
    gap: 12,
    borderWidth: 1,
    borderColor: "#E5EEEA",
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
  },
  classLabel: {
    color: "#173A36",
    fontSize: 21,
    fontWeight: "700",
  },
  date: {
    color: "#71837F",
    fontSize: 12,
  },
  metrics: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
  },
  metric: {
    width: "48%",
    minHeight: 70,
    padding: 11,
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#F3F8F6",
  },
  metricLabel: {
    color: "#71837F",
    fontSize: 11,
  },
  metricValue: {
    marginTop: 4,
    color: "#173A36",
    fontSize: 17,
    fontWeight: "700",
  },
  reference: {
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  followUp: {
    color: "#8B6B1F",
    fontSize: 12,
  },
  disclaimer: {
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: "#E5EEEA",
    color: "#607772",
    fontSize: 12,
    lineHeight: 18,
  },
  deleteButton: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F0D8D2",
    borderRadius: 15,
    backgroundColor: "#FFF8F6",
  },
  deleteText: {
    color: "#A63B2A",
    fontSize: 14,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.75,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  notFound: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
  },
  notFoundText: {
    color: "#607772",
    textAlign: "center",
  },
  backToHistory: {
    minHeight: 48,
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#EAF3F0",
  },
  backToHistoryText: {
    color: "#147D72",
    fontWeight: "700",
  },
  errorBanner: {
    padding: 12,
    borderRadius: 13,
    backgroundColor: "#FFF0EB",
  },
  errorText: {
    color: "#93432F",
    fontSize: 13,
  },
});
