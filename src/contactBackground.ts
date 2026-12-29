import { cities, inCityBg, type City } from "./cities.ts";
import type { AvatarPresentation } from "./avatar.ts";
import type { GameState, Text } from "./engine.ts";
import { bilingualName, generatedName } from "./lifeProfile.ts";
import { lifeDraw } from "./mortality.ts";
import { personSeed, type ContactBackground, type PeopleId } from "./peopleIdentity.ts";
import { regionalLife } from "./regionalLife.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export function nextPersonalContact(life: GameState) {
  return Object.keys(life.lifeSystems.family.individuals ?? {})
    .reduce((max, id) => Math.max(max, Number(id.slice(6))), 0) + 1;
}

export function contactBackground(life: GameState, id: PeopleId, age: number, gender: AvatarPresentation,
  origin: City, interest: Text): ContactBackground {
  const seed = personSeed(life.seed, id);
  const draw = (stream: number) => lifeDraw(seed, 0, stream);
  const familyStories = [
    t(`В семейството още се срещат ${inCityBg(origin)} за рождени дни. Последния път носили ${regionalLife(origin).food.bg}.`,
      `The family still gets together around ${cities[origin].name.en} for birthdays. Last time someone brought ${regionalLife(origin).food.en}.`),
    t(`Пази семейни снимки от разходки и празници около ${cities[origin].name.bg}.`,
      `Keeps family photographs from outings and celebrations around ${cities[origin].name.en}.`),
    t(`Покрай семейството познава ${regionalLife(origin).district.bg}.`, `Family life made them familiar with ${regionalLife(origin).district.en}.`),
  ];
  const hadPartner = age >= 23 && draw(12) < Math.min(.86, .32 + (age - 23) * .026);
  const childCount = hadPartner && age >= 25 && draw(13) < Math.min(.75, .27 + (age - 25) * .027) ? 1 + Number(age >= 33 && draw(15) < .44) : 0;
  const oldest = Math.floor((age - 21) * (0.25 + .65 * draw(17)));
  const childAges = Array.from({ length: childCount }, (_, index) => Math.max(0, oldest - 3 * index));
  const homeDraw = draw(19);
  const home = age >= 26 && homeDraw < .20 ? "inherited"
    : age >= 29 && homeDraw < Math.min(.7, .38 + (age - 29) * .012) ? "owned"
      : age < 25 || homeDraw > .86 ? "family" : "lease";
  return {
    origin, interest, family: familyStories[Math.floor(draw(20) * familyStories.length)], home, car: age >= 22 && draw(21) < .53, childAges,
    ...(hadPartner && { former: { name: bilingualName(generatedName((seed ^ 0x85ebca6b) >>> 0, gender === "female" ? "male" : "female")),
      married: age >= 29 && draw(22) < .54 } }),
  };
}

export const backgroundHome: Record<ContactBackground["home"], Text> = {
  family: t("Живее в семейно жилище", "Lives in a family home"),
  lease: t("Живее под наем", "Rents a home"),
  owned: t("Има собствено жилище", "Owns a home"),
  inherited: t("Има дял в наследствен имот", "Owns a share of inherited property"),
};
