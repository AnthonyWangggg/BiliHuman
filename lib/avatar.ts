import { fitArtwork, localArtwork, textured } from "./vision";
import { portraits } from "./portraits";
// Only public Bilibili avatar paths. Never load arbitrary page-provided URLs.
export function faceKey(value: unknown) {
  if (typeof value !== "string") return;
  return /^(?:https?:)?\/\/i[0-9]\.hdslb\.com\/bfs\/face\/([a-f0-9]{32,64}\.(?:jpg|png|webp|jpeg))(?:@[^/?]*)?$/.exec(
    value,
  )?.[1];
}
export type Faces = Record<string, number[]>;
export function similar(a: number[], b: number[]) {
  if (a.length !== 192 || b.length !== 192) return false;
  let diff = 0,
    error = 0;
  for (let i = 0; i < 192; i++) {
    error += (a[i]! - b[i]!) ** 2;
    if (i % 24 >= 3 && a[i]! > a[i - 3]! !== b[i]! > b[i - 3]!) diff++;
  }
  return diff <= 30 && error / 192 <= 24 ** 2;
}
const cache = new Map<string, number[] | null>();
export async function learn(key: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.referrerPolicy = "no-referrer";
  image.src = "https://i0.hdslb.com/bfs/face/" + key + "@64w_64h.webp";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, 8, 8);
  const vector = Array.from(ctx.getImageData(0, 0, 8, 8).data).filter(
    (_, i) => i % 4 !== 3,
  );
  cache.set(key, vector);
  return vector;
}
// Ignore the outside of circular thumbnails and the lower-right membership badge.
export function artworkMatch(vector: number[]) {
  if (vector.length !== 192) return false;
  const distance = (ref: number[]) => {
    let error = 0,
      count = 0;
    for (let i = 0; i < 192; i++) {
      const x = Math.floor(i / 3) % 8,
        y = Math.floor(i / 24);
      if ((x - 3.5) ** 2 + (y - 3.5) ** 2 > 12.5 || (x >= 5 && y >= 5))
        continue;
      error += (vector[i]! - ref[i]!) ** 2;
      count++;
    }
    return Math.sqrt(error / count);
  };
  const distances = portraits.map(distance);
  const nearest = Math.min(...distances.slice(0, 10));
  return nearest < 32 && nearest + 12 < Math.min(...distances.slice(10));
}
let model: ReturnType<typeof fitArtwork> | undefined;
type Artwork = false | "builtin" | "model" | "detail";
const results = new WeakMap<number[], Artwork>();
export function classifyArtwork(vector: number[]) {
  const cached = results.get(vector);
  if (cached !== undefined) return cached;
  if (!textured(vector)) {
    results.set(vector, false);
    return false;
  }
  let result: Artwork = false;
  if (artworkMatch(vector)) result = "builtin";
  else {
    model ??= fitArtwork(portraits.slice(0, 10), portraits.slice(10));
    if (model(vector)) result = "model";
    else if (localArtwork(vector, model)) result = "detail";
  }
  results.set(vector, result);
  return result;
}
export function matchesFace(
  key: string | undefined,
  refs: Faces,
  suspect: boolean,
  builtin = false,
) {
  if (!key) return false;
  if (refs[key]) return true;
  if (!suspect || (!builtin && !Object.keys(refs).length)) return false;
  if (!cache.has(key) && cache.size < 200) {
    cache.set(key, null);
    void learn(key).catch(() => {});
  }
  const vector = cache.get(key);
  if (!vector) return false;
  if (Object.values(refs).some((ref) => similar(vector, ref))) return true;
  return builtin && classifyArtwork(vector);
}
