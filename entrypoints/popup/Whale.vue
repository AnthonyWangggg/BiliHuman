<script setup lang="ts">
defineProps<{ sleep: boolean }>();
</script>
<template>
  <svg width="94" height="85" viewBox="0 0 110 100" aria-hidden="true">
    <g
      stroke="#3773af"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path
        fill="#58b5ff"
        d="M19 57Q11 31 40 19T86 43Q93 63 82 77Q101 74 101 88Q85 98 69 85H23Q2 93 8 77Z"
      />
      <path fill="#f8fcff" d="M34 94Q34 73 52 72T72 94" />
      <path fill="#e6faff" d="M43 79L53 88L64 79L56 76Z" />
      <path fill="#ffd8c8" d="M23 56Q20 34 50 33T82 56Q82 79 52 79T23 56" />
      <path
        fill="#69bcff"
        d="M20 62Q5 20 51 19Q95 23 84 65Q70 64 63 43L60 54L48 42Q45 53 29 56L32 47Z"
      />
      <path
        fill="#228add"
        d="M13 56Q3 26 36 13Q29 4 16 6Q28 -2 42 8Q55 0 64 5Q53 6 51 12Q90 11 93 54Q69 26 34 33Q18 38 13 56Z"
      />
      <path fill="#fff" d="M14 51Q42 18 90 49Q82 31 57 27Q27 24 14 51Z" />
      <circle fill="#173956" cx="67" cy="22" r="2" />
      <path fill="#ff8cb4" d="M75 39L88 31L85 43L94 50L76 49Z" />
      <g v-if="!sleep" fill="#114b88">
        <ellipse cx="40" cy="61" rx="3" ry="5" />
        <ellipse cx="65" cy="61" rx="3" ry="5" />
        <path d="M48 68Q52 74 57 68" fill="none" />
      </g>
      <path
        v-else
        d="M34 61Q40 65 45 61M59 61Q65 65 70 61M50 70H54"
        fill="none"
      />
      <path stroke="#ff90aa" stroke-width="4" d="M31 67H36M69 67H74" />
      <path fill="#ffb4cd" d="M46 84L58 91V84L46 91Z" />
    </g>
  </svg>
</template>
