/**
 * Pronóstico contable del año: lo que cada empresa espera registrar y pagar cada mes.
 * Mismas fórmulas que el Excel «SUNAT» de gerencia (hojas Ventas, Liquidaciones, Compras,
 * Planilla, EsSalud, Gastos y préstamos, Cronogramas y Consolidado). Los supuestos se guardan
 * en pro_supuestos y las cuotas en pro_cuotas (database/29); aquí solo se calcula.
 */
import { z } from "zod";

const tasa = z.number().min(0).max(5);
const monto = z.number().min(0).max(1e9);
const mes = z.number().int().min(1).max(12);

export const esquemaSupuestos = z.object({
  /** Ventas con IGV de cada mes. */
  ventas: z.array(monto).length(12),
  igv_ventas: tasa,
  coef_renta: tasa,
  /** Liquidaciones de compra: cantidad base y precio por producto; los meses altos suben un %. */
  incremento: tasa,
  meses_altos: z.array(mes),
  productos: z.array(z.object({ nombre: z.string().trim().min(1).max(60), cantidad: monto, precio: monto })).max(30),
  compras_ventas: tasa,
  igv_compras: tasa,
  prop_gravada: tasa,
  planilla_mensual: monto,
  grati: tasa,
  cts: tasa,
  bonificacion: tasa,
  meses_cts: z.array(mes),
  meses_grati: z.array(mes),
  essalud: monto,
  alquiler: monto,
  servicios: monto,
  igv_servicios: tasa,
  credito_inicial: monto,
  caja_inicial: z.number().min(-1e9).max(1e9),
});
export type Supuestos = z.infer<typeof esquemaSupuestos>;

export interface Cuota {
  id: number;
  prestamo: string;
  vencimiento: string;
  amortizacion: number;
  interes: number;
  seguro: number;
  cuota: number;
}

/** Una fila del pronóstico: un valor por mes y su total del año. */
export interface FilaPronostico {
  nombre: string;
  valores: number[];
  /** Total del año; en saldos (crédito, caja acumulada) es el del cierre. */
  total: number;
  fuerte?: boolean;
  /** Fila de detalle (va con sangría bajo la anterior). */
  detalle?: boolean;
  /** Formato: soles (por defecto) o unidades. */
  unidades?: boolean;
}

export interface SeccionPronostico {
  clave: "ventas" | "liquidaciones" | "compras" | "planilla" | "gastos" | "prestamos" | "impuestos" | "caja" | "declarado" | "pagado" | "gastos_mes" | "servicios" | "proveedores" | "planilla_pagada";
  titulo: string;
  filas: FilaPronostico[];
}

/** ROUND de Excel: a 2 decimales, la mitad se aleja del cero. */
export const r2 = (x: number) => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-7) / 100;
const r0 = (x: number) => Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
const doce = (f: (i: number) => number) => Array.from({ length: 12 }, (_, i) => f(i));
const sumar = (v: number[]) => r2(v.reduce((s, x) => s + x, 0));
const fila = (nombre: string, valores: number[], extra: Partial<FilaPronostico> = {}): FilaPronostico =>
  ({ nombre, valores, total: sumar(valores), ...extra });

export function calcularPronostico(s: Supuestos, cuotas: Cuota[]) {
  // Ventas
  const conIgv = s.ventas;
  const netas = doce((i) => r2(conIgv[i] / (1 + s.igv_ventas)));
  const igvVentas = doce((i) => r2(conIgv[i] - netas[i]));
  const renta = doce((i) => r2(netas[i] * s.coef_renta));

  // Liquidaciones de compra
  const factor = doce((i) => (s.meses_altos.includes(i + 1) ? 1 + s.incremento : 1));
  const productos = s.productos.map((p) => {
    const cantidad = doce((i) => r0(p.cantidad * factor[i]));
    return { ...p, cantidad, importe: doce((i) => r2(cantidad[i] * p.precio)) };
  });
  const liquidaciones = doce((i) => r2(productos.reduce((t, p) => t + p.importe[i], 0)));

  // Compras: un % de las ventas netas, sin las liquidaciones; parte gravada con IGV
  const presupuesto = doce((i) => r2(netas[i] * s.compras_ventas));
  const otras = doce((i) => r2(Math.max(0, presupuesto[i] - liquidaciones[i])));
  const gravadas = doce((i) => r2(otras[i] * s.prop_gravada));
  const sinCredito = doce((i) => r2(otras[i] - gravadas[i]));
  const igvCompras = doce((i) => r2(gravadas[i] * s.igv_compras));
  const compras = doce((i) => r2(otras[i] + igvCompras[i]));

  // Planilla y beneficios
  const sueldo = doce(() => s.planilla_mensual);
  const cts = doce((i) => (s.meses_cts.includes(i + 1) ? r2((sueldo[i] + (sueldo[i] * s.grati) / 6) * s.cts) : 0));
  const grati = doce((i) => (s.meses_grati.includes(i + 1) ? r2(sueldo[i] * s.grati) : 0));
  const bonif = doce((i) => r2(grati[i] * s.bonificacion));
  const planilla = doce((i) => r2(sueldo[i] + cts[i] + grati[i] + bonif[i]));
  const essalud = doce(() => s.essalud);

  // Gastos
  const alquiler = doce(() => s.alquiler);
  const servicios = doce(() => s.servicios);
  const igvServicios = doce(() => r2(s.servicios - r2(s.servicios / (1 + s.igv_servicios))));

  // Préstamos: las cuotas que vencen en cada mes
  const nombres = [...new Set(cuotas.map((c) => c.prestamo))];
  const deMes = (c: Cuota) => Number(c.vencimiento.slice(5, 7)) - 1;
  const porPrestamo = nombres.map((n) => fila(n, doce((i) => sumar(cuotas.filter((c) => c.prestamo === n && deMes(c) === i).map((c) => c.cuota))), { detalle: true }));
  const prestamos = doce((i) => r2(porPrestamo.reduce((t, p) => t + p.valores[i], 0)));
  const parte = (k: "amortizacion" | "interes" | "seguro") => doce((i) => sumar(cuotas.filter((c) => deMes(c) === i).map((c) => c[k])));

  // IGV: el crédito fiscal que sobra pasa al mes siguiente
  const igvCredito = doce((i) => r2(igvCompras[i] + igvServicios[i]));
  const creditoInicio: number[] = [], igvPagar: number[] = [], creditoFin: number[] = [];
  for (let i = 0; i < 12; i++) {
    creditoInicio[i] = i === 0 ? s.credito_inicial : creditoFin[i - 1];
    igvPagar[i] = r2(Math.max(0, igvVentas[i] - igvCredito[i] - creditoInicio[i]));
    creditoFin[i] = r2(Math.max(0, creditoInicio[i] + igvCredito[i] - igvVentas[i]));
  }

  // Caja
  const egresos = doce((i) => r2(compras[i] + liquidaciones[i] + planilla[i] + essalud[i] + alquiler[i] + servicios[i] + prestamos[i] + igvPagar[i] + renta[i]));
  const saldo = doce((i) => r2(conIgv[i] - egresos[i]));
  const acumulada: number[] = [];
  for (let i = 0; i < 12; i++) acumulada[i] = r2((i === 0 ? s.caja_inicial : acumulada[i - 1]) + saldo[i]);
  const cierre = (nombre: string, valores: number[], extra: Partial<FilaPronostico> = {}) => ({ ...fila(nombre, valores, extra), total: valores[11] });

  const secciones: SeccionPronostico[] = [
    { clave: "ventas", titulo: "Ventas a registrar", filas: [
      fila("Ventas con IGV", conIgv, { fuerte: true }), fila("Ventas sin IGV", netas, { detalle: true }), fila("IGV de ventas", igvVentas, { detalle: true }),
    ] },
    { clave: "liquidaciones", titulo: "Liquidaciones de compra", filas: [
      fila("Total liquidaciones", liquidaciones, { fuerte: true }),
      ...productos.map((p) => fila(p.nombre, p.importe, { detalle: true })),
    ] },
    { clave: "compras", titulo: "Compras a registrar", filas: [
      fila("Pago de compras (con IGV)", compras, { fuerte: true }), fila("Compras gravadas", gravadas, { detalle: true }),
      fila("Compras sin crédito fiscal", sinCredito, { detalle: true }), fila("IGV de compras", igvCompras, { detalle: true }),
    ] },
    { clave: "planilla", titulo: "Recursos humanos", filas: [
      fila("Planilla y beneficios", planilla, { fuerte: true }), fila("Remuneración", sueldo, { detalle: true }), fila("CTS", cts, { detalle: true }),
      fila("Gratificación", grati, { detalle: true }), fila("Bonificación extraordinaria", bonif, { detalle: true }), fila("EsSalud", essalud, { fuerte: true }),
    ] },
    { clave: "gastos", titulo: "Gastos fijos", filas: [fila("Alquiler", alquiler, { fuerte: true }), fila("Servicios (con IGV)", servicios, { fuerte: true })] },
    { clave: "prestamos", titulo: "Cuotas de préstamos", filas: [
      fila("Total cuotas", prestamos, { fuerte: true }), ...porPrestamo,
      fila("Capital", parte("amortizacion"), { detalle: true }), fila("Intereses", parte("interes"), { detalle: true }), fila("Seguro de desgravamen", parte("seguro"), { detalle: true }),
    ] },
    { clave: "impuestos", titulo: "Impuestos (SUNAT)", filas: [
      fila("IGV por pagar", igvPagar, { fuerte: true }), fila("IGV de ventas", igvVentas, { detalle: true }), fila("Crédito fiscal del mes", igvCredito, { detalle: true }),
      cierre("Crédito fiscal que pasa al mes siguiente", creditoFin, { detalle: true }), fila("Pago a cuenta de renta", renta, { fuerte: true }),
    ] },
    { clave: "caja", titulo: "Caja", filas: [
      fila("Cobros (ventas con IGV)", conIgv), fila("Pagos del mes", egresos), fila("Saldo del mes", saldo, { fuerte: true }), cierre("Caja acumulada", acumulada, { fuerte: true }),
    ] },
  ];
  return { secciones, resumen: { conIgv, liquidaciones, compras, planilla, essalud, prestamos, igvPagar, renta, egresos, saldo, acumulada } };
}

export type Pronostico = ReturnType<typeof calcularPronostico>;

/**
 * Suma a la sección de planilla la fila de trabajadores por mes (planilla SUNAT).
 * Si el conteo viene de otro año, el nombre lo dice. El total es el del último mes con trabajadores.
 */
export function conTrabajadores(secciones: SeccionPronostico[], t: { anio: number; valores: number[] } | null, anio: number): SeccionPronostico[] {
  if (!t || !t.valores.some((x) => x > 0)) return secciones;
  const f: FilaPronostico = {
    nombre: t.anio === anio ? "Trabajadores en planilla" : `Trabajadores en planilla (${t.anio})`,
    valores: t.valores, total: [...t.valores].reverse().find((x) => x > 0) ?? 0, fuerte: true, unidades: true,
  };
  const i = secciones.findIndex((s) => s.clave === "planilla" || s.clave === "planilla_pagada");
  if (i < 0) return [...secciones, { clave: "planilla_pagada", titulo: "Planilla", filas: [f] }];
  return secciones.map((s, k) => (k === i ? { ...s, filas: [f, ...s.filas] } : s));
}

/** Lo real de un año según los Excel SUNAT (database/40): concepto → 12 montos. */
export type Reales = Record<string, number[]>;

const GRUPOS_SERVICIO = [["luz", "Luz"], ["agua", "Agua"], ["tel", "Internet y teléfono"], ["cel", "Celulares"], ["otros", "Otros"]] as const;

/** Las secciones de lo real: lo declarado, lo pagado a SUNAT, los gastos, los servicios, la planilla y los proveedores del mes. */
export function seccionesReales(r: Reales, etiquetas: Record<string, string> = {}): SeccionPronostico[] {
  const v = (...claves: string[]) => doce((i) => r2(claves.reduce((t, k) => t + (r[k]?.[i] ?? 0), 0)));
  const hay = (...claves: string[]) => claves.some((k) => r[k]?.some((x) => Math.abs(x) >= 0.005));
  const con = (nombre: string, claves: string[], extra: Partial<FilaPronostico> = {}) => (hay(...claves) ? [fila(nombre, v(...claves), extra)] : []);

  // Saldo a favor de IGV: es un saldo, el total del año es el del último mes con dato
  const favor = v("credito_fiscal").map((x) => -x);
  const ultimo = [...favor].reverse().find((x) => Math.abs(x) >= 0.005) ?? 0;
  const cuotas = ["cuota_1", "cuota_2", "cuota_3", "cuota_4"], intereses = ["interes_1", "interes_2", "interes_3", "interes_4"];
  const papa = Object.keys(r).filter((k) => k.startsWith("prov_papa_")).sort();
  const otros = ["activos", "quinta", "cuarta", "alquiler_1", "alquiler_2", "liq_compra", "otro"];

  const secciones: SeccionPronostico[] = [
    { clave: "declarado", titulo: "Declarado a SUNAT", filas: [
      ...con("Ventas con IGV", ["ventas_con_igv"], { fuerte: true }), ...con("Ventas sin IGV", ["ventas_sin_igv"], { detalle: true }),
      ...con("IGV de ventas", ["igv_ventas"], { detalle: true }), ...con("IGV de compras", ["igv_compras"], { detalle: true }),
      ...con("Percepciones", ["percepciones"], { detalle: true }),
      ...(hay("credito_fiscal") ? [{ ...fila("Saldo a favor de IGV", favor, { detalle: true }), total: ultimo }] : []),
    ] },
    { clave: "pagado", titulo: "Pagado a SUNAT", filas: [
      ...con("Total tributos", ["impuesto_total"], { fuerte: true }), ...con("Renta", ["renta"], { detalle: true }), ...con("IGV", ["igv"], { detalle: true }),
      ...con("EsSalud", ["essalud"], { detalle: true }), ...con("ONP", ["onp"], { detalle: true }), ...con("AFP", ["afp"], { detalle: true }),
      ...con("Otros tributos", otros, { detalle: true }), ...con("Honorarios", ["honorario"]), ...con("Comp. fact.", ["comprobantes"]),
      ...con("Pago total", ["pago_total"], { fuerte: true }),
    ] },
    { clave: "gastos_mes", titulo: "Gastos del mes", filas: [
      ...con("Compras", ["compras_total"], { fuerte: true }), ...con("Compras sin IGV", ["compras_sin_igv"], { detalle: true }),
      ...con("IGV de compras", ["compras_igv"], { detalle: true }), ...con("Planilla", ["planilla"], { fuerte: true }),
      ...con("Liquidaciones de compra", ["liquidaciones"], { fuerte: true }), ...con("Cuotas de préstamos", cuotas, { fuerte: true }),
      ...con("Intereses", intereses, { detalle: true }), ...con("Alquileres", ["alquiler_camioneta", "alquiler_terreno"], { fuerte: true }),
      ...con("Camioneta", ["alquiler_camioneta"], { detalle: true }), ...con("Terreno", ["alquiler_terreno"], { detalle: true }),
    ] },
    { clave: "servicios", titulo: "Servicios pagados", filas: [
      ...con("Total servicios", ["servicios_total"], { fuerte: true }),
      ...GRUPOS_SERVICIO.flatMap(([g, nombre]) => {
        const claves = Object.keys(r).filter((k) => k.startsWith(`serv_${g}_`)).sort();
        return claves.length ? [fila(nombre, v(...claves)), ...claves.map((k) => fila(etiquetas[k] ?? k, v(k), { detalle: true }))] : [];
      }),
    ] },
    { clave: "planilla_pagada", titulo: "Planilla pagada", filas: [
      ...con("Total planilla", ["planilla_pagada"], { fuerte: true }),
      ...con("Administrativo", ["plan_adm"]), ...con("Producción", ["plan_prod"]),
      ...con("Ventas", ["plan_ventas"]), ...con("Apoyo", ["plan_apoyo"]),
    ] },
    { clave: "proveedores", titulo: "Pagos a proveedores", filas: [
      ...con("Total proveedores", ["proveedores_total"], { fuerte: true }),
      ...con("Carne", ["prov_carne"]), ...con("Trucha", ["prov_trucha"]), ...con("Queso", ["prov_queso"]),
      ...con("Papa", papa), ...papa.map((k) => fila(etiquetas[k] ?? k, v(k), { detalle: true })),
    ] },
  ];
  return secciones.filter((s) => s.filas.length);
}
