"use client";

import Link from "next/link";
import { useState } from "react";
import { estiloInput } from "../../../_ui/estilos";

export type FilaTabla = { id: string; nombre: string; porDia: Record<string, string>; presentes: number; ausentes: number; justificadas: number; porcentaje: number | null };

const LETRA: Record<string, string> = { presente: "P", ausente: "A", justificada: "J" };
const COLOR: Record<string, string> = { presente: "text-emerald-700", ausente: "bg-red-50 text-red-700 font-semibold", justificada: "text-slate-500" };
const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const dd = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;

/** Tabla del mes con buscador por nombre y, en cada fila, «Ver» para la asistencia de solo ese niño. */
export default function TablaAsistencia({ dias, filas, mes }: { dias: string[]; filas: FilaTabla[]; mes: string }) {
  const [buscar, setBuscar] = useState("");
  const visibles = buscar.trim() ? filas.filter((f) => sinTildes(f.nombre).includes(sinTildes(buscar.trim()))) : filas;
  return (
    <div className="space-y-3">
      <input type="search" aria-label="Buscar niño o niña" placeholder="Buscar niño o niña…" className={`${estiloInput} sm:max-w-sm`} value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      {visibles.length === 0 ? <p className="text-slate-600">Ningún niño se llama así.</p> : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">Nombre</th>
                {dias.map((x) => <th key={x} className="px-1.5 py-2 text-center font-medium" title={dd(x)}>{x.slice(8, 10)}</th>)}
                <th className="px-3 py-2 text-right">Presentes</th>
                <th className="px-3 py-2 text-right">Ausencias</th>
                <th className="px-3 py-2 text-right">%</th>
                <th className="hidden px-3 py-2 sm:table-cell"><span className="sr-only">Ver</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibles.map((f) => (
                <tr key={f.id}>
                  <td className="sticky left-0 max-w-[9.5rem] bg-white px-3 py-2 sm:max-w-none sm:whitespace-nowrap">
                    <Link href={`/portal/ninos/${f.id}`} className="block truncate font-medium text-sky-700 hover:underline sm:inline">{f.nombre}</Link>
                    {/* En el celular el botón «Ver» queda junto al nombre (la última columna se sale de la pantalla). */}
                    <Link href={`/portal/ninos/asistencia/${f.id}?mes=${mes}`} className="mt-1 inline-block rounded-lg border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-700 sm:hidden">Ver asistencia</Link>
                  </td>
                  {dias.map((x) => <td key={x} className={`px-1.5 py-2 text-center ${f.porDia[x] ? COLOR[f.porDia[x]] : "text-slate-300"}`}>{f.porDia[x] ? LETRA[f.porDia[x]] : "·"}</td>)}
                  <td className="px-3 py-2 text-right">{f.presentes}</td>
                  <td className="px-3 py-2 text-right">{f.ausentes}{f.justificadas ? ` (+${f.justificadas} J)` : ""}</td>
                  <td className="px-3 py-2 text-right font-semibold">{f.porcentaje === null ? "—" : `${f.porcentaje} %`}</td>
                  <td className="hidden px-3 py-2 text-right sm:table-cell">
                    <Link href={`/portal/ninos/asistencia/${f.id}?mes=${mes}`} className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">Ver</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
