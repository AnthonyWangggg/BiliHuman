import { expect, it } from "vitest";
import {
  parseBackup,
  adjustment,
  metrics,
  recommend,
  replay,
  type Review,
} from "../lib/review";
const human = { score: 40, ai: false, mixed: false, group: "direct6" };
const ai = { ...human, score: 33, ai: true };
const rows: Record<string, Review> = Object.fromEntries(
  Array.from({ length: 20 }, (_, i) => [i + 1, i < 10 ? human : ai]),
);
it("requires both classes, ignores unknown scores and gives strict recommendations", () => {
  expect(
    recommend({ ...rows, 1: { ...human, score: null } }, 42, false),
  ).toBeUndefined();
  expect(
    recommend({ ...rows, 20: { ...ai, ai: "mixed" } }, 42, false),
  ).toBeUndefined();
  expect(recommend(rows, 42, false)).toMatchObject({
    threshold: 40,
    fp: 0,
    fn: 0,
  });
  expect(recommend(rows, 33, false)?.threshold).toBe(34);
  expect(recommend(rows, 36, false)?.threshold).toBe(36);
});
it("excludes ambiguous reviews from direct and group learning and metrics", () => {
  const data = {
    1: human,
    2: human,
    3: { ...human, ai: "mixed" as const },
    4: { ...human, ai: "unsure" as const },
  };
  expect(adjustment(data, "3", "direct6")).toBe(0);
  expect(adjustment(data, "5", "direct6")).toBe(0);
  expect(metrics(data, 42, false)).toMatchObject({
    fp: 2,
    tp: 0,
    fn: 0,
    tn: 0,
  });
});
it("roundtrips reviews without mutating original baselines", () => {
  const data = {
    1: human,
    2: {
      ...ai,
      latest: { score: 45, group: "", mixed: false, clues: ["评论"] },
    },
  };
  const restored = parseBackup(
    JSON.stringify({ format: "bilihuman-reviews-1", rows: data }),
  );
  expect(restored).toEqual(data);
  expect(replay(restored, true)[2]?.score).toBe(45);
  expect(replay(restored, false)[2]?.score).toBe(33);
});
it.each([
  { ai: 1 },
  { score: 101 },
  { score: -1 },
  { face: "https://site" },
  { group: "x" },
  { latest: {} },
  { clues: ["x"] },
])("rejects invalid imported values", (bad) => {
  expect(() =>
    parseBackup(
      JSON.stringify({
        format: "bilihuman-reviews-1",
        rows: { 1: human, 2: { ...ai, ...bad } },
      }),
    ),
  ).toThrow();
});
