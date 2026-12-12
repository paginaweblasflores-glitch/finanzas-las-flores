import type { Metadata } from "next";
import { Fragment } from "react";
import { FiltrosMovimientos } from "@/components/movimientos/controles";
import { TablaPaginada } from "@/components/paginacion";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { EncabezadoPagina, EstadoVacio, Insignia, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerCatalogos, leerEntregasPendientes, leerMovimientos, leerPyg, leerSaldos, leerSaldosAl } from "@/lib/cache";
import { calcularResultado, enteros, total } from "@/lib/ejecutivo";
import { SIN_DETALLE } from "@/lib/hojas";
import { efecto } from "@/lib/movimientos";
import { exigirModulo } from "@/lib/sesion";
import type { Cuenta } from "@/lib/tipos";
import { cx, hoyLima, monto, nombrePeriodo, periodoDe, periodoValido, rangoDePeriodo, soles } from "@/lib/utils";
import { Search } from "lucide-react";

export const metadata: Metadata = { title: "Tesorería" };

export default function PaginaCajaBancos({ searchParams }: PageProps<"/caja-bancos">) {
  return <Contenido searchParams={searchParams} />;
}

const GRUPOS: { tipo: Cuenta["tipo"]; titulo: string }[] = [
  { tipo: "banco", titulo: "Bancos" }, { tipo: "efectivo", titulo: "Efectivo" }, { tipo: "caja_menor", titulo: "Cajas menores" }, { tipo: "por_cobrar", titulo: "Por depositar (Culqi)" },
];
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : `${v < 0 ? "−" : ""}${monto(Math.abs(v))}`);
const th = "border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-xs font-semibold text-tinta-2";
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
    const r = calcularResultado(filasPyg, lineas, Math.floor(i / 12));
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
  const totalSoles = (k: "inicio" | "entra" | "sale" | "fin") => flujo.filter((f) => enSoles(f.c)).reduce((s, f) => s + f[k], 0);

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

  const posicion: [string, string, string][] = [
    ["Disponible", enteros(disponible), "Bancos, efectivo y cajas, en soles"],
    ["Días de operación cubiertos", dias === null ? "—" : String(dias), gastoMes ? `Gasto promedio de ${enteros(gastoMes)} al mes` : "Sin meses cerrados para calcular"],
    ["Por depositar", enteros(porDepositar), porDepositar < 0 ? "Culqi abonó más de lo registrado: revisar" : "Ventas con tarjeta que Culqi aún no abona"],
    ["En dólares", `US$ ${enteros(dolares, false)}`, "Banco y efectivo, sin convertir"],
    ["En camino a las cajas", enteros(transito), transito ? `${pendientes.length} por confirmar` : "Todo confirmado"],
  ];

  return (
    <div className="space-y-5">
      <EncabezadoPagina titulo="Tesorería" descripcion="Posición de caja de la corporación. La registran Gerencia Financiera y Contabilidad." acciones={<SelectorPeriodo periodo={periodo} actual={actual} ruta="/caja-bancos" params={sp} />} />

      <Tarjeta className="overflow-hidden">
        <dl className="grid sm:grid-cols-2 lg:grid-cols-5">
          {posicion.map(([t, v, d]) => (
            <div key={t} className="border-b border-r border-borde px-5 py-4 lg:border-b-0">
              <dt className="text-[13px] font-medium text-tinta-2">{t}</dt>
              <dd className="cifra mt-1 text-[22px] font-bold leading-tight tracking-tight">{v}</dd>
              <dd className="mt-1 text-[13px] text-tinta-3">{d}</dd>
            </div>
          ))}
        </dl>
      </Tarjeta>

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Flujo de caja por cuenta, ${nombrePeriodo(periodo).toLowerCase()}`} descripcion="Incluye traslados entre cuentas propias" />
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr>
                <th className={cx(th, "text-left")}>Cuenta</th><th className={cx(th, "text-right")}>Saldo anterior</th><th className={cx(th, "text-right")}>Entradas</th>
                <th className={cx(th, "text-right")}>Salidas</th><th className={cx(th, "text-right")}>Flujo neto</th><th className={cx(th, "text-right")}>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {GRUPOS.map((g) => {
                const de = flujo.filter((f) => f.c.tipo === g.tipo && (g.tipo !== "por_cobrar" || f.inicio || f.entra || f.sale));
                if (!de.length) return null;
                return (
                  <Fragment key={g.tipo}>
                    <tr><th colSpan={6} scope="rowgroup" className="border-b border-borde bg-superficie-2 px-4 py-2 text-left text-[13px] font-semibold">{g.titulo}</th></tr>
                    {de.map((f) => (
                      <tr key={f.c.id} className="hover:bg-superficie-2">
                        <th scope="row" className={cx(td, "text-left font-medium")}>{f.c.nombre}</th>
                        <td className={cx(td, "cifra text-right text-tinta-2")}>{cifra(f.inicio)}</td>
                        <td className={cx(td, "cifra text-right")}>{cifra(f.entra)}</td>
                        <td className={cx(td, "cifra text-right")}>{cifra(f.sale)}</td>
                        <td className={cx(td, "cifra text-right", f.entra + f.sale < -0.005 ? "text-peligro" : f.entra + f.sale > 0.005 ? "text-exito" : "")}>{cifra(f.entra + f.sale)}</td>
                        <td className={cx(td, "cifra whitespace-nowrap text-right font-semibold", f.fin < -0.005 && "text-peligro")}>{f.c.moneda === "USD" ? "US$" : "S/"} {cifra(f.fin)}</td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-superficie-2 font-bold">
                <td className="px-4 py-3">Total en soles</td>
                <td className="cifra px-4 py-3 text-right">{cifra(totalSoles("inicio"))}</td><td className="cifra px-4 py-3 text-right">{cifra(totalSoles("entra"))}</td><td className="cifra px-4 py-3 text-right">{cifra(totalSoles("sale"))}</td>
                <td className="cifra px-4 py-3 text-right">{cifra(totalSoles("entra") + totalSoles("sale"))}</td><td className="cifra whitespace-nowrap px-4 py-3 text-right">S/ {cifra(totalSoles("fin"))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Tarjeta>

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo="Movimientos" descripcion={`${lista.length} en ${nombrePeriodo(periodo).toLowerCase()}, de los dos flujos. Solo consulta.`} />
        <FiltrosMovimientos
          tipos={[{ valor: "ingreso", texto: "Ingresos" }, { valor: "egreso", texto: "Egresos" }, { valor: "transferencia", texto: "Traslados y entregas" }]}
          categorias={cat.categorias.map((c) => ({ valor: String(c.id), texto: `${c.nombre} (flujo ${c.flujo}, ${c.tipo})` }))}
          cuentas={cuentas.map((c) => ({ valor: String(c.id), texto: c.nombre }))}
        />
        {lista.length ? (
          <TablaPaginada
            className="w-full min-w-[980px] text-[13px]"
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
      </Tarjeta>
    </div>
  );
}
