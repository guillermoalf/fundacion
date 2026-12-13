import { describe, expect, it } from "vitest";
import { normalizarUnidad, unidadPorRevisar } from "./unidades";

describe("unidades del inventario", () => {
  it("reconoce las variantes de Hacienda y de la gente", () => {
    expect(normalizarUnidad("Unid")).toBe("unidad");
    expect(normalizarUnidad(" KG ")).toBe("kilo");
    expect(normalizarUnidad("Galones")).toBe("galón");
    expect(normalizarUnidad("unidd")).toBeNull();
  });
  it("marca la unidad que la categoría no permite", () => {
    expect(unidadPorRevisar("racimo", ["unidad", "kilo"])).toBe(true);
    expect(unidadPorRevisar("kilo", ["unidad", "kilo"])).toBe(false);
    expect(unidadPorRevisar("caja", null)).toBe(false);
  });
});
