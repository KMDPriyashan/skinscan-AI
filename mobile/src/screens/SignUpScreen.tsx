import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { AuthFormScreen } from "./AuthFormScreen";

type Props = NativeStackScreenProps<RootStackParamList, "SignUp">;

export function SignUpScreen({ navigation }: Props): React.JSX.Element {
  return (
    <AuthFormScreen
      mode="signUp"
      onBack={() => navigation.goBack()}
      onContinue={({ displayName, email }) =>
        navigation.replace("Home", { displayName, email, guest: false })
      }
    />
  );
}
