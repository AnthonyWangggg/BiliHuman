export function area(url: URL) {
  const sub = url.hostname.split(".")[0]!;
  if (sub === "www")
    return url.pathname.startsWith("/video/")
      ? "视频"
      : url.pathname === "/"
        ? "首页"
        : "其他";
  return (
    (
      { search: "搜索", space: "空间", message: "消息" } as Record<
        string,
        string
      >
    )[sub] ?? "其他"
  );
}
