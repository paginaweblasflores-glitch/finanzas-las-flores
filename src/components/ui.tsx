import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRightLeft, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cx, soles } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Botones (clases reutilizables también en <Link>)                     */
/* ------------------------------------------------------------------ */
export const boton = {
  base: "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-60 whitespace-nowrap",
  primario: "h-10 px-4 bg-primario text-white shadow-tarjeta hover:bg-primario-oscuro",
  secundario: "h-10 px-4 bg-superficie text-tinta border border-borde-fuerte hover:bg-superficie-2 hover:border-tinta-3/40",
  fantasma: "h-9 px-3 text-tinta-2 hover:bg-fondo hover:text-tinta",
  peligro: "h-10 px-4 bg-peligro text-white hover:brightness-95",
  icono: "size-9 rounded-lg text-tinta-2 hover:bg-fondo hover:text-tinta",
};

export function claseBoton(variante: keyof typeof boton = "primario", extra?: string) {
  return cx(boton.base, boton[variante], extra);
}

/* ------------------------------------------------------------------ */
/* Tablas: las mismas medidas en todo el sistema                        */
/* ------------------------------------------------------------------ */
export const tabla = {
  th: "whitespace-nowrap border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-xs font-semibold text-cabecera-letra",
  td: "cifra whitespace-nowrap px-4 py-3 text-right align-top",
  /** Filas del detalle que se abre. */
  tdDetalle: "cifra whitespace-nowrap px-4 py-2 text-right align-top",
  thDetalle: "py-2 pl-10 pr-3 text-left align-top font-normal text-tinta-2",
  filaDetalle: "border-b border-borde/60 bg-superficie-2 text-tinta-2",
  /** Cierre de la tabla: la cifra que resume todo. */
  total: "fila-neta bg-neta font-bold text-neta-letra",
};

/** Los indicadores principales: pocos, grandes y cada uno con su color. */
export interface Indicador {
  nombre: string;
  valor: string;
  color: "ingresos" | "bruta" | "operativa" | "neta" | "antes" | "culqi";
  icono: LucideIcon;
  /** Cambio contra el periodo anterior, ya redactado. */
  cambio?: string;
  aFavor?: boolean | null;
  pie?: string;
}
const COLOR_INDICADOR = {
  ingresos: ["border-t-ingresos", "bg-ingresos-suave text-ingresos"],
  bruta: ["border-t-bruta", "bg-bruta-suave text-bruta"],
  operativa: ["border-t-operativa", "bg-operativa-suave text-operativa"],
  culqi: ["border-t-[#ec6f00]", "bg-[#fff0e2] text-[#c25500]"],
  antes: ["border-t-antes", "bg-antes-suave text-antes"],
  neta: ["border-t-dorado bg-neta text-neta-letra", "bg-white/15 text-white"],
} as const;

export function Indicadores({ lista }: { lista: Indicador[] }) {
  return (
    <dl className={cx("grid gap-4 sm:grid-cols-2", lista.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
      {lista.map(({ icono: Icono, ...k }) => {
        const neta = k.color === "neta";
        return (
          <div key={k.nombre} className={cx("rounded-2xl border border-t-4 border-borde px-5 pb-4 pt-4 shadow-tarjeta", COLOR_INDICADOR[k.color][0], !neta && "bg-superficie")}>
            <dt className={cx("flex items-center justify-between gap-3 text-sm font-semibold", neta ? "text-neta-letra" : "text-tinta-2")}>
              {k.nombre}
              <span className={cx("grid size-8 shrink-0 place-items-center rounded-lg", COLOR_INDICADOR[k.color][1])}><Icono className="size-[18px]" aria-hidden /></span>
            </dt>
            <dd className="cifra mt-1 whitespace-nowrap text-[26px] font-bold leading-tight tracking-tight">{k.valor}</dd>
            {(k.cambio || k.pie) && (
              <dd className={cx("mt-1.5 flex flex-wrap items-baseline gap-x-2 text-xs", neta ? "text-neta-tenue" : "text-tinta-3")}>
                {k.cambio && (
                  <span className={cx("cifra font-bold", k.aFavor == null ? "" : neta ? (k.aFavor ? "text-neta-exito" : "text-neta-peligro") : k.aFavor ? "text-exito" : "text-peligro")}>
                    {k.aFavor == null ? "" : k.aFavor ? "▲ " : "▼ "}{k.cambio}
                  </span>
                )}
                {k.pie}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
export function Tarjeta({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-2xl border border-borde bg-superficie shadow-tarjeta", className)}>
      {children}
    </section>
  );
}

export function TituloTarjeta({
  titulo, descripcion, accion, icono: Icono,
}: { titulo: string; descripcion?: ReactNode; accion?: ReactNode; icono?: LucideIcon }) {
  return (
    <header className="flex items-start justify-between gap-3 border-b border-borde px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        {Icono && (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primario-suave text-primario">
            <Icono className="size-4" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold text-tinta">{titulo}</h2>
          {descripcion && <p className="mt-0.5 text-sm text-tinta-3">{descripcion}</p>}
        </div>
      </div>
      {accion}
    </header>
  );
}

export function EncabezadoPagina({
  titulo, descripcion, acciones,
}: { titulo: string; descripcion?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-tinta">{titulo}</h1>
        {descripcion && <p className="mt-1 max-w-3xl text-sm text-tinta-2">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
type Tono = "neutro" | "primario" | "exito" | "aviso" | "peligro" | "info";
const TONOS: Record<Tono, string> = {
  neutro: "bg-fondo text-tinta-2 ring-borde",
  primario: "bg-primario-suave text-primario ring-primario/20",
  exito: "bg-exito-suave text-exito ring-exito/20",
  aviso: "bg-aviso-suave text-aviso ring-aviso/25",
  peligro: "bg-peligro-suave text-peligro ring-peligro/20",
  info: "bg-info-suave text-info ring-info/20",
};

export function Insignia({ children, tono = "neutro", className }: { children: ReactNode; tono?: Tono; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONOS[tono], className)}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Tarjeta de indicador (KPI)                                           */
/* ------------------------------------------------------------------ */
export function TarjetaKpi({
  etiqueta, valor, detalle, icono: Icono, color = "primario", pie,
}: {
  etiqueta: string;
  valor: ReactNode;
  detalle?: ReactNode;
  icono: LucideIcon;
  color?: "primario" | "exito" | "peligro" | "aviso" | "violeta" | "aqua";
  pie?: ReactNode;
}) {
  const fondos = {
    primario: "bg-primario-suave text-primario",
    exito: "bg-exito-suave text-exito",
    peligro: "bg-peligro-suave text-peligro",
    aviso: "bg-aviso-suave text-aviso",
    violeta: "bg-[#efebfc] text-[#5a3fd0]",
    aqua: "bg-[#e3f7f2] text-[#00806a]",
  };
  return (
    <div className="flex flex-col rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-tinta-2">{etiqueta}</p>
        <span className={cx("grid size-9 shrink-0 place-items-center rounded-xl", fondos[color])}>
          <Icono className="size-[18px]" aria-hidden />
        </span>
      </div>
      <p className="cifra mt-2 text-[26px] font-semibold leading-tight tracking-tight text-tinta">{valor}</p>
      {detalle && <div className="mt-1 text-sm text-tinta-3">{detalle}</div>}
      {pie && <div className="mt-3 border-t border-borde pt-3 text-sm">{pie}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Monto con dirección: ícono + color, nunca solo color                 */
/* ------------------------------------------------------------------ */
export function MontoMovimiento({
  tipo, importe, moneda = "PEN", tachado,
}: { tipo: "ingreso" | "egreso" | "transferencia" | "entrada" | "salida"; importe: number; moneda?: "PEN" | "USD"; tachado?: boolean }) {
  const entra = tipo === "ingreso" || tipo === "entrada";
  const sale = tipo === "egreso" || tipo === "salida";
  const Icono = entra ? ArrowUpRight : sale ? ArrowDownRight : ArrowRightLeft;
  return (
    <span
      className={cx(
        "cifra inline-flex items-center justify-end gap-1 font-semibold",
        entra ? "text-exito" : sale ? "text-peligro" : "text-info",
        tachado && "line-through opacity-50",
      )}
    >
      <Icono className="size-3.5 shrink-0" aria-hidden />
      <span className="sr-only">{entra ? "Ingreso" : sale ? "Egreso" : "Transferencia"}</span>
      {entra ? "+" : sale ? "−" : ""}
      {soles(importe, moneda).replace("-", "")}
    </span>
  );
}

/* ------------------------------------------------------------------ */
export function EstadoVacio({
  icono: Icono, titulo, texto, accion,
}: { icono: LucideIcon; titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-fondo text-tinta-3">
        <Icono className="size-6" aria-hidden />
      </span>
      <p className="mt-3 font-semibold text-tinta">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-tinta-3">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Esqueleto({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-borde/60", className)} />;
}

/** Esqueleto genérico de página mientras cargan los datos. */
export function CargandoPagina() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <Esqueleto className="mb-2 h-8 w-64" />
      <Esqueleto className="mb-6 h-5 w-96 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Esqueleto key={i} className="h-32" />)}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Esqueleto className="h-80 lg:col-span-2" />
        <Esqueleto className="h-80" />
      </div>
    </div>
  );
}

/** Celda de semáforo con ícono y texto. */
export function Semaforo({ estado }: { estado: "bien" | "atencion" | "mal" | "sin_datos" }) {
  const conf = {
    bien: { tono: "exito" as const, texto: "En meta", simbolo: "●" },
    atencion: { tono: "aviso" as const, texto: "Atención", simbolo: "▲" },
    mal: { tono: "peligro" as const, texto: "Por mejorar", simbolo: "■" },
    sin_datos: { tono: "neutro" as const, texto: "Sin datos", simbolo: "○" },
  }[estado];
  return (
    <Insignia tono={conf.tono}>
      <span aria-hidden className="text-[9px]">{conf.simbolo}</span>
      {conf.texto}
    </Insignia>
  );
}
