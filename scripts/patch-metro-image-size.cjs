// Metro 0.83 expects image-size 1's path API. image-size 2 fixes known
// parser issues and uses imageSizeFromFile() for paths instead.
const fs = require("node:fs");
const path = require("node:path");
const metro = path.dirname(require.resolve("metro/package.json"));
const version = JSON.parse(fs.readFileSync(path.join(metro, "package.json"), "utf8")).version;
const file = path.join(metro, "src/Assets.js");
const source = fs.readFileSync(file, "utf8");
const marker = "// SafeEat: image-size 2 path compatibility";
if (source.includes(marker)) process.exit(0);
if (version !== "0.83.3") throw new Error(`Review the Metro image-size patch for ${version}.`);
const original = '  const dimensions = isImage ? (0, _imageSize.default)(isImageInput) : null;';
const replacement = `  ${marker}
  const dimensions = isImage
    ? typeof isImageInput === "string"
      ? await require("image-size/fromFile").imageSizeFromFile(isImageInput)
      : (0, _imageSize.default)(isImageInput)
    : null;`;
if (!source.includes(original)) throw new Error("Metro asset code changed; review patch-metro-image-size.cjs.");
fs.writeFileSync(file, source.replace(original, replacement));
console.log("Applied Metro compatibility for patched image-size 2.");
