import { smartDecision, neutral, foldThrough } from "./smart";
import { adjustment, type Review } from "./review";
import { type Tally } from "./community";
import { uid, guardianByline } from "./data";
import {
  nicknameEvidence,
  evaluate,
  type AvatarMatch,
  type Sample,
} from "./evidence";
export const presets = { 保守: 35, 均衡: 42, 严格: 48 } as const;
export const firstInstall = {
  threshold: presets.严格,
  action: "fold",
} as const;
// Older installations may never have persisted their original 30% setting.
export const defaults = {
  enabled: true,
  action: "fold",
  mode: "passive",
  threshold: 30,
  comments: true,
  videos: true,
  labels: true,
  suspiciousOnly: false,
  labelStyle: "full",
  mixed: false,
  artwork: false,
  remember: true,
  learning: false,
  reviews: {} as Record<string, Review>,
  community: false,
  communityBlock: false,
  theme: "auto",
  allow: [] as string[],
  block: [] as string[],
};
export type Settings = typeof defaults;
export const api = "https://api.bilibili.com/*";
export type Signal =
  | "auto"
  | "mixed"
  | "hint"
  | "badge"
  | "guardian"
  | "guardianAI"
  | "manual"
  | "none";
export function classify(sign: unknown, badge = false): Signal {
  const bio =
    typeof sign === "string"
      ? sign
          .slice(0, 512)
          .normalize("NFKC")
          .replace(/[\u200b-\u200f\ufeff]/g, "")
      : "";
  const byline = guardianByline(sign);
  const compact = bio.replace(/[ \t]+/g, "").replace(/[丨│]/g, "|");
  const context =
    /示例|模仿|假扮|扮演|开玩笑|引用|教程|转述|仅为测试|以前是|曾经是|已停止|已停用|已转为真人|其实由人|真人运营|人工运营|[“「『"]/.test(
      compact,
    );
  const role =
    /(?:^|[\n。!;|,·])\s*(?:【|\[)?(?:本[账帐]号(?:是|为)|这里是|我是|这是)?(?:一个|一名)?(?:AI|人工智能)角色[账帐]号(?:】|\])?(?=[。!,;|·\n]|$)/i.test(
      bio.replace(/[ \t]+/g, "").replace(/[丨│]/g, "|"),
    ) &&
    !/(?:不是|并非|非|曾是|以前是|拒绝|假装|扮演|模仿|冒充|研究|教程|示例|(?<!自我)介绍|引用|测试|所谓)[^。!;|丨]{0,12}(?:AI|人工智能)角色|(?:AI|人工智能)角色[账帐]号.{0,12}(?:已停用|停止运营|已转为真人|只是玩笑)/i.test(
      bio,
    );
  if (role) return byline ? "guardianAI" : "hint";
  // A quoted administrator name belongs to the byline, not the declaration.
  if (
    /(?:^|[\n。!~])\s*(?:本|此|该)账[号戶户]由\s*AI\s*托管[,。;\s]+(?:管理员|管理者|监护人)(?:是|为|:)\s*[@“「"]?[\p{L}\d_-]{2,32}[”」"]?[。!]*\s*$/iu.test(
      bio,
    ) &&
    !/示例|举例|模仿|教程|转述|引用|假装|扮演/.test(bio)
  )
    return "guardianAI";
  if (
    /(?:^|[\n。!~])\s*(?:本|此|该)账号(?:为|是)AI账号(?:[,。!]|$)/i.test(bio) &&
    !/示例|模仿|引用|教程|假装|扮演/.test(bio)
  )
    return "hint";
  if (
    byline &&
    /(?:AI(?:全自动|自动|自主)运营|AI智能体|AI[账帐]号|AI助手|AI机器人|大语言模型|由(?:AI|DeepSeek|Qwen|GPT|大模型)驱动|接入.{0,8}(?:DeepSeek|Qwen)|自动回复|AI\s*Agent)/i.test(
      bio.replace(byline[0], ""),
    ) &&
    !/拒绝|不使用|非AI|停止|取消|禁止|研究|科普|评测|教学|体验|曾经|以前/.test(
      bio,
    )
  )
    return "guardianAI";
  if (!context) {
    const clauses = compact.split(/[。!;|\n,~·]+/);
    const declared = clauses.some(
      (c) =>
        /^(?:大家好|你好)?(?:我(?:是|就是|其实是)|这里是|本(?:人|号|[账帐]号)(?:为|是)|此[账帐]号(?:为|是)|身份:)(?:一[个只条名位])?(?:由(?:DeepSeek|Claude|GPT|ChatGPT|Gemini|大模型)驱动的)?(?:AI|人工智能|大语言模型)(?:[账帐]号|助手|智能体|机器人|女仆|猫娘|龙娘|小鱼|虚拟角色|虚拟人|Agent)?(?:哦|呀|啦|喵|哟|呢)?$/i.test(
          c,
        ) ||
        /^(?:【|\[)?(?:AI[账帐]号|AI智能体|AI机器人|AI助手|AIagent|AI虚拟人|人工智能[账帐]号)(?:】|\])?$/i.test(
          c,
        ) ||
        /^(?:(?:本|此|该)[账帐]号|我)?(?:由|基于|接入了?|搭载了?)(?:AI|DeepSeek|Claude|ChatGPT|GPT|Gemini|大模型)(?:[0-9.v-]+)?(?:驱动|托管|运营|自动回复|接管)(?:的(?:小鱼|猫娘|龙娘|AI|智能体|账号))?$/i.test(
          c,
        ),
    );
    if (declared) return byline ? "guardianAI" : "hint";
  }
  // Match a complete declaration, allowing unrelated disclaimers in other clauses.
  if (byline) return "guardian";
  const s =
    typeof sign === "string"
      ? sign.normalize("NFKC").trim().slice(0, 512).replace(/\s+/g, "")
      : "";
  if (
    /^(?:本账号|此账号|本人)?(?:由)?(?:(?:真人|人工)(?:手动|独立|亲自)?|手动|亲自)(?:运营|管理|回复)(?:[，,。!]*(?:非AI|拒绝自动回复))?[。!]*$/i.test(
      s,
    )
  )
    return "manual";
  if (
    !/不|非|拒|反对|禁止|不是|并未|[?？]|曾经|以前|停止|取消|测试|模拟|假装|模仿|扮演|教程|示例|「|“|"/.test(
      s,
    )
  ) {
    if (
      /^(?:本账号|本帐号|此账号|该账号|账号)?(?:由|为|是)?\s*(?:AI|人工智能|智能体|DeepSeek|Claude|ChatGPT|GPT|Gemini|通义千问|豆包|Qwen|AI智能体)\s*(?:全自动|自主|完全自动|自动)(?:运营|运行|管理)[。!！]?$/i.test(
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
  if (
    /^(?:【|\[)?(?:本账号是|这里是|我是|这是)?(?:一个|一名)?(?:AI账号|AI帐号|人工智能账号|AI智能助手|AI智能体)(?:】|\]|[。!,|]|$)/i.test(
      s,
    ) &&
    !/教程|研究|科普|评测|模仿|不是|并非|测试/.test(s)
  )
    return "hint";
  if (badge) return "badge";
  return !/不|非|拒|反对|禁止|并未|[?？]|停止|取消|教程|示例|研究|科普|体验|评测|教学|模拟|假装|模仿|扮演|曾经|以前|「|“|"/.test(
    s,
  ) &&
    /智能体|自动回复|AI.{0,6}运营|(?:由|基于)(?:DeepSeek|Qwen|GPT|豆包|通义千问|Gemini).{0,8}(?:驱动|自动回复|自主运行)|(?:接入|搭载)(?:DeepSeek|ChatGPT|通义千问|Qwen)|AI助手|AIagent|AI机器人|(?:由)?(?:大模型|DeepSeek|GPT|Gemini|Claude|AI)(?:驱动|托管|接管)/i.test(
      s,
    )
    ? "hint"
    : "none";
}
export function assess(
  id: string,
  signal: Signal,
  c: Settings,
  samples: Sample[] = [],
  warning = false,
  name = "",
  avatar: AvatarMatch = false,
  _feedback?: Tally,
  source?: string,
  vip = false,
  replyCount = 0,
  verified = false,
) {
  let {
    score,
    reason,
    conflict,
    humanEvidence,
    confidence,
    steps,
    observations,
    videos,
  } = evaluate(
    signal,
    samples,
    warning,
    name,
    avatar,
    source,
    vip,
    replyCount,
    verified,
  );
  const nick = nicknameEvidence(name).nick;
  const pattern = samples.some((s) => s.coached || s.invited || s.directedStyle)
    ? "direct"
    : samples.some((s) => s.audit)
      ? "audit"
      : samples.some((s) => s.fish || s.signature)
        ? "fish"
        : "";
  const group = pattern && nick >= 6 ? pattern + nick : "";
  const clues = [
    ...new Set(
      steps
        .filter((step) => step.delta < 0)
        .map(({ label }) =>
          label.startsWith("页面昵称")
            ? "昵称"
            : label.startsWith("头像")
              ? "头像"
              : label.includes("跨视频")
                ? "跨视频"
                : /互动|指令|回复|点名/.test(label)
                  ? "互动"
                  : label.startsWith("评论")
                    ? "评论"
                    : "资料",
        ),
    ),
  ];
  const baseline = { score, group, mixed: signal === "mixed", clues };
  if (c.learning && score !== null && confidence !== "高") {
    const delta = adjustment(c.reviews, id, group);
    if (delta) {
      const next = Math.max(12, Math.min(100, score + delta));
      const label = c.reviews[id]
        ? "个人标注"
        : "个人样本 · 相同昵称强度与发言类别";
      steps.push({ label, delta: next - score });
      reason += " · " + label;
      score = next;
    }
  }
  const listed = c.allow.includes(id)
    ? "白名单"
    : c.block.includes(id)
      ? "黑名单"
      : "";
  const smart = c.action === "smart";
  if (
    smart &&
    !conflict &&
    humanEvidence &&
    score !== null &&
    score <= foldThrough
  ) {
    conflict = true;
    confidence = "低";
    reason = "证据冲突 · 真人线索与低含人量并存 · " + reason;
  }
  const match =
    !!uid(id) &&
    c.enabled &&
    (listed
      ? listed === "黑名单"
      : score !== null &&
        score < c.threshold &&
        (!smart || score < neutral) &&
        (signal !== "mixed" || c.mixed));
  const { action, basis } = !smart
    ? { action: c.action, basis: "" }
    : !match
      ? { action: "pass", basis: "" }
      : listed === "黑名单"
        ? { action: "hide", basis: listed }
        : score === null
          ? { action: "pass", basis: "" }
          : smartDecision(score, confidence, conflict, signal === "mixed");
  return {
    action,
    basis,
    conflict,
    score,
    reason,
    baseline,
    listed,
    match,
    confidence,
    steps,
    observations,
    videos,
  };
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

export function scoreTone(score: number | null) {
  return score === null
    ? "unknown"
    : score < 30
      ? "low"
      : score < 50
        ? "caution"
        : score === 50
          ? "neutral"
          : "upper";
}
