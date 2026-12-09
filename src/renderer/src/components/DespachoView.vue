<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { Combustible, Lado, Venta } from '../types/pos'

const props = defineProps<{
  combustibles: Combustible[]
  lados: Lado[]
}>()

const emit = defineEmits<{
  (e: 'venta-registrada', venta: Venta): void
}>()

const { t } = useI18n()

const ladoId = ref<number>(props.lados[0]?.id ?? 1)
const combustibleId = ref<number>(props.combustibles[0]?.id ?? 1)
const tipoComprobante = ref<'BOLETA' | 'FACTURA'>('BOLETA')
const tipoDoc = ref<'DNI' | 'RUC' | 'SIN_DOC'>('DNI')
const nroDoc = ref<string>('')
const clienteNombre = ref<string>('')
const montoSoles = ref<number>(50)
const metodoPago = ref<'EFECTIVO' | 'TARJETA' | 'YAPE_PLIN'>('EFECTIVO')

const buscandoDoc = ref<boolean>(false)
const mensajeEstado = ref<string>('')
const mensajeError = ref<string>('')

watch(
  () => props.lados,
  (lista) => {
    if (lista.length > 0 && !lista.some((l) => l.id === ladoId.value)) {
      ladoId.value = lista[0].id
    }
  },
  { immediate: true }
)

watch(
  () => props.combustibles,
  (lista) => {
    if (lista.length > 0 && !lista.some((c) => c.id === combustibleId.value)) {
      combustibleId.value = lista[0].id
    }
  },
  { immediate: true }
)

watch(tipoComprobante, (nuevo) => {
  if (nuevo === 'FACTURA') {
    tipoDoc.value = 'RUC'
  }
})

const combustibleActual = computed<Combustible | undefined>(() =>
  props.combustibles.find((c) => c.id === combustibleId.value)
)

const galonesCalculados = computed<number>(() => {
  const precio = combustibleActual.value?.precio_galon ?? 0
  if (precio <= 0 || montoSoles.value <= 0) return 0
  return Number((montoSoles.value / precio).toFixed(3))
})

const seleccionarLado = (id: number): void => {
  ladoId.value = id
}

const seleccionarCombustible = (id: number): void => {
  combustibleId.value = id
}

const buscarDocumento = async (): Promise<void> => {
  mensajeError.value = ''
  mensajeEstado.value = ''
  if (tipoDoc.value === 'SIN_DOC') return

  const cleanDoc = nroDoc.value.trim()
  if (cleanDoc.length < 8) return

  buscandoDoc.value = true
  const nombre = await posService.consultarDocumento(tipoDoc.value, cleanDoc)
  buscandoDoc.value = false

  if (nombre) {
    clienteNombre.value = nombre
  } else {
    mensajeError.value = t.value.dispatch.apiNotFound
  }
}

const cobrarEImprimir = async (): Promise<void> => {
  mensajeError.value = ''
  mensajeEstado.value = ''

  if (!combustibleActual.value || montoSoles.value <= 0) {
    mensajeError.value = t.value.dispatch.invalidAmount
    return
  }

  if (tipoComprobante.value === 'FACTURA' && nroDoc.value.trim().length !== 11) {
    mensajeError.value = t.value.dispatch.needRuc
    return
  }

  const venta = await posService.registrarVenta({
    lado_id: ladoId.value,
    combustible_id: combustibleActual.value.id,
    tipo_comprobante: tipoComprobante.value,
    tipo_doc: tipoDoc.value,
    nro_doc: tipoDoc.value === 'SIN_DOC' ? '-' : nroDoc.value.trim() || '-',
    cliente_nombre: clienteNombre.value.trim() || t.value.dispatch.defaultClient,
    monto_soles: Number(montoSoles.value.toFixed(2)),
    galones: galonesCalculados.value,
    precio_unitario: combustibleActual.value.precio_galon,
    metodo_pago: metodoPago.value
  })

  mensajeEstado.value = t.value.dispatch.successMsg
  nroDoc.value = ''
  clienteNombre.value = ''
  emit('venta-registrada', venta)
}
</script>

<template>
  <section class="panel-grid">
    <div class="card">
      <h3>{{ t.dispatch.stepSide }}</h3>
      <div class="chip-group">
        <button
          v-for="lado in lados"
          :key="lado.id"
          type="button"
          class="chip-btn"
          :class="{ active: ladoId === lado.id }"
          @click="seleccionarLado(lado.id)"
        >
          {{ lado.nombre }}
        </button>
      </div>

      <h3 class="mt-16">{{ t.dispatch.stepFuel }}</h3>
      <div class="fuel-grid">
        <button
          v-for="comb in combustibles"
          :key="comb.id"
          type="button"
          class="fuel-btn"
          :class="{ active: combustibleId === comb.id }"
          @click="seleccionarCombustible(comb.id)"
        >
          <strong>{{ comb.nombre }}</strong>
          <span>S/ {{ comb.precio_galon.toFixed(2) }} / {{ t.dispatch.gallonsUnit }}</span>
          <small>
            {{ t.dispatch.stock }}: {{ comb.stock_galones.toFixed(2) }} {{ t.dispatch.gallonsUnit }}
          </small>
        </button>
      </div>
    </div>

    <div class="card">
      <h3>{{ t.dispatch.stepClient }}</h3>
      <div class="form-row">
        <div>
          <label>{{ t.dispatch.receiptType }}</label>
          <select v-model="tipoComprobante">
            <option value="BOLETA">{{ t.dispatch.boleta }}</option>
            <option value="FACTURA">{{ t.dispatch.factura }}</option>
          </select>
        </div>
        <div>
          <label>{{ t.dispatch.docType }}</label>
          <select v-model="tipoDoc" :disabled="tipoComprobante === 'FACTURA'">
            <option value="DNI">DNI</option>
            <option value="RUC">RUC</option>
            <option value="SIN_DOC">{{ t.dispatch.noDoc }}</option>
          </select>
        </div>
      </div>

      <div v-if="tipoDoc !== 'SIN_DOC'" class="doc-search">
        <input
          v-model="nroDoc"
          type="text"
          maxlength="11"
          :placeholder="t.dispatch.docPlaceholder"
          @keyup.enter="buscarDocumento"
        />
        <button
          type="button"
          class="btn-secondary"
          :disabled="buscandoDoc"
          @click="buscarDocumento"
        >
          {{ buscandoDoc ? t.dispatch.searching : t.dispatch.search }}
        </button>
      </div>

      <label>{{ t.dispatch.clientName }}</label>
      <input v-model="clienteNombre" type="text" :placeholder="t.dispatch.defaultClient" />

      <h3 class="mt-16">{{ t.dispatch.stepAmount }}</h3>
      <div class="form-row">
        <div>
          <label>{{ t.dispatch.amountLabel }}</label>
          <input v-model.number="montoSoles" type="number" min="1" step="0.5" />
        </div>
        <div>
          <label>{{ t.dispatch.paymentMethod }}</label>
          <select v-model="metodoPago">
            <option value="EFECTIVO">{{ t.dispatch.cash }}</option>
            <option value="TARJETA">{{ t.dispatch.card }}</option>
            <option value="YAPE_PLIN">{{ t.dispatch.wallet }}</option>
          </select>
        </div>
      </div>

      <div class="calc-box">
        <span>{{ t.dispatch.calculatedGallons }}:</span>
        <strong>{{ galonesCalculados.toFixed(3) }} {{ t.dispatch.gallonsUnit }}</strong>
      </div>

      <p v-if="mensajeError" class="error-text">{{ mensajeError }}</p>
      <p v-if="mensajeEstado" class="ok-text">{{ mensajeEstado }}</p>

      <button type="button" class="btn-primary full-width" @click="cobrarEImprimir">
        {{ t.dispatch.chargeAndPrint }}
      </button>
    </div>
  </section>
</template>
