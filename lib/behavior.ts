import type { Sample } from "./evidence";

export function analyzeBehavior(rows: Sample[]) {
  const spans = (items: Sample[]) =>
    new Set(items.map((s) => s.video)).size >= 2;
  const tasks = new Map<string, Sample>();
  for (const s of rows) if (s.prompt && s.requester) tasks.set(s.prompt, s);
  const replies = [...tasks.values()];
  let fixed = 0,
    repeatedTask = false;
  for (const id of new Set(replies.map((s) => s.requester))) {
    const group = replies.filter((s) => s.requester === id);
    if (spans(group.filter((s) => s.delay !== undefined && s.delay < 3)))
      repeatedTask = true;
    if (group.length >= 3 && spans(group))
      fixed = Math.max(fixed, group.length);
  }
  const quick = replies.filter((s) => s.delay !== undefined && s.delay < 3);
  const fast =
    quick.length >= 3 && quick.length >= replies.length * 0.75 && spans(quick);
  const contextual = rows.filter(
    (s) =>
      s.reply &&
      !s.requester &&
      (s.follows || s.topic) &&
      (s.context || s.experience),
  );
  const times = (items: Sample[]) =>
    [
      ...new Set(
        items.flatMap((s) => (s.minute === undefined ? [] : [s.minute])),
      ),
    ].sort((a, b) => a - b);
  const history = times(contextual);
  const natural =
    history.length >= 5 &&
    spans(contextual) &&
    history.at(-1)! - history[0]! >= 1440;
  const minutes = times(rows);
  let rhythm = "";
  if (minutes.length >= 8 && spans(rows)) {
    const gaps = minutes.slice(1).map((t, i) => t - minutes[i]!);
    if (
      gaps.some(
        (g) =>
          g >= 10 &&
          gaps.filter((d) => Math.abs(d - g) <= 1).length >= gaps.length * 0.85,
      )
    )
      rhythm = "跨视频 · 发言间隔规律";
    else if (
      minutes.length >= 16 &&
      minutes.at(-1)! - minutes[0]! >= 4320 &&
      Array.from(
        { length: 6 },
        (_, i) =>
          new Set(
            minutes
              .filter((t) => Math.floor((t % 1440) / 240) === i)
              .map((t) => Math.floor(t / 1440)),
          ).size,
      ).every((n) => n >= 2)
    )
      rhythm = "多日覆盖全天各时段";
  }
  return { fixed, fast, natural, rhythm, repeatedTask };
}
