import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { FollowUpIntervalModal } from "../components/FollowUpIntervalModal";
import { LanguageSelector } from "../components/LanguageSelector";
import { getClassLabel } from "../ml/modelRegistry";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  cancelFollowUpReminder,
  getDueAndUpcomingFollowUps,
  scheduleFollowUpReminder,
  type FollowUpItem,
} from "../storage/followUpService";

type Props = NativeStackScreenProps<RootStackParamList, "FollowUp">;
interface FollowUpSection {
  title: string;
  data: FollowUpItem[];
  key: "due" | "upcoming";
}

function formatReminderDate(value: string, language: string): string {
  try {
    return new Date(value).toLocaleDateString(language, {
      dateStyle: "long",
    });
  } catch (error: unknown) {
    console.warn("Could not format the follow-up date:", error);
    return value;
  }
}

function FollowUpCard({
  item,
  language,
  onOpen,
  onReschedule,
  onMarkDone,
}: {
  item: FollowUpItem;
  language: string;
  onOpen: () => void;
  onReschedule: () => void;
  onMarkDone: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const locale = language.startsWith("si")
    ? "si"
    : language.startsWith("ta")
      ? "ta"
      : "en";
  const classLabel = getClassLabel(item.className, locale);
  const dayLabel = item.isDue
    ? item.daysUntilFollowUp === 0
      ? t("followUpDueToday", { defaultValue: "Due today" })
      : t("followUpOverdueDays", {
          count: Math.abs(item.daysUntilFollowUp),
          days: Math.abs(item.daysUntilFollowUp),
          defaultValue: `${Math.abs(item.daysUntilFollowUp)} days overdue`,
        })
    : t("followUpInDays", {
        count: item.daysUntilFollowUp,
        days: item.daysUntilFollowUp,
        defaultValue: `In ${item.daysUntilFollowUp} days`,
      });

  return (
    <View style={styles.itemCard}>
      <View style={styles.itemHeading}>
        <View style={styles.itemCopy}>
          <Text numberOfLines={1} style={styles.itemClass}>
            {classLabel || item.className}
          </Text>
          <Text style={styles.itemDate}>
            {formatReminderDate(item.followUpAtIso, language)}
          </Text>
        </View>
        <Text style={[styles.dueBadge, item.isDue && styles.dueBadgeActive]}>
          {dayLabel}
        </Text>
      </View>
      <View style={styles.itemActions}>
        <Pressable
          accessibilityRole="button"
          onPress={onOpen}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>
            {t("followUpOpenResult", { defaultValue: "Open Result" })}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onReschedule}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>
            {t("followUpReschedule", { defaultValue: "Reschedule" })}
          </Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onMarkDone}
        style={({ pressed }) => [
          styles.completeButton,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.completeButtonText}>
          {t("followUpMarkDone", {
            defaultValue: "Mark Done / Cancel Reminder",
          })}
        </Text>
      </Pressable>
    </View>
  );
}

export function FollowUpScreen({ navigation }: Props): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<FollowUpItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<FollowUpItem | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const activeRef = useRef(false);
  const actionLock = useRef(false);
  const navigationLock = useRef(false);

  const loadItems = useCallback(
    async (refresh = false): Promise<void> => {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const loaded = await getDueAndUpcomingFollowUps();
        if (activeRef.current) {
          setItems(loaded);
        }
      } catch (cause: unknown) {
        console.error("Could not load local follow-up reminders:", cause);
        if (activeRef.current) {
          setError(
            t("followUpLoadError", {
              defaultValue: "Your local reminders could not be loaded.",
            }),
          );
        }
      } finally {
        if (activeRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [t],
  );

  useFocusEffect(
    useCallback(() => {
      activeRef.current = true;
      void loadItems();
      return () => {
        activeRef.current = false;
        navigationLock.current = false;
        actionLock.current = false;
      };
    }, [loadItems]),
  );

  const sections = useMemo<FollowUpSection[]>(() => {
    const due = items.filter((item) => item.isDue);
    const upcoming = items.filter((item) => !item.isDue);
    return [
      {
        key: "due",
        title: t("followUpDueSection", { defaultValue: "Due / Overdue" }),
        data: due,
      },
      {
        key: "upcoming",
        title: t("followUpUpcomingSection", {
          defaultValue: "Upcoming / Scheduled",
        }),
        data: upcoming,
      },
    ];
  }, [items, t]);

  const goBack = (): void => {
    if (navigationLock.current) {
      return;
    }
    navigationLock.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace("Home");
    }
  };

  const navigateOnce = (destination: "History" | "ScreeningCapture"): void => {
    if (navigationLock.current) {
      return;
    }
    navigationLock.current = true;
    navigation.navigate(destination);
  };

  const openHistoryDetail = (screeningId: string): void => {
    if (navigationLock.current) {
      return;
    }
    navigationLock.current = true;
    navigation.navigate("HistoryDetail", { screeningId });
  };

  const askMarkDone = (item: FollowUpItem): void => {
    Alert.alert(
      t("followUpMarkDoneTitle", {
        defaultValue: "Mark this follow-up complete?",
      }),
      t("followUpMarkDoneConfirmation", {
        defaultValue:
          "This will remove the saved reminder from this device. Your screening history will remain.",
      }),
      [
        {
          text: t("cancel", { defaultValue: "Cancel" }),
          style: "cancel",
        },
        {
          text: t("followUpMarkDone", {
            defaultValue: "Mark Done / Cancel Reminder",
          }),
          onPress: () => {
            void finishReminder(item);
          },
        },
      ],
    );
  };

  const finishReminder = async (item: FollowUpItem): Promise<void> => {
    if (actionLock.current) {
      return;
    }
    actionLock.current = true;
    try {
      await cancelFollowUpReminder(item.id);
      await loadItems(true);
      if (activeRef.current) {
        setFeedback(
          t("followUpMarkedDoneMessage", {
            defaultValue:
              "The reminder was removed. Your screening is still saved.",
          }),
        );
      }
    } catch (cause: unknown) {
      console.error("Could not complete the follow-up reminder:", cause);
      if (activeRef.current) {
        setError(
          t("followUpUpdateError", {
            defaultValue:
              "This reminder could not be updated. Please try again.",
          }),
        );
      }
    } finally {
      actionLock.current = false;
    }
  };

  const reschedule = async (days: number): Promise<void> => {
    if (!selectedItem || actionLock.current) {
      return;
    }
    actionLock.current = true;
    setModalBusy(true);
    try {
      const result = await scheduleFollowUpReminder(
        selectedItem.id,
        days,
        getClassLabel(
          selectedItem.className,
          i18n.language.startsWith("si")
            ? "si"
            : i18n.language.startsWith("ta")
              ? "ta"
              : "en",
        ),
      );
      await loadItems(true);
      if (activeRef.current) {
        setFeedback(result.message);
        setSelectedItem(null);
      }
    } catch (cause: unknown) {
      console.error("Could not reschedule the local follow-up:", cause);
      if (activeRef.current) {
        setError(
          t("followUpUpdateError", {
            defaultValue:
              "This reminder could not be updated. Please try again.",
          }),
        );
      }
    } finally {
      actionLock.current = false;
      if (activeRef.current) {
        setModalBusy(false);
      }
    }
  };

  const emptyState = (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>
        {t("followUpEmptyTitle", { defaultValue: "No reminders yet" })}
      </Text>
      <Text style={styles.emptyDescription}>
        {t("followUpEmptyDescription", {
          defaultValue:
            "Set a follow-up from a screening result. Reminder dates stay on this device.",
        })}
      </Text>
      <View style={styles.emptyActions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigateOnce("History")}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {t("homeHistoryTitle", { defaultValue: "Screening History" })}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigateOnce("ScreeningCapture")}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>
            {t("followUpNewScreening", { defaultValue: "New Screening" })}
          </Text>
        </Pressable>
      </View>
    </View>
  );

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
          {t("homeFollowUpTitle", {
            defaultValue: "Follow-Up Reminders",
          })}
        </Text>
        <LanguageSelector compact />
      </View>

      {error ? (
        <View accessibilityRole="alert" style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void loadItems()}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>
              {t("retry", { defaultValue: "Try again" })}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {feedback ? (
        <View accessibilityRole="alert" style={styles.feedbackBanner}>
          <Text style={styles.feedbackText}>{feedback}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#147D72" />
        </View>
      ) : items.length === 0 && !error ? (
        <View style={styles.emptyContainer}>{emptyState}</View>
      ) : (
        <SectionList
          contentContainerStyle={styles.listContent}
          sections={sections}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={() => void loadItems(true)}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionTitle}>{section.title}</Text>
          )}
          renderItem={({ item }) => (
            <FollowUpCard
              item={item}
              language={i18n.language}
              onOpen={() => openHistoryDetail(item.id)}
              onReschedule={() => {
                setSelectedItem(item);
                setError(null);
              }}
              onMarkDone={() => askMarkDone(item)}
            />
          )}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={error ? emptyState : undefined}
          progressViewOffset={12}
        />
      )}

      <FollowUpIntervalModal
        visible={selectedItem !== null}
        busy={modalBusy}
        onClose={() => {
          if (!modalBusy) {
            setSelectedItem(null);
          }
        }}
        onSelect={(days) => void reschedule(days)}
      />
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
    fontSize: 17,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
    gap: 10,
  },
  sectionTitle: {
    marginTop: 12,
    marginBottom: 2,
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  itemCard: {
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5EEEA",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
  },
  itemHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  itemCopy: {
    flex: 1,
    minWidth: 0,
  },
  itemClass: {
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  itemDate: {
    marginTop: 4,
    color: "#71837F",
    fontSize: 12,
  },
  dueBadge: {
    maxWidth: "45%",
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    color: "#8B6B1F",
    backgroundColor: "#FFF4D8",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  dueBadgeActive: {
    color: "#A63B2A",
    backgroundColor: "#FFF0EB",
  },
  itemActions: {
    marginTop: 9,
    flexDirection: "row",
    gap: 8,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#EAF3F0",
  },
  secondaryButtonText: {
    color: "#147D72",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  completeButton: {
    minHeight: 48,
    marginTop: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  completeButtonText: {
    color: "#71837F",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyContainer: {
    flex: 1,
    padding: 16,
    justifyContent: "center",
  },
  emptyCard: {
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5EEEA",
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
  },
  emptyTitle: {
    color: "#173A36",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyDescription: {
    marginTop: 8,
    color: "#607772",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
  emptyActions: {
    width: "100%",
    marginTop: 15,
    gap: 8,
  },
  primaryButton: {
    minHeight: 48,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#147D72",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 5,
    padding: 12,
    borderRadius: 13,
    backgroundColor: "#FFF0EB",
  },
  errorText: {
    color: "#93432F",
    fontSize: 13,
  },
  retryButton: {
    minHeight: 48,
    justifyContent: "center",
  },
  retryText: {
    color: "#147D72",
    fontWeight: "700",
  },
  feedbackBanner: {
    marginHorizontal: 16,
    marginBottom: 5,
    padding: 12,
    borderRadius: 13,
    backgroundColor: "#EAF3F0",
  },
  feedbackText: {
    color: "#147D72",
    fontSize: 13,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.75,
  },
});
