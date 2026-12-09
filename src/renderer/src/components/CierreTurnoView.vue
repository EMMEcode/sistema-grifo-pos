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

