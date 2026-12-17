import Link from "next/link";
import { cx, MESES } from "@/lib/utils";

/** «Todo el año» y los doce meses: un clic en un mes muestra solo lo de ese mes. */
export function PestanasPronostico({ mes, anio, mesHoy, enlace }: { mes: number | null; anio: number; mesHoy: number | null; enlace: (mes: string) => string }) {
  const pestana = (activa: boolean, extra?: string) => cx(
    "shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition",
    activa ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo hover:text-tinta",
    extra,
  );
  return (
    <nav aria-label={`Meses de ${anio}`} className="desplazable flex items-center gap-1 overflow-x-auto px-2 py-2">
      <Link href={enlace("todo")} aria-current={mes === null ? "page" : undefined} className={pestana(mes === null, "mr-2")}>TODO EL AÑO</Link>
      {MESES.map((m, i) => (
        <Link key={m} href={enlace(String(i + 1))} aria-current={mes === i + 1 ? "page" : undefined}
          className={pestana(mes === i + 1, mesHoy === i + 1 && mes !== i + 1 ? "ring-1 ring-inset ring-primario/40" : undefined)}>
          {m.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
