import Database from 'better-sqlite3'
import { createHash } from 'crypto'
import { app } from 'electron'
import { existsSync, mkdirSync } from 'fs'
import { join } from 'path'

export interface UsuarioRow {
  id: number
  username: string
  nombre: string
  rol: 'ADMIN' | 'GRIFERO'
}

export interface EstadoOperativoRow {
  fecha_operativa: string
  turno_actual: number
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
  fecha_operativa: string
  turno_nro: number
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
  fecha_operativa: string
  turno_nro: number
  lado_nombre: string
  combustible_nombre: string
  precio_galon: number
}

export interface CierreTurnoRow {
  id: number
  fecha_operativa: string
  turno_nro: number
  operador: string
  total_ventas_soles: number
  total_galones_pos: number
  total_galones_contometros: number
  valorizado_contometros: number
  diferencia_caja: number
  efectivo: number
  tarjeta: number
  yape_plin: number
  cantidad_ventas: number
  fecha_cierre: string
}

export interface CierreZRow {
  id: number
  fecha_operativa: string
  siguiente_fecha_operativa: string
  operador: string
  turnos_cerrados: number
  total_ventas_soles: number
  total_galones_pos: number
  total_galones_contometros: number
  valorizado_contometros: number
  diferencia_total: number
  efectivo: number
  tarjeta: number
  yape_plin: number
  cantidad_ventas: number
  fecha_cierre: string
}

let db: Database.Database

function hashPassword(texto: string): string {
  return createHash('sha256').update(texto).digest('hex')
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

  const hoy = obtenerFechaHoyLocal()

  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS estado_operativo (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      fecha_operativa TEXT NOT NULL,
      turno_actual INTEGER NOT NULL DEFAULT 1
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
      fecha_operativa TEXT NOT NULL DEFAULT '${hoy}',
      turno_nro INTEGER NOT NULL DEFAULT 1,
      fecha TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS contometros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lado_id INTEGER NOT NULL,
      combustible_id INTEGER NOT NULL,
      lectura_inicial REAL NOT NULL,
      lectura_final REAL NOT NULL,
      galones_despachados REAL NOT NULL,
      fecha_operativa TEXT NOT NULL DEFAULT '${hoy}',
      turno_nro INTEGER NOT NULL DEFAULT 1,
      fecha TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS cierres_turno (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha_operativa TEXT NOT NULL,
      turno_nro INTEGER NOT NULL,
      operador TEXT NOT NULL,
      total_ventas_soles REAL NOT NULL,
      total_galones_pos REAL NOT NULL,
      total_galones_contometros REAL NOT NULL,
      valorizado_contometros REAL NOT NULL,
      diferencia_caja REAL NOT NULL,
      efectivo REAL NOT NULL,
      tarjeta REAL NOT NULL,
      yape_plin REAL NOT NULL,
      cantidad_ventas INTEGER NOT NULL,
      fecha_cierre TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS cierres_z (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha_operativa TEXT NOT NULL,
      siguiente_fecha_operativa TEXT NOT NULL,
      operador TEXT NOT NULL,
      turnos_cerrados INTEGER NOT NULL,
      total_ventas_soles REAL NOT NULL,
      total_galones_pos REAL NOT NULL,
      total_galones_contometros REAL NOT NULL,
      valorizado_contometros REAL NOT NULL,
      diferencia_total REAL NOT NULL,
      efectivo REAL NOT NULL,
      tarjeta REAL NOT NULL,
      yape_plin REAL NOT NULL,
      cantidad_ventas INTEGER NOT NULL,
      fecha_cierre TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `)

  const estadoExistente = db.prepare('SELECT COUNT(*) as total FROM estado_operativo').get() as {
    total: number
  }
  if (estadoExistente.total === 0) {
    db.prepare(
      'INSERT INTO estado_operativo (id, fecha_operativa, turno_actual) VALUES (1, ?, 1)'
    ).run(hoy)
  }

  const countUsers = db.prepare('SELECT COUNT(*) as total FROM usuarios').get() as {
    total: number
  }
  if (countUsers.total === 0) {
    const insertUser = db.prepare(
      'INSERT INTO usuarios (username, password_hash, nombre, rol) VALUES (?, ?, ?, ?)'
    )
    insertUser.run('admin', hashPassword('admin123'), 'Administrador Turno', 'ADMIN')
    insertUser.run('operador', hashPassword('grifo123'), 'Operador Isla 1', 'GRIFERO')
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

export function autenticarUsuario(username: string, password: string): UsuarioRow | null {
  const hash = hashPassword(password)
  const row = db
    .prepare(
      'SELECT id, username, nombre, rol FROM usuarios WHERE LOWER(username) = LOWER(?) AND password_hash = ?'
    )
    .get(username.trim(), hash) as UsuarioRow | undefined
  return row ?? null
}

export function obtenerEstadoOperativo(): EstadoOperativoRow {
  return db
    .prepare('SELECT fecha_operativa, turno_actual FROM estado_operativo WHERE id = 1')
    .get() as EstadoOperativoRow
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
  if (venta.monto_soles <= 0 || venta.galones <= 0) {
    throw new Error('El monto y los galones deben ser mayores a cero.')
  }

  const ejecutar = db.transaction((payload: VentaPayload): VentaRow => {
    const comb = db
      .prepare('SELECT stock_galones FROM combustibles WHERE id = ?')
      .get(payload.combustible_id) as { stock_galones: number } | undefined

    if (!comb || comb.stock_galones < payload.galones) {
      throw new Error('Stock insuficiente para despachar la cantidad solicitada.')
    }

    const estado = obtenerEstadoOperativo()

    const info = db
      .prepare(
        `INSERT INTO ventas (
          lado_id, combustible_id, tipo_comprobante, tipo_doc, nro_doc,
          cliente_nombre, monto_soles, galones, precio_unitario, metodo_pago,
          fecha_operativa, turno_nro
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
        payload.metodo_pago,
        estado.fecha_operativa,
        estado.turno_actual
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
  if (data.lectura_final <= data.lectura_inicial) {
    throw new Error('La lectura final debe ser mayor que la lectura inicial.')
  }

  const estado = obtenerEstadoOperativo()
  const galones = Number((data.lectura_final - data.lectura_inicial).toFixed(3))
  const info = db
    .prepare(
      `INSERT INTO contometros (
        lado_id, combustible_id, lectura_inicial, lectura_final, galones_despachados,
        fecha_operativa, turno_nro
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      data.lado_id,
      data.combustible_id,
      data.lectura_inicial,
      data.lectura_final,
      galones,
      estado.fecha_operativa,
      estado.turno_actual
    )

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

export function listarCierresTurno(): CierreTurnoRow[] {
  return db
    .prepare('SELECT * FROM cierres_turno ORDER BY id DESC')
    .all() as CierreTurnoRow[]
}

export function ejecutarCierreTurno(operador: string): {
  cierre: CierreTurnoRow
  estado: EstadoOperativoRow
} {
  const transaccion = db.transaction(
    (nombreOperador: string): { cierre: CierreTurnoRow; estado: EstadoOperativoRow } => {
      const estado = obtenerEstadoOperativo()

      const ventasTurno = db
        .prepare('SELECT * FROM ventas WHERE fecha_operativa = ? AND turno_nro = ?')
        .all(estado.fecha_operativa, estado.turno_actual) as VentaRow[]

      const contometrosTurno = db
        .prepare(
          `SELECT m.*, c.precio_galon
           FROM contometros m
           JOIN combustibles c ON c.id = m.combustible_id
           WHERE m.fecha_operativa = ? AND m.turno_nro = ?`
        )
        .all(estado.fecha_operativa, estado.turno_actual) as ContometroRow[]

      const totalVentasSoles = Number(
        ventasTurno.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2)
      )
      const totalGalonesPos = Number(ventasTurno.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
      const totalGalonesCont = Number(
        contometrosTurno.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3)
      )
      const valorizadoCont = Number(
        contometrosTurno
          .reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0)
          .toFixed(2)
      )
      const diferencia = Number((totalVentasSoles - valorizadoCont).toFixed(2))

      const efectivo = Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'EFECTIVO')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )
      const tarjeta = Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'TARJETA')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )
      const yapePlin = Number(
        ventasTurno
          .filter((v) => v.metodo_pago === 'YAPE_PLIN')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )

      const info = db
        .prepare(
          `INSERT INTO cierres_turno (
            fecha_operativa, turno_nro, operador, total_ventas_soles, total_galones_pos,
            total_galones_contometros, valorizado_contometros, diferencia_caja,
            efectivo, tarjeta, yape_plin, cantidad_ventas
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          estado.fecha_operativa,
          estado.turno_actual,
          nombreOperador,
          totalVentasSoles,
          totalGalonesPos,
          totalGalonesCont,
          valorizadoCont,
          diferencia,
          efectivo,
          tarjeta,
          yapePlin,
          ventasTurno.length
        )

      db.prepare('UPDATE estado_operativo SET turno_actual = turno_actual + 1 WHERE id = 1').run()

      const cierre = db
        .prepare('SELECT * FROM cierres_turno WHERE id = ?')
        .get(info.lastInsertRowid) as CierreTurnoRow

      return { cierre, estado: obtenerEstadoOperativo() }
    }
  )

  return transaccion(operador)
}

export function listarCierresZ(): CierreZRow[] {
  return db.prepare('SELECT * FROM cierres_z ORDER BY id DESC').all() as CierreZRow[]
}

export function ejecutarCierreZ(operador: string): {
  cierre: CierreZRow
  estado: EstadoOperativoRow
} {
  const transaccion = db.transaction(
    (nombreOperador: string): { cierre: CierreZRow; estado: EstadoOperativoRow } => {
      const estado = obtenerEstadoOperativo()

      const ventasDia = db
        .prepare('SELECT * FROM ventas WHERE fecha_operativa = ?')
        .all(estado.fecha_operativa) as VentaRow[]

      const contometrosDia = db
        .prepare(
          `SELECT m.*, c.precio_galon
           FROM contometros m
           JOIN combustibles c ON c.id = m.combustible_id
           WHERE m.fecha_operativa = ?`
        )
        .all(estado.fecha_operativa) as ContometroRow[]

      const cierresDia = db
        .prepare('SELECT COUNT(*) as total FROM cierres_turno WHERE fecha_operativa = ?')
        .get(estado.fecha_operativa) as { total: number }

      const totalVentasSoles = Number(
        ventasDia.reduce((acc, v) => acc + v.monto_soles, 0).toFixed(2)
      )
      const totalGalonesPos = Number(ventasDia.reduce((acc, v) => acc + v.galones, 0).toFixed(3))
      const totalGalonesCont = Number(
        contometrosDia.reduce((acc, m) => acc + m.galones_despachados, 0).toFixed(3)
      )
      const valorizadoCont = Number(
        contometrosDia
          .reduce((acc, m) => acc + m.galones_despachados * m.precio_galon, 0)
          .toFixed(2)
      )
      const diferenciaTotal = Number((totalVentasSoles - valorizadoCont).toFixed(2))

      const efectivo = Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'EFECTIVO')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )
      const tarjeta = Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'TARJETA')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )
      const yapePlin = Number(
        ventasDia
          .filter((v) => v.metodo_pago === 'YAPE_PLIN')
          .reduce((acc, v) => acc + v.monto_soles, 0)
          .toFixed(2)
      )

      const siguienteFecha = sumarUnDia(estado.fecha_operativa)

      const info = db
        .prepare(
          `INSERT INTO cierres_z (
            fecha_operativa, siguiente_fecha_operativa, operador, turnos_cerrados,
            total_ventas_soles, total_galones_pos, total_galones_contometros,
            valorizado_contometros, diferencia_total, efectivo, tarjeta, yape_plin, cantidad_ventas
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          estado.fecha_operativa,
          siguienteFecha,
          nombreOperador,
          cierresDia.total,
          totalVentasSoles,
          totalGalonesPos,
          totalGalonesCont,
          valorizadoCont,
          diferenciaTotal,
          efectivo,
          tarjeta,
          yapePlin,
          ventasDia.length
        )

      db.prepare(
        'UPDATE estado_operativo SET fecha_operativa = ?, turno_actual = 1 WHERE id = 1'
      ).run(siguienteFecha)

      const cierre = db
        .prepare('SELECT * FROM cierres_z WHERE id = ?')
        .get(info.lastInsertRowid) as CierreZRow

      return { cierre, estado: obtenerEstadoOperativo() }
    }
  )

  return transaccion(operador)
}