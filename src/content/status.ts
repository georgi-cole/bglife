import type { ContentStatus } from "./remoteClient.ts";
import type { Text } from "../engine.ts";

export function contentStatusText(status: ContentStatus): Text {
  if (status.state === "loading" || status.state === "updating") return {
    bg: "Проверяваме за нови истории. Можеш да продължиш да играеш.",
    en: "Checking for new stories. You can keep playing.",
  };
  if (status.state === "disabled") return {
    bg: "В момента използваш основната библиотека с истории.",
    en: "You are currently using the core story library.",
  };
  if (status.state === "offline") return status.events ? {
    bg: "Изтеглените истории са готови за игра и без интернет.",
    en: "Your downloaded stories are ready to play offline.",
  } : {
    bg: "Основните истории са налични. Допълнителните ще се заредят при връзка.",
    en: "The core stories are available. More will download when connected.",
  };
  if (!status.persistent) return {
    bg: "Новите истории са налични за тази сесия. На устройството няма достъпно място за кеша.",
    en: "New stories are available for this session. The device could not keep an offline copy.",
  };
  return { bg: "Историите са актуални и се подбират според живота ти.",
    en: "Your stories are up to date and matched to your life." };
}
