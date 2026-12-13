-- migrate:up
-- 1) Unidades fijas (decisión 13/12/2026). La lista es la misma de src/lib/portal/unidades.ts.
create or replace function unidades_validas() returns text[] language sql immutable as $$
  select array['unidad','kilo','gramo','litro','mililitro','galón','paquete','bolsa','caja','docena',
               'frasco','botella','lata','rollo','racimo','saco','cartón']::text[] $$;

-- Cada categoría ofrece solo sus unidades (null = todas). Verduras y frutas: unidad y kilo.
alter table categorias_producto add column unidades text[] check (unidades is null or (cardinality(unidades) > 0 and unidades <@ unidades_validas()));
update categorias_producto set unidades = array['unidad','kilo'] where codigo = 'frutas_verduras';

-- Los productos que ya existen: las variantes evidentes pasan a la unidad del sistema (si no choca con otro producto
-- igual). Lo que no se reconoce queda como está y la pantalla lo marca «Unidad por revisar».
with mapa(variante, unidad) as (values
  ('unid','unidad'),('unidad','unidad'),('unidades','unidad'),('und','unidad'),('unds','unidad'),('u','unidad'),('un','unidad'),('uds','unidad'),('ud','unidad'),
  ('kg','kilo'),('kgs','kilo'),('kilo','kilo'),('kilos','kilo'),('kilogramo','kilo'),('kilogramos','kilo'),
  ('g','gramo'),('gr','gramo'),('grs','gramo'),('gramos','gramo'),('l','litro'),('lt','litro'),('lts','litro'),('litros','litro'),
  ('ml','mililitro'),('mililitros','mililitro'),('gal','galón'),('galon','galón'),('galones','galón'),
  ('paq','paquete'),('paquetes','paquete'),('bolsas','bolsa'),('cajas','caja'),('docenas','docena'),('frascos','frasco'),
  ('botellas','botella'),('latas','lata'),('rollos','rollo'),('racimos','racimo'),('sacos','saco'),('carton','cartón'),('cartones','cartón'))
update productos p set unidad = m.unidad
from mapa m
where translate(lower(trim(p.unidad)), 'áéíóú', 'aeiou') = translate(m.variante, 'áéíóú', 'aeiou')
  and p.unidad is distinct from m.unidad
  and not exists (select 1 from productos o where o.nombre = p.nombre and o.unidad = m.unidad and o.id <> p.id);

-- Al crear un producto o cambiarle la unidad o la categoría, la unidad tiene que ser del sistema y de su categoría.
create or replace function validar_unidad_producto() returns trigger
language plpgsql security definer set search_path = public as $$
declare permitidas text[];
begin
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
create trigger productos_validar_unidad before insert or update of unidad, categoria on productos
  for each row execute function validar_unidad_producto();

-- 2) Eliminar un conteo semanal (decisión 13/12/2026: había conteos de prueba o mal hechos). Solo dirección y superadmin.
-- Se deshace lo que ese conteo cambió: sus salidas y ajustes se borran y el inventario vuelve a como estaba.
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
  raise exception 'No se permite eliminar registros de %. Use un estado (baja / anulado / inactivo).', tg_table_name;
end $$;

create or replace function eliminar_conteo_inventario(p_conteo uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then
    raise exception 'Solo la dirección puede eliminar conteos.' using errcode = '42501';
  end if;
  if not exists (select 1 from conteos_inventario where id = p_conteo) then
    raise exception 'Ese conteo ya no existe.';
  end if;
  perform set_config('app.eliminando_conteo', 'si', true);
  delete from inventario_movimientos where conteo_id = p_conteo;
  delete from conteo_inventario_lineas where conteo_id = p_conteo;
  delete from conteos_inventario where id = p_conteo;
  perform set_config('app.eliminando_conteo', '', true);
end $$;
revoke all on function eliminar_conteo_inventario(uuid) from public;
grant execute on function eliminar_conteo_inventario(uuid) to app_portal;

-- migrate:down
