"use client";

import { usePathname } from "next/navigation";
import { Esqueleto } from "@/components/ui";
import { cx } from "@/lib/utils";

/** Silueta de la pantalla que está por llegar: se ve al instante, en lugar de una página vacía. */
export function SiluetaPantalla({ conMarco = false }: { conMarco?: boolean }) {
  const ruta = usePathname();
  const enHoja = ruta === "/flujo-mayor" || ruta === "/flujo-menor";
  return (
    <div role="status" aria-label="Cargando la pantalla" className={conMarco ? cx("mx-auto w-full", enHoja ? "px-3 py-4 lg:px-5 lg:py-5" : "max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8") : undefined}>
      <div className="barra-progreso no-imprimir" aria-hidden />
      {enHoja ? (
        <div className="flex h-[calc(100dvh-5.5rem)] min-h-[500px] flex-col lg:h-[calc(100dvh-2.5rem)]">
          <div className="mb-2.5 flex h-9 items-center justify-between"><Esqueleto className="h-6 w-56" /><Esqueleto className="h-9 w-64" /></div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
            <div className="h-8 shrink-0 border-b border-[#b5b5b5]" />
            <div className={ruta === "/flujo-mayor" ? "h-9 shrink-0 bg-[#1f3864]" : "h-9 shrink-0 bg-[#17616b]"} />
            {/* Renglones de la hoja, sin datos todavía */}
            <div className="min-h-0 flex-1 bg-[repeating-linear-gradient(to_bottom,transparent_0_29px,#d4d4d4_29px_30px)]" />
            <div className="h-9 shrink-0 border-t-2 border-[#1a7f43] bg-[#eaf5ee]" />
            <div className="h-[76px] shrink-0 bg-[#e6e6e6]" />
          </div>
        </div>
      ) : (
        <>
          <Esqueleto className="mb-2 h-8 w-64" />
          <Esqueleto className="mb-6 h-5 w-96 max-w-full" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-[108px] rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta"><Esqueleto className="h-4 w-28" /><Esqueleto className="mt-3 h-7 w-36" /></div>)}
          </div>
          <div className="mt-5 space-y-5 rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
            {Array.from({ length: 8 }, (_, i) => <Esqueleto key={i} className="h-6" />)}
          </div>
        </>
      )}
    </div>
  );
}
