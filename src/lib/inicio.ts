import type { Rol } from "@/lib/tipos";

/** Primera pantalla de cada rol: lo más importante para su trabajo. */
export const INICIO: Record<Rol, string> = {
  gerente: "/indicadores",
  flujo_mayor: "/flujo-mayor",
  flujo_menor: "/flujo-menor",
  administracion: "/ventas",
};

/**
 * Recuerda la primera pantalla del usuario para ir directo, sin pasar por /panel (un viaje menos al servidor).
 * Es solo un atajo: si alguien lo cambia a mano, cada página igual revisa el permiso.
 */
export const COOKIE_INICIO = "inicio";
export const rutaDeInicio = (valor: string | undefined) => (valor && Object.values(INICIO).includes(valor) ? valor : "/panel");
