"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/**
 * Flecha para volver al lugar exacto donde se estaba (la lista con sus filtros, la ficha anterior…).
 * Si se entró directo (sin historial en el portal), va a `respaldo` (la página de arriba), nunca al Inicio.
 */
export default function Volver({ respaldo }: { respaldo: string }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Volver" title="Volver"
      onClick={() => {
        // El menú cuenta las páginas del portal visitadas en esta pestaña: si hay una anterior, se vuelve a ella.
        let pasos = 0;
        try { pasos = Number(sessionStorage.getItem("fcf:pasos") ?? 0); } catch { /* sin almacenamiento */ }
        if (pasos > 1 && window.history.length > 1) router.back();
        else router.push(respaldo);
      }}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50">
      <ArrowLeft aria-hidden className="h-5 w-5" />
    </button>
  );
}
