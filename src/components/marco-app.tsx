"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Bell, Building2, Check, ChevronsUpDown, FileSpreadsheet, Gauge, Landmark, LayoutDashboard, LogOut,
  Menu, PieChart, Settings, ShieldCheck, Wallet, X, type LucideIcon,
} from "lucide-react";
import { descartarNotificaciones, elegirNegocio } from "@/app/(app)/actions";
import { cerrarSesion } from "@/app/login/actions";
import { Avisos } from "@/components/avisos";
import { BarraProgreso } from "@/components/barra-progreso";
import type { Negocio, Perfil, Rol } from "@/lib/tipos";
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

// Cada rol ve sus módulos ordenados de lo más importante a lo menos.
// Gerencia no ve los módulos de trabajo de las contadoras: lo que registran le llega consolidado.
const GRUPOS: { titulo: string; items: ItemMenu[] }[] = [
  {
    titulo: "Gerencia",
    items: [
      { href: "/indicadores", etiqueta: "Tablero gerencial", icono: Gauge, roles: ["gerente"] },
      { href: "/estado-resultados", etiqueta: "Estado de resultados", icono: FileSpreadsheet, roles: ["gerente"] },
      { href: "/caja-bancos", etiqueta: "Caja y bancos", icono: Landmark, roles: ["gerente"] },
    ],
  },
  {
    titulo: "Mi trabajo",
    items: [
      { href: "/panel", etiqueta: "Inicio", icono: LayoutDashboard, roles: ["flujo_mayor", "flujo_menor"] },
      { href: "/flujo-mayor", etiqueta: "Flujo mayor", icono: Landmark, roles: ["flujo_mayor"] },
      { href: "/flujo-menor", etiqueta: "Mi caja", icono: Wallet, roles: ["flujo_menor"] },
      { href: "/resumen", etiqueta: "Resumen", icono: PieChart, roles: ["flujo_mayor", "flujo_menor"] },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/seguridad", etiqueta: "Seguridad y accesos", icono: ShieldCheck, roles: ["gerente"] },
      { href: "/configuracion", etiqueta: "Configuración", icono: Settings, roles: ["gerente"] },
    ],
  },
];

const TODOS = { codigo: "todos", nombre: "Todos los negocios", descripcion: "Vista consolidada", color: "#94a3b8" };

interface Props {
  perfil: Perfil;
  negocios: Negocio[];
  negocioElegido: string | null;
  notificaciones: Notificacion[];
  children: ReactNode;
}

export function MarcoApp({ perfil, negocios, negocioElegido, notificaciones, children }: Props) {
  const ruta = usePathname();
  // El cajón móvil queda abierto solo para la ruta en que se abrió: al navegar se cierra solo.
  const [rutaAbierta, setRutaAbierta] = useState<string | null>(null);
  const abierto = rutaAbierta === ruta;
  const setAbierto = (v: boolean) => setRutaAbierta(v ? ruta : null);
  const actual = GRUPOS.flatMap((g) => g.items).find((i) => i.roles.includes(perfil.rol) && ruta.startsWith(i.href));
  const negocio = negocios.find((n) => n.codigo === negocioElegido) ?? TODOS;
  const conSelector = perfil.rol !== "flujo_menor";

  const lateral = (
    <div className="flex h-full flex-col">
      {/* Marca */}
      <div className="flex items-center gap-3 px-5 pb-3 pt-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white">
          <Image src="/logos/corporacion-circle.png" alt="" width={34} height={34} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-white">Las Flores</p>
          <p className="truncate text-xs text-lateral-tenue">Gestión financiera</p>
        </div>
        <button onClick={() => setAbierto(false)} className="ml-auto grid size-8 place-items-center rounded-lg text-lateral-texto hover:bg-lateral-3 lg:hidden" aria-label="Cerrar menú">
          <X className="size-5" />
        </button>
      </div>

      {conSelector && <SelectorNegocio negocios={negocios} actual={negocio} />}

      {/* Navegación */}
      <nav className="lateral-desplazable mt-1 flex-1 overflow-y-auto px-3 pb-2" aria-label="Principal">
        {GRUPOS.map((g) => {
          const items = g.items.filter((i) => i.roles.includes(perfil.rol));
          if (!items.length) return null;
          return (
            <div key={g.titulo} className="mt-3">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-lateral-tenue">{g.titulo}</p>
              <ul className="space-y-0.5">
                {items.map((i) => {
                  const activo = ruta.startsWith(i.href);
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        prefetch
                        aria-current={activo ? "page" : undefined}
                        className={cx(
                          "group relative flex min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition",
                          activo ? "bg-lateral-3 text-white" : "text-lateral-texto hover:bg-lateral-2 hover:text-white",
                        )}
                      >
                        {activo && <span aria-hidden className="absolute -left-3 top-1.5 h-6 w-1 rounded-r-full bg-[#5b8ff5]" />}
                        <i.icono className={cx("size-[17px] shrink-0", activo ? "text-[#8fb3ff]" : "text-lateral-tenue group-hover:text-lateral-texto")} aria-hidden />
                        {i.etiqueta}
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
        <CampanaNotificaciones notificaciones={notificaciones} />
      </div>

      {/* Usuario */}
      <div className="px-3 pb-2 pt-1">
        <div className="flex items-center gap-1">
          <Link
            href="/perfil"
            prefetch
            onClick={() => setAbierto(false)}
            title="Mi perfil"
            aria-current={ruta === "/perfil" ? "page" : undefined}
            className={cx(
              "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 transition",
              ruta === "/perfil" ? "bg-lateral-3" : "hover:bg-lateral-2",
            )}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#2b4a75] text-sm font-semibold text-white">
              {iniciales(perfil.nombre)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">{perfil.nombre}</span>
              <span className="block truncate text-xs text-lateral-tenue">{perfil.cargo}</span>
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
    <div className="min-h-screen lg:pl-56">
      <BarraProgreso />
      {/* Barra lateral fija en escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 border-r border-lateral-borde bg-lateral lg:block">{lateral}</aside>

      {/* Barra lateral como cajón en móvil */}
      {abierto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-tinta/50 backdrop-blur-[2px]" onClick={() => setAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] bg-lateral shadow-flotante animar-aparecer">{lateral}</aside>
        </div>
      )}

      {/* En escritorio no hay barra superior: todo el alto es para el contenido. En celular, solo el botón del menú. */}
      <header className="no-imprimir sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-borde bg-superficie/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setAbierto(true)} className="relative grid size-9 place-items-center rounded-lg text-tinta-2 hover:bg-fondo" aria-label={`Abrir menú${notificaciones.length ? ` (${notificaciones.length} avisos)` : ""}`}>
          <Menu className="size-5" />
          {notificaciones.length > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-peligro ring-2 ring-superficie" aria-hidden />}
        </button>
        <span className="truncate font-semibold text-tinta">{ruta === "/perfil" ? "Mi perfil" : actual?.etiqueta ?? "Inicio"}</span>
      </header>

      <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      <Avisos />
    </div>
  );
}

/* ------------------------------------------------------------------ */
function SelectorNegocio({ negocios, actual }: { negocios: Negocio[]; actual: { codigo: string; nombre: string; color: string; descripcion: string | null } }) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cerrar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  const opciones = [TODOS, ...negocios];
  return (
    <div ref={ref} className="relative px-3">
      <button
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-haspopup="listbox"
        className={cx("flex w-full items-center gap-2.5 rounded-xl border border-lateral-borde bg-lateral-2 px-2.5 py-2.5 text-left transition hover:border-[#2d4a72]", pendiente && "opacity-70")}
      >
        <Building2 className="size-[18px] shrink-0 text-lateral-tenue" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] text-lateral-tenue">Negocio</span>
          <span className="flex items-start gap-2 text-[13.5px] font-semibold leading-snug text-white">
            <span className="mt-[5px] size-2 shrink-0 rounded-full" style={{ background: actual.color }} aria-hidden />
            {actual.nombre}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-lateral-tenue" aria-hidden />
      </button>
      {abierto && (
        <ul role="listbox" className="absolute inset-x-3 top-full z-40 mt-1.5 overflow-hidden rounded-xl border border-lateral-borde bg-lateral-2 p-1 shadow-flotante animar-aparecer">
          {opciones.map((n) => (
            <li key={n.codigo}>
              <button
                role="option"
                aria-selected={n.codigo === actual.codigo}
                onClick={() => {
                  setAbierto(false);
                  iniciar(() => elegirNegocio(n.codigo));
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-lateral-3"
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: n.color }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{n.nombre}</span>
                  <span className="block truncate text-xs text-lateral-tenue">{n.descripcion}</span>
                </span>
                {n.codigo === actual.codigo && <Check className="size-4 text-[#8fb3ff]" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
function CampanaNotificaciones({ notificaciones }: { notificaciones: Notificacion[] }) {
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
          "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition",
          abierto ? "bg-lateral-3 text-white" : "text-lateral-texto hover:bg-lateral-2 hover:text-white",
        )}
      >
        <Bell className="size-[18px] text-lateral-tenue" aria-hidden />
        Avisos
        {visibles.length > 0 && (
          <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-peligro px-1.5 text-[11px] font-bold text-white">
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
