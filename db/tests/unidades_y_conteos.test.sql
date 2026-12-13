-- Unidades fijas por categoría y eliminación de conteos.
begin;
create extension if not exists pgtap;
select plan(8);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000f7', 'dir@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000f8', 'coord@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000f7', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000f8', 'Coordinación', 'coordinacion');

select throws_like($$insert into productos (nombre, categoria, unidad) values ('Papaya pgTAP', 'frutas_verduras', 'caja')$$, '%no está entre las de la categoría%', 'frutas y verduras solo acepta unidad o kilo');
select throws_like($$insert into productos (nombre, categoria, unidad) values ('Jabón pgTAP', 'limpieza', 'unidd')$$, '%no está entre%', 'no acepta unidades con error');
select lives_ok($$insert into productos (id, nombre, categoria, unidad) values (99201, 'Papaya pgTAP', 'frutas_verduras', 'kilo')$$, 'acepta kilo');
select lives_ok($$update productos set stock_minimo = 2 where id = 99201$$, 'editar otra cosa no revisa la unidad');

insert into inventario_movimientos (producto_id, tipo, cantidad, motivo) values (99201, 'entrada', 10, 'Saldo inicial');
insert into conteos_inventario (id) values ('00000000-0000-0000-0000-00000000ab01');
insert into conteo_inventario_lineas values ('00000000-0000-0000-0000-00000000ab01', 99201, 10, 4);
insert into inventario_movimientos (producto_id, tipo, cantidad, motivo, conteo_id) values (99201, 'salida', 6, 'Consumo', '00000000-0000-0000-0000-00000000ab01');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000f8';
select throws_ok($$select eliminar_conteo_inventario('00000000-0000-0000-0000-00000000ab01')$$, '42501', null, 'coordinación no elimina conteos');
set local app.usuario_id = '00000000-0000-0000-0000-0000000000f7';
select lives_ok($$select eliminar_conteo_inventario('00000000-0000-0000-0000-00000000ab01')$$, 'la dirección elimina el conteo');
reset role;
select is((select saldo from v_saldo_inventario where producto_id = 99201), 10.000, 'el inventario vuelve a como estaba');
select is((select count(*)::int from conteos_inventario where id = '00000000-0000-0000-0000-00000000ab01'), 0, 'el conteo ya no está');

select * from finish();
rollback;
