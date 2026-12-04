import { describe, expect, it } from "vitest";

import {
  conversorDeUnidadesCalculator,
  convertUnits,
} from "@/calculators/general/conversor-de-unidades";

import { testContext } from "./helpers";

describe("conversor de unidades", () => {
  it("convierte temperatura Celsius a Fahrenheit", () => {
    const resultado = convertUnits("temperatura", 25, "celsius", "fahrenheit");

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.value).toBe(77);
      expect(resultado.formula).toContain("9/5");
    }
  });

  it("convierte temperatura Celsius a Kelvin y Fahrenheit a Celsius", () => {
    const celsiusKelvin = convertUnits("temperatura", 0, "celsius", "kelvin");
    const fahrenheitCelsius = convertUnits(
      "temperatura",
      212,
      "fahrenheit",
      "celsius",
    );

    expect(celsiusKelvin.ok && celsiusKelvin.value).toBe(273.15);
    expect(fahrenheitCelsius.ok && fahrenheitCelsius.value).toBe(100);
  });

  it("rechaza temperaturas bajo el cero absoluto", () => {
    const resultado = convertUnits("temperatura", -300, "celsius", "kelvin");

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.message).toContain("cero absoluto");
    }
  });

  it("convierte longitud con factores exactos", () => {
    const millaMetro = convertUnits("longitud", 1, "mi", "m");
    const millaKilometro = convertUnits("longitud", 1, "mi", "km");
    const pulgadaCentimetro = convertUnits("longitud", 1, "in", "cm");

    expect(millaMetro.ok && millaMetro.value).toBe(1609.344);
    expect(millaKilometro.ok && millaKilometro.value).toBe(1.609344);
    expect(pulgadaCentimetro.ok && pulgadaCentimetro.value).toBe(2.54);
  });

  it("convierte masa y datos digitales", () => {
    const libraKilogramo = convertUnits("masa", 1, "lb", "kg");
    const kilogramoLibra = convertUnits("masa", 1, "kg", "lb");
    const gibibyteMebibyte = convertUnits("datos", 1, "GiB", "MiB");
    const gigabyteMegabyte = convertUnits("datos", 1, "GB", "MB");

    expect(libraKilogramo.ok && libraKilogramo.value).toBe(0.45359237);
    expect(kilogramoLibra.ok && kilogramoLibra.value).toBeCloseTo(
      2.2046226218,
      8,
    );
    expect(gibibyteMebibyte.ok && gibibyteMebibyte.value).toBe(1024);
    expect(gigabyteMegabyte.ok && gigabyteMegabyte.value).toBe(1000);
  });

  it("convierte velocidad, volumen y área", () => {
    const kmhMps = convertUnits("velocidad", 36, "kmh", "mps");
    const galonImperialLitro = convertUnits("volumen", 1, "gal-uk", "l");
    const acreMetroCuadrado = convertUnits("area", 1, "ac", "m2");
    const hectareaMetroCuadrado = convertUnits("area", 1, "ha", "m2");

    expect(kmhMps.ok && kmhMps.value).toBe(10);
    expect(galonImperialLitro.ok && galonImperialLitro.value).toBe(4.54609);
    expect(acreMetroCuadrado.ok && acreMetroCuadrado.value).toBe(4046.8564224);
    expect(hectareaMetroCuadrado.ok && hectareaMetroCuadrado.value).toBe(10000);
  });

  it("no acepta unidades de otra categoría", () => {
    const resultado = convertUnits("masa", 1, "m", "kg");

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.message).toContain("no pertenece a la categoría");
    }
  });

  it("no devuelve NaN ni Infinity con valores no finitos", () => {
    const resultado = convertUnits("longitud", Number.NaN, "m", "km");
    const infinito = convertUnits("longitud", Number.POSITIVE_INFINITY, "m", "km");

    expect(resultado.ok).toBe(false);
    expect(infinito.ok).toBe(false);
  });

  it("advierte que no convierte monedas", () => {
    const resultado = conversorDeUnidadesCalculator.calculate(
      {
        categoria: "longitud",
        valor: 1,
        unidadOrigen: "m",
        unidadDestino: "km",
      },
      testContext(),
    );

    expect(
      resultado.warnings.some(
        (warning) =>
          warning.severity === "info" && warning.message.includes("monedas"),
      ),
    ).toBe(true);
    expect(
      resultado.warnings.some((warning) => warning.message.includes("TRM")),
    ).toBe(true);
    expect(resultado.headline[0]?.value).toBe(0.001);
  });

  it("coacciona el valor del formulario y valida la categoría", () => {
    const { schema } = conversorDeUnidadesCalculator;

    const parseado = schema.safeParse({
      categoria: "temperatura",
      valor: "25",
      unidadOrigen: "celsius",
      unidadDestino: "fahrenheit",
    });

    expect(parseado.success).toBe(true);
    if (parseado.success) {
      expect(parseado.data.valor).toBe(25);
    }
    expect(
      schema.safeParse({
        categoria: "moneda",
        valor: 1,
        unidadOrigen: "m",
        unidadDestino: "km",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        categoria: "longitud",
        valor: Number.NaN,
        unidadOrigen: "m",
        unidadDestino: "km",
      }).success,
    ).toBe(false);
  });
});
