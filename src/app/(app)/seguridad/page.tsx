import type { Metadata } from "next";
import { Laptop, ShieldAlert, ShieldCheck, Smartphone, Tablet } from "lucide-react";
import { BotonMarcarVistos } from "./boton-vistos";
import { FilaPlegable } from "@/components/plegable";
import { TablaPaginada } from "@/components/paginacion";
import { EncabezadoPagina, EstadoVacio, Insignia, tabla, Tarjeta, TarjetaKpi, TituloTarjeta } from "@/components/ui";
import { leerAccesos, leerCatalogos } from "@/lib/cache";
import { exigirModulo } from "@/lib/sesion";
import { cx, fechaHora } from "@/lib/utils";

export const metadata: Metadata = { title: "Seguridad y accesos" };

export default function PaginaSeguridad() {
  return (
    <Contenido />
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
            className="w-full min-w-[560px] text-sm"
            nombre="ingresos"
            encabezado={
                <tr>{["Usuario", "Fecha y hora", "Equipo", "Estado"].map((t) => <th key={t} className={cx(tabla.th, "text-left")}>{t}</th>)}</tr>
            }
            filas={accesos.map((a) => {
                  const Icono = a.dispositivo === "Celular" ? Smartphone : a.dispositivo === "Tablet" ? Tablet : Laptop;
                  return (
                    <FilaPlegable
                      key={a.id}
                      titulo={nombre(a.usuario_id)}
                      className={a.visto ? undefined : "bg-aviso-suave/50"}
                      celdas={
                        <>
                          <td className="cifra whitespace-nowrap px-4 py-3 align-top text-tinta-2">{fechaHora(a.fecha)}</td>
                          <td className="px-4 py-3 align-top text-tinta-2"><span className="flex items-center gap-1.5"><Icono className="size-4 text-tinta-3" aria-hidden />{a.dispositivo}</span></td>
                          <td className="px-4 py-3 align-top">
                            <span className="flex flex-wrap gap-1">
                              {a.nuevo_dispositivo && <Insignia tono="peligro">Equipo nuevo</Insignia>}
                              {!a.visto && <Insignia tono="aviso">Sin revisar</Insignia>}
                              {a.visto && !a.nuevo_dispositivo && <Insignia tono="exito">Normal</Insignia>}
                            </span>
                          </td>
                        </>
                      }
                      detalle={<tr className={tabla.filaDetalle}><td colSpan={4} className="py-2.5 pl-10 pr-4">{a.sistema} · {a.navegador} · IP <span className="cifra">{a.ip ?? "sin dato"}</span></td></tr>}
                    />
                  );
                })}
          />
        )}
      </Tarjeta>
    </div>
  );
}
