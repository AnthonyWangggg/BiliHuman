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
  return { rid: id, parent, pointsAtAuthor };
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
