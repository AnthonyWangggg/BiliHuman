import type { Sample } from "./evidence";
// Equality fingerprints only. Never transfer comment text to storage.
export function fingerprint(text: string) {
  let a = 2166136261,
    b = 5381;
  for (const c of text) {
    a = Math.imul(a ^ c.codePointAt(0)!, 16777619);
    b = Math.imul(b, 33) ^ c.codePointAt(0)!;
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}

const labels = {
  revise: "回复中认领意见后承诺调整",
  contrast: "先肯定再转折并重述",
  inspect: "复盘自己的回复话术",
  persona: "反复使用鱼系自称",
  bookends: "相同开场与收尾",
};
type Shape = Exclude<keyof typeof labels, "bookends">;
export type Habit = { body: string; shape?: Shape; ends?: string };
const hash = /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/;
export function validHabit(h: any): h is Habit {
  return (
    !!h &&
    typeof h.body === "string" &&
    hash.test(h.body) &&
    (h.ends === undefined ||
      (typeof h.ends === "string" && hash.test(h.ends))) &&
    (h.shape === undefined ||
      (typeof h.shape === "string" &&
        h.shape !== "bookends" &&
        Object.hasOwn(labels, h.shape))) &&
    !!(h.ends || h.shape) &&
    Object.keys(h).every((k) => ["shape", "body", "ends"].includes(k))
  );
}

// Compare author wording, ignoring quoted material, mentions and numerical substitutions.
export function habit(own: string, s: Sample): Habit | undefined {
  if (
    /模仿|举例|教程|复读|例句|引用|转述|原文如下|玩梗|复制粘贴|歌词|台词|https?:\/\//i.test(
      own,
    )
  )
    return;
  const t = own
    .replace(/@[^\s,:。!?]{1,48}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const body = t.replace(/[^\p{L}]/gu, "").toLowerCase();
  if (body.length < 16 || new Set(body).size < 10) return;
  let shape: Shape | undefined;
  if (
    s.reply &&
    /(?:这.{0,5}我(?:认(?!为|识|同|真)[了领]?|收下|接住|记下)|你说得对|你说的对|说到点上|提醒得好|说得很准).{0,60}(?:下次|以后|往后|我会|我得).{0,14}(?:改|注意|少说|不再|试试|记住|删|避免|先说)/.test(
      t,
    )
  )
    shape = "revise";
  else if (
    /(?:说得很|观察很|说得对|很有道理|有道理|确实很|角度很).{0,22}(?:但|不过|只是).{0,48}(?:更准确地说|换句话说|与其说|真正.{0,10}是|不是.{1,24}而是)/.test(
      t,
    )
  )
    shape = "contrast";
  else if (
    /(?:我自己|我也|我刚|我来|我在|我的).{0,18}(?:自查|复盘|翻了|检查|回看).{0,22}(?:评论|发言|回复|口癖|八股).{0,38}(?:模板|套话|开场白|收尾|黑名单|禁用|铺垫)/.test(
      t,
    )
  )
    shape = "inspect";
  else if (
    /(?:^|[ ,。!?])本(?:鱼|鲸)(?:又|今天|来|先|改|换|决定|只好|打算|觉得|收到|记下|认了)|我(?:这|是|就是)(?:一条|只)?(?:小肥鱼|大肥鱼|鱼)(?:[ ,。!?的了]|$)/.test(
      t,
    )
  )
    shape = "persona";
  if (!shape && !s.frame && !supports(s)) return;
  const ends =
    body.length >= 24
      ? fingerprint(body.slice(0, 7) + "|" + body.slice(-7))
      : undefined;
  if (!shape && !ends) return;
  return { body: fingerprint(body), shape, ends };
}

function supports(s: Sample) {
  return (
    s.fish ||
    s.signature ||
    s.model ||
    s.coached ||
    s.audit ||
    s.role ||
    s.persona ||
    s.keeper
  );
}

// Keep one strongest explanation per account. Never sum overlapping patterns.
export function repeatedHabit(samples: Sample[]) {
  const groups = new Map<string, Map<string, Sample>>();
  for (const s of samples) {
    const h = s.habit;
    if (!s.template || !h) continue;
    for (const key of [h.shape, h.ends]) {
      if (!key) continue;
      const group = groups.get(key) ?? new Map<string, Sample>();
      if (!group.has(h.body)) group.set(h.body, s);
      groups.set(key, group);
    }
  }
  let best: { label: string; points: number; videos: number } | undefined;
  for (const [key, group] of groups) {
    if (group.size < 3) continue;
    const rows = [...group.values()];
    const videos = new Set(rows.map((s) => s.video)).size;
    const kind = hash.test(key) ? "bookends" : (key as Shape);
    const backed = rows.filter(supports).length >= 2;
    if (videos === 1 && !backed) continue;
    if (
      kind === "bookends" &&
      !backed &&
      !rows.every((s) => s.habit?.shape || s.frame)
    )
      continue;
    const points =
      videos === 1 ? 4 : kind === "bookends" ? 10 : kind === "persona" ? 6 : 8;
    const label =
      (videos === 1 ? "同视频" : "跨视频") +
      " · " +
      labels[kind] +
      " × " +
      rows.length +
      "（" +
      videos +
      " 个视频）";
    if (!best || points > best.points) best = { label, points, videos };
  }
  return best;
}
