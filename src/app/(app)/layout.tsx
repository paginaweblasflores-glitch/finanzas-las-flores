import { cookies } from "next/headers";
import { Suspense } from "react";
import { LoaderCircle } from "lucide-react";
import { MarcoApp, type Notificacion } from "@/components/marco-app";
import { INICIO, obtenerSesion } from "@/lib/sesion";
import { leerAccesos, leerCambios, leerCatalogos, leerEntregasPendientes, leerNotificacionesVistas } from "@/lib/cache";
import { fechaHora, soles } from "@/lib/utils";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<MarcoEsqueleto />}>
      <Marco>{children}</Marco>
    </Suspense>
  );
}

async function Marco({ children }: { children: React.ReactNode }) {
  const perfil = await obtenerSesion();
  const menuOculto = (await cookies()).get("menu_oculto")?.value === "1";
  const [catalogos, pendientes, accesos, cambios, vistas] = await Promise.all([
    leerCatalogos(),
    leerEntregasPendientes(),
    perfil.rol === "gerente" ? leerAccesos(30) : Promise.resolve([]),
    perfil.rol === "gerente" ? leerCambios(30) : Promise.resolve([]),
    leerNotificacionesVistas(),
  ]);
  const yaVista = new Set(vistas);

  const nombreCuenta = (id: number | null) => catalogos.cuentas.find((c) => c.id === id)?.nombre ?? "caja";
  const nombrePerfil = (id: string) => catalogos.perfiles.find((p) => p.id === id)?.nombre ?? "Usuario";

  const notificaciones: Notificacion[] = [];
  for (const e of pendientes) {
    // Al abrirla una vez deja de aparecer (aunque la entrega siga por confirmar)
    if (yaVista.has(`entrega-${e.id}`)) continue;
    notificaciones.push({
      id: `entrega-${e.id}`,
      tono: "aviso",
      titulo: perfil.rol === "flujo_menor" ? "Dinero por confirmar" : "Entrega sin confirmar",
      texto: `${soles(e.importe)} para ${nombreCuenta(e.cuenta_destino_id)}`,
      fecha: e.fecha,
      href: perfil.rol === "gerente" ? "/caja-bancos" : perfil.rol === "flujo_menor" ? "/flujo-menor?entregas=1" : INICIO[perfil.rol],
    });
  }
  // Cada corrección o anulación llega a gerencia, con lo que había antes
  for (const c of cambios) {
    if (yaVista.has(`cambio-${c.id}`)) continue;
    notificaciones.push({
      id: `cambio-${c.id}`,
      tono: c.accion === "anulacion" ? "peligro" : "aviso",
      titulo: c.accion === "anulacion" ? "Fila anulada" : "Fila corregida",
      texto: `${nombrePerfil(c.usuario_id)} · ${soles(c.antes.importe)}${c.accion === "correccion" && c.despues.importe !== c.antes.importe ? ` → ${soles(c.despues.importe)}` : ""} · ${fechaHora(c.fecha)}`,
      fecha: c.fecha.slice(0, 10),
      href: "/historial",
    });
  }
  for (const a of accesos.filter((x) => !x.visto && x.usuario_id !== perfil.id)) {
    notificaciones.push({
      id: `acceso-${a.id}`,
      tono: a.nuevo_dispositivo ? "peligro" : "info",
      titulo: a.nuevo_dispositivo ? `Ingreso desde un equipo nuevo` : `Ingreso al sistema`,
      texto: `${nombrePerfil(a.usuario_id)} · ${a.dispositivo ?? ""} ${a.sistema ?? ""} · ${a.navegador ?? ""} · ${fechaHora(a.fecha)}`,
      fecha: a.fecha.slice(0, 10),
      href: "/seguridad",
    });
  }

  return (
    <MarcoApp
      menuOculto={menuOculto}
      perfil={perfil}
      notificaciones={notificaciones}
    >
      {/* Primera carga (al iniciar sesión o recargar): barra arriba mientras llega la pantalla.
          Al navegar con el menú no aparece: la pantalla anterior se queda hasta que la nueva esté lista. */}
      <Suspense fallback={<CargandoPantalla />}>{children}</Suspense>
    </MarcoApp>
  );
}

function CargandoPantalla() {
  return (
    <>
      <div className="barra-progreso no-imprimir" role="progressbar" aria-label="Cargando la pantalla" />
      <div className="aparecer-tarde flex min-h-[50vh] items-center justify-center gap-2.5 text-sm text-tinta-3">
        <LoaderCircle className="size-5 animate-spin text-primario" aria-hidden />
        Cargando…
      </div>
    </>
  );
}

function MarcoEsqueleto() {
  return (
    <div className="flex min-h-screen">
      <div className="barra-progreso no-imprimir" role="progressbar" aria-label="Cargando" />
      <aside className="hidden w-56 shrink-0 bg-lateral lg:block" />
      <div className="flex-1">
        <div className="h-16 border-b border-borde bg-superficie" />
      </div>
    </div>
  );
}
