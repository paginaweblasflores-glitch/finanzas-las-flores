import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { ComparativoAnios } from "@/components/comparativo-anios";
import { SelectorCorte } from "@/components/selector-corte";
import { AvisoGastos, AvisoParciales, SelectorEmpresa, SinRegistros } from "@/components/selector-empresa";
import { TablaPyg } from "@/components/tabla-pyg";
import { claseBoton, EncabezadoPagina, Tarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerDetallePyg, leerPyg, leerSaldos } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { anioInicial, historia, mesesDelInforme } from "@/lib/ejecutivo";
import { gastosSinRegistrar, leerEmpresa } from "@/lib/empresa";
import { calcularResultado, mesesParciales, recortar } from "@/lib/pyg";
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
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const filas = await leerPyg(Math.min(...anios), Math.max(...anios), empresa.id);
  const corte = leerCorte(sp, anios, hoy, anioInicial(filas, lineas, anios, hoy));
  const { anio } = corte;
  const detalle = await leerDetallePyg(anio, empresa.id);
  const r = recortar(calcularResultado(filas, lineas, anio), corte.meses);
  // El mes que todavía no termina se ve, pero no suma: así el total es el mismo del informe ejecutivo
  const { meses } = mesesDelInforme(corte, hoy);
  const parciales = mesesParciales(r).filter((p) => meses.includes(p.mes));
  const suman = meses.filter((m) => !parciales.some((p) => p.mes === m));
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
      <AvisoParciales parciales={parciales} />
      {r.mesesConDatos.length ? (
      <Tarjeta className="overflow-hidden">
        <TablaPyg
          meses={corte.meses}
          suman={suman}
          enCurso={mesHoy}
          parciales={parciales.map((p) => p.mes)}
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
