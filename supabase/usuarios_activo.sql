-- Marca qué perfiles están activos (botón INACTIVAR de Gestión de Usuarios).
-- Correr ANTES de desplegar la versión que lo usa: esa versión lee la columna y sin ella fallan
-- las listas de asesores y los permisos de Configuración. La versión anterior no se afecta.
--
-- Todos los perfiles actuales quedan activos. Desde el navegador nadie puede cambiarla: el permiso
-- de escritura es por columnas (ver restringir_usuarios_roles.sql). Solo la cambia el servidor.
--
-- Para deshacer (después de volver a la versión anterior de la app):
--   ALTER TABLE public."Usuarios" DROP COLUMN activo;

ALTER TABLE public."Usuarios" ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;
NOTIFY pgrst, 'reload schema';
