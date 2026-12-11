import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wallet } from "lucide-react";
import { BotonNuevoMovimiento, FiltrosMovimientos } from "@/components/movimientos/controles";
import { EntregasPendientes } from "@/components/movimientos/entregas-pendientes";
import type { ContextoFormulario } from "@/components/movimientos/formulario-movimiento";
import { TablaExcel } from "@/components/movimientos/tabla-excel";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { CargandoPagina, EncabezadoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { leerCatalogos, leerEntregasPendientes, leerMovimientos, leerSaldos, leerSaldosAl } from "@/lib/cache";
import { armarDiccionarios, conSaldo } from "@/lib/movimientos";
import { exigirModulo, soloLectura } from "@/lib/sesion";
import { cx, hoyLima, nombrePeriodo, periodoDe, periodoValido, rangoDePeriodo, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Flujo menor" };

export default function PaginaFlujoMenor({ searchParams }: PageProps<"/flujo-menor">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Caja menor como el Excel de Flor: Fecha · Concepto · Detalle · Descripción · Responsable ·
 * Comprobante · Importe · Saldo, con el saldo fila por fila y lo nuevo al final.
 * Los gráficos por concepto (planilla incluida) están en «Resumen por conceptos».
 */
async function Contenido({ searchParams }: { searchParams: PageProps<"/flujo-menor">["searchParams"] }) {
  const perfil = await exigirModulo("flujo-menor");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, saldos, pendientesTodas] = await Promise.all([leerCatalogos(), leerSaldos(), leerEntregasPendientes()]);

  const cajas = cat.cuentas.filter(
    (c) => c.tipo === "caja_menor" && c.activo && (perfil.rol === "gerente" || c.responsable_id === perfil.id),
  );
  if (!cajas.length) {
    return (
      <Tarjeta>
        <EstadoVacio icono={Wallet} titulo="No tienes una caja asignada" texto="Pide a gerencia que te asigne como responsable de una caja menor en Configuración." />
      </Tarjeta>
    );
  }

  const caja = cajas.find((c) => c.id === Number(sp.caja)) ?? cajas[0];
  const hoy = hoyLima();
  const actual = periodoDe(hoy);
  const periodo = periodoValido(sp.periodo, actual);
  const { desde, hasta } = rangoDePeriodo(periodo);

  const [delMes, saldosAl] = await Promise.all([
    leerMovimientos({ flujo: "menor", desde, hasta, cuentaId: caja.id }),
    leerSaldosAl(desde),
  ]);

  // Saldo fila por fila sobre todo el mes; los filtros solo ocultan filas (como un filtro de Excel)
  const saldoInicial = saldosAl ? (saldosAl[caja.id] ?? caja.saldo_inicial) : null;
  const todas = conSaldo([...delMes].reverse(), caja.id, saldoInicial);
  const saldoFinal = todas.length ? todas[todas.length - 1].saldo : saldoInicial;

  const dic = armarDiccionarios(cat);
  const categorias = cat.categorias.filter((c) => c.flujo === "menor");
  const tipoFiltro = ["ingreso", "egreso", "transferencia"].includes(sp.tipo ?? "") ? sp.tipo : null;
  const subsDeCategoria = new Set(categorias.find((c) => c.id === Number(sp.categoria))?.subcategorias.map((s) => s.id) ?? []);
  const texto = (sp.q ?? "").trim().toLowerCase();
  const filas = todas.filter(({ m }) =>
    (!tipoFiltro || m.tipo === tipoFiltro) &&
    (!sp.categoria || subsDeCategoria.has(m.subcategoria_id ?? -1)) &&
    (!texto || [m.descripcion, m.responsable, m.comprobante].some((v) => v?.toLowerCase().includes(texto))),
  );

  const pendientes = pendientesTodas.filter((p) => p.cuenta_destino_id === caja.id);
  const verSolo = soloLectura(perfil.rol);
  const puedeConfirmar = !verSolo && caja.responsable_id === perfil.id;

  const ctx: ContextoFormulario = {
    flujo: "menor",
    negocios: cat.negocios.filter((n) => n.activo),
    cuentasOrigen: [caja],
    cuentasDestino: [],
    categorias,
    tasaComision: 0,
    negocioPorDefecto: caja.negocio_id,
    cuentaPorDefecto: caja.id,
    hoy,
    tipos: ["egreso", "ingreso"],
  };

  const enlace = (id: number) => {
    const p = new URLSearchParams();
    if (sp.periodo) p.set("periodo", sp.periodo);
    p.set("caja", String(id));
    return `/flujo-menor?${p.toString()}`;
  };
  const saldoDe = (id: number) => saldos.find((s) => s.cuenta_id === id);

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo={cajas.length > 1 ? "Flujo menor" : caja.nombre}
        descripcion={`${nombrePeriodo(periodo)}. Cada gasto nuevo se agrega al final con su saldo, como en su Excel.${verSolo ? " Solo lectura: lo registra la contadora." : ""}`}
        acciones={
          <>
            <SelectorPeriodo periodo={periodo} actual={actual} ruta="/flujo-menor" params={sp} />
            {!verSolo && <BotonNuevoMovimiento ctx={ctx} texto="Registrar gasto" tipo="egreso" />}
          </>
        }
      />

      {pendientes.length > 0 && (
        <EntregasPendientes
          puedeConfirmar={puedeConfirmar}
          entregas={pendientes.map((p) => ({
            id: p.id, fecha: p.fecha, importe: p.importe, comprobante: p.comprobante, responsable: p.responsable,
            origen: dic.cuentas[p.cuenta_id]?.nombre ?? "flujo mayor",
          }))}
        />
      )}

      <Tarjeta>
        {/* Con una sola caja (Flor), solo su saldo; gerencia ve una pestaña por caja */}
        {cajas.length === 1 ? (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-borde px-5 py-3.5">
            <span className="text-sm font-medium text-tinta-2">Saldo hoy</span>
            <span className={cx("cifra text-xl font-semibold", (saldoDe(caja.id)?.saldo ?? 0) < 0 ? "text-peligro" : "text-tinta")}>
              {soles(saldoDe(caja.id)?.saldo ?? 0)}
            </span>
            {!!saldoDe(caja.id)?.en_transito && (
              <span className="text-sm text-aviso">+ {soles(saldoDe(caja.id)?.en_transito ?? 0)} por confirmar</span>
            )}
          </div>
        ) : (
        <nav aria-label="Cajas" className="flex flex-wrap gap-2 border-b border-borde p-4">
          {cajas.map((c) => {
            const activa = c.id === caja.id;
            const s = saldoDe(c.id);
            return (
              <Link
                key={c.id}
                href={enlace(c.id)}
                scroll={false}
                aria-current={activa ? "page" : undefined}
                className={cx(
                  "min-w-[170px] rounded-xl border px-4 py-2.5 transition",
                  activa ? "border-primario bg-primario text-white shadow-tarjeta" : "border-borde-fuerte bg-superficie hover:border-primario hover:bg-primario-suave",
                )}
              >
                <span className={cx("block text-sm font-semibold", !activa && "text-tinta")}>{c.nombre}</span>
                <span className={cx("cifra block text-[13px]", activa ? "text-white/85" : (s?.saldo ?? 0) < 0 ? "text-peligro" : "text-tinta-3")}>
                  {soles(s?.saldo ?? 0)}
                  {s?.en_transito ? ` · + ${soles(s.en_transito)} por confirmar` : ""}
                </span>
              </Link>
            );
          })}
        </nav>
        )}

        <FiltrosMovimientos
          mostrarCuenta={false}
          cuentas={[]}
          tipos={[{ valor: "egreso", texto: "Gastos" }, { valor: "transferencia", texto: "Recibido del flujo mayor" }, { valor: "ingreso", texto: "Otros ingresos" }]}
          categorias={categorias.filter((c) => c.tipo === "egreso").map((c) => ({ valor: String(c.id), texto: c.nombre }))}
        />

        {saldosAl === null && (
          <p className="border-b border-borde bg-aviso-suave px-5 py-2.5 text-sm text-aviso">
            Para ver el saldo fila por fila falta ejecutar <b>database/09_saldo_acumulado.sql</b>.
          </p>
        )}

        <TablaExcel
          key={`${caja.id}-${periodo}`}
          variante="menor"
          filas={filas}
          cuentaId={caja.id}
          moneda={caja.moneda}
          saldoInicial={saldoInicial}
          saldoFinal={saldoFinal}
          etiquetaInicio={`Saldo al inicio de ${nombrePeriodo(periodo).toLowerCase()} (viene del mes anterior)`}
          dic={dic}
          ctx={ctx}
          perfilId={perfil.id}
          rol={perfil.rol}
        />
      </Tarjeta>
    </div>
  );
}
