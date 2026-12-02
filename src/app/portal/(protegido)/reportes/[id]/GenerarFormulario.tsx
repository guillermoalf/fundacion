"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useAviso } from "../../../_ui/Avisos";
import { estiloBoton } from "../../../_ui/estilos";
import { generarFormularioOficial } from "../acciones";

/** Genera el formulario oficial con el siguiente consecutivo, lo descarga y lo deja en el historial. */
export default function GenerarFormulario({ id, desde, hasta, periodo }: { id: string; desde: string; hasta: string; periodo: string }) {
  const [pend, iniciar] = useTransition();
  const aviso = useAviso();
  const router = useRouter();
  return (
    <button type="button" disabled={pend} className={estiloBoton.primario}
      onClick={() => {
        if (!confirm(`¿Generar el formulario oficial ${periodo}? Se le asigna el siguiente consecutivo y queda en el historial.`)) return;
        iniciar(async () => {
          const r = await generarFormularioOficial(id, desde, hasta);
          if (!r.ok) return aviso(r.error, "error");
          aviso(`Formulario ${r.consecutivo} generado.`, "exito");
          window.location.href = r.archivo;
          router.refresh();
        });
      }}>
      {pend ? "Generando…" : "Generar formulario oficial"}
    </button>
  );
}
