export type Locale = 'es' | 'en'
export type VistaActiva = 'despacho' | 'contometros' | 'cierre' | 'cierre-z'
export type PlatformMode = 'desktop' | 'firebase' | 'web-local'

export interface Usuario {
  id: number
  username: string
  nombre: string
  rol: 'ADMIN' | 'GRIFERO'
}

export interface EstadoOperativo {
  fecha_operativa: string
  turno_actual: number
}

export interface Combustible {
  id: number
  nombre: string
  precio_galon: number
  stock_galones: number
}

export interface Lado {
  id: number
  nombre: string
  estado: string
}

export interface VentaInput {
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

export interface Venta extends VentaInput {
  id: number
  fecha: string
  fecha_operativa: string
  turno_nro: number
  combustible_nombre: string
  lado_nombre: string
}

export interface ContometroInput {
  lado_id: number
  combustible_id: number
  lectura_inicial: number
  lectura_final: number
}

export interface Contometro extends ContometroInput {
  id: number
  galones_despachados: number
  fecha: string
  fecha_operativa: string
  turno_nro: number
  lado_nombre: string
  combustible_nombre: string
  precio_galon: number
}

export interface CierreTurno {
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

export interface CierreZ {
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
