import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import { getClassLabel } from "../ml/modelRegistry";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  getAllScreenings,
  type ScreeningRecord,
} from "../storage/screeningDatabase";
import { LanguageSelector } from "../components/LanguageSelector";

type Props = NativeStackScreenProps<RootStackParamList, "History">;

function formatScreeningDate(value: string, language: string): string {
  try {
    return new Date(value).toLocaleString(language, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch (error: unknown) {
    console.warn("Could not format the screening date:", error);
    return value;
  }
}

function ScreeningHistoryCard({
  item,
  language,
  onPress,
}: {
  item: ScreeningRecord;
  language: string;
  onPress: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const locale = language.startsWith("si")
    ? "si"
    : language.startsWith("ta")
      ? "ta"
      : "en";
  const classLabel = getClassLabel(item.className, locale);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${classLabel}, ${Math.round(item.calibratedConfidence * 100)}%`}
      onPress={onPress}
      style={({ pressed }) => [styles.recordCard, pressed && styles.pressed]}
    >
      <Image source={{ uri: item.imageUri }} style={styles.thumbnail} />
      <View style={styles.recordContent}>
        <Text numberOfLines={1} style={styles.recordClass}>
          {classLabel || item.className}
        </Text>
        <Text style={styles.recordDate}>
          {formatScreeningDate(item.createdAtIso, language)}
        </Text>
        <View style={styles.recordMeta}>
          <Text style={styles.confidenceBadge}>
            {Math.round(item.calibratedConfidence * 100)}%
          </Text>
          <Text numberOfLines={1} style={styles.measurementText}>
            {item.lengthMM.toFixed(1)} mm · {item.areaMM2.toFixed(1)} mm²
          </Text>
        </View>
        {item.followUpAtIso ? (
          <Text style={styles.followUpChip}>
            {t("historyFollowUpSet", { defaultValue: "Follow-up set" })}
          </Text>
        ) : null}
      </View>
      <Text accessibilityElementsHidden style={styles.chevron}>
        ›
      </Text>
    </Pressable>
  );
}

export function HistoryScreen({ navigation }: Props): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [records, setRecords] = useState<ScreeningRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const focusedRef = useRef(false);
  const navigationLocked = useRef(false);

  const loadRecords = useCallback(
    async (isRefresh = false): Promise<void> => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const loaded = await getAllScreenings();
        if (focusedRef.current) {
          setRecords(loaded);
        }
      } catch (cause: unknown) {
        console.error("Could not load screening history:", cause);
        if (focusedRef.current) {
          setError(
            t("historyLoadError", {
              defaultValue: "Your saved screenings could not be loaded.",
            }),
          );
        }
      } finally {
        if (focusedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [t],
  );

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      void loadRecords();
      return () => {
        focusedRef.current = false;
        navigationLocked.current = false;
      };
    }, [loadRecords]),
  );

  const goBack = (): void => {
    if (navigationLocked.current) {
      return;
    }
    navigationLocked.current = true;
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace("Home");
    }
  };

  const openCapture = (): void => {
    if (navigationLocked.current) {
      return;
    }
    navigationLocked.current = true;
    navigation.navigate("ScreeningCapture");
  };

  const openDetail = (screeningId: string): void => {
    if (navigationLocked.current) {
      return;
    }
    navigationLocked.current = true;
    navigation.navigate("HistoryDetail", { screeningId });
  };

  const emptyState = (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>
        {t("historyEmptyTitle", { defaultValue: "No screenings saved yet" })}
      </Text>
      <Text style={styles.emptyDescription}>
        {t("historyEmptyDescription", {
          defaultValue:
            "Your saved screening results will stay on this device and appear here.",
        })}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={openCapture}
        style={({ pressed }) => [
          styles.primaryButton,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.primaryButtonText}>
          {t("historyStartScreening", {
            defaultValue: "Start a screening",
          })}
        </Text>
      </Pressable>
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
          {t("historyTitle", { defaultValue: "Screening History" })}
        </Text>
        <LanguageSelector compact />
      </View>

      {error ? (
        <View accessibilityRole="alert" style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void loadRecords()}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>
              {t("retry", { defaultValue: "Try again" })}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#147D72" />
        </View>
      ) : (
        <FlatList
          contentContainerStyle={[
            styles.listContent,
            records.length === 0 && styles.emptyListContent,
          ]}
          data={records}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ScreeningHistoryCard
              item={item}
              language={i18n.language}
              onPress={() => openDetail(item.id)}
            />
          )}
          ListEmptyComponent={error ? undefined : emptyState}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadRecords(true)}
              tintColor="#147D72"
              colors={["#147D72"]}
            />
          }
        />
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
    fontSize: 19,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 11,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: "center",
  },
  recordCard: {
    minHeight: 112,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5EEEA",
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 9,
    elevation: 2,
  },
  thumbnail: {
    width: 76,
    height: 76,
    borderRadius: 14,
    backgroundColor: "#EAF3F0",
  },
  recordContent: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 11,
    gap: 4,
  },
  recordClass: {
    color: "#173A36",
    fontSize: 15,
    fontWeight: "700",
  },
  recordDate: {
    color: "#71837F",
    fontSize: 11,
  },
  recordMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  confidenceBadge: {
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    color: "#147D72",
    backgroundColor: "#EAF3F0",
    fontSize: 11,
    fontWeight: "700",
  },
  measurementText: {
    flex: 1,
    color: "#607772",
    fontSize: 11,
  },
  followUpChip: {
    color: "#8B6B1F",
    fontSize: 10,
    fontWeight: "700",
  },
  chevron: {
    color: "#9AA9A5",
    fontSize: 25,
    paddingHorizontal: 3,
  },
  emptyCard: {
    alignItems: "center",
    padding: 23,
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
  primaryButton: {
    minHeight: 48,
    width: "100%",
    marginTop: 17,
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
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBanner: {
    marginHorizontal: 16,
    marginBottom: 6,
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
  pressed: {
    opacity: 0.75,
  },
});
