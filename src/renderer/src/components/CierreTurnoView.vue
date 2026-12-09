<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { CierreTurno, Contometro, EstadoOperativo, Venta } from '../types/pos'

const props = defineProps<{
  estado: EstadoOperativo
  ventas: Venta[]
  contometros: Contometro[]
  cierresTurno: CierreTurno[]
  operadorNombre: string
}>()


const emit = defineEmits<{
  (e: 'ver-ticket', venta: Venta): void
  (e: 'recargar'): void
  (e: 'turno-cerrado'): void
}>()

const { t } = useI18n()
const confirmando = ref<boolean>(false)
const cerrando = ref<boolean>(false)
const mensajeOk = ref<string>('')

const totalVentasSoles = computed<number>(() =>
  Number(props.ventas.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2))
)

const totalVentasGalones = computed<number>(() =>
  Number(props.ventas.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
)

const totalContometrosGalones = computed<number>(() =>
  Number(props.contometros.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3))
)

const valorizadoContometros = computed<number>(() =>
  Number(
    props.contometros.reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0).toFixed(2)
  )
)

const diferenciaCaja = computed<number>(() =>
  Number((totalVentasSoles.value - valorizadoContometros.value).toFixed(2))
)

const estadoCuadre = computed<{ label: string; css: string }>(() => {
  if (Math.abs(diferenciaCaja.value) < 0.05) {
    return { label: t.value.shift.statusBalanced, css: 'badge-ok' }
  }
  if (diferenciaCaja.value < 0) {
    return { label: t.value.shift.statusShortage, css: 'badge-danger' }
  }
  return { label: t.value.shift.statusSurplus, css: 'badge-warn' }
})

const totalesPorPago = computed<Record<string, number>>(() => {
  const resumen: Record<string, number> = { EFECTIVO: 0, TARJETA: 0, YAPE_PLIN: 0 }
  for (const v of props.ventas) {
    resumen[v.metodo_pago] = Number(((resumen[v.metodo_pago] ?? 0) + v.monto_soles).toFixed(2))
  }
  return resumen
})

const abrirTicket = (venta: Venta): void => {
  emit('ver-ticket', venta)
}

const sincronizar = (): void => {
  emit('recargar')
}

const solicitarConfirmacion = (): void => {
  mensajeOk.value = ''
  confirmando.value = true
}

const cancelarCierre = (): void => {
  confirmando.value = false
}

const confirmarCierreTurno = async (): Promise<void> => {
  cerrando.value = true
  await posService.cerrarTurno(props.operadorNombre)
  cerrando.value = false
  confirmando.value = false
  mensajeOk.value = t.value.shift.closedSuccess
  emit('turno-cerrado')
}
</script>

<template>
  <section class="shift-container">
    <div class="section-header">
      <h2>{{ t.shift.title }}</h2>
      <span class="shift-pill">
        {{ t.shift.currentShiftLabel }}: #{{ estado.turno_actual }} ({{ estado.fecha_operativa }})
      </span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <span>{{ t.shift.totalSalesMoney }}</span>
        <strong>S/ {{ totalVentasSoles.toFixed(2) }}</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.shift.totalSalesGallons }}</span>
        <strong>{{ totalVentasGalones.toFixed(3) }} gal</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.shift.totalMetersGallons }}</span>
        <strong>{{ totalContometrosGalones.toFixed(3) }} gal</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.shift.expectedMoney }}</span>
        <strong>S/ {{ valorizadoContometros.toFixed(2) }}</strong>
      </div>
    </div>

    <div class="reconcile-banner">
      <div>
        <span>{{ t.shift.difference }}: </span>
        <strong>S/ {{ diferenciaCaja.toFixed(2) }}</strong>
      </div>
      <span class="status-badge" :class="estadoCuadre.css">{{ estadoCuadre.label }}</span>
    </div>

    <div class="card mt-16">
      <div v-if="!confirmando" class="action-bar">
        <button type="button" class="btn-primary" @click="solicitarConfirmacion">
          {{ t.shift.executeClose }}
        </button>
        <button type="button" class="btn-secondary" @click="sincronizar">
          {{ t.shift.refresh }}
        </button>
      </div>

      <div v-else class="confirm-box">
        <p>{{ t.shift.confirmPrompt }}</p>
        <div class="action-bar">
          <button
            type="button"
            class="btn-primary"
            :disabled="cerrando"
            @click="confirmarCierreTurno"
          >
            {{ t.shift.confirmBtn }}
          </button>
          <button type="button" class="btn-secondary" :disabled="cerrando" @click="cancelarCierre">
            {{ t.shift.cancelBtn }}
          </button>
        </div>
      </div>

      <p v-if="mensajeOk" class="ok-text mt-16">{{ mensajeOk }}</p>
    </div>

    <div class="panel-grid mt-16">
      <div class="card">
        <h3>{{ t.shift.breakdownPayment }}</h3>
        <ul class="summary-list">
          <li>
            <span>{{ t.dispatch.cash }}</span>
            <strong>S/ {{ totalesPorPago.EFECTIVO.toFixed(2) }}</strong>
          </li>
          <li>
            <span>{{ t.dispatch.card }}</span>
            <strong>S/ {{ totalesPorPago.TARJETA.toFixed(2) }}</strong>
          </li>
          <li>
            <span>{{ t.dispatch.wallet }}</span>
            <strong>S/ {{ totalesPorPago.YAPE_PLIN.toFixed(2) }}</strong>
          </li>
        </ul>
      </div>

      <div class="card">
        <h3>{{ t.shift.recentSales }}</h3>
        <p v-if="ventas.length === 0" class="muted">{{ t.shift.noSales }}</p>
        <table v-else class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>{{ t.ticket.product }}</th>
              <th>{{ t.ticket.qty }}</th>
              <th>{{ t.ticket.total }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(v, index) in ventas" :key="v.id">
              <td>{{ ventas.length - index }}</td>
              <td>{{ v.combustible_nombre }}</td>
              <td>{{ v.galones.toFixed(3) }}</td>
              <td>S/ {{ v.monto_soles.toFixed(2) }}</td>
              <td>
                <button type="button" class="btn-link" @click="abrirTicket(v)">
                  {{ t.shift.reprint }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="card mt-16">
      <h3>{{ t.shift.historyTitle }}</h3>
      <p v-if="cierresTurno.length === 0" class="muted">{{ t.shift.noHistory }}</p>
      <table v-else class="data-table">
        <thead>
          <tr>
            <th>{{ t.shift.colShift }}</th>
            <th>{{ t.shift.colOperator }}</th>
            <th>{{ t.shift.colSales }}</th>
            <th>{{ t.shift.colDiff }}</th>
            <th>{{ t.shift.colDate }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in cierresTurno" :key="c.id">
            <td>#{{ c.turno_nro }}</td>
            <td>{{ c.operador }}</td>
            <td>S/ {{ c.total_ventas_soles.toFixed(2) }}</td>
            <td>S/ {{ c.diferencia_caja.toFixed(2) }}</td>
            <td>{{ c.fecha_cierre }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
