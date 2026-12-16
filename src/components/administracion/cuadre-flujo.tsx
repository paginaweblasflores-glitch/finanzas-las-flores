import type { MesCuadre } from "@/lib/administracion";
import { cx, MESES, monto } from "@/lib/utils";

const borde = "border-b border-r border-[#b5b5b5]";
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : monto(v));

/** Gerencia: lo que registra administración mes a mes contra lo que está en el flujo, y la diferencia. */
export function CuadreFlujo({ titulo, anio, meses, registrado, flujo }: {
  titulo: string;
  anio: number;
  meses: MesCuadre[];
  /** Encabezados de las dos columnas que se comparan. */
  registrado: string;
  flujo: string;
}) {
  const conDatos = meses.filter((m) => m.registrado || m.flujo);
  // Solo se comparan los meses que tienen las dos partes
  const suma = conDatos.filter((m) => m.registrado && m.flujo).reduce((s, m) => ({ registrado: s.registrado + m.registrado, flujo: s.flujo + m.flujo }), { registrado: 0, flujo: 0 });
  const diferencia = (r: number, f: number) => {
    if (!r || !f) return <td className={cx(borde, "px-2 text-right text-tinta-3")}>{f ? "Sin registro" : "Sin flujo"}</td>;
    const d = Math.round((r - f) * 100) / 100;
    return <td className={cx(borde, "cifra px-2 text-right font-semibold", d ? "text-peligro" : "text-exito")}>{d ? monto(d) : "Cuadra"}</td>;
  };

  return (
    <div className="overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
      <h2 className="border-b border-[#b5b5b5] px-4 py-2.5 text-sm font-bold uppercase text-tinta">{titulo} · {anio}</h2>
      {!conDatos.length ? (
        <p className="px-4 py-6 text-center text-sm text-tinta-3">Sin datos en {anio}.</p>
      ) : (
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[600px] border-separate border-spacing-0 text-[12.5px] uppercase">
            <thead>
              <tr className="bg-[#1f3864] text-white">
                {["Mes", registrado, flujo, "Diferencia"].map((t, i) => (
                  <th key={t} scope="col" className={cx(borde, "h-9 px-2 font-bold", i ? "text-right" : "text-left")}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {conDatos.map((m) => (
                <tr key={m.mes}>
                  <th scope="row" className={cx(borde, "h-[30px] px-2 text-left font-semibold")}>{MESES[m.mes - 1]}</th>
                  <td className={cx(borde, "cifra px-2 text-right")}>{cifra(m.registrado)}</td>
                  <td className={cx(borde, "cifra px-2 text-right")}>{cifra(m.flujo)}</td>
                  {diferencia(m.registrado, m.flujo)}
                </tr>
              ))}
            </tbody>
            <tfoot className="font-bold">
              <tr className="bg-[#f3f3f3]">
                <th scope="row" className={cx(borde, "h-8 px-2 text-left")}>Total comparado</th>
                <td className={cx(borde, "cifra px-2 text-right")}>{cifra(suma.registrado)}</td>
                <td className={cx(borde, "cifra px-2 text-right")}>{cifra(suma.flujo)}</td>
                {suma.registrado ? diferencia(suma.registrado, suma.flujo) : <td className={cx(borde, "px-2 text-right")}>—</td>}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
