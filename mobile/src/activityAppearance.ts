import type { LifeActivityOption } from "../../src/engine.ts";
import type { LifeIconName } from "./LifeIcon";
import type { LifeTone } from "./LifeMenuRow";

type Appearance = { icon: LifeIconName; tone: LifeTone };

const categoryAppearance: Record<LifeActivityOption["category"], Appearance> = {
  hospital: { icon: "activity", tone: "jade" },
  fertility: { icon: "science", tone: "plum" },
  gym: { icon: "activity", tone: "jade" },
  pets: { icon: "home", tone: "gold" },
  holidays: { icon: "place", tone: "blue" },
  family: { icon: "people", tone: "plum" },
  adoption: { icon: "people", tone: "gold" },
  fun: { icon: "music", tone: "coral" },
  social: { icon: "chat", tone: "blue" },
  legacy: { icon: "journal", tone: "gold" },
  bank: { icon: "bank", tone: "jade" },
  aesthetics: { icon: "appearance", tone: "plum" },
  assets: { icon: "assets", tone: "gold" },
};

const subjects: Readonly<Record<string, Appearance>> = {
  tinder: { icon: "phone", tone: "coral" },
  "dating-service": { icon: "people", tone: "blue" },
  "date-eli": { icon: "heart", tone: "coral" },
  "time-together": { icon: "agenda", tone: "plum" },
  "hold-hands": { icon: "handshake", tone: "jade" },
  "first-kiss": { icon: "appearance", tone: "coral" },
  kiss: { icon: "heart", tone: "coral" },
  intimacy: { icon: "night", tone: "plum" },
  casual: { icon: "night", tone: "plum" },
  commit: { icon: "handshake", tone: "jade" },
  engage: { icon: "ring", tone: "gold" },
  marry: { icon: "agenda", tone: "gold" },
  wedding: { icon: "ring", tone: "gold" },
  "call-off-engagement": { icon: "ring", tone: "coral" },
  separate: { icon: "separate", tone: "coral" },
  "separate-mutually": { icon: "separate", tone: "blue" },
  divorce: { icon: "justice", tone: "coral" },
  "divorce-mutually": { icon: "justice", tone: "blue" },
  "inside-joke": { icon: "appearance", tone: "gold" },
  "sunday-ritual": { icon: "agenda", tone: "gold" },
  "future-together": { icon: "home", tone: "plum" },
  compliment: { icon: "appearance", tone: "gold" },
  conversation: { icon: "chat", tone: "blue" },
  "family-story": { icon: "book", tone: "gold" },
  "family-help": { icon: "handshake", tone: "jade" },
  "family-album": { icon: "journal", tone: "gold" },
  "voice-note": { icon: "phone", tone: "blue" },
  "video-call": { icon: "phone", tone: "blue" },
  "remote-message": { icon: "chat", tone: "blue" },
  gift: { icon: "gift", tone: "gold" },
  "remote-parcel": { icon: "gift", tone: "gold" },
  "give-money": { icon: "assets", tone: "jade" },
  "ask-money": { icon: "assets", tone: "gold" },
  argue: { icon: "chat", tone: "coral" },
  insult: { icon: "close", tone: "coral" },
  persuade: { icon: "handshake", tone: "plum" },
  fitness: { icon: "activity", tone: "jade" },
  walk: { icon: "place", tone: "jade" },
  visit: { icon: "place", tone: "blue" },
  park: { icon: "place", tone: "jade" },
  playground: { icon: "place", tone: "gold" },
  bedtime: { icon: "book", tone: "plum" },
  concert: { icon: "music", tone: "plum" },
  cinema: { icon: "play", tone: "plum" },
  "family-support": { icon: "phone", tone: "plum" },
  checkup: { icon: "agenda", tone: "jade" },
  "legacy.designate": { icon: "people", tone: "jade" },
  "legacy.equal": { icon: "assets", tone: "gold" },
  "adoption.apply": { icon: "pencil", tone: "gold" },
  "adoption.apply-resources": { icon: "pencil", tone: "gold" },
  "adoption.accept": { icon: "home", tone: "jade" },
  "adoption.start-placement": { icon: "home", tone: "jade" },
  "adoption.decline": { icon: "agenda", tone: "blue" },
  "adoption.withdraw": { icon: "close", tone: "coral" },
};

export function activityAppearance({ id, category, branch }: Pick<LifeActivityOption, "id" | "category" | "branch">): Appearance {
  const [scope, subject, action] = id.split(".");
  return subjects[id] ?? subjects[branch?.id ?? (scope === "people" ? action : subject)] ?? categoryAppearance[category];
}
