import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Archive } from "lucide-react";
import { PestanasPronostico } from "@/components/pronostico/pestanas";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, tabla, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerCatalogos } from "@/lib/cache";
import {
  leerAniosHistoricos, leerEntregas, leerFacturas, leerPlanillaSunat, leerVacaciones, leerVentasResumen,
  type Entrega, type Factura, type FilaPlanillaSunat,
} from "@/lib/historicos";
import { exigirModulo } from "@/lib/sesion";
import { cx, fechaCorta, hoyLima, MESES, monto } from "@/lib/utils";

export const metadata: Metadata = { title: "Detalle histórico" };

const VISTAS = [
  { clave: "entregas", nombre: "Entregas de proveedores" },
  { clave: "compras", nombre: "Facturas y liquidaciones" },
  { clave: "planilla", nombre: "Planilla SUNAT" },
  { clave: "vacaciones", nombre: "Vacaciones" },
  { clave: "ventas", nombre: "Ventas por año" },
] as const;
type Vista = (typeof VISTAS)[number]["clave"];
const SIN_ANIO: Vista[] = ["vacaciones", "ventas"];

const cifra = (v: number | null | undefined, decimales = 2) =>
  v == null || v === 0 ? "" : decimales === 2 ? monto(v) : v.toLocaleString("es-PE", { maximumFractionDigits: decimales });
const sumar = <T,>(xs: T[], f: (x: T) => number | null | undefined) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);

/** Detalle que vino en los Excel de la carpeta de carga: cada entrega, factura, trabajador declarado y las ventas de años atrás. */
export default async function PaginaHistoricos({ searchParams }: PageProps<"/historicos">) {
  const perfil = await exigirModulo("historicos");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const cat = await leerCatalogos();
  const gerente = perfil.rol === "gerente";

  // Empresa: gerencia elige; el jefe contable, la de su caja; administración, la suya
  const activas = cat.negocios.filter((n) => n.activo && cat.cuentas.some((c) => c.tipo === "caja_menor" && c.activo && c.negocio_id === n.id));
  const propia = perfil.rol === "flujo_menor"
    ? cat.cuentas.find((c) => c.tipo === "caja_menor" && c.activo && c.responsable_id === perfil.id)?.negocio_id
    : perfil.negocio_id;
  const negocio = gerente ? (activas.find((n) => n.codigo === sp.empresa) ?? activas[0]) : cat.negocios.find((n) => n.id === propia);
  if (!negocio) {
    return <Tarjeta><EstadoVacio icono={Archive} titulo="Su usuario no tiene empresa asignada" texto="Pida a gerencia que le asigne su empresa." /></Tarjeta>;
  }

  const vista: Vista = VISTAS.some((v) => v.clave === sp.vista) ? (sp.vista as Vista) : "entregas";
  const anios = await leerAniosHistoricos(negocio.id);
  const anioHoy = Number(hoyLima().slice(0, 4));
  const pedido = Number(sp.anio);
  const anio = anios.includes(pedido) ? pedido : (anios.filter((a) => a <= anioHoy).at(-1) ?? anioHoy);
  const mes = Number(sp.mes) >= 1 && Number(sp.mes) <= 12 ? Number(sp.mes) : null;

  const ruta = (cambio: Record<string, string>) => {
    const q = new URLSearchParams({ ...(gerente ? { empresa: negocio.codigo } : {}), vista, anio: String(anio), mes: mes ? String(mes) : "todo", ...cambio });
    return `/historicos?${q}`;
  };

  let cuerpo: ReactNode;
  if (vista === "entregas") cuerpo = <VistaEntregas filas={await leerEntregas(negocio.id, anio)} mes={mes} anio={anio} />;
  else if (vista === "compras") cuerpo = <VistaCompras filas={await leerFacturas(negocio.id, anio)} mes={mes} anio={anio} />;
  else if (vista === "planilla") cuerpo = <VistaPlanilla filas={await leerPlanillaSunat(negocio.id, anio)} mes={mes} anio={anio} />;
  else if (vista === "vacaciones") cuerpo = <VistaVacaciones filas={await leerVacaciones(negocio.id)} />;
  else cuerpo = <VistaVentas datos={await leerVentasResumen(negocio.id)} />;

  return (
    <div className="space-y-4">
      <EncabezadoPagina
        titulo="Detalle histórico"
        acciones={
          <>
            {gerente && activas.length > 1 && (
              <SelectorRuta etiqueta="Empresa" valor={ruta({ empresa: negocio.codigo })}
                opciones={activas.map((n) => ({ valor: ruta({ empresa: n.codigo }), texto: n.nombre }))} />
            )}
            {!SIN_ANIO.includes(vista) && anios.length > 0 && (
              <SelectorRuta etiqueta="Año" valor={ruta({})} className="h-10 min-w-[110px] rounded-xl border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta"
                opciones={[...anios].reverse().map((a) => ({ valor: ruta({ anio: String(a) }), texto: String(a) }))} />
            )}
          </>
        }
      />
      <nav aria-label="Vistas" className="desplazable flex gap-1 overflow-x-auto rounded-2xl border border-borde bg-superficie p-1.5 shadow-tarjeta">
        {VISTAS.map((v) => (
          <Link key={v.clave} href={ruta({ vista: v.clave })} aria-current={v.clave === vista ? "page" : undefined}
            className={cx("shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition",
              v.clave === vista ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo hover:text-tinta")}>
            {v.nombre}
          </Link>
        ))}
      </nav>
      {!SIN_ANIO.includes(vista) && (
        <Tarjeta>
          <PestanasPronostico mes={mes} anio={anio} mesHoy={null} enlace={(m) => ruta({ mes: m })} />
        </Tarjeta>
      )}
      {cuerpo}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SinDatos({ texto }: { texto: string }) {
  return <Tarjeta><EstadoVacio icono={Archive} titulo={texto} /></Tarjeta>;
}

function Tabla({ cabeceras, children, pie }: { cabeceras: { t: string; izq?: boolean }[]; children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="desplazable overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>{cabeceras.map((c) => <th key={c.t} className={cx(tabla.th, c.izq ? "text-left" : "text-right")}>{c.t}</th>)}</tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-borde/70 [&>tr:hover]:bg-superficie-2">{children}</tbody>
        {pie && <tfoot>{pie}</tfoot>}
      </table>
    </div>
  );
}
const td = "cifra whitespace-nowrap px-4 py-2 text-right";
const tdIzq = "whitespace-nowrap px-4 py-2 text-left";
const filaTotal = cx(tabla.total, "[&>td]:px-4 [&>td]:py-2.5");

/* Entregas ----------------------------------------------------------- */

const GRUPOS: Record<string, string> = { carne: "Carne", trucha: "Trucha", queso: "Queso", papa: "Papa" };

function VistaEntregas({ filas, mes, anio }: { filas: Entrega[] | null; mes: number | null; anio: number }) {
  if (filas == null) return <SinDatos texto="Falta ejecutar database/47" />;
  const delMes = mes ? filas.filter((f) => Number(f.fecha.slice(5, 7)) === mes) : filas;
  if (!delMes.length) return <SinDatos texto={`Sin entregas en ${mes ? `${MESES[mes - 1].toLowerCase()} de ` : ""}${anio}`} />;

  // Por producto: cantidad, importe y precio promedio
  const productos = new Map<string, { grupo: string; producto: string; cantidad: number; importe: number; veces: number }>();
  for (const f of delMes) {
    const k = `${f.grupo}|${f.producto}`;
    const p = productos.get(k) ?? { grupo: f.grupo, producto: f.producto, cantidad: 0, importe: 0, veces: 0 };
    p.cantidad += f.cantidad ?? 0;
    p.importe += f.importe;
    p.veces += 1;
    productos.set(k, p);
  }
  const lista = [...productos.values()].sort((a, b) => a.grupo.localeCompare(b.grupo) || b.importe - a.importe);
  const total = sumar(delMes, (f) => f.importe);

  return (
    <>
      <Tarjeta>
        <TituloTarjeta titulo={`Por producto, ${mes ? MESES[mes - 1].toLowerCase() : "todo el año"} ${anio}`} />
        <Tabla cabeceras={[{ t: "GRUPO", izq: true }, { t: "PRODUCTO", izq: true }, { t: "ENTREGAS" }, { t: "CANTIDAD" }, { t: "PRECIO PROMEDIO" }, { t: "IMPORTE" }]}
          pie={<tr className={filaTotal}><td colSpan={5} className="text-left">TOTAL</td><td className="cifra text-right">{monto(total)}</td></tr>}>
          {lista.map((p) => (
            <tr key={`${p.grupo}${p.producto}`}>
              <td className={tdIzq}>{GRUPOS[p.grupo] ?? p.grupo}</td>
              <td className={tdIzq}>{p.producto}</td>
              <td className={td}>{p.veces}</td>
              <td className={td}>{cifra(p.cantidad, 3)}</td>
              <td className={td}>{p.cantidad ? monto(p.importe / p.cantidad) : ""}</td>
              <td className={td}>{monto(p.importe)}</td>
            </tr>
          ))}
        </Tabla>
      </Tarjeta>
      {mes && (
        <Tarjeta>
          <TituloTarjeta titulo="Cada entrega" />
          <Tabla cabeceras={[{ t: "FECHA", izq: true }, { t: "GRUPO", izq: true }, { t: "PROVEEDOR", izq: true }, { t: "PRODUCTO", izq: true }, { t: "CANTIDAD" }, { t: "PRECIO" }, { t: "IMPORTE" }]}>
            {delMes.map((f, i) => (
              <tr key={i}>
                <td className={tdIzq}>{fechaCorta(f.fecha)}</td>
                <td className={tdIzq}>{GRUPOS[f.grupo] ?? f.grupo}</td>
                <td className={tdIzq}>{f.proveedor}</td>
                <td className={tdIzq}>{f.producto}</td>
                <td className={td}>{cifra(f.cantidad, 3)}</td>
                <td className={td}>{cifra(f.precio)}</td>
                <td className={td}>{monto(f.importe)}</td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      )}
    </>
  );
}

/* Facturas y liquidaciones -------------------------------------------- */

function VistaCompras({ filas, mes, anio }: { filas: Factura[] | null; mes: number | null; anio: number }) {
  if (filas == null) return <SinDatos texto="Falta ejecutar database/47" />;
  if (!filas.length) return <SinDatos texto={`Sin compras en ${anio}`} />;

  if (!mes) {
    const meses = MESES.map((m, i) => {
      const f = filas.filter((x) => x.mes === i + 1 && x.tipo === "factura");
      const l = filas.filter((x) => x.mes === i + 1 && x.tipo === "liquidacion");
      return { m, n: f.length, total: sumar(f, (x) => x.total), igv: sumar(f, (x) => x.igv), percepcion: sumar(f, (x) => x.percepcion), liq: sumar(l, (x) => x.total), nl: l.length };
    });
    const proveedores = new Map<string, { nombre: string; ruc: string; total: number; n: number }>();
    for (const f of filas) {
      const k = f.ruc || f.proveedor;
      const p = proveedores.get(k) ?? { nombre: f.proveedor, ruc: f.ruc, total: 0, n: 0 };
      p.total += f.total;
      p.n += 1;
      proveedores.set(k, p);
    }
    const top = [...proveedores.values()].sort((a, b) => b.total - a.total).slice(0, 25);
    return (
      <>
        <Tarjeta>
          <TituloTarjeta titulo={`Compras por mes ${anio}`} />
          <Tabla cabeceras={[{ t: "MES", izq: true }, { t: "FACTURAS" }, { t: "TOTAL FACTURAS" }, { t: "IGV" }, { t: "PERCEPCIÓN" }, { t: "LIQUIDACIONES" }, { t: "TOTAL LIQUIDACIONES" }]}
            pie={
              <tr className={filaTotal}>
                <td className="text-left">TOTAL</td>
                <td className="cifra text-right">{sumar(meses, (x) => x.n)}</td>
                <td className="cifra text-right">{monto(sumar(meses, (x) => x.total))}</td>
                <td className="cifra text-right">{monto(sumar(meses, (x) => x.igv))}</td>
                <td className="cifra text-right">{monto(sumar(meses, (x) => x.percepcion))}</td>
                <td className="cifra text-right">{sumar(meses, (x) => x.nl)}</td>
                <td className="cifra text-right">{monto(sumar(meses, (x) => x.liq))}</td>
              </tr>
            }>
            {meses.map((x) => (
              <tr key={x.m}>
                <td className={tdIzq}>{x.m}</td>
                <td className={td}>{x.n || ""}</td>
                <td className={td}>{cifra(x.total)}</td>
                <td className={td}>{cifra(x.igv)}</td>
                <td className={td}>{cifra(x.percepcion)}</td>
                <td className={td}>{x.nl || ""}</td>
                <td className={td}>{cifra(x.liq)}</td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
        <Tarjeta>
          <TituloTarjeta titulo="Principales proveedores del año" />
          <Tabla cabeceras={[{ t: "PROVEEDOR", izq: true }, { t: "RUC O DNI", izq: true }, { t: "DOCUMENTOS" }, { t: "TOTAL" }]}>
            {top.map((p) => (
              <tr key={p.ruc + p.nombre}>
                <td className={tdIzq}>{p.nombre}</td>
                <td className={tdIzq}>{p.ruc}</td>
                <td className={td}>{p.n}</td>
                <td className={td}>{monto(p.total)}</td>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      </>
    );
  }

  const delMes = filas.filter((x) => x.mes === mes);
  if (!delMes.length) return <SinDatos texto={`Sin compras en ${MESES[mes - 1].toLowerCase()} de ${anio}`} />;
  return (
    <>
      {(["factura", "liquidacion"] as const).map((tipo) => {
        const xs = delMes.filter((x) => x.tipo === tipo);
        if (!xs.length) return null;
        const factura = tipo === "factura";
        return (
          <Tarjeta key={tipo}>
            <TituloTarjeta titulo={`${factura ? "Facturas de compra" : "Liquidaciones de compra"} de ${MESES[mes - 1].toLowerCase()} ${anio}`} />
            <Tabla
              cabeceras={[{ t: "FECHA", izq: true }, { t: "PROVEEDOR", izq: true }, { t: factura ? "RUC" : "DNI", izq: true }, { t: "DOCUMENTO", izq: true },
                ...(factura ? [{ t: "ARTÍCULO", izq: true }, { t: "SUB TOTAL" }, { t: "IGV" }, { t: "PERCEPCIÓN" }, { t: "EXONERADO" }, { t: "RETENCIÓN" }] : [{ t: "CANTIDAD" }]),
                { t: "TOTAL" }, ...(factura ? [{ t: "OBSERVACIÓN", izq: true }] : [])]}
              pie={
                <tr className={filaTotal}>
                  <td colSpan={factura ? 10 : 5} className="text-left">TOTAL</td>
                  <td className="cifra text-right">{monto(sumar(xs, (x) => x.total))}</td>
                  {factura && <td />}
                </tr>
              }>
              {xs.map((x, i) => (
                <tr key={i}>
                  <td className={tdIzq}>{x.fecha ? fechaCorta(x.fecha) : ""}</td>
                  <td className={cx(tdIzq, "max-w-[260px] truncate")} title={x.proveedor}>{x.proveedor}</td>
                  <td className={tdIzq}>{x.ruc}</td>
                  <td className={tdIzq}>{x.documento}</td>
                  {factura ? (
                    <>
                      <td className={cx(tdIzq, "max-w-[220px] truncate")} title={x.articulo}>{x.articulo}</td>
                      <td className={td}>{cifra(x.subtotal)}</td>
                      <td className={td}>{cifra(x.igv)}</td>
                      <td className={td}>{cifra(x.percepcion)}</td>
                      <td className={td}>{cifra(x.exonerado)}</td>
                      <td className={td}>{cifra(x.retencion)}</td>
                    </>
                  ) : (
                    <td className={td}>{cifra(x.cantidad, 3)}</td>
                  )}
                  <td className={td}>{monto(x.total)}</td>
                  {factura && <td className={tdIzq}>{x.observacion}</td>}
                </tr>
              ))}
            </Tabla>
          </Tarjeta>
        );
      })}
    </>
  );
}

/* Planilla SUNAT ----------------------------------------------------- */

const CAMPOS_PLANILLA = [
  ["sueldo", "SUELDO"], ["seguro", "SEGURO"], ["essalud", "ESSALUD"], ["onp", "ONP"], ["afp", "AFP"],
  ["renta_quinta", "RENTA 5TA"], ["vac_truncas", "VAC. TRUNCAS"], ["pago_total", "PAGO TOTAL"],
] as const;

function VistaPlanilla({ filas, mes, anio }: { filas: FilaPlanillaSunat[] | null; mes: number | null; anio: number }) {
  if (filas == null) return <SinDatos texto="Falta ejecutar database/47" />;
  if (!filas.length) return <SinDatos texto={`Sin planilla SUNAT en ${anio}`} />;
  const usados = CAMPOS_PLANILLA.filter(([c]) => filas.some((f) => f[c]));

  if (!mes) {
    const meses = MESES.map((m, i) => ({ m, xs: filas.filter((f) => f.mes === i + 1) }));
    return (
      <Tarjeta>
        <TituloTarjeta titulo={`Planilla declarada por mes ${anio}`} />
        <Tabla cabeceras={[{ t: "MES", izq: true }, { t: "TRABAJADORES" }, ...usados.map(([, t]) => ({ t }))]}
          pie={
            <tr className={filaTotal}>
              <td className="text-left">TOTAL</td><td />
              {usados.map(([c]) => <td key={c} className="cifra text-right">{monto(sumar(filas, (f) => f[c]))}</td>)}
            </tr>
          }>
          {meses.map(({ m, xs }) => (
            <tr key={m}>
              <td className={tdIzq}>{m}</td>
              <td className={td}>{xs.length || ""}</td>
              {usados.map(([c]) => <td key={c} className={td}>{cifra(sumar(xs, (f) => f[c]))}</td>)}
            </tr>
          ))}
        </Tabla>
      </Tarjeta>
    );
  }

  const xs = filas.filter((f) => f.mes === mes);
  if (!xs.length) return <SinDatos texto={`Sin planilla SUNAT en ${MESES[mes - 1].toLowerCase()} de ${anio}`} />;
  return (
    <Tarjeta>
      <TituloTarjeta titulo={`Planilla declarada de ${MESES[mes - 1].toLowerCase()} ${anio}`} />
      <Tabla cabeceras={[{ t: "N°" }, { t: "TRABAJADOR", izq: true }, ...usados.map(([, t]) => ({ t })), { t: "INGRESO", izq: true }, { t: "BAJA", izq: true }]}
        pie={
          <tr className={filaTotal}>
            <td colSpan={2} className="text-left">TOTAL</td>
            {usados.map(([c]) => <td key={c} className="cifra text-right">{monto(sumar(xs, (f) => f[c]))}</td>)}
            <td colSpan={2} />
          </tr>
        }>
        {xs.map((f, i) => (
          <tr key={i}>
            <td className={td}>{i + 1}</td>
            <td className={tdIzq}>{f.trabajador}</td>
            {usados.map(([c]) => <td key={c} className={td}>{cifra(f[c])}</td>)}
            <td className={tdIzq}>{f.fecha_ingreso ? fechaCorta(f.fecha_ingreso) : ""}</td>
            <td className={tdIzq}>{/^\d{4}-\d{2}-\d{2}$/.test(f.baja) ? fechaCorta(f.baja) : f.baja}</td>
          </tr>
        ))}
      </Tabla>
    </Tarjeta>
  );
}

/* Vacaciones ---------------------------------------------------------- */

function VistaVacaciones({ filas }: { filas: Awaited<ReturnType<typeof leerVacaciones>> }) {
  if (filas == null) return <SinDatos texto="Falta ejecutar database/47" />;
  if (!filas.length) return <SinDatos texto="Sin vacaciones registradas" />;
  return (
    <Tarjeta>
      <TituloTarjeta titulo="Vacaciones del personal" />
      <Tabla cabeceras={[{ t: "N°" }, { t: "TRABAJADOR", izq: true }, { t: "FICHA DE INGRESO", izq: true }, { t: "VACACIONES", izq: true }]}>
        {filas.map((f, i) => (
          <tr key={i}>
            <td className={td}>{i + 1}</td>
            <td className={tdIzq}>{f.trabajador}</td>
            <td className={tdIzq}>{f.fecha_ingreso ? fechaCorta(f.fecha_ingreso) : ""}</td>
            <td className={tdIzq}>{f.vacaciones ? fechaCorta(f.vacaciones) : f.estado}</td>
          </tr>
        ))}
      </Tabla>
    </Tarjeta>
  );
}

/* Ventas por año ------------------------------------------------------ */

function VistaVentas({ datos }: { datos: Awaited<ReturnType<typeof leerVentasResumen>> }) {
  if (datos == null) return <SinDatos texto="Falta ejecutar database/47" />;
  const anuales = datos.ventas.filter((v) => v.mes === 0);
  if (!anuales.length) return <SinDatos texto="Sin ventas históricas" />;
  const mensuales = datos.ventas.filter((v) => v.mes > 0);
  const aniosMes = [...new Set(mensuales.map((v) => v.anio))];
  return (
    <>
      <Tarjeta>
        <TituloTarjeta titulo="Ventas y clientes por año" />
        <Tabla cabeceras={[{ t: "AÑO", izq: true }, { t: "VENTAS" }, { t: "CLIENTES" }, { t: "TICKET PROMEDIO" }]}>
          {anuales.map((v) => (
            <tr key={v.anio}>
              <td className={tdIzq}>{v.anio}</td>
              <td className={td}>{cifra(v.ventas)}</td>
              <td className={td}>{v.clientes?.toLocaleString("es-PE") ?? ""}</td>
              <td className={td}>{v.ventas && v.clientes ? monto(v.ventas / v.clientes) : ""}</td>
            </tr>
          ))}
        </Tabla>
      </Tarjeta>
      {aniosMes.length > 0 && (
        <Tarjeta>
          <TituloTarjeta titulo="Ventas por mes" />
          <Tabla cabeceras={[{ t: "MES", izq: true }, ...aniosMes.map((a) => ({ t: String(a) }))]}
            pie={<tr className={filaTotal}><td className="text-left">TOTAL</td>{aniosMes.map((a) => <td key={a} className="cifra text-right">{monto(sumar(mensuales.filter((v) => v.anio === a), (v) => v.ventas))}</td>)}</tr>}>
            {MESES.map((m, i) => (
              <tr key={m}>
                <td className={tdIzq}>{m}</td>
                {aniosMes.map((a) => <td key={a} className={td}>{cifra(mensuales.find((v) => v.anio === a && v.mes === i + 1)?.ventas)}</td>)}
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      )}
      {datos.objetivos.length > 0 && (
        <Tarjeta>
          <TituloTarjeta titulo="Objetivos de gerencia" />
          <ol className="list-decimal space-y-1.5 px-10 py-4 text-sm text-tinta">
            {datos.objetivos.map((o) => <li key={o}>{o}</li>)}
          </ol>
        </Tarjeta>
      )}
    </>
  );
}
