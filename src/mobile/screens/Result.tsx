import React, { useState } from "react";
import { Text, View } from "react-native";
import type { Analysis } from "@safeeat/core";
import { useApp } from "../lib/store";
import { api } from "../lib/api";
import {
  Button,
  Card,
  Field,
  H1,
  H2,
  P,
  Toggle,
  ErrorText,
  useTask,
  styles,
  colors,
  confirmDelete,
} from "../components/ui";
import type { Navigate } from "./Home";
export function ResultScreen({
  analysis: a,
  go,
}: {
  analysis: Analysis;
  go: Navigate;
}) {
  const app = useApp();
  const changed =
      JSON.stringify(a.profile) !== JSON.stringify(app.cache.profile),
    color =
      a.verdict === "Danger"
        ? colors.red
        : a.verdict === "Caution"
          ? colors.amber
          : colors.green;
  return (
    <>
      <Text style={styles.eyebrow}>YOUR LABEL CHECK</Text>
      <H1>{a.input.title}</H1>
      <View style={[styles.card, { borderColor: color, borderWidth: 2 }]}>
        <Text style={[styles.title, { color }]}>
          {a.verdict === "Danger" ? "!" : a.verdict === "Caution" ? "△" : "✓"}{" "}
          {a.verdict}
        </Text>
        <P>{a.explanation}</P>
        <P small>Deterministic explanation · rule engine {a.ruleVersion}</P>
      </View>
      <Card>
        <H2>Check the physical package</H2>
        <P>
          Labels and manufacturing can change. Compare these ingredients with
          the current package; ask the manufacturer if anything is unclear.
        </P>
        <Button
          label="Compare / correct label and re-analyze"
          secondary
          onPress={() => go("manual", { input: a.input })}
        />
      </Card>
      {changed && (
        <Card>
          <H2>Your profile has changed</H2>
          <P>
            This verdict uses profile version {a.profile.version}. Run a new
            check to apply your current selections.
          </P>
          <Button
            label="Re-analyze with current profile"
            onPress={() => {
              void app
                .addAnalysis(a.input)
                .then((result) => go("result", result));
            }}
          />
        </Card>
      )}
      <H2>Why this result?</H2>
      {a.evidence.length ? (
        a.evidence.map((e, i) => (
          <Card key={i}>
            <Text
              style={[
                styles.eyebrow,
                { color: e.level === "Danger" ? colors.red : colors.amber },
              ]}
            >
              {e.level} · {e.kind.replace(/_/g, " ")}
            </Text>
            <P>{e.message}</P>
            {!!e.snippet && (
              <Text selectable style={[styles.body, styles.evidence]}>
                {e.snippet}
              </Text>
            )}
            {e.alias && (
              <P small>
                Matched term: {e.alias} · selected item: {e.allergen}
              </P>
            )}
          </Card>
        ))
      ) : (
        <Card>
          <P>
            No selected allergen was detected in the available label information
            by the curated rules. This does not verify unlisted ingredients or
            cross-contact.
          </P>
        </Card>
      )}
      <Card>
        <H2>Label evidence</H2>
        <P>{a.input.text || "Ingredient text unavailable"}</P>
        <P>Contains: {a.input.contains || "Not provided"}</P>
        <P>Traces: {a.input.traces || "Not provided"}</P>
        {a.input.conflict && (
          <P>
            Source conflict: the reviewed package text differs from the database
            snapshot.
          </P>
        )}
      </Card>
      <Card>
        <H2>Nutrition, separately</H2>
        <P small>Nutritional quality does not reduce an allergy match.</P>
        {a.input.nutrition.length ? (
          a.input.nutrition.map((n) => (
            <View
              key={n.name + n.basis}
              style={[styles.row, { justifyContent: "space-between" }]}
            >
              <P>{n.name}</P>
              <P>
                {n.value} {n.unit} / {n.basis}
              </P>
            </View>
          ))
        ) : (
          <P>
            Verified nutrition values unavailable. No values are estimated from
            ingredient names.
          </P>
        )}
        {!!a.input.nutritionText && (
          <>
            <P small>Unverified nutrition text from the label</P>
            <P>{a.input.nutritionText}</P>
          </>
        )}
      </Card>
      <Button label="Ask about this result" onPress={() => go("chat", a)} />
      <P small>
        {new Date(a.createdAt).toLocaleString()} · {a.input.source} · profile v
        {a.profile.version} · dataset {a.datasetVersion}.{" "}
        {app.cache.pending.includes(a.id) ? "Waiting to sync." : "Saved."}
      </P>
      {a.input.product && (
        <P small>
          {a.input.product.source} snapshot fetched{" "}
          {new Date(a.input.product.fetchedAt).toLocaleString()}. Historical
          snapshots are never silently updated.
        </P>
      )}
      <P small>
        Informational only. SafeEat cannot diagnose an allergy or guarantee
        safety.
      </P>
    </>
  );
}
type Message = { role: string; text: string; source: string };
export function ChatScreen({ analysis: a }: { analysis: Analysis }) {
  const app = useApp(),
    task = useTask();
  const [question, setQuestion] = useState(""),
    [consent, setConsent] = useState(false),
    [messages, setMessages] = useState<Message[]>([]);
  const available =
    app.online && app.owner !== "guest" && !app.cache.pending.includes(a.id);
  const send = () =>
    task.run(async () => {
      const answer = await api<{ text: string; source: string }>(
        "/analyses/" + a.id + "/chat",
        { method: "POST", body: { question, consent: true } },
      );
      setMessages([
        ...messages,
        { role: "user", text: question, source: "You" },
        { role: "assistant", ...answer },
      ]);
      setQuestion("");
    });
  return (
    <>
      <Text style={styles.eyebrow}>GROUNDED IN THIS LABEL</Text>
      <H1>Ask SafeEat</H1>
      <Card>
        <H2>{a.input.title}</H2>
        <P>Rule result: {a.verdict}</P>
        <P small>
          The assistant explains this saved result. It cannot change the verdict
          or verify an unlisted manufacturing process.
        </P>
      </Card>
      <Toggle
        label="Share this question, label evidence, nutrition, and chosen restrictions with Anthropic"
        selected={consent}
        onPress={() => setConsent(!consent)}
      />
      <P small>
        Your email and image are not sent. Online questions and answers are
        stored with this analysis and can be deleted below.
      </P>
      {!available && (
        <Card>
          <H2>Chat needs a synced online result</H2>
          <P>{a.explanation}</P>
          <Button
            label="Sync this check"
            secondary
            disabled={!app.online || app.owner === "guest"}
            onPress={() => void task.run(app.sync)}
          />
        </Card>
      )}
      {messages.map((m, i) => (
        <Card key={i}>
          <Text style={styles.eyebrow}>
            {m.role === "user" ? "YOU" : m.source}
          </Text>
          <P>{m.text}</P>
        </Card>
      ))}
      <Field
        label="Question about this result"
        value={question}
        onChangeText={setQuestion}
        multiline
        maxLength={1000}
        placeholder="Which label words caused this result?"
      />
      <ErrorText message={task.error} />
      <Button
        label="Ask assistant"
        busy={task.busy}
        disabled={!available || !consent || !question.trim()}
        onPress={() => void send()}
      />
      <Button
        label="Explain this result"
        secondary
        disabled={!available || !consent || task.busy}
        onPress={() => {
          setQuestion(
            "Explain this result using the label evidence and any verified nutritional facts.",
          );
        }}
      />
      <Button
        label="Load saved conversation"
        secondary
        disabled={!available}
        onPress={() =>
          void task.run(async () => {
            const data = await api<{ messages: Message[] }>(
              "/analyses/" + a.id + "/chat",
            );
            setMessages(data.messages);
          })
        }
      />
      <Button
        label="Delete conversation"
        secondary
        disabled={!available}
        onPress={() =>
          confirmDelete(
            "Delete this conversation?",
            "Messages will be removed from SafeEat. Provider retention policies also apply.",
            () =>
              void task.run(async () => {
                await api("/analyses/" + a.id + "/chat", { method: "DELETE" });
                setMessages([]);
              }),
          )
        }
      />
      <P small>
        AI can make mistakes. Verify explanations against the highlighted
        evidence. Up to 20 questions per conversation; 6 requests per minute.
      </P>
    </>
  );
}
