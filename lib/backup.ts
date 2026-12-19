import { uid } from "./data";
import { parseBackup } from "./review";
import { defaults, type Settings } from "./rules";
import type { Faces } from "./avatar";

const format = "bilihuman-local-1";
const choices = {
  action: ["mark", "fold", "hide", "smart"],
  mode: ["passive", "manual", "smart"],
  labelStyle: ["full", "percent", "dot"],
  theme: ["auto", "light", "dark"],
};
export function localBackup(settings: Settings, faces: Faces) {
  const { community, communityBlock, ...prefs } = settings;
  return { format, prefs, faces };
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("备份格式或数据无效");
}
export function readLocalBackup(text: string) {
  const { format: version, prefs, faces } = JSON.parse(text);
  check(
    version === format &&
      prefs &&
      faces &&
      typeof faces === "object" &&
      !Array.isArray(faces),
  );
  const clean = localBackup({ ...defaults }, {});
  for (const [key, initial] of Object.entries(clean.prefs)) {
    if (typeof initial === "boolean") {
      check(typeof prefs[key] === "boolean");
      Object.assign(clean.prefs, { [key]: prefs[key] });
    }
  }
  for (const [key, values] of Object.entries(choices)) {
    check(values.includes(prefs[key]));
    Object.assign(clean.prefs, { [key]: prefs[key] });
  }
  check(
    Number.isInteger(prefs.threshold) &&
      prefs.threshold >= 0 &&
      prefs.threshold <= 100,
  );
  clean.prefs.threshold = prefs.threshold;
  for (const key of ["allow", "block"] as const) {
    const ids = prefs[key];
    check(
      Array.isArray(ids) &&
        ids.every((id) => typeof id === "string" && uid(id)),
    );
    clean.prefs[key] = [...new Set<string>(ids)];
  }
  const allowed = new Set(clean.prefs.allow);
  check(!clean.prefs.block.some((id) => allowed.has(id)));
  clean.prefs.reviews = parseBackup(
    JSON.stringify({ format: "bilihuman-reviews-1", rows: prefs.reviews }),
  );
  check(Object.keys(faces).length <= 24);
  for (const [key, v] of Object.entries(faces)) {
    check(
      /^[a-f0-9]{32,64}\.(?:jpg|png|webp|jpeg)$/.test(key) &&
        Array.isArray(v) &&
        v.length === 192 &&
        v.every((n) => Number.isInteger(n) && n >= 0 && n <= 255),
    );
    clean.faces[key] = v;
  }
  return { ...clean.prefs, faces: clean.faces };
}
