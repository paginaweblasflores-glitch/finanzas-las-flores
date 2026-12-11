import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotonNuevoMovimiento, FiltrosMovimientos } from "@/components/movimientos/controles";
import { TablaExcel } from "@/components/movimientos/tabla-excel";
import type { ContextoFormulario } from "@/components/movimientos/formulario-movimiento";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { CargandoPagina, EncabezadoPagina, Tarjeta } from "@/components/ui";
import { leerCatalogos, leerMovimientos, leerSaldos, leerSaldosAl } from "@/lib/cache";
import { armarDiccionarios, conSaldo } from "@/lib/movimientos";
import { exigirModulo, negocioElegido, soloLectura } from "@/lib/sesion";
import { cx, hoyLima, nombrePeriodo, periodoDe, periodoValido, rangoDePeriodo, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Flujo mayor" };

export default function PaginaFlujoMayor({ searchParams }: PageProps<"/flujo-mayor">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/flujo-mayor">["searchParams"] }) {
  const perfil = await exigirModulo("flujo-mayor");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, codigoNegocio, saldos] = await Promise.all([leerCatalogos(), negocioElegido(), leerSaldos()]);

  const hoy = hoyLima();
  const actual = periodoDe(hoy);
  const periodo = periodoValido(sp.periodo, actual);
  const { desde, hasta } = rangoDePeriodo(periodo);
  const negocio = cat.negocios.find((n) => n.codigo === codigoNegocio) ?? null;

  // Una pestaña por cuenta, como los bloques de bancos del Excel. Por defecto, el efectivo en soles.
  const cuentasMayor = cat.cuentas.filter((c) => c.flujo === "mayor" && c.activo);
  const cuenta =
    cuentasMayor.find((c) => c.id === Number(sp.cuenta)) ??
    cuentasMayor.find((c) => c.tipo === "efectivo" && c.moneda === "PEN") ??
    cuentasMayor[0];
  const saldoDe = (id: number) => saldos.find((s) => s.cuenta_id === id)?.saldo ?? 0;

  const [delMes, saldosAl] = await Promise.all([
    cuenta ? leerMovimientos({ flujo: "mayor", desde, hasta, cuentaId: cuenta.id }) : Promise.resolve([]),
    leerSaldosAl(desde),
  ]);

  // Saldo fila por fila sobre TODO el mes de la cuenta (como en el Excel); los filtros solo ocultan filas.
  const saldoInicial = cuenta && saldosAl ? (saldosAl[cuenta.id] ?? cuenta.saldo_inicial) : null;
  const todas = conSaldo([...delMes].reverse(), cuenta?.id ?? 0, saldoInicial);
  const saldoFinal = todas.length ? todas[todas.length - 1].saldo : saldoInicial;

  const dic = armarDiccionarios(cat);
  const categorias = cat.categorias.filter((c) => c.flujo === "mayor");
  const tipoFiltro = ["ingreso", "egreso", "transferencia"].includes(sp.tipo ?? "") ? sp.tipo : null;
  const subsDeCategoria = new Set(categorias.find((c) => c.id === Number(sp.categoria))?.subcategorias.map((s) => s.id) ?? []);
  const texto = (sp.q ?? "").trim().toLowerCase();
  const filas = todas.filter(({ m }) =>
    (!negocio || m.negocio_id === negocio.id) &&
    (!tipoFiltro || m.tipo === tipoFiltro) &&
    (!sp.categoria || subsDeCategoria.has(m.subcategoria_id ?? -1)) &&
    (!texto || [m.descripcion, m.responsable, m.comprobante].some((v) => v?.toLowerCase().includes(texto))),
  );

  const ctx: ContextoFormulario = {
    flujo: "mayor",
    negocios: cat.negocios.filter((n) => n.activo),
    cuentasOrigen: cuentasMayor,
    cuentasDestino: cat.cuentas.filter((c) => c.activo),
    categorias,
    tasaComision: cat.parametros.comision_culqi ?? 0.036,
    negocioPorDefecto: negocio?.id ?? null,
    cuentaPorDefecto: cuenta?.id ?? null,
    hoy,
    tipos: ["ingreso", "egreso", "transferencia"],
  };

  const enlace = (id: number) => {
    const p = new URLSearchParams();
    if (sp.periodo) p.set("periodo", sp.periodo);
    p.set("cuenta", String(id));
    return `/flujo-mayor?${p.toString()}`;
  };

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Flujo mayor"
        descripcion={`${nombrePeriodo(periodo)}${negocio ? ` · ${negocio.nombre}` : ""}. Elija la cuenta; cada registro nuevo se agrega al final con su saldo, como en su Excel.`}
        acciones={
          <>
            <SelectorPeriodo periodo={periodo} actual={actual} ruta="/flujo-mayor" params={sp} />
            {!soloLectura(perfil.rol) && <BotonNuevoMovimiento ctx={ctx} />}
          </>
        }
      />

      <Tarjeta>
        {/* Pestañas: una por cuenta, con su saldo de hoy */}
        <nav aria-label="Cuentas" className="flex flex-wrap gap-2 border-b border-borde p-4">
          {cuentasMayor.map((c) => {
            const activa = c.id === cuenta?.id;
            const saldo = saldoDe(c.id);
            return (
              <Link
                key={c.id}
                href={enlace(c.id)}
                scroll={false}
                aria-current={activa ? "page" : undefined}
                className={cx(
                  "min-w-[150px] rounded-xl border px-4 py-2.5 transition",
                  activa ? "border-primario bg-primario text-white shadow-tarjeta" : "border-borde-fuerte bg-superficie hover:border-primario hover:bg-primario-suave",
                )}
              >
                <span className={cx("block text-sm font-semibold", !activa && "text-tinta")}>{c.nombre}</span>
                <span className={cx("cifra block text-[13px]", activa ? "text-white/85" : saldo < 0 ? "text-peligro" : "text-tinta-3")}>{soles(saldo, c.moneda)}</span>
              </Link>
            );
          })}
        </nav>

        <FiltrosMovimientos
          mostrarCuenta={false}
          cuentas={[]}
          tipos={[{ valor: "ingreso", texto: "Ingresos" }, { valor: "egreso", texto: "Egresos" }, { valor: "transferencia", texto: "Traslados y entregas" }]}
          categorias={categorias.map((c) => ({ valor: String(c.id), texto: `${c.tipo === "ingreso" ? "↑" : "↓"} ${c.nombre}` }))}
        />

        {saldosAl === null && (
          <p className="border-b border-borde bg-aviso-suave px-5 py-2.5 text-sm text-aviso">
            Para ver el saldo fila por fila falta ejecutar <b>database/09_saldo_acumulado.sql</b>.
          </p>
        )}

        {cuenta && (
          <TablaExcel
            key={`${cuenta.id}-${periodo}`}
            filas={filas}
            cuentaId={cuenta.id}
            moneda={cuenta.moneda}
            saldoInicial={saldoInicial}
            saldoFinal={saldoFinal}
            etiquetaInicio={`Saldo al inicio de ${nombrePeriodo(periodo).toLowerCase()} (viene del mes anterior)`}
            dic={dic}
            ctx={ctx}
            perfilId={perfil.id}
            rol={perfil.rol}
          />
        )}
      </Tarjeta>
    </div>
  );
}
