import type { Metadata } from "next";
import { DineroPorCuenta, type GrupoDinero } from "@/components/dinero-por-cuenta";
import { TablaDinamica } from "@/components/tabla-dinamica";
import { EncabezadoPagina } from "@/components/ui";
import { leerCatalogos, leerCubo, leerRango, leerSaldosAl } from "@/lib/cache";
import { empresaDe, esTraslado } from "@/lib/hojas";
import { contextoHoja } from "@/lib/hojas-servidor";
import { exigirModulo } from "@/lib/sesion";
import { hoyLima, periodoDe, rangoDePeriodo } from "@/lib/utils";

export const metadata: Metadata = { title: "Tabla dinámica" };

export default function PaginaResumen({ searchParams }: PageProps<"/resumen">) {
  return <Contenido searchParams={searchParams} />;
}

const fechaValida = (f: string | undefined) => (f && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) ? f : null);

/** Las tablas dinámicas de los Excel: conceptos y detalles sumados por empresa, mes, día o cuenta. Sin gráficos. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/resumen">["searchParams"] }) {
  const perfil = await exigirModulo("resumen");
  const sp = (await searchParams) as Record<string, string | undefined>;
  // Gerencia ve los dos flujos juntos; cada contadora, el suyo
  const flujo = perfil.rol === "gerente" ? "total" : perfil.rol === "flujo_mayor" ? "mayor" : "menor";
  const hoy = hoyLima();
  const rango = await leerRango(flujo === "total" ? null : flujo);
  // Sin elegir: el mes actual, o el último que tenga registros
  const mes = rangoDePeriodo(rango && rango.ultima < hoy ? periodoDe(rango.ultima) : periodoDe(hoy));
  let desde = fechaValida(sp.desde) ?? mes.desde;
  let hasta = fechaValida(sp.hasta) ?? mes.hasta;
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  // Rangos largos: se suma por mes para que responda al instante (sin el detalle de cada nombre)
  const porMes = Date.parse(hasta) - Date.parse(desde) > 100 * 864e5;
  // Por mes, los extremos se redondean a meses completos
  if (porMes) [desde, hasta] = [`${desde.slice(0, 7)}-01`, rangoDePeriodo(hasta.slice(0, 7)).hasta];

  const [cat, cubo, saldos] = await Promise.all([
    leerCatalogos(),
    flujo === "total"
      ? Promise.all([leerCubo(desde, hasta, "mayor", porMes), leerCubo(desde, hasta, "menor", porMes)]).then((p) => p.flat())
      : leerCubo(desde, hasta, flujo, porMes),
    leerSaldosAl(desde),
  ]);
  const tipos = new Map(cat.cuentas.map((c) => [c.id, c.tipo]));
  const filas = flujo === "total" ? cubo.map((f) => ({ ...f, traslado: esTraslado(f, tipos.get(f.cuenta)) })) : cubo;
  const caja = flujo === "total" ? 0 : contextoHoja(cat, flujo, "soles", perfil.id)?.cajaId ?? 0;
  const cuentas = cat.cuentas.filter((c) => (flujo === "menor" ? c.id === caja : (flujo === "total" || c.flujo === "mayor") && c.activo));
  const inicioDe = (c: (typeof cuentas)[number]) => saldos?.[c.id] ?? c.saldo_inicial;

  const movido = new Map<number, number>();
  for (const f of filas) movido.set(f.cuenta, (movido.get(f.cuenta) ?? 0) + f.importe);
  const grupo = (titulo: string, moneda: GrupoDinero["moneda"], si: (c: (typeof cuentas)[number]) => boolean): GrupoDinero => ({
    titulo, moneda,
    cuentas: cuentas.filter((c) => (moneda === "US$") === (c.moneda === "USD") && si(c))
      .map((c) => ({ id: c.id, nombre: c.nombre, inicio: inicioDe(c), movimiento: movido.get(c.id) ?? 0 }))
      .filter((c) => moneda !== "S/" || c.inicio || c.movimiento),
  });
  const dinero = flujo !== "total" ? [] : [
    grupo("Bancos", "S/", (c) => c.tipo === "banco"), grupo("Efectivo", "S/", (c) => c.tipo === "efectivo"), grupo("Cajas menores", "S/", (c) => c.tipo === "caja_menor"),
    grupo("Por depositar (Culqi)", "S/", (c) => c.tipo === "por_cobrar"), grupo("En dólares", "US$", () => true),
  ].filter((g) => g.cuentas.length);
  const corte = hasta < hoy ? hasta : hoy;
  const negocios = cat.negocios.filter((n) => n.activo).map((n) => ({ id: n.id, codigo: n.codigo, nombre: empresaDe(cat.negocios, n.id) }));

  return (
    <div className="space-y-4">
      <EncabezadoPagina titulo="Tabla dinámica" descripcion={flujo === "total" ? "Flujo mayor y flujo menor juntos: ingresos, gastos y saldos del mes o del año." : flujo === "menor" ? "Flujo de caja agrupado por concepto y detalle." : "Flujo mayor agrupado por concepto, detalle y empresa."} />
      <TablaDinamica
        key={`${desde}${hasta}`}
        flujo={flujo}
        filas={filas}
        porMes={porMes}
        desde={desde}
        hasta={hasta}
        hoy={hoy}
        desdeAnio={Number((rango?.primera ?? hoy).slice(0, 4))}
        negocios={flujo === "menor" ? [] : negocios}
        empresaInicial={negocios.find((n) => n.codigo === sp.empresa)?.id ?? null}
        cajaId={caja}
        cuentas={cuentas.map((c) => ({ id: c.id, nombre: c.nombre, moneda: c.moneda, flujo: c.flujo, inicio: inicioDe(c) }))}
        dinero={dinero.length > 0 && <DineroPorCuenta grupos={dinero} al={`al ${corte.split("-").reverse().join("/")}`} />}
        empresas={Object.fromEntries(cat.negocios.map((n) => [n.id, empresaDe(cat.negocios, n.id)]))}
      />
    </div>
  );
}
