import { View } from "react-native";
import {
  wardrobeHairLengths, wardrobeSectionFor, wardrobeSections, wardrobeSlots,
  type HairLengthFilter, type WardrobeSlot,
} from "../../src/premiumWardrobe.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { base, Chip, type ChipPaint } from "./ui";

export function WardrobeFilters({ l, slot, length, onSlot, onLength, paint }: {
  l: Language;
  slot: WardrobeSlot;
  length: HairLengthFilter;
  onSlot: (slot: WardrobeSlot) => void;
  onLength: (length: HairLengthFilter) => void;
  paint?: ChipPaint;
}) {
  const section = wardrobeSectionFor(slot);
  return <>
    <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={l === "bg" ? "Категории в гардероба" : "Wardrobe categories"}>
      {wardrobeSections.map(group => <Chip key={group.id} paint={paint} label={group.label[l]} selected={section.id === group.id}
        testID={"wardrobe-section-" + group.id} onPress={() => onSlot(group.slots[0])} />)}
    </View>
    {section.slots.length > 1 && <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={section.label[l]}>
      {section.slots.map(key => <Chip key={key} paint={paint} label={wardrobeSlots[key][l]} selected={slot === key}
        testID={"wardrobe-slot-" + key} onPress={() => onSlot(key)} />)}
    </View>}
    {slot === "hair" && <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={l === "bg" ? "Дължина и форма" : "Length and style"}>
      {Object.entries(wardrobeHairLengths).map(([key, label]) => <Chip key={key} paint={paint} label={label[l]} selected={length === key}
        testID={"wardrobe-length-" + key} onPress={() => onLength(key as HairLengthFilter)} />)}
    </View>}
  </>;
}
