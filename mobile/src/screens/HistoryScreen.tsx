import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { PlaceholderScreen } from "./PlaceholderScreen";

type Props = NativeStackScreenProps<RootStackParamList, "History">;

export function HistoryScreen({ navigation }: Props): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      title={t("homeHistoryTitle", { defaultValue: "Screening History" })}
      description={t("historyPlaceholder", {
        defaultValue: "Your saved checks and results will appear here.",
      })}
      onBack={() => navigation.goBack()}
    />
  );
}
