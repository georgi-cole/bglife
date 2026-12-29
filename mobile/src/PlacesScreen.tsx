import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { cities, type City } from "../../src/cities.ts";
import { cityPlaces } from "../../src/cityLife.ts";
import { doAction } from "../../src/engine.ts";
import { relocationPreview } from "../../src/relocationPreview.ts";
import { pathCities } from "../../src/pathCatalog.ts";
import { requirementName } from "../../src/employment.ts";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeBanner, LifeMenuRow } from "./LifeMenuRow";
import { CityPicker } from "./NewLifeScreen";
import { type Screens, useGame } from "./game";
import { base, money, town, translation } from "./ui";

export function PlacesScreen({ navigation }: NativeStackScreenProps<Screens, "Places">) {
  const { session: { life }, language, saving, updateSession } = useGame();
  const [selected, setSelected] = useState<City>(life.city);
  const [picker, setPicker] = useState(false);
  const [review, setReview] = useState(false);
  const t = (bg: string, en: string) => translation(language, bg, en);
  const move = relocationPreview(life, selected);
  const home = selected === life.city;
  const jobs = pathCities[selected].jobs;

  async function moveHere() {
    let moved = false;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doAction(current.life, "move." + selected, life.age);
      moved = next !== current.life;
      return moved ? { ...current, life: next } : current;
    });
    if (saved && moved) navigation.popTo("Journal");
  }

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="places-screen">
    <ScrollView contentContainerStyle={base.scroll}>
      <LifeBanner title={town(selected, language)} detail={home ? t("Тук живееш", "Your home") : cities[selected].landmark[language]}
        icon="place" tone="jade" scene="hills" />
      <LifeMenuRow title={t("Избери град", "Choose a city")} icon="place" testID="choose-place" onPress={() => setPicker(true)} />
      {!home && !life.finished && (life.age < 18 ? <Text style={base.muted}>{move.blocked?.[language]}</Text>
        : <LifeMenuRow title={t("Планирай преместване", "Plan a move")} icon="home" tone="gold"
          testID="review-move" detail={move.blocked?.[language] ?? money(move.cost, language)} disabled={saving}
          onPress={() => setReview(true)} />)}
      <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Места и местен живот", "Places and local life")}</Text>
        {cityPlaces(selected).map((place, index) => <Text style={base.body} key={`${place.en}-${index}`}>{place[language]}</Text>)}
      </View>
      <View style={base.card}>
        <Text accessibilityRole="header" style={base.section}>{t("Работа в града", "Local jobs")}</Text>
        {jobs.slice(0, 4).map(job => <Text style={base.body} key={job.id}>{job.title[language]} · {requirementName(job)[language]}</Text>)}
      </View>
    </ScrollView>
    {picker && <CityPicker language={language} selected={selected} onClose={() => setPicker(false)} onSelect={city => { setSelected(city); setPicker(false); }} />}
    {review && <GameSheet title={t("Преместване", "Moving home")} meta={town(selected, language)} icon="home" tone="gold"
      testID="move-preview" closeLabel={t("Назад", "Back")} saving={saving} onClose={() => setReview(false)}>
      <SheetText>{t("Нужни пари сега", "Cash needed now")} · {money(move.cost, language)}</SheetText>
      {move.notes.map(note => <SheetText key={note.en}>{note[language]}</SheetText>)}
      {move.blocked ? <SheetText>{move.blocked[language]}</SheetText>
        : <SheetOption label={t("Потвърди преместването", "Confirm move")} tone="gold" primary testID="confirm-move"
          disabled={saving} onPress={() => { void moveHere(); }} />}
    </GameSheet>}
  </SafeAreaView>;
}
