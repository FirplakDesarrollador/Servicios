-- ==============================================================================
-- NOTIFICACIONES: tabla + triggers que las generan
-- ==============================================================================
-- Las crea la base de datos, no las pantallas: así avisa cualquier cambio, venga de
-- la web o de la app de los técnicos.
--
-- Quién recibe qué:
--   * Agente MAC:  los servicios y radicados donde es el asesor MAC asignado.
--   * Coordinador: los servicios de su zona (Servicios.coordinador_id).
--   * Comercial:   solo los servicios que él subió (Servicios.comercial_id).
--   * Quien crea o cierra: la confirmación de que quedó hecho.
--   * Nadie recibe aviso de los demás cambios que hace él mismo.
--
-- Si una notificación falla, el guardado del servicio o radicado NO se afecta.
--
-- Ejecutar una sola vez en Supabase → SQL Editor. Es idempotente (se puede repetir).
-- Para apagarlas, ver el final del archivo.
-- ==============================================================================

BEGIN;

-- 1. Tabla ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notificaciones (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_at    timestamptz NOT NULL DEFAULT now(),
    destinatario  uuid NOT NULL REFERENCES auth.users (id) ON UPDATE CASCADE ON DELETE CASCADE,
    tipo          text NOT NULL,
    titulo        text NOT NULL,
    mensaje       text NOT NULL DEFAULT '',
    modulo        text NOT NULL CHECK (modulo IN ('servicio', 'radicado')),
    referencia_id bigint,              -- id del servicio o radicado; NULL si se eliminó
    consecutivo   text,
    actor_id      bigint,              -- Usuarios.id de quien hizo el cambio
    leida_at      timestamptz
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_destinatario ON public.notificaciones (destinatario, id DESC);
CREATE INDEX IF NOT EXISTS idx_notificaciones_sin_leer ON public.notificaciones (destinatario) WHERE leida_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notificaciones_referencia ON public.notificaciones (modulo, referencia_id, created_at DESC);

-- 2. Seguridad: cada quien ve solo las suyas y solo puede marcarlas como leídas ----
ALTER TABLE public.notificaciones ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notificaciones FROM anon, authenticated;
GRANT SELECT ON public.notificaciones TO authenticated;
GRANT UPDATE (leida_at) ON public.notificaciones TO authenticated;

DROP POLICY IF EXISTS "notificaciones lectura propia" ON public.notificaciones;
CREATE POLICY "notificaciones lectura propia" ON public.notificaciones
    FOR SELECT TO authenticated USING (destinatario = (SELECT auth.uid()));

DROP POLICY IF EXISTS "notificaciones marcar leida" ON public.notificaciones;
CREATE POLICY "notificaciones marcar leida" ON public.notificaciones
    FOR UPDATE TO authenticated
    USING (destinatario = (SELECT auth.uid()))
    WITH CHECK (destinatario = (SELECT auth.uid()));

-- 3. Funciones de apoyo ------------------------------------------------------------

-- Usuario que hace el cambio: el de la sesión; si no hay sesión, el que indique la fila
CREATE OR REPLACE FUNCTION public.notif_actor(p_respaldo bigint DEFAULT NULL)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT COALESCE((SELECT id FROM "Usuarios" WHERE user_id = auth.uid()), p_respaldo);
$$;

CREATE OR REPLACE FUNCTION public.notif_nombre(p_usuario bigint)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT COALESCE((SELECT NULLIF(btrim(display_name), '') FROM "Usuarios" WHERE id = p_usuario), 'El sistema');
$$;

-- A quiénes les interesa un servicio, sin quien hizo el cambio. Quien lo subió cuenta solo si
-- no es MAC ni coordinador de servicio o técnico: ellos siguen lo asignado o su zona, no lo que suben.
CREATE OR REPLACE FUNCTION public.notif_interesados(p_asesor_mac bigint, p_coordinador bigint, p_comercial bigint, p_actor bigint)
RETURNS bigint[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT COALESCE(array_agg(id), '{}') FROM "Usuarios"
    WHERE id IS DISTINCT FROM p_actor
      AND (id IN (p_asesor_mac, p_coordinador)
           OR (id = p_comercial AND COALESCE(rol::text, '') NOT IN ('mac', 'coordinador_servicio', 'coordinador_tecnico')));
$$;

-- Crea la notificación para cada destinatario con usuario de acceso, sin repetir
CREATE OR REPLACE FUNCTION public.notif_enviar(
    p_destinatarios bigint[], p_tipo text, p_titulo text, p_mensaje text,
    p_modulo text, p_referencia bigint, p_consecutivo text, p_actor bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    INSERT INTO notificaciones (destinatario, tipo, titulo, mensaje, modulo, referencia_id, consecutivo, actor_id)
    SELECT u.user_id, p_tipo, p_titulo, COALESCE(p_mensaje, ''), p_modulo, p_referencia, p_consecutivo, p_actor
    FROM "Usuarios" u
    WHERE u.id = ANY (p_destinatarios) AND u.user_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.notif_recorte(p_texto text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN length(t) > 160 THEN left(t, 157) || '...' ELSE t END
    FROM (SELECT btrim(regexp_replace(COALESCE(p_texto, ''), '\s+', ' ', 'g')) AS t) x;
$$;

-- Valor de un campo como lo lee una persona (nombres en vez de ids, Sí/No, sin guiones bajos)
CREATE OR REPLACE FUNCTION public.notif_valor(p_campo text, p_valor text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := p_valor;
BEGIN
    IF COALESCE(btrim(v), '') = '' THEN RETURN 'sin dato'; END IF;
    IF p_campo IN ('asesor_mac_id', 'coordinador_id', 'comercial_id', 'vendedor_id') THEN
        SELECT btrim(display_name) INTO v FROM "Usuarios" WHERE id = p_valor::bigint;
    ELSIF p_campo IN ('ubicacion_id', 'cliente_id') THEN
        SELECT btrim(nombre) INTO v FROM "Ubicaciones" WHERE id = p_valor::bigint;
    ELSIF p_campo IN ('consumidor_id', 'cliente_final_id') THEN
        SELECT btrim(contacto) INTO v FROM "Consumidores" WHERE id = p_valor::bigint;
    ELSIF p_campo IN ('tipo_de_servicio', 'canal_de_venta', 'canal_venta', 'actividad_mac') THEN
        v := replace(p_valor, '_', ' ');
    ELSIF p_valor IN ('true', 'false') THEN
        v := CASE p_valor WHEN 'true' THEN 'Sí' ELSE 'No' END;
    END IF;
    RETURN COALESCE(notif_recorte(v), 'sin dato');
END;
$$;

-- "Etiqueta: antes → ahora" de cada campo que cambió. NULL si no cambió ninguno.
CREATE OR REPLACE FUNCTION public.notif_cambios(p_antes jsonb, p_ahora jsonb, p_campos text[][])
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_res text[] := '{}'; i int; v_campo text;
BEGIN
    FOR i IN 1 .. array_length(p_campos, 1) LOOP
        v_campo := p_campos[i][1];
        IF COALESCE(p_antes ->> v_campo, '') <> COALESCE(p_ahora ->> v_campo, '') THEN
            v_res := v_res || format('%s: %s → %s', p_campos[i][2],
                notif_valor(v_campo, p_antes ->> v_campo), notif_valor(v_campo, p_ahora ->> v_campo));
        END IF;
    END LOOP;
    RETURN NULLIF(array_to_string(v_res, '. '), '');
END;
$$;

-- 4. Servicios -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notif_servicios()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor   bigint;
    v_quien   text;
    v_dest    bigint[];
    v_avisado bigint[] := '{}';
    v_texto   text;
    v_aprob   text;
    v_campo   text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := notif_actor();
        v_quien := notif_nombre(v_actor);
        v_texto := 'Tipo: ' || notif_valor('tipo_de_servicio', NEW.tipo_de_servicio::text);

        PERFORM notif_enviar(ARRAY[v_actor], 'servicio_creado',
            format('Creaste el servicio %s exitosamente', NEW.consecutivo), v_texto,
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        IF NEW.asesor_mac_id IS DISTINCT FROM v_actor THEN
            PERFORM notif_enviar(ARRAY[NEW.asesor_mac_id], 'servicio_asignado',
                format('%s te asignó el servicio nuevo %s', v_quien, NEW.consecutivo), v_texto,
                'servicio', NEW.id, NEW.consecutivo, v_actor);
        END IF;
        IF NEW.coordinador_id IS DISTINCT FROM v_actor AND NEW.coordinador_id IS DISTINCT FROM NEW.asesor_mac_id THEN
            PERFORM notif_enviar(ARRAY[NEW.coordinador_id], 'servicio_nuevo_zona',
                format('%s subió el servicio %s en tu zona', v_quien, NEW.consecutivo), v_texto,
                'servicio', NEW.id, NEW.consecutivo, v_actor);
        END IF;
        PERFORM notif_enviar(notif_interesados(NULL, NULL, NEW.comercial_id, v_actor), 'servicio_nuevo',
            format('%s creó el servicio %s a tu nombre', v_quien, NEW.consecutivo), v_texto,
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    IF TG_OP = 'DELETE' THEN
        v_actor := notif_actor();
        PERFORM notif_enviar(notif_interesados(OLD.asesor_mac_id, OLD.coordinador_id, OLD.comercial_id, v_actor), 'servicio_eliminado',
            format('%s eliminó el servicio %s', notif_nombre(v_actor), OLD.consecutivo), '',
            'servicio', NULL, OLD.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    v_actor := notif_actor(CASE WHEN OLD.estado AND NOT NEW.estado THEN NEW.cerrado_por END);
    v_quien := notif_nombre(v_actor);

    -- Asignación o traslado
    IF NEW.asesor_mac_id IS DISTINCT FROM OLD.asesor_mac_id THEN
        PERFORM notif_enviar(array_remove(ARRAY[NEW.asesor_mac_id], v_actor), 'servicio_asignado',
            format('%s te asignó el servicio %s', v_quien, NEW.consecutivo), '',
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        PERFORM notif_enviar(array_remove(ARRAY[OLD.asesor_mac_id], v_actor), 'servicio_reasignado',
            format('%s reasignó el servicio %s', v_quien, NEW.consecutivo),
            'Ahora lo tiene: ' || notif_valor('asesor_mac_id', NEW.asesor_mac_id::text),
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        v_avisado := v_avisado || NEW.asesor_mac_id || OLD.asesor_mac_id;
    END IF;
    IF NEW.coordinador_id IS DISTINCT FROM OLD.coordinador_id THEN
        PERFORM notif_enviar(array_remove(ARRAY[NEW.coordinador_id], v_actor), 'servicio_nuevo_zona',
            format('%s pasó el servicio %s a tu zona', v_quien, NEW.consecutivo), '',
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        PERFORM notif_enviar(array_remove(ARRAY[OLD.coordinador_id], v_actor), 'servicio_reasignado',
            format('%s pasó el servicio %s a otro coordinador', v_quien, NEW.consecutivo),
            'Ahora lo tiene: ' || notif_valor('coordinador_id', NEW.coordinador_id::text),
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        v_avisado := v_avisado || NEW.coordinador_id || OLD.coordinador_id;
    END IF;

    v_dest := notif_interesados(NEW.asesor_mac_id, NEW.coordinador_id, NEW.comercial_id, v_actor);

    -- Cierre y reapertura
    IF OLD.estado AND NOT NEW.estado THEN
        PERFORM notif_enviar(ARRAY[v_actor], 'servicio_cerrado',
            format('Cerraste el servicio %s exitosamente', NEW.consecutivo), notif_recorte(NEW.razon_cierre),
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        PERFORM notif_enviar(v_dest, 'servicio_cerrado',
            format('%s cerró el servicio %s', v_quien, NEW.consecutivo), notif_recorte(NEW.razon_cierre),
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    ELSIF NOT OLD.estado AND NEW.estado THEN
        PERFORM notif_enviar(v_dest, 'servicio_reabierto',
            format('%s reabrió el servicio %s', v_quien, NEW.consecutivo), '',
            'servicio', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    -- Aprobaciones
    FOREACH v_campo IN ARRAY ARRAY['director', 'logistica', 'mac'] LOOP
        v_aprob := to_jsonb(NEW) -> ('aprobacion_' || v_campo) ->> 'estado';
        IF v_aprob IS DISTINCT FROM (to_jsonb(OLD) -> ('aprobacion_' || v_campo) ->> 'estado') THEN
            PERFORM notif_enviar(v_dest, 'servicio_aprobacion',
                format('Aprobación de %s: %s', CASE v_campo WHEN 'logistica' THEN 'logística' WHEN 'mac' THEN 'MAC' ELSE v_campo END,
                    COALESCE(replace(v_aprob, '_', ' '), 'sin dato')),
                format('Servicio %s. Por %s', NEW.consecutivo, v_quien),
                'servicio', NEW.id, NEW.consecutivo, v_actor);
        END IF;
    END LOOP;

    -- Cualquier otro dato del servicio
    v_texto := notif_cambios(to_jsonb(OLD), to_jsonb(NEW), ARRAY[
        ['consecutivo', 'Consecutivo'], ['asesor_mac_id', 'Asesor MAC'], ['coordinador_id', 'Coordinador'],
        ['tipo_de_servicio', 'Tipo de servicio'], ['numero_de_pedido', 'Pedido'], ['orden_de_venta', 'Orden de venta'],
        ['consecutivo_sap', 'Consecutivo SAP'], ['canal_de_venta', 'Canal'], ['facturado', 'Facturado'],
        ['ubicacion_id', 'Distribuidor u obra'], ['consumidor_id', 'Cliente final'], ['direccion_cliente_id', 'Dirección (código)'],
        ['comercial_id', 'Asesor comercial'], ['aplica_tecnico', 'Aplica técnico'], ['pedido_digitado', 'Pedido digitado'],
        ['decision_cliente', 'Decisión del cliente'], ['actividad_mac', 'Actividad MAC'],
        ['grupo_producto', 'Grupo de producto'], ['medidas', 'Medidas']]);
    IF v_texto IS NOT NULL THEN
        SELECT array_agg(d) INTO v_dest FROM unnest(v_dest) d WHERE d IS NOT NULL AND array_position(v_avisado, d) IS NULL;
        PERFORM notif_enviar(v_dest, 'servicio_modificado',
            format('%s modificó el servicio %s', v_quien, NEW.consecutivo), v_texto,
            'servicio', NEW.id, NEW.consecutivo, v_actor);
    END IF;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_servicios: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_servicios ON public."Servicios";
CREATE TRIGGER trg_notif_servicios AFTER INSERT OR UPDATE OR DELETE ON public."Servicios"
    FOR EACH ROW EXECUTE FUNCTION public.notif_servicios();

-- 5. Agenda (visitas del servicio) ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.notif_visitas()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    s        record;
    v_actor  bigint;
    v_tipo   text;
    v_accion text;
    v_agenda text;
BEGIN
    SELECT id, consecutivo, asesor_mac_id, coordinador_id, comercial_id INTO s FROM "Servicios" WHERE id = NEW.servicio_id;
    IF NOT FOUND THEN RETURN NULL; END IF; -- visita personal, sin servicio

    -- La hora de la visita se guarda en hora local, no hay que convertirla
    v_agenda := concat_ws('. ',
        CASE WHEN NEW.fecha_hora_inicio IS NULL THEN 'Sin fecha definida'
             ELSE 'Fecha: ' || to_char(NEW.fecha_hora_inicio, 'DD/MM/YYYY HH24:MI') END,
        CASE WHEN NEW.tecnico_id IS NOT NULL THEN 'Técnico: ' || notif_nombre(NEW.tecnico_id) END);

    IF TG_OP = 'INSERT' THEN
        IF NEW.estado IS NOT TRUE THEN RETURN NULL; END IF;
        v_tipo := 'visita_agendada';
        v_accion := CASE WHEN NEW.fecha_hora_inicio IS NULL THEN 'preagendó' ELSE 'agendó' END;
    ELSIF OLD.estado AND NOT NEW.estado THEN
        IF NEW.reagendado THEN
            v_tipo := 'visita_cancelada'; v_accion := 'canceló la visita de';
        ELSIF NEW.entrega_parcial THEN
            v_tipo := 'visita_terminada'; v_accion := 'terminó con pendientes la visita de';
        ELSIF NEW.fecha_hora_fin_real IS NOT NULL THEN
            v_tipo := 'visita_terminada'; v_accion := 'terminó la visita de';
        ELSE
            v_tipo := 'visita_cancelada'; v_accion := 'retiró la visita de';
        END IF;
    ELSIF NEW.ocurriendo AND OLD.ocurriendo IS NOT TRUE THEN
        v_tipo := 'visita_iniciada'; v_accion := 'inició la visita de';
    ELSIF NEW.estado AND (NEW.fecha_hora_inicio, NEW.tecnico_id) IS DISTINCT FROM (OLD.fecha_hora_inicio, OLD.tecnico_id) THEN
        v_tipo := 'visita_agendada'; v_accion := 'cambió la agenda de';
    ELSE
        RETURN NULL;
    END IF;

    v_actor := notif_actor(NEW.modified_by);
    PERFORM notif_enviar(notif_interesados(s.asesor_mac_id, s.coordinador_id, s.comercial_id, v_actor), v_tipo,
        replace(format('%s %s el servicio %s', notif_nombre(v_actor), v_accion, s.consecutivo), ' de el ', ' del '), v_agenda,
        'servicio', s.id, s.consecutivo, v_actor);
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_visitas: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_visitas ON public."Visitas";
CREATE TRIGGER trg_notif_visitas AFTER INSERT OR UPDATE ON public."Visitas"
    FOR EACH ROW EXECUTE FUNCTION public.notif_visitas();

-- 6. Observaciones del servicio ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notif_comentarios()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    s        record;
    v_actor  bigint;
    v_accion text;
BEGIN
    IF NEW.tipo::text = 'solicitud_servicio' THEN RETURN NULL; END IF; -- ya avisó "servicio nuevo"
    SELECT id, consecutivo, asesor_mac_id, coordinador_id, comercial_id, estado, razon_cierre INTO s
        FROM "Servicios" WHERE id = NEW.servicio_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF NOT s.estado AND s.razon_cierre = NEW.contenido THEN RETURN NULL; END IF; -- ya avisó el cierre

    v_actor := notif_actor(NEW.usuario_id);

    -- El motivo completa el aviso de cancelación en vez de crear otro
    IF NEW.tipo::text = 'motivo_cancelacion_visita' THEN
        UPDATE notificaciones SET mensaje = 'Motivo: ' || notif_recorte(NEW.contenido) || '. ' || mensaje
        WHERE tipo = 'visita_cancelada' AND modulo = 'servicio' AND referencia_id = s.id
          AND actor_id IS NOT DISTINCT FROM v_actor AND created_at > now() - interval '5 minutes'
          AND mensaje NOT LIKE 'Motivo:%';
        IF FOUND THEN RETURN NULL; END IF;
    END IF;

    v_accion := CASE NEW.tipo::text
        WHEN 'motivo_cancelacion_visita' THEN 'registró un motivo de cancelación en'
        WHEN 'diagnostico_servicio' THEN 'registró el diagnóstico de'
        WHEN 'trabajo_realizado_servicio' THEN 'registró el trabajo realizado en'
        ELSE 'comentó en' END;
    PERFORM notif_enviar(notif_interesados(s.asesor_mac_id, s.coordinador_id, s.comercial_id, v_actor), 'servicio_comentario',
        replace(format('%s %s el servicio %s', notif_nombre(v_actor), v_accion, s.consecutivo), ' de el ', ' del '), notif_recorte(NEW.contenido),
        'servicio', s.id, s.consecutivo, v_actor);
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_comentarios: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_comentarios ON public."Comentarios";
CREATE TRIGGER trg_notif_comentarios AFTER INSERT ON public."Comentarios"
    FOR EACH ROW EXECUTE FUNCTION public.notif_comentarios();

-- 7. Productos y repuestos del servicio -----------------------------------------------------
-- Se agregan de a uno: un solo aviso cada 10 minutos por servicio y persona.
CREATE OR REPLACE FUNCTION public.notif_productos()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    s       record;
    v_actor bigint;
BEGIN
    SELECT id, consecutivo, asesor_mac_id, coordinador_id, comercial_id, created_at INTO s
        FROM "Servicios" WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.servicio_id ELSE NEW.servicio_id END;
    -- Los productos con los que nace el servicio no son un cambio
    IF NOT FOUND OR s.created_at > now() - interval '5 minutes' THEN RETURN NULL; END IF;

    v_actor := notif_actor();
    IF EXISTS (SELECT 1 FROM notificaciones WHERE modulo = 'servicio' AND referencia_id = s.id
               AND tipo = 'servicio_productos' AND actor_id IS NOT DISTINCT FROM v_actor
               AND created_at > now() - interval '10 minutes') THEN
        RETURN NULL;
    END IF;
    PERFORM notif_enviar(notif_interesados(s.asesor_mac_id, s.coordinador_id, s.comercial_id, v_actor), 'servicio_productos',
        format('%s cambió los productos o repuestos del servicio %s', notif_nombre(v_actor), s.consecutivo), '',
        'servicio', s.id, s.consecutivo, v_actor);
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_productos: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_productos ON public.productos_servicios;
CREATE TRIGGER trg_notif_productos AFTER INSERT OR DELETE OR UPDATE OF cantidad ON public.productos_servicios
    FOR EACH ROW EXECUTE FUNCTION public.notif_productos();

DROP TRIGGER IF EXISTS trg_notif_repuestos ON public."Repuestos_Servicios";
CREATE TRIGGER trg_notif_repuestos AFTER INSERT OR DELETE OR UPDATE OF cantidad ON public."Repuestos_Servicios"
    FOR EACH ROW EXECUTE FUNCTION public.notif_productos();

-- 8. Radicados (Registro de Solicitudes) -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notif_radicados()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor bigint;
    v_quien text;
    v_dest  bigint[];
    v_texto text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := notif_actor(NEW.tratado_por_id);
        v_texto := concat_ws('. ', NEW.tipo_solicitud, COALESCE(NULLIF(NEW.cliente_final_nombre, ''), NULLIF(NEW.cliente_nombre, '')));
        PERFORM notif_enviar(ARRAY[v_actor], 'radicado_creado',
            format('Creaste el radicado %s exitosamente', NEW.consecutivo), v_texto,
            'radicado', NEW.id, NEW.consecutivo, v_actor);
        PERFORM notif_enviar(array_remove(ARRAY[NEW.asesor_mac_id], v_actor), 'radicado_asignado',
            format('%s creó el radicado %s y te lo asignó', notif_nombre(v_actor), NEW.consecutivo), v_texto,
            'radicado', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    v_actor := notif_actor(NEW.cerrado_por_id);
    v_quien := notif_nombre(v_actor);
    v_dest := array_remove(ARRAY[NEW.asesor_mac_id], v_actor);

    IF NEW.asesor_mac_id IS DISTINCT FROM OLD.asesor_mac_id THEN
        PERFORM notif_enviar(v_dest, 'radicado_asignado',
            format('%s te asignó el radicado %s', v_quien, NEW.consecutivo), COALESCE(NEW.tipo_solicitud, ''),
            'radicado', NEW.id, NEW.consecutivo, v_actor);
        PERFORM notif_enviar(array_remove(ARRAY[OLD.asesor_mac_id], v_actor), 'radicado_reasignado',
            format('%s reasignó el radicado %s', v_quien, NEW.consecutivo),
            'Ahora lo tiene: ' || notif_valor('asesor_mac_id', NEW.asesor_mac_id::text),
            'radicado', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    IF NEW.estado IS DISTINCT FROM OLD.estado THEN
        IF NEW.estado = 'Cerrado' THEN
            PERFORM notif_enviar(ARRAY[v_actor], 'radicado_cerrado',
                format('Cerraste el radicado %s exitosamente', NEW.consecutivo), '',
                'radicado', NEW.id, NEW.consecutivo, v_actor);
        END IF;
        PERFORM notif_enviar(v_dest, CASE NEW.estado WHEN 'Cerrado' THEN 'radicado_cerrado' ELSE 'radicado_reabierto' END,
            format('%s %s el radicado %s', v_quien, CASE NEW.estado WHEN 'Cerrado' THEN 'cerró' ELSE 'reabrió' END, NEW.consecutivo), '',
            'radicado', NEW.id, NEW.consecutivo, v_actor);
        RETURN NULL;
    END IF;

    v_texto := concat_ws('. ',
        notif_cambios(to_jsonb(OLD), to_jsonb(NEW), ARRAY[
            ['consecutivo', 'Consecutivo'], ['tipo_solicitud', 'Tipo'], ['prioridad', 'Prioridad'],
            ['orden_venta', 'Orden de venta'], ['canal_venta', 'Canal'], ['cliente_nombre', 'Distribuidor'],
            ['cliente_final_nombre', 'Cliente final'], ['direccion_cliente_id', 'Dirección (código)'],
            ['vendedor_id', 'Vendedor'], ['valor_servicio', 'Valor del servicio'], ['valor_flete', 'Valor del flete'],
            ['valor_producto', 'Valor del producto'], ['responsable_atraso', 'Responsable del atraso'],
            ['area_responsable', 'Área responsable'], ['fecha_verificacion', 'Fecha de Verificación'],
            ['servicio_creado_consecutivo', 'Servicio enlazado']]),
        CASE WHEN NEW.productos_compra IS DISTINCT FROM OLD.productos_compra THEN 'Cambiaron los productos de compra' END,
        CASE WHEN NEW.productos_novedad IS DISTINCT FROM OLD.productos_novedad THEN 'Cambiaron los productos con novedad o su clasificación' END);
    IF v_texto <> '' THEN
        PERFORM notif_enviar(v_dest, 'radicado_modificado',
            format('%s modificó el radicado %s', v_quien, NEW.consecutivo), v_texto,
            'radicado', NEW.id, NEW.consecutivo, v_actor);
    END IF;
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_radicados: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_radicados ON public.registro_solicitudes;
CREATE TRIGGER trg_notif_radicados AFTER INSERT OR UPDATE ON public.registro_solicitudes
    FOR EACH ROW EXECUTE FUNCTION public.notif_radicados();

CREATE OR REPLACE FUNCTION public.notif_comentarios_radicado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    r       record;
    v_actor bigint;
BEGIN
    SELECT id, consecutivo, asesor_mac_id, comentarios INTO r
        FROM registro_solicitudes WHERE consecutivo = NEW.numero_radicado;
    IF NOT FOUND THEN RETURN NULL; END IF;
    -- El comentario con el que nace el radicado ya va en el aviso de creación
    IF NEW.comentario = 'Archivos adjuntos iniciales' OR NEW.comentario = btrim(r.comentarios) THEN RETURN NULL; END IF;

    v_actor := notif_actor(NEW.autor);
    PERFORM notif_enviar(array_remove(ARRAY[r.asesor_mac_id], v_actor), 'radicado_comentario',
        format('%s comentó en el radicado %s', notif_nombre(v_actor), r.consecutivo), notif_recorte(NEW.comentario),
        'radicado', r.id, r.consecutivo, v_actor);
    RETURN NULL;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notif_comentarios_radicado: %', SQLERRM;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notif_comentarios_radicado ON public."Comentarios_RegistroMAC";
CREATE TRIGGER trg_notif_comentarios_radicado AFTER INSERT ON public."Comentarios_RegistroMAC"
    FOR EACH ROW EXECUTE FUNCTION public.notif_comentarios_radicado();

-- 9. Nadie puede llamar estas funciones desde la app (inventar avisos); solo los triggers ----------
REVOKE EXECUTE ON FUNCTION
    public.notif_actor(bigint), public.notif_nombre(bigint), public.notif_interesados(bigint, bigint, bigint, bigint), public.notif_recorte(text),
    public.notif_enviar(bigint[], text, text, text, text, bigint, text, bigint),
    public.notif_valor(text, text), public.notif_cambios(jsonb, jsonb, text[]),
    public.notif_servicios(), public.notif_visitas(), public.notif_comentarios(),
    public.notif_productos(), public.notif_radicados(), public.notif_comentarios_radicado()
    FROM PUBLIC, anon, authenticated;

-- 10. Tiempo real: la campana se actualiza sin recargar -------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notificaciones') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notificaciones;
    END IF;
END $$;

COMMIT;

-- Para apagarlas sin borrar lo guardado:
-- DROP TRIGGER trg_notif_servicios ON public."Servicios";
-- DROP TRIGGER trg_notif_visitas ON public."Visitas";
-- DROP TRIGGER trg_notif_comentarios ON public."Comentarios";
-- DROP TRIGGER trg_notif_productos ON public.productos_servicios;
-- DROP TRIGGER trg_notif_repuestos ON public."Repuestos_Servicios";
-- DROP TRIGGER trg_notif_radicados ON public.registro_solicitudes;
-- DROP TRIGGER trg_notif_comentarios_radicado ON public."Comentarios_RegistroMAC";
