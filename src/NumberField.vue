<script setup lang="ts">
import { round, clamp } from './lib/model'
const props = withDefaults(
  defineProps<{ label: string; value: number; min?: number; max?: number; integer?: boolean }>(),
  { min: 1, max: 600 }
)
const emit = defineEmits<{ change: [value: number] }>()
function apply(e: Event) {
  const f = e.target as HTMLInputElement
  if (!f.value || !Number.isFinite(f.valueAsNumber)) {
    f.value = String(props.value)
    return
  }
  const n = clamp((props.integer ? Math.round : round)(f.valueAsNumber), props.min, props.max)
  f.value = String(n)
  if (n !== props.value) emit('change', n)
}
</script>
<template>
  <label class="field"
    >{{ label
    }}<input
      type="number"
      :aria-label="label"
      :value="value"
      :min="min"
      :max="max"
      :step="integer ? 1 : 0.1"
      :inputmode="integer ? 'numeric' : 'decimal'"
      @change="apply"
      @keydown.enter="($event.target as HTMLInputElement).blur()"
  /></label>
</template>
