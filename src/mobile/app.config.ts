import type { ConfigContext, ExpoConfig } from "expo/config";
export default ({ config }: ConfigContext): ExpoConfig => {
  const production = process.env.EAS_BUILD_PROFILE === "production";
  if (production && !process.env.EXPO_PUBLIC_API_URL?.startsWith("https://"))
    throw new Error("Production builds require an HTTPS EXPO_PUBLIC_API_URL.");
  return {
    ...config,
    name: "SafeEat",
    slug: "safeeat",
    plugins: [
      ...(config.plugins ?? []),
      [
        "expo-build-properties",
        { android: { usesCleartextTraffic: !production } },
      ],
    ],
  };
};
