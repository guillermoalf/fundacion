"use client";

import { useActionState, useState } from "react";
import { BotonEnviar, FormularioAccion, MensajeError, Seleccion } from "../../../../_ui/Formulario";
import { estiloBoton } from "../../../../_ui/estilos";
import { eliminarProducto } from "../../acciones";

/** Eliminar un producto. Si tiene compras, se escoge a qué producto pasan (sus movimientos y saldo van con ellas). */
export default function EliminarProducto({ id, nombre, conCompras, otros }: { id: number; nombre: string; conCompras: boolean; otros: { valor: number; texto: string }[] }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, pendiente] = useActionState(eliminarProducto, null);
  if (!abierto) return <button type="button" className={estiloBoton.peligro} onClick={() => setAbierto(true)}>Eliminar producto</button>;
  return (
    <FormularioAccion accion={accion} estado={estado} pendiente={pendiente} reiniciar={false} className="space-y-4 rounded-xl border border-red-200 bg-red-50 p-4"
      onSubmit={(e) => { if (!confirm(`¿Eliminar «${nombre}»? No se puede deshacer.`)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      {conCompras ? (
        <>
          <p className="text-red-900">Este producto tiene compras. Escoja a cuál producto pasan: sus compras, entradas, salidas y conteos se mueven ahí y el saldo se suma.</p>
          <Seleccion etiqueta="Pasar sus compras a" name="reemplazo" opciones={otros} vacio="Elija el producto…" required />
        </>
      ) : (
        <p className="text-red-900">Se elimina el producto con sus movimientos de inventario. No tiene compras registradas.</p>
      )}
      <MensajeError estado={estado} />
      <div className="flex gap-2">
        <BotonEnviar variante="peligro">Eliminar</BotonEnviar>
        <button type="button" className={estiloBoton.secundario} onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
    </FormularioAccion>
  );
}
