import React, { useState } from "react";
import { View, Text, Platform } from "react-native";
import {
  emptyProfile,
  familyLabels,
  type Family,
  type Profile,
} from "@safeeat/core";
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
  confirmDelete,
} from "../components/ui";
export function AuthScreen({ onDone }: { onDone?: () => void } = {}) {
  const app = useApp(),
    task = useTask();
  const [signup, setSignup] = useState(true),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  return (
    <>
      <Text style={styles.eyebrow}>
        SAFEEAT / YOUR EVERYDAY LABEL COMPANION
      </Text>
      <H1>{"A little clarity.\nBefore every bite."}</H1>
      <P>
        Read the label with your allergies in mind. Keep your choices informed,
        wherever you shop.
      </P>
      <Card>
        <H2>{signup ? "Make it personal" : "Welcome back"}</H2>
        <P small>Save your profile and keep your label checks together.</P>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <Field
          label="Password · at least 12 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={signup ? "new-password" : "current-password"}
        />
        <ErrorText message={task.error} />
        <Button
          label={signup ? "Create account" : "Sign in"}
          busy={task.busy}
          onPress={() =>
            void task.run(async () => {
              await app.login(email, password, signup);
              onDone?.();
            })
          }
        />
        <Button
          label={
            signup ? "Already have an account? Sign in" : "Create a new account"
          }
          secondary
          onPress={() => setSignup(!signup)}
        />
      </Card>
      <Button
        label="Try offline on this device"
        secondary
        onPress={() => void task.run(app.guest)}
      />
      <P small>
        Offline guest checks stay on this device. Online search, OCR, and chat
        require an account. SafeEat is informational and never guarantees food
        safety.
      </P>
      {Platform.OS === "web" && (
        <P small>
          Browser preview uses temporary memory only. Android stores credentials
          and an encryption key in platform secure storage.
        </P>
      )}
    </>
  );
}
export function ProfileScreen() {
  const app = useApp(),
    task = useTask();
  const [draft, setDraft] = useState<Profile>(app.cache.profile),
    [kind, setKind] = useState<"allergy" | "intolerance" | "preference">(
      "allergy",
    ),
    [custom, setCustom] = useState("");
  const toggle = (name: string) =>
    setDraft((p) => ({
      ...p,
      selections: p.selections.some((s) => s.name === name && s.kind === kind)
        ? p.selections.filter((s) => !(s.name === name && s.kind === kind))
        : [...p.selections, { name, kind, custom: false }],
    }));
  return (
    <>
      <Text style={styles.eyebrow}>PERSONAL TO YOU</Text>
      <H1>Your food profile</H1>
      <P>
        Select what you need to look out for. An allergy match always takes
        priority.
      </P>
      <View style={styles.row}>
        {(["allergy", "intolerance", "preference"] as const).map((k) => (
          <Toggle
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            selected={kind === k}
            onPress={() => setKind(k)}
          />
        ))}
      </View>
      <Card>
        <H2>
          {kind === "allergy"
            ? "Allergens"
            : kind === "intolerance"
              ? "Intolerances"
              : "Ingredient preferences"}
        </H2>
        <View style={styles.row}>
          {Object.entries(familyLabels).map(([key, label]) => (
            <Toggle
              key={key}
              label={label}
              selected={draft.selections.some(
                (s) => s.name === key && s.kind === kind,
              )}
              onPress={() => toggle(key)}
            />
          ))}
        </View>
        <P small>
          Wheat and gluten grains are separate selections. This seed list is not
          an exhaustive allergy database.
        </P>
      </Card>
      <Card>
        <H2>Something else?</H2>
        <Field
          label="Custom ingredient or allergen"
          value={custom}
          onChangeText={setCustom}
          maxLength={60}
        />
        <Button
          label="Add custom item"
          secondary
          disabled={!custom.trim()}
          onPress={() => {
            if (
              !draft.selections.some(
                (s) => s.name === custom.trim() && s.kind === kind,
              )
            )
              setDraft({
                ...draft,
                selections: [
                  ...draft.selections,
                  { name: custom.trim(), kind, custom: true },
                ],
              });
            setCustom("");
          }}
        />
        {draft.selections
          .filter((s) => s.custom)
          .map((s) => (
            <Toggle
              key={s.name + s.kind}
              label={`${s.name} · ${s.kind} · remove`}
              selected
              onPress={() =>
                setDraft({
                  ...draft,
                  selections: draft.selections.filter((x) => x !== s),
                })
              }
            />
          ))}
        <P small>
          Custom items use exact text matching. Their synonyms and derivatives
          are unverified, so results remain cautious.
        </P>
      </Card>
      <Card>
        <H2>Dietary choices</H2>
        {(["vegetarian", "vegan", "gluten_avoidance"] as const).map((r) => (
          <Toggle
            key={r}
            label={r.replace(/_/g, " ")}
            selected={draft.restrictions.includes(r)}
            onPress={() =>
              setDraft({
                ...draft,
                restrictions: draft.restrictions.includes(r)
                  ? draft.restrictions.filter((x) => x !== r)
                  : [...draft.restrictions, r],
              })
            }
          />
        ))}
        <P small>
          Preferences and intolerances are reported separately from acute
          allergy matches.
        </P>
      </Card>
      <ErrorText message={task.error} />
      <Button
        label="Save my profile"
        busy={task.busy}
        onPress={() => void task.run(() => app.saveProfile(draft))}
      />
      {app.cache.dirtyProfile && (
        <P small>
          Local changes are waiting to sync. If another device changed your
          profile, reload the server profile and reapply your edits.
        </P>
      )}
      <Button
        label="Reload profile from server"
        secondary
        disabled={!app.online || app.owner === "guest"}
        onPress={() =>
          void task.run(async () => setDraft(await app.reloadProfile()))
        }
      />
      <P small>
        Profile version {app.cache.profile.version}. Saved results preserve the
        profile used at the time.
      </P>
    </>
  );
}
export function SettingsScreen({ onSignIn }: { onSignIn: () => void }) {
  const app = useApp(),
    task = useTask();
  return (
    <>
      <Text style={styles.eyebrow}>YOU CONTROL YOUR DATA</Text>
      <H1>Settings & privacy</H1>
      <Button
        label="Sign in / renew online session"
        secondary
        onPress={onSignIn}
      />
      <Card>
        <H2>What leaves your phone</H2>
        <P>
          Product search sends your search words to Open Food Facts through our
          API. Cloud OCR sends the selected label image to Google Vision. Images
          are processed in server memory and are not permanently stored by
          SafeEat.
        </P>
        <P>
          Chat sends your question, selected restrictions, reviewed label text,
          nutrition, and result evidence to Anthropic. It does not send your
          email, password, or label image. Provider retention policies also
          apply.
        </P>
        <P>
          Cloud processing needs your explicit action and chat consent. Manual
          ingredient analysis works on your phone.
        </P>
      </Card>
      <Card>
        <H2>On this device</H2>
        <P>
          Your Android profile, product snapshots, and history are encrypted
          with a device-stored key. Refresh credentials use platform secure
          storage. Logging out removes this account’s local cache and pending
          checks.
        </P>
        <P small>
          Browser preview keeps data in memory and loses it on reload. Device
          backup is disabled for Android.
        </P>
        <Button
          label="Clear cached history & products"
          secondary
          onPress={() =>
            confirmDelete(
              "Clear this device’s cached data?",
              "Unsynced analyses will be lost. Your allergy profile is retained. Server history can be fetched again.",
              () => void task.run(app.clearCache),
            )
          }
        />
      </Card>
      <Card>
        <H2>Connected services</H2>
        <P>
          {app.online ? "Network connection detected" : "Offline"} ·{" "}
          {app.cache.pending.length} checks waiting to sync
        </P>
        <Button
          label="Sync now"
          disabled={!app.online || app.owner === "guest"}
          busy={app.syncing}
          onPress={() => void task.run(app.sync)}
        />
      </Card>
      <ErrorText message={task.error} />
      <Button
        label="Sign out / leave offline mode"
        secondary
        onPress={() =>
          confirmDelete(
            "Sign out and clear local data?",
            "Unsynced checks on this device will be removed.",
            () => void task.run(app.logout),
          )
        }
      />
      {app.owner !== "guest" && (
        <Button
          label="Delete my account and server data"
          secondary
          disabled={!app.online}
          onPress={() =>
            confirmDelete(
              "Permanently delete your account?",
              "This removes your account, sessions, profile, history, and chats. This cannot be undone. Other devices must reconnect to learn that the account was deleted.",
              () => void task.run(app.deleteAccount),
            )
          }
        />
      )}
      <P small>
        SafeEat supports label review; it does not diagnose allergies or replace
        professional advice. Check the physical package every time. For severe
        allergies or uncertain labels, verify with the manufacturer.
      </P>
      <P small>
        Open Food Facts data: ODbL attribution. Rule dataset 2026.12.12-1 · Rule
        engine 1.0.0. Camera barcode scanning is planned for version 2.
      </P>
    </>
  );
}
