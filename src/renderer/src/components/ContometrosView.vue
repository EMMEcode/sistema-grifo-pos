<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { Combustible, Contometro, Lado } from '../types/pos'

const props = defineProps<{
  lados: Lado[]
  combustibles: Combustible[]
  contometros: Contometro[]
}>()

const emit = defineEmits<{
  (e: 'contometro-guardado'): void
}>()

const { t } = useI18n()

const ladoId = ref<number>(props.lados[0]?.id ?? 1)
const combustibleId = ref<number>(props.combustibles[0]?.id ?? 1)
const lecturaInicial = ref<number>(0)
const lecturaFinal = ref<number>(0)
const errorMsg = ref<string>('')
const okMsg = ref<string>('')

const diferenciaGalones = computed<number>(() => {
  const diff = lecturaFinal.value - lecturaInicial.value
  return diff > 0 ? Number(diff.toFixed(3)) : 0
})

const registrarLectura = async (): Promise<void> => {
  errorMsg.value = ''
  okMsg.value = ''

  if (lecturaFinal.value <= lecturaInicial.value) {
    errorMsg.value = t.value.meters.invalidReading
    return
  }

  await posService.guardarContometro({
    lado_id: ladoId.value,
    combustible_id: combustibleId.value,
    lectura_inicial: Number(lecturaInicial.value),
    lectura_final: Number(lecturaFinal.value)
  })

  okMsg.value = t.value.meters.savedMsg
  lecturaInicial.value = lecturaFinal.value
  lecturaFinal.value = 0
  emit('contometro-guardado')
}
</script>

<template>
  <section class="panel-grid">
    <div class="card">
      <h3>{{ t.meters.title }}</h3>
      <form class="stack-form" @submit.prevent="registrarLectura">
        <label>{{ t.meters.side }}</label>
        <select v-model.number="ladoId">
          <option v-for="l in lados" :key="l.id" :value="l.id">{{ l.nombre }}</option>
        </select>

        <label>{{ t.meters.fuel }}</label>
        <select v-model.number="combustibleId">
          <option v-for="c in combustibles" :key="c.id" :value="c.id">{{ c.nombre }}</option>
        </select>

        <div class="form-row">
          <div>
            <label>{{ t.meters.initial }}</label>
            <input v-model.number="lecturaInicial" type="number" min="0" step="0.001" />
          </div>
          <div>
            <label>{{ t.meters.final }}</label>
            <input v-model.number="lecturaFinal" type="number" min="0" step="0.001" />
          </div>
        </div>

        <div class="calc-box">
          <span>{{ t.meters.dispatched }}:</span>
          <strong>{{ diferenciaGalones.toFixed(3) }} gal</strong>
        </div>

        <p v-if="errorMsg" class="error-text">{{ errorMsg }}</p>
        <p v-if="okMsg" class="ok-text">{{ okMsg }}</p>

        <button type="submit" class="btn-primary">{{ t.meters.save }}</button>
      </form>
    </div>

    <div class="card">
      <h3>{{ t.meters.history }}</h3>
      <p v-if="contometros.length === 0" class="muted">{{ t.meters.empty }}</p>
      <table v-else class="data-table">
        <thead>
          <tr>
            <th>{{ t.meters.side }}</th>
            <th>{{ t.meters.fuel }}</th>
            <th>{{ t.meters.initial }}</th>
            <th>{{ t.meters.final }}</th>
            <th>{{ t.meters.dispatched }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in contometros" :key="item.id">
            <td>{{ item.lado_nombre }}</td>
            <td>{{ item.combustible_nombre }}</td>
            <td>{{ item.lectura_inicial.toFixed(3) }}</td>
            <td>{{ item.lectura_final.toFixed(3) }}</td>
            <td>
              <strong>{{ item.galones_despachados.toFixed(3) }}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
