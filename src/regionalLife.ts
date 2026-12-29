import type { City } from "./cities.ts";
import { cityCulture, voices } from "./cityCulture.ts";
import type { Text } from "./engine.ts";

type Region = keyof typeof voices | "coast";
const t = (bg: string, en: string): Text => ({ bg, en });

const districts: Record<Region, Text> = {
  capital: t("пресечките около центъра и последното метро", "the streets off the centre and the last metro"),
  shop: t("съботните събори и компании от съседните градове", "Saturday gatherings and groups from neighbouring towns"),
  northwest: t("градския площад и летните вечери с духов оркестър", "the town square and summer brass-band evenings"),
  balkan: t("малките улици край реката и дворовете на старите къщи", "the narrow streets by the river and old house courtyards"),
  eastern: t("вечерните концерти и масите пред заведенията на площада", "evening concerts and tables outside the square’s cafés"),
  dobrudja: t("градския парк и историите за лятото по селата", "the town park and stories of village summers"),
  thracian: t("летните сцени, вечерните разходки и масите навън", "summer stages, evening walks and outdoor tables"),
  southwest: t("дворовете, механи с музика и излетите към планината", "courtyards, taverns with music and outings towards the mountains"),
  rhodopes: t("читалището, малките механи и историите за съборите", "the community centre, small taverns and stories of local gatherings"),
  coast: t("вечерите край морето и концертите на открито", "evenings by the sea and open-air concerts"),
};

const weddings: Record<Region, Text> = {
  capital: t("След подписването гостите дойдоха с метрото до ресторанта. На първото хоро се събраха и двете фамилии.",
    "After the signing, guests took the metro to the restaurant. Both families joined the first horo."),
  shop: t("На двора засвириха и първите на хорото придърпаха срамежливите гости от масите.",
    "Music started in the courtyard and the dancers coaxed the shy guests away from their tables."),
  northwest: t("Духовият оркестър вдигна от масите дори хората, които цяла вечер твърдяха, че няма да танцуват.",
    "The brass band got even the guests who swore they would not dance up from their tables."),
  balkan: t("Събрахте масите в стария двор. Когато започна хорото, през портата влязоха и съседите.",
    "You arranged the tables in the old courtyard. When the horo started, the neighbours came through the gate."),
  eastern: t("След хорото приятелите преместиха столовете към двора и до късно се разказваха стари истории.",
    "After the horo, friends moved their chairs into the courtyard and told old stories late into the evening."),
  dobrudja: t("Роднините донесоха домашна пита, а снимките след церемонията направихте навън, докато още имаше светлина.",
    "Relatives brought homemade bread, and you took the photographs outside while there was still light."),
  thracian: t("Първо се събраха гостите от града, после пристигнаха и роднините от селото. За хорото разчистиха целия двор.",
    "The guests from town arrived first, then the relatives from the village. They cleared the whole courtyard for the horo."),
  southwest: t("До последно добавяха столове. Когато поведе първото хоро, най-малкото дете тръгна след музикантите.",
    "Chairs were still being added at the last minute. When the first horo began, the youngest child followed the musicians."),
  rhodopes: t("За двама ви засвири гайдар. За общата снимка събрахте масите по-близо, за да се видят всички.",
    "A bagpiper played for the two of you. You pulled the tables closer for a photograph with everyone in it."),
  coast: t("След церемонията излязохте за снимка край морето. Вятърът разроши всички, но това стана любимият кадър.",
    "After the ceremony, you went out for a photograph by the sea. The wind ruffled everyone’s hair, but it became the favourite shot."),
};

export function lifeRegion(city: City): Region {
  return city === "varna" || city === "burgas" ? "coast" : cityCulture[city].voice;
}

export function regionalLife(city: City) {
  const region = lifeRegion(city);
  return { ...cityCulture[city], district: districts[region], wedding: weddings[region] };
}
