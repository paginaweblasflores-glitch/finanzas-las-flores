import type { Metadata } from "next";
import { Wallet } from "lucide-react";
import { Hoja } from "@/components/hoja/hoja";
import { EntregasPendientes } from "@/components/movimientos/entregas-pendientes";
import { EstadoVacio, Tarjeta } from "@/components/ui";
import { BotonCerrarMes } from "@/components/cierre-mes";
import { indiceCierres, mesesPorCerrar } from "@/lib/cierres";
import { leerAnios, leerCatalogos, leerCierres, leerEntregasPendientes, leerMovimientos, leerSaldosAl } from "@/lib/cache";
import { filasMenor } from "@/lib/hojas";
import { contextoHoja } from "@/lib/hojas-servidor";
import { exigirModulo } from "@/lib/sesion";
import { hoyLima, periodoDe, periodoValido, rangoDeVista } from "@/lib/utils";

export const metadata: Metadata = { title: "Flujo de caja" };

export default function PaginaFlujoMenor({ searchParams }: PageProps<"/flujo-menor">) {
  return <Contenido searchParams={searchParams} />;
}

/** La hoja «FLUJO MENOR» del Jefe Contable, con las mismas columnas de su Excel. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/flujo-menor">["searchParams"] }) {
  const perfil = await exigirModulo("flujo-menor");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, pendientes, cierres, anios] = await Promise.all([leerCatalogos(), leerEntregasPendientes(), leerCierres(), leerAnios()]);
  const ctx = contextoHoja(cat, "menor", "soles", perfil.id);
  if (!ctx) {
    return (
      <Tarjeta>
        <EstadoVacio icono={Wallet} titulo="No tiene una caja asignada" texto="Pida a gerencia que la asigne como responsable de una caja menor en Configuración." />
      </Tarjeta>
    );
  }

  const hoy = hoyLima();
  const periodo = periodoValido(sp.periodo, periodoDe(hoy));
  // «Todo el año»: los 12 meses juntos, solo para consultar y filtrar
  const todoAnio = sp.todo === "1";
  const { desde, hasta } = rangoDeVista(periodo, todoAnio);
  const [delMes, saldosAl] = await Promise.all([
    leerMovimientos({ flujo: "menor", desde, hasta, cuentaId: ctx.cajaId }),
    leerSaldosAl(desde),
  ]);
  const caja = cat.cuentas.find((c) => c.id === ctx.cajaId)!;
  const inicio = saldosAl?.[caja.id] ?? caja.saldo_inicial;
  const porConfirmar = pendientes.filter((p) => p.cuenta_destino_id === caja.id);
  const [anio] = periodo.split("-").map(Number);

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-[500px] flex-col gap-3 lg:h-[calc(100dvh-2.5rem)]">
      <Hoja
        key={`${periodo}-${todoAnio}`}
        todoAnio={todoAnio}
        variante="menor"
        extra={<>
          <BotonCerrarMes pendientes={mesesPorCerrar(cierres, "caja", caja.id, hoy)} />
          {porConfirmar.length > 0 && (
          <EntregasPendientes
            key={sp.entregas ?? ""}
            abiertoAlInicio={sp.entregas === "1"}
            entregas={porConfirmar.map((p) => ({
              id: p.id, fecha: p.fecha, importe: p.importe, comprobante: p.comprobante,
              origen: cat.cuentas.find((c) => c.id === p.cuenta_id)?.nombre ?? "flujo mayor",
            }))}
          />
          )}
        </>}
        titulo={`FLUJO MENOR ${caja.nombre.replace(/^caja\s+/i, "").toUpperCase()} ${anio}`}
        filas={filasMenor([...delMes].reverse(), ctx, inicio, perfil.id)}
        inicio={{ caja: inicio, bancos: [] }}
        ctx={ctx}
        hoy={hoy}
        periodo={periodo}
        anios={anios.includes(anio) ? anios : [...anios, anio].sort((a, b) => b - a)}
        ruta="/flujo-menor"
        cerrado={indiceCierres(cierres).cerrado("caja", caja.id, periodo)}
      />
    </div>
  );
}
