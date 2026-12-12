export function editDistance(reference: string, hypothesis: string) {
  const a = Array.from(reference.normalize("NFC")),
    b = Array.from(hypothesis.normalize("NFC"));
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        prev[j] + 1,
        next[j - 1] + 1,
        prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    prev = next;
  }
  return prev[b.length];
}
export function classification(expected: string[], predicted: string[]) {
  const e = new Set(expected),
    p = new Set(predicted);
  return {
    tp: [...p].filter((x) => e.has(x)).length,
    fp: [...p].filter((x) => !e.has(x)).length,
    fn: [...e].filter((x) => !p.has(x)).length,
    falseNegatives: [...e].filter((x) => !p.has(x)),
  };
}
export function wilson(success: number, total: number) {
  if (!total) return null;
  const z = 1.96,
    p = success / total,
    d = 1 + (z * z) / total,
    c = (p + (z * z) / (2 * total)) / d,
    m =
      (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) /
      d;
  return [c - m, c + m];
}
export function summarizeCounts(c: { tp: number; fp: number; fn: number }) {
  return {
    ...c,
    precision: c.tp + c.fp ? c.tp / (c.tp + c.fp) : null,
    recall: c.tp + c.fn ? c.tp / (c.tp + c.fn) : null,
    precision95CI: wilson(c.tp, c.tp + c.fp),
    recall95CI: wilson(c.tp, c.tp + c.fn),
  };
}
