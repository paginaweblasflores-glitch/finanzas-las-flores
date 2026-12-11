import Link from "next/link";
import { ESCALAS, nombreParte, partesDe, type Corte, type Escala } from "@/lib/corte";
import { cx } from "@/lib/utils";

/**
 * Filtro de tiempo de la gerencia, de lo general a lo particular:
 * primero la escala (Año → Semestre → Trimestre → Mes), luego el año y la parte.
 * Conserva los demás parámetros de la URL.
 */
export function SelectorCorte({
  corte, anios, ruta, params = {}, hoy,
}: { corte: Corte; anios: number[]; ruta: string; params?: Record<string, string | undefined>; hoy: string }) {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));

  const url = (cambios: { escala?: Escala; anio?: number; parte?: number | null }) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && !["escala", "anio", "parte"].includes(k)) q.set(k, v);
    const escala = cambios.escala ?? corte.escala;
    const anio = cambios.anio ?? corte.anio;
    if (escala !== "anio") q.set("escala", escala);
    q.set("anio", String(anio));
    if (escala !== "anio" && cambios.parte !== null) q.set("parte", String(cambios.parte ?? corte.parte));
    return `${ruta}?${q.toString()}`;
  };

  const boton = (activo: boolean, deshabilitado = false) =>
    cx(
      "flex h-8 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition",
      activo ? "bg-primario text-white shadow-tarjeta" : deshabilitado ? "pointer-events-none text-tinta-3/50" : "text-tinta-2 hover:bg-fondo",
    );
  const grupo = "flex flex-wrap items-center gap-1 rounded-xl border border-borde-fuerte bg-superficie p-1 shadow-tarjeta";

  const total = partesDe(corte.escala);
  // Partes futuras del año en curso: no tienen datos todavía
  const futura = (p: number) => corte.anio === anioHoy && (p - 1) * (12 / total) + 1 > mesHoy;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Escala de tiempo" className={grupo}>
        {ESCALAS.map((e) => (
          <Link key={e.valor} href={url({ escala: e.valor, parte: null })} scroll={false}
            aria-current={corte.escala === e.valor ? "page" : undefined} className={boton(corte.escala === e.valor)}>
            {e.texto}
          </Link>
        ))}
      </nav>
      <nav aria-label="Año" className={grupo}>
        {[...anios].sort().map((a) => (
          <Link key={a} href={url({ anio: a, parte: null })} scroll={false}
            aria-current={a === corte.anio ? "page" : undefined} className={boton(a === corte.anio)}>
            {a}
          </Link>
        ))}
      </nav>
      {corte.escala !== "anio" && (
        <nav aria-label={ESCALAS.find((e) => e.valor === corte.escala)?.texto} className={grupo}>
          {Array.from({ length: total }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={url({ parte: p })} scroll={false} title={nombreParte(corte.escala, p)}
              aria-current={p === corte.parte ? "page" : undefined} className={boton(p === corte.parte, futura(p))}>
              {nombreParte(corte.escala, p, true)}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
