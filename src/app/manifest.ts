import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Las Flores · Gestión financiera",
    short_name: "Las Flores",
    description: "Flujos de caja, estado de resultados e indicadores de Corporación Las Flores.",
    start_url: "/panel",
    display: "standalone",
    background_color: "#0d1b2e",
    theme_color: "#0d1b2e",
    lang: "es",
    icons: [
      { src: "/app/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app/icono-mascara-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
