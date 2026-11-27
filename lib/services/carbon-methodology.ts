export const carbonSources = {
  unfccc: "https://cdm.unfccc.int/methodologies/DB/843N43AMQABLW2JVKINQ91F50B9UNC",
  modalShift: "https://cdm.unfccc.int/Reference/catalogue/document?doc_id=000003602",
  cea: "https://cea.nic.in/cdm-co2-baseline-view?lang=en&mappingId=234",
  bee: "https://beeindia.gov.in/sites/default/files/2024-07/Detailed%20Procedure%20for%20Compliance%20Procedure%20under%20CCTS.pdf",
};

// tCO₂/MWh equals kg CO₂/kWh. The second factor is a sensitivity input;
// BEE's procedure requires the applicable CEA factor for the chosen baseline year.
export const gridFactors = { ceaV22: 0.675, baselineScenario: 0.727 } as const;

type BaselineMode = { share: number; kgPerPassengerKm: number; relativeDistance: number };

export function calculateCarbon(input: {
  passengerKm: number;
  modes: BaselineMode[];
  projectKwh: number;
  gridFactor: number;
  projectFuelKg: number;
  leakageKg: number;
}) {
  const { passengerKm, modes, projectKwh, gridFactor, projectFuelKg, leakageKg } = input;
  const values = [passengerKm, projectKwh, gridFactor, projectFuelKg, leakageKg,
    ...modes.flatMap(({ share, kgPerPassengerKm, relativeDistance }) => [share, kgPerPassengerKm, relativeDistance])];
  if (values.some((value) => !Number.isFinite(value) || value < 0)
    || Math.abs(modes.reduce((total, { share }) => total + share, 0) - 1) > 0.00001) {
    throw new RangeError("Carbon activity data must be non-negative and baseline shares must total 1");
  }
  const baselineKg = passengerKm * modes.reduce((total, mode) =>
    total + mode.share * mode.kgPerPassengerKm * mode.relativeDistance, 0);
  const electricityKg = projectKwh * gridFactor;
  const projectKg = electricityKg + projectFuelKg;
  return { baselineKg, electricityKg, projectKg, leakageKg, netKg: baselineKg - projectKg - leakageKg };
}

export function metroCarbonScenario(km: number, gridFactor: number) {
  return calculateCarbon({
    passengerKm: km,
    modes: [
      { share: .55, kgPerPassengerKm: .15, relativeDistance: 1.15 },
      { share: .30, kgPerPassengerKm: .075, relativeDistance: 1.05 },
      { share: .15, kgPerPassengerKm: 0, relativeDistance: 1 },
    ],
    projectKwh: km * .06, gridFactor, projectFuelKg: 0, leakageKg: km * .005,
  });
}
