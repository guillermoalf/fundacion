-- Eliminar productos: solo Dirección / superadmin; se van sus movimientos, las compras quedan.
begin;
create extension if not exists pgtap;
select plan(9);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000e1', 'dir@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'coord@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000e1', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000e2', 'Coordinación', 'coordinacion');
insert into proveedores (id, nombre) values (99101, 'Verdulería pgTAP');
insert into productos (id, nombre, categoria, unidad) values (99101, 'Plátano maduro, fresco o refrigerado', 'frutas_verduras', 'kilo'), (99102, 'Plátano maduro', 'frutas_verduras', 'kilo'), (99103, 'Producto vacío', 'frutas_verduras', 'kilo');
insert into compras (id, fecha, fuente_id, numero_factura, proveedor_id, total)
  select '00000000-0000-0000-0000-00000000ff01', current_date, id, 'F-1', 99101, 1000 from fuentes_financiamiento where codigo = 'JPS';
insert into compra_lineas (id, compra_id, descripcion, cantidad, precio_unitario, producto_id, tipo)
  values ('00000000-0000-0000-0000-00000000ff02', '00000000-0000-0000-0000-00000000ff01', 'Plátano maduro, fresco o refrigerado', 2, 500, 99101, 'consumible');
insert into inventario_movimientos (producto_id, tipo, cantidad, compra_linea_id) values (99101, 'entrada', 2, '00000000-0000-0000-0000-00000000ff02');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000e2';
select throws_ok($$select eliminar_producto(99101)$$, '42501', null, 'coordinación no elimina productos');
select throws_ok($$delete from productos where id = 99101$$, null, null, 'nadie borra directo');

set local app.usuario_id = '00000000-0000-0000-0000-0000000000e1';
select throws_like($$select eliminar_producto(99101)$$, '%tiene compras%', 'con compras hay que decir a qué producto pasan');
select lives_ok($$select eliminar_producto(99101, 99102)$$, 'la dirección elimina el repetido pasando sus compras');
select lives_ok($$select eliminar_producto(99103)$$, 'y un producto sin compras se elimina directo');
reset role;
select is((select count(*)::int from productos where id in (99101, 99103)), 0, 'los productos ya no están');
select is((select count(*)::int from inventario_movimientos where producto_id = 99102), 1, 'la entrada pasó al producto que queda');
select is((select producto_id from compra_lineas where id = '00000000-0000-0000-0000-00000000ff02'), 99102, 'y la compra también');
select throws_like($$delete from fuentes_financiamiento$$, '%No se permite eliminar%', 'lo demás sigue sin poder borrarse');

select * from finish();
rollback;
