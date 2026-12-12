"use client";

import { useActionState, useState } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { cx } from "@/lib/utils";
import { cambiarClaveCorreccion, type EstadoClave } from "./actions";

const campo =
  "h-11 w-full rounded-xl border border-borde-fuerte bg-white px-3.5 text-[15px] tracking-[0.3em] text-tinta outline-none transition focus:border-primario focus:ring-4 focus:ring-primario/15";

/** Clave corta (números) que se pide para corregir o anular. Es distinta de la contraseña de ingreso. */
export function FormularioCorreccion({ inicial }: { inicial: boolean }) {
  const [valores, setValores] = useState({ actual: "", nueva: "", repetir: "" });
  const [estado, accion, enviando] = useActionState<EstadoClave, FormData>(async (previo, datos) => {
    const r = await cambiarClaveCorreccion(previo, datos);
    if (r.ok) setValores({ actual: "", nueva: "", repetir: "" });
    return r;
  }, {});
  const lista = valores.actual.length >= 4 && valores.nueva.length >= 4 && valores.nueva === valores.repetir && valores.nueva !== valores.actual;

  return (
    <form action={accion} className="space-y-4 p-5">
      {inicial && !estado.ok && (
        <p className="flex gap-2 rounded-xl bg-aviso-suave px-3.5 py-3 text-sm text-aviso">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Todavía usa la clave de prueba que le dieron. Cámbiela por una que solo usted conozca.
        </p>
      )}
      {estado.ok && (
        <p role="status" className="flex gap-2 rounded-xl bg-exito-suave px-3.5 py-3 text-sm text-exito">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> Listo, su clave de corrección cambió.
        </p>
      )}
      {estado.error && (
        <p role="alert" className="flex gap-2 rounded-xl bg-peligro-suave px-3.5 py-3 text-sm text-peligro">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {estado.error}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {([["actual", "Clave actual"], ["nueva", "Clave nueva"], ["repetir", "Repita la nueva"]] as const).map(([k, t]) => (
          <div key={k}>
            <label htmlFor={`correccion-${k}`} className="mb-1.5 block text-sm font-medium text-tinta">{t}</label>
            <input
              id={`correccion-${k}`}
              name={k}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              value={valores[k]}
              onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value.replace(/\D/g, "").slice(0, 8) }))}
              aria-invalid={estado.campo === k || undefined}
              className={cx(campo, estado.campo === k && "border-peligro")}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-4">
        <p className="text-sm text-tinta-3">De 4 a 8 números.{valores.repetir && valores.nueva !== valores.repetir ? " Las dos nuevas no coinciden." : ""}</p>
        <button type="submit" disabled={enviando || !lista} className="flex h-11 items-center gap-2 rounded-xl bg-primario px-5 text-sm font-semibold text-white shadow-tarjeta transition hover:bg-primario-oscuro disabled:opacity-50">
          {enviando && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Cambiar clave
        </button>
      </div>
    </form>
  );
}
