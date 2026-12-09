import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  initDB,
  autenticarUsuario,
  obtenerEstadoOperativo,
  listarCombustibles,
  listarLados,
  registrarVenta,
  listarVentas,
  listarContometros,
  guardarContometro,
  listarCierresTurno,
  ejecutarCierreTurno,
  listarCierresZ,
  ejecutarCierreZ,
  VentaPayload,
  ContometroPayload
} from './database/db'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1240,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.grifo.pos')
  initDB()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('login', (_, credenciales: { username: string; password: string }) =>
    autenticarUsuario(credenciales.username, credenciales.password)
  )
  ipcMain.handle('get-estado-operativo', () => obtenerEstadoOperativo())
  ipcMain.handle('get-combustibles', () => listarCombustibles())
  ipcMain.handle('get-lados', () => listarLados())
  ipcMain.handle('registrar-venta', (_, venta: VentaPayload) => registrarVenta(venta))
  ipcMain.handle('get-ventas', () => listarVentas())
  ipcMain.handle('get-contometros', () => listarContometros())
  ipcMain.handle('guardar-contometro', (_, data: ContometroPayload) => guardarContometro(data))
  ipcMain.handle('get-cierres-turno', () => listarCierresTurno())
  ipcMain.handle('cerrar-turno', (_, operador: string) => ejecutarCierreTurno(operador))
  ipcMain.handle('get-cierres-z', () => listarCierresZ())
  ipcMain.handle('cerrar-dia-z', (_, operador: string) => ejecutarCierreZ(operador))

  ipcMain.handle('consultar-dni', async (_, dni: string) => {
    if (!/^\d{8}$/.test(dni.trim())) return null
    try {
      const response = await fetch(`https://api.apis.net.pe/v1/dni?numero=${dni.trim()}`, {
        signal: AbortSignal.timeout(5000)
      })
      if (!response.ok) return null
      return await response.json()
    } catch {
      return null
    }
  })

  ipcMain.handle('consultar-ruc', async (_, ruc: string) => {
    if (!/^\d{11}$/.test(ruc.trim())) return null
    try {
      const response = await fetch(`https://api.apis.net.pe/v1/ruc?numero=${ruc.trim()}`, {
        signal: AbortSignal.timeout(5000)
      })
      if (!response.ok) return null
      return await response.json()
    } catch {
      return null
    }
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
