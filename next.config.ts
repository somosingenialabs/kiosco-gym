import type { NextConfig } from "next";

// Las fotos viven en Storage público del propio proyecto de Supabase:
// se permite el host configurado en NEXT_PUBLIC_SUPABASE_URL (y, como respaldo, *.supabase.co)
// solo bajo la ruta pública del bucket de imágenes.
const remotePatterns: NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]> = [
  { protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/public/product-images/**" },
];
try {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
  if (url && !url.hostname.endsWith(".supabase.co")) {
    remotePatterns.push({
      protocol: url.protocol === "http:" ? "http" : "https",
      hostname: url.hostname,
      port: url.port,
      pathname: "/storage/v1/object/public/product-images/**",
    });
  }
} catch {
  /* URL inválida: la valida lib/env en tiempo de ejecución */
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: { remotePatterns },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          // La cámara solo para el propio sitio (el alta de productos la usa); el resto, apagado.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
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
