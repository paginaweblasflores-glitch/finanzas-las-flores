import { FlaskConical } from "lucide-react";

/** Aviso mientras el sistema tenga datos de prueba: nadie debe decidir con estas cifras. */
export function NotaPrueba() {
  return (
    <p className="flex items-center gap-2 rounded-xl border border-aviso/25 bg-aviso-suave px-4 py-2.5 text-sm text-aviso">
      <FlaskConical className="size-4 shrink-0" aria-hidden />
      Datos de prueba: 2025 y 2026 incluyen cifras simuladas para mostrar el informe completo. No use estos resultados para decidir.
    </p>
  );
}
