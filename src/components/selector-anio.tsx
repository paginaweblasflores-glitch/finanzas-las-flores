import Link from "next/link";
import { cx } from "@/lib/utils";

/** Botones de año (pocos años: se ven todos a la vez). */
export function SelectorAnio({ anios, anio, ruta, params = {} }: { anios: number[]; anio: number; ruta: string; params?: Record<string, string | undefined> }) {
  const url = (a: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "anio") q.set(k, v);
    q.set("anio", String(a));
    return `${ruta}?${q.toString()}`;
  };
  return (
    <nav aria-label="Año" className="flex items-center gap-1 rounded-xl border border-borde-fuerte bg-superficie p-1 shadow-tarjeta">
      {[...anios].sort().map((a) => (
        <Link
          key={a}
          href={url(a)}
          scroll={false}
          aria-current={a === anio ? "page" : undefined}
          className={cx(
            "flex h-8 items-center rounded-lg px-3 text-sm font-semibold transition",
            a === anio ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo",
          )}
        >
          {a}
        </Link>
      ))}
    </nav>
  );
}
