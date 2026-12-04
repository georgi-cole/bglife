import {
  wardrobeHairLengths, wardrobeSectionFor, wardrobeSections, wardrobeSlots,
  type HairLengthFilter, type WardrobeSlot,
} from "./premiumWardrobe.ts";
import type { Language } from "./sessionCodec.ts";

export function WardrobeFilters({ l, slot, length, onSlot, onLength }: {
  l: Language;
  slot: WardrobeSlot;
  length: HairLengthFilter;
  onSlot: (slot: WardrobeSlot) => void;
  onLength: (length: HairLengthFilter) => void;
}) {
  const section = wardrobeSectionFor(slot);
  return <div className="wardrobe-filters">
    <div className="store-options wardrobe-sections" role="group" aria-label={l === "bg" ? "Категории в гардероба" : "Wardrobe categories"}>
      {wardrobeSections.map(group => <button key={group.id} type="button" className="store-chip"
        aria-pressed={section.id === group.id} onClick={() => onSlot(group.slots[0])}>{group.label[l]}</button>)}
    </div>
    {section.slots.length > 1 && <div className="store-options" role="group" aria-label={section.label[l]}>
      {section.slots.map(key => <button key={key} type="button" className="store-chip" data-testid={"wardrobe-slot-" + key}
        aria-pressed={slot === key} onClick={() => onSlot(key)}>{wardrobeSlots[key][l]}</button>)}
    </div>}
    {slot === "hair" && <div className="store-options wardrobe-lengths" role="group" aria-label={l === "bg" ? "Дължина и форма" : "Length and style"}>
      {Object.entries(wardrobeHairLengths).map(([key, label]) => <button key={key} type="button" className="store-chip"
        data-testid={"wardrobe-length-" + key} aria-pressed={length === key}
        onClick={() => onLength(key as HairLengthFilter)}>{label[l]}</button>)}
    </div>}
  </div>;
}
