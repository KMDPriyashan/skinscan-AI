import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { initializeI18n } from "./src/i18n";
import { MODEL_ASSETS } from "./src/ml/modelRegistry";
import { RootNavigator } from "./src/navigation/RootNavigator";

// Keep the TFLite files in Metro's asset graph until the model loader is added.
void MODEL_ASSETS;

export default function App(): React.JSX.Element {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    void initializeI18n()
      .catch((error: unknown) => {
        console.error("Unable to initialize translations:", error);
      })
      .finally(() => {
        if (active) {
          setReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {ready ? (
        <RootNavigator />
      ) : (
        <View style={styles.loading}>
          <ActivityIndicator color="#147D72" />
        </View>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: "#F5FAF8",
    justifyContent: "center",
  },
});
