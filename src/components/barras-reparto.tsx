import { porcentaje, soles } from "@/lib/utils";

/** Barras horizontales con nombre, monto y % siempre visibles (no depende del color). */
export function BarrasReparto({
  items, color = "#257de0", vacio = "Sin datos en este periodo.",
}: { items: { nombre: string; valor: number; color?: string }[]; color?: string; vacio?: string }) {
  const total = items.reduce((s, i) => s + i.valor, 0);
  const max = Math.max(...items.map((i) => i.valor), 0);
  if (!total) return <p className="py-8 text-center text-sm text-tinta-3">{vacio}</p>;

  return (
    <ul className="space-y-3.5">
      {items.map((i) => (
        <li key={i.nombre}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-tinta-2">{i.nombre}</span>
            <span className="shrink-0">
              <span className="cifra font-semibold text-tinta">{soles(i.valor)}</span>
              <span className="cifra ml-2 text-xs text-tinta-3">{porcentaje(i.valor / total)}</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fondo">
            <div className="h-full rounded-full" style={{ width: `${max ? (i.valor / max) * 100 : 0}%`, background: i.color ?? color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
