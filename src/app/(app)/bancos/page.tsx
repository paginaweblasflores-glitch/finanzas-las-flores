import type { Metadata } from "next";
import Link from "next/link";
import { PuntoMarca } from "@/components/punto-marca";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerCatalogos, leerMovimientos, leerSaldosAl } from "@/lib/cache";
import { empresaDe, SIN_DETALLE } from "@/lib/hojas";
import { efecto } from "@/lib/movimientos";
import { exigirModulo } from "@/lib/sesion";
import type { Cuenta } from "@/lib/tipos";
import { cx, hoyLima, monto, nombrePeriodo, periodoDe, periodoValido, rangoDePeriodo } from "@/lib/utils";

export const metadata: Metadata = { title: "Resumen de bancos" };

export default function PaginaBancos({ searchParams }: PageProps<"/bancos">) {
  return <Contenido searchParams={searchParams} />;
}

const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : `${v < 0 ? "-" : ""}${monto(Math.abs(v))}`);
const ORDEN: Record<Cuenta["tipo"], number> = { banco: 0, efectivo: 1, por_cobrar: 2, caja_menor: 3 };

/** Saldo de cada cuenta en el mes y, al elegir una, sus movimientos con el saldo fila por fila. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/bancos">["searchParams"] }) {
  await exigirModulo("bancos");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const actual = periodoDe(hoyLima());
  const periodo = periodoValido(sp.periodo, actual);
  const { desde, hasta } = rangoDePeriodo(periodo);
  const [cat, lista, saldosAl] = await Promise.all([leerCatalogos(), leerMovimientos({ flujo: "mayor", desde, hasta }), leerSaldosAl(desde)]);
  const movimientos = [...lista].reverse();

  const cuentas = cat.cuentas.filter((c) => c.flujo === "mayor" && c.activo).sort((a, b) => ORDEN[a.tipo] - ORDEN[b.tipo] || a.orden - b.orden);
  const resumen = cuentas
    .map((c) => {
      const inicio = saldosAl?.[c.id] ?? c.saldo_inicial;
      let entra = 0;
      let sale = 0;
      for (const m of movimientos) {
        if (m.cuenta_id !== c.id && m.cuenta_destino_id !== c.id) continue;
        const v = efecto(m, c.id);
        if (v > 0) entra += v;
        else sale += v;
      }
      return { c, inicio, entra, sale, fin: inicio + entra + sale };
    })
    // «Por depositar» solo aparece si tuvo movimiento
    .filter((r) => r.c.tipo !== "por_cobrar" || r.inicio || r.entra || r.sale);

  const elegida = cuentas.find((c) => c.id === Number(sp.cuenta)) ?? null;
  const url = (cuenta: string) => `/bancos?periodo=${periodo}${cuenta ? `&cuenta=${cuenta}` : ""}`;
  const concepto = new Map(
    cat.categorias.flatMap((k) => k.subcategorias.map((s) => [s.id, { concepto: k.nombre, detalle: s.nombre === SIN_DETALLE ? "" : s.nombre }] as const)),
  );

  const inicial = resumen.find((r) => r.c.id === elegida?.id)?.inicio ?? 0;
  let saldo = inicial;
  const filas: { m: (typeof movimientos)[number]; v: number; saldo: number }[] = [];
  if (elegida) {
    for (const m of movimientos) {
      if (m.cuenta_id !== elegida.id && m.cuenta_destino_id !== elegida.id) continue;
      const v = efecto(m, elegida.id);
      saldo += v;
      filas.push({ m, v, saldo });
    }
  }
  const soles = resumen.filter((r) => r.c.moneda === "PEN" && r.c.tipo === "banco");
  const suma = (k: "inicio" | "entra" | "sale" | "fin") => soles.reduce((s, r) => s + r[k], 0);

  const th = "border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-xs font-semibold text-cabecera-letra";
  const td = "border-b border-borde/70 px-4 py-2.5";

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Resumen de bancos"
        descripcion={nombrePeriodo(periodo)}
        acciones={
          <>
            <SelectorRuta
              etiqueta="Cuenta"
              valor={url(elegida ? String(elegida.id) : "")}
              opciones={[{ valor: url(""), texto: "Todas las cuentas" }, ...resumen.map((r) => ({ valor: url(String(r.c.id)), texto: r.c.nombre }))]}
              className="h-10 w-[250px] rounded-xl border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta"
            />
            <SelectorPeriodo periodo={periodo} actual={actual} ruta="/bancos" params={sp} />
          </>
        }
      />

      <Tarjeta className="overflow-hidden">
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm uppercase">
            <thead>
              <tr>
                <th className={cx(th, "text-left")}>Cuenta</th>
                <th className={cx(th, "text-left")}>Empresa</th>
                <th className={cx(th, "text-right")}>Saldo anterior</th>
                <th className={cx(th, "text-right")}>Ingresos</th>
                <th className={cx(th, "text-right")}>Egresos</th>
                <th className={cx(th, "text-right")}>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {resumen.map((r) => (
                <tr key={r.c.id} className={cx(elegida?.id === r.c.id ? "bg-primario-suave" : "hover:bg-superficie-2")}>
                  <td className={cx(td, "font-semibold")}>
                    <Link href={url(String(r.c.id))} scroll={false} className="hover:text-primario hover:underline"><PuntoMarca nombre={r.c.nombre} />{r.c.nombre}</Link>
                  </td>
                  <td className={cx(td, "text-tinta-2")}>{r.c.negocio_id ? empresaDe(cat.negocios, r.c.negocio_id) : "CONSORCIO"}</td>
                  <td className={cx(td, "cifra text-right text-tinta-2")}>{cifra(r.inicio)}</td>
                  <td className={cx(td, "cifra text-right")}>{cifra(r.entra)}</td>
                  <td className={cx(td, "cifra text-right", r.sale < 0 && "text-peligro")}>{cifra(r.sale)}</td>
                  <td className={cx(td, "cifra whitespace-nowrap text-right font-bold", r.fin < -0.005 && "text-peligro")}>{r.c.moneda === "USD" ? "US$" : "S/"} {cifra(r.fin)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="fila-neta bg-neta font-bold text-neta-letra">
                <td className="px-4 py-3" colSpan={2}>Total bancos en soles</td>
                <td className="cifra px-4 py-3 text-right">{cifra(suma("inicio"))}</td>
                <td className="cifra px-4 py-3 text-right">{cifra(suma("entra"))}</td>
                <td className="cifra px-4 py-3 text-right">{cifra(suma("sale"))}</td>
                <td className="cifra whitespace-nowrap px-4 py-3 text-right">S/ {cifra(suma("fin"))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Tarjeta>

      {elegida && (
        <Tarjeta className="overflow-hidden">
          <TituloTarjeta titulo={`Movimientos de ${elegida.nombre}`} descripcion={`${filas.length} en ${nombrePeriodo(periodo).toLowerCase()}`} />
          <div className="desplazable max-h-[70vh] overflow-auto">
            <table className="w-full min-w-[900px] text-sm uppercase">
              <thead className="sticky top-0 z-[1]">
                <tr>
                  {["Fecha", "Empresa", "Concepto", "Detalle 1", "Detalle 2", "Comprobante"].map((t) => <th key={t} className={cx(th, "text-left")}>{t}</th>)}
                  <th className={cx(th, "text-right")}>Importe</th>
                  <th className={cx(th, "text-right")}>Saldo</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-superficie-2 font-medium">
                  <td className={td} colSpan={7}>Saldo anterior</td>
                  <td className={cx(td, "cifra text-right")}>{cifra(inicial)}</td>
                </tr>
                {filas.map(({ m, v, saldo: s }) => {
                  const k = concepto.get(m.subcategoria_id ?? 0);
                  return (
                    <tr key={m.id} className={cx("hover:bg-superficie-2", (m.anulado || m.estado === "rechazado") && "text-tinta-3 line-through")}>
                      <td className={cx(td, "whitespace-nowrap")}>{m.fecha.split("-").reverse().join("/")}</td>
                      <td className={td}>{empresaDe(cat.negocios, m.negocio_id)}</td>
                      <td className={td}><PuntoMarca nombre={k?.concepto ?? ""} />{k?.concepto ?? "Transferencias"}</td>
                      <td className={td}>{k?.detalle}</td>
                      <td className={td}>{m.responsable ?? m.descripcion}</td>
                      <td className={cx(td, "whitespace-nowrap")}>{m.comprobante}</td>
                      <td className={cx(td, "cifra text-right font-medium", v < 0 && "text-peligro")}>{cifra(v)}</td>
                      <td className={cx(td, "cifra text-right")}>{cifra(s)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!filas.length && <p className="px-5 py-8 text-sm text-tinta-3">Esta cuenta no tuvo movimientos en el mes.</p>}
          </div>
        </Tarjeta>
      )}
    </div>
  );
}
