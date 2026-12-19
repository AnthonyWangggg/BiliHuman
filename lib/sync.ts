import { uid } from "./data";
import type { Snapshot } from "./community";
let identity: Promise<string> | undefined;
async function identify() {
  const { token } = await browser.storage.local.get("token");
  if (typeof token === "string") return token;
  const next = crypto.randomUUID();
  await browser.storage.local.set({ token: next });
  return next;
}
let latest = 0;

export async function sync(id?: string, vote?: string) {
  if (
    id !== undefined &&
    (typeof id !== "string" ||
      !uid(id) ||
      !["ai", "human", "undo"].includes(vote ?? ""))
  )
    return false;
  const { community, enabled } = await browser.storage.local.get({
    community: false,
    enabled: true,
  });
  if (!community || !enabled) return false;
  if (!id && Date.now() - latest < 15000) return true;
  latest = Date.now();
  const token = await (identity ??= identify());
  const response = await fetch("http://127.0.0.1:37841/" + (id ?? ""), {
    method: !id ? "GET" : vote === "undo" ? "DELETE" : "PUT",
    headers: {
      Authorization: "Bearer " + token,
      ...(vote ? { "X-Vote": vote } : {}),
    },
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return false;
  const { votes, verified } = (await response.json()) as {
    votes: Snapshot;
    verified: boolean;
  };
  if (
    !votes ||
    typeof verified !== "boolean" ||
    !Object.entries(votes).every(
      ([key, t]) =>
        uid(key) &&
        t &&
        [t.yes, t.no, t.anonymous].every(Number.isSafeInteger) &&
        t.yes >= 0 &&
        t.no >= 0 &&
        [null, "ai", "human"].includes(t.mine),
    )
  )
    return false;
  if (!(await browser.storage.local.get("community")).community) return false;
  const updated = Date.now();
  await browser.storage.local.set({
    feedback: { votes, verified, at: updated },
  });
  return !id || (votes[id]?.mine ?? null) === (vote === "undo" ? null : vote);
}
