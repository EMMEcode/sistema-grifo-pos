import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  login: (pin: string) => ipcRenderer.invoke('login', pin),
  getCombustibles: () => ipcRenderer.invoke('get-combustibles'),
  getLados: () => ipcRenderer.invoke('get-lados'),
  registrarVenta: (venta: unknown) => ipcRenderer.invoke('registrar-venta', venta),
  getVentas: () => ipcRenderer.invoke('get-ventas'),
  consultarDNI: (dni: string) => ipcRenderer.invoke('consultar-dni', dni),
  consultarRUC: (ruc: string) => ipcRenderer.invoke('consultar-ruc', ruc),
  getContometros: () => ipcRenderer.invoke('get-contometros'),
  guardarContometro: (data: unknown) => ipcRenderer.invoke('guardar-contometro', data)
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
