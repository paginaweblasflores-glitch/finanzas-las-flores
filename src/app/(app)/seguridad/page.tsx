import type { Metadata } from "next";
import { Suspense } from "react";
import { Laptop, ShieldAlert, ShieldCheck, Smartphone, Tablet } from "lucide-react";
import { BotonMarcarVistos } from "./boton-vistos";
import { TablaPaginada } from "@/components/paginacion";
import { CargandoPagina, EncabezadoPagina, EstadoVacio, Insignia, Tarjeta, TarjetaKpi, TituloTarjeta } from "@/components/ui";
import { leerAccesos, leerCatalogos } from "@/lib/cache";
import { exigirModulo } from "@/lib/sesion";
import { cx, fechaHora } from "@/lib/utils";

export const metadata: Metadata = { title: "Seguridad y accesos" };

export default function PaginaSeguridad() {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await exigirModulo("seguridad");
  const [accesos, cat] = await Promise.all([leerAccesos(200), leerCatalogos()]);
  const nombre = (id: string) => cat.perfiles.find((p) => p.id === id)?.nombre ?? "Usuario";
  const sinVer = accesos.filter((a) => !a.visto).length;
  const nuevos = accesos.filter((a) => a.nuevo_dispositivo).length;
  const equipos = new Set(accesos.map((a) => `${a.usuario_id}|${a.dispositivo}|${a.sistema}|${a.navegador}`)).size;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Seguridad y accesos"
        descripcion="Cada ingreso al sistema queda registrado: quién, cuándo y desde qué equipo. Los equipos nuevos se marcan en rojo."
        acciones={sinVer > 0 ? <BotonMarcarVistos /> : undefined}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <TarjetaKpi etiqueta="Ingresos sin revisar" valor={String(sinVer)} icono={ShieldAlert} color={sinVer ? "aviso" : "exito"} detalle="También aparecen en la campana" />
        <TarjetaKpi etiqueta="Desde equipos nuevos" valor={String(nuevos)} icono={ShieldAlert} color={nuevos ? "peligro" : "exito"} detalle="Primera vez que se usa ese equipo" />
        <TarjetaKpi etiqueta="Equipos conocidos" valor={String(equipos)} icono={ShieldCheck} color="primario" detalle="Combinaciones usuario + equipo" />
      </div>
      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo="Registro de ingresos" descripcion="Últimos 200" />
        {accesos.length === 0 ? (
          <EstadoVacio icono={ShieldCheck} titulo="Sin ingresos registrados" />
        ) : (
          <TablaPaginada
            className="w-full min-w-[760px] text-sm"
            nombre="ingresos"
            encabezado={

                <tr className="border-b border-borde-cabecera bg-cabecera text-left text-xs font-semibold uppercase tracking-wide text-tinta-2">
                  <th className="px-5 py-3">Usuario</th><th className="px-3 py-3">Fecha y hora</th><th className="px-3 py-3">Equipo</th>
                  <th className="px-3 py-3">Navegador</th><th className="px-3 py-3">IP</th><th className="px-3 py-3">Estado</th>
                </tr>
            }
            filas={accesos.map((a) => {
                  const Icono = a.dispositivo === "Celular" ? Smartphone : a.dispositivo === "Tablet" ? Tablet : Laptop;
                  return (
                    <tr key={a.id} className={cx("border-b border-borde/70", !a.visto && "bg-aviso-suave/40")}>
                      <td className="px-5 py-3 font-medium">{nombre(a.usuario_id)}</td>
                      <td className="px-3 py-3 text-tinta-2">{fechaHora(a.fecha)}</td>
                      <td className="px-3 py-3 text-tinta-2"><span className="flex items-center gap-1.5"><Icono className="size-4 text-tinta-3" />{a.dispositivo} · {a.sistema}</span></td>
                      <td className="px-3 py-3 text-tinta-2">{a.navegador}</td>
                      <td className="px-3 py-3 font-mono text-xs text-tinta-2">{a.ip ?? "—"}</td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap gap-1">
                          {a.nuevo_dispositivo && <Insignia tono="peligro">Equipo nuevo</Insignia>}
                          {!a.visto && <Insignia tono="aviso">Sin revisar</Insignia>}
                          {a.visto && !a.nuevo_dispositivo && <Insignia tono="exito">Normal</Insignia>}
                        </span>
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
