import type { Metadata } from "next";
import { Landmark } from "lucide-react";
import { Hoja } from "@/components/hoja/hoja";
import { EstadoVacio, Tarjeta } from "@/components/ui";
import { BotonCerrarMes } from "@/components/cierre-mes";
import { indiceCierres, mesesPorCerrar } from "@/lib/cierres";
import { leerAnios, leerCatalogos, leerCierres, leerMovimientos, leerSaldosAl } from "@/lib/cache";
import { bloquesDeBancos, filasMayor } from "@/lib/hojas";
import { contextoHoja } from "@/lib/hojas-servidor";
import { exigirModulo } from "@/lib/sesion";
import { hoyLima, periodoDe, periodoValido, rangoDeVista } from "@/lib/utils";

export const metadata: Metadata = { title: "Flujo mayor" };

export default function PaginaFlujoMayor({ searchParams }: PageProps<"/flujo-mayor">) {
  return <Contenido searchParams={searchParams} />;
}

/** La hoja «CONSORCIO LAS FLORES EFECTIVO» de la Gerente Financiera: efectivo y bancos en la misma fila. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/flujo-mayor">["searchParams"] }) {
  const perfil = await exigirModulo("flujo-mayor");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const hoja = sp.hoja === "dolares" ? "dolares" : "soles";
  const hoy = hoyLima();
  const periodo = periodoValido(sp.periodo, periodoDe(hoy));
  // «Todo el año»: los 12 meses juntos, solo para consultar y filtrar
  const todoAnio = sp.todo === "1";
  const { desde, hasta } = rangoDeVista(periodo, todoAnio);
  // Todo a la vez: ninguna consulta espera a otra
  const [cat, cierres, anios, delMes, saldosAl] = await Promise.all([
    leerCatalogos(), leerCierres(), leerAnios(), leerMovimientos({ flujo: "mayor", desde, hasta }), leerSaldosAl(desde),
  ]);
  const ctx = contextoHoja(cat, "mayor", hoja, perfil.id);
  if (!ctx) {
    return (
      <Tarjeta>
        <EstadoVacio icono={Landmark} titulo="Falta la cuenta de efectivo" texto="Pida a gerencia que active la cuenta de efectivo en Configuración." />
      </Tarjeta>
    );
  }

  // El efectivo en dólares tiene su propia hoja (DOLARES): cada fila va solo en la suya
  const dolares = cat.cuentas.filter((c) => c.tipo === "efectivo" && c.moneda === "USD").map((c) => c.id);
  const enDolares = new Set(delMes.filter((m) => !m.origen_id && (dolares.includes(m.cuenta_id) || dolares.includes(m.cuenta_destino_id ?? 0))).map((m) => m.id));
  const lista = delMes.filter((m) => enDolares.has(m.origen_id ?? m.id) === (hoja === "dolares")).reverse();

  const inicial = (id: number) => saldosAl?.[id] ?? cat.cuentas.find((c) => c.id === id)?.saldo_inicial ?? 0;
  const inicio = { caja: inicial(ctx.cajaId), bancos: bloquesDeBancos(ctx.cuentas).map((b) => inicial(b.cuentaId)) };
  const [anio] = periodo.split("-").map(Number);

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-[500px] flex-col lg:h-[calc(100dvh-2.5rem)]">
      <Hoja
        key={`${hoja}-${periodo}-${todoAnio}`}
        todoAnio={todoAnio}
        variante="mayor"
        hoja={hoja}
        titulo={hoja === "dolares" ? "CONSORCIO LAS FLORES EFECTIVO DOLARES" : "CONSORCIO LAS FLORES EFECTIVO"}
        filas={filasMayor(lista, ctx, inicio, perfil.id)}
        inicio={inicio}
        ctx={ctx}
        hoy={hoy}
        periodo={periodo}
        anios={anios.includes(anio) ? anios : [...anios, anio].sort((a, b) => b - a)}
        ruta="/flujo-mayor"
        cerrado={indiceCierres(cierres).cerrado("mayor", 0, periodo)}
        extra={perfil.rol === "flujo_mayor" && <BotonCerrarMes pendientes={mesesPorCerrar(cierres, "mayor", 0, hoy)} />}
      />
    </div>
  );
}
