"use client";

import { useState, type ReactNode } from "react";
import { FileSpreadsheet } from "lucide-react";
import { guardarClientes } from "@/app/(app)/administracion/actions";
import { Desplegable } from "@/components/desplegable";
import { GraficoBarras } from "@/components/graficos/barras";
import { aniosConMeses, cambio, mesesTerminados, porAnio, puntosComparables, sumar, ventasDelAnio, type DatosScoreCard } from "@/lib/score-card";
import { cx, MESES, MESES_CORTOS, monto, porcentaje, soles } from "@/lib/utils";
import { descargar, libroExcel, type CeldaExcel } from "@/lib/xlsx";
import { BarraGuardar } from "./barra-guardar";
import { CeldaNumero } from "./celda-numero";

const borde = "border-b border-r border-[#b5b5b5]";
const tarjeta = "overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta";
const PETROLEO = "#17616b";
/** Ventas en verde, como la columna INGRESO de las hojas. */
const VENTAS = "#287f36";
const ANTES = "#94a3b8";
const META = "#b45309";
const cifra = (v: number | null) => (v === null || Math.abs(v) < 0.005 ? "—" : monto(v));
const entero = (v: number) => v.toLocaleString("es-PE");
const signo = (v: number) => `${v > 0 ? "+" : ""}${porcentaje(v)}`;

type Hoja = "mes" | "anios" | "clientes" | "objetivos";
const AYUDA: [string, string][] = [
  ["Registrar clientes", "Clic en la celda amarilla del mes, escriba y presione Enter o Guardar."],
  ["Se equivocó", "Esc antes de guardar. Después de guardar, presione Deshacer en la barra de abajo."],
  ["Mes cerrado", "Doble clic en la celda y la contraseña que entrega gerencia."],
];

interface Celda { texto: ReactNode; excel: CeldaExcel; tono?: "baja" | "sube"; editable?: boolean }
interface Cuadro { titulo: string; columnas: string[]; filas: { nombre: string; celdas: Celda[]; fuerte?: boolean }[]; resaltada?: number }

const dinero = (v: number | null): Celda => ({ texto: cifra(v), excel: v ? Math.round(v * 100) / 100 : "" });
const cantidad = (v: number | null): Celda => (v ? { texto: entero(v), excel: { entero: v } } : { texto: "—", excel: "" });
const variacion = (v: number | null, nota = ""): Celda =>
  v === null ? { texto: "—", excel: "" } : { texto: signo(v) + nota, excel: signo(v) + nota, tono: v < 0 ? "baja" : "sube" };

/** El Score Card de administración: hojas abajo como en su Excel, la tabla primero y el gráfico debajo. */
export function ScoreCard({ datos, empresa, hoy, registra, cerrados }: {
  datos: DatosScoreCard;
  empresa: string;
  hoy: string;
  /** Administración registra los clientes; gerencia solo consulta. */
  registra: boolean;
  /** Meses cerrados (AAAA-MM): corregir lo ya escrito pide la clave. */
  cerrados: string[];
}) {
  const anios = aniosConMeses(datos);
  const [hoja, setHoja] = useState<Hoja>("mes");
  const [anio, setAnio] = useState(anios.at(-1) ?? Number(hoy.slice(0, 4)));
  const [punto, setPunto] = useState("");
  const nombres = (ids: number[] | null) => (ids ? `, ${datos.puntos.filter((p) => ids.includes(p.id)).map((p) => p.nombre).join(" y ")}` : "");

  const hojas: { clave: Hoja; nombre: string }[] = [
    { clave: "mes", nombre: "POR MES" },
    { clave: "anios", nombre: "COMPARAR AÑOS" },
    { clave: "clientes", nombre: "CLIENTES" },
    ...(datos.objetivos.length ? [{ clave: "objetivos" as const, nombre: "OBJETIVOS" }] : []),
  ];

  // Por mes -----------------------------------------------------------
  const metasAnio = datos.metas.filter((m) => m.anio === anio && m.meta > 0);
  const hayMetas = metasAnio.length > 0;
  const metas = MESES.map((_, i) => sumar(metasAnio.filter((m) => m.mes === i + 1).map((m) => m.meta)));
  const totales = ventasDelAnio(datos, anio, null);
  const puntosAnio = datos.puntos.filter((p) => datos.ventas.some((v) => v.anio === anio && v.punto === p.id))
    .map((p) => ({ nombre: p.nombre, meses: ventasDelAnio(datos, anio, [p.id]) }));
  const filaMes = (nombre: string, indices: number[], fuerte = false) => {
    const suma = (xs: number[]) => sumar(indices.map((i) => xs[i]));
    const [total, meta] = [suma(totales), suma(metas)];
    const cumple = meta && total ? porcentaje(total / meta) : "";
    return { nombre, fuerte, celdas: [...puntosAnio.map((p) => dinero(suma(p.meses))), dinero(total), ...(hayMetas ? [dinero(meta), { texto: cumple || "—", excel: cumple }] : [])] };
  };
  const cuadroMes: Cuadro = {
    titulo: `Ventas por mes ${anio}`,
    columnas: ["MES", ...puntosAnio.map((p) => p.nombre), "TOTAL", ...(hayMetas ? ["META", "CUMPLIMIENTO"] : [])],
    filas: [...MESES.map((m, i) => filaMes(m, [i])), filaMes("Total", MESES.map((_, i) => i), true)],
  };

  // Comparar años -----------------------------------------------------
  const comparables = puntosComparables(datos, anio);
  const elegidos = punto === "todos" ? null : punto ? [Number(punto)] : comparables;
  const valorPunto = punto || (!comparables ? "todos" : comparables.length === 1 ? String(comparables[0]) : "");
  const porAnios = new Map(anios.map((a) => [a, ventasDelAnio(datos, a, elegidos)]));
  const actual = porAnios.get(anio) ?? [];
  const anterior = porAnios.get(anio - 1);
  const fin = mesesTerminados(anio, hoy);
  const hasta = (a: number, n: number) => sumar((porAnios.get(a) ?? []).slice(0, n));
  const acumulado = (nombre: string, n: number, comparar: boolean) => ({
    nombre, fuerte: true,
    celdas: [...anios.map((a) => dinero(hasta(a, n))), ...(anterior ? [variacion(comparar ? cambio(hasta(anio, n), hasta(anio - 1, n)) : null)] : [])],
  });
  const cuadroAnios: Cuadro = {
    titulo: `Ventas de ${anios[0]} a ${anios.at(-1)}${nombres(elegidos)}`,
    columnas: ["MES", ...anios.map(String), ...(anterior ? [`${anio} VS ${anio - 1}`] : [])],
    resaltada: anios.indexOf(anio) + 1,
    filas: [
      ...MESES.map((m, i) => ({
        nombre: m,
        celdas: [...anios.map((a) => dinero(porAnios.get(a)![i])), ...(anterior ? [variacion(i < fin ? cambio(actual[i], anterior[i]) : null)] : [])],
      })),
      // Con el año en curso se comparan solo los meses terminados
      ...(anterior && fin > 1 && fin < 12 ? [acumulado(`Enero a ${MESES[fin - 1].toLowerCase()}`, fin, true)] : []),
      acumulado("Total", 12, fin === 12),
    ],
  };

  // Clientes ----------------------------------------------------------
  const historia = porAnio(datos, hoy);
  const base = puntosComparables(datos, historia.at(-1)?.anio ?? 0);
  const cuadroClientes: Cuadro = {
    titulo: `Ventas y clientes por año${nombres(base)}`,
    columnas: ["AÑO", "VENTAS", "CRECIMIENTO", "CLIENTES", "VARIACIÓN", "TICKET PROMEDIO"],
    filas: historia.map((f) => ({
      nombre: String(f.anio),
      celdas: [dinero(f.ventas), variacion(f.crecimiento, f.hasta ? ` a ${MESES[f.hasta - 1].toLowerCase()}` : ""), cantidad(f.clientes), variacion(f.variacion), dinero(f.ticket)],
    })),
  };
  // Los años que ya traen su total de clientes no se registran por mes
  const totalAnual = datos.resumen.some((r) => r.anio === anio && r.mes === 0 && r.clientes);
  const ventasBase = ventasDelAnio(datos, anio, base);
  const clientesMes = MESES.map((_, i) => datos.clientes.find((c) => c.anio === anio && c.mes === i + 1)?.clientes ?? 0);
  const celdaClientes = (i: number): Celda => {
    const v = clientesMes[i];
    const periodo = `${anio}-${String(i + 1).padStart(2, "0")}`;
    if (!registra || periodo > hoy.slice(0, 7)) return cantidad(v);
    return {
      ...cantidad(v),
      editable: true,
      texto: (
        <div className="h-[30px]">
          <CeldaNumero id={`clientes-${i}`} abajo={`clientes-${i + 1}`} valor={v || null} decimales={0} etiqueta={`Clientes de ${MESES[i].toLowerCase()} ${anio}`}
            conClave={v > 0 && cerrados.includes(periodo)} guardar={(texto, clave) => guardarClientes({ anio, mes: i + 1, clientes: texto, clave })} className="px-3" />
        </div>
      ),
    };
  };
  const totalClientes = clientesMes.reduce((s, x) => s + x, 0);
  const ventasConClientes = sumar(ventasBase.filter((_, i) => clientesMes[i]));
  const cuadroClientesMes: Cuadro = {
    titulo: `Clientes por mes ${anio}${nombres(base)}`,
    columnas: ["MES", "VENTAS", "CLIENTES", "TICKET PROMEDIO"],
    filas: [
      ...MESES.map((m, i) => ({ nombre: m, celdas: [dinero(ventasBase[i]), celdaClientes(i), dinero(clientesMes[i] ? ventasBase[i] / clientesMes[i] : null)] })),
      { nombre: "Total", fuerte: true, celdas: [dinero(sumar(ventasBase)), cantidad(totalClientes), dinero(totalClientes ? ventasConClientes / totalClientes : null)] },
    ],
  };

  const cuadroObjetivos: Cuadro = {
    titulo: "Objetivos de gerencia 2025", columnas: ["N°", "OBJETIVO"],
    filas: datos.objetivos.map((o, i) => ({ nombre: String(i + 1), celdas: [{ texto: o, excel: o }] })),
  };
  const cuadros: Record<Hoja, Cuadro[]> = {
    mes: [cuadroMes], anios: [cuadroAnios], clientes: totalAnual ? [cuadroClientes] : [cuadroClientesMes, cuadroClientes], objetivos: [cuadroObjetivos],
  };
  const [primero, ...resto] = cuadros[hoja];
  const conClientes = historia.filter((f) => f.clientes);

  function aExcel() {
    const ancho = Math.max(...cuadros[hoja].map((c) => c.columnas.length));
    const completar = (xs: CeldaExcel[]) => [...xs, ...Array<CeldaExcel>(ancho - xs.length).fill("")];
    const filasDe = (c: Cuadro) => c.filas.map((f) => ({ celdas: completar([f.nombre.toUpperCase(), ...f.celdas.map((x) => x.excel)]), negrita: f.fuerte }));
    descargar(libroExcel({
      hoja: hojas.find((h) => h.clave === hoja)!.nombre,
      titulos: completar([`${primero.titulo.toUpperCase()} · ${empresa}`]) as string[],
      columnas: completar(primero.columnas).map((t, i) => ({ titulo: String(t), ancho: hoja === "objetivos" ? (i ? 90 : 6) : i ? 18 : 20, fondo: "0D3B42", letraBlanca: true })),
      filas: [
        ...filasDe(primero),
        ...resto.flatMap((c) => [{ celdas: completar([]) }, { celdas: completar([c.titulo.toUpperCase()]), negrita: true }, { celdas: completar(c.columnas), negrita: true }, ...filasDe(c)]),
      ],
      fijas: 1,
    }), `score-card-${hoja}-${empresa.toLowerCase().replace(/[^a-z0-9]+/g, "-")}${hoja === "objetivos" ? "" : `-${anio}`}.xlsx`);
  }

  return (
    <div className="space-y-4">
      <section aria-label={primero.titulo} className={tarjeta}>
        <div className="flex flex-wrap items-center gap-2 border-b border-[#b5b5b5] px-3 py-2">
          <h2 className="mr-auto text-sm font-bold uppercase text-tinta">{primero.titulo}</h2>
          {hoja === "anios" && datos.puntos.length > 1 && (
            <Desplegable aria-label="Punto de venta" valor={valorPunto} alCambiar={setPunto}
              opciones={[
                ...(comparables && comparables.length > 1 ? [{ valor: "", texto: "Los del año anterior" }] : []),
                { valor: "todos", texto: "Todos los puntos" },
                ...datos.puntos.map((p) => ({ valor: String(p.id), texto: p.nombre })),
              ]}
              className="h-8 w-[210px] rounded border border-[#b5b5b5] bg-white px-2 text-[12.5px] font-semibold" />
          )}
          <button type="button" onClick={aExcel} className="flex h-8 items-center gap-1.5 rounded border border-[#b5b5b5] bg-white px-2.5 text-[12.5px] font-semibold text-tinta hover:bg-fondo">
            <FileSpreadsheet className="size-4 text-[#1a7f43]" aria-hidden />Descargar Excel
          </button>
        </div>
        <Tabla cuadro={primero} texto={hoja === "objetivos"} />
        <div className="flex items-end border-t border-[#b5b5b5] bg-[#e6e6e6] pl-2 pt-1 text-[12px]">
          {hoja !== "objetivos" && (
            <Desplegable aria-label="Año" valor={String(anio)} alCambiar={(v) => { setAnio(Number(v)); setPunto(""); }}
              opciones={[...anios].reverse().map((a) => ({ valor: String(a), texto: String(a) }))}
              className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
          )}
          <nav aria-label="Hojas" className="desplazable flex min-w-0 flex-1 items-end gap-px overflow-x-auto pr-2">
            {hojas.map((h) => (
              <button key={h.clave} type="button" aria-current={h.clave === hoja ? "page" : undefined} onClick={() => setHoja(h.clave)}
                className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition",
                  h.clave === hoja ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
                {h.nombre}
              </button>
            ))}
          </nav>
        </div>
      </section>

      {resto.map((c) => (
        <section key={c.titulo} aria-label={c.titulo} className={tarjeta}>
          <h2 className="border-b border-[#b5b5b5] px-3 py-2.5 text-sm font-bold uppercase text-tinta">{c.titulo}</h2>
          <Tabla cuadro={c} />
        </section>
      ))}

      {hoja === "mes" && (
        <Grafico titulo={hayMetas ? `Ventas y meta de cada mes ${anio}` : `Ventas de cada mes ${anio}`}>
          <GraficoBarras titulo={`Ventas de cada mes ${anio}`} etiquetas={MESES_CORTOS} formato={soles}
            series={[{ nombre: "Ventas", color: VENTAS, valores: totales }]} marca={hayMetas ? { nombre: "Meta", color: META, valores: metas } : undefined} />
        </Grafico>
      )}
      {hoja === "anios" && (
        <Grafico titulo={`${anterior ? `${anio} contra ${anio - 1}` : `Ventas ${anio}`}${nombres(elegidos)}`}>
          <GraficoBarras titulo={`Ventas de ${anio} por mes`} etiquetas={MESES_CORTOS} formato={soles}
            series={[...(anterior ? [{ nombre: String(anio - 1), color: ANTES, valores: anterior }] : []), { nombre: String(anio), color: VENTAS, valores: actual }]} />
        </Grafico>
      )}
      {hoja === "clientes" && conClientes.length > 0 && (
        <Grafico titulo="Clientes de cada año">
          <GraficoBarras titulo="Clientes de cada año" etiquetas={conClientes.map((f) => String(f.anio))} formato={entero}
            series={[{ nombre: "Clientes", color: PETROLEO, valores: conClientes.map((f) => f.clientes ?? 0) }]} />
        </Grafico>
      )}
      {registra && hoja === "clientes" && !totalAnual && <BarraGuardar temas={AYUDA} />}
    </div>
  );
}

function Grafico({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={`Gráfico: ${titulo}`} className={cx(tarjeta, "px-4 pb-3 pt-3.5")}>
      <h2 className="mb-3 text-sm font-bold uppercase text-tinta">{titulo}</h2>
      {children}
    </section>
  );
}

function Tabla({ cuadro, texto = false }: { cuadro: Cuadro; texto?: boolean }) {
  return (
    <div className="desplazable overflow-x-auto">
      <table aria-label={cuadro.titulo} className="w-full border-separate border-spacing-0 text-[13px] text-[#1b1b1b]" style={{ minWidth: texto ? undefined : 130 + (cuadro.columnas.length - 1) * 112 }}>
        <thead>
          <tr>
            {cuadro.columnas.map((c, i) => (
              <th key={c} scope="col" className={cx(borde, "h-9 whitespace-nowrap px-3 font-bold text-white",
                i > 0 && i === cuadro.resaltada ? "bg-[#17616b]" : "bg-[#0d3b42]", i > 0 && !texto ? "text-right" : "text-left", i === 0 && "sticky left-0 z-10", i === 0 && texto && "w-12")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cuadro.filas.map((f) => (
            <tr key={f.nombre} className={cx(f.fuerte && "font-bold")}>
              <th scope="row" className={cx(borde, "sticky left-0 z-10 h-[30px] whitespace-nowrap px-3 text-left", f.fuerte ? "bg-[#e4f0f1] font-bold" : "bg-white font-semibold")}>{f.nombre}</th>
              {f.celdas.map((c, i) => (
                <td key={i} className={cx(borde, c.editable ? "bg-[#fffbe6]" : "px-3", texto ? "py-1.5 text-left" : "cifra whitespace-nowrap text-right", f.fuerte && "bg-[#e4f0f1]",
                  c.tono === "baja" && "text-peligro", c.tono === "sube" && "text-exito")}>
                  {c.texto}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
