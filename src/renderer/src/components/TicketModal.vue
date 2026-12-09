<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../i18n/useI18n'
import type { Venta } from '../types/pos'

const props = defineProps<{
  venta: Venta | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()

// El monto registrado en la venta ya incluye el IGV del 18 %.
const totalCentimos = computed(() =>
  Math.round((props.venta?.monto_soles ?? 0) * 100)
)

const subtotalCentimos = computed(() =>
  Math.round(totalCentimos.value / 1.18)
)

const igvCentimos = computed(() =>
  totalCentimos.value - subtotalCentimos.value
)

const correlativo = computed(() => {
  if (!props.venta) return ''
  return String(props.venta.id).slice(-6).padStart(6, '0')
})

function formatearSoles(centimos: number): string {
  return `S/ ${(centimos / 100).toFixed(2)}`
}

function imprimirTicket(): void {
  window.print()
}
</script>

<template>
  <Teleport to="body">
    <div v-if="venta" class="modal-backdrop ticket-modal">
      <section
        class="ticket-paper"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-titulo"
      >
        <header class="ticket-header">
          <h4 id="ticket-titulo">{{ t.ticket.stationName }}</h4>
          <p>{{ t.ticket.ruc }}</p>
          <p>{{ t.ticket.address }}</p>
          <strong>{{ venta.tipo_comprobante }} N° 001-{{ correlativo }}</strong>
        </header>

        <hr class="ticket-sep" />

        <div class="ticket-meta">
          <p><strong>{{ t.ticket.date }}:</strong> {{ venta.fecha }}</p>
          <p><strong>{{ t.ticket.side }}:</strong> {{ venta.lado_nombre }}</p>
          <p><strong>{{ t.ticket.client }}:</strong> {{ venta.cliente_nombre }}</p>
          <p>
            <strong>{{ t.ticket.doc }}:</strong>
            {{ venta.tipo_doc }} {{ venta.nro_doc }}
          </p>
        </div>

        <hr class="ticket-sep" />

        <table class="ticket-table">
          <thead>
            <tr>
              <th scope="col">{{ t.ticket.product }}</th>
              <th scope="col">{{ t.ticket.qty }}</th>
              <th scope="col">{{ t.ticket.price }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{{ venta.combustible_nombre }}</td>
              <td>{{ venta.galones.toFixed(3) }}</td>
              <td>S/ {{ venta.precio_unitario.toFixed(2) }}</td>
            </tr>
          </tbody>
        </table>

        <hr class="ticket-sep" />

        <div class="ticket-totals">
          <div>
            <span>{{ t.ticket.subtotal }}:</span>
            <span>{{ formatearSoles(subtotalCentimos) }}</span>
          </div>
          <div>
            <span>{{ t.ticket.igv }}:</span>
            <span>{{ formatearSoles(igvCentimos) }}</span>
          </div>
          <div class="ticket-grand">
            <strong>{{ t.ticket.total }}:</strong>
            <strong>{{ formatearSoles(totalCentimos) }}</strong>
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
          <button type="button" class="btn-secondary" @click="emit('close')">
            {{ t.ticket.close }}
          </button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style>
@media print {
  body:has(> .ticket-modal) {
    display: block;
    margin: 0;
    padding: 0;
    background: white;
  }

  body:has(> .ticket-modal) > :not(.ticket-modal) {
    display: none !important;
  }

  .ticket-modal.modal-backdrop {
    position: static;
    display: block;
    padding: 0;
    background: white;
  }

  .ticket-modal .ticket-paper {
    box-sizing: border-box;
    width: 80mm;
    max-width: 100%;
    margin: 0;
    padding: 0 3mm;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    overflow-wrap: anywhere;
  }

  .ticket-modal .ticket-actions {
    display: none;
  }
}
</style>