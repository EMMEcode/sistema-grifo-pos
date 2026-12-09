<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '../i18n/useI18n'
import { posService } from '../services/posService'
import { CierreTurno, CierreZ, Contometro, EstadoOperativo, Usuario, Venta } from '../types/pos'

const props = defineProps<{
  estado: EstadoOperativo
  ventasDia: Venta[]
  contometrosDia: Contometro[]
  cierresTurnoDia: CierreTurno[]
  cierresZ: CierreZ[]
  usuarioActual: Usuario
}>()

const emit = defineEmits<{
  (e: 'dia-cerrado'): void
}>()

const { t } = useI18n()
const confirmando = ref<boolean>(false)
const procesando = ref<boolean>(false)
const mensajeOk = ref<string>('')

const esAdmin = computed<boolean>(() => props.usuarioActual.rol === 'ADMIN')

const siguienteDiaPreview = computed<string>(() => {
  const [year, month, day] = props.estado.fecha_operativa.split('-').map(Number)
  if (!year || !month || !day) return ''
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  const y = next.getUTCFullYear()
  const m = String(next.getUTCMonth() + 1).padStart(2, '0')
  const d = String(next.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
})

const totalDiaSoles = computed<number>(() =>
  Number(props.ventasDia.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2))
)

const totalDiaGalones = computed<number>(() =>
  Number(props.ventasDia.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
)

const totalDiaContometros = computed<number>(() =>
  Number(props.contometrosDia.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3))
)

const valorizadoDia = computed<number>(() =>
  Number(
    props.contometrosDia
      .reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0)
      .toFixed(2)
  )
)

const diferenciaDia = computed<number>(() =>
  Number((totalDiaSoles.value - valorizadoDia.value).toFixed(2))
)

const estadoCuadreDia = computed<{ label: string; css: string }>(() => {
  if (Math.abs(diferenciaDia.value) < 0.05) {
    return { label: t.value.shift.statusBalanced, css: 'badge-ok' }
  }
  if (diferenciaDia.value < 0) {
    return { label: t.value.shift.statusShortage, css: 'badge-danger' }
  }
  return { label: t.value.shift.statusSurplus, css: 'badge-warn' }
})

const pagosDia = computed<Record<string, number>>(() => {
  const resumen: Record<string, number> = { EFECTIVO: 0, TARJETA: 0, YAPE_PLIN: 0 }
  for (const v of props.ventasDia) {
    resumen[v.metodo_pago] = Number(((resumen[v.metodo_pago] ?? 0) + v.monto_soles).toFixed(2))
  }
  return resumen
})

const abrirConfirmacion = (): void => {
  mensajeOk.value = ''
  confirmando.value = true
}

const cancelar = (): void => {
  confirmando.value = false
}

const confirmarCierreZ = async (): Promise<void> => {
  procesando.value = true
  const res = await posService.cerrarDiaZ(props.usuarioActual.nombre)
  procesando.value = false
  confirmando.value = false
  mensajeOk.value = `${t.value.closeZ.closedSuccess} ${res.estado.fecha_operativa}`
  emit('dia-cerrado')
}
</script>

<template>
  <section class="shift-container">
    <div class="section-header">
      <h2>{{ t.closeZ.title }}</h2>
      <span class="shift-pill">
        {{ t.closeZ.currentDay }}: {{ estado.fecha_operativa }} | {{ t.closeZ.closedShiftsToday }}:
        {{ cierresTurnoDia.length }}
      </span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <span>{{ t.closeZ.totalDayMoney }}</span>
        <strong>S/ {{ totalDiaSoles.toFixed(2) }}</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.closeZ.totalDayGallons }}</span>
        <strong>{{ totalDiaGalones.toFixed(3) }} gal</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.closeZ.totalDayMeters }}</span>
        <strong>{{ totalDiaContometros.toFixed(3) }} gal</strong>
      </div>
      <div class="kpi-card">
        <span>{{ t.closeZ.expectedDayMoney }}</span>
        <strong>S/ {{ valorizadoDia.toFixed(2) }}</strong>
      </div>
    </div>

    <div class="reconcile-banner">
      <div>
        <span>{{ t.closeZ.dayDifference }}: </span>
        <strong>S/ {{ diferenciaDia.toFixed(2) }}</strong>
      </div>
      <span class="status-badge" :class="estadoCuadreDia.css">{{ estadoCuadreDia.label }}</span>
    </div>

    <div class="panel-grid mt-16">
      <div class="card">
        <h3>{{ t.closeZ.breakdownPayment }}</h3>
        <ul class="summary-list">
          <li>
            <span>{{ t.dispatch.cash }}</span>
            <strong>S/ {{ pagosDia.EFECTIVO.toFixed(2) }}</strong>
          </li>
          <li>
            <span>{{ t.dispatch.card }}</span>
            <strong>S/ {{ pagosDia.TARJETA.toFixed(2) }}</strong>
          </li>
          <li>
            <span>{{ t.dispatch.wallet }}</span>
            <strong>S/ {{ pagosDia.YAPE_PLIN.toFixed(2) }}</strong>
          </li>
        </ul>
      </div>

      <div class="card">
        <p class="subtitle">
          {{ t.closeZ.nextDayPreview }}: <strong>{{ siguienteDiaPreview }}</strong>
        </p>

        <p v-if="!esAdmin" class="warning-box">{{ t.closeZ.adminOnly }}</p>

        <template v-else>
          <div v-if="!confirmando">
            <button type="button" class="btn-danger full-width" @click="abrirConfirmacion">
              {{ t.closeZ.executeZ }}
            </button>
          </div>

          <div v-else class="confirm-box">
            <p>{{ t.closeZ.confirmPrompt }}</p>
            <div class="action-bar">
              <button
                type="button"
                class="btn-danger"
                :disabled="procesando"
                @click="confirmarCierreZ"
              >
                {{ t.closeZ.confirmBtn }}
              </button>
              <button type="button" class="btn-secondary" :disabled="procesando" @click="cancelar">
                {{ t.closeZ.cancelBtn }}
              </button>
            </div>
          </div>
        </template>

        <p v-if="mensajeOk" class="ok-text mt-16">{{ mensajeOk }}</p>
      </div>
    </div>

    <div class="card mt-16">
      <h3>{{ t.closeZ.historyTitle }}</h3>
      <p v-if="cierresZ.length === 0" class="muted">{{ t.closeZ.noHistory }}</p>
      <table v-else class="data-table">
        <thead>
          <tr>
            <th>{{ t.closeZ.colDay }}</th>
            <th>{{ t.closeZ.colNextDay }}</th>
            <th>{{ t.closeZ.colShifts }}</th>
            <th>{{ t.closeZ.colSales }}</th>
            <th>{{ t.closeZ.colDiff }}</th>
            <th>{{ t.closeZ.colOperator }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="z in cierresZ" :key="z.id">
            <td>{{ z.fecha_operativa }}</td>
            <td>{{ z.siguiente_fecha_operativa }}</td>
            <td>{{ z.turnos_cerrados }}</td>
            <td>S/ {{ z.total_ventas_soles.toFixed(2) }}</td>
            <td>S/ {{ z.diferencia_total.toFixed(2) }}</td>
            <td>{{ z.operador }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
