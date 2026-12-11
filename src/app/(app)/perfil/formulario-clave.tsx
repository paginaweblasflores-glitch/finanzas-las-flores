"use client";

import { useActionState, useState } from "react";
import { Check, CircleAlert, CircleCheck, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { cx } from "@/lib/utils";
import { cambiarClave, type EstadoClave } from "./actions";

const campo =
  "h-11 w-full rounded-xl border border-borde-fuerte bg-white pl-3.5 pr-11 text-[15px] text-tinta outline-none transition focus:border-primario focus:ring-4 focus:ring-primario/15";

function Clave({ id, etiqueta, autoComplete, error, valor, alCambiar }: {
  id: "actual" | "nueva" | "repetir"; etiqueta: string; autoComplete: string; error?: boolean;
  valor: string; alCambiar: (v: string) => void;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-tinta">{etiqueta}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={ver ? "text" : "password"}
          autoComplete={autoComplete}
          required
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          aria-invalid={error || undefined}
          className={cx(campo, error && "border-peligro")}
        />
        <button
          type="button"
          onClick={() => setVer((v) => !v)}
          aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-tinta-3 hover:bg-fondo hover:text-tinta"
        >
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

export function FormularioClave() {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [estado, accion, enviando] = useActionState<EstadoClave, FormData>(async (previo, datos) => {
    const r = await cambiarClave(previo, datos);
    // Tras el cambio, los campos quedan vacíos: la contraseña no se queda en pantalla
    if (r.ok) { setActual(""); setNueva(""); setRepetir(""); }
    return r;
  }, {});

  const reglas = [
    { ok: nueva.length >= 8, t: "Al menos 8 caracteres" },
    { ok: /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(nueva) && /\d/.test(nueva), t: "Letras y números" },
    { ok: nueva.length > 0 && nueva !== actual, t: "Distinta de la actual" },
    { ok: repetir.length > 0 && nueva === repetir, t: "Las dos nuevas coinciden" },
  ];

  return (
    <form action={accion} className="space-y-4 p-5">
      {estado.ok && (
        <p role="status" className="flex gap-2 rounded-xl bg-exito-suave px-3.5 py-3 text-sm text-exito">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Listo, su contraseña cambió. La próxima vez entre con la nueva. Se cerró la sesión en sus otros equipos.
        </p>
      )}
      {estado.error && (
        <p role="alert" className="flex gap-2 rounded-xl bg-peligro-suave px-3.5 py-3 text-sm text-peligro">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {estado.error}
        </p>
      )}

      <Clave id="actual" etiqueta="Contraseña actual" autoComplete="current-password" error={estado.campo === "actual"} valor={actual} alCambiar={setActual} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Clave id="nueva" etiqueta="Nueva contraseña" autoComplete="new-password" error={estado.campo === "nueva"} valor={nueva} alCambiar={setNueva} />
        <Clave id="repetir" etiqueta="Repita la nueva" autoComplete="new-password" error={estado.campo === "repetir"} valor={repetir} alCambiar={setRepetir} />
      </div>

      <ul className="grid gap-1.5 text-sm sm:grid-cols-2" aria-label="Requisitos de la nueva contraseña">
        {reglas.map((r) => (
          <li key={r.t} className={cx("flex items-center gap-2", r.ok ? "text-exito" : "text-tinta-3")}>
            <span className={cx("grid size-4 place-items-center rounded-full", r.ok ? "bg-exito text-white" : "border border-borde-fuerte")}>
              {r.ok && <Check className="size-3" aria-hidden />}
            </span>
            {r.t}
          </li>
        ))}
      </ul>

      <div className="flex justify-end border-t border-borde pt-4">
        <button
          type="submit"
          disabled={enviando || !actual || !reglas.every((r) => r.ok)}
          className="flex h-11 items-center gap-2 rounded-xl bg-primario px-5 text-sm font-semibold text-white shadow-tarjeta transition hover:bg-primario-oscuro disabled:opacity-50"
        >
          {enviando && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          {enviando ? "Cambiando…" : "Cambiar contraseña"}
        </button>
      </div>
    </form>
  );
}
