<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { Venta } from '../types/pos'

const props = defineProps<{
  venta: Venta | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()

const subtotal = computed<number>(() => {
  if (!props.venta) return 0
  return Number((props.venta.monto_soles / 1.18).toFixed(2))
})

const igv = computed<number>(() => {
  if (!props.venta) return 0
  return Number((props.venta.monto_soles - subtotal.value).toFixed(2))
})

const correlativo = computed<string>(() => {
  if (!props.venta) return '000000'
  return String(props.venta.id).slice(-6).padStart(6, '0')
})

const imprimirTicket = (): void => {
  window.print()
}

const cerrarModal = (): void => {
  emit('close')
}
</script>

<template>
  <div v-if="venta" class="modal-backdrop">
    <div class="ticket-paper">
      <div class="ticket-header">
        <h4>{{ t.ticket.stationName }}</h4>
        <p>{{ t.ticket.ruc }}</p>
        <p>{{ t.ticket.address }}</p>
        <strong>{{ venta.tipo_comprobante }} N° 001-{{ correlativo }}</strong>
      </div>

      <hr class="ticket-sep" />

      <div class="ticket-meta">
        <p>
          <strong>{{ t.ticket.date }}:</strong> {{ venta.fecha }}
        </p>
        <p>
          <strong>{{ t.ticket.side }}:</strong> {{ venta.lado_nombre }}
        </p>
        <p>
          <strong>{{ t.ticket.client }}:</strong> {{ venta.cliente_nombre }}
        </p>
        <p>
          <strong>{{ t.ticket.doc }}:</strong> {{ venta.tipo_doc }} {{ venta.nro_doc }}
        </p>
      </div>

      <hr class="ticket-sep" />

      <table class="ticket-table">
        <thead>
          <tr>
            <th>{{ t.ticket.product }}</th>
            <th>{{ t.ticket.qty }}</th>
            <th>{{ t.ticket.price }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{{ venta.combustible_nombre }}</td>
            <td>{{ venta.galones.toFixed(3) }}</td>
            <td>{{ venta.precio_unitario.toFixed(2) }}</td>
          </tr>
        </tbody>
      </table>

      <hr class="ticket-sep" />

      <div class="ticket-totals">
        <div>
          <span>{{ t.ticket.subtotal }}:</span>
          <span>S/ {{ subtotal.toFixed(2) }}</span>
        </div>
        <div>
          <span>{{ t.ticket.igv }}:</span>
          <span>S/ {{ igv.toFixed(2) }}</span>
        </div>
        <div class="ticket-grand">
          <strong>{{ t.ticket.total }}:</strong>
          <strong>S/ {{ venta.monto_soles.toFixed(2) }}</strong>
        </div>
        <div>
          <span>{{ t.ticket.payment }}:</span>
          <span>{{ venta.metodo_pago }}</span>
        </div>
      </div>

      <p class="ticket-footer">{{ t.ticket.thanks }}</p>

      <div class="ticket-actions no-print">
        <button type="button" class="btn-primary" @click="imprimirTicket">
          {{ t.ticket.print }}
        </button>
        <button type="button" class="btn-secondary" @click="cerrarModal">
          {{ t.ticket.close }}
        </button>
      </div>
    </div>
  </div>
</template>
