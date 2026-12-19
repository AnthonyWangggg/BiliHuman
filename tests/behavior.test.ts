import { it, expect } from "vitest";
import {
  accountLevel,
  reviewPattern,
  sample,
  validSample,
  mergeHistory,
} from "../lib/evidence";
import { assess, defaults } from "../lib/rules";
function make(id: number, message: string, video = id) {
  return sample({ rpid: id, oid: video, content: { message } }, "/video/demo")!;
}
const texts = [
  "本来是来看这个视频的，结果被评论区里的陌生人治愈了。",
  "原本想来听听这段旋律，没想到被弹幕里的故事暖到了。",
  "起初以为是普通的记录片，最后却被一群小孩子感动了。",
];
const rows = texts.map((t, i) => make(i + 1, t));
const verdict = (samples: typeof rows) =>
  assess("22", "none", defaults, samples);
it("requires cross-video evidence even for LV0, uses level for review only", () => {
  for (let level = 0; level <= 6; level++) {
    expect(accountLevel(level)).toBe(level);
    expect(reviewPattern([], level)).toBe(false);
    expect(reviewPattern(rows.slice(0, 1), level)).toBe(false);
    expect(reviewPattern(rows.slice(0, 2), level)).toBe(level <= 2);
    expect(reviewPattern(rows, level)).toBe(true);
  }
  expect(
    verdict(rows.slice(0, 2)).steps.some((x) => x.label.includes("跨视频")),
  ).toBe(false);
  expect(verdict(rows).steps).toContainEqual({
    label: "跨视频 · 转折感受 × 3",
    delta: -8,
  });
});
it.each([null, undefined, -1, 7, 2.5, "2", false, NaN])(
  "does not infer low level from %s",
  (value) => {
    expect(accountLevel(value)).toBeUndefined();
    expect(reviewPattern(rows.slice(0, 2), value as number)).toBe(false);
  },
);
it("avoids treating one thread, repeated IDs or identical copies as paraphrases", () => {
  expect(
    reviewPattern(
      texts.map((t, i) => make(i + 1, t, 1)),
      0,
    ),
  ).toBe(false);
  expect(reviewPattern([rows[0]!, rows[0]!, rows[0]!], 0)).toBe(false);
  expect(
    reviewPattern(
      [1, 2, 3].map((i) => make(i, texts[0]!)),
      0,
    ),
  ).toBe(false);
  expect(reviewPattern([make(8, "举例：" + texts[0]), rows[1]!], 0)).toBe(
    false,
  );
  expect(
    reviewPattern(
      [rows[0]!, make(7, "谢谢你的提醒，我以后会注意回复别人的方式。")],
      1,
    ),
  ).toBe(false);
});
it("requires consistent roles across distinct texts and caps overlapping evidence", () => {
  const cats = texts.map((t, i) =>
    make(i + 1, "本喵今天想分享一件很有意思的事，" + t.slice(-9)),
  );
  expect(verdict(cats).steps).toContainEqual({
    label: "跨视频 · 猫系角色 × 3",
    delta: -6,
  });
  const both = texts.map((t, i) => make(i + 1, "本喵今天" + t));
  expect(
    verdict(both).steps.filter((x) => x.label.includes("跨视频")),
  ).toHaveLength(1);
  expect(assess("1", "none", defaults, both, true).score).toBe(10);
});
it("retains categories across pages without storing raw phrases or levels", () => {
  const history = mergeHistory(
    {},
    rows.map((s) => ["22", s]),
    123,
  );
  expect(reviewPattern(history["22"]!.samples)).toBe(true);
  expect(JSON.stringify(history)).not.toMatch(/治愈|暖到|level/);
  expect(validSample({ ...rows[0], frame: "arbitrary" })).toBe(false);
  expect(validSample({ ...rows[0], persona: "arbitrary" })).toBe(false);
});
