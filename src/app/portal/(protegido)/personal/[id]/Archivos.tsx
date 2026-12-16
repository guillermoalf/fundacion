"use client";

import { useActionState, useState, useTransition } from "react";
import { FileText } from "lucide-react";
import { BotonEnviar, Campo, CampoArchivo, FormularioAccion, MensajeError } from "../../../_ui/Formulario";
import { useAviso, useAvisoResultado } from "../../../_ui/Avisos";
import { CARPETAS_EMPLEADO } from "@/lib/portal/expediente";
import { quitarArchivoEmpleado, subirArchivoEmpleado } from "../acciones";

export type ArchivoEmpleado = { id: string; carpeta: string; tipo: string; url: string; nombre: string | null; nota: string | null; fecha: string; quien: string | null };

function Subir({ empleado, carpeta, tipo }: { empleado: string; carpeta: string; tipo: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState(subirArchivoEmpleado, null);
  useAvisoResultado(estado, "Documento subido.");
  if (!abierto) return <button type="button" onClick={() => setAbierto(true)} className="text-base font-medium text-sky-700 hover:underline">+ Subir</button>;
  return (
    <FormularioAccion accion={accion} estado={estado} pendiente={pendiente} className="mt-2 space-y-3 rounded-xl bg-slate-50 p-3" key={estado?.ok ? "ok" : "f"}
      onReset={() => setAbierto(false)}>
      <input type="hidden" name="empleado_id" value={empleado} />
      <input type="hidden" name="carpeta" value={carpeta} />
      <input type="hidden" name="tipo" value={tipo} />
      <CampoArchivo etiqueta="Archivo (PDF o foto)" name={`archivo_${tipo}`} required />
      <Campo etiqueta="Nota (opcional)" name="nota" id={`nota_${tipo}`} placeholder="Ej.: vence en 2027, aguinaldo 2026…" />
      <MensajeError estado={estado} />
      <div className="flex gap-2">
        <BotonEnviar>Subir</BotonEnviar>
        <button type="button" onClick={() => setAbierto(false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium">Cancelar</button>
      </div>
    </FormularioAccion>
  );
}

/** Carpetas del expediente con sus tipos de documento; en cada tipo, los archivos subidos y «Subir». */
export default function ArchivosEmpleado({ empleado, archivos, carpetas, puedeSubir, puedeQuitar }: {
  empleado: string; archivos: ArchivoEmpleado[]; carpetas: string[]; puedeSubir: Record<string, boolean>; puedeQuitar: boolean;
}) {
  const [pend, iniciar] = useTransition();
  const aviso = useAviso();
  return (
    <div className="space-y-6">
      {CARPETAS_EMPLEADO.filter((c) => carpetas.includes(c.clave)).map((c) => (
        <section key={c.clave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-xl font-semibold">{c.titulo}</h2>
          <ul className="divide-y divide-slate-100">
            {c.tipos.map((t) => {
              const lista = archivos.filter((a) => a.carpeta === c.clave && a.tipo === t.clave);
              return (
                <li key={t.clave} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{t.titulo} {lista.length === 0 && <span className="text-sm font-normal text-slate-400">· sin documentos</span>}</p>
                    {puedeSubir[c.clave] && <Subir empleado={empleado} carpeta={c.clave} tipo={t.clave} />}
                  </div>
                  {lista.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {lista.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
                          <a href={a.url} target="_blank" rel="noopener" className="inline-flex min-w-0 max-w-full items-center gap-1.5 font-medium text-sky-700 hover:underline">
                            <FileText aria-hidden className="h-4 w-4 shrink-0" /><span className="truncate">{a.nombre ?? "Documento"}</span>
                          </a>
                          <span className="text-sm text-slate-500">{a.fecha}{a.quien ? ` · ${a.quien}` : ""}{a.nota ? ` · ${a.nota}` : ""}</span>
                          {puedeQuitar && (
                            <button type="button" disabled={pend} className="text-sm font-medium text-red-700 hover:underline"
                              onClick={() => {
                                if (!confirm(`¿Quitar «${a.nombre ?? "este documento"}»?`)) return;
                                iniciar(async () => { const r = await quitarArchivoEmpleado(a.id, empleado); aviso(r.ok ? "Documento quitado." : r.error, r.ok ? "exito" : "error"); });
                              }}>Quitar</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
