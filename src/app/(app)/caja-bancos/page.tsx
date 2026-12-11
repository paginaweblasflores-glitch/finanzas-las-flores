import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Banknote, Clock, Landmark, Send, Wallet, type LucideIcon } from "lucide-react";
import { GraficoBarras } from "@/components/graficos/barras";
import { COLOR_EGRESO, COLOR_INGRESO, SERIES } from "@/components/graficos/paleta";
import { FiltrosMovimientos } from "@/components/movimientos/controles";
import type { ContextoFormulario } from "@/components/movimientos/formulario-movimiento";
import { TablaMovimientos } from "@/components/movimientos/tabla-movimientos";
import { SelectorCorte } from "@/components/selector-corte";
import { CargandoPagina, EncabezadoPagina, EstadoVacio, Tarjeta, TarjetaKpi, TituloTarjeta } from "@/components/ui";
import {
  leerAnios, leerCatalogos, leerEntregasPendientes, leerMovimientos, leerResumenAnual, leerSaldos, leerSerieDiaria,
} from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { armarDiccionarios } from "@/lib/movimientos";
import { exigirModulo, negocioElegido } from "@/lib/sesion";
import type { Cuenta, Flujo } from "@/lib/tipos";
import { cx, hoyLima, MESES_CORTOS, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Caja y bancos" };

export default function PaginaCajaBancos({ searchParams }: PageProps<"/caja-bancos">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Vista gerencial del dinero: cuánto hay y dónde, cómo se movió en el periodo
 * y la lista de movimientos de los dos flujos para consultar. Solo lectura:
 * lo registran las contadoras en sus propios módulos.
 */
async function Contenido({ searchParams }: { searchParams: PageProps<"/caja-bancos">["searchParams"] }) {
  const perfil = await exigirModulo("caja-bancos");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, codigo, anios, saldos, pendientes] = await Promise.all([
    leerCatalogos(), negocioElegido(), leerAnios(), leerSaldos(), leerEntregasPendientes(),
  ]);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const negocio = cat.negocios.find((n) => n.codigo === codigo) ?? null;
  const flujo: Flujo | null = sp.flujo === "mayor" || sp.flujo === "menor" ? sp.flujo : null;
  const cuentaFiltro = Number(sp.cuenta) || null;
  const categoriaFiltro = Number(sp.categoria) || null;
  const tipoFiltro = ["ingreso", "egreso", "transferencia"].includes(sp.tipo ?? "") ? sp.tipo! : null;

  // ---- Saldos de hoy (de las cuentas del negocio elegido y las compartidas) ----
  const cuentas = cat.cuentas.filter((c) => c.activo && (!negocio || c.negocio_id === negocio.id || c.negocio_id === null));
  const saldoDe = (id: number) => saldos.find((s) => s.cuenta_id === id);
  const suma = (lista: Cuenta[]) => lista.filter((c) => c.moneda === "PEN").reduce((s, c) => s + (saldoDe(c.id)?.saldo ?? 0), 0);
  const bancos = cuentas.filter((c) => c.tipo === "banco");
  const efectivo = cuentas.filter((c) => c.tipo === "efectivo");
  const cajas = cuentas.filter((c) => c.tipo === "caja_menor");
  const enTransito = pendientes.filter((p) => cajas.some((c) => c.id === p.cuenta_destino_id));
  const totalTransito = enTransito.reduce((s, p) => s + p.importe, 0);
  const dolares = cuentas.filter((c) => c.moneda === "USD").reduce((s, c) => s + (saldoDe(c.id)?.saldo ?? 0), 0);

  // ---- Cómo se movió el dinero en el periodo ----
  const negocioId = negocio?.id ?? null;
  let etiquetas: string[];
  let ingresos: number[];
  let egresosMayor: number[];
  let gastosMenor: number[];
  if (corte.escala === "mes") {
    const [mayor, menor] = await Promise.all([
      leerSerieDiaria(corte.desde, corte.hasta, "mayor", negocioId),
      leerSerieDiaria(corte.desde, corte.hasta, "menor", negocioId),
    ]);
    const dias = Number(corte.hasta.slice(8));
    etiquetas = Array.from({ length: dias }, (_, i) => String(i + 1));
    const porDia = (serie: typeof mayor, campo: "ingresos" | "egresos") => {
      const v = Array<number>(dias).fill(0);
      for (const p of serie) v[Number(p.fecha.slice(8)) - 1] += p[campo];
      return v;
    };
    const im = porDia(mayor, "ingresos");
    const imn = porDia(menor, "ingresos");
    ingresos = im.map((v, i) => v + imn[i]);
    egresosMayor = porDia(mayor, "egresos");
    gastosMenor = porDia(menor, "egresos");
  } else {
    const [mayor, menor] = await Promise.all([
      leerResumenAnual(corte.anio, "mayor", negocioId),
      leerResumenAnual(corte.anio, "menor", negocioId),
    ]);
    const deMes = (filas: typeof mayor, m: number, tipo: "ingreso" | "egreso") =>
      (filas[m - 1] ?? []).filter((f) => f.tipo === tipo).reduce((s, f) => s + f.importe, 0);
    etiquetas = corte.meses.map((m) => MESES_CORTOS[m - 1]);
    ingresos = corte.meses.map((m) => deMes(mayor, m, "ingreso") + deMes(menor, m, "ingreso"));
    egresosMayor = corte.meses.map((m) => deMes(mayor, m, "egreso"));
    gastosMenor = corte.meses.map((m) => deMes(menor, m, "egreso"));
  }
  const total = (a: number[]) => a.reduce((s, v) => s + v, 0);

  // ---- Movimientos para consultar ----
  const movimientos = await leerMovimientos({
    flujo: flujo ?? undefined, desde: corte.desde, hasta: corte.hasta, negocioId,
    cuentaId: cuentaFiltro, tipo: tipoFiltro, categoriaId: categoriaFiltro, texto: sp.q ?? null,
  });
  const dic = armarDiccionarios(cat);
  const categorias = cat.categorias.filter((c) => !flujo || c.flujo === flujo);
  // La tabla pide un contexto de formulario; gerencia no edita, así que nunca se usa para registrar
  const ctx: ContextoFormulario = {
    flujo: flujo ?? "mayor", negocios: cat.negocios, cuentasOrigen: [], cuentasDestino: [], categorias,
    tasaComision: 0, negocioPorDefecto: null, cuentaPorDefecto: null, hoy, tipos: [],
  };

  const url = (cambios: Record<string, string | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...cambios })) if (v) q.set(k, v);
    return `/caja-bancos?${q.toString()}`;
  };
  const pestana = (activo: boolean) =>
    cx("flex h-8 items-center rounded-lg px-3 text-sm font-semibold transition", activo ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo");

  const grupoCuentas: { titulo: string; icono: LucideIcon; lista: Cuenta[] }[] = [
    { titulo: "Bancos", icono: Landmark, lista: bancos },
    { titulo: "Efectivo", icono: Banknote, lista: efectivo },
    { titulo: "Cajas menores", icono: Wallet, lista: cajas },
  ];

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Caja y bancos"
        descripcion={`${negocio ? negocio.nombre : "Todos los negocios"} · cuánto dinero hay, dónde está y cómo se movió · ${corte.etiqueta}`}
      />
      <SelectorCorte corte={corte} anios={anios} ruta="/caja-bancos" params={sp} hoy={hoy} />

      {/* Cuánto hay hoy */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi etiqueta="Disponible hoy" valor={soles(suma(cuentas))} icono={Landmark} color="primario"
          detalle={dolares ? `Bancos, efectivo y cajas · + ${soles(dolares, "USD")}` : "Bancos, efectivo y cajas, en soles"} />
        <TarjetaKpi etiqueta="En bancos" valor={soles(suma(bancos))} icono={Landmark} color="aqua" detalle={`${bancos.length} cuentas`} />
        <TarjetaKpi etiqueta="En efectivo" valor={soles(suma(efectivo))} icono={Banknote} color="violeta" detalle="Caja principal del flujo mayor" />
        <TarjetaKpi etiqueta="En cajas menores" valor={soles(suma(cajas))} icono={Wallet} color="aviso"
          detalle={totalTransito ? `+ ${soles(totalTransito)} en camino, sin confirmar` : "Todo lo enviado está confirmado"} />
      </div>

      {/* Dónde está: saldo de cada cuenta */}
      <Tarjeta>
        <TituloTarjeta titulo="Saldo de cada cuenta" descripcion="Al día de hoy, con todo lo registrado por las contadoras" />
        <div className="divide-y divide-borde">
          {grupoCuentas.map((g) => (
            <div key={g.titulo} className="px-5 py-4">
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-tinta-3">
                <g.icono className="size-4" aria-hidden /> {g.titulo}
              </p>
              {g.lista.length ? (
                <ul className="grid gap-x-10 gap-y-2.5 md:grid-cols-2 2xl:grid-cols-3">
                  {g.lista.map((c) => {
                    const s = saldoDe(c.id);
                    const n = cat.negocios.find((x) => x.id === c.negocio_id);
                    return (
                      <li key={c.id} className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2 text-tinta-2">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: n?.color ?? "#94a3b8" }} title={n?.nombre ?? "Compartida"} />
                          <span className="truncate">{c.nombre}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-right">
                          <span className={cx("cifra font-semibold", (s?.saldo ?? 0) < 0 ? "text-peligro" : "text-tinta")}>{soles(s?.saldo ?? 0, c.moneda)}</span>
                          {s?.en_transito ? <span className="cifra block text-xs text-aviso">+ {soles(s.en_transito)} en camino</span> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-tinta-3">Sin cuentas.</p>
              )}
            </div>
          ))}
        </div>
      </Tarjeta>

      {/* Cómo se movió */}
      <div className="grid gap-4 xl:grid-cols-5">
        <Tarjeta className="xl:col-span-3">
          <TituloTarjeta titulo="Entradas y salidas de dinero" descripcion={`${corte.escala === "mes" ? "Día a día" : "Mes a mes"} · ${corte.etiqueta} · sin contar traslados entre cuentas`} />
          <div className="p-5">
            <GraficoBarras
              titulo="Ingresos, egresos del flujo mayor y gastos del flujo menor"
              etiquetas={etiquetas}
              series={[
                { nombre: "Ingresos", color: COLOR_INGRESO, valores: ingresos },
                { nombre: "Egresos flujo mayor", color: COLOR_EGRESO, valores: egresosMayor },
                { nombre: "Gastos flujo menor", color: SERIES[6], valores: gastosMenor },
              ]}
            />
          </div>
        </Tarjeta>
        <Tarjeta className="xl:col-span-2">
          <TituloTarjeta titulo="Resumen del periodo" descripcion={corte.etiqueta} />
          <dl className="divide-y divide-borde text-sm">
            {[
              ["Ingresos", total(ingresos), "text-exito"],
              ["Egresos del flujo mayor", -total(egresosMayor), "text-peligro"],
              ["Gastos del flujo menor (cajas)", -total(gastosMenor), "text-peligro"],
            ].map(([t, v, c]) => (
              <div key={t as string} className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-tinta-2">{t}</dt>
                <dd className={cx("cifra font-semibold", c as string)}>{soles(v as number)}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 bg-primario-suave/50 px-5 py-4">
              <dt className="font-semibold">Quedó en el periodo</dt>
              <dd className="cifra text-lg font-bold text-primario-oscuro">{soles(total(ingresos) - total(egresosMayor) - total(gastosMenor))}</dd>
            </div>
          </dl>
          <div className="border-t border-borde px-5 py-3">
            <p className="flex items-center gap-2 text-sm font-medium"><Send className="size-4 text-tinta-3" aria-hidden /> Dinero en camino a las cajas</p>
            {enTransito.length ? (
              <ul className="mt-2 space-y-1 text-sm text-tinta-2">
                {enTransito.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="truncate">{dic.cuentas[p.cuenta_destino_id ?? 0]?.nombre} · desde el {p.fecha.split("-").reverse().join("/")}</span>
                    <span className="cifra font-medium">{soles(p.importe)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-tinta-3">Nada pendiente: las cajas confirmaron todo lo enviado.</p>
            )}
          </div>
        </Tarjeta>
      </div>

      {/* Consultar un movimiento */}
      <Tarjeta>
        <TituloTarjeta
          titulo="Movimientos"
          descripcion={`${movimientos.length >= 1000 ? "Los 1000 más recientes" : `${movimientos.length} registro${movimientos.length === 1 ? "" : "s"}`} · ${corte.etiqueta} · solo consulta`}
          accion={
            <nav className="flex gap-1 rounded-xl border border-borde-fuerte bg-superficie p-1" aria-label="Flujo">
              {([[null, "Ambos flujos"], ["mayor", "Flujo mayor"], ["menor", "Flujo menor"]] as const).map(([v, t]) => (
                <Link key={t} href={url({ flujo: v, categoria: null, cuenta: null })} scroll={false} className={pestana(flujo === v)}>{t}</Link>
              ))}
            </nav>
          }
        />
        <FiltrosMovimientos
          tipos={[{ valor: "ingreso", texto: "Ingresos" }, { valor: "egreso", texto: "Egresos" }, { valor: "transferencia", texto: "Traslados y entregas" }]}
          categorias={categorias.map((c) => ({ valor: String(c.id), texto: `${c.tipo === "ingreso" ? "↑" : "↓"} ${c.nombre}${flujo ? "" : ` · ${c.flujo}`}` }))}
          cuentas={cuentas.map((c) => ({ valor: String(c.id), texto: c.nombre }))}
        />
        {movimientos.length ? (
          <TablaMovimientos movimientos={movimientos} dic={dic} ctx={ctx} perfilId={perfil.id} rol={perfil.rol} cuentaVista={cuentaFiltro} />
        ) : (
          <EstadoVacio icono={Clock} titulo="Sin movimientos" texto="No hay registros con estos filtros en el periodo elegido." />
        )}
      </Tarjeta>
    </div>
  );
}
