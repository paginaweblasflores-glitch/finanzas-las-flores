import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Las pantallas del menú se precargan completas (datos incluidos) al abrir la página:
    // el clic muestra la pantalla al instante. Lo precargado vale 60 s; lo visitado, 30 s.
    // Guardar, anular o cambiar de negocio (acciones del servidor) borra esta memoria del navegador.
    staleTimes: { dynamic: 30, static: 60 },
    // Sin esqueleto al navegar: cada pantalla espera a estar completa (la anterior se queda y arriba
    // corre una línea de carga). Next.js solo revisa la «navegación instantánea» donde se pida con `instant`.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
