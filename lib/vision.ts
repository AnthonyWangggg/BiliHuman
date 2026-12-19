// Small, class-balanced logistic classifier. Only fitted on packaged artwork.
// Rotating the color channels of examples supplies additional non-blue controls.
function features(rgb: number[]) {
  let blue = 0,
    warm = 0,
    mid = 0,
    top = 0,
    light = 0,
    edge = 0,
    total = 0,
    mean = 0,
    square = 0;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      if ((x - 3.5) ** 2 + (y - 3.5) ** 2 > 12.5 || (x >= 5 && y >= 5))
        continue;
      const i = 3 * (y * 8 + x),
        r = rgb[i]!,
        g = rgb[i + 1]!,
        b = rgb[i + 2]!;
      const l = (r + 2 * g + b) / 4;
      total++;
      mean += l;
      square += l * l;
      if (l > 195) light++;
      if (r > b + 15) warm++;
      // Pool local colors rather than requiring identical pixel positions.
      if (g - r < 65 && b > r + 14 && b > g + 10 && g >= r - 35) {
        blue++;
        if (y <= 3) top++;
        if (x >= 2 && x <= 5) mid++;
      }
      if (x >= 2 && x <= 5 && y >= 2 && y <= 5)
        edge += Math.abs(g - rgb[i - 3]!) + Math.abs(g - rgb[i - 24]!);
    }
  const contrast = Math.sqrt(Math.max(0, square / total - (mean / total) ** 2));
  return [
    blue / total,
    warm / total,
    mid / total,
    top / total,
    light / total,
    edge / 1600,
    contrast / 100,
  ];
}
export function fitArtwork(positive: number[][], negative: number[][]) {
  const controls = [
    ...negative,
    ...positive.map((row) =>
      row.map((_, i) => row[3 * Math.floor(i / 3) + 2 - (i % 3)]!),
    ),
  ];
  const examples = [...positive, ...controls].map((row, i) => ({
    x: features(row),
    y: i < positive.length ? 1 : 0,
  }));
  const weights = Array(8).fill(0) as number[];
  function predict(x: number[]) {
    const z = x.reduce((s, v, i) => s + v * weights[i]!, weights[7]!);
    return 1 / (1 + Math.exp(-z));
  }
  for (let k = 0; k < 250; k++) {
    const gradient = weights.map((w, i) => (i === 7 ? 0 : -0.004 * w));
    for (const { x, y } of examples) {
      const error = (y - predict(x)) / (y ? positive.length : controls.length);
      for (let j = 0; j < 8; j++)
        gradient[j] = gradient[j]! + error * (x[j] ?? 1);
    }
    for (let j = 0; j < 8; j++) weights[j] = weights[j]! + gradient[j]!;
  }
  return (vector: number[]) => {
    if (
      vector.length !== 192 ||
      !vector.every((v) => Number.isFinite(v) && v >= 0 && v <= 255)
    )
      return false;
    const f = features(vector);
    return f[6]! > 0.16 && f[5]! > 0.13 && predict(f) >= 0.75;
  };
}

// Flat icons and smooth gradients can have a large blue area and strong edges.
// Require local light/dark reversals and tonal variation before either classifier.
export function textured(v: number[]) {
  if (
    v.length !== 192 ||
    !v.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)
  )
    return false;
  const tones = new Set<number>();
  const blueTones = new Set<number>();
  let peaks = 0;
  for (let y = 1; y < 7; y++)
    for (let x = 1; x < 7; x++) {
      const i = (8 * y + x) * 3 + 1;
      const g = v[i]!;
      tones.add(Math.round(g / 4));
      // A solid blue backdrop should not supply all of the blue evidence.
      const r = v[i - 1]!,
        b = v[i + 1]!;
      if (b > r + 16 && b > g + 10 && g - r < 60 && g < 200)
        blueTones.add(Math.floor(g / 8));
      if (g - Math.max(v[i - 3]!, v[i + 3]!) > 9) peaks++;
    }
  return tones.size >= 9 && peaks >= 2 && blueTones.size >= 3;
}

// Reuse a single thumbnail. Search for a light interior flanked and topped by
// blue tones, then verify the surrounding crop with the existing classifier.
export function localArtwork(v: number[], predict: (rgb: number[]) => boolean) {
  const blue = (i: number) =>
    v[i + 2]! > v[i]! + 18 &&
    v[i + 2]! > v[i + 1]! + 12 &&
    v[i + 1]! - v[i]! < 60;
  for (let y = 2; y <= 6; y++)
    for (let x = 1; x <= 6; x++) {
      const i = (8 * y + x) * 3;
      const g = v[i + 1]!;
      if (
        g < 160 ||
        v[i + 2]! - v[i]! > 30 ||
        g - Math.max(v[i - 2]!, v[i + 4]!) < 26
      )
        continue;
      if (!blue(i - 3) || !blue(i + 3) || !blue(i - 48)) continue;
      if (v[i - 47]! > g - 35) continue;
      for (const size of [5, 6]) {
        const left = Math.max(0, Math.min(8 - size, x - Math.floor(size / 2)));
        const top = Math.max(
          0,
          Math.min(8 - size, y - Math.floor(size * 0.65)),
        );
        const crop: number[] = [];
        for (let cy = 0; cy < 8; cy++)
          for (let cx = 0; cx < 8; cx++) {
            const index =
              3 *
              ((top + Math.round((cy * (size - 1)) / 7)) * 8 +
                left +
                Math.round((cx * (size - 1)) / 7));
            crop.push(v[index]!, v[index + 1]!, v[index + 2]!);
          }
        if (predict(crop)) return true;
      }
    }
  return false;
}
