export const guideCopy = {
  title: { bg: "Как се играе", en: "How to play" },
  intro: {
    bg: "Избери име, роден град и талант. Историята ти започва от раждането.",
    en: "Choose a name, birthplace and talent. Your story begins at birth.",
  },
  yearTitle: { bg: "Година по година", en: "One year at a time" },
  year: {
    bg: "Натисни „+1 година“, за да пораснеш. Случките и решенията ти остават в дневника.",
    en: "Tap “+1 year” to grow older. The journal keeps a record of what happens and what you decide.",
  },
  sample: { bg: "Пробен дневник", en: "Sample journal" },
  reset: { bg: "Отначало", en: "Reset example" },
  topicsTitle: { bg: "Между рождените дни", en: "Between birthdays" },
} as const;

export const guideSample = [
  { bg: "Родих се в Пловдив.", en: "I was born in Plovdiv." },
  { bg: "Казах първата си дума.", en: "I said my first word." },
  { bg: "Проходих в парка с мама.", en: "I took my first steps in the park with Mum." },
] as const;

export const guideTopics = [
  { id: "career", title: { bg: "Даскало / Кариера", en: "Education / Career" }, description: {
    bg: "Избери училище. От 18 г. следвай или търси работа.", en: "Choose a school. From 18, study or look for work.",
  } },
  { id: "people", title: { bg: "Хора", en: "People" }, description: {
    bg: "Виж се с близки, създавай приятелства и връзки.", en: "Spend time with family, make friends and build relationships.",
  } },
  { id: "more", title: { bg: "Още", en: "More" }, description: {
    bg: "Открий занимания и места за посещение.", en: "Find activities and places to visit.",
  } },
  { id: "activity", title: { bg: "Показатели", en: "Life stats" }, description: {
    bg: "Следи здравето, визията, радостта, ума и влиянието си под менюто.",
    en: "Watch your health, looks, joy, brains and influence below the controls.",
  } },
] as const;
