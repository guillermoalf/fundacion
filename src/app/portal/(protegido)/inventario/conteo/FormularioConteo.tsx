"use client";

import { useActionState, useMemo, useState } from "react";
import { BotonEnviar, Campo, FormularioAccion, MensajeError } from "../../../_ui/Formulario";
import { useAvisoResultado } from "../../../_ui/Avisos";
import { estiloInput } from "../../../_ui/estilos";
import { registrarConteoInventario } from "../acciones";

export type ProductoConteo = { id: number; nombre: string; unidad: string; categoria: string; grupo: string; saldo: number };

const formato = (n: number) => n.toLocaleString("es-CR", { maximumFractionDigits: 3 });
const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Conteo por teléfono: pestañas (Alimentos, Limpieza, Otros), y en cada producto «¿Cuánto queda?».
 * Todas las pestañas se envían juntas; solo cuentan los productos con cantidad escrita.
 */
export default function FormularioConteo({ productos, grupos, personas, hoy }: { productos: ProductoConteo[]; grupos: string[]; personas: string[]; hoy: string }) {
  const [estado, accion, pendiente] = useActionState(registrarConteoInventario, null);
  const [grupo, setGrupo] = useState(grupos[0]);
  const [buscar, setBuscar] = useState("");
  const [escritos, setEscritos] = useState<Record<number, string>>({});
  useAvisoResultado(estado, (e: { productos: number; ajustes: number }) =>
    `Conteo guardado: ${e.productos} producto(s).${e.ajustes ? ` ${e.ajustes} tenían más de lo registrado: revise si falta una compra.` : ""}`);

  const visibles = useMemo(() => new Set(productos.filter((p) => p.grupo === grupo && (!buscar || sinTildes(p.nombre).includes(sinTildes(buscar)))).map((p) => p.id)), [productos, grupo, buscar]);
  const porCategoria = useMemo(() => {
    const m = new Map<string, ProductoConteo[]>();
    for (const p of productos) m.set(`${p.grupo}|${p.categoria}`, [...(m.get(`${p.grupo}|${p.categoria}`) ?? []), p]);
    return [...m];
  }, [productos]);
  const llenos = Object.values(escritos).filter((v) => v.trim() !== "").length;

  return (
    <FormularioAccion accion={accion} estado={estado} pendiente={pendiente} className="space-y-5"
      onReset={() => setEscritos({})}
      borrador={{ nombre: "conteo-inventario", titulo: "Conteo de inventario", volverA: "/portal/inventario/conteo", alRestaurar: (d) => setEscritos(Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith("queda_")).map(([k, v]) => [Number(k.slice(6)), v]))) }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Fecha del conteo" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
        <Campo etiqueta="¿Quién le informó?" name="informado_por" list="personas-conteo" placeholder="Ej.: cocina" />
        <Campo etiqueta="Notas (opcional)" name="notas" />
        <datalist id="personas-conteo">{personas.map((p) => <option key={p} value={p} />)}</datalist>
      </div>

      <div className="sticky top-16 z-10 -mx-2 space-y-3 bg-slate-50/95 px-2 py-2 backdrop-blur lg:top-0">
        <div role="tablist" className="flex flex-wrap gap-2">
          {grupos.map((g) => (
            <button key={g} type="button" role="tab" aria-selected={g === grupo} onClick={() => setGrupo(g)}
              className={`rounded-full px-4 py-2 text-base font-semibold ${g === grupo ? "bg-sky-600 text-white" : "border border-slate-300 bg-white text-slate-700"}`}>
              {g}
            </button>
          ))}
        </div>
        <input aria-label="Buscar producto" placeholder="Buscar producto…" className={estiloInput} value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>

      {porCategoria.map(([clave, lista]) => {
        const mostrar = lista.filter((p) => visibles.has(p.id));
        return (
          <section key={clave} className={mostrar.length ? "" : "hidden"}>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{lista[0].categoria}</h3>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {lista.map((p) => (
                <li key={p.id} className={`flex items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 ${visibles.has(p.id) ? "" : "hidden"}`}>
                  <label htmlFor={`queda_${p.id}`} className="min-w-0 flex-1">
                    <span className="block font-medium">{p.nombre}</span>
                    <span className="block text-sm text-slate-500">Sistema: {formato(p.saldo)}</span>
                  </label>
                  <div className="w-24 shrink-0">
                    <input id={`queda_${p.id}`} name={`queda_${p.id}`} inputMode="decimal" placeholder="Queda" aria-label={`Cuánto queda de ${p.nombre}`}
                      value={escritos[p.id] ?? ""} onChange={(e) => setEscritos((x) => ({ ...x, [p.id]: e.target.value }))}
                      className={`${estiloInput} text-right`} />
                  </div>
                  <span className="w-12 shrink-0 truncate text-sm text-slate-500">{p.unidad}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <MensajeError estado={estado} />
      <div className="flex flex-wrap items-center gap-3">
        <BotonEnviar>Guardar conteo</BotonEnviar>
        <span className="text-slate-600">{llenos} producto(s) con cantidad</span>
      </div>
    </FormularioAccion>
  );
}
