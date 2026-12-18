import { uid } from "./data";
export const defaults = {
  enabled: true,
  action: "fold",
  mode: "passive",
  threshold: 30,
  comments: true,
  videos: true,
  labels: true,
  mixed: false,
  theme: "auto",
  allow: [] as string[],
  block: [] as string[],
};
export type Settings = typeof defaults;
export const api = "https://api.bilibili.com/*";
export type Signal = "auto" | "mixed" | "hint" | "badge" | "none";
export function classify(sign: unknown, badge = false): Signal {
  const s =
    typeof sign === "string" ? sign.normalize("NFKC").trim().slice(0, 512) : "";
  if (
    !/不|非|拒|反对|禁止|不是|并未|[?？]|曾经|以前|停止|取消|测试|模拟|假装|模仿|扮演|教程|示例|「|“|"/.test(
      s,
    )
  ) {
    if (
      /^(?:本账号|本帐号|此账号|该账号|账号)?(?:由|为|是)?\s*(?:AI|人工智能|智能体|DeepSeek|Claude|GPT|Gemini)\s*(?:全自动|自主|完全自动|自动)(?:运营|运行|管理)[。!！]?$/i.test(
        s,
      )
    )
      return "auto";
    if (
      /^(?:本账号|此账号)?(?:由)?(?:人机|真人与AI|AI与真人)(?:共同|混合|协同)运营[。!！]?$/i.test(
        s,
      )
    )
      return "mixed";
  }
  if (badge) return "badge";
  return /智能体|自动回复|AI.{0,6}运营|AI机器人/i.test(s) ? "hint" : "none";
}
export function assess(id: string, signal: Signal, c: Settings) {
  const score = signal === "auto" ? 5 : signal === "mixed" ? 50 : null;
  const reason = {
    auto: "签名自述自动运营",
    mixed: "签名自述人机共同运营",
    hint: "签名有相关用语，证据不足",
    badge: "认证文字候选，未经核实",
    none: "证据不足",
  }[signal];
  const listed = c.allow.includes(id)
    ? "白名单"
    : c.block.includes(id)
      ? "黑名单"
      : "";
  const match =
    !!uid(id) &&
    c.enabled &&
    (listed
      ? listed === "黑名单"
      : score !== null &&
        score < c.threshold &&
        (signal !== "mixed" || c.mixed));
  return { score, reason, listed, match };
}
export function listChange(
  c: Settings,
  ids: string[],
  kind: "allow" | "block" | "remove",
) {
  const changed = new Set(ids.filter(uid));
  const next = (key: "allow" | "block") => [
    ...c[key].filter((x) => !changed.has(x)),
    ...(key === kind ? changed : []),
  ];
  return { allow: next("allow"), block: next("block") };
}
