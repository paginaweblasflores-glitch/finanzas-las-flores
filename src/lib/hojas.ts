/**
 * Las hojas de registro, con las mismas columnas y reglas que los Excel.
 *
 * Una fila del Excel del flujo mayor mueve a la vez el efectivo (Importe) y los bancos (CULQI, REAL,
 * YAPE, INGRESO, EGRESO). Aquí se traduce en los dos sentidos:
 *   - interpretarMayor: lo escrito en la fila → movimientos que guarda el sistema.
 *   - filasMayor: movimientos guardados → la fila tal como se escribió, con todos los saldos.
 * Es la misma función en la pantalla (aviso al escribir) y en el servidor (al guardar).
 */
import type { Categoria, Cuenta, MedioPago, Movimiento, Negocio, TipoMovimiento } from "@/lib/tipos";

/** Nombre de concepto sin los puntos del Excel («GASTOS.DE.GESTION» → «GASTOS DE GESTION»). */
export const sinPuntos = (t: string) => t.replace(/(?<=\p{L})\.(?=\p{L})/gu, " ");

/** Conceptos que en el sistema se escriben con espacios y no con puntos. */
export const INGRESA_FLUJO_MAYOR = "INGRESA FLUJO MAYOR";
export const FLUJO_MENOR = "Flujo menor";

const ENTRE_CUENTAS = new Set([INGRESA_FLUJO_MAYOR, FLUJO_MENOR, "Transferencias", "Traslado bancario", "BBVA"]);

/**
 * ¿Solo mueve dinero entre cuentas propias? No es venta ni gasto de la corporación.
 * De Culqi y Yape, solo la venta que pasa del efectivo al banco; sus comisiones, tributos y demás sí son gasto.
 */
export function esTraslado(f: { concepto: string; detalle1: string; importe: number }, cuenta: Cuenta["tipo"] | undefined): boolean {
  if (f.concepto === "Culqi") return f.detalle1 === "Transferencias";
  if (f.concepto === "YAPE") return f.detalle1 === "Ingresos" && (f.importe < 0 || cuenta !== "efectivo");
  return ENTRE_CUENTAS.has(sinPuntos(f.concepto));
}

export const SIN_DETALLE = "(sin detalle)";
/** Cómo se llama cada empresa en la columna «Empresa»: los tres nombres que pidió gerencia. */
export const EMPRESA_EXCEL: Record<string, string> = { "las-flores": "LAS FLORES", umaru: "UMARU", mamina: "MAMINA" };

/** Lo que se escribe en las hojas se guarda siempre en mayúsculas. */
export const mayus = (t: string | null | undefined) => (t ?? "").trim().toUpperCase();

export const redondear = (n: number) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** «1,250.50», «-300» o «S/ 45» → número; vacío → 0; texto inválido → NaN. */
export function leerMonto(texto: string | undefined | null): number {
  const t = (texto ?? "").replace(/S\/|US\$|\s/g, "").replace(/−/g, "-").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!t) return 0;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return NaN;
  return redondear(Number(t));
}

export function empresaDe(negocios: Negocio[], id: number): string {
  const n = negocios.find((x) => x.id === id);
  return n ? (EMPRESA_EXCEL[n.codigo] ?? n.nombre.toUpperCase()) : "";
}

/* ------------------------------------------------------------------ */
/* Conceptos                                                            */
/* ------------------------------------------------------------------ */
export interface ConceptoHoja {
  nombre: string;
  /** Vacío: el concepto no tiene lista de detalle. */
  detalles: string[];
  ingreso: boolean;
  egreso: boolean;
}

/** Lista CONCEPTO con su lista dependiente de detalles. Un concepto puede ser ingreso y egreso a la vez. */
export function conceptosDeHoja(categorias: Categoria[], flujo: "mayor" | "menor"): ConceptoHoja[] {
  const lista = new Map<string, ConceptoHoja>();
  for (const c of [...categorias].sort((a, b) => a.orden - b.orden)) {
    if (c.flujo !== flujo || !c.activo) continue;
    const g = lista.get(c.nombre) ?? { nombre: c.nombre, detalles: [], ingreso: false, egreso: false };
    g[c.tipo] = true;
    for (const s of [...c.subcategorias].sort((a, b) => a.orden - b.orden)) {
      if (s.activo && s.nombre !== SIN_DETALLE && !g.detalles.includes(s.nombre)) g.detalles.push(s.nombre);
    }
    lista.set(c.nombre, g);
  }
  return [...lista.values()];
}

function buscarSub(categorias: Categoria[], flujo: "mayor" | "menor", concepto: string, detalle: string, tipos: ("ingreso" | "egreso")[]): number | null {
  for (const t of tipos) {
    const c = categorias.find((x) => x.flujo === flujo && x.tipo === t && x.nombre === concepto);
    const s = c?.subcategorias.find((x) => x.nombre === (detalle || SIN_DETALLE));
    if (s) return s.id;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Columnas de bancos del flujo mayor                                   */
/* ------------------------------------------------------------------ */
export type ColumnaBanco = "culqi" | "real" | "yape" | "ingreso" | "egreso";

export interface BloqueBanco {
  cuentaId: number;
  culqiId: number | null;
  negocioId: number | null;
  moneda: "PEN" | "USD";
  /** Título sobre las columnas, como en la fila 2 del Excel. */
  grupo: string;
  /** Título de la columna de saldo. */
  titulo: string;
  columnas: ColumnaBanco[];
  /** Suma en la columna TOTAL GENERAL. */
  enGeneral: boolean;
  /** Quitada de la hoja: solo se ve en los meses donde tuvo movimientos o saldo. */
  activo: boolean;
}

const DISENO: Record<string, Pick<BloqueBanco, "grupo" | "titulo" | "columnas" | "enGeneral">> = {
  bcp01: { grupo: "BANCOS - Las Flores", titulo: "BCP 01", columnas: ["culqi", "real", "yape", "egreso"], enGeneral: true },
  bbva: { grupo: "BANCOS - Las Flores", titulo: "BBVA", columnas: ["ingreso", "egreso"], enGeneral: true },
  bcp03: { grupo: "CLUB LAS FLORES - BCP", titulo: "BCP 03", columnas: ["culqi", "real", "yape", "egreso"], enGeneral: true },
  "bcp03-usd": { grupo: "CLUB LAS FLORES DÓLARES - BCP", titulo: "BCP 03 US$", columnas: ["culqi", "real", "egreso"], enGeneral: false },
  nacion: { grupo: "BANCO DE LA NACIÓN - CLUB", titulo: "DETRACCIÓN", columnas: ["ingreso"], enGeneral: false },
  maminita: { grupo: "BBVA MAMINITA", titulo: "BBVA", columnas: ["ingreso", "egreso"], enGeneral: true },
};

export const TITULO_COLUMNA: Record<ColumnaBanco, string> = { culqi: "CULQI", real: "REAL", yape: "YAPE", ingreso: "INGRESO", egreso: "EGRESO" };

/** Todas las cuentas de banco, también las quitadas: así los saldos de los meses pasados no cambian. */
export function bloquesDeBancos(cuentas: Cuenta[]): BloqueBanco[] {
  return cuentas
    .filter((c) => c.flujo === "mayor" && c.tipo === "banco")
    .sort((a, b) => a.orden - b.orden || a.id - b.id)
    .map((c) => {
      // Un banco agregado después (en la hoja o en Configuración) lleva INGRESO y EGRESO, con su nombre arriba
      const diseno = DISENO[c.codigo ?? ""] ?? { grupo: c.nombre, titulo: c.nombre, columnas: ["ingreso", "egreso"] as ColumnaBanco[], enGeneral: c.moneda === "PEN" };
      return {
        cuentaId: c.id,
        culqiId: cuentas.find((x) => x.tipo === "por_cobrar" && x.banco_id === c.id)?.id ?? null,
        negocioId: c.negocio_id,
        moneda: c.moneda,
        ...diseno,
        titulo: c.titulo_hoja || diseno.titulo,
        activo: c.activo,
      };
    });
}

export const claveCelda = (cuentaId: number, columna: ColumnaBanco) => `${cuentaId}:${columna}`;

/* ------------------------------------------------------------------ */
/* Interpretar una fila escrita                                         */
/* ------------------------------------------------------------------ */
export interface FilaEscrita {
  fecha: string;
  negocioId: number | null;
  concepto: string;
  detalle1: string;
  /** Detalle 2 en el flujo mayor; descripción en el menor. */
  detalle2: string;
  /** Solo flujo menor. */
  responsable: string;
  comprobante: string;
  importe: string;
  /** Celdas de bancos: `${cuentaId}:${columna}` → texto escrito. */
  bancos: Record<string, string>;
}

export interface MovimientoNuevo {
  tipo: TipoMovimiento;
  cuenta_id: number;
  cuenta_destino_id: number | null;
  subcategoria_id: number;
  medio_pago: MedioPago;
  importe: number;
}
export interface Principal extends MovimientoNuevo {
  fecha: string;
  negocio_id: number;
  descripcion: string;
  responsable: string | null;
  comprobante: string;
}
export type Hijo = MovimientoNuevo & { descripcion: string };

export type Interpretacion =
  | { ok: true; principal: Principal; hijos: Hijo[]; resumen: string }
  | { ok: false; error: string; celda: string };

export interface ContextoHoja {
  negocios: Negocio[];
  cuentas: Cuenta[];
  categorias: Categoria[];
  /** Cuenta de efectivo de la hoja (soles o dólares) o la caja menor de Flor. */
  cajaId: number;
  tasaCulqi: number;
}

const falla = (celda: string, error: string): Interpretacion => ({ ok: false, celda, error });

const cifra = (n: number, moneda: "PEN" | "USD") =>
  `${moneda === "USD" ? "US$" : "S/"} ${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function revisarTextos(f: FilaEscrita, flujo: "mayor" | "menor", conceptos: ConceptoHoja[]): Interpretacion | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) return falla("fecha", "Escriba la fecha.");
  if (flujo === "mayor" && !f.negocioId) return falla("empresa", "Elija la empresa.");
  if (!f.concepto) return falla("concepto", "Elija el concepto.");
  const c = conceptos.find((x) => x.nombre === f.concepto);
  if (!c) return falla("concepto", "Elija un concepto de la lista.");
  if (c.detalles.length && !c.detalles.includes(f.detalle1)) {
    return falla("detalle1", f.detalle1 ? `«${f.detalle1}» no es un detalle de ${c.nombre}.` : `Elija el ${flujo === "mayor" ? "detalle 1" : "detalle"}.`);
  }
  if (!f.detalle2.trim()) return falla("detalle2", flujo === "mayor" ? "Escriba el detalle 2." : "Escriba la descripción.");
  if (flujo === "menor" && !f.responsable.trim()) return falla("responsable", "Escriba el responsable.");
  if (!f.comprobante.trim()) return falla("comprobante", "Escriba el comprobante.");
  return null;
}

/** Fila del Excel de Flor: INGRESA.FLUJO.MAYOR suma; todo lo demás resta. El signo lo pone el concepto. */
export function interpretarMenor(f: FilaEscrita, ctx: ContextoHoja): Interpretacion {
  const conceptos = conceptosDeHoja(ctx.categorias, "menor");
  const error = revisarTextos(f, "menor", conceptos);
  if (error) return error;
  const monto = Math.abs(leerMonto(f.importe));
  if (Number.isNaN(monto)) return falla("importe", "El importe no es un número.");
  if (monto < 0.01) return falla("importe", "Escriba el importe.");
  const concepto = conceptos.find((c) => c.nombre === f.concepto)!;
  const tipo = concepto.ingreso ? "ingreso" : "egreso";
  const sub = buscarSub(ctx.categorias, "menor", f.concepto, f.detalle1, [tipo]);
  const caja = ctx.cuentas.find((c) => c.id === ctx.cajaId);
  if (!sub || !caja) return falla("concepto", "Ese concepto no está disponible.");
  return {
    ok: true,
    principal: {
      fecha: f.fecha, negocio_id: caja.negocio_id ?? ctx.negocios[0].id, descripcion: mayus(f.detalle2), responsable: mayus(f.responsable),
      comprobante: mayus(f.comprobante), tipo, cuenta_id: caja.id, cuenta_destino_id: null, subcategoria_id: sub, medio_pago: "efectivo", importe: monto,
    },
    hijos: [],
    resumen: `${tipo === "ingreso" ? "Entra a" : "Sale de"} su caja ${cifra(monto, caja.moneda)}`,
  };
}

/** Fila del Excel de la Sra. Ivi: importe en efectivo y columnas de bancos en una sola fila. */
export function interpretarMayor(f: FilaEscrita, ctx: ContextoHoja): Interpretacion {
  const conceptos = conceptosDeHoja(ctx.categorias, "mayor");
  const errorTexto = revisarTextos(f, "mayor", conceptos);
  if (errorTexto) return errorTexto;

  const caja = ctx.cuentas.find((c) => c.id === ctx.cajaId)!;
  const nombre = (id: number) => ctx.cuentas.find((c) => c.id === id)?.nombre ?? "cuenta";
  const importe = leerMonto(f.importe);
  if (Number.isNaN(importe)) return falla("importe", "El importe no es un número.");

  let culqi: { b: BloqueBanco; v: number } | null = null;
  let yape: { b: BloqueBanco; v: number } | null = null;
  const abonos: { b: BloqueBanco; v: number }[] = [];
  const entran: { b: BloqueBanco; v: number; celda: string }[] = [];
  const salen: { b: BloqueBanco; v: number; celda: string }[] = [];
  for (const b of bloquesDeBancos(ctx.cuentas)) {
    for (const col of b.columnas) {
      const celda = claveCelda(b.cuentaId, col);
      const v = leerMonto(f.bancos[celda]);
      if (Number.isNaN(v)) return falla(celda, "Ese monto no es un número.");
      if (v === 0) continue;
      if (col === "culqi") {
        if (culqi || yape) return falla(celda, "Registre una sola venta con tarjeta o Yape por fila.");
        culqi = { b, v: Math.abs(v) };
      } else if (col === "yape") {
        if (v < 0) { salen.push({ b, v: -v, celda }); continue; }
        if (culqi || yape) return falla(celda, "Registre una sola venta con tarjeta o Yape por fila.");
        yape = { b, v };
      } else if (col === "real") abonos.push({ b, v: Math.abs(v) });
      else if (v > 0) entran.push({ b, v, celda });
      else salen.push({ b, v: -v, celda });
    }
  }

  const sub = (tipos: ("ingreso" | "egreso")[]) => buscarSub(ctx.categorias, "mayor", f.concepto, f.detalle1, tipos);
  const noAdmite = (tipo: "ingreso" | "egreso") =>
    tipo === "ingreso"
      ? falla("importe", `«${f.concepto}» es una salida de dinero: escriba el monto con signo menos.`)
      : falla("importe", `«${f.concepto}» es una entrada de dinero: escriba el monto sin signo menos.`);
  const armar = (p: Omit<MovimientoNuevo, "subcategoria_id">, hijos: Hijo[], resumen: string): Interpretacion => {
    const s = p.tipo === "transferencia" ? sub(["egreso", "ingreso"]) : sub([p.tipo]);
    if (!s) return p.tipo === "transferencia" ? falla("concepto", "Ese concepto no sirve para mover dinero entre cuentas.") : noAdmite(p.tipo);
    const origen = ctx.cuentas.find((c) => c.id === p.cuenta_id);
    const destino = ctx.cuentas.find((c) => c.id === p.cuenta_destino_id);
    if (destino && origen && destino.moneda !== origen.moneda) {
      return falla("importe", "Soles y dólares no se mezclan en una fila: registre la salida y la entrada en filas separadas.");
    }
    return {
      ok: true,
      principal: {
        ...p, subcategoria_id: s, fecha: f.fecha, negocio_id: f.negocioId!, descripcion: mayus(f.detalle2), responsable: null, comprobante: mayus(f.comprobante),
      },
      hijos, resumen,
    };
  };

  // Abonos de Culqi (REAL): pasan de «por depositar» al banco, aparte de lo demás de la fila
  const subCulqi = buscarSub(ctx.categorias, "mayor", "Culqi", "Transferencias", ["egreso"]);
  const hijosAbono: Hijo[] = [];
  for (const a of abonos) {
    if (!a.b.culqiId || !subCulqi) return falla(claveCelda(a.b.cuentaId, "real"), "Esa cuenta no tiene Culqi.");
    hijosAbono.push({
      tipo: "transferencia", cuenta_id: a.b.culqiId, cuenta_destino_id: a.b.cuentaId, subcategoria_id: subCulqi, medio_pago: "tarjeta",
      importe: a.v, descripcion: "ABONO DE CULQI",
    });
  }
  const textoAbono = abonos.map((a) => `, abono de Culqi ${cifra(a.v, a.b.moneda)} a ${nombre(a.b.cuentaId)}`).join("");
  const subComision = buscarSub(ctx.categorias, "mayor", "Financiero", "", ["egreso"]);

  // 1) Venta con tarjeta: sale del efectivo y queda por depositar; la comisión se calcula sola
  if (culqi) {
    const { b, v } = culqi;
    const celda = claveCelda(b.cuentaId, "culqi");
    if (entran.length || salen.length) return falla(celda, "En una fila de Culqi no escriba otros movimientos de banco.");
    if (!b.culqiId) return falla(celda, "Esa cuenta no tiene Culqi.");
    const hijos = [...hijosAbono];
    const subC = buscarSub(ctx.categorias, "mayor", "Comisiones de cobro", "Culqi", ["egreso"]);
    const comision = redondear(v * ctx.tasaCulqi);
    if (subC && comision > 0) {
      hijos.unshift({
        tipo: "egreso", cuenta_id: b.culqiId, cuenta_destino_id: null, subcategoria_id: subC, medio_pago: "tarjeta",
        importe: comision, descripcion: `COMISIÓN CULQI ${(ctx.tasaCulqi * 100).toFixed(1)}%`,
      });
    }
    if (importe !== 0 && !igual(Math.abs(importe), v)) return falla("importe", `El importe debe ser −${cifra(v, b.moneda)}, igual que CULQI.`);
    if (importe > 0) return falla("importe", "El importe de una fila de Culqi va con signo menos.");
    return importe === 0
      ? armar({ tipo: "ingreso", cuenta_id: b.culqiId, cuenta_destino_id: null, medio_pago: "tarjeta", importe: v }, hijos, `Cobro con tarjeta ${cifra(v, b.moneda)}, por depositar en ${nombre(b.cuentaId)}${textoAbono}`)
      : armar({ tipo: "transferencia", cuenta_id: caja.id, cuenta_destino_id: b.culqiId, medio_pago: "tarjeta", importe: v }, hijos, `Tarjeta ${cifra(v, b.moneda)}: sale de efectivo y queda por depositar en ${nombre(b.cuentaId)}${textoAbono}`);
  }

  // 2) Yape: sale del efectivo y entra al banco
  if (yape) {
    const { b, v } = yape;
    if (entran.length || salen.length) return falla(claveCelda(b.cuentaId, "yape"), "En una fila de Yape no escriba otros movimientos de banco.");
    if (importe !== 0 && (importe > 0 || !igual(-importe, v))) return falla("importe", `El importe debe ser −${cifra(v, b.moneda)}, igual que YAPE.`);
    return importe === 0
      ? armar({ tipo: "ingreso", cuenta_id: b.cuentaId, cuenta_destino_id: null, medio_pago: "yape", importe: v }, hijosAbono, `Entra por Yape ${cifra(v, b.moneda)} a ${nombre(b.cuentaId)}${textoAbono}`)
      : armar({ tipo: "transferencia", cuenta_id: caja.id, cuenta_destino_id: b.cuentaId, medio_pago: "yape", importe: v }, hijosAbono, `Yape ${cifra(v, b.moneda)}: sale de efectivo y entra a ${nombre(b.cuentaId)}${textoAbono}`);
  }

  // 3) Efectivo, bancos y traslados
  if (entran.length > 1 || salen.length > 1) {
    return falla((entran[1] ?? salen[1]).celda, "Solo un banco recibe y uno entrega por fila. Registre el resto en otra fila.");
  }
  const entra = entran[0];
  const sale = salen[0];
  const menor = sinPuntos(f.concepto) === FLUJO_MENOR ? ctx.cuentas.find((c) => c.codigo === (f.detalle1 === "Santa Elena" ? "caja-santa-elena" : "caja-conchopata")) : null;

  // La diferencia entre lo que sale y lo que llega es lo que cobra el banco
  const comisionBanco = (b: BloqueBanco, salio: number, llego: number): Hijo[] | null => {
    const d = redondear(salio - llego);
    if (Math.abs(d) < 0.005) return [];
    if (d < 0 || d > Math.max(50, llego * 0.02) || !subComision) return null;
    return [{ tipo: "egreso", cuenta_id: b.cuentaId, cuenta_destino_id: null, subcategoria_id: subComision, medio_pago: "transferencia", importe: d, descripcion: "COMISIÓN POR TRANSFERENCIA" }];
  };

  if (entra && sale) {
    if (importe !== 0) return falla("importe", "En un traslado entre bancos el efectivo no cambia: deje el importe vacío.");
    const com = comisionBanco(sale.b, sale.v, entra.v);
    if (!com) return falla(entra.celda, `No cuadra: salen ${cifra(sale.v, sale.b.moneda)} y entran ${cifra(entra.v, entra.b.moneda)}.`);
    return armar({ tipo: "transferencia", cuenta_id: sale.b.cuentaId, cuenta_destino_id: entra.b.cuentaId, medio_pago: "transferencia", importe: entra.v }, [...com, ...hijosAbono],
      `Traslado ${cifra(entra.v, entra.b.moneda)} de ${nombre(sale.b.cuentaId)} a ${nombre(entra.b.cuentaId)}${com.length ? `, comisión ${cifra(com[0].importe, sale.b.moneda)}` : ""}${textoAbono}`);
  }
  if (sale && importe > 0) {
    const com = comisionBanco(sale.b, sale.v, importe);
    if (!com) return falla("importe", `No cuadra: salen ${cifra(sale.v, sale.b.moneda)} del banco y entran ${cifra(importe, caja.moneda)} a efectivo.`);
    return armar({ tipo: "transferencia", cuenta_id: sale.b.cuentaId, cuenta_destino_id: caja.id, medio_pago: "transferencia", importe }, [...com, ...hijosAbono],
      `Retiro ${cifra(importe, caja.moneda)} de ${nombre(sale.b.cuentaId)} a efectivo${textoAbono}`);
  }
  if (entra && importe < 0) {
    if (!igual(-importe, entra.v)) return falla("importe", `No cuadra: salen ${cifra(importe, caja.moneda)} de efectivo y entran ${cifra(entra.v, entra.b.moneda)} al banco.`);
    return armar({ tipo: "transferencia", cuenta_id: caja.id, cuenta_destino_id: entra.b.cuentaId, medio_pago: "transferencia", importe: entra.v }, hijosAbono,
      `Depósito ${cifra(entra.v, entra.b.moneda)} de efectivo a ${nombre(entra.b.cuentaId)}${textoAbono}`);
  }
  if ((entra && importe > 0) || (sale && importe < 0)) {
    return falla("importe", "El efectivo y el banco no pueden subir o bajar a la vez: revise los signos o use dos filas.");
  }
  if (sale) {
    if (menor) {
      return armar({ tipo: "transferencia", cuenta_id: sale.b.cuentaId, cuenta_destino_id: menor.id, medio_pago: "transferencia", importe: sale.v }, hijosAbono,
        `Entrega ${cifra(sale.v, sale.b.moneda)} de ${nombre(sale.b.cuentaId)} a ${menor.nombre}${textoAbono}`);
    }
    return armar({ tipo: "egreso", cuenta_id: sale.b.cuentaId, cuenta_destino_id: null, medio_pago: "transferencia", importe: sale.v }, hijosAbono,
      `Sale ${cifra(sale.v, sale.b.moneda)} de ${nombre(sale.b.cuentaId)}${textoAbono}`);
  }
  if (entra) {
    return armar({ tipo: "ingreso", cuenta_id: entra.b.cuentaId, cuenta_destino_id: null, medio_pago: "transferencia", importe: entra.v }, hijosAbono,
      `Entra ${cifra(entra.v, entra.b.moneda)} a ${nombre(entra.b.cuentaId)}${textoAbono}`);
  }
  if (importe !== 0) {
    if (menor) {
      if (importe > 0) return noAdmite("ingreso");
      return armar({ tipo: "transferencia", cuenta_id: caja.id, cuenta_destino_id: menor.id, medio_pago: "efectivo", importe: -importe }, hijosAbono,
        `Entrega ${cifra(importe, caja.moneda)} en efectivo a ${menor.nombre}${menor.responsable_id ? " (queda por confirmar)" : ""}${textoAbono}`);
    }
    return importe > 0
      ? armar({ tipo: "ingreso", cuenta_id: caja.id, cuenta_destino_id: null, medio_pago: "efectivo", importe }, hijosAbono, `Entra ${cifra(importe, caja.moneda)} a efectivo${textoAbono}`)
      : armar({ tipo: "egreso", cuenta_id: caja.id, cuenta_destino_id: null, medio_pago: "efectivo", importe: -importe }, hijosAbono, `Sale ${cifra(importe, caja.moneda)} de efectivo${textoAbono}`);
  }
  // 4) Solo llegó el abono de Culqi
  if (hijosAbono.length === 1) {
    const { descripcion: _, subcategoria_id: __, ...p } = hijosAbono[0];
    void _; void __;
    return armar(p, [], `Abono de Culqi ${cifra(abonos[0].v, abonos[0].b.moneda)} a ${nombre(abonos[0].b.cuentaId)}`);
  }
  return falla("importe", "Escriba el importe o el monto del banco.");
}

/* ------------------------------------------------------------------ */
/* De los movimientos guardados a las filas de la hoja                  */
/* ------------------------------------------------------------------ */
export interface FilaHoja {
  id: number;
  fecha: string;
  negocioId: number;
  empresa: string;
  concepto: string;
  detalle1: string;
  detalle2: string;
  responsable: string;
  comprobante: string;
  /** Efecto en el efectivo (o la caja). 0 = celda vacía. */
  importe: number;
  saldo: number;
  /** Celdas de bancos con monto. */
  bancos: Record<string, number>;
  /** Saldo de cada banco después de la fila, en el orden de los bloques. */
  saldos: number[];
  general: number;
  estado: "confirmado" | "pendiente" | "rechazado";
  anulado: boolean;
  motivo: string | null;
  /** La registró el usuario: puede corregirla. */
  propia: boolean;
}

export interface Inicio {
  caja: number;
  bancos: number[];
}

function conceptoDe(categorias: Categoria[]) {
  const mapa = new Map<number, { concepto: string; detalle: string }>();
  for (const c of categorias) for (const s of c.subcategorias) mapa.set(s.id, { concepto: c.nombre, detalle: s.nombre === SIN_DETALLE ? "" : s.nombre });
  return (id: number | null) => (id ? mapa.get(id) : undefined);
}

/** Movimientos (antiguo → nuevo) en filas de la hoja del flujo mayor, con el saldo de cada cuenta. */
export function filasMayor(movimientos: Movimiento[], ctx: ContextoHoja, inicio: Inicio, perfilId: string): FilaHoja[] {
  const bloques = bloquesDeBancos(ctx.cuentas);
  const deBanco = new Map(bloques.map((b, i) => [b.cuentaId, { b, i }]));
  const deCulqi = new Map(bloques.filter((b) => b.culqiId).map((b) => [b.culqiId!, b]));
  const hijos = new Map<number, Movimiento[]>();
  for (const m of movimientos) if (m.origen_id) hijos.set(m.origen_id, [...(hijos.get(m.origen_id) ?? []), m]);
  const concepto = conceptoDe(ctx.categorias);

  let saldo = inicio.caja;
  const saldos = [...inicio.bancos];
  const filas: FilaHoja[] = [];

  for (const m of movimientos) {
    if (m.origen_id) continue;
    const grupo = [m, ...(hijos.get(m.id) ?? [])];
    const celdas: Record<string, number> = {};
    const poner = (b: BloqueBanco, col: ColumnaBanco, v: number) => {
      const k = claveCelda(b.cuentaId, col);
      celdas[k] = redondear((celdas[k] ?? 0) + v);
    };
    let importe = 0;
    let culqiDirecto: BloqueBanco | null = null;

    for (const x of grupo) {
      const vale = !x.anulado && x.estado !== "rechazado";
      const origen = deBanco.get(x.cuenta_id);
      const destino = x.cuenta_destino_id ? deBanco.get(x.cuenta_destino_id) : undefined;

      // Saldos
      if (vale) {
        const signo = x.tipo === "ingreso" ? 1 : -1;
        if (x.cuenta_id === ctx.cajaId) saldo += signo * x.importe;
        if (origen) saldos[origen.i] += signo * x.importe;
        if (x.tipo === "transferencia" && x.estado === "confirmado") {
          if (x.cuenta_destino_id === ctx.cajaId) saldo += x.importe;
          if (destino) saldos[destino.i] += x.importe;
        }
      }

      // Celdas (también las de una fila anulada: se ven tachadas)
      if (x.cuenta_id === ctx.cajaId) importe += x.tipo === "ingreso" ? x.importe : -x.importe;
      else if (x.cuenta_destino_id === ctx.cajaId) importe += x.importe;

      if (x.tipo === "transferencia") {
        const culqiDestino = x.cuenta_destino_id ? deCulqi.get(x.cuenta_destino_id) : undefined;
        if (culqiDestino) poner(culqiDestino, "culqi", x.importe);
        else if (destino) {
          if (deCulqi.has(x.cuenta_id)) poner(destino.b, "real", x.importe);
          else if (x.medio_pago === "tarjeta" && destino.b.columnas.includes("culqi")) {
            // Registro anterior a «Culqi por depositar»: entró directo al banco, menos la comisión
            poner(destino.b, "culqi", x.importe);
            poner(destino.b, "real", x.importe);
            culqiDirecto = destino.b;
          } else if (x.medio_pago === "yape" && destino.b.columnas.includes("yape")) poner(destino.b, "yape", x.importe);
          else poner(destino.b, destino.b.columnas.includes("ingreso") ? "ingreso" : "egreso", x.importe);
        }
        if (origen) poner(origen.b, origen.b.columnas.includes("egreso") ? "egreso" : "ingreso", -x.importe);
      } else {
        const porCobrar = deCulqi.get(x.cuenta_id);
        if (porCobrar) {
          if (x.tipo === "ingreso") poner(porCobrar, "culqi", x.importe);
        } else if (origen) {
          if (x.tipo === "ingreso") {
            poner(origen.b, x.medio_pago === "yape" && origen.b.columnas.includes("yape") ? "yape" : origen.b.columnas.includes("ingreso") ? "ingreso" : "egreso", x.importe);
          } else if (culqiDirecto === origen.b && x.medio_pago === "tarjeta") poner(origen.b, "real", -x.importe);
          else poner(origen.b, origen.b.columnas.includes("egreso") ? "egreso" : "ingreso", -x.importe);
        }
      }
    }

    const k = concepto(m.subcategoria_id);
    filas.push({
      id: m.id, fecha: m.fecha, negocioId: m.negocio_id, empresa: empresaDe(ctx.negocios, m.negocio_id),
      concepto: k?.concepto ?? "Transferencias", detalle1: k?.detalle ?? "", detalle2: mayus(m.responsable ?? m.descripcion), responsable: "",
      comprobante: mayus(m.comprobante), importe: redondear(importe), saldo: redondear(saldo), bancos: celdas,
      saldos: saldos.map(redondear), general: redondear(bloques.reduce((s, b, i) => s + (b.enGeneral ? saldos[i] : 0), 0)),
      estado: m.estado, anulado: m.anulado, motivo: m.anulado ? m.anulado_motivo : m.nota_estado, propia: m.creado_por === perfilId && m.flujo === "mayor",
    });
  }
  return filas;
}

/** Movimientos (antiguo → nuevo) en filas de la hoja de caja menor. */
export function filasMenor(movimientos: Movimiento[], ctx: ContextoHoja, inicio: number, perfilId: string): FilaHoja[] {
  const concepto = conceptoDe(ctx.categorias);
  let saldo = inicio;
  return movimientos.filter((m) => !m.origen_id).map((m) => {
    const recibe = m.tipo === "transferencia" && m.cuenta_destino_id === ctx.cajaId;
    const importe = m.tipo === "ingreso" || recibe ? m.importe : -m.importe;
    const vale = !m.anulado && m.estado !== "rechazado" && !(recibe && m.estado === "pendiente");
    if (vale) saldo += importe;
    const k = recibe ? { concepto: INGRESA_FLUJO_MAYOR, detalle: "CAJA" } : concepto(m.subcategoria_id);
    return {
      id: m.id, fecha: m.fecha, negocioId: m.negocio_id, empresa: "", concepto: k?.concepto ?? "", detalle1: k?.detalle ?? "",
      detalle2: mayus(m.descripcion), responsable: mayus(m.responsable), comprobante: mayus(m.comprobante), importe, saldo: redondear(saldo),
      bancos: {}, saldos: [], general: 0, estado: m.estado, anulado: m.anulado, motivo: m.anulado ? m.anulado_motivo : m.nota_estado,
      propia: m.creado_por === perfilId && m.flujo === "menor",
    };
  });
}

/** Una fila guardada, lista para corregirla en la hoja. */
export function filaParaCorregir(f: FilaHoja): FilaEscrita {
  const texto = (n: number) => (n ? n.toFixed(2) : "");
  return {
    fecha: f.fecha, negocioId: f.negocioId, concepto: f.concepto, detalle1: f.detalle1, detalle2: f.detalle2, responsable: f.responsable,
    comprobante: f.comprobante, importe: texto(f.importe), bancos: Object.fromEntries(Object.entries(f.bancos).map(([k, v]) => [k, texto(v)])),
  };
}
