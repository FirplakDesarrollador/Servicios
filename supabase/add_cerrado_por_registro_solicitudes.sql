-- ==============================================================================
-- QUIÉN CIERRA CADA RADICADO (registro_solicitudes.cerrado_por_id)
-- ==============================================================================
-- Hasta hoy los cierres se le contaban al Asesor MAC asignado (o a quien creó el
-- radicado). Aura (servicioalcliente@firplak.com) cierra radicados asignados a
-- otros agentes, así que sus cierres no se veían.
--
-- cerrado_por_id = el usuario que registró el cierre (botón Cerrar o la Fecha de
-- Verificación en Clasificación). Se usa solo para la productividad del agente
-- (cerrados del día), igual que fecha_cierre. Los radicados cerrados antes de
-- este cambio quedan en NULL y se siguen contando al agente asignado.
-- ==============================================================================

ALTER TABLE registro_solicitudes
    ADD COLUMN IF NOT EXISTS cerrado_por_id bigint REFERENCES "Usuarios"(id);

-- El usuario de servicioalcliente@firplak.com es Aura.
UPDATE "Usuarios" SET nombres = 'Aura', apellidos = ''
WHERE correo = 'servicioalcliente@firplak.com';
