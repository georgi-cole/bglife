import { culturalJobs } from "./culturalJobs.ts";
import { productionJobs } from "./productionJobs.ts";
import { professionalJobs } from "./professionalJobs.ts";
import { publicFacingJobs } from "./publicFacingJobs.ts";
import { transportJobs } from "./transportJobs.ts";
import type { WorkScenario } from "../workplaceContent.ts";

const cases: Readonly<Record<string, WorkScenario[]>> = {
  ...culturalJobs, ...productionJobs, ...professionalJobs, ...publicFacingJobs, ...transportJobs,
};

const positionAliases: Readonly<Record<string, string>> = {
  "sofia-shop": "shop", "tryavna-shop": "shop",
  "sofia-library": "library", "tryavna-library": "library", "sofia-bookshop": "bookshop",
  "sofia-cafe": "cafe",
  "sofia-doctor": "doctor", "sofia-nurse": "nurse", "tryavna-nurse": "nurse",
  "local-hotel": "reception", "tryavna-reception": "reception",
  "sofia-qa": "qa", "local-software": "qa",
};

export function positionScenarios(job: string): readonly WorkScenario[] {
  const regional = /^(shop|library|cafe|doctor|nurse)-/.exec(job)?.[1];
  return cases[positionAliases[job] ?? regional ?? job] ?? [];
}
