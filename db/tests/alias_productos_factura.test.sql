-- Nombres de factura de cada producto: se recuerdan y pasan al reemplazo al eliminar un producto.
begin;
create extension if not exists pgtap;
select plan(5);

insert into usuarios (id, correo, nombre) select '00000000-0000-0000-0000-0000000000d7'::uuid, 'dir@pgtap.test', 'dir';
insert into perfiles (id, nombre, rol) values ('00000000-0000-0000-0000-0000000000d7', 'Directora', 'admin');
insert into proveedores (id, nombre) values (99401, 'Frutas pgTAP');
insert into productos (id, nombre, categoria, unidad) values (99401, 'Sandía pgTAP', 'frutas_verduras', 'kilo'), (99402, 'Sandía repetida', 'frutas_verduras', 'unidad');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000d7';
select lives_ok($$insert into producto_alias (proveedor_id, descripcion, producto_id) values (99401, 'sandia, fresca o refrigerada', 99402)$$, 'se recuerda el nombre de la factura');
select throws_ok($$insert into producto_alias (proveedor_id, descripcion, producto_id) values (99401, 'sandia, fresca o refrigerada', 99401)$$, '23505', null, 'un nombre por proveedor');
select lives_ok($$select eliminar_producto(99402, 99401)$$, 'al eliminar el repetido…');
reset role;
select is((select producto_id from producto_alias where proveedor_id = 99401), 99401, '…su nombre de factura pasa al producto que queda');
select throws_like($$delete from producto_alias$$, '%No se permite eliminar%', 'no se borra directo');

select * from finish();
rollback;
