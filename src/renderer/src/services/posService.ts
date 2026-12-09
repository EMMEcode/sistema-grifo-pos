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
  cierresZ: 'grifo_web_cierres_z'
}

interface CredencialLocal extends Usuario {
  password: string
}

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

async function syncVentaToFirestore(venta: Venta, combustibles: Combustible[]): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'ventas', String(venta.id)), venta)
    const combActualizado = combustibles.find((c) => c.id === venta.combustible_id)
    if (combActualizado) {
      await setDoc(doc(firestoreDb, 'combustibles', String(combActualizado.id)), combActualizado)
    }
  } catch {
    // Modo offline-first en escritorio
  }
}

async function syncContometroToFirestore(contometro: Contometro): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'contometros', String(contometro.id)), contometro)
  } catch {
    // Modo offline-first en escritorio
  }
}

async function syncEstadoToFirestore(estado: EstadoOperativo): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'configuracion', 'estado_operativo'), estado)
  } catch {
    // Modo offline-first en escritorio
  }
}

async function syncCierreTurnoToFirestore(
  cierre: CierreTurno,
  estado: EstadoOperativo
): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'cierres_turno', String(cierre.id)), cierre)
    await syncEstadoToFirestore(estado)
  } catch {
    // Modo offline-first en escritorio
  }
}

async function syncCierreZToFirestore(cierre: CierreZ, estado: EstadoOperativo): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'cierres_z', String(cierre.id)), cierre)
    await syncEstadoToFirestore(estado)
  } catch {
    // Modo offline-first en escritorio
  }
}

export const posService = {
  getPlatformMode(): PlatformMode {
    if (isElectronEnv()) return 'desktop'
    return isFirebaseConfigured && firestoreDb ? 'firebase' : 'web-local'
  },

  async login(username: string, password: string): Promise<Usuario | null> {
    if (isElectronEnv() && window.api) {
      return (await window.api.login({ username, password })) as Usuario | null
    }
    const cleanUser = username.trim().toLowerCase()
    const match = DEFAULT_USERS.find(
      (u) => u.username.toLowerCase() === cleanUser && u.password === password
    )
    if (!match) return null
    return {
      id: match.id,
      username: match.username,
      nombre: match.nombre,
      rol: match.rol
    }
  },

  async getEstadoOperativo(): Promise<EstadoOperativo> {
    if (isElectronEnv() && window.api) {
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

    if (isElectronEnv() && window.api) {
      const ventaLocal = (await window.api.registrarVenta(cleanPayload)) as Venta
      const combustiblesActualizados = (await window.api.getCombustibles()) as Combustible[]
      void syncVentaToFirestore(ventaLocal, combustiblesActualizados)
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
      void syncContometroToFirestore(registroLocal)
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
      void syncCierreTurnoToFirestore(resultado.cierre, resultado.estado)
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
      void syncCierreZToFirestore(resultado.cierre, resultado.estado)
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
    if (isElectronEnv() && window.api) {
      const res =
        tipo === 'DNI'
          ? await window.api.consultarDNI(numero)
          : await window.api.consultarRUC(numero)
      return res?.nombre ?? null
    }

    try {
      const endpoint =
        tipo === 'DNI'
          ? `https://api.apis.net.pe/v1/dni?numero=${numero}`
          : `https://api.apis.net.pe/v1/ruc?numero=${numero}`
      const res = await fetch(endpoint)
      if (!res.ok) return null
      const data = (await res.json()) as { nombre?: string }
      return data.nombre ?? null
    } catch {
      return null
    }
  }
}
