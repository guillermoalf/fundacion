-- Eliminar categorías de inventario: solo dirección; sus productos pasan a otra categoría.
begin;
create extension if not exists pgtap;
select plan(7);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000c7', 'dir@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000c8', 'coord@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000c7', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000c8', 'Coordinación', 'coordinacion');
insert into categorias_producto (codigo, nombre, reporte) values ('dup_pgtap', 'Frutas y verduras repetida', 'alimentos'), ('vacia_pgtap', 'Vacía', 'ninguno');
insert into productos (id, nombre, categoria, unidad) values (99301, 'Piña pgTAP', 'dup_pgtap', 'caja');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000c8';
select throws_ok($$select eliminar_categoria_producto('vacia_pgtap')$$, '42501', null, 'coordinación no elimina categorías');
set local app.usuario_id = '00000000-0000-0000-0000-0000000000c7';
select throws_like($$select eliminar_categoria_producto('dup_pgtap')$$, '%tiene productos%', 'con productos hay que escoger a dónde pasan');
select lives_ok($$select eliminar_categoria_producto('dup_pgtap', 'frutas_verduras')$$, 'la dirección la elimina pasando sus productos');
select lives_ok($$select eliminar_categoria_producto('vacia_pgtap')$$, 'una categoría sin productos se elimina directo');
reset role;
select is((select count(*)::int from categorias_producto where codigo in ('dup_pgtap', 'vacia_pgtap')), 0, 'ya no están');
select is((select categoria from productos where id = 99301), 'frutas_verduras', 'el producto pasó a la otra categoría');
select throws_like($$delete from categorias_producto where codigo = 'otro'$$, '%No se permite eliminar%', 'borrar directo sigue bloqueado');

select * from finish();
rollback;
