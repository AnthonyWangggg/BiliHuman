export function uid(v: unknown) {
  if (typeof v === "number" && !Number.isSafeInteger(v)) return;
  if (
    (typeof v === "string" || typeof v === "number") &&
    /^[1-9]\d{0,19}$/.test(String(v))
  )
    return String(v);
}
export function author(href: string) {
  try {
    const u = new URL(href, "https://www.bilibili.com");
    if (u.origin === "https://space.bilibili.com")
      return uid(u.pathname.split("/")[1]);
  } catch {}
}
export function member(data: any) {
  const m = data?.member;
  return {
    id: uid(m?.mid) ?? uid(data?.mid),
    sign: typeof m?.sign === "string" && !!m.sign.trim(),
    badge: /^(AI智能体|AI 智能体|智能体账号)$/.test(
      m?.official_verify?.desc ?? "",
    ),
  };
}
export function empty() {
  return {
    roots: 0,
    rootIds: 0,
    replies: 0,
    replyIds: 0,
    signs: 0,
    badges: 0,
    warnings: 0,
    cards: 0,
    owners: 0,
    sessions: 0,
    contacts: 0,
    profile: 0,
    bio: 0,
    posts: 0,
    shadows: 0,
  };
}
export type Stats = ReturnType<typeof empty>;

export function guardianByline(sign: unknown) {
  const bio =
    typeof sign === "string" ? sign.slice(0, 512).normalize("NFKC") : "";
  const byline =
    /(?:^|[【(,。;|\s/]|我的)监护人(?:是|[:=]|\s+|(?=@)|(?=[\p{L}\d_]{2,24}】))\s*@?([\p{L}\d_-]{2,32})/u.exec(
      bio,
    );
  const guardian =
    byline &&
    !/未成年|法定|家长|儿童|孩子|宠物|小孩|儿童保护|监护人(?:同意|授权|责任|陪同)|我是监护人|没有监护人|无监护人|示例|教程|模仿|不是|并非/.test(
      bio,
    );
  return guardian ? byline : undefined;
}
