import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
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
