import type { Metadata } from "next";
import { CalendarRange } from "lucide-react";
import { BotonCrearPronostico, EditorSupuestos } from "@/components/pronostico/editor-supuestos";
import { HojaPronostico } from "@/components/pronostico/hoja-pronostico";
import { DescargarPronostico } from "@/components/pronostico/descargar-pronostico";
import { SelectorRuta } from "@/components/selector-ruta";
import { EncabezadoPagina, EstadoVacio, Tarjeta } from "@/components/ui";
import { leerCatalogos } from "@/lib/cache";
import { comparadoConFlujo, conVencimientos, gruposDeHoja } from "@/lib/hoja-pronostico";
import { calcularPronostico, conTrabajadores, seccionesReales } from "@/lib/pronostico";
import { leerPagadoMenor, leerPronostico, leerReales, leerTrabajadores } from "@/lib/pronostico-servidor";
import { exigirModulo } from "@/lib/sesion";
import { fechaHora, hoyLima, MESES } from "@/lib/utils";

export const metadata: Metadata = { title: "Pronóstico contable" };

/**
 * Pronóstico contable del jefe contable: por mes, cuánto vender, comprar, liquidar y pagar
 * (planilla, préstamos, IGV y renta), con lo ya pagado en su flujo menor al lado.
 * Cada jefe contable ve su empresa; gerencia elige la empresa y ajusta los supuestos.
 */
export default async function PaginaPronosticoContable({ searchParams }: PageProps<"/pronostico-contable">) {
  const perfil = await exigirModulo("pronostico-contable");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const cat = await leerCatalogos();
  const gerente = perfil.rol === "gerente";

  // Empresa: la de su caja menor; gerencia elige entre las que tienen caja menor
  const conCaja = cat.negocios.filter((n) => cat.cuentas.some((c) => c.tipo === "caja_menor" && c.activo && c.negocio_id === n.id));
  const propia = cat.cuentas.find((c) => c.tipo === "caja_menor" && c.activo && c.responsable_id === perfil.id);
  const negocio = gerente ? (conCaja.find((n) => n.codigo === sp.empresa) ?? conCaja[0]) : cat.negocios.find((n) => n.id === propia?.negocio_id);
  if (!negocio) {
    return <Tarjeta><EstadoVacio icono={CalendarRange} titulo="Su usuario no tiene caja asignada" texto="Pida a gerencia que le asigne la caja menor de su empresa." /></Tarjeta>;
  }

  // Año: el pedido; si no, el actual si tiene pronóstico, o el siguiente que tenga
  const hoy = hoyLima();
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const pedido = Number(sp.anio);
  let anio = pedido >= 2020 && pedido <= 2100 ? pedido : anioHoy;
  let datos = await leerPronostico(negocio.id, anio);
  if (!pedido && !datos.supuestos && datos.anios.length) {
    anio = datos.anios.find((a) => a > anioHoy) ?? datos.anios[datos.anios.length - 1];
    datos = await leerPronostico(negocio.id, anio);
  }
  const mes = sp.mes === "todo" ? null : Number(sp.mes) >= 1 && Number(sp.mes) <= 12 ? Number(sp.mes) : anio === anioHoy ? mesHoy : 1;

  const ruta = (cambio: Record<string, string>) => {
    const q = new URLSearchParams({ ...(gerente ? { empresa: negocio.codigo } : {}), anio: String(anio), mes: mes ? String(mes) : "todo", ...cambio });
    return `/pronostico-contable?${q}`;
  };
  const [{ anios: aniosReales, reales, etiquetas }, trabajadores] = await Promise.all([leerReales(negocio.id, anio), leerTrabajadores(negocio.id, anio)]);
  const anios = [...new Set([...datos.anios, ...aniosReales, anioHoy, anioHoy + 1])].sort();
  const calculado = datos.supuestos ? calcularPronostico(datos.supuestos, datos.cuotas) : null;
  // Los trabajadores van en el pronóstico si lo hay; si no, en lo real del año
  const p = calculado && { ...calculado, secciones: conTrabajadores(calculado.secciones, trabajadores, anio) };
  const real = p ? seccionesReales(reales, etiquetas) : conTrabajadores(seccionesReales(reales, etiquetas), trabajadores?.anio === anio ? trabajadores : null, anio);

  // Lo pagado de verdad en su flujo menor, por concepto (PROVEEDORES, PLANILLA, SUNAT…)
  const nombres = new Map<number, string>();
  for (const c of cat.categorias) if (c.flujo === "menor" && (c.negocio_id == null || c.negocio_id === negocio.id)) for (const s of c.subcategorias) nombres.set(s.id, c.nombre.toUpperCase());
  const pagado = datos.supuestos ? await leerPagadoMenor(negocio.id, anio, nombres) : {};
  const hastaMes = anio < anioHoy ? 12 : anio === anioHoy ? mesHoy : 0;

  // La hoja: totales con su detalle y, al pie, los pagos, el saldo y la caja acumulada
  const opcionesAnio = anios.map((a) => ({ valor: a === anio ? ruta({}) : ruta({ anio: String(a), mes: a === anioHoy ? String(mesHoy) : "1" }), texto: String(a) }));
  const pestanas = { anio, anios: opcionesAnio, rutaAnio: ruta({}), todo: ruta({ mes: "todo" }), meses: MESES.map((_, i) => ruta({ mes: String(i + 1) })) };
  const periodo = mes ? `${MESES[mes - 1]} ${anio}` : String(anio);
  const base = p ? gruposDeHoja(p.secciones) : [];
  const grupos = mes ? conVencimientos(base, datos.cuotas, mes) : base;
  const caja = p?.secciones.find((s) => s.clave === "caja")?.filas.filter((f) => !f.nombre.startsWith("Cobros")).map((f) => (f.nombre === "Pagos del mes" ? { ...f, nombre: "Total de pagos" } : f));
  const comparado = p && (mes ? mes <= hastaMes : hastaMes > 0) ? comparadoConFlujo(base, pagado, hastaMes) : undefined;
  const hojaReal = (conPestanas: boolean) => (
    <HojaPronostico titulo={`Lo real ${periodo}`} grupos={gruposDeHoja(real)} mes={mes} anio={anio} pestanas={conPestanas ? pestanas : undefined} />
  );

  return (
    <>
      <EncabezadoPagina
        titulo="Pronóstico contable"
        descripcion={`${negocio.nombre}, ${!p && !real.length ? anio : mes ? `${MESES[mes - 1]} ${anio}` : `Todo el año ${anio}`}`}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {gerente && conCaja.length > 1 && (
              <SelectorRuta etiqueta="Empresa" valor={ruta({ empresa: negocio.codigo })}
                opciones={conCaja.map((n) => ({ valor: ruta({ empresa: n.codigo }), texto: n.nombre }))}
                className="h-9 w-[210px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta" />
            )}
            {!p && !real.length && (
              <SelectorRuta etiqueta="Año" valor={ruta({})} opciones={opcionesAnio}
                className="h-9 w-[96px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta" />
            )}
            {(p || real.length > 0) && (
              <DescargarPronostico empresa={negocio.nombre} anio={anio}
                bloques={[...(p ? [{ titulo: `Pronóstico ${anio}`, secciones: p.secciones }] : []), { titulo: `Lo real ${anio}`, secciones: real }]} />
            )}
            {gerente && datos.listo && !p && real.length > 0 && <BotonCrearPronostico negocio={negocio.id} anio={anio} />}
          </div>
        }
      />

      {!datos.listo ? (
        <Tarjeta><EstadoVacio icono={CalendarRange} titulo="Falta preparar la base de datos" texto="Ejecute database/29_pronostico_contable.sql en Supabase." /></Tarjeta>
      ) : !p && real.length ? (
        hojaReal(true)
      ) : !p ? (
        <Tarjeta>
          <EstadoVacio icono={CalendarRange} titulo={`Aún no hay pronóstico ${anio} de ${negocio.nombre}`}
            texto={gerente ? "Créelo y ajuste sus supuestos: ventas, compras, planilla y gastos." : "Gerencia lo preparará con los supuestos del año."}
            accion={gerente ? <BotonCrearPronostico negocio={negocio.id} anio={anio} /> : undefined} />
        </Tarjeta>
      ) : (
        <div className="space-y-4">
          <HojaPronostico titulo={`Pronóstico ${periodo}`} grupos={grupos} pie={caja} mes={mes} anio={anio} comparado={comparado} pestanas={pestanas} />
          {real.length > 0 && hojaReal(false)}
          {gerente && <EditorSupuestos negocio={negocio.id} anio={anio} supuestos={datos.supuestos!} actualizado={datos.actualizadoEn ? fechaHora(datos.actualizadoEn) : null} />}
        </div>
      )}
    </>
  );
}
