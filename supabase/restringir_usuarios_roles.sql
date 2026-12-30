-- Impide que un usuario se cambie su propio rol, módulos o identidad. Correr SOLO después de
-- desplegar en producción las rutas PATCH /api/usuarios y PATCH /api/roles: la versión anterior
-- de Configuración escribía estas tablas desde el navegador y dejaría de guardar.
--
-- Las rutas usan la clave de servidor (service_role), que no pasa por estas políticas.
-- Nadie pierde lectura con sesión: otras apps (FlutterFlow, visor) leen "Usuarios".
--
-- Antes de correrlo, confirmar qué columnas de "Usuarios" escriben las otras apps. Con esto, desde
-- el navegador cada quien solo puede cambiar display_name, url_foto y debe_actualizar de SU fila.
-- Si otra app necesita más columnas propias, agregarlas al GRANT. Nunca agregar: rol,
-- acceso_a_modulos, "Rol_Visor", user_id, correo (dan permisos o identidad).

BEGIN;

-- Usuarios: antes, cualquier usuario con sesión podía actualizar cualquier fila y columna.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."Usuarios" FROM anon, authenticated;
GRANT UPDATE (display_name, url_foto, debe_actualizar) ON public."Usuarios" TO authenticated;

DROP POLICY IF EXISTS "Actualizar fila usuarios autenticados" ON public."Usuarios";
DROP POLICY IF EXISTS "Actualizar mi propio perfil" ON public."Usuarios";
CREATE POLICY "Actualizar mi propio perfil" ON public."Usuarios"
    FOR UPDATE TO authenticated
    USING (user_id = (SELECT auth.uid()))
    WITH CHECK (user_id = (SELECT auth.uid()));

-- Roles: antes, cualquiera (incluso sin sesión) podía leer, crear, cambiar y borrar. Cambiar
-- modulos_defecto se copia a todos los usuarios del rol (trigger tr_sync_role_permissions).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public."Roles" FROM anon, authenticated;

DROP POLICY IF EXISTS "Policy with security definer functions" ON public."Roles";
DROP POLICY IF EXISTS "Leer roles con sesion" ON public."Roles";
CREATE POLICY "Leer roles con sesion" ON public."Roles"
    FOR SELECT TO authenticated
    USING (true);

COMMIT;

-- Para revisar después de correrlo:
-- SELECT tablename, policyname, cmd, roles, qual, with_check FROM pg_policies
--  WHERE schemaname = 'public' AND tablename IN ('Usuarios', 'Roles');
-- SELECT has_column_privilege('authenticated', 'public."Usuarios"', 'rol', 'UPDATE');  -- false

-- Para deshacer (vuelve a abrir el hueco; solo si otra app dejara de funcionar):
-- BEGIN;
-- GRANT INSERT, UPDATE, DELETE, TRUNCATE ON public."Usuarios", public."Roles" TO anon, authenticated;
-- DROP POLICY IF EXISTS "Actualizar mi propio perfil" ON public."Usuarios";
-- CREATE POLICY "Actualizar fila usuarios autenticados" ON public."Usuarios" FOR UPDATE TO authenticated USING (true);
-- DROP POLICY IF EXISTS "Leer roles con sesion" ON public."Roles";
-- CREATE POLICY "Policy with security definer functions" ON public."Roles" FOR ALL TO public USING (true);
-- COMMIT;
