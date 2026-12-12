import React, { useState } from "react";
import { Text, View, Image, Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import {
  inputSchema,
  normalize,
  parseLabel,
  type IngredientInput,
  type Product,
} from "@safeeat/core";
import { api } from "../lib/api";
import { useApp } from "../lib/store";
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
} from "../components/ui";
import type { Navigate } from "./Home";
export type EntryData = {
  product?: Product;
  ocr?: {
    originalText: string;
    sections: ReturnType<typeof parseLabel>;
    confidence: number | null;
    uncertainSpans: string[];
    source: string;
  };
  input?: IngredientInput;
};
export function CaptureScreen({
  data = {},
  go,
}: {
  data?: EntryData;
  go: Navigate;
}) {
  const app = useApp(),
    task = useTask();
  const [image, setImage] = useState<ImageManipulator.ImageResult | null>(null),
    [progress, setProgress] = useState(""),
    [consent, setConsent] = useState(false),
    [denied, setDenied] = useState(false);
  const pick = (camera: boolean) =>
    task.run(async () => {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setDenied(true);
          throw new Error(
            "Camera permission is needed to photograph a label. You can choose an existing photo instead.",
          );
        }
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.9,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      setDenied(false);
      setProgress("Preparing image…");
      const asset = result.assets[0];
      const prepared = await ImageManipulator.manipulateAsync(
        asset.uri,
        [
          {
            resize:
              asset.width > asset.height
                ? { width: Math.min(asset.width, 2000) }
                : { height: Math.min(asset.height, 2000) },
          },
        ],
        {
          compress: 0.85,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        },
      );
      setImage(prepared);
      setProgress("Ready for upload");
    });
  const extract = () =>
    task.run(async () => {
      if (!image?.base64) return;
      if (image.base64.length * 0.75 > 5 * 1024 * 1024)
        throw new Error("Image exceeds 5 MB. Crop it more closely and retry.");
      setProgress("Uploading label and extracting text…");
      try {
        const ocr = await api<EntryData["ocr"]>("/ocr/extract", {
          method: "POST",
          body: { base64: image.base64 },
        });
        go("manual", { ...data, ocr });
      } finally {
        setProgress("");
      }
    });
  return (
    <>
      <Text style={styles.eyebrow}>READ THE PACKAGE</Text>
      <H1>Capture a food label</H1>
      <P>
        Fill the frame with the ingredient list and allergen warnings. Use even
        lighting, avoid glare, and keep every line in focus.
      </P>
      <Card>
        {image ? (
          <Image
            source={{ uri: image.uri }}
            style={{ width: "100%", height: 250 }}
            resizeMode="contain"
            accessibilityLabel="Selected food label preview"
          />
        ) : (
          <>
            <H2>Ingredients in focus</H2>
            <P>
              Crop tightly around the label. Include “Contains” and “May
              contain” statements. This feature reads text, not meals or
              barcodes.
            </P>
          </>
        )}
        <Button
          label={image ? "Retake photo" : "Take a photo"}
          secondary
          busy={task.busy}
          onPress={() => void pick(true)}
        />
        <Button
          label="Choose from gallery"
          secondary
          disabled={task.busy}
          onPress={() => void pick(false)}
        />
        {image && (
          <Button
            label="Rotate image 90°"
            secondary
            onPress={() =>
              void task.run(async () => {
                setImage(
                  await ImageManipulator.manipulateAsync(
                    image.uri,
                    [{ rotate: 90 }],
                    {
                      compress: 0.85,
                      format: ImageManipulator.SaveFormat.JPEG,
                      base64: true,
                    },
                  ),
                );
              })
            }
          />
        )}
      </Card>
      {denied && (
        <Button
          label="Open device permissions"
          secondary
          onPress={() => void Linking.openSettings()}
        />
      )}
      <Toggle
        label="Send this label image to Google Vision for text extraction"
        selected={consent}
        onPress={() => setConsent(!consent)}
      />
      <P small>
        SafeEat does not permanently store uploaded images. No profile data is
        sent to OCR. English and Devanagari are supported by the provider, but
        every extraction must be checked.
      </P>
      <ErrorText message={task.error} />
      <P small>{progress}</P>
      <Button
        label="Extract label text"
        busy={task.busy}
        disabled={!image || !consent || !app.online || app.owner === "guest"}
        onPress={() => void extract()}
      />
      {(!app.online || app.owner === "guest") && (
        <P>
          Cloud OCR needs an online account. Manual transcription works offline.
        </P>
      )}
      <Button
        label="Type the label instead"
        secondary
        onPress={() => go("manual", data)}
      />
    </>
  );
}
export function EntryScreen({
  data = {},
  go,
}: {
  data?: EntryData;
  go: Navigate;
}) {
  const app = useApp(),
    task = useTask();
  const p = data.product ?? data.input?.product,
    ocr = data.ocr,
    previous = data.input;
  const initial =
    previous?.text ?? ocr?.sections.ingredients ?? p?.ingredients ?? "";
  const [title, setTitle] = useState(
      previous?.title ?? p?.name ?? "My label check",
    ),
    [text, setText] = useState(initial),
    [contains, setContains] = useState(
      previous?.contains ?? ocr?.sections.contains ?? p?.contains ?? "",
    ),
    [traces, setTraces] = useState(
      previous?.traces ?? ocr?.sections.traces ?? p?.traces ?? "",
    ),
    [complete, setComplete] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [uncertain, setUncertain] = useState(
      previous?.uncertain ??
        (!!ocr &&
          (ocr.confidence === null ||
            ocr.confidence < 0.85 ||
            ocr.uncertainSpans.length > 0)),
    ),
    [listMode, setListMode] = useState(false);
  const original =
    previous?.originalText ?? ocr?.originalText ?? p?.ingredients ?? text;
  const conflict = !!p && normalize(text) !== normalize(p.ingredients);
  const submit = () =>
    task.run(async () => {
      const input = inputSchema.parse({
        title,
        text,
        originalText: original,
        contains,
        traces,
        nutritionText: ocr?.sections.nutrition ?? previous?.nutritionText ?? "",
        source: ocr
          ? "ocr"
          : (previous?.source ?? (p ? "openfoodfacts" : "manual")),
        confirmed,
        complete,
        uncertain,
        conflict,
        product: p,
        nutrition: conflict ? [] : (p?.nutrition ?? previous?.nutrition ?? []),
      });
      go("result", await app.addAnalysis(input));
    });
  return (
    <>
      <Text style={styles.eyebrow}>
        {ocr ? "REVIEW OCR" : "INGREDIENT CHECK"}
      </Text>
      <H1>{ocr ? "Read. Correct. Confirm." : "What’s on the label?"}</H1>
      <P>
        Copy the complete ingredient list and warnings. Unknown or incomplete
        information needs caution.
      </P>
      {ocr && (
        <Card>
          <H2>Extraction details</H2>
          <P small>
            {ocr.source} · confidence{" "}
            {ocr.confidence === null
              ? "unavailable"
              : `${Math.round(ocr.confidence * 100)}% (provider estimate, not accuracy)`}
          </P>
          <P>
            Uncertain spans:{" "}
            {ocr.uncertainSpans.join(", ") ||
              "None reported; still verify the label."}
          </P>
          <P small>Original extraction</P>
          <P>
            {ocr.originalText ||
              "No readable text. Retake the photo or transcribe manually."}
          </P>
        </Card>
      )}
      <Field
        label="Name for this check"
        value={title}
        onChangeText={setTitle}
        maxLength={300}
      />
      <Button
        label={
          listMode
            ? "Edit full ingredient text"
            : "Edit ingredients one per line"
        }
        secondary
        onPress={() => {
          if (!listMode)
            setText(
              text
                .split(/[,;\n]/)
                .map((s) => s.trim())
                .filter(Boolean)
                .join("\n"),
            );
          setListMode(!listMode);
        }}
      />
      <Field
        label={
          listMode ? "Ingredients · one per line" : "Complete ingredient text"
        }
        value={text}
        onChangeText={setText}
        multiline
        maxLength={24000}
        placeholder="e.g. rice flour, sugar, whey powder"
      />
      <Field
        label="Contains / allergen declarations"
        value={contains}
        onChangeText={setContains}
        maxLength={4000}
      />
      <Field
        label="May contain / traces / shared equipment"
        value={traces}
        onChangeText={setTraces}
        maxLength={4000}
      />
      {original !== text && (
        <Card>
          <H2>Your changes</H2>
          <P small>Original</P>
          <P>{original || "No original text"}</P>
          <P small>Reviewed ingredients</P>
          <P>{text || "No text entered"}</P>
        </Card>
      )}
      {conflict && (
        <Card>
          <H2>Package and database differ</H2>
          <P>
            The edited package text will be assessed. Database ingredients:{" "}
            {p?.ingredients || "Unavailable"}
          </P>
          <P small>
            Conflicting database nutrition will not be attached to this check.
            The difference remains visible in the result.
          </P>
        </Card>
      )}
      <Toggle
        label="I included the complete ingredient list and warnings"
        selected={complete}
        onPress={() => setComplete(!complete)}
      />
      <Toggle
        label="I checked this text against the physical package"
        selected={confirmed}
        onPress={() => setConfirmed(!confirmed)}
      />
      <Toggle
        label="Some words are still unclear"
        selected={uncertain}
        onPress={() => setUncertain(!uncertain)}
      />
      <P small>
        Amounts typed on the label are preserved. SafeEat does not estimate
        nutrition from ingredient names or quantities.
      </P>
      <ErrorText message={task.error} />
      <Button
        label="Analyze with my profile"
        busy={task.busy}
        onPress={() => void submit()}
      />
      <P small>
        {app.online
          ? "Runs on your device, then syncs when signed in."
          : "Offline check · uses the same rules as the API."}
      </P>
    </>
  );
}
