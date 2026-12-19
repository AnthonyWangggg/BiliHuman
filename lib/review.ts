import { uid } from "./data";
export type Label = boolean | "mixed" | "unsure";
export const labels = {
  true: "疑似 AI",
  false: "真人",
  mixed: "混合运营",
  unsure: "暂不确定",
};
export const clues = ["昵称", "头像", "评论", "互动", "资料", "跨视频"];
export type Snapshot = {
  clues?: string[];
  score: number | null;
  mixed: boolean;
  group: string;
};
export type Review = Snapshot & {
  at?: number;
  latest?: Snapshot;
  name?: string;
  face?: string;
  ai: Label;
};
export function revise(
  rows: Record<string, Review>,
  id: string,
  value?: Review,
) {
  const next = { ...rows };
  delete next[id];
  if (value) next[id] = value;
  return next;
}
export function adjustment(
  rows: Record<string, Review>,
  id: string,
  group: string,
) {
  if (rows[id])
    return rows[id].ai === true ? -8 : rows[id].ai === false ? 8 : 0;
  if (!group) return 0;
  const peers = Object.values(rows).filter(
    (r) => typeof r.ai === "boolean" && r.group === group,
  );
  if (peers.length < 3) return 0;
  const sum = peers.reduce((n, r) => n + (r.ai ? -1 : 1), 0);
  return Math.abs(sum) >= peers.length * 0.8 ? Math.sign(sum) * 3 : 0;
}
export function metrics(
  rows: Record<string, Review>,
  threshold: number,
  mixed: boolean,
) {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0,
    unknown = 0;
  for (const r of Object.values(rows)) {
    if (typeof r.ai !== "boolean") continue;
    if (r.score === null) unknown++;
    const hit = hits(r, threshold, mixed);
    if (hit) r.ai ? tp++ : fp++;
    else r.ai ? fn++ : tn++;
  }
  const rate = (n: number, d: number) =>
    d ? ((100 * n) / d).toFixed(1) + "%" : "—";
  return {
    tp,
    fp,
    tn,
    fn,
    unknown,
    precision: rate(tp, tp + fp),
    recall: rate(tp, tp + fn),
    accuracy: rate(tp + tn, tp + fp + fn + tn),
  };
}

export function hits(r: Snapshot, threshold: number, mixed: boolean) {
  return r.score !== null && r.score < threshold && (!r.mixed || mixed);
}
export function replay(
  rows: Record<string, Review>,
  latest: boolean,
): Record<string, Review> {
  return Object.fromEntries(
    Object.entries(rows).map(([id, r]) => [
      id,
      latest && r.latest ? { ...r, ...r.latest } : r,
    ]),
  );
}
// Balance class sizes and give false positives twice the cost of misses.
export function recommend(
  rows: Record<string, Review>,
  current: number,
  mixed: boolean,
) {
  const known = Object.values(rows).filter(
    (r) => r.score !== null && typeof r.ai === "boolean" && (mixed || !r.mixed),
  );
  const human = known.filter((r) => !r.ai).length,
    ai = known.length - human;
  if (human < 10 || ai < 10) return;
  let best;
  for (let threshold = 1; threshold <= 50; threshold++) {
    let fp = 0,
      fn = 0;
    for (const r of known) {
      if (hits(r, threshold, mixed)) {
        if (!r.ai) fp++;
      } else if (r.ai) fn++;
    }
    const cost = 2 * fp * ai + fn * human;
    if (
      !best ||
      cost < best.cost ||
      (cost === best.cost &&
        Math.abs(current - threshold) < Math.abs(current - best.threshold))
    )
      best = { threshold, cost };
  }
  if (!best) return;
  const result = metrics(rows, best.threshold, mixed);
  const base = metrics(rows, current, mixed);
  if (
    2 * result.fp * ai + result.fn * human >=
    2 * base.fp * ai + base.fn * human
  )
    return { threshold: current, ...base };
  return { threshold: best.threshold, ...result };
}
function snapshot(v: any): Snapshot {
  if (
    !v ||
    (v.score !== null &&
      (!Number.isInteger(v.score) || v.score < 0 || v.score > 100)) ||
    typeof v.mixed !== "boolean" ||
    typeof v.group !== "string" ||
    !/^(?:(?:direct|fish|audit)\d{1,2})?$/.test(v.group)
  )
    throw Error("评分格式错误");
  if (
    v.clues !== undefined &&
    (!Array.isArray(v.clues) ||
      v.clues.length > clues.length ||
      v.clues.some((x: string) => !clues.includes(x)))
  )
    throw Error("线索格式错误");
  return { score: v.score, mixed: v.mixed, group: v.group, clues: v.clues };
}
export function parseBackup(text: string) {
  const file = JSON.parse(text);
  if (
    file?.format !== "bilihuman-reviews-1" ||
    !file.rows ||
    typeof file.rows !== "object" ||
    Array.isArray(file.rows)
  )
    throw Error("备份格式错误");
  const rows: Record<string, Review> = {};
  for (const [id, r] of Object.entries<any>(file.rows)) {
    if (
      !uid(id) ||
      !r ||
      ![true, false, "mixed", "unsure"].includes(r.ai) ||
      (r.at !== undefined && (!Number.isSafeInteger(r.at) || r.at < 0)) ||
      (r.name !== undefined &&
        (typeof r.name !== "string" || r.name.length > 128)) ||
      (r.face !== undefined &&
        (typeof r.face !== "string" ||
          !/^(?:[a-f0-9]{32,64}\.(?:jpg|jpeg|png|webp))?$/.test(r.face)))
    )
      throw Error("样本格式错误");
    rows[id] = {
      ...snapshot(r),
      ai: r.ai,
      name: r.name,
      face: r.face,
      at: r.at,
      latest: r.latest === undefined ? undefined : snapshot(r.latest),
    };
  }
  return rows;
}
