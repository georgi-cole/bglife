import type { City } from "./cities.ts";
import type { Job, Program, School } from "./pathCatalog.ts";
import { specialCareers } from "./specialCareerCatalog.ts";
import type { SpecialCareerId } from "./specialCareerTypes.ts";
import { moduleText } from "./content/modules.ts";

export function describeSchool(school: School): School {
  return { ...school, name: moduleText("schools", `${school.id}.name`, school.name),
    ...(school.profile && { profile: moduleText("schools", `${school.id}.profile`, school.profile) }) };
}

export function describeProgram(program: Program): Program {
  return { ...program, title: moduleText("university", `${program.id}.title`, program.title),
    institution: moduleText("university", `${program.id}.institution`, program.institution) };
}

export function describeJob(city: City, job: Job): Job {
  const key = `${city}.${job.id}`;
  return { ...job, title: moduleText("work", `${key}.title`, job.title),
    employer: moduleText("work", `${key}.employer`, job.employer) };
}

export function describeSpecialCareer(id: SpecialCareerId) {
  const career = specialCareers[id];
  return { ...career, title: moduleText("special-careers", `${id}.title`, career.title),
    summary: moduleText("special-careers", `${id}.summary`, career.summary) };
}
