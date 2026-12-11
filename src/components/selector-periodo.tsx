import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { moverPeriodo, nombrePeriodo } from "@/lib/utils";

/** Navegación de mes en mes; conserva los demás parámetros de la URL. */
export function SelectorPeriodo({
  periodo, actual, ruta, params,
}: { periodo: string; actual: string; ruta: string; params: Record<string, string | undefined> }) {
  const url = (p: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "periodo") q.set(k, v);
    q.set("periodo", p);
    return `${ruta}?${q.toString()}`;
  };
  const siguiente = moverPeriodo(periodo, 1);
  const flecha = "grid size-10 place-items-center text-tinta-2 transition hover:bg-fondo hover:text-tinta";

  return (
    <div className="flex items-center overflow-hidden rounded-xl border border-borde-fuerte bg-superficie shadow-tarjeta">
      <Link href={url(moverPeriodo(periodo, -1))} className={flecha} aria-label="Mes anterior" scroll={false}>
        <ChevronLeft className="size-4" />
      </Link>
      <span className="flex h-10 min-w-[150px] items-center justify-center gap-2 border-x border-borde px-3 text-sm font-semibold text-tinta">
        <CalendarDays className="size-4 text-tinta-3" aria-hidden />
        {nombrePeriodo(periodo)}
      </span>
      {siguiente <= actual ? (
        <Link href={url(siguiente)} className={flecha} aria-label="Mes siguiente" scroll={false}>
          <ChevronRight className="size-4" />
        </Link>
      ) : (
        <span className={`${flecha} cursor-not-allowed opacity-40`} aria-hidden>
          <ChevronRight className="size-4" />
        </span>
      )}
      {periodo !== actual && (
        <Link href={url(actual)} className="flex h-10 items-center border-l border-borde px-3 text-sm font-medium text-primario hover:bg-primario-suave" scroll={false}>
          Hoy
        </Link>
      )}
    </div>
  );
}
