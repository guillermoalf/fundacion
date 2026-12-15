"use client";

import { useRef, useState, useTransition } from "react";
import { useAviso } from "../../../_ui/Avisos";
import { marcarAsistencia } from "../acciones";

type Estado = "presente" | "ausente" | "justificada";
type Marca = { estado: Estado; hora: string | null; motivo: string | null };

const BOTONES: { estado: Estado; texto: string; activo: string }[] = [
  { estado: "presente", texto: "Llegó", activo: "bg-emerald-600 text-white border-emerald-600" },
  { estado: "ausente", texto: "No vino", activo: "bg-red-600 text-white border-red-600" },
  { estado: "justificada", texto: "Justificada", activo: "bg-slate-600 text-white border-slate-600" },
];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function Lista({ fecha, aulas, aulaInicial, ninos, marcas: inicial }: {
  fecha: string;
  aulas: { id: number; nombre: string; color?: string | null }[];
  aulaInicial: number | null;
  ninos: { id: string; nombre: string; aula: number; alergias: string | null }[];
  marcas: Record<string, Marca>;
}) {
  const [aula, setAula] = useState<number | null>(aulaInicial !== null && aulas.some((a) => a.id === aulaInicial) ? aulaInicial : null);
  const [marcas, setMarcas] = useState(inicial);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const aviso = useAviso();

  const [buscar, setBuscar] = useState("");
  const buscador = useRef<HTMLInputElement>(null);
  const delAula = ninos.filter((n) => aula === null || n.aula === aula);
  // Con texto en el buscador se busca en todas las aulas (en el portón llegan de cualquier aula).
  const visibles = buscar.trim() ? ninos.filter((n) => sinTildes(n.nombre).includes(sinTildes(buscar.trim()))) : delAula;
  const cuenta = (e: Estado) => delAula.filter((n) => marcas[n.id]?.estado === e).length;
  const faltan = delAula.filter((n) => !marcas[n.id]);

  function marcar(id: string, estado: Estado, motivo: string | null = null) {
    const antes = marcas[id];
    setMarcas((m) => ({ ...m, [id]: { estado, hora: estado === "presente" ? (antes?.hora ?? null) : null, motivo } }));
    setGuardando(id);
    iniciar(async () => {
      const r = await marcarAsistencia(id, fecha, estado, motivo);
      setGuardando(null);
      if (!r.ok) {
        setMarcas((m) => {
          const c = { ...m };
          if (antes) c[id] = antes; else delete c[id];
          return c;
        });
        aviso(r.error, "error");
      } else if (estado === "presente") {
        setMarcas((m) => ({ ...m, [id]: { ...m[id], hora: r.hora } }));
      }
    });
  }

  function faltantesAusentes() {
    if (!confirm(`¿Marcar ${faltan.length} como "No vino"?`)) return;
    for (const n of faltan) marcar(n.id, "ausente");
  }

  if (ninos.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">No hay niños activos ese día.</p>;

  return (
    <div className="space-y-4">
      {aulas.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Aula">
          {[{ id: null as number | null, nombre: "Todas", color: null as string | null | undefined }, ...aulas].map((a) => (
            <button key={a.id ?? "todas"} type="button" role="tab" aria-selected={aula === a.id} onClick={() => setAula(a.id)}
              className={`rounded-full border px-4 py-2 font-medium ${aula === a.id ? "border-sky-700 bg-sky-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
              {a.color && <span aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />}
              {a.nombre}
            </button>
          ))}
        </div>
      )}
      <div className="sticky top-[4.75rem] z-10 flex flex-wrap gap-x-4 gap-y-1 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 text-base shadow-sm backdrop-blur lg:top-2">
        <span className="font-semibold text-emerald-800">{cuenta("presente")} llegaron</span>
        <span className="font-semibold text-red-700">{cuenta("ausente")} no vinieron</span>
        <span className="text-slate-600">{cuenta("justificada")} justificadas</span>
        <span className={faltan.length ? "font-semibold text-amber-800" : "text-slate-500"}>{faltan.length} sin marcar</span>
        <div className="relative w-full pt-1">
          <input ref={buscador} type="search" inputMode="search" autoComplete="off" placeholder="Buscar niño o niña por nombre…" aria-label="Buscar niño o niña"
            value={buscar} onChange={(e) => setBuscar(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-lg outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200" />
        </div>
      </div>
      {buscar.trim() && visibles.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-600">Ningún niño se llama así.</p>}
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {visibles.map((n) => {
          const m = marcas[n.id];
          return (
            <li key={n.id} className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${m ? "" : "bg-amber-50/60"}`}>
              <div>
                <p className="text-lg font-medium">{n.nombre}{buscar.trim() && aulas.length > 1 && <span className="ml-2 inline-flex items-center gap-1 text-sm font-normal text-slate-500">{aulas.find((x) => x.id === n.aula)?.color && <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: aulas.find((x) => x.id === n.aula)!.color! }} />}{aulas.find((x) => x.id === n.aula)?.nombre}</span>}</p>
                <p className="text-sm text-slate-500">
                  {m?.estado === "presente" && m.hora ? `Llegó a las ${m.hora}` : m?.estado === "justificada" && m.motivo ? m.motivo : guardando === n.id ? "Guardando…" : m ? "" : "Sin marcar"}
                  {n.alergias && <span className="ml-2 font-medium text-red-700">Alergias: {n.alergias}</span>}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:flex">
                {BOTONES.map((b) => (
                  <button key={b.estado} type="button" aria-pressed={m?.estado === b.estado}
                    onClick={() => {
                      if (b.estado === "justificada") {
                        const motivo = prompt("¿Por qué no vino? (enfermedad, cita médica…)", m?.motivo ?? "");
                        if (motivo === null) return;
                        marcar(n.id, b.estado, motivo);
                      } else marcar(n.id, b.estado);
                      // Al marcar desde el buscador se limpia para el siguiente niño.
                      if (buscar) { setBuscar(""); buscador.current?.focus(); }
                    }}
                    className={`min-h-12 rounded-xl border px-3 py-2 text-base font-semibold ${m?.estado === b.estado ? b.activo : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                    {b.texto}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {faltan.length > 0 && cuenta("presente") > 0 && (
        <button type="button" onClick={faltantesAusentes} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700">
          Ya terminé: marcar los {faltan.length} sin marcar como &quot;No vino&quot;
        </button>
      )}
    </div>
  );
}
