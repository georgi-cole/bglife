import { getAvatarName } from "./avatar.ts";
import { cities, inCityBg } from "./cities.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { bilingualName } from "./lifeProfile.ts";
import { pathText as t } from "./pathCatalog.ts";

const careerMilestone = /(?:^work\.switch\.|^degree-|\.growth\.|^special\.(actor\.(release|award)|athlete\.title|creator\.payout|politics\.deliver)|\.(continuation\.finish)$)/;
const personalMilestone = /^(birth-named|child-birth|adoption-complete|family\.marry|wedding-anniversary|relationship-anniversary|legal-guardian-)/;
const craftChoices = new Set(["trace", "both", "apprentice", "woodwork", "design"]);

function spareKeyChoice(entry: Memory) {
  return entry.kind === "choice" && entry.age === 19 && ["stay", "rumi", "shared"].includes(entry.id);
}

export function lifeRecap(life: GameState) {
  const history = [...life.history].reverse();
  const end = history.find(entry => entry.kind === "end");
  const branch = history.find(spareKeyChoice);
  const career = history.find(entry => careerMilestone.test(entry.id) || (entry.kind === "choice" && craftChoices.has(entry.id)))
    ?? history.find(entry => entry.id.startsWith("work-year-") || entry.id.startsWith("special.actor.sign.") || entry.id.startsWith("special.athlete.sign."))
    ?? history.find(entry => entry.startedCareer || entry.id.startsWith("work.accept."));
  const personal = history.find(entry => personalMilestone.test(entry.id));
  const turningPoint = branch ?? history.find(entry => entry.movedTo || (entry.id.includes(".guest-") && entry.kind === "action"))
    ?? history.find(entry => entry.decision && entry.kind !== "end" && entry !== career);
  const chosen = Array.from(new Set([turningPoint, career, personal].filter((entry): entry is Memory => Boolean(entry))));
  if (chosen.length < 2) {
    const anotherMemory = history.find(entry => entry.age > 0 && !chosen.includes(entry)
      && (entry.kind === "choice" || entry.kind === "action" || entry.id.startsWith("school-diploma-")));
    if (anotherMemory) chosen.push(anotherMemory);
  }
  const name = life.profile ? bilingualName(life.profile.name) : getAvatarName(life.avatar);
  const city = cities[life.city].name;
  const birthplace = cities[life.birthCity].name;
  const place = life.birthCity === life.city ? city : t(`${birthplace.bg} → ${city.bg}`, `${birthplace.en} → ${city.en}`);
  const summary = t(`${life.age} г. · ${place.bg}`, `Age ${life.age} · ${place.en}`);
  return { name, summary, end, moments: chosen.sort((a, b) => a.age - b.age) };
}

export function nextLifeAmbition(life: GameState): { title: Text; detail: Text } {
  const branch = life.history.find(spareKeyChoice);
  if (branch?.id === "stay") return {
    title: t("Другият избор пред резервния ключ", "Take the other route at the spare key"),
    detail: t("Избери Трявна за новия живот. На 19 вземи ключа на Руми и потърси първата си задача по тестване в Младост.",
      "Choose Tryavna for the new life. At 19, take Rumi’s key and work toward your first testing assignment in Mladost."),
  };
  if (branch) return {
    title: t("Първа самостоятелна поръчка", "Take your first independent commission"),
    detail: t("Избери Трявна и остани при Стефан на 19. В работилницата покажи какво можеш и поеми поръчка на свое име.",
      "Choose Tryavna and take Stefan’s apprenticeship at 19. Build a record at the workshop and take a commission under your own name."),
  };
  const lastGrowth = [...life.history].reverse().find(entry => entry.id.includes(".growth."));
  if (lastGrowth?.id.includes(".specialist.")) return {
    title: t("Подготви следващия колега", "Train the next person on the team"),
    detail: t("Вземи постоянна работа в новия град. След година с добро представяне избери наставничеството.",
      "Find a permanent job in your new town. After a year of strong performance, choose mentoring."),
  };
  if (life.history.some(entry => entry.id.startsWith("special.actor.sign."))) return {
    title: t("От тренировка до първи мач", "Go from training to a first match"),
    detail: t("Отвори „Спорт“ в специалните кариери. Избери дисциплина и се подготви за клубна проба.",
      "Open Sport in special careers. Pick a discipline and train for your first club tryout."),
  };
  return {
    title: t("От първа работа до своя задача", "Go from a first job to your own assignment"),
    detail: t(`Започни ${inCityBg(life.birthCity)} или остави града на случайността. Изпълни работна задача и запази пример за CV.`,
      `Start in ${cities[life.birthCity].name.en} or leave the birthplace to chance. Complete a work task and keep a sample for your CV.`),
  };
}
