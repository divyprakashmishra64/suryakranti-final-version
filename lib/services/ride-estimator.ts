import { energyAssumptions, gridFactors } from "./carbon-methodology";

export type GreenMode = "metro" | "bus" | "bike";
type Mode = GreenMode | "car";

export const greenModes: GreenMode[] = ["metro", "bus", "bike"];

// Illustrative inputs for the preview. Production fares, speeds and emission
// factors should be sourced or calibrated per operator, route, and occupancy.
export const assumptions: Record<Mode, {
  baseRupees: number; rupeesPerKm: number; kmPerHour: number; waitMinutes: number; kgPerKm: number;
}> = {
  metro: { baseRupees: 24, rupeesPerKm: 2.5, kmPerHour: 28, waitMinutes: 7, kgPerKm: energyAssumptions.metroKwhPerPassengerKm * gridFactors.projectDefault },
  bus: { baseRupees: 12, rupeesPerKm: 1.5, kmPerHour: 19, waitMinutes: 8, kgPerKm: 0.047 },
  bike: { baseRupees: 10, rupeesPerKm: 1.8, kmPerHour: 16, waitMinutes: 3, kgPerKm: 0.009 },
  car: { baseRupees: 35, rupeesPerKm: 11, kmPerHour: 23, waitMinutes: 3, kgPerKm: 0.182 },
};

export function estimateRide(km: number, mode: Mode) {
  const input = assumptions[mode];
  return {
    minutes: Math.round(input.waitMinutes + (km / input.kmPerHour) * 60),
    rupees: Math.round(input.baseRupees + input.rupeesPerKm * km),
    carbon: input.kgPerKm * km,
  };
}
