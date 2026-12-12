import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classification,
  editDistance,
  summarizeCounts,
} from "../scripts/metrics.js";
test("evaluation character edits and Unicode normalization", () => {
  assert.equal(editDistance("milk", "milkk"), 1);
  assert.equal(editDistance("दूध", "दूध"), 0);
  assert.equal(editDistance("é", "e\u0301"), 0);
});
test("evaluation counts false negatives and undefined precision", () => {
  assert.deepEqual(classification(["milk", "soy"], ["milk", "egg"]), {
    tp: 1,
    fp: 1,
    fn: 1,
    falseNegatives: ["soy"],
  });
  assert.equal(summarizeCounts({ tp: 0, fp: 0, fn: 2 }).precision, null);
  assert.equal(summarizeCounts({ tp: 0, fp: 0, fn: 2 }).recall, 0);
});
