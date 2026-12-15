"use client";

import { useActionState, useState, useTransition } from "react";
import { BotonEnviar, Campo, Casilla, FormularioAccion, MensajeError, Seleccion } from "../../../_ui/Formulario";
import { useAviso, useAvisoResultado } from "../../../_ui/Avisos";
import { crearCategoria, editarCategoria, eliminarCategoriaProducto } from "../acciones";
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

/** Eliminar una categoría. Si tiene productos, se escoge a cuál categoría pasan. */
export function EliminarCategoria({ codigo, nombre, productos, otras }: { codigo: string; nombre: string; productos: number; otras: { valor: string; texto: string }[] }) {
  const [abierto, setAbierto] = useState(false);
  const [reemplazo, setReemplazo] = useState("");
  const [pend, iniciar] = useTransition();
  const aviso = useAviso();
  const eliminar = () => {
    if (productos > 0 && !reemplazo) return aviso("Escoja a cuál categoría pasan sus productos.", "error");
    if (!confirm(`¿Eliminar la categoría «${nombre}»?`)) return;
    iniciar(async () => {
      const r = await eliminarCategoriaProducto(codigo, productos > 0 ? reemplazo : null);
      aviso(r.ok ? "Categoría eliminada." : r.error, r.ok ? "exito" : "error");
      if (r.ok) setAbierto(false);
    });
  };
  if (!abierto) return <button type="button" className="text-base font-medium text-red-700 hover:underline" onClick={() => setAbierto(true)}>Eliminar</button>;
  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3">
      {productos > 0 ? (
        <label className="block space-y-1.5">
          <span className="text-base text-red-900">Tiene {productos} {productos === 1 ? "producto" : "productos"}. ¿A cuál categoría pasan?</span>
          <select className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base" value={reemplazo} onChange={(e) => setReemplazo(e.target.value)}>
            <option value="">Elija…</option>
            {otras.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        </label>
      ) : <p className="text-base text-red-900">No tiene productos: se elimina directo.</p>}
      <div className="flex gap-2">
        <button type="button" disabled={pend} onClick={eliminar} className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-60">{pend ? "Eliminando…" : "Eliminar categoría"}</button>
        <button type="button" onClick={() => setAbierto(false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium">Cancelar</button>
      </div>
    </div>
  );
}
