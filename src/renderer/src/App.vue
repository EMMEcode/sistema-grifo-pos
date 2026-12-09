<script setup lang="ts">
import { computed, ref } from 'vue'
import LoginView from './components/LoginView.vue'
import DespachoView from './components/DespachoView.vue'
import ContometrosView from './components/ContometrosView.vue'
import CierreTurnoView from './components/CierreTurnoView.vue'
import CierreZView from './components/CierreZView.vue'
import TicketModal from './components/TicketModal.vue'
import { useI18n } from './i18n/useI18n'
import { posService } from './services/posService'
import {
  CierreTurno,
  CierreZ,
  Combustible,
  Contometro,
  EstadoOperativo,
  Lado,
  Locale,
  Usuario,
  Venta,
  VistaActiva
} from './types/pos'

const { locale, t, setLocale } = useI18n()

const usuarioActual = ref<Usuario | null>(null)
const vistaActiva = ref<VistaActiva>('despacho')
const estadoOperativo = ref<EstadoOperativo>({
  fecha_operativa: new Date().toISOString().slice(0, 10),
  turno_actual: 1
})
const combustibles = ref<Combustible[]>([])
const lados = ref<Lado[]>([])
const ventas = ref<Venta[]>([])
const contometros = ref<Contometro[]>([])
const cierresTurno = ref<CierreTurno[]>([])
const cierresZ = ref<CierreZ[]>([])
const ticketActual = ref<Venta | null>(null)

const platformMode = posService.getPlatformMode()
const platformLabel = computed<string>(() => {
  if (platformMode === 'desktop') return t.value.app.modeDesktop
  if (platformMode === 'firebase') return t.value.app.modeFirebase
  return t.value.app.modeWebLocal
})

const ventasDiaActual = computed<Venta[]>(() =>
  ventas.value.filter((v) => v.fecha_operativa === estadoOperativo.value.fecha_operativa)
)

const ventasTurnoActual = computed<Venta[]>(() =>
  ventasDiaActual.value.filter((v) => v.turno_nro === estadoOperativo.value.turno_actual)
)

const contometrosDiaActual = computed<Contometro[]>(() =>
  contometros.value.filter((m) => m.fecha_operativa === estadoOperativo.value.fecha_operativa)
)

const contometrosTurnoActual = computed<Contometro[]>(() =>
  contometrosDiaActual.value.filter((m) => m.turno_nro === estadoOperativo.value.turno_actual)
)

const cierresTurnoDiaActual = computed<CierreTurno[]>(() =>
  cierresTurno.value.filter((c) => c.fecha_operativa === estadoOperativo.value.fecha_operativa)
)

const cargarDatos = async (): Promise<void> => {
  estadoOperativo.value = await posService.getEstadoOperativo()
  combustibles.value = await posService.getCombustibles()
  lados.value = await posService.getLados()
  ventas.value = await posService.getVentas()
  contometros.value = await posService.getContometros()
  cierresTurno.value = await posService.getCierresTurno()
  cierresZ.value = await posService.getCierresZ()
}

const onAuthenticated = async (usuario: Usuario): Promise<void> => {
  usuarioActual.value = usuario
  await cargarDatos()
}

const onVentaRegistrada = async (venta: Venta): Promise<void> => {
  await cargarDatos()
  ticketActual.value = venta
}

const onRecargar = async (): Promise<void> => {
  await cargarDatos()
}

const cambiarVista = (vista: VistaActiva): void => {
  vistaActiva.value = vista
}

const cambiarIdioma = (lang: Locale): void => {
  setLocale(lang)
}

const cerrarSesion = (): void => {
  usuarioActual.value = null
  ticketActual.value = null
  vistaActiva.value = 'despacho'
}

const abrirTicket = (venta: Venta): void => {
  ticketActual.value = venta
}

const cerrarTicket = (): void => {
  ticketActual.value = null
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar no-print">
      <div class="brand">
        <h1>{{ t.app.title }}</h1>
        <span class="env-pill">{{ platformLabel }}</span>
        <span v-if="usuarioActual" class="workday-pill">
          {{ t.app.workday }}: {{ estadoOperativo.fecha_operativa }} | {{ t.app.shift }} #{{
            estadoOperativo.turno_actual
          }}
        </span>
      </div>

      <div class="topbar-right">
        <div class="lang-switch">
          <button
            type="button"
            class="lang-btn"
            :class="{ active: locale === 'es' }"
            @click="cambiarIdioma('es')"
          >
            ES
          </button>
          <button
            type="button"
            class="lang-btn"
            :class="{ active: locale === 'en' }"
            @click="cambiarIdioma('en')"
          >
            EN
          </button>
        </div>

        <template v-if="usuarioActual">
          <span class="user-tag">{{ t.app.operator }}: {{ usuarioActual.nombre }}</span>
          <button type="button" class="btn-secondary" @click="cerrarSesion">
            {{ t.app.logout }}
          </button>
        </template>
      </div>
    </header>

    <main class="main-content no-print">
      <LoginView v-if="!usuarioActual" @authenticated="onAuthenticated" />

      <template v-else>
        <nav class="nav-tabs">
          <button
            type="button"
            class="tab-btn"
            :class="{ active: vistaActiva === 'despacho' }"
            @click="cambiarVista('despacho')"
          >
            {{ t.app.navDispatch }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: vistaActiva === 'contometros' }"
            @click="cambiarVista('contometros')"
          >
            {{ t.app.navMeters }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: vistaActiva === 'cierre' }"
            @click="cambiarVista('cierre')"
          >
            {{ t.app.navShiftClose }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: vistaActiva === 'cierre-z' }"
            @click="cambiarVista('cierre-z')"
          >
            {{ t.app.navDayCloseZ }}
          </button>
        </nav>

        <DespachoView
          v-if="vistaActiva === 'despacho'"
          :combustibles="combustibles"
          :lados="lados"
          @venta-registrada="onVentaRegistrada"
        />

        <ContometrosView
          v-else-if="vistaActiva === 'contometros'"
          :lados="lados"
          :combustibles="combustibles"
          :contometros="contometrosTurnoActual"
          @contometro-guardado="onRecargar"
        />

        <CierreTurnoView
          v-else-if="vistaActiva === 'cierre'"
          :estado="estadoOperativo"
          :ventas="ventasTurnoActual"
          :contometros="contometrosTurnoActual"
          :cierres-turno="cierresTurnoDiaActual"
          :operador-nombre="usuarioActual.nombre"
          @ver-ticket="abrirTicket"
          @recargar="onRecargar"
          @turno-cerrado="onRecargar"
        />

        <CierreZView
          v-else
          :estado="estadoOperativo"
          :ventas-dia="ventasDiaActual"
          :contometros-dia="contometrosDiaActual"
          :cierres-turno-dia="cierresTurnoDiaActual"
          :cierres-z="cierresZ"
          :usuario-actual="usuarioActual"
          @dia-cerrado="onRecargar"
        />
      </template>
    </main>

    <TicketModal :venta="ticketActual" @close="cerrarTicket" />
  </div>
</template>
