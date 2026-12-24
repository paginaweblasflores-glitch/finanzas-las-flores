"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, use, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Bell, FileSpreadsheet, Gauge, History, Landmark, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Percent, Settings, Sheet, ShieldCheck, Store, Users,
  CalendarRange, ChartColumn, Table2, TrendingUp, X, type LucideIcon,
} from "lucide-react";
import { descartarNotificaciones } from "@/app/(app)/actions";
import { cerrarSesion } from "@/app/login/actions";
import { Avisos } from "@/components/avisos";
import { BarraProgreso } from "@/components/barra-progreso";
import type { Perfil, Rol } from "@/lib/tipos";
import { cx, iniciales } from "@/lib/utils";

export interface Notificacion {
  id: string;
  tono: "aviso" | "peligro" | "info";
  titulo: string;
  texto: string;
  fecha: string;
  href: string;
}

interface ItemMenu {
  href: string;
  etiqueta: string;
  icono: LucideIcon;
  roles: Rol[];
}

// Cada rol ve sus módulos ordenados de lo más importante a lo menos. El primero es su pantalla de entrada.
// Gerencia los ve en bloques, según el área que hace el trabajo.
const GRUPOS: { titulo: string; items: ItemMenu[] }[] = [
  {
    titulo: "Gerencia",
    items: [
      { href: "/indicadores", etiqueta: "Informe ejecutivo", icono: Gauge, roles: ["gerente"] },
      { href: "/estado-resultados", etiqueta: "Estado de resultados", icono: FileSpreadsheet, roles: ["gerente"] },
      { href: "/ratios", etiqueta: "Ratios financieros", icono: Percent, roles: ["gerente"] },
      { href: "/pronostico", etiqueta: "Pronóstico y demanda", icono: TrendingUp, roles: ["gerente"] },
    ],
  },
  {
    titulo: "Contabilidad",
    items: [
      { href: "/resumen", etiqueta: "Tabla dinámica", icono: Table2, roles: ["gerente"] },
      { href: "/caja-bancos", etiqueta: "Tesorería", icono: Landmark, roles: ["gerente"] },
      { href: "/pronostico-contable", etiqueta: "Pronóstico contable", icono: CalendarRange, roles: ["gerente"] },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/ventas", etiqueta: "Ventas del día", icono: Store, roles: ["gerente"] },
      { href: "/score-card", etiqueta: "Score Card", icono: ChartColumn, roles: ["gerente"] },
      { href: "/planillas", etiqueta: "Planillas", icono: Users, roles: ["gerente"] },
    ],
  },
  {
    titulo: "Control",
    items: [
      { href: "/historial", etiqueta: "Historial de cambios", icono: History, roles: ["gerente"] },
      { href: "/seguridad", etiqueta: "Accesos", icono: ShieldCheck, roles: ["gerente"] },
      { href: "/configuracion", etiqueta: "Configuración", icono: Settings, roles: ["gerente"] },
    ],
  },
  {
    titulo: "Registro",
    items: [
      { href: "/flujo-mayor", etiqueta: "Flujo mayor", icono: Sheet, roles: ["flujo_mayor"] },
      { href: "/bancos", etiqueta: "Resumen de bancos", icono: Landmark, roles: ["flujo_mayor"] },
      { href: "/flujo-menor", etiqueta: "Flujo de caja", icono: Sheet, roles: ["flujo_menor"] },
      { href: "/resumen", etiqueta: "Tabla dinámica", icono: Table2, roles: ["flujo_mayor", "flujo_menor"] },
      { href: "/pronostico-contable", etiqueta: "Pronóstico", icono: CalendarRange, roles: ["flujo_menor"] },
      { href: "/ventas", etiqueta: "Ventas del día", icono: Store, roles: ["administracion"] },
      { href: "/score-card", etiqueta: "Score Card", icono: ChartColumn, roles: ["administracion"] },
      { href: "/planillas", etiqueta: "Planillas", icono: Users, roles: ["administracion"] },
    ],
  },
];

/** Se recuerda en una cookie para que el servidor ya dibuje el menú como se dejó, sin saltos. */
function recordarMenu(oculto: boolean) {
  document.cookie = `menu_oculto=${oculto ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
}

interface Props {
  /** Logo y nombre de la empresa del usuario. */
  marca: { nombre: string; logo: string };
  /** El menú de escritorio se dejó oculto (solo iconos). */
  menuOculto: boolean;
  perfil: Perfil;
  /** Llegan después de la pantalla: no la hacen esperar. */
  notificaciones: Promise<Notificacion[]>;
  children: ReactNode;
}

const AlEstarLista = createContext<() => void>(() => {});

/** Va al final de cada pantalla: avisa que ya se ve completa y recién entonces se precargan las demás. */
export function PantallaLista() {
  const avisar = use(AlEstarLista);
  useEffect(() => avisar(), [avisar]);
  return null;
}

/** La pantalla del menú o una de sus páginas internas; «/pronostico» no es «/pronostico-contable». */
const estaEn = (ruta: string, href: string) => ruta === href || ruta.startsWith(`${href}/`);

export function MarcoApp({ marca, menuOculto, perfil, notificaciones, children }: Props) {
  const ruta = usePathname();
  // La empresa que mira la gerencia se mantiene al pasar de un módulo a otro
  const empresa = useSearchParams().get("empresa");
  // El cajón móvil queda abierto solo para la ruta en que se abrió: al navegar se cierra solo.
  const [rutaAbierta, setRutaAbierta] = useState<string | null>(null);
  const abierto = rutaAbierta === ruta;
  const setAbierto = (v: boolean) => setRutaAbierta(v ? ruta : null);
  const [oculto, setOculto] = useState(menuOculto);
  const alternarMenu = () => { recordarMenu(!oculto); setOculto(!oculto); };
  const actual = GRUPOS.flatMap((g) => g.items).find((i) => i.roles.includes(perfil.rol) && estaEn(ruta, i.href));
  // Las hojas de registro usan todo el ancho de la pantalla, como el Excel
  const enHoja = ruta === "/flujo-mayor" || ruta === "/flujo-menor";

  // Las otras pantallas del menú se precargan de una en una cuando la actual ya se ve:
  // pedirlas todas a la vez le quitaba velocidad a la que el usuario está esperando.
  const [lista, setLista] = useState(false);
  const [alEstarLista] = useState(() => () => setLista(true));
  const [precargadas, setPrecargadas] = useState(0);
  const modulos = GRUPOS.flatMap((g) => g.items).filter((i) => i.roles.includes(perfil.rol)).map((i) => i.href);
  useEffect(() => {
    if (!lista || precargadas > modulos.length) return;
    const t = setTimeout(() => setPrecargadas((n) => n + 1), 250);
    return () => clearTimeout(t);
  }, [lista, precargadas, modulos.length]);

  const gerente = perfil.rol === "gerente";
  // Si el menú no entra completo, que la pantalla abierta se vea en él
  useEffect(() => {
    document.querySelectorAll('nav[aria-label="Principal"] [aria-current=page]').forEach((e) => e.scrollIntoView({ block: "nearest" }));
  }, [ruta]);

  // «mini»: solo iconos, para dejarle el ancho al contenido
  const lateral = (mini: boolean) => (
    <div className="flex h-full flex-col">
      {/* Marca */}
      <div className={cx("flex items-center gap-3 pb-3 pt-4", mini ? "flex-col px-2" : "pl-5 pr-3")}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white">
          <Image src={marca.logo} alt="" width={34} height={34} loading="eager" />
        </span>
        <div className={cx("min-w-0", mini && "hidden")}>
          <p className="truncate text-[15px] font-semibold text-white">{marca.nombre}</p>
          <p className="truncate text-xs text-lateral-tenue">Gestión financiera</p>
        </div>
        <button onClick={() => setAbierto(false)} className="ml-auto grid size-8 place-items-center rounded-lg text-lateral-texto hover:bg-lateral-3 lg:hidden" aria-label="Cerrar menú">
          <X className="size-5" />
        </button>
        <button
          onClick={alternarMenu}
          title={mini ? "Mostrar menú" : "Ocultar menú"}
          aria-label={mini ? "Mostrar menú" : "Ocultar menú"}
          aria-expanded={!mini}
          className={cx("hidden size-9 shrink-0 place-items-center rounded-lg text-lateral-texto transition hover:bg-lateral-3 hover:text-white lg:grid", !mini && "ml-auto")}
        >
          {mini ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
        </button>
      </div>

      {/* Navegación */}
      <nav className="lateral-desplazable mt-1 flex-1 overflow-y-auto px-3 pb-2" aria-label="Principal">
        {GRUPOS.map((g) => {
          const items = g.items.filter((i) => i.roles.includes(perfil.rol));
          if (!items.length) return null;
          return (
            <div key={g.titulo} className={cx("mt-3", gerente && "lg:mt-2 [&+&]:lg:border-t [&+&]:lg:border-lateral-borde [&+&]:lg:pt-2")}>
              {mini ? <div aria-hidden className="mx-2 mb-2 border-t border-lateral-borde" /> : <p className="px-3 pb-1 text-[12px] font-semibold uppercase tracking-wider text-lateral-tenue">{g.titulo}</p>}
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const activo = estaEn(ruta, i.href);
                  return (
                    <li key={i.href}>
                      <Link
                        href={empresa && gerente && g.titulo !== "Control" ? `${i.href}?empresa=${encodeURIComponent(empresa)}` : i.href}
                        prefetch={modulos.indexOf(i.href) < precargadas}
                        aria-current={activo ? "page" : undefined}
                        title={mini ? i.etiqueta : undefined}
                        className={cx(
                          mini && "justify-center",
                          "group relative flex min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition",
                          // Gerencia tiene más módulos: filas más juntas en escritorio
                          gerente && "lg:min-h-[30px] lg:gap-2.5 lg:whitespace-nowrap lg:py-1",
                          activo ? "bg-lateral-3 text-white" : "text-lateral-texto hover:bg-lateral-2 hover:text-white",
                        )}
                      >
                        {activo && <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[#e3b84e]" />}
                        <i.icono className={cx("size-[17px] shrink-0", activo ? "text-[#f2d184]" : "text-lateral-tenue group-hover:text-lateral-texto")} aria-hidden />
                        <span className={cx(mini && "sr-only")}>{i.etiqueta}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Avisos (antes en la barra superior) */}
      <div className="border-t border-lateral-borde px-3 pt-2">
        <Suspense fallback={<CampanaNotificaciones notificaciones={[]} mini={mini} />}><CampanaConDatos promesa={notificaciones} mini={mini} /></Suspense>
      </div>

      {/* Usuario */}
      <div className="px-3 pb-2 pt-1">
        <div className={cx("flex items-center gap-1", mini && "flex-col")}>
          <Link
            href="/perfil"
            prefetch={precargadas > modulos.length}
            onClick={() => setAbierto(false)}
            title="Mi perfil"
            aria-current={ruta === "/perfil" ? "page" : undefined}
            className={cx(
              "group/perfil flex min-w-0 items-center gap-3 rounded-xl py-1.5 transition", mini ? "px-1" : "flex-1 px-2",
              ruta === "/perfil" ? "bg-lateral-3" : "hover:bg-lateral-2",
            )}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#2a737e] text-sm font-semibold text-white">
              {iniciales(perfil.nombre)}
            </span>
            <span className={cx("min-w-0 flex-1", mini && "sr-only")}>
              <span className="block truncate text-sm font-semibold text-white">{perfil.nombre}</span>
              <span className="block truncate text-xs text-lateral-tenue group-hover/perfil:text-lateral-texto group-aria-[current=page]/perfil:text-lateral-texto">{perfil.cargo}</span>
            </span>
          </Link>
          <form action={cerrarSesion}>
            <button type="submit" title="Cerrar sesión" aria-label="Cerrar sesión" className="grid size-9 place-items-center rounded-lg text-lateral-texto transition hover:bg-lateral-3 hover:text-white">
              <LogOut className="size-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className={cx("min-h-screen print:pl-0", oculto ? "lg:pl-16" : "lg:pl-56")}>
      <BarraProgreso />
      {/* Barra lateral fija en escritorio */}
      <aside className={cx("no-imprimir fixed inset-y-0 left-0 z-30 hidden border-r border-lateral-borde bg-lateral lg:block", oculto ? "w-16" : "w-56")}>{lateral(oculto)}</aside>

      {/* Barra lateral como cajón en móvil */}
      {abierto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-tinta/50 backdrop-blur-[2px]" onClick={() => setAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] bg-lateral shadow-flotante animar-aparecer">{lateral(false)}</aside>
        </div>
      )}

      {/* En escritorio no hay barra superior: todo el alto es para el contenido. En celular, solo el botón del menú. */}
      <header className="no-imprimir sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-borde bg-superficie/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setAbierto(true)} className="relative grid size-9 place-items-center rounded-lg text-tinta-2 hover:bg-fondo" aria-label="Abrir menú">
          <Menu className="size-5" />
          <Suspense><PuntoDeAvisos promesa={notificaciones} /></Suspense>
        </button>
        <span className="truncate font-semibold text-tinta">{ruta === "/perfil" ? "Mi perfil" : actual?.etiqueta ?? marca.nombre}</span>
      </header>

      <main className={cx("mx-auto w-full", enHoja ? "px-3 py-4 lg:px-5 lg:py-5" : "max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8")}><AlEstarLista value={alEstarLista}>{children}</AlEstarLista></main>
      <Avisos />
    </div>
  );
}

/* ------------------------------------------------------------------ */
function CampanaConDatos({ promesa, mini }: { promesa: Promise<Notificacion[]>; mini: boolean }) {
  return <CampanaNotificaciones notificaciones={use(promesa)} mini={mini} />;
}

function PuntoDeAvisos({ promesa }: { promesa: Promise<Notificacion[]> }) {
  const n = use(promesa).length;
  if (!n) return null;
  return <span className="absolute right-1 top-1 size-2 rounded-full bg-peligro ring-2 ring-superficie"><span className="sr-only">{n} avisos</span></span>;
}

function CampanaNotificaciones({ notificaciones, mini }: { notificaciones: Notificacion[]; mini: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [, iniciar] = useTransition();
  // Las abiertas se ocultan al instante, sin esperar a que el servidor responda
  const [ocultas, setOcultas] = useState<Set<string>>(() => new Set());
  const ref = useRef<HTMLDivElement>(null);
  const visibles = notificaciones.filter((n) => !ocultas.has(n.id));

  useEffect(() => {
    const cerrar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  const descartar = (ids: string[]) => {
    setOcultas((prev) => new Set([...prev, ...ids]));
    iniciar(() => descartarNotificaciones(ids));
  };

  const puntos = { aviso: "bg-acento", peligro: "bg-peligro", info: "bg-primario" };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setAbierto((v) => !v)}
        aria-label={`Avisos: ${visibles.length}`}
        aria-expanded={abierto}
        className={cx(
          "relative flex h-9 w-full items-center gap-3 rounded-lg text-[13.5px] font-medium transition", mini ? "justify-center px-0" : "px-3",
          abierto ? "bg-lateral-3 text-white" : "text-lateral-texto hover:bg-lateral-2 hover:text-white",
        )}
      >
        <Bell className="size-[18px] text-lateral-tenue" aria-hidden />
        {!mini && "Avisos"}
        {visibles.length > 0 && (
          <span className={cx("grid h-5 min-w-5 place-items-center rounded-full bg-peligro px-1.5 text-[12px] font-bold text-white", mini ? "absolute -right-1 -top-1 scale-90" : "ml-auto")}>
            {visibles.length > 9 ? "9+" : visibles.length}
          </span>
        )}
      </button>
      {abierto && (
        // Escritorio: se abre a la derecha del menú. Celular (cajón): hacia arriba.
        <div className="absolute bottom-full left-0 z-40 mb-2 w-full overflow-hidden rounded-2xl border border-borde bg-superficie text-tinta shadow-flotante animar-aparecer lg:bottom-0 lg:left-full lg:mb-0 lg:ml-4 lg:w-[360px]">
          <div className="flex items-center justify-between border-b border-borde px-4 py-3">
            <p className="text-sm font-semibold">Avisos</p>
            {visibles.length > 1 && (
              <button onClick={() => descartar(visibles.map((n) => n.id))} className="text-xs font-medium text-primario hover:underline">
                Marcar todo como leído
              </button>
            )}
          </div>
          {visibles.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-tinta-3">Todo al día. No hay avisos nuevos.</p>
          ) : (
            <ul className="desplazable max-h-[380px] divide-y divide-borde overflow-y-auto">
              {visibles.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.href}
                    onClick={() => { setAbierto(false); descartar([n.id]); }}
                    className="flex gap-3 px-4 py-3 hover:bg-superficie-2"
                  >
                    <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", puntos[n.tono])} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-tinta">{n.titulo}</span>
                      <span className="block truncate text-xs text-tinta-3">{n.texto}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
