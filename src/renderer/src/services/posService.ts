import { collection, doc, getDoc, getDocs, orderBy, query, setDoc } from 'firebase/firestore'
import { firestoreDb, isFirebaseConfigured } from './firebaseConfig'
import {
  CierreTurno,
  CierreZ,
  Combustible,
  Contometro,
  ContometroInput,
  EstadoOperativo,
  Lado,
  PlatformMode,
  Usuario,
  Venta,
  VentaInput
} from '../types/pos'

const WEB_KEYS = {
  estado: 'grifo_web_estado_operativo',
  combustibles: 'grifo_web_combustibles',
  ventas: 'grifo_web_ventas',
  contometros: 'grifo_web_contometros',
  cierresTurno: 'grifo_web_cierres_turno',
  cierresZ: 'grifo_web_cierres_z',
  colaSync: 'grifo_sync_pendientes'
}

interface CredencialLocal extends Usuario {
  password: string
}

interface ApiDocumentoResponse {
  nombre?: string
  razonSocial?: string
  nombres?: string
  apellidoPaterno?: string
  apellidoMaterno?: string
}

type TareaSync =
  | { tipo: 'venta'; venta: Venta; combustibles: Combustible[] }
  | { tipo: 'contometro'; contometro: Contometro }
  | { tipo: 'cierre_turno'; cierre: CierreTurno; estado: EstadoOperativo }
  | { tipo: 'cierre_z'; cierre: CierreZ; estado: EstadoOperativo }

const DEFAULT_USERS: CredencialLocal[] = [
  { id: 1, username: 'admin', password: 'admin123', nombre: 'Administrador Turno', rol: 'ADMIN' },
  { id: 2, username: 'operador', password: 'grifo123', nombre: 'Operador Isla 1', rol: 'GRIFERO' }
]

const DEFAULT_LADOS: Lado[] = [
  { id: 1, nombre: 'Lado 1 - Isla A', estado: 'ACTIVO' },
  { id: 2, nombre: 'Lado 2 - Isla A', estado: 'ACTIVO' }
]

const DEFAULT_COMBUSTIBLES: Combustible[] = [
  { id: 1, nombre: 'Gasohol Regular', precio_galon: 15.8, stock_galones: 3500 },
  { id: 2, nombre: 'Gasohol Premium', precio_galon: 17.4, stock_galones: 2800 },
  { id: 3, nombre: 'Diésel DB5 S-50', precio_galon: 16.2, stock_galones: 4200 }
]

async function hashTexto(texto: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return texto
}

function obtenerFechaHoyLocal(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function sumarUnDia(fechaIso: string): string {
  const [year, month, day] = fechaIso.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  const y = next.getUTCFullYear()
  const m = String(next.getUTCMonth() + 1).padStart(2, '0')
  const d = String(next.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function defaultEstado(): EstadoOperativo {
  return { fecha_operativa: obtenerFechaHoyLocal(), turno_actual: 1 }
}

function isElectronEnv(): boolean {
  return typeof window !== 'undefined' && typeof window.api !== 'undefined'
}

function loadLocal<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key)
  if (!raw) {
    localStorage.setItem(key, JSON.stringify(fallback))
    return structuredClone(fallback)
  }
  try {
    return JSON.parse(raw) as T
  } catch {
    return structuredClone(fallback)
  }
}

function saveLocal<T>(key: string, data: T): void {
  localStorage.setItem(key, JSON.stringify(data))
}

function encolarPendiente(tarea: TareaSync): void {
  const cola = loadLocal<TareaSync[]>(WEB_KEYS.colaSync, [])
  cola.push(tarea)
  saveLocal(WEB_KEYS.colaSync, cola)
}

async function ejecutarTareaFirestore(tarea: TareaSync): Promise<void> {
  if (!firestoreDb) throw new Error('Firestore no configurado')

  if (tarea.tipo === 'venta') {
    await setDoc(doc(firestoreDb, 'ventas', String(tarea.venta.id)), tarea.venta)
    const combActualizado = tarea.combustibles.find((c) => c.id === tarea.venta.combustible_id)
    if (combActualizado) {
      await setDoc(doc(firestoreDb, 'combustibles', String(combActualizado.id)), combActualizado)
    }
    return
  }

  if (tarea.tipo === 'contometro') {
    await setDoc(doc(firestoreDb, 'contometros', String(tarea.contometro.id)), tarea.contometro)
    return
  }

  if (tarea.tipo === 'cierre_turno') {
    await setDoc(doc(firestoreDb, 'cierres_turno', String(tarea.cierre.id)), tarea.cierre)
    await setDoc(doc(firestoreDb, 'configuracion', 'estado_operativo'), tarea.estado)
    return
  }

  await setDoc(doc(firestoreDb, 'cierres_z', String(tarea.cierre.id)), tarea.cierre)
  await setDoc(doc(firestoreDb, 'configuracion', 'estado_operativo'), tarea.estado)
}

async function sincronizarOEncolar(tarea: TareaSync): Promise<void> {
  if (!firestoreDb) return
  try {
    await ejecutarTareaFirestore(tarea)
  } catch {
    encolarPendiente(tarea)
  }
}

async function procesarColaPendiente(): Promise<number> {
  if (!firestoreDb) return 0
  const cola = loadLocal<TareaSync[]>(WEB_KEYS.colaSync, [])
  if (cola.length === 0) return 0

  const restantes: TareaSync[] = []
  let sincronizadas = 0

  for (const tarea of cola) {
    try {
      await ejecutarTareaFirestore(tarea)
      sincronizadas += 1
    } catch {
      restantes.push(tarea)
    }
  }

  saveLocal(WEB_KEYS.colaSync, restantes)
  return sincronizadas
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void procesarColaPendiente()
  })
}

function extraerNombreApi(data: ApiDocumentoResponse | null): string | null {
  if (!data) return null
  if (data.nombre && data.nombre.trim()) return data.nombre.trim()
  if (data.razonSocial && data.razonSocial.trim()) return data.razonSocial.trim()
  const completo = [data.nombres, data.apellidoPaterno, data.apellidoMaterno]
    .filter(Boolean)
    .join(' ')
    .trim()
  return completo || null
}

async function buscarClienteEnCache(numero: string): Promise<string | null> {
  if (!firestoreDb) return null
  try {
    const snap = await getDoc(doc(firestoreDb, 'clientes', numero))
    if (snap.exists()) {
      const data = snap.data() as { nombre?: string }
      return data.nombre ?? null
    }
  } catch {
    return null
  }
  return null
}

async function guardarClienteEnCache(
  tipo: 'DNI' | 'RUC',
  numero: string,
  nombre: string
): Promise<void> {
  if (!firestoreDb || !numero || numero === '-' || !nombre) return
  try {
    await setDoc(doc(firestoreDb, 'clientes', numero), { tipo, numero, nombre })
  } catch {
    // Si no hay red no bloquea la venta
  }
}

async function consultarApiWeb(tipo: 'DNI' | 'RUC', numero: string): Promise<string | null> {
  const targetUrl =
    tipo === 'DNI'
      ? `https://api.apis.net.pe/v1/dni?numero=${numero}`
      : `https://api.apis.net.pe/v1/ruc?numero=${numero}`

  const endpoints = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`
  ]

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) continue
      const data = (await res.json()) as ApiDocumentoResponse
      const nombre = extraerNombreApi(data)
      if (nombre) return nombre
    } catch {
      continue
    }
  }
  return null
}

async function ensureFirestoreSeed(): Promise<Combustible[]> {
  if (!firestoreDb) return DEFAULT_COMBUSTIBLES
  const snap = await getDocs(collection(firestoreDb, 'combustibles'))
  if (snap.empty) {
    for (const item of DEFAULT_COMBUSTIBLES) {
      await setDoc(doc(firestoreDb, 'combustibles', String(item.id)), item)
    }
    for (const lado of DEFAULT_LADOS) {
      await setDoc(doc(firestoreDb, 'lados', String(lado.id)), lado)
    }
    return structuredClone(DEFAULT_COMBUSTIBLES)
  }
  return snap.docs.map((d) => d.data() as Combustible).sort((a, b) => a.id - b.id)
}

export const posService = {
  getPlatformMode(): PlatformMode {
    if (isElectronEnv()) return 'desktop'
    return isFirebaseConfigured && firestoreDb ? 'firebase' : 'web-local'
  },

  async sincronizarPendientes(): Promise<number> {
    return await procesarColaPendiente()
  },

  async login(username: string, password: string): Promise<Usuario | null> {
    if (isElectronEnv() && window.api) {
      return (await window.api.login({ username, password })) as Usuario | null
    }

    const cleanUser = username.trim().toLowerCase()
    const match = DEFAULT_USERS.find((u) => u.username.toLowerCase() === cleanUser)
    if (!match) return null

    const [inputHash, expectedHash] = await Promise.all([
      hashTexto(password),
      hashTexto(match.password)
    ])
    if (inputHash !== expectedHash) return null

    return {
      id: match.id,
      username: match.username,
      nombre: match.nombre,
      rol: match.rol
    }
  },

  async getEstadoOperativo(): Promise<EstadoOperativo> {
    if (isElectronEnv() && window.api) {
      void procesarColaPendiente()
      return (await window.api.getEstadoOperativo()) as EstadoOperativo
    }
    if (firestoreDb) {
      try {
        const ref = doc(firestoreDb, 'configuracion', 'estado_operativo')
        const snap = await getDoc(ref)
        if (snap.exists()) {
          return snap.data() as EstadoOperativo
        }
        const inicial = defaultEstado()
        await setDoc(ref, inicial)
        return inicial
      } catch {
        return loadLocal<EstadoOperativo>(WEB_KEYS.estado, defaultEstado())
      }
    }
    return loadLocal<EstadoOperativo>(WEB_KEYS.estado, defaultEstado())
  },

  async getCombustibles(): Promise<Combustible[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getCombustibles()) as Combustible[]
    }
    if (firestoreDb) {
      try {
        return await ensureFirestoreSeed()
      } catch {
        return loadLocal<Combustible[]>(WEB_KEYS.combustibles, DEFAULT_COMBUSTIBLES)
      }
    }
    return loadLocal<Combustible[]>(WEB_KEYS.combustibles, DEFAULT_COMBUSTIBLES)
  },

  async getLados(): Promise<Lado[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getLados()) as Lado[]
    }
    if (firestoreDb) {
      try {
        const snap = await getDocs(collection(firestoreDb, 'lados'))
        if (!snap.empty) {
          return snap.docs.map((d) => d.data() as Lado).sort((a, b) => a.id - b.id)
        }
      } catch {
        return DEFAULT_LADOS
      }
    }
    return DEFAULT_LADOS
  },

  async registrarVenta(payload: VentaInput): Promise<Venta> {
    const cleanPayload: VentaInput = { ...payload }

    if (
      (cleanPayload.tipo_doc === 'DNI' || cleanPayload.tipo_doc === 'RUC') &&
      cleanPayload.nro_doc !== '-' &&
      cleanPayload.cliente_nombre &&
      cleanPayload.cliente_nombre !== 'CLIENTES VARIOS' &&
      cleanPayload.cliente_nombre !== 'WALK-IN CUSTOMER'
    ) {
      void guardarClienteEnCache(
        cleanPayload.tipo_doc,
        cleanPayload.nro_doc,
        cleanPayload.cliente_nombre
      )
    }

    if (isElectronEnv() && window.api) {
      const ventaLocal = (await window.api.registrarVenta(cleanPayload)) as Venta
      const combustiblesActualizados = (await window.api.getCombustibles()) as Combustible[]
      void sincronizarOEncolar({
        tipo: 'venta',
        venta: ventaLocal,
        combustibles: combustiblesActualizados
      })
      return ventaLocal
    }

    const estado = await this.getEstadoOperativo()
    const combustibles = await this.getCombustibles()
    const lados = await this.getLados()
    const comb = combustibles.find((c) => c.id === cleanPayload.combustible_id)
    const lado = lados.find((l) => l.id === cleanPayload.lado_id)

    if (comb) {
      comb.stock_galones = Math.max(
        0,
        Number((comb.stock_galones - cleanPayload.galones).toFixed(3))
      )
    }

    const nuevaVenta: Venta = {
      ...cleanPayload,
      id: Date.now(),
      fecha: new Date().toLocaleString('es-PE'),
      fecha_operativa: estado.fecha_operativa,
      turno_nro: estado.turno_actual,
      combustible_nombre: comb?.nombre ?? 'Combustible',
      lado_nombre: lado?.nombre ?? 'Lado 1'
    }

    if (firestoreDb) {
      await setDoc(doc(firestoreDb, 'ventas', String(nuevaVenta.id)), nuevaVenta)
      if (comb) {
        await setDoc(doc(firestoreDb, 'combustibles', String(comb.id)), comb)
      }
      return nuevaVenta
    }

    const ventas = loadLocal<Venta[]>(WEB_KEYS.ventas, [])
    ventas.unshift(nuevaVenta)
    saveLocal(WEB_KEYS.ventas, ventas)
    saveLocal(WEB_KEYS.combustibles, combustibles)
    return nuevaVenta
  },

  async getVentas(): Promise<Venta[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getVentas()) as Venta[]
    }
    if (firestoreDb) {
      try {
        const q = query(collection(firestoreDb, 'ventas'), orderBy('id', 'desc'))
        const snap = await getDocs(q)
        return snap.docs.map((d) => d.data() as Venta)
      } catch {
        return loadLocal<Venta[]>(WEB_KEYS.ventas, [])
      }
    }
    return loadLocal<Venta[]>(WEB_KEYS.ventas, [])
  },

  async getContometros(): Promise<Contometro[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getContometros()) as Contometro[]
    }
    if (firestoreDb) {
      try {
        const q = query(collection(firestoreDb, 'contometros'), orderBy('id', 'desc'))
        const snap = await getDocs(q)
        return snap.docs.map((d) => d.data() as Contometro)
      } catch {
        return loadLocal<Contometro[]>(WEB_KEYS.contometros, [])
      }
    }
    return loadLocal<Contometro[]>(WEB_KEYS.contometros, [])
  },

  async guardarContometro(payload: ContometroInput): Promise<Contometro> {
    const cleanPayload: ContometroInput = { ...payload }

    if (isElectronEnv() && window.api) {
      const registroLocal = (await window.api.guardarContometro(cleanPayload)) as Contometro
      void sincronizarOEncolar({ tipo: 'contometro', contometro: registroLocal })
      return registroLocal
    }

    const estado = await this.getEstadoOperativo()
    const combustibles = await this.getCombustibles()
    const lados = await this.getLados()
    const comb = combustibles.find((c) => c.id === cleanPayload.combustible_id)
    const lado = lados.find((l) => l.id === cleanPayload.lado_id)

    const nuevo: Contometro = {
      ...cleanPayload,
      id: Date.now(),
      galones_despachados: Number(
        (cleanPayload.lectura_final - cleanPayload.lectura_inicial).toFixed(3)
      ),
      fecha: new Date().toLocaleString('es-PE'),
      fecha_operativa: estado.fecha_operativa,
      turno_nro: estado.turno_actual,
      lado_nombre: lado?.nombre ?? 'Lado 1',
      combustible_nombre: comb?.nombre ?? 'Combustible',
      precio_galon: comb?.precio_galon ?? 0
    }

    if (firestoreDb) {
      await setDoc(doc(firestoreDb, 'contometros', String(nuevo.id)), nuevo)
      return nuevo
    }

    const contometros = loadLocal<Contometro[]>(WEB_KEYS.contometros, [])
    contometros.unshift(nuevo)
    saveLocal(WEB_KEYS.contometros, contometros)
    return nuevo
  },

  async getCierresTurno(): Promise<CierreTurno[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getCierresTurno()) as CierreTurno[]
    }
    if (firestoreDb) {
      try {
        const q = query(collection(firestoreDb, 'cierres_turno'), orderBy('id', 'desc'))
        const snap = await getDocs(q)
        return snap.docs.map((d) => d.data() as CierreTurno)
      } catch {
        return loadLocal<CierreTurno[]>(WEB_KEYS.cierresTurno, [])
      }
    }
    return loadLocal<CierreTurno[]>(WEB_KEYS.cierresTurno, [])
  },

  async cerrarTurno(operador: string): Promise<{ cierre: CierreTurno; estado: EstadoOperativo }> {
    if (isElectronEnv() && window.api) {
      const resultado = (await window.api.cerrarTurno(operador)) as {
        cierre: CierreTurno
        estado: EstadoOperativo
      }
      void sincronizarOEncolar({
        tipo: 'cierre_turno',
        cierre: resultado.cierre,
        estado: resultado.estado
      })
      return resultado
    }

    const estado = await this.getEstadoOperativo()
    const ventas = await this.getVentas()
    const contometros = await this.getContometros()

    const ventasTurno = ventas.filter(
      (v) => v.fecha_operativa === estado.fecha_operativa && v.turno_nro === estado.turno_actual
    )
    const contTurno = contometros.filter(
      (m) => m.fecha_operativa === estado.fecha_operativa && m.turno_nro === estado.turno_actual
    )

    const totalVentasSoles = Number(
      ventasTurno.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2)
    )
    const totalGalonesPos = Number(ventasTurno.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
    const totalGalonesCont = Number(
      contTurno.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3)
    )
    const valorizadoCont = Number(
      contTurno.reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0).toFixed(2)
    )

    const cierre: CierreTurno = {
      id: Date.now(),
      fecha_operativa: estado.fecha_operativa,
      turno_nro: estado.turno_actual,
      operador,
      total_ventas_soles: totalVentasSoles,
      total_galones_pos: totalGalonesPos,
      total_galones_contometros: totalGalonesCont,
      valorizado_contometros: valorizadoCont,
      diferencia_caja: Number((totalVentasSoles - valorizadoCont).toFixed(2)),
      efectivo: Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'EFECTIVO')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      tarjeta: Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'TARJETA')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      yape_plin: Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'YAPE_PLIN')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      cantidad_ventas: ventasTurno.length,
      fecha_cierre: new Date().toLocaleString('es-PE')
    }

    const nuevoEstado: EstadoOperativo = {
      fecha_operativa: estado.fecha_operativa,
      turno_actual: estado.turno_actual + 1
    }

    if (firestoreDb) {
      await setDoc(doc(firestoreDb, 'cierres_turno', String(cierre.id)), cierre)
      await setDoc(doc(firestoreDb, 'configuracion', 'estado_operativo'), nuevoEstado)
      return { cierre, estado: nuevoEstado }
    }

    const lista = loadLocal<CierreTurno[]>(WEB_KEYS.cierresTurno, [])
    lista.unshift(cierre)
    saveLocal(WEB_KEYS.cierresTurno, lista)
    saveLocal(WEB_KEYS.estado, nuevoEstado)
    return { cierre, estado: nuevoEstado }
  },

  async getCierresZ(): Promise<CierreZ[]> {
    if (isElectronEnv() && window.api) {
      return (await window.api.getCierresZ()) as CierreZ[]
    }
    if (firestoreDb) {
      try {
        const q = query(collection(firestoreDb, 'cierres_z'), orderBy('id', 'desc'))
        const snap = await getDocs(q)
        return snap.docs.map((d) => d.data() as CierreZ)
      } catch {
        return loadLocal<CierreZ[]>(WEB_KEYS.cierresZ, [])
      }
    }
    return loadLocal<CierreZ[]>(WEB_KEYS.cierresZ, [])
  },

  async cerrarDiaZ(operador: string): Promise<{ cierre: CierreZ; estado: EstadoOperativo }> {
    if (isElectronEnv() && window.api) {
      const resultado = (await window.api.cerrarDiaZ(operador)) as {
        cierre: CierreZ
        estado: EstadoOperativo
      }
      void sincronizarOEncolar({
        tipo: 'cierre_z',
        cierre: resultado.cierre,
        estado: resultado.estado
      })
      return resultado
    }

    const estado = await this.getEstadoOperativo()
    const ventas = await this.getVentas()
    const contometros = await this.getContometros()
    const cierresTurno = await this.getCierresTurno()

    const ventasDia = ventas.filter((v) => v.fecha_operativa === estado.fecha_operativa)
    const contDia = contometros.filter((m) => m.fecha_operativa === estado.fecha_operativa)
    const cierresDia = cierresTurno.filter((c) => c.fecha_operativa === estado.fecha_operativa)

    const totalVentasSoles = Number(ventasDia.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2))
    const totalGalonesPos = Number(ventasDia.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
    const totalGalonesCont = Number(
      contDia.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3)
    )
    const valorizadoCont = Number(
      contDia.reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0).toFixed(2)
    )
    const siguienteFecha = sumarUnDia(estado.fecha_operativa)

    const cierre: CierreZ = {
      id: Date.now(),
      fecha_operativa: estado.fecha_operativa,
      siguiente_fecha_operativa: siguienteFecha,
      operador,
      turnos_cerrados: cierresDia.length,
      total_ventas_soles: totalVentasSoles,
      total_galones_pos: totalGalonesPos,
      total_galones_contometros: totalGalonesCont,
      valorizado_contometros: valorizadoCont,
      diferencia_total: Number((totalVentasSoles - valorizadoCont).toFixed(2)),
      efectivo: Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'EFECTIVO')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      tarjeta: Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'TARJETA')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      yape_plin: Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'YAPE_PLIN')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      ),
      cantidad_ventas: ventasDia.length,
      fecha_cierre: new Date().toLocaleString('es-PE')
    }

    const nuevoEstado: EstadoOperativo = {
      fecha_operativa: siguienteFecha,
      turno_actual: 1
    }

    if (firestoreDb) {
      await setDoc(doc(firestoreDb, 'cierres_z', String(cierre.id)), cierre)
      await setDoc(doc(firestoreDb, 'configuracion', 'estado_operativo'), nuevoEstado)
      return { cierre, estado: nuevoEstado }
    }

    const lista = loadLocal<CierreZ[]>(WEB_KEYS.cierresZ, [])
    lista.unshift(cierre)
    saveLocal(WEB_KEYS.cierresZ, lista)
    saveLocal(WEB_KEYS.estado, nuevoEstado)
    return { cierre, estado: nuevoEstado }
  },

  async consultarDocumento(tipo: 'DNI' | 'RUC', numero: string): Promise<string | null> {
    const cleanNum = numero.trim()
    const formatoValido = tipo === 'DNI' ? /^\d{8}$/.test(cleanNum) : /^\d{11}$/.test(cleanNum)
    if (!formatoValido) return null

    if (isElectronEnv() && window.api) {
      const res = (
        tipo === 'DNI'
          ? await window.api.consultarDNI(cleanNum)
          : await window.api.consultarRUC(cleanNum)
      ) as ApiDocumentoResponse | null
      const nombre = extraerNombreApi(res)
      if (nombre) void guardarClienteEnCache(tipo, cleanNum, nombre)
      return nombre
    }

    const cacheado = await buscarClienteEnCache(cleanNum)
    if (cacheado) return cacheado

    const nombreApi = await consultarApiWeb(tipo, cleanNum)
    if (nombreApi) {
      void guardarClienteEnCache(tipo, cleanNum, nombreApi)
      return nombreApi
    }

    return null
  }
}
