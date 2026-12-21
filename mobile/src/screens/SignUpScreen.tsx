import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { authService } from "../services/auth";
import { AuthFormScreen } from "./AuthFormScreen";

type Props = NativeStackScreenProps<RootStackParamList, "SignUp">;

export function SignUpScreen({ navigation }: Props): React.JSX.Element {
  return (
    <AuthFormScreen
      mode="signUp"
      onBack={() => navigation.goBack()}
      onSubmit={async (credentials) => {
        await authService.signUp(credentials);
      }}
      onSuccess={(fullName) =>
        navigation.replace("Login", { prefilledFullName: fullName })
      }
    />
  );
}
