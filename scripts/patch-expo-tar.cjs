// Expo SDK 54 expects tar 7's writable extract stream. Security fixes require tar 8.
// This narrow, version-checked compatibility patch uses tar 8's input API instead.
// Remove it with the next evaluated Expo SDK upgrade. No archive path checks are disabled.
const fs = require("node:fs");
const path = require("node:path");
const expo = path.dirname(require.resolve("expo/package.json"));
const cli = path.dirname(
  require.resolve("@expo/cli/package.json", { paths: [expo] }),
);
const version = JSON.parse(
  fs.readFileSync(path.join(cli, "package.json"), "utf8"),
).version;
const file = path.join(cli, "build/src/utils/npm.js");
const source = fs.readFileSync(file, "utf8");
const marker = "// SafeEat: tar 8 streaming extraction compatibility";
if (source.includes(marker)) process.exit(0);
if (version !== "54.0.28")
  throw new Error(
    `Review the Expo tar compatibility patch for CLI ${version} before installing.`,
  );
const original = `    await pipeline(stream, transformStream, (0, _tar().extract)({
        cwd,
        filter,
        onentry: (0, _createFileTransform.createEntryResolver)(name),
        strip: strip ?? 1
    }, fileList));`;
const replacement = `    ${marker}
    try {
        await Promise.all([
            pipeline(stream, transformStream),
            (0, _tar().extract)({
                input: transformStream,
                cwd,
                filter,
                onEntry: (0, _createFileTransform.createEntryResolver)(name),
                strip: strip ?? 1
            }, fileList)
        ]);
    } catch (error) {
        stream.destroy();
        transformStream.destroy();
        throw error;
    }`;
if (!source.includes(original))
  throw new Error("Expo extraction code changed; review patch-expo-tar.cjs.");
fs.writeFileSync(file, source.replace(original, replacement));
console.log("Applied SDK 54 compatibility for patched tar 8 extraction.");
