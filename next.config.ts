import path from "path";
import type { NextConfig } from "next";

// Fija la raiz del proyecto a esta carpeta para que Next.js no tome
// un package-lock.json de una carpeta superior (p. ej. al trabajar en un worktree).
const projectRoot = path.resolve(__dirname);

const nextConfig: NextConfig = {
  outputFileTracingRoot: projectRoot,
  // Versión de este build: el navegador la compara con /api/version para recargar tras un despliegue
  env: {
    NEXT_PUBLIC_VERSION_APP: process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "local",
  },
  turbopack: {
    root: projectRoot,
  },
};

export default nextConfig;
