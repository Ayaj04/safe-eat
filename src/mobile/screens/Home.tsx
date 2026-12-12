import React from "react";
import { View, Text, Pressable } from "react-native";
import { familyLabels, type Family, type Analysis } from "@safeeat/core";
import { useApp } from "../lib/store";
import {
  Button,
  Card,
  H1,
  H2,
  P,
  styles,
  colors,
  confirmDelete,
} from "../components/ui";
export type Navigate = (screen: string, data?: unknown) => void;
export function HomeScreen({ go }: { go: Navigate }) {
  const app = useApp();
  const profile = app.cache.profile;
  return (
    <>
      <View style={styles.row}>
        <Text style={styles.eyebrow}>A MORE INFORMED EVERYDAY</Text>
        <Text style={[styles.badge, styles.small]}>
          {app.online ? "Connected" : "Offline ready"}
        </Text>
      </View>
      <H1>{"Know your label.\nKnow your next step."}</H1>
      <P>Check ingredients against what matters to you.</P>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.ink, borderColor: colors.ink },
        ]}
      >
        <Text style={[styles.small, { color: "#BDD7C5" }]}>YOUR PROFILE</Text>
        <Text style={[styles.heading, { color: "white" }]}>
          {profile.selections.length
            ? profile.selections
                .map((s) => familyLabels[s.name as Family] ?? s.name)
                .join(" · ")
            : "Start with your food profile"}
        </Text>
        <Text style={[styles.small, { color: "#D7E8DB" }]}>
          {profile.selections.length
            ? "Your selections guide every ingredient check."
            : "Add allergies, intolerances, or dietary choices before your first check."}
        </Text>
        <Button
          label="Edit my profile"
          secondary
          onPress={() => go("profile")}
        />
      </View>
      <H2>How would you like to check?</H2>
      {[
        {
          screen: "search",
          n: "01",
          title: "Find a packaged product",
          copy: "Search by name or brand · Open Food Facts",
        },
        {
          screen: "capture",
          n: "02",
          title: "Read a food label",
          copy: "Take or upload a photo, then review the text",
        },
        {
          screen: "manual",
          n: "03",
          title: "Enter ingredients",
          copy: "Paste or type a label · works offline",
        },
      ].map((item) => (
        <Pressable
          key={item.screen}
          accessibilityRole="button"
          accessibilityLabel={item.title}
          onPress={() => go(item.screen)}
          style={styles.card}
        >
          <View style={styles.row}>
            <Text style={styles.eyebrow}>{item.n}</Text>
            <Text style={[styles.heading, { flex: 1 }]}>{item.title}</Text>
            <Text style={styles.heading}>→</Text>
          </View>
          <P small>{item.copy}</P>
        </Pressable>
      ))}
      {app.cache.analyses.length > 0 && (
        <>
          <H2>Your latest check</H2>
          <AnalysisRow
            analysis={app.cache.analyses[0]}
            onOpen={() => go("result", app.cache.analyses[0])}
          />
        </>
      )}
      <P small>
        Always compare with the current package. SafeEat checks available
        information; it cannot guarantee safety.
      </P>
    </>
  );
}
export function AnalysisRow({
  analysis,
  onOpen,
}: {
  analysis: Analysis;
  onOpen: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${analysis.input.title}, ${analysis.verdict}`}
      style={styles.card}
      onPress={onOpen}
    >
      <View style={styles.row}>
        <Text style={[styles.heading, { flex: 1 }]}>
          {analysis.input.title}
        </Text>
        <Text
          style={[
            styles.badge,
            {
              color:
                analysis.verdict === "Danger"
                  ? colors.red
                  : analysis.verdict === "Caution"
                    ? colors.amber
                    : colors.green,
            },
          ]}
        >
          {analysis.verdict === "Danger"
            ? "! "
            : analysis.verdict === "Caution"
              ? "△ "
              : "✓ "}
          {analysis.verdict}
        </Text>
      </View>
      <P small>
        {new Date(analysis.createdAt).toLocaleString()} ·{" "}
        {analysis.input.source}
      </P>
    </Pressable>
  );
}
export function HistoryScreen({ go }: { go: Navigate }) {
  const app = useApp();
  return (
    <>
      <Text style={styles.eyebrow}>A RECORD OF YOUR CHECKS</Text>
      <H1>Your history</H1>
      <P>Saved labels, the evidence, and the profile you used.</P>
      <P small>
        {app.cache.pending.length} pending sync ·{" "}
        {app.online ? "Connected" : "Available offline"}
      </P>
      {!app.cache.analyses.length ? (
        <Card>
          <H2>A fresh start</H2>
          <P>
            Your first ingredient check will appear here. Reopening a result
            never creates a duplicate.
          </P>
          <Button label="Check a label" onPress={() => go("manual")} />
        </Card>
      ) : (
        app.cache.analyses.map((a) => (
          <View key={a.id} style={{ gap: 8 }}>
            <AnalysisRow analysis={a} onOpen={() => go("result", a)} />
            <Button
              label={`Delete ${a.input.title}`}
              secondary
              onPress={() =>
                confirmDelete(
                  "Delete this check?",
                  "Its associated server conversation is also deleted when connected.",
                  () => {
                    void app.deleteAnalysis(a.id);
                  },
                )
              }
            />
          </View>
        ))
      )}
    </>
  );
}
