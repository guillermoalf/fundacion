-- Eliminar compras: solo Dirección / superadmin; se van líneas, inventario y los activos que creó; los ligados se quedan.
begin;
create extension if not exists pgtap;
select plan(9);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000f1', 'dir-compra@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000f2', 'coord-compra@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000f1', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000f2', 'Coordinación', 'coordinacion');
insert into proveedores (id, nombre) values (99201, 'Proveedor pgTAP compras');
insert into productos (id, nombre, categoria, unidad) values (99201, 'Sandía pgTAP compras', 'frutas_verduras', 'kilo');
-- Un activo viejo (creado antes de la compra) que luego se liga a la factura.
insert into activos (id, tipo_bien, fuente_id, creado_en)
  select '00000000-0000-0000-0000-00000000fa01', 'Mesa vieja', id, now() - interval '1 day' from fuentes_financiamiento where codigo = 'JPS';
insert into compras (id, fecha, fuente_id, numero_factura, proveedor_id, total)
  select '00000000-0000-0000-0000-00000000fc01', current_date, id, 'F-pgTAP', 99201, 3000 from fuentes_financiamiento where codigo = 'JPS';
insert into compra_lineas (id, compra_id, descripcion, cantidad, precio_unitario, producto_id, tipo) values
  ('00000000-0000-0000-0000-00000000fc02', '00000000-0000-0000-0000-00000000fc01', 'Sandía', 2, 500, 99201, 'consumible'),
  ('00000000-0000-0000-0000-00000000fc03', '00000000-0000-0000-0000-00000000fc01', 'Silla', 1, 2000, null, 'activo');
insert into inventario_movimientos (producto_id, tipo, cantidad, compra_linea_id) values (99201, 'entrada', 2, '00000000-0000-0000-0000-00000000fc02');
insert into activos (id, tipo_bien, fuente_id, compra_linea_id)
  select '00000000-0000-0000-0000-00000000fa02', 'Silla', id, '00000000-0000-0000-0000-00000000fc03' from fuentes_financiamiento where codigo = 'JPS';
insert into activo_movimientos (activo_id, tipo, motivo) values ('00000000-0000-0000-0000-00000000fa02', 'alta', 'Compra');
update activos set compra_linea_id = '00000000-0000-0000-0000-00000000fc03' where id = '00000000-0000-0000-0000-00000000fa01';

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000f2';
select throws_ok($$select eliminar_compra('00000000-0000-0000-0000-00000000fc01')$$, '42501', null, 'coordinación no elimina compras');
select throws_ok($$delete from compras where id = '00000000-0000-0000-0000-00000000fc01'$$, null, null, 'nadie borra directo');

set local app.usuario_id = '00000000-0000-0000-0000-0000000000f1';
select lives_ok($$select eliminar_compra('00000000-0000-0000-0000-00000000fc01')$$, 'la dirección elimina la compra');
reset role;
select is((select count(*)::int from compras where id = '00000000-0000-0000-0000-00000000fc01'), 0, 'la compra ya no está');
select is((select count(*)::int from compra_lineas where compra_id = '00000000-0000-0000-0000-00000000fc01'), 0, 'ni sus líneas');
select is((select count(*)::int from inventario_movimientos where producto_id = 99201), 0, 'el inventario vuelve a como estaba');
select is((select count(*)::int from activos where id = '00000000-0000-0000-0000-00000000fa02'), 0, 'el activo que creó la compra se va');
select is((select compra_linea_id from activos where id = '00000000-0000-0000-0000-00000000fa01'), null, 'el activo que ya existía se queda, sin factura');
select throws_like($$delete from fuentes_financiamiento$$, '%No se permite eliminar%', 'lo demás sigue sin poder borrarse');

select * from finish();
rollback;
