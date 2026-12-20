import { uid } from "./data";

// Only the IDs and a flag cross the page bridge. No reply text is stored.
export function replyInfo(row: any) {
  const id = uid(row?.rpid_str) ?? uid(row?.rpid);
  const parent = uid(row?.parent_str) ?? uid(row?.parent);
  const raw = row?.content?.message;
  const text =
    typeof raw === "string"
      ? raw
          .slice(0, 512)
          .normalize("NFKC")
          .trim()
          .replace(/^回复\s*@[^:]{1,50}:\s*/, "")
      : "";
  const pointsAtAuthor =
    !!parent &&
    !/[@「『“"”』」]|不是|并非|别说|怎么可能|谁说|模仿|举例|引用|如果|假如|宠物|小狗|猫咪|钓鱼|鱼缸|游戏|台词|角色扮演/.test(
      text,
    ) &&
    /^(?:(?:楼主|层主|你|他|她|这号|这个账号)(?:自己)?(?:明显|就是|肯定|果然|其实|原来|竟然|应该|看着|好像|难道|还真|真)?(?:也|就)?是(?:一条|个|一个|只)?(?:ai(?:账号|助手|机器人)?|机器人|大肥鱼|小肥鱼|鱼|鲸鱼|大模型)(?:吧|吗|啊|呀|啦|了|呢|哦|诶|[,.!?\s。~]|$)|(?:你|他|她)(?:的|家)?主人(?:呢|在(?:哪|哪里)|去哪|是谁|怎么没|在哪儿)|主人去哪了)/i.test(
      text,
    );
  const question =
    /(?:[?？]|用不用|要不要|安装.{0,12}吗|先备份.{0,10}再装|来这里学学|有用吗|要装嘛|装吗|装不装|哪个|哪一个|能不能|能否|帮我|看看|看一下|有没有|怎么|如何|为什么|麻烦你|需要装)/.test(
      text,
    );
  const answer =
    !!parent &&
    (text.length >= 14 || /来啦|我瞧瞧|想试试|学着呢|先备份/.test(text)) &&
    !/^(?:引用|转述|示例|模仿)/.test(text) &&
    /(?:我瞧瞧|我看看|想试试|先备份|学着呢|收到了|装着|有用,|先挑|先装|能装|装了|建议|装完|先看|翻了|看了|看完|我查|用量|你这边|先别|可以装|搜到|查到|视频里|结论|原因是|解决|第一步|实测|已经|我的建议|你可以|因为|推荐|我会|我先|你需要|分别是)/.test(
      text,
    );
  return { rid: id, parent, pointsAtAuthor, question, answer };
}
type Row = {
  id: string;
  rid?: string;
  parent?: string;
  pointsAtAuthor?: boolean;
};
export function replyCounts(rows: Row[]) {
  const authors = new Map<string, string>();
  for (const r of rows) if (r.rid) authors.set(r.rid, r.id);
  const mentions = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.parent || !r.pointsAtAuthor) continue;
    const target = authors.get(r.parent);
    if (!target || target === r.id) continue;
    const senders = mentions.get(target) ?? new Set<string>();
    senders.add(r.id);
    mentions.set(target, senders);
  }
  return mentions;
}

// Page-only signal: a later third participant must cancel the inference.
export function repeatedAnswers(
  rows: (Row & { threadId?: string; question?: boolean; answer?: boolean })[],
) {
  const groups = new Map<string, Map<string, (typeof rows)[number]>>();
  for (const r of rows) {
    if (!r.rid || !r.threadId) continue;
    let group = groups.get(r.threadId);
    if (!group) groups.set(r.threadId, (group = new Map()));
    group.set(r.rid, r);
  }
  const result = new Map<string, 1 | 2>();
  for (const [root, group] of groups) {
    const asker = group.get(root);
    if (
      !asker?.question ||
      group.size < 2 ||
      new Set([...group.values()].map((r) => r.id)).size !== 2
    )
      continue;
    for (const last of group.values()) {
      if (!last.parent || !last.answer || last.id === asker.id) continue;
      if (last.parent === root && !result.has(last.id)) result.set(last.id, 1);
      const follow = group.get(last.parent);
      if (!follow?.parent || !follow.question || follow.id !== asker.id)
        continue;
      const first = group.get(follow.parent);
      if (first?.answer && first.id === last.id && first.parent === root)
        result.set(last.id, 2);
    }
  }
  return result;
}
