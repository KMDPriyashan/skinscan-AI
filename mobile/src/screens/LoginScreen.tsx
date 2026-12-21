import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { authService } from "../services/auth";
import { AuthFormScreen } from "./AuthFormScreen";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

export function LoginScreen({ navigation, route }: Props): React.JSX.Element {
  return (
    <AuthFormScreen
      mode="login"
      initialFullName={route.params?.prefilledFullName}
      onBack={() => navigation.goBack()}
      onSubmit={async ({ fullName, password }) => {
        const session = await authService.login({ fullName, password });
        return { fullName: session.fullName };
      }}
      onSuccess={(fullName) =>
        navigation.replace("Home", { fullName, authenticated: true })
      }
    />
  );
}
