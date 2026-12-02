import { describe, expect, it } from "vitest";
import { movimientoPorConteo } from "./inventario";

describe("conteo semanal de inventario", () => {
  it("lo que falta es consumo", () => expect(movimientoPorConteo(105, 10)).toEqual({ tipo: "salida", cantidad: 95 }));
  it("si queda más de lo esperado es un ajuste", () => expect(movimientoPorConteo(3, 5.5)).toEqual({ tipo: "ajuste", cantidad: 2.5 }));
  it("sin diferencia no hay movimiento", () => expect(movimientoPorConteo(4.1, 4.1)).toBeNull());
  it("redondea a 3 decimales", () => expect(movimientoPorConteo(0.3, 0.1)).toEqual({ tipo: "salida", cantidad: 0.2 }));
});
