import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { BotonImprimir } from "@/components/boton-imprimir";
import { leerCatalogos, leerPyg } from "@/lib/cache";
import { armarCorte } from "@/lib/corte";
import { mesesDelInforme } from "@/lib/ejecutivo";
import { calcularResultado, mesesParciales, total as sumar } from "@/lib/pyg";
import { exigirModulo } from "@/lib/sesion";
import type { LineaPyg } from "@/lib/tipos";
import { fechaLarga, hoyLima, MESES, MESES_CORTOS, monto, porcentaje, nombreFormal } from "@/lib/utils";

export const metadata: Metadata = { title: "Estado de resultados · impresión" };

/** Logo de cada negocio para el impreso (versión a color, sobre fondo blanco). Consolidado: el de la corporación. */
const LOGO_IMPRESO: Record<string, { src: string; ancho: number; alto: number }> = {
  "las-flores": { src: "/logos/las-flores-black.png", ancho: 880, alto: 305 },
  umaru: { src: "/logos/umaru-color.png", ancho: 642, alto: 512 },
  mamina: { src: "/logos/mamina-color.png", ancho: 1334, alto: 655 },
  todos: { src: "/logos/corporacion-circle.png", ancho: 400, alto: 400 },
};

export default function PaginaImprimir({ searchParams }: PageProps<"/imprimir/estado-resultados">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm">Preparando el reporte…</p>}>
      <Reporte searchParams={searchParams} />
    </Suspense>
  );
}

const SECCIONES: { grupo: LineaPyg["grupo"]; subtotal: "ingresos" | "utilidadBruta" | "utilidadOperativa" | "antesImpuesto" | "utilidadNeta"; nombre: string }[] = [
  { grupo: "ingresos", subtotal: "ingresos", nombre: "INGRESOS TOTALES" },
  { grupo: "costo_ventas", subtotal: "utilidadBruta", nombre: "UTILIDAD BRUTA" },
  { grupo: "gasto_operativo", subtotal: "utilidadOperativa", nombre: "UTILIDAD OPERATIVA" },
  { grupo: "no_operativo", subtotal: "antesImpuesto", nombre: "UTILIDAD ANTES DE IMPUESTO" },
  { grupo: "impuesto", subtotal: "utilidadNeta", nombre: "UTILIDAD NETA" },
];

async function Reporte({ searchParams }: { searchParams: PageProps<"/imprimir/estado-resultados">["searchParams"] }) {
  await exigirModulo("estado-resultados");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const cat = await leerCatalogos();
  const hoy = hoyLima();
  const anio = Number(sp.anio) >= 2000 && Number(sp.anio) <= 2100 ? Number(sp.anio) : Number(hoy.slice(0, 4));
  const negocio = cat.negocios.find((n) => n.codigo === sp.negocio) ?? null;
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const r = calcularResultado(await leerPyg(anio, anio, negocio?.id ?? null), lineas, anio);
  // Igual que en pantalla: el mes en curso se ve, pero no suma
  const { meses: cerrados } = mesesDelInforme(armarCorte("anio", anio, 1), hoy);
  const parciales = mesesParciales(r).map((p) => p.mes).filter((m) => cerrados.includes(m));
  const suman = cerrados.filter((m) => !parciales.includes(m));
  const total = (a: number[]) => sumar(a.filter((_, i) => suman.includes(i + 1)));
  const mesHoy = Number(hoy.slice(5, 7));
  const aparte = anio === Number(hoy.slice(0, 4)) && !cerrados.includes(mesHoy) ? mesHoy : null;
  const ing = total(r.ingresos);
  // Como en pantalla: solo los cinco totales, salvo que se pida el detalle
  const conDetalle = sp.detalle === "1";
  const otra = new URLSearchParams({ anio: String(anio), ...(negocio ? { negocio: negocio.codigo } : {}), ...(conDetalle ? {} : { detalle: "1" }) });
  const n = (v: number) => (Math.abs(v) < 0.005 ? "—" : `${v < 0 ? "(" : ""}${monto(Math.abs(v))}${v < 0 ? ")" : ""}`);

  return (
    <main className="mx-auto max-w-[1400px] bg-white p-8 text-[11px] text-black print:p-0">
      <div className="no-imprimir mb-6 flex items-center justify-end gap-4">
        <Link href={`/imprimir/estado-resultados?${otra}`} className="text-sm font-medium text-primario hover:underline">{conDetalle ? "Solo los totales" : "Incluir el detalle"}</Link>
        <BotonImprimir /></div>
      <header className="mb-5 flex items-center gap-4 border-b-2 border-black pb-3">
        {(() => {
          const logo = LOGO_IMPRESO[negocio?.codigo ?? "todos"] ?? LOGO_IMPRESO.todos;
          return <Image src={logo.src} alt={negocio?.nombre ?? "Las Flores"} width={logo.ancho} height={logo.alto} className="h-12 w-auto" />;
        })()}
        <div className="flex-1">
          <h1 className="text-lg font-bold">ESTADO DE PÉRDIDAS Y GANANCIAS {anio}</h1>
          <p>{negocio ? nombreFormal(negocio) : "Todos los negocios · consolidado"} · Expresado en soles</p>
        </div>
        <p className="text-right">Emitido: {fechaLarga(hoy)}<br />Confidencial · uso interno</p>
      </header>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-black">
            <th className="py-1 text-left">Concepto</th>
            {MESES_CORTOS.map((m, i) => <th key={m} className="px-1 text-right">{m}{i + 1 === aparte ? " *" : parciales.includes(i + 1) ? " **" : ""}</th>)}
            <th className="px-1 text-right">Total</th>
            <th className="px-1 text-right">%</th>
          </tr>
        </thead>
        <tbody>
          {SECCIONES.map((s) => (
            <Fragment key={s.grupo}>
              {conDetalle && lineas.filter((l) => l.grupo === s.grupo).map((l) => {
                const v = r.lineas[l.codigo];
                if (v.every((x) => Math.abs(x) < 0.005)) return null;
                return (
                  <tr key={l.codigo} className="border-b border-gray-200">
                    <td className="py-0.5 pl-3">{l.nombre}</td>
                    {v.map((x, i) => <td key={i} className="px-1 text-right tabular-nums">{n(x)}</td>)}
                    <td className="px-1 text-right font-semibold tabular-nums">{n(total(v))}</td>
                    <td className="px-1 text-right tabular-nums">{ing ? porcentaje(Math.abs(total(v)) / ing) : "—"}</td>
                  </tr>
                );
              })}
              <tr className="border-y border-black bg-gray-100 font-bold">
                <td className="py-1">{s.nombre}</td>
                {r[s.subtotal].map((x, i) => <td key={i} className="px-1 text-right tabular-nums">{n(x)}</td>)}
                <td className="px-1 text-right tabular-nums">{n(total(r[s.subtotal]))}</td>
                <td className="px-1 text-right tabular-nums">{ing ? porcentaje(total(r[s.subtotal]) / ing) : "—"}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {parciales.length > 0 && <p className="mt-2">** Mes con ventas sin gastos, o con gastos sin ventas: se muestra, pero no suma en el total.</p>}
      {aparte && <p className="mt-2">* {MESES[aparte - 1]} está en curso: se muestra, pero no suma en el total.</p>}
    </main>
  );
}
