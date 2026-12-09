<script setup lang="ts">
import { computed, ref } from 'vue'
import LoginView from './components/LoginView.vue'
import DespachoView from './components/DespachoView.vue'
import ContometrosView from './components/ContometrosView.vue'
import CierreTurnoView from './components/CierreTurnoView.vue'
import TicketModal from './components/TicketModal.vue'
import { useI18n } from './i18n/useI18n'
import { posService } from './services/posService'
import { Combustible, Contometro, Lado, Locale, Usuario, Venta, VistaActiva } from './types/pos'

const { locale, t, setLocale } = useI18n()

const usuarioActual = ref<Usuario | null>(null)
const vistaActiva = ref<VistaActiva>('despacho')
const combustibles = ref<Combustible[]>([])
const lados = ref<Lado[]>([])
const ventas = ref<Venta[]>([])
const contometros = ref<Contometro[]>([])
const ticketActual = ref<Venta | null>(null)

const platformMode = posService.getPlatformMode()
const platformLabel = computed<string>(() => {
  if (platformMode === 'desktop') return t.value.app.modeDesktop
  if (platformMode === 'firebase') return t.value.app.modeFirebase
  return t.value.app.modeWebLocal
})

const cargarDatos = async (): Promise<void> => {
  combustibles.value = await posService.getCombustibles()
  lados.value = await posService.getLados()
  ventas.value = await posService.getVentas()
  contometros.value = await posService.getContometros()
}

const onAuthenticated = async (usuario: Usuario): Promise<void> => {
  usuarioActual.value = usuario
  await cargarDatos()
}

const onVentaRegistrada = async (venta: Venta): Promise<void> => {
  await cargarDatos()
  ticketActual.value = venta
}

const onContometroGuardado = async (): Promise<void> => {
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
          :contometros="contometros"
          @contometro-guardado="onContometroGuardado"
        />

        <CierreTurnoView
          v-else
          :ventas="ventas"
          :contometros="contometros"
          @ver-ticket="abrirTicket"
          @recargar="cargarDatos"
        />
      </template>
    </main>

    <TicketModal :venta="ticketActual" @close="cerrarTicket" />
  </div>
</template>
