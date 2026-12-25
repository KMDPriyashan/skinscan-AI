import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AuthChoiceScreen } from "../screens/AuthChoiceScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { SignUpScreen } from "../screens/SignUpScreen";
import { ScreeningCaptureScreen } from "../screens/ScreeningCaptureScreen";
import { HistoryScreen } from "../screens/HistoryScreen";
import { FollowUpScreen } from "../screens/FollowUpScreen";
import { WelcomeScreen } from "../screens/WelcomeScreen";
import { ResultsScreen } from "../screens/ResultsScreen";
import HistoryDetailScreen from "../screens/HistoryDetailScreen";
import type { ScreeningCapturePayload } from "../ml/inferencePipeline";

export type RootStackParamList = {
  Welcome: undefined;
  AuthChoice: undefined;
  Login: { prefilledFullName?: string } | undefined;
  SignUp: undefined;
  Home:
    | {
        guest?: boolean;
        authenticated?: boolean;
        fullName?: string;
        displayName?: string;
        email?: string;
      }
    | undefined;
  ScreeningCapture: { returnTo?: "Home" } | undefined;
  Results: { payload: ScreeningCapturePayload };
  History: undefined;
  HistoryDetail: { screeningId: string };
  FollowUp: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator(): React.JSX.Element {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Welcome"
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: "#F5FAF8" },
        }}
      >
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="AuthChoice" component={AuthChoiceScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="SignUp" component={SignUpScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen
          name="ScreeningCapture"
          component={ScreeningCaptureScreen}
        />
        <Stack.Screen name="Results" component={ResultsScreen} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="HistoryDetail" component={HistoryDetailScreen} />
        <Stack.Screen name="FollowUp" component={FollowUpScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
