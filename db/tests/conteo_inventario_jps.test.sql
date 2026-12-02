-- Conteo semanal de inventario y consecutivos de formularios.
begin;
create extension if not exists pgtap;
select plan(7);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000c1', 'dir@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000c2', 'contab@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'maestra@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000c1', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000c2', 'Contabilidad', 'contabilidad'),
  ('00000000-0000-0000-0000-0000000000c3', 'Maestra', 'personal');
insert into productos (id, nombre, categoria, unidad) values (99001, 'Banano prueba', 'frutas_verduras', 'unidad');
insert into reportes (id, nombre, tipo, config) values ('00000000-0000-0000-0000-00000000ee01', 'JPS', 'inventario', '{}');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000c1';
select lives_ok($$insert into conteos_inventario (id, informado_por) values ('00000000-0000-0000-0000-00000000ee02', 'Cocina')$$, 'la dirección registra un conteo');
select lives_ok($$insert into conteo_inventario_lineas values ('00000000-0000-0000-0000-00000000ee02', 99001, 105, 10)$$, 'con lo contado de cada producto');
select lives_ok($$insert into inventario_movimientos (producto_id, tipo, cantidad, motivo, conteo_id) values (99001, 'salida', 95, 'Consumo según conteo', '00000000-0000-0000-0000-00000000ee02')$$, 'y la salida queda ligada al conteo');
update conteo_inventario_lineas set contado = 50 where conteo_id = '00000000-0000-0000-0000-00000000ee02';
select is((select contado from conteo_inventario_lineas where conteo_id = '00000000-0000-0000-0000-00000000ee02'), 10.000, 'un conteo guardado no se cambia');
select throws_ok($$delete from conteos_inventario$$, null, null, 'ni se borra');

select is(siguiente_consecutivo(2026), 1, 'el primer formulario del año es el 1');

set local app.usuario_id = '00000000-0000-0000-0000-0000000000c3';
select throws_ok($$insert into conteos_inventario (informado_por) values ('x')$$, '42501', null, 'el personal no registra conteos');

select * from finish();
rollback;
