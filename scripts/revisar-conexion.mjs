// Revisa que .env.local apunte bien a Supabase y que el login pueda leer los usuarios.
// Uso: npm run revisar
// No muestra las claves completas: solo el inicio, para comparar.
import { existsSync, readFileSync } from "node:fs";

const ok = (t) => console.log(`  ✔ ${t}`);
const mal = (t, ayuda) => {
  console.log(`  ✘ ${t}`);
  if (ayuda) console.log(`    → ${ayuda}`);
  process.exitCode = 1;
};

console.log("\nRevisión de conexión · Finanzas Las Flores\n");

if (!existsSync(".env.local")) {
  mal("No existe .env.local en la carpeta del proyecto", "Copie .env.example como .env.local (mismo nivel que package.json) y complételo.");
  process.exit();
}
ok(".env.local existe");

// Lectura simple del archivo (igual que Next.js: CLAVE=valor, ignora comentarios)
const vars = {};
for (const linea of readFileSync(".env.local", "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
  const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
}
const url = vars.NEXT_PUBLIC_SUPABASE_URL ?? "";
const llave = vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

if (!url) mal("Falta NEXT_PUBLIC_SUPABASE_URL");
else if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url))
  mal(`NEXT_PUBLIC_SUPABASE_URL no tiene la forma correcta: ${url}`, "Debe ser https://<id-del-proyecto>.supabase.co (Supabase → Project Settings → API → Project URL), no la dirección del panel.");
else ok(`URL: ${url}`);

if (!llave) mal("Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
else if (llave.startsWith("sb_secret_"))
  mal("Puso la clave SECRETA (sb_secret_…)", "Use la clave publicable: sb_publishable_… (Project Settings → API Keys).");
else ok(`Clave: ${llave.slice(0, 18)}… (${llave.length} caracteres)`);

if (process.exitCode) process.exit();

try {
  const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/seg_cargos_login`, {
    method: "POST",
    headers: { apikey: llave, "Content-Type": "application/json" },
    body: "{}",
  });
  const cuerpo = await r.text();
  if (r.status === 401 || r.status === 403) mal(`Supabase rechazó la clave (${r.status})`, "La clave no corresponde a este proyecto o está mal copiada.");
  else if (r.status === 404) mal("La función seg_cargos_login no existe en esta base (404)", "La URL es de otro proyecto de Supabase, o faltan ejecutar los SQL de la carpeta database.");
  else if (!r.ok) mal(`Supabase respondió ${r.status}: ${cuerpo.slice(0, 200)}`);
  else {
    const lista = JSON.parse(cuerpo);
    if (!lista.length) mal("La conexión funciona, pero no hay usuarios activos", "Falta ejecutar database/02_seed.sql en este proyecto.");
    else ok(`Conexión correcta: ${lista.length} usuarios para el login (${lista.map((u) => u.cargo).join(", ")})`);
  }
} catch (e) {
  mal(`No se pudo conectar: ${e.cause?.code ?? e.message}`, "Revise internet, proxy o antivirus, y que la URL esté bien escrita.");
}

if (!process.exitCode) console.log("\nTodo bien. Si el login sigue vacío: detenga el servidor (Ctrl+C), borre la carpeta .next y ejecute npm run dev.\n");
else console.log("\nCorrija lo marcado con ✘, guarde .env.local y reinicie npm run dev.\n");
