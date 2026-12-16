-- Archivos del expediente del personal: quién los ve y quién los sube o quita.
begin;
create extension if not exists pgtap;
select plan(7);

insert into usuarios (id, correo, nombre) select id::uuid, correo, correo from (values
  ('00000000-0000-0000-0000-0000000000e7', 'dir@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000e8', 'coord@pgtap.test'),
  ('00000000-0000-0000-0000-0000000000e9', 'contab@pgtap.test')) v(id, correo);
insert into perfiles (id, nombre, rol) values
  ('00000000-0000-0000-0000-0000000000e7', 'Directora', 'admin'),
  ('00000000-0000-0000-0000-0000000000e8', 'Coordinación', 'coordinacion'),
  ('00000000-0000-0000-0000-0000000000e9', 'Contabilidad', 'contabilidad');
insert into empleados (id, nombre, cedula, puesto, fecha_ingreso) values ('00000000-0000-0000-0000-0000000e0f01', 'Ana pgTAP', '1-1111-1111', 'Maestra', '2026-01-01');

set local role app_portal;
set local app.usuario_id = '00000000-0000-0000-0000-0000000000e7';
select lives_ok($$insert into empleado_archivos (id, empleado_id, carpeta, tipo, archivo_url) values ('00000000-0000-0000-0000-0000000e0f02', '00000000-0000-0000-0000-0000000e0f01', 'expedientes', 'cedula', '/portal/archivos/x')$$, 'la dirección sube la cédula');
select lives_ok($$insert into empleado_archivos (empleado_id, carpeta, tipo, archivo_url) values ('00000000-0000-0000-0000-0000000e0f01', 'pagos', 'aguinaldos', '/portal/archivos/y')$$, 'y un comprobante de aguinaldo');

set local app.usuario_id = '00000000-0000-0000-0000-0000000000e8';
select is((select count(*)::int from empleado_archivos), 0, 'coordinación no ve ninguna carpeta');
select throws_ok($$insert into empleado_archivos (empleado_id, carpeta, tipo, archivo_url) values ('00000000-0000-0000-0000-0000000e0f01', 'expedientes', 'contrato', '/x')$$, '42501', null, 'ni sube archivos');

set local app.usuario_id = '00000000-0000-0000-0000-0000000000e9';
select is((select count(*)::int from empleado_archivos), 2, 'contabilidad ve expedientes y pagos');
update empleado_archivos set quitado_en = now() where id = '00000000-0000-0000-0000-0000000e0f02';
select is((select count(*)::int from empleado_archivos where quitado_en is not null), 0, 'contabilidad no quita archivos');
reset role;
select throws_like($$delete from empleado_archivos$$, '%No se permite eliminar%', 'no se borran');

select * from finish();
rollback;
