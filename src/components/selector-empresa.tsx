import { Info, Store } from "lucide-react";
import { SelectorRuta } from "@/components/selector-ruta";
import { EstadoVacio, Tarjeta } from "@/components/ui";
import { enSoles } from "@/lib/ejecutivo";
import { EMPRESA_INICIAL, TODAS, type EmpresaElegida } from "@/lib/empresa";
import type { mesesParciales } from "@/lib/pyg";
import type { Negocio } from "@/lib/tipos";
import { MESES } from "@/lib/utils";

/** Empresa del informe. Conserva el periodo elegido. */
export function SelectorEmpresa({ empresa, negocios, ruta, params }: { empresa: EmpresaElegida; negocios: Negocio[]; ruta: string; params: Record<string, string | undefined> }) {
  const url = (codigo: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "empresa") q.set(k, v);
    if (codigo !== EMPRESA_INICIAL) q.set("empresa", codigo);
    return q.size ? `${ruta}?${q}` : ruta;
  };
  return (
    <div className="no-imprimir">
      <SelectorRuta
        etiqueta="Empresa"
        valor={url(empresa.codigo)}
        opciones={[...negocios.filter((n) => n.activo).map((n) => ({ valor: url(n.codigo), texto: n.nombre })), { valor: url(TODAS), texto: "Todas las empresas" }]}
        className="h-9 w-[210px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta"
      />
    </div>
  );
}

type Parciales = ReturnType<typeof mesesParciales>;
const textoParciales = (p: Parciales) =>
  (["ventas", "gastos"] as const).map((f) => ({ f, m: p.filter((x) => x.falta === f).map((x) => MESES[x.mes - 1].toLowerCase()) })).filter((x) => x.m.length)
    .map(({ f, m }) => `${m.join(", ")}: ${f === "ventas" ? "solo hay gastos, faltan las ventas" : "solo hay ventas, faltan los gastos"}`)
    .map((t) => t[0].toUpperCase() + t.slice(1)).join(". ");

/** Meses con una sola de sus dos partes: no entran en la utilidad. */
export function AvisoParciales({ parciales }: { parciales: Parciales }) {
  if (!parciales.length) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-tinta-2">
      <Info className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
      <span><b className="font-semibold text-tinta">Meses que no suman en la utilidad.</b> {textoParciales(parciales)}.</span>
    </p>
  );
}

export function SinRegistros({ empresa, anio, parciales = [] }: { empresa: EmpresaElegida; anio: number; parciales?: Parciales }) {
  if (parciales.length) return <Tarjeta><EstadoVacio icono={Store} titulo={`${anio} todavía no tiene un mes completo`} texto={`${textoParciales(parciales)}. Los montos están en el estado de resultados.`} /></Tarjeta>;
  return <Tarjeta><EstadoVacio icono={Store} titulo={`${empresa.nombre} no tiene registros en ${anio}`} texto="Las cifras aparecen solas cuando se registren sus ventas en el flujo mayor." /></Tarjeta>;
}

/** Una línea discreta: las cifras de esta empresa todavía no incluyen todos sus gastos. */
export function AvisoGastos({ faltan }: { faltan: { nombre: string; monto: number }[] }) {
  if (!faltan.length) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-tinta-2">
      <Info className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
      <span>
        <b className="font-semibold text-tinta">Gastos de caja menor sin registrar.</b>{" "}
        {faltan.map((f) => `${f.nombre} recibió ${enSoles(f.monto)} que aún no se rinden`).join("; ")}. La utilidad puede salir más alta de lo real.
      </span>
    </p>
  );
}
