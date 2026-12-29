-- Inventario Técnicos: asignaciones de artículos de la bodega MP-07 (SAP) a técnicos.
-- Solo se accede desde las rutas del servidor de Servicios (clave de servicio), que exigen el rol desarrollador.

create table if not exists public.inventario_tecnicos_asignaciones (
  id bigint generated always as identity primary key,
  tecnico_id bigint not null references public."Usuarios"(id) on delete restrict,
  item_code text not null check (length(btrim(item_code)) > 0),
  item_name text,
  unidad text,
  cantidad numeric(14, 4) not null check (cantidad > 0),
  asignado_por bigint references public."Usuarios"(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Devolución: cuando devuelta_en no es nulo la asignación ya no cuenta como activa
  -- y su cantidad vuelve a quedar disponible para asignar.
  devuelta_en timestamptz,
  devuelta_por bigint references public."Usuarios"(id) on delete set null,
  cantidad_devuelta numeric(14, 4) check (cantidad_devuelta is null or cantidad_devuelta >= 0)
);

comment on table public.inventario_tecnicos_asignaciones is
  'Inventario de la bodega MP-07 asignado a técnicos. Una fila devuelta (devuelta_en no nulo) libera su cantidad.';

create index if not exists inventario_tecnicos_asignaciones_item_activas
  on public.inventario_tecnicos_asignaciones (item_code) where devuelta_en is null;
create index if not exists inventario_tecnicos_asignaciones_tecnico_activas
  on public.inventario_tecnicos_asignaciones (tecnico_id) where devuelta_en is null;

alter table public.inventario_tecnicos_asignaciones enable row level security;
-- Sin políticas: anon y authenticated no ven ni escriben nada. El servidor usa la clave de servicio (evade RLS).
revoke all on table public.inventario_tecnicos_asignaciones from public, anon, authenticated;
grant select, insert, update, delete on table public.inventario_tecnicos_asignaciones to service_role;

-- Asigna una cantidad de un artículo a un técnico, de forma atómica.
-- p_stock es la existencia actual (OnHand) del artículo en MP-07 leída en SAP por el servidor.
-- Un bloqueo por artículo evita que dos asignaciones simultáneas superen lo disponible.
create or replace function public.inventario_tecnicos_asignar(
  p_tecnico_id bigint,
  p_item_code text,
  p_item_name text,
  p_unidad text,
  p_cantidad numeric,
  p_stock numeric,
  p_asignado_por bigint
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_asignado numeric;
  v_disponible numeric;
  v_fila public.inventario_tecnicos_asignaciones;
  v_rol text;
begin
  if p_cantidad is null or p_cantidad <= 0 or p_cantidad <> p_cantidad then
    return jsonb_build_object('ok', false, 'codigo', 'CANTIDAD_INVALIDA', 'mensaje', 'La cantidad debe ser mayor que cero');
  end if;
  if p_stock is null or p_item_code is null or length(btrim(p_item_code)) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'DATOS_INVALIDOS', 'mensaje', 'Falta el artículo o su existencia en SAP');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('inventario_tecnicos_asignaciones:' || btrim(p_item_code), 0));

  select lower(u.rol::text) into v_rol
  from public."Usuarios" u
  where u.id = p_tecnico_id and u.activo = true;
  if v_rol is null or position('tecnico' in translate(v_rol, 'áéíóú', 'aeiou')) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'TECNICO_INVALIDO', 'mensaje', 'El técnico no existe, está inactivo o su rol no es de técnico');
  end if;

  select coalesce(sum(a.cantidad), 0) into v_asignado
  from public.inventario_tecnicos_asignaciones a
  where a.item_code = btrim(p_item_code) and a.devuelta_en is null;

  v_disponible := greatest(p_stock, 0) - v_asignado;
  if p_cantidad > v_disponible then
    return jsonb_build_object(
      'ok', false,
      'codigo', 'SIN_DISPONIBLE',
      'mensaje', 'No hay suficiente disponible en la bodega MP-07',
      'stock', p_stock,
      'asignado', v_asignado,
      'disponible', greatest(v_disponible, 0)
    );
  end if;

  insert into public.inventario_tecnicos_asignaciones (tecnico_id, item_code, item_name, unidad, cantidad, asignado_por)
  values (p_tecnico_id, btrim(p_item_code), p_item_name, p_unidad, p_cantidad, p_asignado_por)
  returning * into v_fila;

  return jsonb_build_object(
    'ok', true,
    'asignacion', to_jsonb(v_fila),
    'stock', p_stock,
    'asignado', v_asignado + p_cantidad,
    'disponible', greatest(p_stock, 0) - v_asignado - p_cantidad
  );
end;
$$;

-- Devuelve (total o parcialmente) lo asignado de un artículo a un técnico.
-- Sin p_cantidad devuelve todo lo que ese técnico tiene de ese artículo.
create or replace function public.inventario_tecnicos_devolver(
  p_tecnico_id bigint,
  p_item_code text,
  p_cantidad numeric,
  p_devuelta_por bigint
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_tiene numeric;
  v_restante numeric;
  v_fila record;
  v_tomar numeric;
begin
  if p_item_code is null or length(btrim(p_item_code)) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'DATOS_INVALIDOS', 'mensaje', 'Falta el artículo');
  end if;
  if p_cantidad is not null and (p_cantidad <= 0 or p_cantidad <> p_cantidad) then
    return jsonb_build_object('ok', false, 'codigo', 'CANTIDAD_INVALIDA', 'mensaje', 'La cantidad a devolver debe ser mayor que cero');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('inventario_tecnicos_asignaciones:' || btrim(p_item_code), 0));

  select coalesce(sum(a.cantidad), 0) into v_tiene
  from public.inventario_tecnicos_asignaciones a
  where a.tecnico_id = p_tecnico_id and a.item_code = btrim(p_item_code) and a.devuelta_en is null;

  if v_tiene <= 0 then
    return jsonb_build_object('ok', false, 'codigo', 'SIN_ASIGNACION', 'mensaje', 'El técnico no tiene asignado ese artículo');
  end if;
  if p_cantidad is not null and p_cantidad > v_tiene then
    return jsonb_build_object('ok', false, 'codigo', 'CANTIDAD_INVALIDA', 'mensaje', 'No se puede devolver más de lo asignado', 'asignado', v_tiene);
  end if;

  v_restante := coalesce(p_cantidad, v_tiene);

  for v_fila in
    select a.id, a.cantidad
    from public.inventario_tecnicos_asignaciones a
    where a.tecnico_id = p_tecnico_id and a.item_code = btrim(p_item_code) and a.devuelta_en is null
    order by a.created_at, a.id
    for update
  loop
    exit when v_restante <= 0;
    v_tomar := least(v_fila.cantidad, v_restante);
    if v_tomar >= v_fila.cantidad then
      update public.inventario_tecnicos_asignaciones
      set devuelta_en = now(), devuelta_por = p_devuelta_por, cantidad_devuelta = coalesce(cantidad_devuelta, 0) + cantidad
      where id = v_fila.id;
    else
      -- Devolución parcial: se baja la cantidad activa y queda registrada la cantidad devuelta
      update public.inventario_tecnicos_asignaciones
      set cantidad = cantidad - v_tomar, cantidad_devuelta = coalesce(cantidad_devuelta, 0) + v_tomar
      where id = v_fila.id;
    end if;
    v_restante := v_restante - v_tomar;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'devuelto', coalesce(p_cantidad, v_tiene),
    'asignado_tecnico', v_tiene - coalesce(p_cantidad, v_tiene)
  );
end;
$$;

revoke all on function public.inventario_tecnicos_asignar(bigint, text, text, text, numeric, numeric, bigint) from public, anon, authenticated;
revoke all on function public.inventario_tecnicos_devolver(bigint, text, numeric, bigint) from public, anon, authenticated;
grant execute on function public.inventario_tecnicos_asignar(bigint, text, text, text, numeric, numeric, bigint) to service_role;
grant execute on function public.inventario_tecnicos_devolver(bigint, text, numeric, bigint) to service_role;
