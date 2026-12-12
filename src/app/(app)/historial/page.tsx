import type { Metadata } from "next";
import { History } from "lucide-react";
import { FilaPlegable } from "@/components/plegable";
import { TablaPaginada } from "@/components/paginacion";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, Insignia, tabla, Tarjeta } from "@/components/ui";
import { leerCambios, leerCatalogos } from "@/lib/cache";
import { empresaDe, SIN_DETALLE } from "@/lib/hojas";
import { exigirModulo } from "@/lib/sesion";
import type { Catalogos, Movimiento } from "@/lib/tipos";
import { fechaHora, soles } from "@/lib/utils";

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
    Concepto: [k?.nombre, detalle === SIN_DETALLE ? "" : detalle].filter(Boolean).join(" · ") || "Transferencias",
    Descripción: m.descripcion ?? "",
    Responsable: m.responsable ?? "",
    Comprobante: m.comprobante ?? "",
    Cuenta: [cuenta(m.cuenta_id), cuenta(m.cuenta_destino_id)].filter(Boolean).join(" → "),
    Movimiento: { ingreso: "Entrada", egreso: "Salida", transferencia: "Traslado" }[m.tipo],
    Importe: soles(m.importe),
  };
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/historial">["searchParams"] }) {
  await exigirModulo("historial");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, todos] = await Promise.all([leerCatalogos(), leerCambios(500)]);
  const persona = cat.perfiles.find((p) => p.usuario === sp.usuario) ?? null;
  const cambios = todos.filter((c) => !persona || c.usuario_id === persona.id);
  const nombre = (id: string) => cat.perfiles.find((p) => p.id === id);

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Historial de cambios"
        descripcion="Cada corrección y anulación de una fila ya registrada: quién la hizo, cuándo y qué decía antes."
        acciones={
          <SelectorRuta
            etiqueta="Persona"
            valor={persona ? `/historial?usuario=${persona.usuario}` : "/historial"}
            opciones={[{ valor: "/historial", texto: "Todas" }, ...cat.perfiles.filter((p) => p.rol !== "gerente").map((p) => ({ valor: `/historial?usuario=${p.usuario}`, texto: p.nombre }))]}
          />
        }
      />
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
                      <td className="px-4 py-3 align-top"><span className="font-medium">{antes.Concepto}</span><span className="cifra block text-xs text-tinta-3">{antes.Fecha} · {antes.Importe}</span></td>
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
                        <p className="mt-2 text-xs text-tinta-3">{[nombre(c.usuario_id)?.cargo, antes.Comprobante && `Comprobante ${antes.Comprobante}`].filter(Boolean).join(" · ")}</p>
                      </td>
                    </tr>
                  }
                />
              );
            })}
          />
        )}
      </Tarjeta>
    </div>
  );
}
