import type { Metadata } from "next";
import { Store } from "lucide-react";
import { CuadreFlujo } from "@/components/administracion/cuadre-flujo";
import { DescargarVentas } from "@/components/administracion/excel-administracion";
import { HojaVentas } from "@/components/administracion/hoja-ventas";
import { SelectorRuta } from "@/components/selector-ruta";
import { BotonCerrarMes } from "@/components/cierre-mes";
import { EncabezadoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { leerCuadre, leerMesVentas } from "@/lib/administracion";
import { contextoAdministracion } from "@/lib/administracion-servidor";
import { EMPRESA_EXCEL } from "@/lib/hojas";
import { leerCatalogos } from "@/lib/cache";
import { exigirModulo } from "@/lib/sesion";

export const metadata: Metadata = { title: "Ventas del día" };

export default function PaginaVentas({ searchParams }: PageProps<"/ventas">) {
  return <Contenido searchParams={searchParams} />;
}

/** La hoja «VENTAS POR DIA» de administración: una pestaña por mes, como su Excel. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/ventas">["searchParams"] }) {
  const perfil = await exigirModulo("ventas");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const ctx = await contextoAdministracion(perfil, sp);
  if (!ctx.negocio) {
    return <Tarjeta><EstadoVacio icono={Store} titulo="Su usuario no tiene empresa asignada" texto="Pida a gerencia que le asigne la empresa cuyas ventas registra." /></Tarjeta>;
  }
  const negocio = ctx.negocio;
  const nombreEmpresa = EMPRESA_EXCEL[negocio.codigo] ?? negocio.nombre.toUpperCase();
  const [datos, cuadre] = await Promise.all([
    leerMesVentas(negocio.id, ctx.anio, ctx.mes),
    // Gerencia: las ventas registradas contra los ingresos por ventas del flujo mayor
    ctx.editable ? null : leerCatalogos().then((cat) => leerCuadre("ventas", negocio.id, ctx.anio,
      cat.categorias.filter((c) => c.flujo === "mayor" && c.tipo === "ingreso" && c.nombre.trim().toUpperCase() === "VENTAS").flatMap((c) => c.subcategorias.map((s) => s.id)),
      cat.cuentas.filter((c) => c.moneda === "PEN").map((c) => c.id))),
  ]);

  return (
    <>
      <EncabezadoPagina
        titulo="Ventas del día"
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {!ctx.editable && (
              <SelectorRuta etiqueta="Empresa" valor={`/ventas?periodo=${ctx.periodo}&empresa=${negocio.codigo}`}
                opciones={ctx.negocios.map((n) => ({ valor: `/ventas?periodo=${ctx.periodo}&empresa=${n.codigo}`, texto: n.nombre }))}
                className="h-9 w-[210px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta" />
            )}
            <BotonCerrarMes pendientes={ctx.porCerrar} />
            {datos && <DescargarVentas datos={datos} periodo={ctx.periodo} hoy={ctx.hoy} empresa={nombreEmpresa} />}
          </div>
        }
      />
      {!datos ? (
        <Tarjeta><EstadoVacio icono={Store} titulo="Falta preparar la base de datos" texto="Ejecute database/17_administracion.sql en Supabase." /></Tarjeta>
      ) : !datos.puntos.length && !ctx.editable ? (
        <Tarjeta><EstadoVacio icono={Store} titulo={`${ctx.negocio.nombre} no tiene puntos de venta`} texto="Las ventas del día se registran por punto de venta." /></Tarjeta>
      ) : (
        <div className="space-y-4">
          <HojaVentas datos={datos} periodo={ctx.periodo} hoy={ctx.hoy} anios={ctx.anios} empresa={ctx.empresa} nombreEmpresa={nombreEmpresa} registra={ctx.editable} cerrado={ctx.cerrado} />
          {cuadre && <CuadreFlujo titulo={`Cuadre con flujo mayor de ${negocio.nombre}`} anio={ctx.anio} meses={cuadre} registrado="Ventas registradas" flujo="Ingresos por ventas (flujo mayor)" />}
        </div>
      )}
    </>
  );
}
