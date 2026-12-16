"use client";

import { useTransition } from "react";
import { useAviso } from "../../../_ui/Avisos";
import { estiloBoton } from "../../../_ui/estilos";
import { eliminarCompra } from "../acciones";

export default function EliminarCompra({ id, factura, creados }: { id: string; factura: string; creados: number }) {
  const [pend, iniciar] = useTransition();
  const aviso = useAviso();
  return (
    <button type="button" disabled={pend} className={estiloBoton.peligro}
      onClick={() => {
        const activos = creados ? ` y ${creados === 1 ? "el activo que creó" : `los ${creados} activos que creó`}` : "";
        if (!confirm(`¿Eliminar la factura N.º ${factura}? Se borra con lo que entró al inventario${activos}. No se puede deshacer.`)) return;
        iniciar(async () => { const r = await eliminarCompra(id); if (r && !r.ok) aviso(r.error, "error"); });
      }}>
      {pend ? "Eliminando…" : "Eliminar compra"}
    </button>
  );
}
