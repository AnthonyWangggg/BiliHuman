// Node 24. Use the shipped scoring functions. Keep page data in memory only.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
registerHooks({
  resolve(spec, ctx, next) {
    return next(
      /^\.\/[a-z]+$/.test(spec) && ctx.parentURL?.endsWith(".ts")
        ? spec + ".ts"
        : spec,
      ctx,
    );
  },
});

const { assess, defaults, classify } = await import("../lib/rules.ts");
const { validSample } = await import("../lib/evidence.ts");
const rows = JSON.parse(readFileSync(process.argv[2] || 0, "utf8"));
const ids = new Set();
const totals = { human: 0, ai: 0, mixed: 0, unknown: 0 };
for (const row of rows) {
  if (
    typeof row.id !== "string" ||
    !row.id.trim() ||
    ids.has(row.id) ||
    !Object.hasOwn(totals, row.truth) ||
    !Array.isArray(row.samples) ||
    !row.samples.every(validSample)
  )
    throw Error("Invalid or duplicate account at row " + (ids.size + 1));
  ids.add(row.id);
  totals[row.truth]++;
}
console.log(totals);
const rate = (n, d) => (d ? ((100 * n) / d).toFixed(2) + "%" : "—");
const report = [];
for (const threshold of [30, 42, 46]) {
  const results = rows
    .filter((r) => ["human", "ai"].includes(r.truth))
    .map((r, i) => ({
      truth: r.truth,
      ...assess(
        String(i + 1),
        classify(r.sign),
        { ...defaults, threshold, action: "smart" },
        r.samples,
        r.warning === true,
        r.name,
        false,
        undefined,
        undefined,
        r.vip === true,
        0,
        r.verified === true,
      ),
    }));
  for (const mode of ["match", "fold+hide"]) {
    const hits = results.filter(
      (r) => r.match && (mode === "match" || r.action !== "mark"),
    );
    const tp = hits.filter((r) => r.truth === "ai").length,
      fp = hits.length - tp;
    report.push({
      threshold,
      mode,
      tp,
      fp,
      missed: totals.ai - tp,
      unscored: results.filter((r) => r.score === null).length,
      falsePositive: rate(fp, totals.human),
      recall: rate(tp, totals.ai),
      precision: rate(tp, hits.length),
    });
  }
}
console.table(report);
