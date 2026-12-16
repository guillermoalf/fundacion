-- migrate:up
-- Archivos del expediente de cada persona (decisión 16/12/2026), ordenados por carpeta y tipo de documento:
-- expedientes (cédula, hoja de delincuencia, examen psicológico, títulos, contrato, descripción del puesto),
-- vacaciones (saldo, solicitudes) y pagos (aguinaldos, liquidaciones). Los tipos válidos viven en
-- src/lib/portal/expediente.ts. Expedientes y vacaciones: solo dirección y contabilidad; pagos: quien ve salarios.
-- «Quitar» no borra: marca quitado_en (solo dirección) y deja de mostrarse.
create or replace function ve_expedientes() returns boolean
language sql stable as $$ select coalesce(rol_actual() in ('admin', 'superadmin', 'contabilidad'), false) $$;

create table empleado_archivos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references empleados(id),
  carpeta text not null check (carpeta in ('expedientes', 'vacaciones', 'pagos')),
  tipo text not null check (tipo <> ''),
  archivo_url text not null,
  nombre text,
  nota text,
  subido_por uuid references perfiles(id) default usuario_actual(),
  creado_en timestamptz not null default now(),
  quitado_en timestamptz
);
create index on empleado_archivos (empleado_id);
create trigger empleado_archivos_bitacora after insert or update or delete on empleado_archivos for each row execute function registrar_bitacora();
create trigger empleado_archivos_no_delete before delete on empleado_archivos for each row execute function bloquear_delete();
alter table empleado_archivos enable row level security;
create policy empleado_archivos_lectura on empleado_archivos for select
  using (case when carpeta = 'pagos' then ve_salarios() else ve_expedientes() end);
create policy empleado_archivos_insert on empleado_archivos for insert
  with check (case when carpeta = 'pagos' then edita_salarios() else ve_expedientes() end);
create policy empleado_archivos_update on empleado_archivos for update using (es_admin()) with check (es_admin());

-- migrate:down
