-- migrate:up
-- Excepción a «nunca se borra» (decisión de Guillermo, 13/12/2026): Dirección y el superadmin pueden eliminar
-- productos (p. ej. repetidos que creó una factura electrónica con otro nombre). Se borran con sus movimientos de
-- inventario y conteos; las compras se conservan y esas líneas quedan sin producto. Todo queda en la bitácora.
create or replace function bloquear_delete() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.eliminando_producto', true), '') = 'si'
     and tg_table_name in ('productos', 'inventario_movimientos', 'conteo_inventario_lineas') then
    return old;
  end if;
  raise exception 'No se permite eliminar registros de %. Use un estado (baja / anulado / inactivo).', tg_table_name;
end $$;

-- Si el producto tiene compras, hay que decir a qué producto pasan (p. ej. el repetido «Plátano maduro, fresco o
-- refrigerado» → «Plátano maduro»): se mueven sus compras, entradas, salidas y conteos, y el saldo se suma.
-- Sin compras, se borra con sus movimientos.
create or replace function eliminar_producto(p_producto int, p_reemplazo int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then
    raise exception 'Solo la dirección puede eliminar productos.' using errcode = '42501';
  end if;
  if not exists (select 1 from productos where id = p_producto) then
    raise exception 'Ese producto ya no existe.';
  end if;
  if p_reemplazo = p_producto then
    raise exception 'Escoja otro producto: no puede pasar sus compras a sí mismo.';
  end if;
  if p_reemplazo is not null and not exists (select 1 from productos where id = p_reemplazo) then
    raise exception 'El producto al que quiere pasar las compras no existe.';
  end if;
  if p_reemplazo is null and exists (select 1 from compra_lineas where producto_id = p_producto) then
    raise exception 'Este producto tiene compras registradas. Escoja a qué producto pasan antes de eliminarlo.';
  end if;
  perform set_config('app.eliminando_producto', 'si', true);
  if p_reemplazo is not null then
    update compra_lineas set producto_id = p_reemplazo where producto_id = p_producto;
    update inventario_movimientos set producto_id = p_reemplazo where producto_id = p_producto;
    -- Si los dos se contaron en el mismo conteo, queda el conteo del producto que se conserva.
    delete from conteo_inventario_lineas l where l.producto_id = p_producto
      and exists (select 1 from conteo_inventario_lineas x where x.conteo_id = l.conteo_id and x.producto_id = p_reemplazo);
    update conteo_inventario_lineas set producto_id = p_reemplazo where producto_id = p_producto;
  else
    delete from conteo_inventario_lineas where producto_id = p_producto;
    delete from inventario_movimientos where producto_id = p_producto;
  end if;
  delete from productos where id = p_producto;
  perform set_config('app.eliminando_producto', '', true);
end $$;
revoke all on function eliminar_producto(int, int) from public;
grant execute on function eliminar_producto(int, int) to app_portal;

-- migrate:down
