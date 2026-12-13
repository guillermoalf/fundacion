"use client";

import { useTransition } from "react";
import { useAviso } from "../../../../_ui/Avisos";
import { estiloBoton } from "../../../../_ui/estilos";
import { eliminarConteoInventario } from "../../acciones";

export default function EliminarConteo({ id, fecha }: { id: string; fecha: string }) {
  const [pend, iniciar] = useTransition();
  const aviso = useAviso();
  return (
    <button type="button" disabled={pend} className={estiloBoton.peligro}
      onClick={() => {
        if (!confirm(`¿Eliminar el conteo del ${fecha}? Se deshace lo que registró (consumos y ajustes) y el inventario vuelve a como estaba. Si después hubo otros conteos, el saldo de hoy cambia.`)) return;
        iniciar(async () => { const r = await eliminarConteoInventario(id); if (r && !r.ok) aviso(r.error, "error"); });
      }}>
      {pend ? "Eliminando…" : "Eliminar conteo"}
    </button>
  );
}
