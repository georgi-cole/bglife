import { Alert } from "react-native";
import { doAction } from "../../src/engine.ts";
import { canTakeSponsoredRest, sponsoredRest, sponsoredRestJoy } from "../../src/rewardedRest.ts";
import { useGame } from "./game";
import { LifeMenuRow } from "./LifeMenuRow";
import { translation } from "./ui";

export function RewardedRestRow() {
  const { ads, session: { life }, language, saving, updateSession } = useGame();
  if (!ads.rewardedAvailable || !canTakeSponsoredRest(life)) return null;
  const t = (bg: string, en: string) => translation(language, bg, en);

  function saveReward() {
    return updateSession(current => {
      if (current.life !== life) return current;
      const next = doAction(current.life, sponsoredRest.id, life.age);
      return next === current.life ? current : { ...current, life: next };
    }, false);
  }

  async function watch() {
    if (!await ads.watchRewarded() || await saveReward()) return;
    Alert.alert(t("Наградата е спечелена", "Reward earned"), t("Запази наградата, когато си готов.", "Save the reward when you're ready."), [
      { text: t("Запази", "Save"), onPress: () => { void saveReward(); } },
    ]);
  }

  return <LifeMenuRow title={t("Гледай реклама", "Watch an ad")}
    detail={t(`Кратка почивка · +${sponsoredRestJoy} настроение`, `A short break · +${sponsoredRestJoy} happiness`)}
    disabled={saving || ads.fullscreen} icon="play" tone="plum" testID="rewarded-rest"
    onPress={() => { void watch(); }} />;
}
