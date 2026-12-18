import type { Metadata } from "next";
import { Users } from "lucide-react";
import { CuadreFlujo } from "@/components/administracion/cuadre-flujo";
import { DescargarPlanilla } from "@/components/administracion/excel-administracion";
import { HojaPlanilla } from "@/components/administracion/hoja-planilla";
import { SelectorRuta } from "@/components/selector-ruta";
import { BotonCerrarMes } from "@/components/cierre-mes";
import { EncabezadoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { leerCuadre, leerPersonal, leerPlanilla } from "@/lib/administracion";
import { contextoAdministracion } from "@/lib/administracion-servidor";
import { EMPRESA_EXCEL } from "@/lib/hojas";
import { leerCatalogos } from "@/lib/cache";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Planillas" };

export default function PaginaPlanillas({ searchParams }: PageProps<"/planillas">) {
  return <Contenido searchParams={searchParams} />;
}

/** Planilla del mes de cada empresa, por área: administrativa, producción, ventas y apoyo. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/planillas">["searchParams"] }) {
  const perfil = await exigirModulo("planillas");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const ctx = await contextoAdministracion(perfil, sp);
  if (!ctx.negocio) {
    return <Tarjeta><EstadoVacio icono={Users} titulo="Su usuario no tiene empresa asignada" texto="Pida a gerencia que le asigne la empresa cuya planilla registra." /></Tarjeta>;
  }
  const negocio = ctx.negocio;
  const nombreEmpresa = EMPRESA_EXCEL[negocio.codigo] ?? negocio.nombre.toUpperCase();
  const [filas, personal, cuadre] = await Promise.all([
    leerPlanilla(negocio.id, ctx.anio, ctx.mes),
    ctx.editable ? leerPersonal(negocio.id, ctx.anio, ctx.mes) : [],
    // Gerencia: la planilla a pagar contra lo pagado en PLANILLA del flujo menor
    ctx.editable ? null : leerCatalogos().then((cat) => leerCuadre("planilla", negocio.id, ctx.anio,
      cat.categorias.filter((c) => c.flujo === "menor" && c.tipo === "egreso" && c.nombre.trim().toUpperCase() === "PLANILLA").flatMap((c) => c.subcategorias.map((s) => s.id)),
      cat.cuentas.filter((c) => c.moneda === "PEN").map((c) => c.id))),
  ]);

  return (
    <>
      <EncabezadoPagina
        titulo="Planillas"
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {!ctx.editable && (
              <SelectorRuta etiqueta="Empresa" valor={`/planillas?periodo=${ctx.periodo}&empresa=${negocio.codigo}`}
                opciones={ctx.negocios.map((n) => ({ valor: `/planillas?periodo=${ctx.periodo}&empresa=${n.codigo}`, texto: n.nombre }))}
                className="h-9 w-[210px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta" />
            )}
            <BotonCerrarMes pendientes={ctx.porCerrar} />
            {filas && <DescargarPlanilla filas={filas} periodo={ctx.periodo} empresa={nombreEmpresa} />}
          </div>
        }
      />
      {filas === null
        ? <Tarjeta><EstadoVacio icono={Users} titulo="Falta preparar la base de datos" texto="Ejecute database/17_administracion.sql en Supabase." /></Tarjeta>
        : (
          <div className="space-y-4">
            <HojaPlanilla filas={filas} personal={personal} periodo={ctx.periodo} anios={ctx.anios} empresa={ctx.empresa} nombreEmpresa={nombreEmpresa} registra={ctx.editable} cerrado={ctx.cerrado} />
            {cuadre && <CuadreFlujo titulo={`Cuadre con flujo menor de ${negocio.nombre}`} anio={ctx.anio} meses={cuadre} registrado="Planilla a pagar" flujo="Pagado en PLANILLA (flujo menor)" />}
          </div>
        )}
    </>
  );
}
