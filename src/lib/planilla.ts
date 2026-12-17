/**
 * Cálculo de la planilla, con las mismas fórmulas de los Excel de administración:
 * sueldo por día = sueldo / 30; pago hora = sueldo por día / horas por día;
 * pago = (días trabajados + descanso + feriados) × sueldo por día + vacaciones + cumpleaños + otros
 * (o el pago fijo, si se escribió a mano); tardanza = minutos / 60 × factor × pago hora;
 * sueldo a pagar = pago − adelanto − buena salud − inventario − descuento de planilla − faltas − tardanza − otros descuentos.
 */
export const AREAS = ["ADMINISTRATIVA", "PRODUCCION", "VENTAS", "APOYO"] as const;
export type Area = (typeof AREAS)[number];
export const NOMBRE_AREA: Record<Area, string> = { ADMINISTRATIVA: "ADMINISTRATIVA", PRODUCCION: "PRODUCCIÓN", VENTAS: "VENTAS", APOYO: "APOYO" };
export const TIPOS_PAGO = ["PAGO NORMAL", "GRATIFICACION", "LIQUIDACION", "VACACIONES"] as const;
export const NOMBRE_TIPO: Record<(typeof TIPOS_PAGO)[number], string> = { "PAGO NORMAL": "PAGO NORMAL", GRATIFICACION: "GRATIFICACIÓN", LIQUIDACION: "LIQUIDACIÓN", VACACIONES: "VACACIONES" };
export const DIAS_POR_MES = 30;

export interface FilaPlanilla {
  id: number;
  orden: number;
  area: Area;
  tipo_pago: (typeof TIPOS_PAGO)[number];
  cargo: string;
  colaborador: string;
  horario: string;
  dia_descanso: string;
  sueldo_mensual: number;
  horas_dia: number;
  pago_fijo: number | null;
  dias_trabajados: number;
  dias_descanso: number;
  feriados: number;
  vacaciones: number;
  cumpleanos: number;
  otros: number;
  adelanto: number;
  buena_salud: number;
  inventario: number;
  desc_planilla: number;
  faltas: number;
  tardanza_min: number;
  factor_tardanza: number;
  otros_desc: number;
}

export type CampoNumero = Exclude<{ [K in keyof FilaPlanilla]: FilaPlanilla[K] extends number | null ? K : never }[keyof FilaPlanilla], "id" | "orden">;
export type CampoTexto = "cargo" | "colaborador" | "horario" | "dia_descanso" | "area" | "tipo_pago";

export function calcular(f: FilaPlanilla) {
  const porDia = f.sueldo_mensual / DIAS_POR_MES;
  const porHora = f.horas_dia ? porDia / f.horas_dia : 0;
  const pago = f.pago_fijo ?? (f.dias_trabajados + f.dias_descanso + f.feriados) * porDia + f.vacaciones + f.cumpleanos + f.otros;
  const tardanza = (f.tardanza_min / 60) * f.factor_tardanza * porHora;
  const descuentos = f.adelanto + f.buena_salud + f.inventario + f.desc_planilla + f.faltas + tardanza + f.otros_desc;
  return { porDia, porHora, pago, tardanza, descuentos, neto: pago - descuentos };
}
