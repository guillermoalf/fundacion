"use client";

import { useActionState } from "react";
import { BotonEnviar, Campo, Casilla, FormularioAccion, MensajeError, Seleccion } from "../../../_ui/Formulario";
import { useAvisoResultado } from "../../../_ui/Avisos";
import { crearCategoria, editarCategoria } from "../acciones";
import { REPORTES_CATEGORIA } from "../datos";
import { UNIDADES } from "@/lib/portal/unidades";

const OPCIONES_REPORTE = Object.entries(REPORTES_CATEGORIA).map(([valor, texto]) => ({ valor, texto }));

export function FormularioCategoria({ v }: { v?: { codigo: string; nombre: string; reporte: string; orden: number; activo: boolean; unidades: string[] | null } }) {
  const [estado, accion, pendiente] = useActionState(v ? editarCategoria : crearCategoria, null);
  useAvisoResultado(estado, v ? "Categoría guardada." : "Categoría agregada.");
  const p = v ? `cat-${v.codigo}-` : "cat-nueva-";
  return (
    <FormularioAccion accion={accion} estado={estado} pendiente={pendiente} reiniciar={!v} className="grid gap-3 sm:grid-cols-[2fr_2fr_auto] sm:items-end">
      {v && <input type="hidden" name="codigo" value={v.codigo} />}
      <Campo etiqueta="Nombre" name="nombre" id={`${p}nombre`} defaultValue={v?.nombre} required placeholder="Ej.: Artículos de jardín" />
      <Seleccion etiqueta="Sale en el reporte" name="reporte" id={`${p}reporte`} opciones={OPCIONES_REPORTE} defaultValue={v?.reporte ?? "ninguno"} required />
      <div className="flex items-center gap-4 pb-1">
        {v && <Casilla etiqueta="En uso" name="activo" id={`${p}activo`} defaultChecked={v.activo} />}
        <BotonEnviar variante={v ? "secundario" : "primario"}>{v ? "Guardar" : "Agregar"}</BotonEnviar>
      </div>
      <details className="sm:col-span-3">
        <summary className="cursor-pointer text-base font-medium text-sky-700">
          Unidades: {v?.unidades?.length ? v.unidades.join(", ") : "todas"}
        </summary>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {UNIDADES.map((u) => (
            <label key={u} className="flex items-center gap-2 text-base">
              <input type="checkbox" name="unidades" value={u} className="h-4 w-4" defaultChecked={!!v?.unidades?.includes(u)} /> {u}
            </label>
          ))}
        </div>
        <p className="mt-1 text-sm text-slate-500">Sin marcar ninguna = se ofrecen todas.</p>
      </details>
      <div className="sm:col-span-3"><MensajeError estado={estado} /></div>
    </FormularioAccion>
  );
}
