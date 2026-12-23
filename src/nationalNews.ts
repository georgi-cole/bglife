import type { Text } from "./engine.ts";
import { lifeDraw } from "./mortality.ts";
import { nationalNewsArchive } from "./nationalNewsArchive.ts";
import { nationalNewsCatalogue, type SatireHeadline } from "./nationalNewsCatalogue.ts";
import { newsCategories, type Headline, type NewsCategory } from "./content/moduleSchema.ts";
import { getContentModule } from "./content/modules.ts";

const labels: Record<NewsCategory, Text> = {
  politics: { bg: "Политика", en: "Politics" },
  society: { bg: "Общество", en: "Society" },
  online: { bg: "Мрежата", en: "Online" },
  music: { bg: "Музика", en: "Music" },
  screen: { bg: "Телевизия и сцена", en: "Screen and stage" },
  sport: { bg: "Спорт", en: "Sport" },
};

const fromTuple = ([id, bg, en]: SatireHeadline): Headline => ({ id, bg, en });
const bulletin = ({ id, bg, en }: Headline, category: NewsCategory) => ({ id, category: labels[category], headline: { bg, en } });

function isPublishedHeadline({ id, bg, en }: Headline) {
  return id !== "milkov" && !/Милен Цветков/iu.test(bg) && !/Milen Tsvetkov/iu.test(en);
}

export function nationalNews(seed: number, age: number) {
  if (!Number.isInteger(age) || age < 1) return null;
  const offset = Math.floor(lifeDraw(seed, 0, 0xdc97419f) * newsCategories.length);
  const position = (age - 1) + offset;
  const category = newsCategories[position % newsCategories.length];
  // Two archive stories and one regular story per topic in every three rounds.
  const round = Math.floor(position / newsCategories.length);
  const group = Math.floor(round / 3);
  const turn = round % 3;
  const archive = turn < 2;
  const news = getContentModule("national-news", "national-news");
  const livePool = news?.[archive ? "archive" : "regular"][category].filter(isPublishedHeadline);
  const pool = livePool?.length ? livePool : (archive ? nationalNewsArchive[category] : nationalNewsCatalogue[category]);
  if (!pool.length) return null;
  const edition = archive ? group * 2 + turn : group;
  const rotation = Math.floor(lifeDraw(seed, offset, 0x1829c917) * pool.length);
  const step = pool.length % 5 === 0 ? 1 : 5;
  const headline = pool[(edition * step + rotation) % pool.length];
  return bulletin("id" in headline ? headline : fromTuple(headline), category);
}

export function nationalBulletins(seed: number, age: number, current: boolean) {
  const latest = current ? getContentModule("national-news", "national-news")?.latest?.filter(isPublishedHeadline) : undefined;
  if (latest?.length) return latest.map(headline => bulletin(headline, headline.category));
  const edition = nationalNews(seed, age);
  return edition ? [edition] : [];
}
