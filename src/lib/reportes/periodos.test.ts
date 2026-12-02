import { describe, expect, it } from "vitest";
import { periodosRapidos } from "./periodos";

describe("atajos de período", () => {
  it("calcula semanas de lunes a domingo y meses completos", () => {
    const p = Object.fromEntries(periodosRapidos("2026-12-02").map((x) => [x.texto, [x.desde, x.hasta]]));
    expect(p["Esta semana"]).toEqual(["2026-11-30", "2026-12-02"]);
    expect(p["Semana pasada"]).toEqual(["2026-11-23", "2026-11-29"]);
    expect(p["Mes pasado"]).toEqual(["2026-11-01", "2026-11-30"]);
    expect(p["Últimos 2 meses"]).toEqual(["2026-10-03", "2026-12-02"]);
  });
});
