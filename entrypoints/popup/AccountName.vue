<script setup lang="ts">
import { computed, ref } from "vue";
const props = defineProps<{ name: string; face?: string }>();
const failed = ref("");
const url = computed(() =>
  props.face && /^[a-f0-9]{32,64}\.(?:jpg|png|jpeg|webp)$/.test(props.face)
    ? "https://i0.hdslb.com/bfs/face/" + props.face + "@64w_64h.webp"
    : "",
);
</script>
<template>
  <span class="identity"
    ><b :title="name">{{ name }}</b>
    <img
      v-if="url && failed !== url"
      :src="url"
      referrerpolicy="no-referrer"
      loading="lazy"
      alt=""
      @error="failed = url"
    />
    <span v-else class="fallback" title="暂无头像" aria-hidden="true">{{
      Array.from(name)[0]
    }}</span></span
  >
</template>
<style scoped>
.identity {
  display: flex;
  align-items: center;
  gap: 7px;
}
.identity b {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
img,
.fallback {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--soft);
  color: var(--blue);
  display: grid;
  place-items: center;
  font-size: 12px;
}
</style>
