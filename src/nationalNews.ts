import type { Text } from "./engine.ts";
import { lifeDraw } from "./mortality.ts";
import { nationalNewsArchive } from "./nationalNewsArchive.ts";
import { nationalNewsCatalogue } from "./nationalNewsCatalogue.ts";

type Category = keyof typeof nationalNewsCatalogue;
const categories = Object.keys(nationalNewsCatalogue) as Category[];
const labels: Record<Category, Text> = {
  politics: { bg: "Политика", en: "Politics" },
  society: { bg: "Общество", en: "Society" },
  online: { bg: "Мрежата", en: "Online" },
  music: { bg: "Музика", en: "Music" },
  screen: { bg: "Телевизия и сцена", en: "Screen and stage" },
  sport: { bg: "Спорт", en: "Sport" },
};

export function nationalNews(seed: number, age: number) {
  if (!Number.isInteger(age) || age < 1) return null;
  const offset = Math.floor(lifeDraw(seed, 0, 0xdc97419f) * categories.length);
  const position = (age - 1) + offset;
  const category = categories[position % categories.length];
  // Two archive stories and one regular story per topic in every three rounds.
  const round = Math.floor(position / categories.length);
  const group = Math.floor(round / 3);
  const turn = round % 3;
  const archive = turn < 2;
  const pool = archive ? nationalNewsArchive[category] : nationalNewsCatalogue[category];
  const edition = archive ? group * 2 + turn : group;
  const rotation = Math.floor(lifeDraw(seed, offset, 0x1829c917) * pool.length);
  const [id, bg, en] = pool[(edition * 5 + rotation) % pool.length];
  return { id, category: labels[category], headline: { bg, en } };
}
