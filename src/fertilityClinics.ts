import { cities } from "./cities.ts";
import type { City, GameState, Text } from "./engine.ts";
import type { ActivityBranch } from "./lifeActivities.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export type FertilityService = "checkup" | "treatment" | "iui" | "ivf" | "donor-ivf";
type FertilityClinic = {
  id: string;
  city: City;
  name: Text;
  description: Text;
  costs: Partial<Record<FertilityService, number>>;
  donorLimit?: { age: number; health: number };
};

export const fertilityClinics: readonly FertilityClinic[] = [
  { id: "yasna", city: "sofia", name: t("Ясен хоризонт", "Clear Horizon"),
    description: t("Пълен набор от услуги и донорска програма за случаи, изискващи специализирана оценка.",
      "Full service range and a donor program for cases needing specialist review."),
    costs: { checkup: 13000, treatment: 20000, iui: 49000, ivf: 315000, "donor-ivf": 475000 },
    donorLimit: { age: 53, health: 65 } },
  { id: "hills", city: "plovdiv", name: t("Три хълма", "Three Hills"),
    description: t("Консултации, проследяване, инсеминация и двете инвитро програми.",
      "Consultations, follow-up, insemination, and both IVF programs."),
    costs: { checkup: 10000, treatment: 17000, iui: 41000, ivf: 262000, "donor-ivf": 410000 },
    donorLimit: { age: 51, health: 50 } },
  { id: "garden", city: "varna", name: t("Синя градина", "Blue Garden"),
    description: t("Консултации, проследяване, инсеминация и двете инвитро програми.",
      "Consultations, follow-up, insemination, and both IVF programs."),
    costs: { checkup: 9500, treatment: 16500, iui: 39000, ivf: 248000, "donor-ivf": 390000 },
    donorLimit: { age: 50, health: 45 } },
  { id: "water", city: "burgas", name: t("Тиха вода", "Still Water"),
    description: t("Консултации, проследяване, инсеминация и инвитро със собствени яйцеклетки.",
      "Consultations, follow-up, insemination, and IVF with your own eggs."),
    costs: { checkup: 8700, treatment: 15500, iui: 35000, ivf: 228000 } },
  { id: "stone", city: "gabrovo", name: t("Бял камък", "White Stone"),
    description: t("Местен кабинет за консултации и проследяване. Инсеминация и инвитро се предлагат в други центрове.",
      "Local office for consultations and follow-up. Other clinics offer insemination and IVF."),
    costs: { checkup: 6800, treatment: 13800 } },
  { id: "plane", city: "pleven", name: t("Северна градина", "Northern Garden"),
    description: t("Консултации, проследяване и инсеминация.",
      "Consultations, follow-up, and insemination."),
    costs: { checkup: 7800, treatment: 14700, iui: 32000 } },
];

export function clinicBranch(clinic: FertilityClinic): ActivityBranch {
  const town = cities[clinic.city].name;
  return { id: "fertility-clinic." + clinic.id,
    label: t(clinic.name.bg + " · " + town.bg, clinic.name.en + " · " + town.en),
    description: clinic.description };
}

export function clinicTravelCost(s: GameState, clinic: FertilityClinic) {
  return s.city === clinic.city ? 0 : 6500;
}

export function clinicServiceBlock(s: GameState, clinic: FertilityClinic, service: FertilityService): Text | null {
  if (clinic.costs[service] === undefined) return t("Този център не предлага процедурата.", "This centre does not offer that procedure.");
  const limits = clinic.donorLimit;
  if (service !== "donor-ivf" || !limits) return null;
  if (s.age > limits.age) return t(
    `Тази клиника приема за донорско инвитро до ${limits.age} г. включително в играта. Провери друг център.`,
    `This clinic accepts donor IVF up to age ${limits.age} inclusive in the game. Check another centre.`);
  if (s.stats.health < limits.health) return t(
    `В играта тази клиника изисква поне ${limits.health}% здраве. Твоето здраве е ${s.stats.health}%.`,
    `This clinic requires at least ${limits.health}% Health in the game. Your Health is ${s.stats.health}%.`);
  return null;
}
