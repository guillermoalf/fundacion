-- migrate:up
-- Conteo semanal de inventario (decisión 02/12/2026): cocina y limpieza no usan el sistema (por su contrato no pueden
-- usar nada tecnológico). Una vez por semana la dirección llama, le dicen cuánto queda de cada cosa y lo digita.
-- Cada conteo guarda lo que decía el sistema y lo contado; la diferencia entra al inventario como salida (consumo)
-- o, si queda más de lo esperado, como ajuste. Así el Formulario N.º 1 (JPS) se llena con entradas y salidas.
create table conteos_inventario (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default (now() at time zone 'America/Costa_Rica')::date,
  informado_por text,                    -- quién dijo por teléfono cuánto quedaba (no tiene usuario)
  notas text,
  registrado_por uuid references perfiles(id) default usuario_actual(),
  creado_en timestamptz not null default now()
);
create table conteo_inventario_lineas (
  conteo_id uuid not null references conteos_inventario(id),
  producto_id int not null references productos(id),
  en_sistema numeric(12,3) not null,
  contado numeric(12,3) not null check (contado >= 0),
  primary key (conteo_id, producto_id)
);
alter table inventario_movimientos add column conteo_id uuid references conteos_inventario(id);

-- Formularios oficiales generados (p. ej. Formulario N.º 1 para la JPS): consecutivo por año y copia del Excel entregado.
alter table archivos drop constraint archivos_tipo_check;
alter table archivos add constraint archivos_tipo_check check (tipo in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/xml', 'text/xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
create table formularios_generados (
  id uuid primary key default gen_random_uuid(),
  reporte_id uuid not null references reportes(id),
  anio int not null,
  numero int not null check (numero > 0),
  desde date not null,
  hasta date not null check (hasta >= desde),
  archivo_id uuid not null references archivos(id),
  generado_por uuid references perfiles(id) default usuario_actual(),
  generado_en timestamptz not null default now(),
  unique (anio, numero)
);

do $$
declare t text;
begin
  foreach t in array array['conteos_inventario', 'conteo_inventario_lineas', 'formularios_generados'] loop
    execute format('create trigger %I_no_delete before delete on %I for each row execute function bloquear_delete()', t, t);
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I_lectura on %I for select using (puede_leer())', t, t);
    execute format('create policy %I_insert on %I for insert with check (puede_escribir())', t, t);
    -- Un conteo o un formulario ya generado no se cambia (el superadmin corrige con motivo).
    execute format('create policy %I_update on %I for update using (correccion_autorizada()) with check (correccion_autorizada())', t, t);
  end loop;
end $$;
create trigger conteos_inventario_bitacora after insert or update or delete on conteos_inventario for each row execute function registrar_bitacora();
create trigger formularios_generados_bitacora after insert or update or delete on formularios_generados for each row execute function registrar_bitacora();
-- Las líneas no tienen id propio: la bitácora usa la fila completa como referencia.
create trigger conteo_inventario_lineas_bitacora after insert or update or delete on conteo_inventario_lineas for each row execute function registrar_bitacora();

-- Siguiente consecutivo del año (#001-2026, #002-2026…). La restricción unique evita repetidos.
create or replace function siguiente_consecutivo(p_anio int) returns int
language sql stable as $$ select coalesce(max(numero), 0) + 1 from formularios_generados where anio = p_anio $$;

-- migrate:down
