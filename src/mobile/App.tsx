import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "./lib/store";
import { AuthScreen, ProfileScreen, SettingsScreen } from "./screens/Account";
import { HomeScreen, HistoryScreen } from "./screens/Home";
import { SearchScreen, ProductScreen } from "./screens/Search";
import { CaptureScreen, EntryScreen } from "./screens/Entry";
import { ResultScreen, ChatScreen } from "./screens/Result";
import { colors, styles } from "./components/ui";
type Route = { screen: string; data?: any };
function Shell() {
  const app = useApp(),
    [routes, setRoutes] = useState<Route[]>([{ screen: "home" }]);
  const scroll = useRef<ScrollView>(null);
  const route = routes[routes.length - 1];
  const go = (screen: string, data?: unknown) => {
    setRoutes((r) => [...r, { screen, data }]);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const back = () => setRoutes((r) => (r.length > 1 ? r.slice(0, -1) : r));
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (routes.length > 1) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [routes.length]);
  useEffect(() => {
    setRoutes([{ screen: "home" }]);
  }, [app.owner]);
  if (!app.ready)
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator accessibilityLabel="Opening encrypted SafeEat data" />
      </SafeAreaView>
    );
  let content: React.ReactNode;
  if (!app.owner) content = <AuthScreen />;
  else
    switch (route.screen) {
      case "profile":
        content = <ProfileScreen key={app.cache.baseVersion} />;
        break;
      case "signin":
        content = <AuthScreen onDone={() => setRoutes([{ screen: "home" }])} />;
        break;
      case "settings":
        content = <SettingsScreen onSignIn={() => go("signin")} />;
        break;
      case "history":
        content = <HistoryScreen go={go} />;
        break;
      case "search":
        content = <SearchScreen go={go} />;
        break;
      case "product":
        content = <ProductScreen product={route.data} go={go} />;
        break;
      case "capture":
        content = <CaptureScreen data={route.data} go={go} />;
        break;
      case "manual":
        content = <EntryScreen key={routes.length} data={route.data} go={go} />;
        break;
      case "result":
        content = <ResultScreen analysis={route.data} go={go} />;
        break;
      case "chat":
        content = <ChatScreen analysis={route.data} />;
        break;
      default:
        content = <HomeScreen go={go} />;
    }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <StatusBar style="dark" />
      <View
        style={{
          paddingHorizontal: 24,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderColor: colors.line,
        }}
      >
        {routes.length > 1 && app.owner ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={back}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={styles.body}>← Back</Text>
          </Pressable>
        ) : (
          <Text style={[styles.heading, { color: colors.green }]}>
            ◒ SafeEat
          </Text>
        )}
        <Text style={styles.small}>
          {app.syncing
            ? "Syncing…"
            : !app.online
              ? "● Offline"
              : app.owner === "guest"
                ? "On this device"
                : "Label by label"}
        </Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.page}
        >
          {!!app.notice && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss status message"
              onPress={() => app.setNotice("")}
              style={{
                padding: 12,
                borderRadius: 8,
                backgroundColor: colors.tint,
              }}
            >
              <Text accessibilityLiveRegion="polite" style={styles.small}>
                {app.notice} ×
              </Text>
            </Pressable>
          )}
          {content}
        </ScrollView>
      </KeyboardAvoidingView>
      {app.owner && (
        <View
          style={{
            flexDirection: "row",
            backgroundColor: "white",
            borderTopWidth: 1,
            borderColor: colors.line,
            paddingHorizontal: 8,
          }}
        >
          {[
            ["home", "⌂", "Home"],
            ["history", "◷", "History"],
            ["profile", "◎", "Profile"],
            ["settings", "☷", "Settings"],
          ].map(([screen, icon, label]) => (
            <Pressable
              key={screen}
              accessibilityRole="tab"
              accessibilityState={{ selected: route.screen === screen }}
              accessibilityLabel={label}
              onPress={() => {
                setRoutes([{ screen }]);
                scroll.current?.scrollTo({ y: 0, animated: false });
              }}
              style={{
                flex: 1,
                alignItems: "center",
                paddingVertical: 12,
                minHeight: 60,
              }}
            >
              <Text
                style={{
                  fontSize: 21,
                  color: route.screen === screen ? colors.green : colors.muted,
                }}
              >
                {icon}
              </Text>
              <Text
                style={[
                  styles.small,
                  { fontWeight: route.screen === screen ? "700" : "400" },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
