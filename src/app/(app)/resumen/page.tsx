import type { Metadata } from "next";
import { TablaDinamica } from "@/components/tabla-dinamica";
import { EncabezadoPagina } from "@/components/ui";
import { leerCatalogos, leerCubo, leerSaldosAl } from "@/lib/cache";
import { empresaDe } from "@/lib/hojas";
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
  const flujo = perfil.rol === "flujo_mayor" ? "mayor" : "menor";
  const hoy = hoyLima();
  const mes = rangoDePeriodo(periodoDe(hoy));
  let desde = fechaValida(sp.desde) ?? mes.desde;
  let hasta = fechaValida(sp.hasta) ?? mes.hasta;
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  // Rangos largos: se suma por mes para que responda al instante (sin el detalle de cada nombre)
  const porMes = Date.parse(hasta) - Date.parse(desde) > 100 * 864e5;
  // Por mes, los extremos se redondean a meses completos
  if (porMes) [desde, hasta] = [`${desde.slice(0, 7)}-01`, rangoDePeriodo(hasta.slice(0, 7)).hasta];

  const [cat, filas, saldos] = await Promise.all([leerCatalogos(), leerCubo(desde, hasta, flujo, porMes), leerSaldosAl(desde)]);
  const caja = contextoHoja(cat, flujo, "soles", perfil.id)?.cajaId ?? 0;
  const cuentas = cat.cuentas.filter((c) => (flujo === "menor" ? c.id === caja : c.flujo === "mayor" && c.activo));

  return (
    <div className="space-y-4">
      <EncabezadoPagina titulo="Tabla dinámica" descripcion={flujo === "menor" ? "Flujo de caja agrupado por concepto y detalle." : "Flujo mayor agrupado por concepto, detalle y empresa."} />
      <TablaDinamica
        key={`${desde}${hasta}`}
        flujo={flujo}
        filas={filas}
        porMes={porMes}
        desde={desde}
        hasta={hasta}
        hoy={hoy}
        cajaId={caja}
        cuentas={cuentas.map((c) => ({ id: c.id, nombre: c.nombre, moneda: c.moneda, inicio: saldos?.[c.id] ?? c.saldo_inicial }))}
        empresas={Object.fromEntries(cat.negocios.map((n) => [n.id, empresaDe(cat.negocios, n.id)]))}
      />
    </div>
  );
}
