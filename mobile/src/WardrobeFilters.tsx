import { View } from "react-native";
import {
  wardrobeHairLengths, wardrobeSectionFor, wardrobeSections, wardrobeSlots,
  type HairLengthFilter, type WardrobeSlot,
} from "../../src/premiumWardrobe.ts";
import type { Language } from "../../src/sessionCodec.ts";
import { base, Chip } from "./ui";

export function WardrobeFilters({ l, slot, length, onSlot, onLength }: {
  l: Language;
  slot: WardrobeSlot;
  length: HairLengthFilter;
  onSlot: (slot: WardrobeSlot) => void;
  onLength: (length: HairLengthFilter) => void;
}) {
  const section = wardrobeSectionFor(slot);
  return <>
    <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={l === "bg" ? "Категории в гардероба" : "Wardrobe categories"}>
      {wardrobeSections.map(group => <Chip key={group.id} label={group.label[l]} selected={section.id === group.id}
        testID={"wardrobe-section-" + group.id} onPress={() => onSlot(group.slots[0])} />)}
    </View>
    {section.slots.length > 1 && <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={section.label[l]}>
      {section.slots.map(key => <Chip key={key} label={wardrobeSlots[key][l]} selected={slot === key}
        testID={"wardrobe-slot-" + key} onPress={() => onSlot(key)} />)}
    </View>}
    {slot === "hair" && <View style={base.row} accessibilityRole="radiogroup" accessibilityLabel={l === "bg" ? "Дължина и форма" : "Length and style"}>
      {Object.entries(wardrobeHairLengths).map(([key, label]) => <Chip key={key} label={label[l]} selected={length === key}
        testID={"wardrobe-length-" + key} onPress={() => onLength(key as HairLengthFilter)} />)}
    </View>}
  </>;
}
