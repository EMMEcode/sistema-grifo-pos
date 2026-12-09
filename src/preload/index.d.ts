import { ElectronAPI } from '@electron-toolkit/preload'

export interface PosBridgeAPI {
  login: (pin: string) => Promise<unknown>
  getCombustibles: () => Promise<unknown[]>
  getLados: () => Promise<unknown[]>
  registrarVenta: (venta: unknown) => Promise<unknown>
  getVentas: () => Promise<unknown[]>
  consultarDNI: (dni: string) => Promise<{ nombre?: string } | null>
  consultarRUC: (ruc: string) => Promise<{ nombre?: string } | null>
  getContometros: () => Promise<unknown[]>
  guardarContometro: (data: unknown) => Promise<unknown>
}

declare global {
  interface Window {
    electron?: ElectronAPI
    api?: PosBridgeAPI
  }
}
