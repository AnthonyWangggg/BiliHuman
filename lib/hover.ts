// Keep the panel open across the small gap between the tag and the panel.
export function hoverDetails(badge: HTMLButtonElement, panel: HTMLElement) {
  panel.addEventListener("click", (event) => event.stopPropagation());
  let timer = 0;
  const cancel = () => window.clearTimeout(timer);
  const open = () => {
    cancel();
    if (!badge.isConnected || panel.matches(":popover-open")) return;
    panel.showPopover();
    const rect = badge.getBoundingClientRect();
    const above = rect.top - 12,
      below = innerHeight - rect.bottom - 12;
    const down = below >= panel.offsetHeight || below >= above;
    panel.style.maxHeight =
      Math.min(482, Math.max(96, down ? below : above)) + "px";
    panel.style.left =
      Math.max(6, Math.min(innerWidth - panel.offsetWidth - 6, rect.left)) +
      "px";
    panel.style.top =
      Math.max(4, down ? rect.bottom + 5 : rect.top - panel.offsetHeight - 5) +
      "px";
  };
  function leave() {
    cancel();
    timer = window.setTimeout(() => {
      if (
        panel.isConnected &&
        !panel.matches(":focus-within") &&
        !panel.matches(":hover") &&
        !badge.matches(":hover")
      )
        panel.hidePopover();
    }, 230);
  }
  badge.addEventListener("pointerenter", (event) => {
    cancel();
    if (event.pointerType !== "touch") timer = window.setTimeout(open, 160);
  });
  badge.addEventListener("pointerleave", leave);
  panel.addEventListener("pointerenter", cancel);
  panel.addEventListener("pointerleave", leave);
  panel.addEventListener("focusout", leave);
  badge.addEventListener("blur", leave);
  badge.addEventListener("focus", () => {
    if (badge.matches(":focus-visible")) open();
  });
  panel.addEventListener("toggle", () => {
    const visible = panel.matches(":popover-open");
    badge.setAttribute("aria-expanded", String(visible));
    (badge.getRootNode() as ShadowRoot).host.toggleAttribute(
      "data-details-open",
      visible,
    );
    if (!visible) panel.style.maxHeight = "";
  });
  return open;
}
