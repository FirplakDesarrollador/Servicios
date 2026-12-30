-- Tabla histórica de conexión a SAP. La aplicación ya no la lee.
-- URL, usuario, contraseña y CompanyDB salen de variables de entorno
-- (SAP_BASE_URL, SAP_USERNAME, SAP_PASSWORD, SAP_COMPANY_DB).
-- No insertar credenciales en este archivo.

create table if not exists public.sap_conexion (
  id integer primary key default 1 check (id = 1),
  base_url text not null,
  company_db text not null,
  usuario text not null,
  clave text not null,
  updated_at timestamptz not null default now()
);

alter table public.sap_conexion enable row level security;
revoke all on public.sap_conexion from anon, authenticated;
