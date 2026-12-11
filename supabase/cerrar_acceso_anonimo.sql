-- Cierra el acceso sin sesión (rol anon, la clave pública del navegador) a tablas
-- internas. Correr SOLO después de desplegar el cambio que pasa las rutas de
-- WhatsApp (/api/whatsapp/*) a la clave de servidor (getSupabaseAdmin).
--
-- No toca Servicios: la consulta de estado del cliente (/consultar-estado) lee la
-- vista query_servicios_info_cliente, que es security_invoker y necesita esa lectura.

-- WhatsApp: el webhook y los envíos ya escriben con la clave de servidor; la hoja
-- de WhatsApp usa la sesión del agente (authenticated).
DROP POLICY IF EXISTS "Enable insert for anon" ON public.whatsapp_chats;
DROP POLICY IF EXISTS "Enable select for anon" ON public.whatsapp_chats;
DROP POLICY IF EXISTS "Enable update for anon" ON public.whatsapp_chats;
DROP POLICY IF EXISTS "Enable insert for anon" ON public.whatsapp_messages;
DROP POLICY IF EXISTS "Enable select for anon" ON public.whatsapp_messages;
DROP POLICY IF EXISTS "Enable update for anon" ON public.whatsapp_messages;

-- Usuarios: quitaba todo (leer, crear, cambiar, borrar) a cualquiera sin sesión.
-- Las funciones SECURITY DEFINER no necesitan esta política (corren como dueño).
DROP POLICY IF EXISTS "Policy with security definer functions" ON public."Usuarios";

-- Consumidores: la política de actualizar estaba abierta a "public" (incluye anon).
ALTER POLICY "Update for auth users" ON public."Consumidores" TO authenticated;

-- Para deshacer (si otra app dejara de funcionar):
-- CREATE POLICY "Policy with security definer functions" ON public."Usuarios" FOR ALL TO anon, authenticated USING (true);
-- CREATE POLICY "Enable select for anon" ON public.whatsapp_chats FOR SELECT TO anon USING (true);
-- CREATE POLICY "Enable insert for anon" ON public.whatsapp_chats FOR INSERT TO anon WITH CHECK (true);
-- CREATE POLICY "Enable update for anon" ON public.whatsapp_chats FOR UPDATE TO anon USING (true);
-- CREATE POLICY "Enable select for anon" ON public.whatsapp_messages FOR SELECT TO anon USING (true);
-- CREATE POLICY "Enable insert for anon" ON public.whatsapp_messages FOR INSERT TO anon WITH CHECK (true);
-- CREATE POLICY "Enable update for anon" ON public.whatsapp_messages FOR UPDATE TO anon USING (true);
-- ALTER POLICY "Update for auth users" ON public."Consumidores" TO public;
