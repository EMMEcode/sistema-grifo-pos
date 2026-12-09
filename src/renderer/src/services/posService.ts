import { collection, doc, getDocs, orderBy, query, setDoc } from 'firebase/firestore'
import { firestoreDb, isFirebaseConfigured } from './firebaseConfig'
import {
  Combustible,
  Contometro,
  ContometroInput,
  Lado,
  PlatformMode,
  Usuario,
  Venta,
  VentaInput
} from '../types/pos'

const WEB_KEYS = {
  combustibles: 'grifo_web_combustibles',
  ventas: 'grifo_web_ventas',
  contometros: 'grifo_web_contometros'
}

const DEFAULT_USERS: Usuario[] = [
  { id: 1, nombre: 'Administrador Turno', pin: '1234', rol: 'ADMIN' },
  { id: 2, nombre: 'Operador Isla 1', pin: '0000', rol: 'GRIFERO' }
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
    // Si no hay conexión en escritorio, SQLite mantiene el registro seguro sin detener el turno
  }
}

async function syncContometroToFirestore(contometro: Contometro): Promise<void> {
  if (!firestoreDb) return
  try {
    await setDoc(doc(firestoreDb, 'contometros', String(contometro.id)), contometro)
  } catch {
    // Operación offline-first en escritorio
  }
}

export const posService = {
  getPlatformMode(): PlatformMode {
    if (isElectronEnv()) return 'desktop'
    return isFirebaseConfigured && firestoreDb ? 'firebase' : 'web-local'
  },

  async login(pin: string): Promise<Usuario | null> {
    if (isElectronEnv() && window.api) {
      return (await window.api.login(pin)) as Usuario | null
    }
    return DEFAULT_USERS.find((u) => u.pin === pin) ?? null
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
