import { parseLabel } from "@safeeat/core";
import type { OcrProvider, ChatProvider } from "./providers.js";
// Explicitly synthetic, never used silently when a live provider fails.
export const fixtureOcr: OcrProvider = {
  async extract() {
    const originalText =
      "Ingredients: rice, whey powder. Contains: milk. May contain: peanuts.";
    return {
      originalText,
      sections: parseLabel(originalText),
      confidence: 0.8,
      uncertainSpans: ["whey"],
      source: "SYNTHETIC DEVELOPMENT FIXTURE",
    };
  },
};
export const fixtureChat: ChatProvider = {
  async reply(a) {
    return { text: a.explanation, source: "SYNTHETIC DEVELOPMENT FIXTURE" };
  },
};
