# FIRPLAK Servicios

Plataforma de servicios postventa, Mesa de Atención al Cliente (MAC), agenda técnica e indicadores de FIRPLAK S.A.
Visión general, módulos, variables de entorno y estructura: ver [README.md](README.md).

- Responder siempre en español.
- Stack: Next.js 16 (App Router) + React 19 + TypeScript estricto + Tailwind v4 + Supabase, con integraciones a SAP Business One (`src/lib/sap*.ts`, `/api/sap/*`) y WhatsApp Cloud API (`/api/whatsapp/*`).
- Alias de imports: `@/*` → `src/*`. Cliente Supabase del navegador en `@/lib/supabase`; el de Service Role (`@/lib/supabaseAdmin`) solo en código de servidor (`src/app/api/**`).

## Comandos

```bash
npm run dev          # servidor de desarrollo (Turbopack) en http://localhost:3000
npx tsc --noEmit     # validar tipos
npm run lint         # ESLint
npm run build        # build de producción (lo que corre Vercel)
```

Antes de dar un cambio por terminado: `npx tsc --noEmit` sin errores. Vercel compila en modo estricto y falla con tipos implícitos.

## Ramas y despliegue

- Se trabaja siempre en la rama `mayerly` y se sube a `origin/mayerly`.
- `main` es producción: cada push a `main` despliega automáticamente en Vercel. Solo fusionar `mayerly` → `main` cuando se pida explícitamente.
- No subir `.env` (está en `.gitignore`).

## Reglas de negocio y de código

@.agents/AGENTS.md

Nota: `fecha_verificacion` es la solución real al cliente (estado, SLA, tiempos); `fecha_cierre` es el día en que el agente registró el cierre y se usa solo para productividad del agente. El `d.fecha_cierre || d.fecha_verificacion` de `DetalleMac.tsx` (cerrados del día por agente) es correcto; no cambiarlo.

Indicadores MAC tiene 7 hojas: General, Detalle, Agentes, Informe (incluye la comparación contra el periodo anterior), QRR, WhatsApp y Ofertas (ingreso de ofertas de venta de SAP, `/api/sap/ofertas-indicadores` + `utils/ofertasMetricas.ts`; el estado confirmada/pendiente sale de `U_Estado_Oferta_Venta`). Conteo de problemas en `utils/conteoProblemas.ts`. Los QRR viven en la tabla `mac_qrr` (+ `mac_qrr_historial`), creada con `supabase/create_mac_qrr.sql`; el periodo por defecto es el año en curso (2026 arranca el 03/07, inicio de la Mesa).

Notificaciones: las crean triggers de la base (`supabase/create_notificaciones.sql`), no las pantallas. Reciben: el agente MAC asignado (servicios y radicados), el coordinador (servicios con su `coordinador_id`), el comercial (solo servicios que subió, `comercial_id`) y quien crea o cierra (confirmación). Si una pantalla nueva guarda un campo que deba avisar, se agrega a la lista de campos del trigger. La app solo las lee en `src/lib/notificaciones.ts`.
