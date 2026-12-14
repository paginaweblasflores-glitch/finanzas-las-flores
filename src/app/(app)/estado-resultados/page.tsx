import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { ComparativoAnios } from "@/components/comparativo-anios";
import { SelectorCorte } from "@/components/selector-corte";
import { AvisoGastos, SelectorEmpresa, SinRegistros } from "@/components/selector-empresa";
import { TablaPyg } from "@/components/tabla-pyg";
import { claseBoton, EncabezadoPagina, Tarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerDetallePyg, leerPyg, leerSaldos } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { historia, mesesDelInforme } from "@/lib/ejecutivo";
import { gastosSinRegistrar, leerEmpresa } from "@/lib/empresa";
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
  const [cat, anios, saldos] = await Promise.all([leerCatalogos(), leerAnios(), leerSaldos()]);
  const empresa = leerEmpresa(sp, cat.negocios);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const { anio } = corte;
  const [filas, detalle] = await Promise.all([leerPyg(Math.min(...anios), Math.max(...anios), empresa.id), leerDetallePyg(anio, empresa.id)]);
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const r = recortar(calcularResultado(filas, lineas, anio), corte.meses);
  // El mes que todavía no termina se ve, pero no suma: así el total es el mismo del informe ejecutivo
  const { meses: suman } = mesesDelInforme(corte, hoy);
  const mesHoy = anio === Number(hoy.slice(0, 4)) ? Number(hoy.slice(5, 7)) : null;

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Estado de resultados"
        descripcion={`${empresa.nombre} · ${corte.etiqueta} · en soles`}
        acciones={
          <>
            <SelectorEmpresa empresa={empresa} negocios={cat.negocios} ruta="/estado-resultados" params={sp} />
            <SelectorCorte corte={corte} anios={anios} ruta="/estado-resultados" params={sp} hoy={hoy} />
            <Link href={`/imprimir/estado-resultados?anio=${anio}${empresa.id === null ? "" : `&negocio=${empresa.codigo}`}`} target="_blank" className={claseBoton("secundario")}>
              <Printer className="size-4" aria-hidden /> Imprimir / PDF
            </Link>
          </>
        }
      />
      {mesHoy !== null && <AvisoGastos faltan={gastosSinRegistrar(cat, saldos, empresa)} />}
      {r.mesesConDatos.length ? (
      <Tarjeta className="overflow-hidden">
        <TablaPyg
          meses={corte.meses}
          suman={suman}
          enCurso={mesHoy}
          datos={{
            lineas,
            matriz: r.lineas,
            subtotales: { ingresos: r.ingresos, utilidadBruta: r.utilidadBruta, utilidadOperativa: r.utilidadOperativa, antesImpuesto: r.antesImpuesto, utilidadNeta: r.utilidadNeta },
            detalle,
          }}
        />
      </Tarjeta>
      ) : <SinRegistros empresa={empresa} anio={anio} />}
      <ComparativoAnios anios={historia(filas, lineas, anios, hoy)} lineas={lineas} />
    </div>
  );
}
