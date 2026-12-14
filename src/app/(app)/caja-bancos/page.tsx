import type { Metadata } from "next";
import { FiltrosMovimientos } from "@/components/movimientos/controles";
import { FilaPlegable, SeccionPlegable } from "@/components/plegable";
import { TablaPaginada } from "@/components/paginacion";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { EncabezadoPagina, EstadoVacio, Indicadores, Insignia, tabla, Tarjeta, TituloTarjeta, type Indicador } from "@/components/ui";
import { leerCatalogos, leerEntregasPendientes, leerMovimientos, leerPyg, leerSaldos, leerSaldosAl } from "@/lib/cache";
import { calcularResultado, enteros, total } from "@/lib/ejecutivo";
import { soloCompletos } from "@/lib/pyg";
import { SIN_DETALLE } from "@/lib/hojas";
import { efecto } from "@/lib/movimientos";
import { exigirModulo } from "@/lib/sesion";
import type { Cuenta } from "@/lib/tipos";
import { cx, hoyLima, monto, nombrePeriodo, periodoDe, periodoValido, rangoDePeriodo, soles } from "@/lib/utils";
import { CalendarClock, CreditCard, Search, Truck, Wallet } from "lucide-react";

export const metadata: Metadata = { title: "Tesorería" };

export default function PaginaCajaBancos({ searchParams }: PageProps<"/caja-bancos">) {
  return <Contenido searchParams={searchParams} />;
}

const GRUPOS: { tipo: Cuenta["tipo"]; titulo: string }[] = [
  { tipo: "banco", titulo: "Bancos" }, { tipo: "efectivo", titulo: "Efectivo" }, { tipo: "caja_menor", titulo: "Cajas menores" }, { tipo: "por_cobrar", titulo: "Por depositar (Culqi)" },
];
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : `${v < 0 ? "−" : ""}${monto(Math.abs(v))}`);
const { th } = tabla;
const td = "border-b border-borde/70 px-4 py-2.5";

/** Posición de caja de la corporación: cuánto hay, dónde, para cuántos días alcanza y cada movimiento, solo para consultar. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/caja-bancos">["searchParams"] }) {
  await exigirModulo("caja-bancos");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const hoy = hoyLima();
  const actual = periodoDe(hoy);
  const periodo = periodoValido(sp.periodo, actual);
  const { desde, hasta } = rangoDePeriodo(periodo);
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const [cat, saldos, pendientes, saldosAl, delMes, filasPyg] = await Promise.all([
    leerCatalogos(), leerSaldos(), leerEntregasPendientes(), leerSaldosAl(desde), leerMovimientos({ desde, hasta }), leerPyg(anioHoy - 1, anioHoy, null),
  ]);

  // ---- Posición de hoy ----
  const cuentas = cat.cuentas.filter((c) => c.activo);
  const hoyDe = (id: number) => saldos.find((s) => s.cuenta_id === id)?.saldo ?? 0;
  const suma = (f: (c: Cuenta) => boolean) => cuentas.filter(f).reduce((s, c) => s + hoyDe(c.id), 0);
  const enSoles = (c: Cuenta) => c.moneda === "PEN";
  const disponible = suma((c) => enSoles(c) && c.tipo !== "por_cobrar");
  const porDepositar = suma((c) => enSoles(c) && c.tipo === "por_cobrar");
  const dolares = suma((c) => !enSoles(c));
  const transito = pendientes.reduce((s, p) => s + p.importe, 0);

  // ---- Cobertura: gasto mensual promedio de los últimos 3 meses cerrados ----
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const gastos = [1, 2, 3].map((k) => {
    const i = anioHoy * 12 + mesHoy - 1 - k;
    const r = soloCompletos(calcularResultado(filasPyg, lineas, Math.floor(i / 12)));
    const m = i % 12;
    return r.ingresos[m] - r.utilidadNeta[m];
  }).filter((v) => v > 0);
  const gastoMes = gastos.length ? total(gastos) / gastos.length : 0;
  const dias = gastoMes ? Math.max(0, Math.round((disponible / gastoMes) * 30)) : null;

  // ---- Flujo del mes por cuenta ----
  const flujo = cuentas.map((c) => {
    const inicio = saldosAl?.[c.id] ?? c.saldo_inicial;
    let entra = 0;
    let sale = 0;
    for (const m of delMes) {
      if (m.cuenta_id !== c.id && m.cuenta_destino_id !== c.id) continue;
      const v = efecto(m, c.id);
      if (v > 0) entra += v;
      else sale += v;
    }
    return { c, inicio, entra, sale, fin: inicio + entra + sale };
  });

  // ---- Consulta de movimientos ----
  const texto = (sp.q ?? "").trim().toLowerCase();
  const categoria = Number(sp.categoria) || null;
  const cuenta = Number(sp.cuenta) || null;
  const concepto = new Map(cat.categorias.flatMap((k) => k.subcategorias.map((s) => [s.id, { id: k.id, nombre: k.nombre, detalle: s.nombre === SIN_DETALLE ? "" : s.nombre }] as const)));
  const nombre = (id: number | null) => cat.cuentas.find((c) => c.id === id)?.nombre ?? "";
  const lista = delMes.filter((m) =>
    (!sp.tipo || m.tipo === sp.tipo) && (!categoria || concepto.get(m.subcategoria_id ?? 0)?.id === categoria) && (!cuenta || m.cuenta_id === cuenta || m.cuenta_destino_id === cuenta) &&
    (!texto || [m.descripcion, m.responsable, m.comprobante].some((v) => v?.toLowerCase().includes(texto))),
  );

  const principales: Indicador[] = [
    { nombre: "Dinero disponible hoy", valor: enteros(disponible), color: "neta", icono: Wallet, pie: `Bancos, efectivo y cajas${dolares ? `, más US$ ${enteros(dolares, false)}` : ""}` },
    { nombre: "Alcanza para", valor: dias === null ? "—" : `${dias} días`, color: "ingresos", icono: CalendarClock, pie: gastoMes ? `Con un gasto de ${enteros(gastoMes)} al mes` : "Falta un mes completo para calcular" },
    { nombre: "Culqi por depositar", valor: enteros(porDepositar), color: "operativa", icono: CreditCard, pie: porDepositar < 0 ? "Culqi abonó más de lo registrado: revisar" : "Ventas con tarjeta aún no abonadas" },
    { nombre: "En camino a las cajas", valor: enteros(transito), color: "bruta", icono: Truck, pie: transito ? `${pendientes.length} por confirmar` : "Todo confirmado" },
  ];
  const celdas = (x: { inicio: number; entra: number; sale: number; fin: number }, moneda: string, clase: string, oscura = false) => (
    <>
      <td className={cx(clase, "max-sm:hidden", !oscura && "text-tinta-2")}>{cifra(x.inicio)}</td>
      <td className={cx(clase, "max-sm:hidden")}>{cifra(x.entra)}</td>
      <td className={cx(clase, "max-sm:hidden", x.sale < -0.005 && (oscura ? "text-neta-peligro" : "text-peligro"))}>{cifra(x.sale)}</td>
      <td className={cx(clase, "font-bold", x.fin < -0.005 && (oscura ? "text-neta-peligro" : "text-peligro"))}>{moneda} {cifra(x.fin)}</td>
    </>
  );
  const sumar = (lista: typeof flujo) => lista.reduce((s, f) => ({ inicio: s.inicio + f.inicio, entra: s.entra + f.entra, sale: s.sale + f.sale, fin: s.fin + f.fin }), { inicio: 0, entra: 0, sale: 0, fin: 0 });
  const grupos = [
    ...GRUPOS.map((g) => ({ titulo: g.titulo, moneda: "S/", de: flujo.filter((f) => enSoles(f.c) && f.c.tipo === g.tipo && (g.tipo !== "por_cobrar" || f.inicio || f.entra || f.sale)) })),
    { titulo: "En dólares", moneda: "US$", de: flujo.filter((f) => !enSoles(f.c) && (f.c.tipo !== "por_cobrar" || f.inicio || f.entra || f.sale)) },
  ].filter((g) => g.de.length);
  const hayFiltro = ["q", "tipo", "categoria", "cuenta"].some((k) => sp[k]);

  return (
    <div className="space-y-5">
      <EncabezadoPagina titulo="Tesorería" descripcion="Posición de caja de la corporación. La registran Gerencia Financiera y Contabilidad." acciones={<SelectorPeriodo periodo={periodo} actual={actual} ruta="/caja-bancos" params={sp} />} />

      <Indicadores lista={principales} />

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Dinero por cuenta, ${nombrePeriodo(periodo).toLowerCase()}`} descripcion="Entradas y salidas incluyen traslados entre cuentas propias" />
        <div className="desplazable overflow-x-auto">
          <table className="w-full text-sm sm:min-w-[680px]">
            <thead>
              <tr>
                <th className={cx(th, "text-left")}>Dónde está</th><th className={cx(th, "text-right max-sm:hidden")}>Saldo anterior</th><th className={cx(th, "text-right max-sm:hidden")}>Entradas</th>
                <th className={cx(th, "text-right max-sm:hidden")}>Salidas</th><th className={cx(th, "text-right")}>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <FilaPlegable
                  key={g.titulo}
                  titulo={g.titulo}
                  celdas={celdas(sumar(g.de), g.moneda, tabla.td)}
                  detalle={g.de.map((f) => <tr key={f.c.id} className={tabla.filaDetalle}><th scope="row" className={tabla.thDetalle}>{f.c.nombre}</th>{celdas(f, g.moneda, tabla.tdDetalle)}</tr>)}
                />
              ))}
            </tbody>
            <tfoot><tr className={tabla.total}><th scope="row" className="py-3 pl-10 pr-3 text-left">Total en soles</th>{celdas(sumar(flujo.filter((f) => enSoles(f.c))), "S/", tabla.td, true)}</tr></tfoot>
          </table>
        </div>
      </Tarjeta>

      <SeccionPlegable key={`${periodo}${hayFiltro}`} abierta={hayFiltro} titulo="Buscar movimientos" descripcion={`${lista.length} en ${nombrePeriodo(periodo).toLowerCase()}, de los dos flujos. Solo consulta.`}>
        <FiltrosMovimientos
          tipos={[{ valor: "ingreso", texto: "Ingresos" }, { valor: "egreso", texto: "Egresos" }, { valor: "transferencia", texto: "Traslados y entregas" }]}
          categorias={cat.categorias.map((c) => ({ valor: String(c.id), texto: `${c.nombre} (flujo ${c.flujo}, ${c.tipo})` }))}
          cuentas={cuentas.map((c) => ({ valor: String(c.id), texto: c.nombre }))}
        />
        {lista.length ? (
          <TablaPaginada
            className="w-full min-w-[980px] text-sm"
            nombre="movimientos"
            encabezado={<tr>{["Fecha", "Cuenta", "Concepto", "Descripción", "Responsable", "Comprobante"].map((t) => <th key={t} className={cx(th, "text-left")}>{t}</th>)}<th className={cx(th, "text-right")}>Importe</th></tr>}
            filas={lista.map((m) => {
              const k = concepto.get(m.subcategoria_id ?? 0);
              return (
                <tr key={m.id} className={cx("hover:bg-superficie-2", (m.anulado || m.estado === "rechazado") && "text-tinta-3")}>
                  <td className={cx(td, "whitespace-nowrap")}>{m.fecha.split("-").reverse().join("/")}</td>
                  <td className={td}>{[nombre(m.cuenta_id), nombre(m.cuenta_destino_id)].filter(Boolean).join(" → ")}</td>
                  <td className={td}>{k?.nombre ?? "Transferencias"}{k?.detalle && <span className="text-tinta-3"> · {k.detalle}</span>} {m.anulado && <Insignia tono="peligro">Anulado</Insignia>}{m.estado === "pendiente" && <Insignia tono="aviso">Por confirmar</Insignia>}</td>
                  <td className={td}>{m.descripcion}</td><td className={td}>{m.responsable}</td><td className={cx(td, "whitespace-nowrap")}>{m.comprobante}</td>
                  <td className={cx(td, "cifra whitespace-nowrap text-right font-semibold", m.anulado ? "line-through" : m.tipo === "egreso" ? "text-peligro" : m.tipo === "ingreso" ? "text-exito" : "")}>
                    {m.tipo === "egreso" ? "−" : ""}{soles(m.importe, cat.cuentas.find((c) => c.id === m.cuenta_id)?.moneda)}
                  </td>
                </tr>
              );
            })}
          />
        ) : (
          <EstadoVacio icono={Search} titulo="Sin movimientos" texto="No hay registros con estos filtros en el mes elegido." />
        )}
      </SeccionPlegable>
    </div>
  );
}
