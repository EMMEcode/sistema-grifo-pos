import Database from 'better-sqlite3'
import { app } from 'electron'
import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'

export interface UsuarioRow {
  id: number
  nombre: string
  pin: string
  rol: string
}

export interface CombustibleRow {
  id: number
  nombre: string
  precio_galon: number
  stock_galones: number
}

export interface LadoRow {
  id: number
  nombre: string
  estado: string
}

export interface VentaPayload {
  lado_id: number
  combustible_id: number
  tipo_comprobante: 'BOLETA' | 'FACTURA'
  tipo_doc: 'DNI' | 'RUC' | 'SIN_DOC'
  nro_doc: string
  cliente_nombre: string
  monto_soles: number
  galones: number
  precio_unitario: number
  metodo_pago: 'EFECTIVO' | 'TARJETA' | 'YAPE_PLIN'
}

export interface VentaRow extends VentaPayload {
  id: number
  fecha: string
  combustible_nombre: string
  lado_nombre: string
}

export interface ContometroPayload {
  lado_id: number
  combustible_id: number
  lectura_inicial: number
  lectura_final: number
}

export interface ContometroRow extends ContometroPayload {
  id: number
  galones_despachados: number
  fecha: string
  lado_nombre: string
  combustible_nombre: string
  precio_galon: number
}

let db: Database.Database

function resolveDbPath(): string {
  const customDir = 'D:\\Grifo-POS\\base_datos'
  try {
    if (!existsSync(customDir)) {
      mkdirSync(customDir, { recursive: true })
    }
    return join(customDir, 'grifo.db')
  } catch {
    const fallbackDir = app.getPath('userData')
    if (!existsSync(fallbackDir)) {
      mkdirSync(fallbackDir, { recursive: true })
    }
    return join(fallbackDir, 'grifo.db')
  }
}

export function initDB(): void {
  db = new Database(resolveDbPath())
  db.pragma('journal_mode = WAL')

  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      pin TEXT UNIQUE NOT NULL,
      rol TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      estado TEXT DEFAULT 'ACTIVO'
    );

    CREATE TABLE IF NOT EXISTS combustibles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      precio_galon REAL NOT NULL,
      stock_galones REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lado_id INTEGER NOT NULL,
      combustible_id INTEGER NOT NULL,
      tipo_comprobante TEXT NOT NULL,
      tipo_doc TEXT NOT NULL,
      nro_doc TEXT,
      cliente_nombre TEXT,
      monto_soles REAL NOT NULL,
      galones REAL NOT NULL,
      precio_unitario REAL NOT NULL,
      metodo_pago TEXT NOT NULL,
      fecha TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS contometros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lado_id INTEGER NOT NULL,
      combustible_id INTEGER NOT NULL,
      lectura_inicial REAL NOT NULL,
      lectura_final REAL NOT NULL,
      galones_despachados REAL NOT NULL,
      fecha TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `)

  const countUsers = db.prepare('SELECT COUNT(*) as total FROM usuarios').get() as {
    total: number
  }
  if (countUsers.total === 0) {
    const insertUser = db.prepare('INSERT INTO usuarios (nombre, pin, rol) VALUES (?, ?, ?)')
    insertUser.run('Administrador Turno', '1234', 'ADMIN')
    insertUser.run('Operador Isla 1', '0000', 'GRIFERO')
  }

  const countLados = db.prepare('SELECT COUNT(*) as total FROM lados').get() as { total: number }
  if (countLados.total === 0) {
    const insertLado = db.prepare('INSERT INTO lados (nombre, estado) VALUES (?, ?)')
    insertLado.run('Lado 1 - Isla A', 'ACTIVO')
    insertLado.run('Lado 2 - Isla A', 'ACTIVO')
  }

  const countComb = db.prepare('SELECT COUNT(*) as total FROM combustibles').get() as {
    total: number
  }
  if (countComb.total === 0) {
    const insertComb = db.prepare(
      'INSERT INTO combustibles (nombre, precio_galon, stock_galones) VALUES (?, ?, ?)'
    )
    insertComb.run('Gasohol Regular', 15.8, 3500)
    insertComb.run('Gasohol Premium', 17.4, 2800)
    insertComb.run('Diésel DB5 S-50', 16.2, 4200)
  }
}

export function autenticarPorPin(pin: string): UsuarioRow | null {
  const row = db.prepare('SELECT id, nombre, pin, rol FROM usuarios WHERE pin = ?').get(pin) as
    UsuarioRow | undefined
  return row ?? null
}

export function listarCombustibles(): CombustibleRow[] {
  return db
    .prepare('SELECT id, nombre, precio_galon, stock_galones FROM combustibles ORDER BY id ASC')
    .all() as CombustibleRow[]
}

export function listarLados(): LadoRow[] {
  return db.prepare('SELECT id, nombre, estado FROM lados ORDER BY id ASC').all() as LadoRow[]
}

export function registrarVenta(venta: VentaPayload): VentaRow {
  const ejecutar = db.transaction((payload: VentaPayload): VentaRow => {
    const info = db
      .prepare(
        `INSERT INTO ventas (
          lado_id, combustible_id, tipo_comprobante, tipo_doc, nro_doc,
          cliente_nombre, monto_soles, galones, precio_unitario, metodo_pago
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        payload.lado_id,
        payload.combustible_id,
        payload.tipo_comprobante,
        payload.tipo_doc,
        payload.nro_doc,
        payload.cliente_nombre,
        payload.monto_soles,
        payload.galones,
        payload.precio_unitario,
        payload.metodo_pago
      )

    db.prepare(
      'UPDATE combustibles SET stock_galones = MAX(0, ROUND(stock_galones - ?, 3)) WHERE id = ?'
    ).run(payload.galones, payload.combustible_id)

    return db
      .prepare(
        `SELECT v.*, c.nombre as combustible_nombre, l.nombre as lado_nombre
         FROM ventas v
         JOIN combustibles c ON c.id = v.combustible_id
         JOIN lados l ON l.id = v.lado_id
         WHERE v.id = ?`
      )
      .get(info.lastInsertRowid) as VentaRow
  })

  return ejecutar(venta)
}

export function listarVentas(): VentaRow[] {
  return db
    .prepare(
      `SELECT v.*, c.nombre as combustible_nombre, l.nombre as lado_nombre
       FROM ventas v
       JOIN combustibles c ON c.id = v.combustible_id
       JOIN lados l ON l.id = v.lado_id
       ORDER BY v.id DESC`
    )
    .all() as VentaRow[]
}

export function listarContometros(): ContometroRow[] {
  return db
    .prepare(
      `SELECT m.*, l.nombre as lado_nombre, c.nombre as combustible_nombre, c.precio_galon
       FROM contometros m
       JOIN lados l ON l.id = m.lado_id
       JOIN combustibles c ON c.id = m.combustible_id
       ORDER BY m.id DESC`
    )
    .all() as ContometroRow[]
}

export function guardarContometro(data: ContometroPayload): ContometroRow {
  const galones = Number((data.lectura_final - data.lectura_inicial).toFixed(3))
  const info = db
    .prepare(
      `INSERT INTO contometros (
        lado_id, combustible_id, lectura_inicial, lectura_final, galones_despachados
      ) VALUES (?, ?, ?, ?, ?)`
    )
    .run(data.lado_id, data.combustible_id, data.lectura_inicial, data.lectura_final, galones)

  return db
    .prepare(
      `SELECT m.*, l.nombre as lado_nombre, c.nombre as combustible_nombre, c.precio_galon
       FROM contometros m
       JOIN lados l ON l.id = m.lado_id
       JOIN combustibles c ON c.id = m.combustible_id
       WHERE m.id = ?`
    )
    .get(info.lastInsertRowid) as ContometroRow
}
