import type { Metadata } from "next";
import { ChartColumn } from "lucide-react";
import { ScoreCard } from "@/components/administracion/score-card";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { contextoAdministracion } from "@/lib/administracion-servidor";
import { leerCierres } from "@/lib/cache";
import { indiceCierres } from "@/lib/cierres";
import { EMPRESA_EXCEL } from "@/lib/hojas";
import { leerScoreCard } from "@/lib/score-card-servidor";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Score Card" };

export default function PaginaScoreCard({ searchParams }: PageProps<"/score-card">) {
  return <Contenido searchParams={searchParams} />;
}

/** El análisis «Score Card» de administración: ventas, comparación entre años, clientes y objetivos. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/score-card">["searchParams"] }) {
  const perfil = await exigirModulo("score-card");
  const ctx = await contextoAdministracion(perfil, (await searchParams) as Record<string, string | undefined>);
  if (!ctx.negocio) {
    return <Tarjeta><EstadoVacio icono={ChartColumn} titulo="Su usuario no tiene empresa asignada" texto="Pida a gerencia que le asigne su empresa." /></Tarjeta>;
  }
  const negocio = ctx.negocio;
  const [datos, cierres] = await Promise.all([leerScoreCard(negocio.id), leerCierres()]);
  const indice = indiceCierres(cierres);
  const cerrados = (datos?.clientes ?? []).map((c) => `${c.anio}-${String(c.mes).padStart(2, "0")}`).filter((p) => indice.cerrado("administracion", negocio.id, p));

  return (
    <>
      <EncabezadoPagina
        titulo="Score Card"
        acciones={ctx.editable ? undefined : (
          <SelectorRuta etiqueta="Empresa" valor={`/score-card?empresa=${negocio.codigo}`}
            opciones={ctx.negocios.map((n) => ({ valor: `/score-card?empresa=${n.codigo}`, texto: n.nombre }))}
            className="h-9 w-[210px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta" />
        )}
      />
      {!datos ? (
        <Tarjeta><EstadoVacio icono={ChartColumn} titulo="Falta preparar la base de datos" texto="Ejecute database/54_score_card.sql en Supabase." /></Tarjeta>
      ) : !datos.ventas.length && !datos.resumen.length ? (
        <Tarjeta><EstadoVacio icono={ChartColumn} titulo={`${negocio.nombre} aún no tiene ventas registradas`} /></Tarjeta>
      ) : (
        <ScoreCard key={negocio.id} datos={datos} empresa={EMPRESA_EXCEL[negocio.codigo] ?? negocio.nombre.toUpperCase()} hoy={ctx.hoy} registra={ctx.editable} cerrados={cerrados} />
      )}
    </>
  );
}
