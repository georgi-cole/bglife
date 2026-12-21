import type { Text } from "./engine.ts";
import type { CityChoice } from "./cityLifeModel.ts";
import type { TrackId } from "./workplaceContent.ts";

export type GuestField = "football" | "tennis" | "volleyball" | "sport" | "music" | "stage" | "screen" | "books" | "art" | "food" | "media" | "science";

export type Guest = {
  id: string;
  name: Text;
  field: GuestField;
  source: string;
  scene: Text;
  setup: Text;
  choices: readonly [CityChoice, CityChoice];
};

type GuestChoice = readonly [label: Text, outcome: Text, workSample?: TrackId];

export function guest(id: string, name: Text, field: GuestField, source: string, scene: Text, setup: Text,
  tryWork: GuestChoice, helpOthers: GuestChoice): Guest {
  const sports = field === "football" || field === "tennis" || field === "volleyball" || field === "sport";
  return { id, name, field, source, scene, setup, choices: [
    { id: "practice", label: tryWork[0], outcome: tryWork[1], stats: sports ? { health: 2, brains: 3 } : { brains: 4, joy: 1 },
      ...(tryWork[2] && { workSample: tryWork[2] }) },
    { id: "share", label: helpOthers[0], outcome: helpOthers[1], stats: { influence: 3, joy: 3 } },
  ] };
}
