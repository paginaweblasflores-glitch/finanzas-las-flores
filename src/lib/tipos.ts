export type Rol = "gerente" | "flujo_mayor" | "flujo_menor" | "administracion";
export type Flujo = "mayor" | "menor";
export type TipoMovimiento = "ingreso" | "egreso" | "transferencia";
export type EstadoMovimiento = "confirmado" | "pendiente" | "rechazado";
export type MedioPago = "efectivo" | "tarjeta" | "yape" | "transferencia";
export type GrupoPyg = "ingresos" | "costo_ventas" | "gasto_operativo" | "no_operativo" | "impuesto" | "fuera";

export interface Perfil {
  id: string;
  usuario: string;
  nombre: string;
  cargo: string;
  rol: Rol;
  /** Administración: la empresa cuyas ventas y planillas registra. */
  negocio_id?: number | null;
}

export interface Negocio {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  color: string;
  orden: number;
  activo: boolean;
  /** Datos de SUNAT (database/08). Sin RUC propio: null. */
  ruc?: string | null;
  razon_social?: string | null;
}

export interface Cuenta {
  id: number;
  nombre: string;
  tipo: "efectivo" | "banco" | "caja_menor" | "por_cobrar";
  flujo: Flujo;
  /** Código fijo con el que las hojas ubican sus columnas (database/11). */
  codigo?: string | null;
  /** En «Culqi por depositar»: el banco al que llega el abono. */
  banco_id?: number | null;
  /** Título de la columna en la hoja, si se cambió desde ella (database/24). */
  titulo_hoja?: string | null;
  moneda: "PEN" | "USD";
  negocio_id: number | null;
  responsable_id: string | null;
  saldo_inicial: number;
  orden: number;
  activo: boolean;
}

export interface Subcategoria {
  id: number;
  categoria_id: number;
  nombre: string;
  linea_pyg: string;
  orden: number;
  activo: boolean;
}

export interface Categoria {
  id: number;
  flujo: Flujo;
  tipo: "ingreso" | "egreso";
  nombre: string;
  icono: string | null;
  orden: number;
  activo: boolean;
  /** Flujo menor: empresa cuya caja usa esta lista (cada caja tiene la suya). null: todas. */
  negocio_id?: number | null;
  subcategorias: Subcategoria[];
}

export interface LineaPyg {
  codigo: string;
  nombre: string;
  grupo: GrupoPyg;
  es_laboral: boolean;
  orden: number;
}

export interface Parametro {
  clave: string;
  nombre: string;
  valor: number;
  unidad: string;
  grupo: string;
  orden: number;
}

export interface Catalogos {
  negocios: Negocio[];
  cuentas: Cuenta[];
  categorias: Categoria[];
  lineas: LineaPyg[];
  parametros: Record<string, number>;
  listaParametros: Parametro[];
  perfiles: Perfil[];
}

export interface Movimiento {
  id: number;
  fecha: string;
  flujo: Flujo;
  tipo: TipoMovimiento;
  negocio_id: number;
  cuenta_id: number;
  cuenta_destino_id: number | null;
  subcategoria_id: number | null;
  medio_pago: MedioPago | null;
  descripcion: string | null;
  responsable: string | null;
  comprobante: string | null;
  importe: number;
  estado: EstadoMovimiento;
  nota_estado: string | null;
  origen_id: number | null;
  anulado: boolean;
  anulado_motivo: string | null;
  creado_por: string | null;
  creado_en: string;
}

export interface SaldoCuenta {
  cuenta_id: number;
  saldo: number;
  en_transito: number;
}

export interface FilaPyg {
  anio: number;
  mes: number;
  linea: string;
  importe: number;
}

export interface Acceso {
  id: number;
  usuario_id: string;
  fecha: string;
  ip: string | null;
  navegador: string | null;
  sistema: string | null;
  dispositivo: string | null;
  nuevo_dispositivo: boolean;
  visto: boolean;
}

export type ResultadoAccion = { ok: true; mensaje?: string; id?: number } | { ok: false; error: string; /** Falta la contraseña de corrección, o no es correcta. */ clave?: boolean };
