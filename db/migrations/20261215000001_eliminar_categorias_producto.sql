-- migrate:up
-- Eliminar categorías de inventario (decisión de Guillermo, 15/12/2026). Solo dirección y superadmin.
-- Si tiene productos, pasan a la categoría que se escoja; si su unidad no es de esa categoría, quedan
-- «por revisar» en la lista de Productos (no se bloquea la eliminación por eso).
create or replace function bloquear_delete() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.eliminando_producto', true), '') = 'si'
     and tg_table_name in ('productos', 'inventario_movimientos', 'conteo_inventario_lineas') then
    return old;
  end if;
  if coalesce(current_setting('app.eliminando_conteo', true), '') = 'si'
     and tg_table_name in ('conteos_inventario', 'inventario_movimientos', 'conteo_inventario_lineas') then
    return old;
  end if;
  if coalesce(current_setting('app.eliminando_categoria', true), '') = 'si' and tg_table_name = 'categorias_producto' then
    return old;
  end if;
  raise exception 'No se permite eliminar registros de %. Use un estado (baja / anulado / inactivo).', tg_table_name;
end $$;

-- Al mover productos por una categoría eliminada no se exige que la unidad sea de la nueva categoría.
create or replace function validar_unidad_producto() returns trigger
language plpgsql security definer set search_path = public as $$
declare permitidas text[];
begin
  if coalesce(current_setting('app.eliminando_categoria', true), '') = 'si' then return new; end if;
  if tg_op = 'UPDATE' and new.unidad is not distinct from old.unidad and new.categoria is not distinct from old.categoria then
    return new;
  end if;
  select unidades into permitidas from categorias_producto where codigo = new.categoria;
  if not (new.unidad = any(coalesce(permitidas, unidades_validas()))) then
    raise exception 'La unidad «%» no está entre las de la categoría (%). Escoja una de la lista.',
      new.unidad, array_to_string(coalesce(permitidas, unidades_validas()), ', ');
  end if;
  return new;
end $$;

create or replace function eliminar_categoria_producto(p_codigo text, p_reemplazo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then
    raise exception 'Solo la dirección puede eliminar categorías.' using errcode = '42501';
  end if;
  if not exists (select 1 from categorias_producto where codigo = p_codigo) then
    raise exception 'Esa categoría ya no existe.';
  end if;
  if p_reemplazo = p_codigo then
    raise exception 'Escoja otra categoría para sus productos.';
  end if;
  if exists (select 1 from productos where categoria = p_codigo) then
    if p_reemplazo is null then
      raise exception 'Esta categoría tiene productos. Escoja a qué categoría pasan antes de eliminarla.';
    end if;
    if not exists (select 1 from categorias_producto where codigo = p_reemplazo and activo) then
      raise exception 'La categoría a la que quiere pasar los productos no existe o ya no se usa.';
    end if;
  end if;
  perform set_config('app.eliminando_categoria', 'si', true);
  update productos set categoria = p_reemplazo where categoria = p_codigo;
  delete from categorias_producto where codigo = p_codigo;
  perform set_config('app.eliminando_categoria', '', true);
end $$;
revoke all on function eliminar_categoria_producto(text, text) from public;
grant execute on function eliminar_categoria_producto(text, text) to app_portal;

-- migrate:down
