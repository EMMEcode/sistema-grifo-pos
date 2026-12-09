import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  login: (credenciales: { username: string; password: string }) =>
    ipcRenderer.invoke('login', credenciales),
  getEstadoOperativo: () => ipcRenderer.invoke('get-estado-operativo'),
  getCombustibles: () => ipcRenderer.invoke('get-combustibles'),
  getLados: () => ipcRenderer.invoke('get-lados'),
  registrarVenta: (venta: unknown) => ipcRenderer.invoke('registrar-venta', venta),
  getVentas: () => ipcRenderer.invoke('get-ventas'),
  consultarDNI: (dni: string) => ipcRenderer.invoke('consultar-dni', dni),
  consultarRUC: (ruc: string) => ipcRenderer.invoke('consultar-ruc', ruc),
  getContometros: () => ipcRenderer.invoke('get-contometros'),
  guardarContometro: (data: unknown) => ipcRenderer.invoke('guardar-contometro', data),
  getCierresTurno: () => ipcRenderer.invoke('get-cierres-turno'),
  cerrarTurno: (operador: string) => ipcRenderer.invoke('cerrar-turno', operador),
  getCierresZ: () => ipcRenderer.invoke('get-cierres-z'),
  cerrarDiaZ: (operador: string) => ipcRenderer.invoke('cerrar-dia-z', operador)
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
