import { useTranslation } from "react-i18next";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { PlaceholderScreen } from "./PlaceholderScreen";

type Props = NativeStackScreenProps<RootStackParamList, "ScreeningCapture">;

export function ScreeningCaptureScreen({
  navigation,
}: Props): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      title={t("homeStartTitle", { defaultValue: "Start Skin Screening" })}
      description={t("capturePlaceholder", {
        defaultValue:
          "Image capture and calibrated screening will be available here.",
      })}
      onBack={() => navigation.goBack()}
    />
  );
}
