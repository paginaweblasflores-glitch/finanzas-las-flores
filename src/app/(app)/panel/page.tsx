import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Send, Table2, Wallet } from "lucide-react";
import { ListaRecientes } from "@/components/lista-recientes";
import { BotonNuevoMovimiento } from "@/components/movimientos/controles";
import { EntregasPendientes } from "@/components/movimientos/entregas-pendientes";
import type { ContextoFormulario } from "@/components/movimientos/formulario-movimiento";
import { CargandoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { leerCatalogos, leerEntregasPendientes, leerMovimientos, leerSaldos } from "@/lib/cache";
import { armarDiccionarios, totales } from "@/lib/movimientos";
import { INICIO, negocioElegido, obtenerSesion } from "@/lib/sesion";
import type { Catalogos, Perfil } from "@/lib/tipos";
import { fechaLarga, hoyLima, nombrePeriodo, periodoDe, rangoDePeriodo, saludo, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio" };

export default function PaginaPanel() {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const perfil = await obtenerSesion();
  // Gerencia entra directo a su tablero
  if (perfil.rol === "gerente") redirect(INICIO.gerente);
  const cat = await leerCatalogos();
  const hoy = hoyLima();
  const nombre = perfil.nombre.split(" ")[0];

  const encabezado = (descripcion: string, acciones?: React.ReactNode) => (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-tinta-3">{fechaLarga(hoy)}</p>
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight">{saludo()}, {nombre}</h1>
        <p className="mt-1 text-[15px] text-tinta-2">{descripcion}</p>
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );

  if (perfil.rol === "flujo_mayor") return <PanelFlujoMayor perfil={perfil} cat={cat} hoy={hoy} />;
  return <PanelFlujoMenor perfil={perfil} cat={cat} hoy={hoy} encabezado={encabezado} />;
}

type Encabezado = (descripcion: string, acciones?: React.ReactNode) => React.ReactNode;

/* ================================================================== */
/**
 * Panel de la contadora del flujo mayor: pocas cosas y tres accesos directos.
 * Los avisos (entregas por confirmar, etc.) están solo en «Avisos».
 * Lo detallado (saldos por cuenta, filtros, gráficos) está en «Flujo mayor».
 */
async function PanelFlujoMayor({ perfil, cat, hoy }: { perfil: Perfil; cat: Catalogos; hoy: string }) {
  const codigo = await negocioElegido();
  const negocio = cat.negocios.find((n) => n.codigo === codigo) ?? null;
  const { desde, hasta } = rangoDePeriodo(periodoDe(hoy));
  const [saldos, delMes] = await Promise.all([
    leerSaldos(),
    leerMovimientos({ flujo: "mayor", desde, hasta, negocioId: negocio?.id ?? null }),
  ]);
  const cuentas = cat.cuentas.filter((c) => c.flujo === "mayor" && c.activo);
  const disponible = cuentas.filter((c) => c.moneda === "PEN").reduce((s, c) => s + (saldos.find((x) => x.cuenta_id === c.id)?.saldo ?? 0), 0);
  const deHoy = totales(delMes.filter((m) => m.fecha === hoy));
  const registrosHoy = delMes.filter((m) => m.fecha === hoy && !m.anulado).length;
  const dic = armarDiccionarios(cat);

  const ctx: ContextoFormulario = {
    flujo: "mayor", negocios: cat.negocios.filter((n) => n.activo), cuentasOrigen: cuentas, cuentasDestino: cat.cuentas.filter((c) => c.activo),
    categorias: cat.categorias.filter((c) => c.flujo === "mayor"), tasaComision: cat.parametros.comision_culqi ?? 0.036,
    negocioPorDefecto: negocio?.id ?? null, cuentaPorDefecto: cuentas.find((c) => c.tipo === "efectivo")?.id ?? null, hoy,
    tipos: ["ingreso", "egreso", "transferencia"],
  };

  const acciones: { tipo: "ingreso" | "egreso" | "transferencia"; titulo: string; texto: string; icono: typeof ArrowUpRight; tono: string }[] = [
    { tipo: "ingreso", titulo: "Registrar una venta", texto: "Dinero que entra", icono: ArrowUpRight, tono: "bg-exito-suave text-exito" },
    { tipo: "egreso", titulo: "Registrar un pago", texto: "Dinero que sale", icono: ArrowDownRight, tono: "bg-peligro-suave text-peligro" },
    { tipo: "transferencia", titulo: "Entregar a una caja", texto: "Dinero para la caja menor", icono: Send, tono: "bg-info-suave text-info" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-sm text-tinta-3">{fechaLarga(hoy)}</p>
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight">Bienvenida, Sra. {perfil.nombre.split(" ")[0]}</h1>
        <p className="mt-1 text-[15px] text-tinta-2">¿Qué desea registrar hoy?</p>
      </div>

      {/* Tres accesos directos: lo que hace a diario */}
      <div className="grid gap-4 md:grid-cols-3">
        {acciones.map((a) => (
          <BotonNuevoMovimiento
            key={a.tipo}
            ctx={ctx}
            tipo={a.tipo}
            className="flex items-center gap-3.5 rounded-2xl border border-borde bg-superficie p-4 text-left shadow-tarjeta transition hover:border-primario hover:bg-primario-suave/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primario/25"
          >
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${a.tono}`}>
              <a.icono className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-tinta">{a.titulo}</span>
              <span className="mt-0.5 block text-sm text-tinta-3">{a.texto}</span>
            </span>
          </BotonNuevoMovimiento>
        ))}
      </div>

      {/* Cifras del día */}
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { t: "Dinero disponible", v: soles(disponible), d: "En caja y bancos, en soles", c: "text-tinta" },
          { t: "Entró hoy", v: soles(deHoy.ingresos), d: `${registrosHoy} ${registrosHoy === 1 ? "registro" : "registros"} hoy`, c: "text-exito" },
          { t: "Salió hoy", v: soles(deHoy.egresos), d: "Pagos y comisiones", c: "text-peligro" },
        ].map((x) => (
          <div key={x.t} className="rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
            <p className="text-sm font-medium text-tinta-2">{x.t}</p>
            <p className={`cifra mt-1.5 whitespace-nowrap text-[26px] font-semibold leading-tight tracking-tight ${x.c}`}>{x.v}</p>
            <p className="mt-1 text-sm text-tinta-3">{x.d}</p>
          </div>
        ))}
      </div>


      <Tarjeta>
        <div className="flex items-center justify-between gap-4 border-b border-borde px-5 py-3.5">
          <h2 className="text-[15px] font-bold">Lo último que registró</h2>
          <Link href="/flujo-mayor" className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-primario hover:bg-primario-suave">
            Ver todo <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ListaRecientes movimientos={delMes.slice(0, 6)} dic={dic} />
      </Tarjeta>
    </div>
  );
}

/* ================================================================== */
async function PanelFlujoMenor({ perfil, cat, hoy, encabezado }: { perfil: Perfil; cat: Catalogos; hoy: string; encabezado: Encabezado }) {
  const caja = cat.cuentas.find((c) => c.tipo === "caja_menor" && c.responsable_id === perfil.id && c.activo);
  if (!caja) {
    return (
      <div>
        {encabezado("Tu panel de caja menor.")}
        <Tarjeta><EstadoVacio icono={Wallet} titulo="No tienes una caja asignada" texto="Pide a gerencia que te asigne como responsable de una caja menor." /></Tarjeta>
      </div>
    );
  }
  const { desde, hasta } = rangoDePeriodo(periodoDe(hoy));
  const [saldos, delMes, pendientesTodas] = await Promise.all([
    leerSaldos(),
    leerMovimientos({ flujo: "menor", desde, hasta, cuentaId: caja.id }),
    leerEntregasPendientes(),
  ]);
  const saldo = saldos.find((s) => s.cuenta_id === caja.id);
  const dic = armarDiccionarios(cat);
  const mesT = totales(delMes, caja.id);
  const deHoy = delMes.filter((m) => m.fecha === hoy);
  const hoyT = totales(deHoy, caja.id);
  const gastosHoy = deHoy.filter((m) => m.tipo === "egreso" && !m.anulado).length;
  const pendientes = pendientesTodas.filter((p) => p.cuenta_destino_id === caja.id);
  const ctx: ContextoFormulario = {
    flujo: "menor", negocios: cat.negocios.filter((n) => n.activo), cuentasOrigen: [caja], cuentasDestino: [],
    categorias: cat.categorias.filter((c) => c.flujo === "menor"), tasaComision: 0,
    negocioPorDefecto: caja.negocio_id, cuentaPorDefecto: caja.id, hoy, tipos: ["egreso", "ingreso"],
  };
  const tarjetaAccion =
    "flex items-center gap-3.5 rounded-2xl border border-borde bg-superficie p-4 text-left shadow-tarjeta transition hover:border-primario hover:bg-primario-suave/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primario/25";
  const contenidoAccion = (icono: typeof Wallet, tono: string, titulo: string, texto: string) => {
    const Icono = icono;
    return (
      <>
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tono}`}><Icono className="size-5" aria-hidden /></span>
        <span>
          <span className="block text-[15px] font-semibold text-tinta">{titulo}</span>
          <span className="mt-0.5 block text-sm text-tinta-3">{texto}</span>
        </span>
      </>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {encabezado(`Tu caja: ${caja.nombre}. ¿Qué deseas registrar hoy?`)}

      {/* Su tarea: confirmar el dinero que le envían (no es un simple aviso) */}
      {pendientes.length > 0 && (
        <EntregasPendientes
          puedeConfirmar
          entregas={pendientes.map((p) => ({ id: p.id, fecha: p.fecha, importe: p.importe, comprobante: p.comprobante, responsable: p.responsable, origen: dic.cuentas[p.cuenta_id]?.nombre ?? "flujo mayor" }))}
        />
      )}

      {/* Accesos directos: lo que hace a diario */}
      <div className="grid gap-4 md:grid-cols-3">
        <BotonNuevoMovimiento ctx={ctx} tipo="egreso" className={tarjetaAccion}>
          {contenidoAccion(ArrowDownRight, "bg-peligro-suave text-peligro", "Registrar un gasto", "Dinero que sale de la caja")}
        </BotonNuevoMovimiento>
        <BotonNuevoMovimiento ctx={ctx} tipo="ingreso" className={tarjetaAccion}>
          {contenidoAccion(ArrowUpRight, "bg-exito-suave text-exito", "Registrar un ingreso", "Dinero que entra, aparte del flujo mayor")}
        </BotonNuevoMovimiento>
        <Link href="/flujo-menor" className={tarjetaAccion}>
          {contenidoAccion(Table2, "bg-info-suave text-info", "Ver mi caja", "Todo el mes, con su saldo")}
        </Link>
      </div>

      {/* Cifras */}
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { t: "Saldo en caja", v: soles(saldo?.saldo ?? 0), d: saldo?.en_transito ? `+ ${soles(saldo.en_transito)} por confirmar` : "Al día", c: (saldo?.saldo ?? 0) < 0 ? "text-peligro" : "text-tinta" },
          { t: "Gastado hoy", v: soles(hoyT.egresos), d: `${gastosHoy} ${gastosHoy === 1 ? "gasto" : "gastos"} hoy`, c: "text-peligro" },
          { t: `Gastado en ${nombrePeriodo(periodoDe(hoy)).toLowerCase()}`, v: soles(mesT.egresos), d: `Recibido: ${soles(mesT.entradas + mesT.ingresos)}`, c: "text-tinta" },
        ].map((x) => (
          <div key={x.t} className="rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
            <p className="text-sm font-medium text-tinta-2">{x.t}</p>
            <p className={`cifra mt-1.5 whitespace-nowrap text-[26px] font-semibold leading-tight tracking-tight ${x.c}`}>{x.v}</p>
            <p className="mt-1 text-sm text-tinta-3">{x.d}</p>
          </div>
        ))}
      </div>

      <Tarjeta>
        <div className="flex items-center justify-between gap-4 border-b border-borde px-5 py-3.5">
          <h2 className="text-[15px] font-bold">Lo último de tu caja</h2>
          <Link href="/flujo-menor" className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-primario hover:bg-primario-suave">
            Ver todo <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ListaRecientes movimientos={delMes.slice(0, 6)} dic={dic} cuentaVista={caja.id} />
      </Tarjeta>
    </div>
  );
}
