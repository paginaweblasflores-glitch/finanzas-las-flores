import { cookies } from "next/headers";
import { Suspense } from "react";
import { MarcoApp, PantallaLista, type Notificacion } from "@/components/marco-app";
import { SiluetaPantalla } from "@/components/silueta-pantalla";
import { INICIO, obtenerSesion } from "@/lib/sesion";
import { leerCorrecciones, NOMBRE_CAMPO } from "@/lib/administracion";
import { indiceCierres } from "@/lib/cierres";
import { leerAccesos, leerCambios, leerCambiosColumnas, leerCatalogos, leerCierres, leerEntregasPendientes, leerNotificacionesVistas } from "@/lib/cache";
import type { Perfil } from "@/lib/tipos";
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
  const cat = await leerCatalogos();
  // El jefe contable, por la caja a su cargo; administración, por su empresa. Los demás ven a la corporación
  const propia = perfil.rol === "flujo_menor"
    ? cat.cuentas.find((c) => c.tipo === "caja_menor" && c.activo && c.responsable_id === perfil.id)?.negocio_id
    : perfil.rol === "administracion" ? perfil.negocio_id : null;
  const empresa = cat.negocios.find((n) => n.id === propia);
  const marca = empresa?.codigo === "umaru"
    ? { nombre: empresa.nombre, logo: "/logos/umaru-icon.png" }
    : { nombre: "Las Flores", logo: "/logos/corporacion-circle.png" };
  const menuOculto = (await cookies()).get("menu_oculto")?.value === "1";

  return (
    // Los avisos no detienen la pantalla: llegan a la campana cuando están listos
    <MarcoApp marca={marca} menuOculto={menuOculto} perfil={perfil} notificaciones={reunirNotificaciones(perfil)}>
      {/* Primera carga (al iniciar sesión o recargar): silueta de la pantalla y barra arriba.
          Al navegar con el menú no aparece: la pantalla anterior se queda hasta que la nueva esté lista. */}
      <Suspense fallback={<SiluetaPantalla />}>
        {children}
        <PantallaLista />
      </Suspense>
    </MarcoApp>
  );
}

async function reunirNotificaciones(perfil: Perfil): Promise<Notificacion[]> {
  // Solo lo importante: correcciones de meses cerrados, cambios de cuentas y equipos nuevos.
  // Las entregas por confirmar le llegan solo a quien debe confirmarlas (flujo menor).
  const [catalogos, pendientes, accesos, cambios, correcciones, columnas, vistas, cierres] = await Promise.all([
    leerCatalogos(),
    perfil.rol === "flujo_menor" ? leerEntregasPendientes() : Promise.resolve([]),
    perfil.rol === "gerente" ? leerAccesos(30) : Promise.resolve([]),
    perfil.rol === "gerente" ? leerCambios(30) : Promise.resolve([]),
    perfil.rol === "gerente" ? leerCorrecciones(30) : Promise.resolve([]),
    perfil.rol === "gerente" ? leerCambiosColumnas(30) : Promise.resolve([]),
    leerNotificacionesVistas(),
    perfil.rol === "gerente" ? leerCierres() : Promise.resolve([]),
  ]);
  /** ¿La fila es de un mes ya cerrado? (flujo mayor, o la caja menor de la fila) */
  const idxCierres = indiceCierres(cierres);
  const mesCerrado = (m: { flujo: string; fecha: string; cuenta_id: number }) =>
    m.flujo === "mayor" ? idxCierres.cerrado("mayor", 0, m.fecha.slice(0, 7)) : idxCierres.cerrado("caja", m.cuenta_id, m.fecha.slice(0, 7));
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
    if (!mesCerrado(c.antes) && !mesCerrado(c.despues)) continue;
    notificaciones.push({
      id: `cambio-${c.id}`,
      tono: c.accion === "anulacion" ? "peligro" : "aviso",
      titulo: c.accion === "anulacion" ? "Fila anulada" : "Fila corregida",
      texto: `${nombrePerfil(c.usuario_id)}, ${soles(c.antes.importe)}${c.accion === "correccion" && c.despues.importe !== c.antes.importe ? ` → ${soles(c.despues.importe)}` : ""}, ${fechaHora(c.fecha)}`,
      fecha: c.fecha.slice(0, 10),
      href: "/historial",
    });
  }
  // Columnas de bancos agregadas, renombradas o quitadas desde la hoja del flujo mayor
  for (const c of columnas) {
    if (yaVista.has(`columna-${c.id}`) || c.usuario_id === perfil.id) continue;
    notificaciones.push({
      id: `columna-${c.id}`,
      tono: c.accion === "quitar" ? "peligro" : "aviso",
      titulo: c.accion === "crear" ? "Columna de banco agregada" : c.accion === "quitar" ? "Columna de banco quitada" : "Columna de banco renombrada",
      texto: `${nombrePerfil(c.usuario_id)}, ${c.accion === "renombrar" ? `${c.antes} → ${c.despues}` : c.accion === "crear" ? c.despues : c.antes}, ${fechaHora(c.fecha)}`,
      fecha: c.fecha.slice(0, 10),
      href: "/historial",
    });
  }
  // Correcciones con clave en ventas, metas o planilla de un mes cerrado
  for (const c of correcciones) {
    if (yaVista.has(`adm-${c.id}`)) continue;
    notificaciones.push({
      id: `adm-${c.id}`,
      tono: "aviso",
      titulo: c.hoja === "planilla" ? "Planilla corregida" : c.hoja === "metas" ? "Meta corregida" : c.hoja === "clientes" ? "Clientes corregidos" : "Venta corregida",
      texto: `${nombrePerfil(c.usuario_id)}, ${c.fila}, ${NOMBRE_CAMPO[c.campo] ?? c.campo}: ${c.antes ?? "—"} → ${c.despues ?? "—"}, ${fechaHora(c.fecha)}`,
      fecha: c.fecha.slice(0, 10),
      href: "/historial",
    });
  }
  // Ingresos: solo desde un equipo nuevo (todos los ingresos se ven en Accesos)
  for (const a of accesos.filter((x) => !x.visto && x.nuevo_dispositivo && x.usuario_id !== perfil.id)) {
    notificaciones.push({
      id: `acceso-${a.id}`,
      tono: "peligro",
      titulo: "Ingreso desde un equipo nuevo",
      texto: `${nombrePerfil(a.usuario_id)}, ${a.dispositivo ?? ""} ${a.sistema ?? ""}, ${a.navegador ?? ""}, ${fechaHora(a.fecha)}`,
      fecha: a.fecha.slice(0, 10),
      href: "/seguridad",
    });
  }

  return notificaciones;
}

/** Mientras se revisa la sesión: el menú oscuro y la silueta, en su lugar definitivo. */
function MarcoEsqueleto() {
  return (
    <div className="min-h-screen lg:pl-56">
      <aside className="fixed inset-y-0 left-0 hidden w-56 bg-lateral lg:block" />
      <div className="h-14 border-b border-borde bg-superficie lg:hidden" />
      {/* Mismos márgenes que la pantalla real, para que nada salte al llegar */}
      <SiluetaPantalla conMarco />
    </div>
  );
}
