import type { Metadata } from "next";
import { History } from "lucide-react";
import { FilaPlegable } from "@/components/plegable";
import { TablaPaginada } from "@/components/paginacion";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, Insignia, tabla, Tarjeta } from "@/components/ui";
import { leerCorrecciones, NOMBRE_CAMPO, type CorreccionAdm } from "@/lib/administracion";
import { leerCambios, leerCambiosColumnas, leerCatalogos, type CambioColumna } from "@/lib/cache";
import { empresaDe, SIN_DETALLE } from "@/lib/hojas";
import { exigirModulo } from "@/lib/sesion";
import type { Catalogos, Movimiento } from "@/lib/tipos";
import { fechaHora, MESES, monto, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Historial de cambios" };

export default function PaginaHistorial({ searchParams }: PageProps<"/historial">) {
  return <Contenido searchParams={searchParams} />;
}

/** Los datos de una fila en palabras, para comparar antes y después. */
function datosDe(cat: Catalogos, m: Movimiento): Record<string, string> {
  const k = cat.categorias.find((c) => c.subcategorias.some((s) => s.id === m.subcategoria_id));
  const detalle = k?.subcategorias.find((s) => s.id === m.subcategoria_id)?.nombre ?? "";
  const cuenta = (id: number | null) => cat.cuentas.find((c) => c.id === id)?.nombre ?? "";
  return {
    Fecha: m.fecha.split("-").reverse().join("/"),
    Empresa: empresaDe(cat.negocios, m.negocio_id),
    Concepto: [k?.nombre, detalle === SIN_DETALLE ? "" : detalle].filter(Boolean).join(", ") || "Transferencias",
    Descripción: m.descripcion ?? "",
    Responsable: m.responsable ?? "",
    Comprobante: m.comprobante ?? "",
    Cuenta: [cuenta(m.cuenta_id), cuenta(m.cuenta_destino_id)].filter(Boolean).join(" → "),
    Movimiento: { ingreso: "Entrada", egreso: "Salida", transferencia: "Traslado" }[m.tipo],
    Importe: soles(m.importe),
  };
}

const HOJA = { ventas: "Ventas", metas: "Meta", planilla: "Planilla", clientes: "Clientes" } as const;
const TEXTOS = new Set(["colaborador", "area", "tipo_pago", "cargo", "horario", "dia_descanso"]);

/** Un valor guardado, como se ve en la hoja: montos con dos decimales; vacío es «—». */
function valorAdm(c: CorreccionAdm, v: string | null) {
  if (v === null || v === "") return "—";
  if (TEXTOS.has(c.campo)) return v;
  const n = Number(v);
  if (c.campo === "clientes" && Number.isFinite(n)) return n.toLocaleString("en-US");
  return Number.isFinite(n) ? (["dias_trabajados", "dias_descanso", "feriados", "horas_dia", "tardanza_min", "factor_tardanza"].includes(c.campo) ? String(n) : monto(n)) : v;
}

const ACCION_COLUMNA = {
  crear: { texto: "Agregó", tono: "exito" },
  renombrar: { texto: "Renombró", tono: "aviso" },
  quitar: { texto: "Quitó", tono: "peligro" },
} as const;

function textoColumna(c: CambioColumna) {
  if (c.accion === "renombrar") return <><del className="text-peligro">{c.antes}</del> → <ins className="font-semibold text-exito no-underline">{c.despues}</ins></>;
  return <span className="font-medium">{c.accion === "crear" ? c.despues : c.antes}</span>;
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/historial">["searchParams"] }) {
  await exigirModulo("historial");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, todos, correccionesTodas, columnasTodas] = await Promise.all([leerCatalogos(), leerCambios(500), leerCorrecciones(500), leerCambiosColumnas(300)]);
  const persona = cat.perfiles.find((p) => p.usuario === sp.usuario) ?? null;
  const cambios = todos.filter((c) => !persona || c.usuario_id === persona.id);
  const correcciones = correccionesTodas.filter((c) => !persona || c.usuario_id === persona.id);
  const deAdministracion = persona?.rol === "administracion";
  const columnas = columnasTodas.filter((c) => !persona || c.usuario_id === persona.id);
  const nombre = (id: string) => cat.perfiles.find((p) => p.id === id);

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Historial de cambios"
        acciones={
          <SelectorRuta
            etiqueta="Persona"
            valor={persona ? `/historial?usuario=${persona.usuario}` : "/historial"}
            opciones={[{ valor: "/historial", texto: "Todas" }, ...cat.perfiles.filter((p) => p.rol !== "gerente").map((p) => ({ valor: `/historial?usuario=${p.usuario}`, texto: p.nombre }))]}
          />
        }
      />
      {!deAdministracion && (
      <Tarjeta className="overflow-hidden">
        {cambios.length === 0 ? (
          <EstadoVacio icono={History} titulo="Sin cambios" texto="Cuando alguien corrija o anule una fila, aparecerá aquí con el dato anterior y el nuevo." />
        ) : (
          <TablaPaginada
            className="w-full min-w-[720px] text-sm"
            nombre="cambios"
            encabezado={
              <tr>{["Qué hizo", "Quién", "Cuándo", "Fila"].map((t) => <th key={t} className={`${tabla.th} text-left`}>{t}</th>)}</tr>
            }
            filas={cambios.map((c) => {
              const antes = datosDe(cat, c.antes);
              const despues = datosDe(cat, c.despues);
              const distintos = Object.keys(antes).filter((k) => antes[k] !== despues[k]);
              return (
                <FilaPlegable
                  key={c.id}
                  titulo={<Insignia tono={c.accion === "anulacion" ? "peligro" : "aviso"}>{c.accion === "anulacion" ? "Anuló" : "Corrigió"}</Insignia>}
                  nota={c.accion === "anulacion" ? undefined : distintos.length ? distintos.join(", ") : undefined}
                  celdas={
                    <>
                      <td className="px-4 py-3 align-top font-semibold">{nombre(c.usuario_id)?.nombre ?? "Usuario"}</td>
                      <td className="cifra whitespace-nowrap px-4 py-3 align-top text-tinta-2">{fechaHora(c.fecha)}</td>
                      <td className="px-4 py-3 align-top"><span className="font-medium">{antes.Concepto}</span><span className="cifra block text-xs text-tinta-3">{antes.Fecha}, {antes.Importe}</span></td>
                    </>
                  }
                  detalle={
                    <tr className={tabla.filaDetalle}>
                      <td colSpan={4} className="py-3 pl-10 pr-4">
                        {c.accion === "anulacion" ? (
                          <p>Motivo: <span className="font-medium text-tinta">{c.despues.anulado_motivo}</span></p>
                        ) : distintos.length ? (
                          <dl className="space-y-1">
                            {distintos.map((k) => (
                              <div key={k} className="flex flex-wrap gap-x-2">
                                <dt className="w-28 text-tinta-3">{k}</dt>
                                <dd><del className="text-peligro">{antes[k] || "—"}</del> → <ins className="font-semibold text-exito no-underline">{despues[k] || "—"}</ins></dd>
                              </div>
                            ))}
                          </dl>
                        ) : (
                          <p>Cambió un monto de banco de la misma fila o la guardó sin cambios.</p>
                        )}
                        <p className="mt-2 text-xs text-tinta-3">{[nombre(c.usuario_id)?.cargo, antes.Comprobante && `Comprobante ${antes.Comprobante}`].filter(Boolean).join(", ")}</p>
                      </td>
                    </tr>
                  }
                />
              );
            })}
          />
        )}
      </Tarjeta>
      )}
      {columnas.length > 0 && (
        <Tarjeta className="overflow-hidden">
          <h2 className="border-b border-borde px-4 py-3 text-sm font-semibold text-tinta">Columnas de bancos del flujo mayor</h2>
          <TablaPaginada
            className="w-full min-w-[720px] text-sm"
            nombre="cambios de columnas"
            encabezado={<tr>{["Qué hizo", "Quién", "Cuándo", "Columna"].map((t) => <th key={t} className={`${tabla.th} text-left`}>{t}</th>)}</tr>}
            filas={columnas.map((c) => (
              <tr key={c.id} className="border-b border-borde/60 align-top">
                <td className="px-4 py-3"><Insignia tono={ACCION_COLUMNA[c.accion].tono}>{ACCION_COLUMNA[c.accion].texto}</Insignia></td>
                <td className="px-4 py-3 font-semibold">{nombre(c.usuario_id)?.nombre ?? "Usuario"}</td>
                <td className="cifra whitespace-nowrap px-4 py-3 text-tinta-2">{fechaHora(c.fecha)}</td>
                <td className="px-4 py-3">{textoColumna(c)}</td>
              </tr>
            ))}
          />
        </Tarjeta>
      )}
      {(correcciones.length > 0 || deAdministracion) && (
        <Tarjeta className="overflow-hidden">
          <h2 className="border-b border-borde px-4 py-3 text-sm font-semibold text-tinta">Correcciones de ventas y planillas en meses cerrados</h2>
          {correcciones.length === 0 ? (
            <EstadoVacio icono={History} titulo="Sin correcciones" texto="" />
          ) : (
            <TablaPaginada
              className="w-full min-w-[820px] text-sm"
              nombre="correcciones"
              encabezado={
                <tr>{["Hoja", "Quién", "Cuándo", "Mes", "Fila", "Dato", "Antes → ahora"].map((t) => <th key={t} className={`${tabla.th} text-left`}>{t}</th>)}</tr>
              }
              filas={correcciones.map((c) => (
                <tr key={c.id} className="border-b border-borde/60 align-top">
                  <td className="px-4 py-3"><Insignia tono="aviso">{HOJA[c.hoja]}</Insignia></td>
                  <td className="px-4 py-3 font-semibold">{nombre(c.usuario_id)?.nombre ?? "Usuario"}<span className="block text-xs font-normal text-tinta-3">{empresaDe(cat.negocios, c.negocio_id)}</span></td>
                  <td className="cifra whitespace-nowrap px-4 py-3 text-tinta-2">{fechaHora(c.fecha)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-2">{MESES[c.mes - 1]} {c.anio}</td>
                  <td className="px-4 py-3 font-medium">{c.fila}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-2">{NOMBRE_CAMPO[c.campo] ?? c.campo}</td>
                  <td className="cifra whitespace-nowrap px-4 py-3"><del className="text-peligro">{valorAdm(c, c.antes)}</del> → <ins className="font-semibold text-exito no-underline">{valorAdm(c, c.despues)}</ins></td>
                </tr>
              ))}
            />
          )}
        </Tarjeta>
      )}
    </div>
  );
}
