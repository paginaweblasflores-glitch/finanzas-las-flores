import type { NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/proxy";

export async function proxy(peticion: NextRequest) {
  return actualizarSesion(peticion);
}

export const config = {
  matcher: [
    // Todo menos archivos estáticos, imágenes, íconos y el service worker
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|logos/|app/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
