-- migrate:up

-- Eliminar compras (decisión de Guillermo, 2026-12-16): Dirección y superadmin borran compras de prueba o mal ingresadas.
-- Se va la factura con sus líneas, adjuntos, entradas/salidas de inventario y los activos que creó la propia compra.
-- Los activos que ya existían y solo se ligaron a la factura se quedan, sin factura. Queda en la bitácora (trigger de cada tabla).
create or replace function bloquear_delete() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.eliminando_producto', true), '') = 'si'
     and tg_table_name in ('productos', 'inventario_movimientos', 'conteo_inventario_lineas', 'producto_alias') then
    return old;
  end if;
  if coalesce(current_setting('app.eliminando_conteo', true), '') = 'si'
     and tg_table_name in ('conteos_inventario', 'inventario_movimientos', 'conteo_inventario_lineas') then
    return old;
  end if;
  if coalesce(current_setting('app.eliminando_categoria', true), '') = 'si' and tg_table_name = 'categorias_producto' then
    return old;
  end if;
  if coalesce(current_setting('app.eliminando_compra', true), '') = 'si'
     and tg_table_name in ('compras', 'compra_lineas', 'compra_archivos', 'inventario_movimientos', 'activos', 'activo_movimientos', 'conteo_detalle') then
    return old;
  end if;
  raise exception 'No se permite eliminar registros de %. Use un estado (baja / anulado / inactivo).', tg_table_name;
end $$;

create or replace function eliminar_compra(p_compra uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_creada timestamptz;
begin
  if not es_admin() then
    raise exception 'Solo la dirección puede eliminar compras.' using errcode = '42501';
  end if;
  select creado_en into v_creada from compras where id = p_compra;
  if not found then
    raise exception 'Esa compra ya no existe.';
  end if;
  perform set_config('app.eliminando_compra', 'si', true);

  -- Activos creados por la compra (al registrarla o al pasar una línea a activos): se van con ella.
  create temp table _activos_compra on commit drop as
    select a.id from activos a join compra_lineas l on l.id = a.compra_linea_id
    where l.compra_id = p_compra and a.creado_en >= v_creada;
  delete from conteo_detalle where activo_id in (select id from _activos_compra);
  delete from activo_movimientos where activo_id in (select id from _activos_compra);
  delete from activos where id in (select id from _activos_compra);
  -- Activos que ya existían y solo se ligaron a la factura: se quedan, sin factura.
  update activos set compra_linea_id = null
    where compra_linea_id in (select id from compra_lineas where compra_id = p_compra);

  delete from inventario_movimientos where compra_linea_id in (select id from compra_lineas where compra_id = p_compra);
  delete from compra_lineas where compra_id = p_compra;
  delete from compra_archivos where compra_id = p_compra;
  delete from compras where id = p_compra;
  drop table _activos_compra;
  perform set_config('app.eliminando_compra', '', true);
end $$;
revoke all on function eliminar_compra(uuid) from public;
grant execute on function eliminar_compra(uuid) to app_portal;

-- migrate:down
drop function if exists eliminar_compra(uuid);
