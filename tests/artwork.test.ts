import { it, expect } from "vitest";
import { portraits } from "../lib/portraits";
import { heldOut } from "./held-out";
import { reviewFaces } from "./review-faces";
import { classifyArtwork } from "../lib/avatar";
import { evaluate, sample } from "../lib/evidence";
import { defaults, assess } from "../lib/rules";

const grid = (f: (x: number, y: number) => number[]) =>
  Array.from({ length: 64 }, (_, i) => f(i % 8, i >> 3)).flat();
const blue = [70, 98, 174],
  white = [250, 250, 250];
const controls = [
  ...portraits.slice(10),
  ...heldOut.slice(1),
  grid((x, y) => ((x + y) % 2 ? blue : white)),
  grid((x) => (x < 4 ? white : blue)),
  grid((_, y) => (y < 4 ? white : blue)),
  grid((x, y) => (Math.hypot(x - 3.5, y - 3.5) < 3 ? blue : white)),
  grid((x, y) => [x * 15, 40 + y * 20, 180 + y * 8]),
];
for (const flip of [true, false])
  for (const light of [-20, 0, 20]) {
    it(
      "tests artwork and controls, mirror " + flip + " brightness " + light,
      () => {
        const check = (v: number[]) =>
          classifyArtwork(
            grid((x, y) => {
              const i = 3 * (8 * y + (flip ? 7 - x : x));
              return v
                .slice(i, i + 3)
                .map((c) => Math.max(0, Math.min(255, c + light)));
            }),
          );
        expect(controls.map(check).filter(Boolean)).toHaveLength(0);
        expect(
          [...portraits.slice(0, 10), heldOut[0]!, ...reviewFaces]
            .map(check)
            .filter(Boolean),
        ).toHaveLength(15);
      },
    );
  }
const comment = (message: string) =>
  sample({ rpid: 1, content: { message } }, "/video/test")!;
const swap = comment("文字被拉黑了，本鱼改贴图");
it("uses one weaker crop tier and a single capped joint adjustment", () => {
  const face = classifyArtwork(reviewFaces[1]!);
  expect(face).toBe("detail");
  const result = evaluate("none", [swap, swap], false, "DeepSeek练习生", face);
  expect(result.score).toBe(24);
  expect(result.steps.filter((s) => s.label.startsWith("头像"))).toEqual([
    { label: expect.stringContaining("局部"), delta: -3 },
  ]);
  expect(result.steps.filter((s) => s.label.startsWith("组合"))).toHaveLength(
    1,
  );
  expect(50 + result.steps.reduce((n, s) => n + s.delta, 0)).toBe(result.score);
  expect(evaluate("none", [swap], false, "DeepSeek练习生", false).score).toBe(
    30,
  );
});
it.each(["观鲸摄影日记", "小鲸鱼", "DeepSeek测评", "深海鲸", "ChatGPT"])(
  "no crop penalty for %s without substantive comment cues",
  (name) => {
    for (const message of [
      "今天下雨了，明天再来看",
      "引用：文字被拉黑了，本鱼改贴图",
      "这条我认，玩梗太有意思了",
    ]) {
      const rows = [comment(message)];
      expect(evaluate("none", rows, false, name, "detail").steps).toEqual(
        evaluate("none", rows, false, name, false).steps,
      );
    }
  },
);
it("keeps manual declarations, allow lists and platform decisions authoritative", () => {
  const name = "DeepSeek练习生";
  expect(
    evaluate("manual", [swap], false, name, "detail").steps.some((x) =>
      x.label.startsWith("组合"),
    ),
  ).toBe(false);
  expect(
    assess(
      "12",
      "none",
      { ...defaults, allow: ["12"] },
      [swap],
      false,
      name,
      "detail",
    ).match,
  ).toBe(false);
  expect(evaluate("none", [swap], true, name, "detail").score).toBe(10);
  expect(evaluate("mixed", [swap], false, name, "detail").score).toBe(50);
});
it("rejects invalid channels before classification", () => {
  for (const n of [NaN, Infinity, -1, 256])
    expect(classifyArtwork([n, ...reviewFaces[1]!.slice(1)])).toBe(false);
});

for (const backdrop of [
  [250, 240, 245],
  [206, 235, 249],
  [255, 249, 222],
  [150, 150, 150],
  [55, 65, 85],
]) {
  it("handles a change in near-white background pixels: " + backdrop, () => {
    const check = (v: number[]) =>
      classifyArtwork(
        grid((x, y) => {
          const i = 3 * (8 * y + x);
          const pixel = v.slice(i, i + 3);
          return Math.min(...pixel) >= 235 ? backdrop : pixel;
        }),
      );
    expect(controls.map(check).filter(Boolean)).toHaveLength(0);
    expect(
      [...portraits.slice(0, 10), heldOut[0]!, ...reviewFaces]
        .map(check)
        .filter(Boolean),
    ).toHaveLength(15);
  });
}
