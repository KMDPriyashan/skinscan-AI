import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import i18n from "../i18n";
import {
  getAllScreenings,
  getScreeningById,
  updateFollowUp,
  updateFollowUpNotificationId,
  type ScreeningRecord,
} from "./screeningDatabase";

export interface FollowUpItem extends ScreeningRecord {
  followUpAtIso: string;
  isDue: boolean;
  daysUntilFollowUp: number;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const NOTIFICATION_CHANNEL_ID = "screening-follow-up";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function makeFollowUpDate(daysFromNow: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  date.setHours(9, 0, 0, 0);
  if (date.getTime() <= Date.now()) {
    date.setDate(date.getDate() + 1);
  }
  return date;
}

async function cancelScheduledNotification(
  notificationId: string | null,
): Promise<void> {
  if (!notificationId) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error: unknown) {
    console.warn(
      "The device could not cancel the scheduled local notification:",
      error,
    );
  }
}

async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS === "android") {
      try {
        await Notifications.setNotificationChannelAsync(
          NOTIFICATION_CHANNEL_ID,
          {
            name: i18n.t("followUpChannelName", {
              defaultValue: "Screening follow-up reminders",
            }),
            importance: Notifications.AndroidImportance.DEFAULT,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#147D72",
          },
        );
      } catch (error: unknown) {
        console.warn(
          "The Android reminder channel is unavailable; trying local permission anyway:",
          error,
        );
      }
    }

    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      return true;
    }
    if (!current.canAskAgain) {
      return false;
    }
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch (error: unknown) {
    console.warn(
      "Local notification permission is unavailable; using in-app reminders:",
      error,
    );
    return false;
  }
}

export async function scheduleFollowUpReminder(
  screeningId: string,
  daysFromNow: number,
  lesionLabel: string,
): Promise<{ scheduled: boolean; followUpAtIso: string; message: string }> {
  if (
    screeningId.trim().length === 0 ||
    !Number.isInteger(daysFromNow) ||
    daysFromNow < 1 ||
    daysFromNow > 365 ||
    lesionLabel.trim().length === 0
  ) {
    throw new Error("A screening, valid interval, and label are required.");
  }

  const record = await getScreeningById(screeningId);
  if (!record) {
    throw new Error("The screening record for this reminder was not found.");
  }

  await cancelScheduledNotification(record.notificationId);
  const followUpAt = makeFollowUpDate(daysFromNow);
  const followUpAtIso = followUpAt.toISOString();
  await updateFollowUp(screeningId, followUpAtIso);

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) {
    return {
      scheduled: false,
      followUpAtIso,
      message: i18n.t("followUpLocalOnlyMessage", {
        defaultValue:
          "Reminder saved on this device. Enable notifications to receive an alert.",
      }),
    };
  }

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: i18n.t("followUpNotificationTitle", {
          defaultValue: "SkinScan LK follow-up",
        }),
        body: i18n.t("followUpNotificationBody", {
          label: lesionLabel,
          defaultValue: "Time to check in on your saved screening: {{label}}.",
        }),
        data: { screeningId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: followUpAt,
        ...(Platform.OS === "android"
          ? { channelId: NOTIFICATION_CHANNEL_ID }
          : {}),
      },
    });

    try {
      await updateFollowUpNotificationId(screeningId, notificationId);
    } catch (error: unknown) {
      await cancelScheduledNotification(notificationId);
      console.warn(
        "The reminder date was saved locally, but its notification ID could not be stored:",
        error,
      );
      return {
        scheduled: false,
        followUpAtIso,
        message: i18n.t("followUpLocalOnlyMessage", {
          defaultValue:
            "Reminder saved on this device. Enable notifications to receive an alert.",
        }),
      };
    }

    return {
      scheduled: true,
      followUpAtIso,
      message: i18n.t("followUpNotificationScheduledMessage", {
        defaultValue: "A local notification is scheduled for this follow-up.",
      }),
    };
  } catch (error: unknown) {
    console.warn(
      "The local reminder is saved, but notification scheduling is unavailable:",
      error,
    );
    return {
      scheduled: false,
      followUpAtIso,
      message: i18n.t("followUpLocalOnlyMessage", {
        defaultValue:
          "Reminder saved on this device. Enable notifications to receive an alert.",
      }),
    };
  }
}

export async function cancelFollowUpReminder(
  screeningId: string,
): Promise<void> {
  const record = await getScreeningById(screeningId);
  if (!record) {
    return;
  }
  await cancelScheduledNotification(record.notificationId);
  await updateFollowUp(screeningId, null);
}

export async function getDueAndUpcomingFollowUps(): Promise<FollowUpItem[]> {
  const now = Date.now();
  const screenings = await getAllScreenings();
  return screenings
    .filter((record): record is ScreeningRecord & { followUpAtIso: string } =>
      Boolean(record.followUpAtIso),
    )
    .map((record) => {
      const followUpTime = Date.parse(record.followUpAtIso);
      const difference = followUpTime - now;
      return {
        ...record,
        isDue: difference <= 0,
        daysUntilFollowUp:
          difference > 0
            ? Math.ceil(difference / DAY_IN_MS)
            : -Math.ceil(Math.abs(difference) / DAY_IN_MS),
      };
    })
    .sort(
      (left, right) =>
        Date.parse(left.followUpAtIso) - Date.parse(right.followUpAtIso),
    );
}
