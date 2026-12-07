import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { PlaceholderScreen } from "./PlaceholderScreen";

type Props = NativeStackScreenProps<RootStackParamList, "FollowUp">;

export function FollowUpScreen({ navigation }: Props): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      title={t("homeFollowUpTitle", {
        defaultValue: "Follow-Up Reminders",
      })}
      description={t("followUpPlaceholder", {
        defaultValue:
          "Your check-ins and monitoring reminders will appear here.",
      })}
      onBack={() => navigation.goBack()}
    />
  );
}
