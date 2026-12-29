export const guideCopy = {
  title: { bg: "Как се играе", en: "How to play" },
  intro: {
    bg: "Започни случаен живот или избери име, роден град и талант. Историята започва от раждането.",
    en: "Start a random life or choose a name, birthplace and talent. Your story begins at birth.",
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
  { id: "career", title: { bg: "Училище / Кариера", en: "Education / Career" }, description: {
    bg: "Избери училище. От 18 г. следвай или търси работа.", en: "Choose a school. From 18, study or look for work.",
  } },
  { id: "people", title: { bg: "Хора", en: "People" }, description: {
    bg: "Отвори профил на близък, потърси запознанство или виж семейството и наследството.", en: "Open a person's profile, find a date or view family and legacy.",
  } },
  { id: "assets", title: { bg: "Пари", en: "Money" }, description: {
    bg: "Виж бюджета и банката, намери жилище или управлявай притежанията си.", en: "Check your budget and bank, find a home or manage possessions.",
  } },
  { id: "more", title: { bg: "Дейности", en: "Activities" }, description: {
    bg: "Намери болницата, спорта, пътуванията, местните занимания и правосъдието.", en: "Find health care, sport, travel, local activities and justice.",
  } },
  { id: "activity", title: { bg: "Показатели", en: "Life stats" }, description: {
    bg: "Следи здравето, визията, радостта, ума и влиянието си под менюто.",
    en: "Watch your health, looks, joy, brains and influence below the controls.",
  } },
] as const;
