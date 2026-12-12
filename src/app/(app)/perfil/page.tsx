import type { Metadata } from "next";
import { History, KeyRound, Laptop, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import { EncabezadoPagina, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAccesos, leerEstadoClave } from "@/lib/cache";
import { exigirModulo, NOMBRE_ROL } from "@/lib/sesion";
import { cx, fechaHora, iniciales } from "@/lib/utils";
import { FormularioClave } from "./formulario-clave";
import { FormularioCorreccion } from "./formulario-correccion";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function PaginaPerfil() {
  const perfil = await exigirModulo("perfil");
  // Gerencia lee los ingresos de todos: aquí solo se muestran los propios
  const [todos, clave] = await Promise.all([leerAccesos(40), leerEstadoClave()]);
  const accesos = todos.filter((a) => a.usuario_id === perfil.id).slice(0, 6);

  const datos = [
    { t: "Nombre", v: perfil.nombre },
    { t: "Cargo", v: perfil.cargo },
    { t: "Área", v: NOMBRE_ROL[perfil.rol] },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <EncabezadoPagina titulo="Mi perfil" descripcion="Sus datos, la contraseña con la que entra y la clave con la que autoriza correcciones." />

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-2">
          <Tarjeta>
            <div className="flex items-center gap-4 border-b border-borde p-5">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#2b4a75] text-lg font-semibold text-white">
                {iniciales(perfil.nombre)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-tinta">{perfil.nombre}</p>
                <p className="truncate text-sm text-tinta-3">{perfil.cargo}</p>
              </div>
            </div>
            <dl className="divide-y divide-borde">
              {datos.map((d) => (
                <div key={d.t} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                  <dt className="flex items-center gap-2 text-tinta-3"><UserRound className="size-4" aria-hidden />{d.t}</dt>
                  <dd className="text-right font-medium text-tinta">{d.v}</dd>
                </div>
              ))}
            </dl>
          </Tarjeta>

          <Tarjeta>
            <TituloTarjeta titulo="Sus últimos ingresos" descripcion="Si ve uno que no reconoce, cambie su contraseña." icono={History} />
            {accesos.length ? (
              <ul className="divide-y divide-borde">
                {accesos.map((a) => {
                  const Icono = a.dispositivo?.toLowerCase().includes("celular") ? Smartphone : Laptop;
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <Icono className="size-4 shrink-0 text-tinta-3" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-tinta">{[a.dispositivo, a.sistema, a.navegador].filter(Boolean).join(" · ") || "Equipo"}</p>
                        <p className="text-xs text-tinta-3">{fechaHora(a.fecha)}</p>
                      </div>
                      {a.nuevo_dispositivo && (
                        <span className={cx("shrink-0 rounded-full bg-aviso-suave px-2 py-0.5 text-xs font-medium text-aviso")}>Equipo nuevo</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-tinta-3">Aún no hay ingresos registrados.</p>
            )}
          </Tarjeta>
        </div>

        <div className="space-y-5 lg:col-span-3">
        <Tarjeta>
          <TituloTarjeta
            titulo="Clave de corrección"
            descripcion={perfil.rol === "gerente" ? "Se pide para cambiar la configuración." : "Se pide cada vez que corrige o anula una fila ya registrada. Gerencia recibe un aviso de cada cambio."}
            icono={KeyRound}
          />
          <FormularioCorreccion inicial={clave?.por_defecto ?? false} />
        </Tarjeta>
        <Tarjeta>
          <TituloTarjeta
            titulo="Cambiar contraseña"
            descripcion="Viaja cifrada y se guarda protegida: nadie, ni gerencia ni el sistema, puede ver su contraseña."
            icono={ShieldCheck}
          />
          <FormularioClave />
        </Tarjeta>
        </div>
      </div>
    </div>
  );
}
