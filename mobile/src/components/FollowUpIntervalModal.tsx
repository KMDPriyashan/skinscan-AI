import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

const reminderIntervals = [3, 7, 14, 30] as const;

export interface FollowUpIntervalModalProps {
  visible: boolean;
  busy?: boolean;
  onSelect: (days: number) => void;
  onClose: () => void;
}

export function FollowUpIntervalModal({
  visible,
  busy = false,
  onSelect,
  onClose,
}: FollowUpIntervalModalProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={styles.sheet}
          accessibilityLabel={t("followUpChooseInterval", {
            defaultValue: "Choose a follow-up interval",
          })}
        >
          <Text style={styles.title}>
            {t("followUpChooseInterval", {
              defaultValue: "Choose a follow-up interval",
            })}
          </Text>
          <Text style={styles.description}>
            {t("followUpNotificationPermissionInfo", {
              defaultValue:
                "Reminders stay on this device. If notifications are unavailable, the date will still appear in Follow-Up.",
            })}
          </Text>
          <View style={styles.intervalList}>
            {reminderIntervals.map((days) => (
              <Pressable
                key={days}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => onSelect(days)}
                style={({ pressed }) => [
                  styles.intervalButton,
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                <Text style={styles.intervalText}>
                  {t("followUpInDays", {
                    count: days,
                    days,
                    defaultValue: `${days} days`,
                  })}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onClose}
            style={({ pressed }) => [
              styles.cancelButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.cancelText}>
              {t("cancel", { defaultValue: "Cancel" })}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(23,58,54,0.42)",
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    padding: 20,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 8,
  },
  title: {
    color: "#173A36",
    fontSize: 19,
    lineHeight: 26,
    fontWeight: "700",
  },
  description: {
    marginTop: 7,
    color: "#607772",
    fontSize: 13,
    lineHeight: 20,
  },
  intervalList: {
    marginTop: 12,
    gap: 7,
  },
  intervalButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#EAF3F0",
  },
  intervalText: {
    color: "#147D72",
    fontSize: 14,
    fontWeight: "700",
  },
  cancelButton: {
    minHeight: 48,
    marginTop: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    color: "#607772",
    fontSize: 14,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.5,
  },
});
