<script setup lang="ts">
import { ref, useId } from "vue";
defineProps<{ text?: string }>();
const id = useId(),
  bubble = ref<HTMLElement>();
function show(event: Event) {
  const tip = bubble.value;
  if (!tip) return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  tip.showPopover();
  tip.style.left =
    Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, rect.left - 30)) +
    "px";
  tip.style.top =
    (rect.bottom + tip.offsetHeight + 10 < innerHeight
      ? rect.bottom + 5
      : Math.max(4, rect.top - tip.offsetHeight - 5)) + "px";
}
function hide() {
  bubble.value?.hidePopover();
}
</script>
<template>
  <button
    type="button"
    class="hint"
    aria-label="查看说明"
    :aria-describedby="id"
    @mouseenter="show"
    @focus="show"
    @click="show"
    @mouseleave="hide"
    @blur="hide"
    @keydown.esc.stop="hide"
  >
    ?
  </button>
  <span ref="bubble" :id="id" role="tooltip" popover="manual"
    ><slot>{{ text }}</slot></span
  >
</template>
<style scoped>
button.hint {
  display: inline-grid;
  place-items: center;
  width: 17px;
  height: 17px;
  margin-left: 4px;
  border-radius: 50%;
  padding: 0;
  font: bold 12px system-ui;
  cursor: help;
  vertical-align: middle;
}
[popover] {
  position: fixed;
  inset: auto;
  margin: 0;
  border: 0;
  border-radius: 10px;
  background: #163650;
  color: white;
  width: min(278px, 90vw);
  padding: 10px 12px;
  box-shadow: 0 4px 14px #1233;
  font: 13px/1.6 system-ui;
  white-space: pre-line;
  pointer-events: none;
}
</style>
