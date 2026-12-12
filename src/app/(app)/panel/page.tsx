import { redirect } from "next/navigation";
import { INICIO, obtenerSesion } from "@/lib/sesion";

/** No hay pantalla de inicio: cada usuario entra directo a su trabajo. */
export default async function PaginaPanel() {
  redirect(INICIO[(await obtenerSesion()).rol]);
}
