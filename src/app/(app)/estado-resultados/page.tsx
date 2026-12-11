import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Printer } from "lucide-react";
import { GraficoBarras } from "@/components/graficos/barras";
import { GraficoDona } from "@/components/graficos/dona";
import { SERIES } from "@/components/graficos/paleta";
import { SelectorCorte } from "@/components/selector-corte";
import { TablaPyg } from "@/components/tabla-pyg";
import { CargandoPagina, claseBoton, EncabezadoPagina, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerDetallePyg, leerPyg } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { calcularResultado, gastoPorRubro, recortar } from "@/lib/pyg";
import { exigirModulo, negocioElegido } from "@/lib/sesion";
import { hoyLima, MESES_CORTOS } from "@/lib/utils";

export const metadata: Metadata = { title: "Estado de resultados" };

export default function PaginaEstadoResultados({ searchParams }: PageProps<"/estado-resultados">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * El estado completo: de dónde sale cada sol y a dónde se va.
 * Los totales, márgenes con semáforo y la comparación entre años están en el Tablero gerencial.
 */
async function Contenido({ searchParams }: { searchParams: PageProps<"/estado-resultados">["searchParams"] }) {
  await exigirModulo("estado-resultados");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, codigo, anios] = await Promise.all([leerCatalogos(), negocioElegido(), leerAnios()]);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const anio = corte.anio;
  const negocio = cat.negocios.find((n) => n.codigo === codigo) ?? null;

  const [filas, detalle] = await Promise.all([
    leerPyg(anio, anio, negocio?.id ?? null),
    leerDetallePyg(anio, negocio?.id ?? null),
  ]);
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const r = recortar(calcularResultado(filas, lineas, anio), corte.meses);
  const reparto = gastoPorRubro(r, lineas);

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Estado de resultados"
        descripcion={`${negocio ? negocio.nombre : "Todos los negocios"} · ${corte.etiqueta}. Se arma solo con lo que registran las contadoras.`}
        acciones={
          <Link href={`/imprimir/estado-resultados?anio=${anio}${negocio ? `&negocio=${negocio.codigo}` : ""}`} target="_blank" className={claseBoton("secundario")}>
            <Printer className="size-4" aria-hidden /> Imprimir / PDF
          </Link>
        }
      />
      <SelectorCorte corte={corte} anios={anios} ruta="/estado-resultados" params={sp} hoy={hoy} />

      <div className="grid gap-4 xl:grid-cols-5">
        <Tarjeta className="xl:col-span-3">
          <TituloTarjeta titulo="Ingresos y utilidades por mes" descripcion={`${corte.etiqueta} · cifras en soles`} />
          <div className="p-5">
            <GraficoBarras
              titulo={`Ingresos, utilidad operativa y utilidad neta por mes, ${corte.etiqueta}`}
              etiquetas={corte.meses.map((m) => MESES_CORTOS[m - 1])}
              alto={300}
              series={[
                { nombre: "Ingresos", color: SERIES[0], valores: corte.meses.map((m) => r.ingresos[m - 1]) },
                { nombre: "Utilidad operativa", color: SERIES[6], valores: corte.meses.map((m) => r.utilidadOperativa[m - 1]) },
                { nombre: "Utilidad neta", color: SERIES[2], valores: corte.meses.map((m) => r.utilidadNeta[m - 1]) },
              ]}
            />
          </div>
        </Tarjeta>
        <Tarjeta className="xl:col-span-2">
          <TituloTarjeta titulo="¿A dónde se fue el dinero?" descripcion={`Gasto por rubro · ${corte.etiqueta}`} />
          <div className="p-5">
            {reparto.some((x) => x.valor > 0) ? (
              <GraficoDona titulo="Gasto por rubro" etiquetaTotal="Gastos" datos={reparto} />
            ) : (
              <p className="py-16 text-center text-sm text-tinta-3">Sin gastos en este periodo.</p>
            )}
          </div>
        </Tarjeta>
      </div>

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Estado de pérdidas y ganancias · ${corte.etiqueta}`} descripcion="Haz clic en una línea para ver de qué concepto y detalle sale cada monto (flujo mayor o menor)." />
        <TablaPyg
          meses={corte.meses}
          datos={{
            lineas,
            matriz: r.lineas,
            subtotales: {
              ingresos: r.ingresos,
              utilidadBruta: r.utilidadBruta,
              utilidadOperativa: r.utilidadOperativa,
              antesImpuesto: r.antesImpuesto,
              utilidadNeta: r.utilidadNeta,
            },
            detalle,
          }}
        />
      </Tarjeta>
    </div>
  );
}
