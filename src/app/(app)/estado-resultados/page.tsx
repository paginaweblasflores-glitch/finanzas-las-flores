import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { NotaPrueba } from "@/components/nota-prueba";
import { SelectorCorte } from "@/components/selector-corte";
import { TablaPyg } from "@/components/tabla-pyg";
import { claseBoton, EncabezadoPagina, Tarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerDetallePyg, leerHayPrueba, leerPyg } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { calcularResultado, recortar } from "@/lib/pyg";
import { exigirModulo } from "@/lib/sesion";
import { hoyLima } from "@/lib/utils";

export const metadata: Metadata = { title: "Estado de resultados" };

export default function PaginaEstadoResultados({ searchParams }: PageProps<"/estado-resultados">) {
  return <Contenido searchParams={searchParams} />;
}

/** El estado de pérdidas y ganancias completo, línea por línea, armado con lo que registran las dos hojas. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/estado-resultados">["searchParams"] }) {
  await exigirModulo("estado-resultados");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, anios, hayPrueba] = await Promise.all([leerCatalogos(), leerAnios(), leerHayPrueba()]);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const { anio } = corte;
  const [filas, detalle] = await Promise.all([leerPyg(anio, anio, null), leerDetallePyg(anio, null)]);
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const r = recortar(calcularResultado(filas, lineas, anio), corte.meses);

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Estado de resultados"
        descripcion={`Corporación Las Flores, consolidado · ${corte.etiqueta} · en soles`}
        acciones={
          <>
            <SelectorCorte corte={corte} anios={anios} ruta="/estado-resultados" params={sp} hoy={hoy} />
            <Link href={`/imprimir/estado-resultados?anio=${anio}`} target="_blank" className={claseBoton("secundario")}>
              <Printer className="size-4" aria-hidden /> Imprimir / PDF
            </Link>
          </>
        }
      />
      {hayPrueba && <NotaPrueba />}
      <Tarjeta className="overflow-hidden">
        <TablaPyg
          meses={corte.meses}
          datos={{
            lineas,
            matriz: r.lineas,
            subtotales: { ingresos: r.ingresos, utilidadBruta: r.utilidadBruta, utilidadOperativa: r.utilidadOperativa, antesImpuesto: r.antesImpuesto, utilidadNeta: r.utilidadNeta },
            detalle,
          }}
        />
      </Tarjeta>
    </div>
  );
}
