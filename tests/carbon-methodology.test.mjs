import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// Compile the dependency-free calculator types with the project's existing TypeScript version.
const source = await readFile(new URL("../lib/services/carbon-methodology.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const calculator = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

const input = {
  passengerKm: 10,
  modes: [{ share: 0.75, kgPerPassengerKm: 0.2, relativeDistance: 1 }, { share: 0.25, kgPerPassengerKm: 0, relativeDistance: 1 }],
  projectKwh: 0.6, gridFactor: calculator.gridFactors.projectDefault, projectFuelKg: 0.05, leakageKg: 0.1,
};

test("carbon estimates subtract electricity, fuel and leakage in kilograms", () => {
  const breakdown = calculator.calculateCarbon(input);
  assert.ok(Math.abs(breakdown.baselineKg - 1.5) < 1e-10);
  assert.ok(Math.abs(breakdown.electricityKg - 0.405) < 1e-10);
  assert.ok(Math.abs(breakdown.netKg - 0.945) < 1e-10);
  const higherGrid = { ...input, gridFactor: calculator.gridFactors.baselineScenario };
  assert.ok(calculator.calculateCarbon(higherGrid).netKg < breakdown.netKg);
});

test("invalid inputs fail and negative estimates retain their sign", () => {
  assert.throws(() => calculator.calculateCarbon({ ...input, projectKwh: Number.NaN }), RangeError);
  assert.throws(() => calculator.calculateCarbon({ ...input, modes: [{ ...input.modes[0], share: 0.5 }] }), RangeError);
  assert.throws(() => calculator.journeyCarbonScenario(-1, 2, input.gridFactor), RangeError);
  assert.ok(calculator.calculateCarbon({ ...input, projectKwh: 10 }).netKg < 0);
});
