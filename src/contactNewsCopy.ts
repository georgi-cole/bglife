import { getRelative, isKin, relativeLabel } from "./birthFamily.ts";
import type { GameState, Memory, Text } from "./engine.ts";
import { childIndex, isChild, isContactId, personName } from "./peopleIdentity.ts";

type ContactEntry = Pick<Memory, "id" | "age" | "text">;
const possessiveBg: Partial<Record<string, string>> = {
  Син: "Синът ми",
  Племенник: "Племенникът ми",
  Внук: "Внукът ми",
};

/** Qualify old and new headlines using the relative identified by the event. */
export function contactNewsCopy(life: GameState, entry: ContactEntry): Text | undefined {
  const match = /^contact-(split|birth|wedding|move|work|retire|graduate|relationship|study)-(.+)$/u.exec(entry.id);
  if (!match) return;
  const [, kind, id] = match;
  if (!isKin(id) && !isContactId(id)) return;
  const relative = isKin(id) && getRelative(life, id);
  const child = isChild(id) && life.lifeSystems.family.childProfiles[childIndex(id)];
  const role = relative && relative.role !== "contact-partner" && relative.role !== "contact-child" ? relativeLabel(relative)
    : child ? child.gender === "male" ? { bg: "Син", en: "Son" } : { bg: "Дъщеря", en: "Daughter" }
    : id === "rumi" ? { bg: "Леля", en: "Aunt" }
    : id === "niki" ? { bg: "Братовчед", en: "Cousin" } : undefined;
  if (!role) return;
  const name = personName(life, id);
  const prefix = { bg: possessiveBg[role.bg] ?? role.bg + " ми", en: "My " + role.en.toLowerCase() };
  const baby = kind === "birth" && getRelative(life, `kin-born-${id}-${entry.age}`);

  function qualify(lang: keyof Text) {
    const line = entry.text[lang];
    const full = name[lang];
    const first = full.split(" ")[0];
    const subject = [full, first].find(candidate => line.startsWith(candidate + " "));
    if (subject) return prefix[lang] + " " + full + line.slice(subject.length);

    // Sibling birth headlines already identify the relationship and lead with it.
    if (baby && baby.role === "sibling") {
      const babyName = baby.name[lang].split(" ")[0];
      return lang === "bg"
        ? line.replace("Казва се " + babyName + ".", "Казва се " + baby.name.bg + ".")
        : line.replace(" " + babyName + " was born.", " " + baby.name.en + " was born.");
    }
    return line;
  }
  const bg = qualify("bg");
  const en = qualify("en");
  return bg === entry.text.bg && en === entry.text.en ? undefined : { bg, en };
}
