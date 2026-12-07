import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { AuthFormScreen } from "./AuthFormScreen";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

export function LoginScreen({ navigation }: Props): React.JSX.Element {
  return (
    <AuthFormScreen
      mode="login"
      onBack={() => navigation.goBack()}
      onContinue={({ email }) =>
        navigation.replace("Home", { email, guest: false })
      }
    />
  );
}
