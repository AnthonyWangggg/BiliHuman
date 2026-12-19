// Only called after the threshold, list and mixed-account gates.
export const hideThrough = 15;
export const foldThrough = 30;
export const neutral = 50;
export function smartDecision(
  score: number,
  confidence: string,
  conflict: boolean,
  mixed: boolean,
) {
  if (conflict || mixed)
    return { action: "mark", basis: conflict ? "证据冲突" : "混合运营" };
  if (score <= hideThrough)
    return { action: "hide", basis: "含人量 ≤ " + hideThrough + "%" };
  if (score <= foldThrough)
    return {
      action: "fold",
      basis: "含人量 " + (hideThrough + 1) + "%～" + foldThrough + "%",
    };
  return {
    action:
      confidence === "高" ? "hide" : confidence === "中" ? "fold" : "mark",
    basis: confidence + "置信度",
  };
}
export function smartRanges(threshold: number) {
  const max = Math.min(threshold, neutral) - 1;
  return [
    { min: 0, max: Math.min(max, hideThrough), label: "隐藏" },
    { min: hideThrough + 1, max: Math.min(max, foldThrough), label: "折叠" },
    { min: foldThrough + 1, max, label: "按置信度处理" },
  ].filter((b) => b.min <= b.max);
}
