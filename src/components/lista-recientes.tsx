import { ArrowDownRight, ArrowRightLeft, ArrowUpRight, Receipt } from "lucide-react";
import type { Diccionarios } from "@/components/movimientos/tabla-movimientos";
import { EstadoVacio, Insignia, MontoMovimiento } from "@/components/ui";
import type { Movimiento } from "@/lib/tipos";
import { cx, fechaCorta } from "@/lib/utils";

/** Últimos movimientos en formato compacto (panel). */
export function ListaRecientes({ movimientos, dic, cuentaVista }: { movimientos: Movimiento[]; dic: Diccionarios; cuentaVista?: number }) {
  if (!movimientos.length) return <EstadoVacio icono={Receipt} titulo="Sin movimientos recientes" />;
  return (
    <ul className="divide-y divide-borde">
      {movimientos.map((m) => {
        const det = m.subcategoria_id ? dic.detalles[m.subcategoria_id] : null;
        const destino = m.cuenta_destino_id ? dic.cuentas[m.cuenta_destino_id] : null;
        const dir = m.tipo !== "transferencia" ? m.tipo : cuentaVista ? (m.cuenta_destino_id === cuentaVista ? "entrada" : "salida") : "transferencia";
        const Icono = dir === "ingreso" || dir === "entrada" ? ArrowUpRight : dir === "egreso" || dir === "salida" ? ArrowDownRight : ArrowRightLeft;
        const tono = dir === "ingreso" || dir === "entrada" ? "bg-exito-suave text-exito" : dir === "egreso" || dir === "salida" ? "bg-peligro-suave text-peligro" : "bg-info-suave text-info";
        return (
          <li key={m.id} className={cx("flex items-center gap-3 px-5 py-3", m.anulado && "opacity-50")}>
            <span className={cx("grid size-9 shrink-0 place-items-center rounded-xl", tono)}>
              <Icono className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-tinta">
                {det ? `${det.categoria} · ${det.detalle}` : destino?.tipo === "caja_menor" ? `Entrega a ${destino.nombre}` : "Traslado entre cuentas"}
              </p>
              <p className="flex items-center gap-1.5 truncate text-xs text-tinta-3">
                {fechaCorta(m.fecha)}
                {m.descripcion ? ` · ${m.descripcion}` : ""}
                {m.estado === "pendiente" && <Insignia tono="aviso">Por confirmar</Insignia>}
              </p>
            </div>
            <MontoMovimiento tipo={dir} importe={m.importe} moneda={dic.cuentas[m.cuenta_id]?.moneda} tachado={m.anulado} />
          </li>
        );
      })}
    </ul>
  );
}
