import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Landmark, ListTree, Target, Users } from "lucide-react";
import { EncabezadoPagina, Insignia, Tarjeta } from "@/components/ui";
import { leerCatalogos, leerCierres, leerEstadoClave, leerSaldos } from "@/lib/cache";
import { exigirModulo, NOMBRE_ROL } from "@/lib/sesion";
import { cx, hoyLima, iniciales, moverPeriodo, periodoDe } from "@/lib/utils";
import { Candado } from "./candado";
import { PanelCierres, PanelConceptos, PanelCuentas, PanelMetas, type AmbitoCierre } from "./paneles";
import type { Catalogos } from "@/lib/tipos";

export const metadata: Metadata = { title: "Configuración" };

const PESTANAS = [
  { id: "conceptos", texto: "Conceptos y detalles", icono: ListTree },
  { id: "cuentas", texto: "Cajas y bancos", icono: Landmark },
  { id: "metas", texto: "Metas de KPIs", icono: Target },
  { id: "cierres", texto: "Cierre de meses", icono: CalendarCheck },
  { id: "usuarios", texto: "Usuarios", icono: Users },
] as const;

/** Quién cierra qué: flujo mayor, cada caja menor y la administración de cada empresa. */
function ambitosDeCierre(cat: Catalogos): AmbitoCierre[] {
  const nombre = (id: string | null | undefined) => cat.perfiles.find((p) => p.id === id)?.nombre ?? "Sin responsable";
  const conAdministracion = [...new Set(cat.perfiles.filter((p) => p.rol === "administracion" && p.negocio_id).map((p) => p.negocio_id!))];
  return [
    { ambito: "mayor", ref: 0, nombre: "Flujo mayor", quien: cat.perfiles.filter((p) => p.rol === "flujo_mayor").map((p) => p.nombre).join(", ") || "—" },
    ...cat.cuentas.filter((c) => c.tipo === "caja_menor" && c.activo).map((c): AmbitoCierre => ({ ambito: "caja", ref: c.id, nombre: c.nombre, quien: nombre(c.responsable_id) })),
    ...conAdministracion.map((n): AmbitoCierre => ({
      ambito: "administracion", ref: n,
      nombre: `Administración ${cat.negocios.find((x) => x.id === n)?.nombre ?? ""}`.trim(),
      quien: cat.perfiles.filter((p) => p.rol === "administracion" && p.negocio_id === n).map((p) => p.nombre).join(", "),
    })),
  ];
}

export default function PaginaConfiguracion({ searchParams }: PageProps<"/configuracion">) {
  return (
    <Contenido searchParams={searchParams} />
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/configuracion">["searchParams"] }) {
  await exigirModulo("configuracion");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const pestana = PESTANAS.find((p) => p.id === sp.pestana)?.id ?? "conceptos";
  const [cat, saldos, cierres, clave] = await Promise.all([leerCatalogos(), leerSaldos(), leerCierres(), leerEstadoClave()]);
  const actual = periodoDe(hoyLima());

  return (
    <div className="space-y-6">
      <EncabezadoPagina titulo="Configuración" />

      <nav className="flex flex-wrap gap-2" aria-label="Secciones de configuración">
        {PESTANAS.map((p) => (
          <Link
            key={p.id}
            href={`/configuracion?pestana=${p.id}`}
            scroll={false}
            className={cx(
              "flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition",
              pestana === p.id ? "border-primario bg-primario text-white shadow-tarjeta" : "border-borde-fuerte bg-superficie text-tinta-2 hover:bg-superficie-2",
            )}
          >
            <p.icono className="size-4" aria-hidden /> {p.texto}
          </Link>
        ))}
      </nav>

      <Candado abiertaHasta={clave?.configuracion_hasta ?? null}>
      <Tarjeta className="overflow-hidden">
        {pestana === "conceptos" && <PanelConceptos categorias={cat.categorias} lineas={cat.lineas} negocios={cat.negocios} />}
        {pestana === "cuentas" && (
          <PanelCuentas cuentas={cat.cuentas.filter((c) => c.tipo !== "por_cobrar")} negocios={cat.negocios} perfiles={cat.perfiles} saldos={Object.fromEntries(saldos.map((s) => [s.cuenta_id, s.saldo]))} />
        )}
        {pestana === "metas" && <PanelMetas parametros={cat.listaParametros} />}
        {pestana === "cierres" && (
          <PanelCierres
            periodos={Array.from({ length: 13 }, (_, i) => moverPeriodo(actual, -i))}
            actual={actual}
            ambitos={ambitosDeCierre(cat)}
            cierres={cierres}
            perfiles={cat.perfiles}
          />
        )}
        {pestana === "usuarios" && (
          <div>
            <ul className="divide-y divide-borde">
              {cat.perfiles.map((p) => (
                <li key={p.id} className="flex items-center gap-4 px-5 py-4">
                  <span className="grid size-10 place-items-center rounded-full bg-primario-suave text-sm font-semibold text-primario">{iniciales(p.nombre)}</span>
                  <div className="flex-1">
                    <p className="font-medium">{p.nombre}</p>
                    <p className="text-sm text-tinta-3">{p.cargo}</p>
                  </div>
                  <Insignia tono={p.rol === "gerente" ? "primario" : "neutro"}>{NOMBRE_ROL[p.rol]}</Insignia>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Tarjeta>
      </Candado>
    </div>
  );
}
