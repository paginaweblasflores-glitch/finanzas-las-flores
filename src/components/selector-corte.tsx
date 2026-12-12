import { SelectorRuta } from "@/components/selector-ruta";
import { ESCALAS, nombreParte, partesDe, type Corte, type Escala } from "@/lib/corte";

/** Periodo del informe: la escala, el año y la parte del año. Conserva los demás parámetros de la URL. */
export function SelectorCorte({
  corte, anios, ruta, params = {}, hoy,
}: { corte: Corte; anios: number[]; ruta: string; params?: Record<string, string | undefined>; hoy: string }) {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));

  const url = (cambios: { escala?: Escala; anio?: number; parte?: number | null }) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && !["escala", "anio", "parte"].includes(k)) q.set(k, v);
    const escala = cambios.escala ?? corte.escala;
    if (escala !== "anio") q.set("escala", escala);
    q.set("anio", String(cambios.anio ?? corte.anio));
    if (escala !== "anio" && cambios.parte !== null) q.set("parte", String(cambios.parte ?? corte.parte));
    return `${ruta}?${q.toString()}`;
  };
  // Partes futuras del año en curso: no tienen datos todavía
  const total = partesDe(corte.escala);
  const futura = (p: number) => corte.anio === anioHoy && (p - 1) * (12 / total) + 1 > mesHoy;
  const campo = "h-9 rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta";

  return (
    <div className="no-imprimir flex flex-wrap items-center gap-3">
      <SelectorRuta etiqueta="Periodo" valor={url({ parte: null })} opciones={ESCALAS.map((e) => ({ valor: url({ escala: e.valor, parte: null }), texto: e.texto }))} className={`${campo} w-[130px]`} />
      {corte.escala !== "anio" && (
        <SelectorRuta etiqueta="" valor={url({})} opciones={Array.from({ length: total }, (_, i) => ({ valor: url({ parte: i + 1 }), texto: nombreParte(corte.escala, i + 1), deshabilitada: futura(i + 1) }))} className={`${campo} w-[150px]`} />
      )}
      <SelectorRuta etiqueta="" valor={url({})} opciones={[...anios].sort((a, b) => b - a).map((a) => ({ valor: a === corte.anio ? url({}) : url({ anio: a, parte: null }), texto: String(a) }))} className={`${campo} w-[96px]`} />
    </div>
  );
}
