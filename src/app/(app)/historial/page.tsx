import type { Metadata } from "next";
import { History } from "lucide-react";
import { TablaPaginada } from "@/components/paginacion";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, Insignia, Tarjeta } from "@/components/ui";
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
            className="w-full min-w-[900px] text-sm"
            nombre="cambios"
            encabezado={
              <tr className="border-b border-borde-cabecera bg-cabecera text-left text-xs font-semibold text-tinta-2">
                <th className="px-5 py-3">Cuándo</th><th className="px-3 py-3">Quién</th><th className="px-3 py-3">Qué hizo</th><th className="px-3 py-3">Fila</th><th className="px-3 py-3">Antes → después</th>
              </tr>
            }
            filas={cambios.map((c) => {
              const antes = datosDe(cat, c.antes);
              const despues = datosDe(cat, c.despues);
              const distintos = Object.keys(antes).filter((k) => antes[k] !== despues[k]);
              return (
                <tr key={c.id} className="border-b border-borde/70 align-top">
                  <td className="whitespace-nowrap px-5 py-3 text-tinta-2">{fechaHora(c.fecha)}</td>
                  <td className="px-3 py-3">
                    <p className="font-medium">{nombre(c.usuario_id)?.nombre ?? "Usuario"}</p>
                    <p className="text-xs text-tinta-3">{nombre(c.usuario_id)?.cargo}</p>
                  </td>
                  <td className="px-3 py-3"><Insignia tono={c.accion === "anulacion" ? "peligro" : "aviso"}>{c.accion === "anulacion" ? "Anuló" : "Corrigió"}</Insignia></td>
                  <td className="px-3 py-3 text-tinta-2">
                    <p className="font-medium text-tinta">{antes.Concepto}</p>
                    <p className="text-xs">{antes.Fecha} · {antes.Comprobante} · {antes.Importe}</p>
                  </td>
                  <td className="px-3 py-3">
                    {c.accion === "anulacion" ? (
                      <span>Motivo: {c.despues.anulado_motivo}</span>
                    ) : distintos.length ? (
                      <dl className="space-y-1">
                        {distintos.map((k) => (
                          <div key={k} className="flex flex-wrap gap-x-2">
                            <dt className="text-tinta-3">{k}:</dt>
                            <dd><del className="text-peligro">{antes[k] || "—"}</del> → <ins className="font-medium text-exito no-underline">{despues[k] || "—"}</ins></dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <span className="text-tinta-3">Cambió un monto de banco de la misma fila o la guardó sin cambios</span>
                    )}
                  </td>
                </tr>
              );
            })}
          />
        )}
      </Tarjeta>
    </div>
  );
}
