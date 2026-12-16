import Volver from "./Volver";
import type { ReactNode } from "react";

export type Miga = { etiqueta: string; href?: string };

/** Flecha para volver (en los registros) + título de la página + acciones a la derecha. */
export default function Encabezado({ migas = [], titulo, descripcion, acciones }: { migas?: Miga[]; titulo: string; descripcion?: ReactNode; acciones?: ReactNode }) {
  // La página de arriba (la última miga con enlace): adonde vuelve la flecha si se entró directo.
  const respaldo = [...migas].reverse().find((m) => m.href)?.href;
  return (
    <div className="mb-6 space-y-2">
      {/* Dentro de un registro: solo una flecha que vuelve a donde se estaba (no la ruta completa ni el Inicio). */}
      {respaldo && <Volver respaldo={respaldo} />}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{titulo}</h1>
          {descripcion && <p className="mt-1 max-w-3xl text-slate-600">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
      </div>
    </div>
  );
}
