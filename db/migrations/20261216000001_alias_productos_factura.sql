-- migrate:up
-- Nombres con que cada proveedor factura un producto (decisión 16/12/2026): la factura electrónica dice
-- «Melón, fresco o refrigerado» o «Sandía, fresca o refrigerada»; la primera vez se asigna a mano a un producto
-- (con su categoría y su unidad, p. ej. kilo aunque Hacienda diga «Unid») y las siguientes facturas lo reconocen solas,
-- aunque el producto se haya renombrado. `descripcion` va normalizada (minúsculas, sin tildes ni espacios de más).
create table producto_alias (
  id bigserial primary key,
  proveedor_id int references proveedores(id),
  descripcion text not null check (descripcion <> ''),
  producto_id int not null references productos(id),
  creado_en timestamptz not null default now(),
  unique nulls not distinct (proveedor_id, descripcion)
);
create index on producto_alias (descripcion);
create trigger producto_alias_bitacora after insert or update or delete on producto_alias for each row execute function registrar_bitacora();
create trigger producto_alias_no_delete before delete on producto_alias for each row execute function bloquear_delete();
alter table producto_alias enable row level security;
create policy producto_alias_lectura on producto_alias for select using (puede_leer());
create policy producto_alias_insert on producto_alias for insert with check (puede_escribir());
create policy producto_alias_update on producto_alias for update using (puede_escribir()) with check (puede_escribir());

-- Al eliminar un producto, sus nombres de factura pasan al producto que lo reemplaza (o se borran si no hay reemplazo).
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
  raise exception 'No se permite eliminar registros de %. Use un estado (baja / anulado / inactivo).', tg_table_name;
end $$;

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
    delete from conteo_inventario_lineas l where l.producto_id = p_producto
      and exists (select 1 from conteo_inventario_lineas x where x.conteo_id = l.conteo_id and x.producto_id = p_reemplazo);
    update conteo_inventario_lineas set producto_id = p_reemplazo where producto_id = p_producto;
    update producto_alias set producto_id = p_reemplazo where producto_id = p_producto;
  else
    delete from conteo_inventario_lineas where producto_id = p_producto;
    delete from inventario_movimientos where producto_id = p_producto;
    delete from producto_alias where producto_id = p_producto;
  end if;
  delete from productos where id = p_producto;
  perform set_config('app.eliminando_producto', '', true);
end $$;

-- Los productos que ya se compraron con factura dejan aprendido el nombre con que los facturó cada proveedor.
insert into producto_alias (proveedor_id, descripcion, producto_id)
select distinct on (c.proveedor_id, d.descripcion) c.proveedor_id, d.descripcion, l.producto_id
from compra_lineas l
join compras c on c.id = l.compra_id
cross join lateral (select trim(regexp_replace(lower(translate(l.descripcion, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '\s+', ' ', 'g')) as descripcion) d
where l.producto_id is not null and d.descripcion <> ''
order by c.proveedor_id, d.descripcion, c.fecha desc
on conflict do nothing;

-- migrate:down
