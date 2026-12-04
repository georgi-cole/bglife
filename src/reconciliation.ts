import type { GameState, Text } from "./engine.ts";
import type { LifeActivityDefinition, PartnerId } from "./lifeActivities.ts";
import { personAge, personName, type ContactId } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

export type ExTrust = { friendly: boolean; bond: number; steps: number; lastAt?: number };

function candidate(s: GameState, contact?: ContactId): PartnerId | undefined {
  if (!s.lifeSystems.familyDrama || s.lifeSystems.family.partner) return;
  return [...s.lifeSystems.family.formerPartners].reverse().find(({ id }) =>
    (!contact || contact === id) && !s.deceased[id] && (personAge(s, id) ?? 0) >= 18)?.id;
}

function formerUnavailable(s: GameState, id: PartnerId): Text | null {
  const attachment = s.lifeSystems.contacts?.lives[id]?.relationship;
  return attachment && !s.deceased[attachment.partner]
    ? t("Бившият ти партньор вече има друга връзка.", "Your ex is already in another relationship.") : null;
}

function trust(s: GameState, id: PartnerId): ExTrust {
  return s.lifeSystems.familyDrama?.exes?.[id] ?? { friendly: false, bond: 33, steps: 0 };
}

export function reconciliationStatus(s: GameState, contact?: ContactId): Text | null {
  const ex = candidate(s, contact);
  if (!ex) return null;
  const name = personName(s, ex);
  const progress = trust(s, ex);
  return progress.friendly
    ? t("Разделихте се приятелски. Можеш да попиташ " + name.bg + " за ново начало.",
      "You parted as friends. You can ask " + name.en + " about starting over.")
    : t("Доверие с " + name.bg + " · " + progress.bond + "/100", "Trust with " + name.en + " · " + progress.bond + "/100");
}

export function reconciliationActivities(contact?: ContactId): LifeActivityDefinition[] {
  const prefix = contact ? "people." + contact : "family";
  return [{
    id: prefix + ".rebuild-trust", category: "family", contact, minAge: 18, confirm: true,
    label: t("Възстанови доверието", "Rebuild trust with your ex"),
    description: s => reconciliationStatus(s, contact) ?? t("Свържи се и поговорете спокойно.", "Reach out and talk things through."),
    result: t("Поговорихте за това какво се обърка между вас. Уговорихте се да не бързате.", "You talked about what went wrong. You agreed to take things slowly."),
    visible: s => Boolean(candidate(s, contact)),
    requires: s => {
      const ex = candidate(s, contact)!;
      return formerUnavailable(s, ex) ?? (trust(s, ex).lastAt === s.age
        ? t("Дай време на разговора до следващата година.", "Give the conversation time until next year.") : null);
    },
    update: s => {
      const ex = candidate(s, contact)!;
      const previous = trust(s, ex);
      const drama = s.lifeSystems.familyDrama!;
      return { ...s.lifeSystems, familyDrama: { ...drama, exes: { ...drama.exes, [ex]: {
        ...previous, bond: Math.min(100, previous.bond + 13), steps: previous.steps + 1, lastAt: s.age,
      } } } };
    },
  }, {
    id: prefix + ".rekindle", category: "family", contact, minAge: 18, confirm: true,
    label: t("Дайте си втори шанс", "Give it another chance"),
    description: t("Предложи да започнете да се виждате отново.", "Ask if you can start seeing each other again."),
    result: t("Решихте да опитате отново и си уговорихте среща.", "You decided to try again and made plans for a date."),
    stats: { joy: 5 },
    visible: s => Boolean(candidate(s, contact)),
    requires: s => {
      const ex = candidate(s, contact)!;
      const unavailable = formerUnavailable(s, ex);
      const progress = trust(s, ex);
      const ended = s.lifeSystems.family.formerPartners.find(({ id }) => id === ex)!.endedAt;
      if (unavailable) return unavailable;
      return progress.friendly || (progress.steps >= 3 && progress.bond >= 65 && progress.lastAt !== s.age && s.age - ended >= 3)
        ? null : t("Доверието се връща с разговори в различни години. Изчакай поне до годината след последния разговор.",
          "Rebuild trust in different years. Wait at least until the year after your last conversation.");
    },
    update: s => {
      const ex = candidate(s, contact)!;
      const family = s.lifeSystems.family;
      const drama = s.lifeSystems.familyDrama!;
      return { ...s.lifeSystems, family: { ...family, partner: ex, stage: "dating", bond: Math.max(42, trust(s, ex).bond - 6),
        formerPartners: family.formerPartners.filter(({ id }) => id !== ex),
        childProfiles: family.childProfiles.map(child => child.parenting?.other === ex ? { ...child, parenting: undefined } : child) },
        familyDrama: { ...drama, lastAt: s.age } };
    },
  }];
}
