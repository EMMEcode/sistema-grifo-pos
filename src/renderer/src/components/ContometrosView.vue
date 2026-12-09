<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import type { Combustible, Contometro, Lado } from '../types/pos'

const props = defineProps<{
  lados: Lado[]
  combustibles: Combustible[]
  contometros: Contometro[]
}>()

const emit = defineEmits<{
  (e: 'contometro-guardado'): void
}>()

const { t, locale } = useI18n()

const ladoId = ref(props.lados[0]?.id ?? 1)
const combustibleId = ref(props.combustibles[0]?.id ?? 1)
const lecturaInicial = ref<number | ''>(0)
const lecturaFinal = ref<number | ''>('')
const guardando = ref(false)
const errorMsg = ref('')
const okMsg = ref('')

const diferenciaGalones = computed(() => {
  const inicial = lecturaInicial.value
  const final = lecturaFinal.value

  if (
    typeof inicial !== 'number' ||
    typeof final !== 'number' ||
    !Number.isFinite(inicial) ||
    !Number.isFinite(final) ||
    inicial < 0 ||
    final <= inicial
  ) {
    return 0
  }

  return Number((final - inicial).toFixed(3))
})

async function registrarLectura(): Promise<void> {
  if (guardando.value) return

  errorMsg.value = ''
  okMsg.value = ''

  const inicial = lecturaInicial.value
  const final = lecturaFinal.value

  if (inicial === '' || final === '' || diferenciaGalones.value <= 0) {
    errorMsg.value = t.value.meters.invalidReading
    return
  }

  guardando.value = true

  try {
    await posService.guardarContometro({
      lado_id: ladoId.value,
      combustible_id: combustibleId.value,
      lectura_inicial: inicial,
      lectura_final: final
    })

    lecturaInicial.value = final
    lecturaFinal.value = ''
    okMsg.value = t.value.meters.savedMsg
    emit('contometro-guardado')
  } catch {
    errorMsg.value =
      locale.value === 'es'
        ? 'No se pudo guardar la lectura. Inténtalo de nuevo.'
        : 'Could not save the reading. Please try again.'
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <section class="panel-grid">
    <div class="card">
      <h3>{{ t.meters.title }}</h3>

      <form class="stack-form" @submit.prevent="registrarLectura">
        <label for="contometro-lado">{{ t.meters.side }}</label>
        <select
          id="contometro-lado"
          v-model.number="ladoId"
          :disabled="guardando"
          required
        >
          <option v-for="lado in lados" :key="lado.id" :value="lado.id">
            {{ lado.nombre }}
          </option>
        </select>

        <label for="contometro-combustible">{{ t.meters.fuel }}</label>
        <select
          id="contometro-combustible"
          v-model.number="combustibleId"
          :disabled="guardando"
          required
        >
          <option
            v-for="combustible in combustibles"
            :key="combustible.id"
            :value="combustible.id"
          >
            {{ combustible.nombre }}
          </option>
        </select>

        <div class="form-row">
          <div>
            <label for="contometro-inicial">{{ t.meters.initial }}</label>
            <input
              id="contometro-inicial"
              v-model.number="lecturaInicial"
              type="number"
              min="0"
              step="0.001"
              :disabled="guardando"
              required
            />
          </div>

          <div>
            <label for="contometro-final">{{ t.meters.final }}</label>
            <input
              id="contometro-final"
              v-model.number="lecturaFinal"
              type="number"
              min="0"
              step="0.001"
              :disabled="guardando"
              required
            />
          </div>
        </div>

        <div class="calc-box">
          <span>{{ t.meters.dispatched }}:</span>
          <strong>{{ diferenciaGalones.toFixed(3) }} gal</strong>
        </div>

        <p v-if="errorMsg" class="error-text" role="alert">{{ errorMsg }}</p>
        <p v-if="okMsg" class="ok-text" role="status">{{ okMsg }}</p>

        <button
          type="submit"
          class="btn-primary"
          :disabled="guardando || lados.length === 0 || combustibles.length === 0"
        >
          {{ t.meters.save }}
        </button>
      </form>
    </div>

    <div class="card">
      <h3>{{ t.meters.history }}</h3>

      <p v-if="contometros.length === 0" class="muted">
        {{ t.meters.empty }}
      </p>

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