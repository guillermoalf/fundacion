"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { rutaAnterior } from "./rutas";

/**
 * Flecha para volver a la página donde se estaba antes de abrir esta (la lista con sus filtros, la ficha anterior…);
 * las pestañas o meses dentro de la misma ficha no cuentan.
 * Si se entró directo (sin historial en el portal), va a `respaldo` (la página de arriba), nunca al Inicio.
 */
export default function Volver({ respaldo }: { respaldo: string }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Volver" title="Volver"
      onClick={() => {
        // Vuelve a la página anterior (la lista con sus filtros, la ficha de donde venía), nunca a la pestaña anterior de la misma ficha.
        router.push(rutaAnterior() ?? respaldo);
      }}
      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50">
      <ArrowLeft aria-hidden className="h-5 w-5" />
    </button>
  );
}
