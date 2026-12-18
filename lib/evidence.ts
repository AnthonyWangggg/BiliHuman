import { uid } from "./data";
import type { Signal } from "./rules";

export const day = 86400000;
export function platformWarning(text: unknown) {
  return (
    typeof text === "string" &&
    /^此账号疑为AI账号[,，]请注意甄别内容真实性[。！!]?$/.test(
      text.replace(/\s/g, ""),
    )
  );
}
export type Sample = {
  key: string;
  video: string;
  template: string;
  model: boolean;
  role: boolean;
  // Optional for compatibility with 0.2.0 observations.
  context?: boolean;
  experience?: boolean;
  structured?: boolean;
  topic?: boolean;
  reply?: boolean;
  follows?: boolean;
};
export type Profile = { at: number; signal: Signal; warning: boolean };
export type History = Record<
  string,
  { at: number; samples: (Sample & { at: number })[] }
>;
// Equality fingerprints only. Never transfer comment text to storage.
function fingerprint(text: string) {
  let a = 2166136261,
    b = 5381;
  for (const c of text) {
    a = Math.imul(a ^ c.codePointAt(0)!, 16777619);
    b = Math.imul(b, 33) ^ c.codePointAt(0)!;
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}
// Literal overlap is a weak clue only. Ignore short fragments and verbatim copies.
function sharesPhrase(text: string, source: unknown) {
  if (typeof source !== "string") return false;
  const original = source.slice(0, 512).normalize("NFKC").toLowerCase().trim();
  if (original.length < 4 || original.includes(text)) return false;
  for (const part of original.match(/[\p{L}\p{N}]{4,}/gu) ?? []) {
    for (let i = 0; i <= part.length - 4; i++) {
      const phrase = part.slice(i, i + 4);
      if (new Set(phrase).size >= 3 && text.includes(phrase)) return true;
    }
  }
  return false;
}
export function sample(
  data: any,
  path: string,
  title = "",
  parent = "",
): Sample | undefined {
  const raw = data?.content?.message;
  const rid = uid(data?.rpid_str) ?? uid(data?.rpid);
  if (!rid || typeof raw !== "string" || !raw.trim()) return;
  const text = raw
    .slice(0, 2048)
    .normalize("NFKC")
    .trim()
    .replace(/^回复\s*@[^:]{1,50}:\s*/, "")
    .replace(/\[[^\]\n]{1,32}\]/gu, " ")
    .trim();
  const clean = text.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  if (
    !/\p{L}/u.test(clean) ||
    new Set(clean).size < 2 ||
    /^(?:哈哈|呵呵|嘻嘻|啊啊|笑死|打卡|来了|路过|好耶|支持|谢谢|收到|同意|喜欢|牛逼|加油|不错|好看|好听|好好|好棒|太棒了|yyds|lol)+$/iu.test(
      clean,
    )
  )
    return;
  const reply = !!uid(data.parent_str) || !!uid(data.parent) || !!parent;
  if (clean.length < 4 && !/\d{1,2}:[0-5]\d/.test(text)) return;
  return {
    key: fingerprint(rid),
    video: fingerprint(uid(data.oid) ?? path.split("/")[2] ?? path),
    template: clean.length >= 16 ? fingerprint(clean) : "",
    topic: sharesPhrase(text.toLowerCase(), title),
    reply,
    follows: reply && sharesPhrase(text.toLowerCase(), parent),
    context:
      /(?:^|\D)\d{1,2}:[0-5]\d(?:\D|$)|(?:开头|结尾|片尾|片头|第[一二三四五六七八九十\d]+[分秒段集遍]|这段|这里的|这个镜头|这首歌)/u.test(
        text,
      ),
    experience:
      /我(?:也|刚|上次|当时|之前|以前|小时候|昨天|今天|第一次|试过|用过|记得|还记得|家|自己|看了|听了)|亲测/u.test(
        text,
      ),
    structured:
      /(?:^|\n)\s*(?:#{1,4}\s+|\*\*[^*]{1,36}\*\*)/.test(text) &&
      /(?:\n\s*(?:[-*] |\d+[.、])){1}/.test(text),
    model:
      /^(?:作为(?:一个|一名)?|我是(?:一个)?)(?:AI助手|AI语言模型|人工智能助手|大型语言模型|大语言模型)|^as an ai language model/i.test(
        text,
      ),
    role: /(?:本喵|本猫|本鲸|本鱼|主人).{0,80}(?:喵|蹭|摇尾巴|歪头)|[(（][^()]{0,10}(?:歪头|摇尾巴|蹭了蹭|眨眼)[^()]{0,10}[)）]/u.test(
      text,
    ),
  };
}
export function validSample(s: any): s is Sample {
  return (
    !!s &&
    [s.key, s.video, s.template || "0-0"].every(
      (v) => typeof v === "string" && /^[0-9a-z]{1,7}-[0-9a-z]{1,7}$/.test(v),
    ) &&
    typeof s.template === "string" &&
    [s.context, s.experience, s.structured, s.topic, s.reply, s.follows].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    typeof s.model === "boolean" &&
    typeof s.role === "boolean"
  );
}
export function mergeHistory(
  old: History,
  batch: [string, Sample][],
  now: number,
): History {
  const out: History = {};
  for (const [id, h] of Object.entries(old)) {
    const samples = h.samples.filter((s) => now - s.at < 7 * day);
    if (samples.length) out[id] = { at: h.at, samples };
  }
  for (const [id, s] of batch) {
    if (!uid(id) || !validSample(s)) continue;
    const h = (out[id] ??= { at: now, samples: [] });
    if (h.samples.some((x) => x.key === s.key)) continue;
    h.at = now;
    h.samples.push({ ...s, at: now });
    h.samples = h.samples.slice(-24);
  }
  return Object.fromEntries(
    Object.entries(out)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, 600),
  );
}
export function evaluate(
  signal: Signal,
  samples: Sample[] = [],
  warning = false,
) {
  const unique = [...new Map(samples.map((s) => [s.key, s])).values()];
  const n = unique.length;
  const models = unique.filter((s) => s.model).length;
  const roles = unique.filter((s) => s.role).length;
  const context = unique.some((s) => s.context);
  const experience = unique.some((s) => s.experience);
  const structured = unique.some((s) => s.structured);
  const topic = unique.some((s) => s.topic);
  const reply = unique.some((s) => s.reply);
  const follows = unique.some((s) => s.follows);
  const groups = new Map<string, Sample[]>();
  for (const s of unique)
    if (s.template)
      groups.set(s.template, [...(groups.get(s.template) ?? []), s]);
  const copies = [...groups.values()].filter((g) => g.length >= 3);
  const across = copies.some((g) => new Set(g.map((s) => s.video)).size >= 2);
  const reasons: string[] = [];
  let score: number | null = null,
    confidence = "低";
  if (warning) reasons.push("B站空间提示「此账号疑为AI账号」");
  if (signal === "auto") reasons.push("签名自述自动运营");
  if (signal === "mixed") reasons.push("签名自述人机共同运营");
  if (signal === "hint") reasons.push("签名含自动化相关用语");
  if (signal === "badge") reasons.push("认证文字候选，未经核实");
  if (models) reasons.push(models + " 条模型自述开头");
  if (roles) reasons.push(roles + " 条角色口吻");
  if (context) reasons.push("提到具体片段或时间点");
  if (experience) reasons.push("第一人称经历表述");
  if (structured) reasons.push("结构化排版（弱线索）");
  if (topic) reasons.push("与视频标题有相同词组");
  if (follows) reasons.push("回复引用楼主用语");
  else if (reply) reasons.push("参与楼内对话");
  if (copies.length)
    reasons.push((across ? "跨视频" : "同视频") + "重复长文本至少 3 次");
  if (warning || signal === "auto" || signal === "mixed") {
    score = warning ? 10 : signal === "auto" ? 5 : 50;
    confidence = "高";
  } else if (reasons.length || n > 0) {
    const risk =
      (signal === "hint" ? 16 : signal === "badge" ? 10 : 0) +
      (models >= 2 ? 30 : models ? 14 : 0) +
      (roles >= 3 ? 10 : roles ? 4 : 0) +
      (structured ? 4 : 0) +
      (across ? 38 : copies.length ? 18 : 0);
    const variety = new Set(
      unique.filter((s) => s.template).map((s) => s.template),
    ).size;
    const bonus =
      (context ? 6 : 0) +
      (experience ? 5 : 0) +
      (topic ? 4 : 0) +
      (follows ? 6 : reply ? 2 : 0) +
      Math.min(12, Math.max(0, variety - 1) * 4);
    if (variety > 1) reasons.push(variety + " 种不同长文本");
    if (!reasons.length) reasons.push("暂无明显特征，采用中性起点");
    score = Math.max(12, Math.min(88, 50 + bonus - risk));
    if (across && models >= 2 && n >= 4) confidence = "高";
    else if (n >= 3 && (models >= 2 || copies.length)) confidence = "中";
  }
  if (n) reasons.push("观察到 " + n + " 条独立评论");
  if (score !== null && confidence !== "高")
    reasons.push("初估，仅展示，不自动过滤");
  return { score, confidence, reason: reasons.join(" · ") || "证据不足" };
}
