import { COOKIE_INICIO, rutaDeInicio } from "@/lib/inicio";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const RUTAS_PUBLICAS = ["/login"];

/** Renueva la sesión de Supabase en cada petición y protege las rutas privadas. */
export async function actualizarSesion(peticion: NextRequest) {
  let respuesta = NextResponse.next({ request: peticion });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return peticion.cookies.getAll();
        },
        setAll(lista) {
          lista.forEach(({ name, value }) => peticion.cookies.set(name, value));
          respuesta = NextResponse.next({ request: peticion });
          lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
        },
      },
    },
  );

  // No poner código entre createServerClient y getClaims: mantiene la sesión sincronizada.
  const { data } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims?.sub);
  const ruta = peticion.nextUrl.pathname;
  const esPublica = RUTAS_PUBLICAS.some((r) => ruta.startsWith(r));
  // Las Server Actions (botones y formularios) no se redirigen aquí: el navegador repetiría el POST en /login
  // y fallaría con «An unexpected response was received from the server». La acción valida la sesión y redirige ella.
  const esAccion = peticion.headers.has("next-action");

  if (!conSesion && !esPublica && !esAccion) {
    const url = peticion.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Con ?error (p. ej. perfil inaccesible) se deja ver el login para no entrar en un bucle de redirecciones
  const conError = peticion.nextUrl.searchParams.has("error");
  const inicio = rutaDeInicio(peticion.cookies.get(COOKIE_INICIO)?.value);
  if (conSesion && !esAccion && (ruta === "/" || (ruta === "/login" && !conError) || (ruta === "/panel" && inicio !== "/panel"))) {
    const url = peticion.nextUrl.clone();
    url.pathname = inicio;
    url.search = "";
    return NextResponse.redirect(url);
  }

  return respuesta;
}
