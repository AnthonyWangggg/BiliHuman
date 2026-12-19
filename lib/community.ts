export type Vote = "ai" | "human";
export type Tally = {
  yes: number;
  no: number;
  anonymous: number;
  mine: Vote | null;
};
export type Snapshot = Record<string, Tally>;
export function consensus(t?: Tally) {
  if (
    !t ||
    ![t.yes, t.no].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !Number.isSafeInteger(t.anonymous)
  )
    return { block: false, risk: 0 };
  const net = t.yes - t.no;
  const block = t.yes >= 30 && t.yes >= 9 * t.no;
  // Anonymous agreement can contribute at most two points.
  const risk = Math.min(
    20,
    Math.max(
      0,
      (net >= 3 ? Math.floor(net * 0.8) : 0) +
        Math.trunc(Math.max(-8, Math.min(8, t.anonymous)) / 4),
    ),
  );
  return { block, risk };
}
