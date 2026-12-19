import { it, expect } from "vitest";
import { defaults } from "../lib/rules";
import { localBackup, readLocalBackup } from "../lib/backup";
const key = "a".repeat(40) + ".png";
const faces = { [key]: Array(192).fill(15) };
const profile = {
  ...defaults,
  threshold: 42,
  action: "smart",
  mode: "manual",
  community: true,
  communityBlock: true,
  allow: ["99"],
  block: ["42"],
  reviews: { "42": { ai: true, score: 23, mixed: false, group: "" } },
};
it("restores only intended preferences and personal data", () => {
  const data = localBackup(profile, faces);
  expect(data.prefs).not.toHaveProperty("community");
  const result = readLocalBackup(
    JSON.stringify({
      ...data,
      prefs: { ...data.prefs, feedback: {}, community: true, history: {} },
    }),
  );
  expect(result).toEqual({ ...data.prefs, faces });
});
it.each([
  { threshold: 101 },
  { allow: ["42"] },
  { mode: "x" },
  { labels: 1 },
  { block: ["bad"] },
  { reviews: { 1: {} } },
])("rejects malformed preferences", (patch) => {
  const file = localBackup(profile, faces);
  expect(() =>
    readLocalBackup(
      JSON.stringify({ ...file, prefs: { ...file.prefs, ...patch } }),
    ),
  ).toThrow();
});
it("rejects malformed avatars and sample-only files", () => {
  expect(() =>
    readLocalBackup(JSON.stringify(localBackup(profile, { [key]: [0] }))),
  ).toThrow();
  expect(() =>
    readLocalBackup('{"format":"bilihuman-reviews-1","rows":{}}'),
  ).toThrow();
});
