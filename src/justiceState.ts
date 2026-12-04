import type { GameState, Text } from "./engine.ts";
const t = (bg: string, en: string): Text => ({ bg, en });

export const playableOffences = ["shoplift", "theft", "fraud", "murder"] as const;
export type Offence = typeof playableOffences[number] | "bribery" | "office-corruption";
export type Counsel = "appointed" | "local" | "specialist";
export type OfficeCorruptionReport = { id: number; age: number; procurement: boolean; proceeds: number };

export type Ruling =
  | { kind: "acquittal" | "youth-measure" }
  | { kind: "fine"; fine: number }
  | { kind: "probation" | "custody"; fine: number; years: number }
  | { kind: "suspended"; fine: number; years: number; term: number };

export type Charge = {
  id: number;
  age: number;
  offence: Offence;
  evidence: number;
  proceeds: number;
  attempted?: true;
  bribery?: true;
};

export type Investigation = Charge & { stage: "investigation"; reviewAt: number };
export type CourtCase = Investigation | Charge & (
  | { stage: "arrest" | "defense" }
  | { stage: "hearing"; counsel: Counsel }
  | { stage: "verdict"; counsel: Counsel; ruling: Ruling }
);
export type Conviction = Pick<Charge, "id" | "offence" | "attempted" | "bribery"> & { at: number; youth: boolean; ruling: Ruling };
export type Custody = { total: number; served: number; conduct: number; paroleTriedAt?: number };
export type Supervision = { kind: "probation" | "suspended" | "parole"; until: number; deferred: number };
export type JusticeState = {
  case: CourtCase | null;
  queued: Investigation[];
  convictions: Conviction[];
  custody: Custody | null;
  supervision: Supervision[];
  owed: number;
  releasedAt?: number;
};

export const emptyJustice: JusticeState = { case: null, queued: [], convictions: [], custody: null, supervision: [], owed: 0 };
export const inCustody = (s: GameState) => Boolean(!s.finished && s.justice?.custody);
export const hasCourtDecision = (s: GameState) => Boolean(!s.finished && s.justice?.case && s.justice.case.stage !== "investigation");
export const custodyTitle = (s: GameState) => s.age < 18 ? t("Поправителен дом", "Juvenile detention") : t("Затвор", "Prison");
export const justiceTitle = (s: GameState) => hasCourtDecision(s) ? t("Наказателно дело", "Criminal case")
  : inCustody(s) ? custodyTitle(s) : t("Престъпления", "Crime");

export function justiceRestriction(s: GameState): Text | undefined {
  if (hasCourtDecision(s)) return t("Първо приключи делото.", "Resolve the case first.");
  if (inCustody(s)) return t("Тази дейност е недостъпна, докато изтърпяваш присъдата си.", "This activity is unavailable while you are serving your sentence.");
}

export function recentConviction(s: GameState) {
  const last = s.justice?.convictions.at(-1);
  return Boolean(last && s.age - Math.max(last.at, s.justice?.releasedAt ?? 0) < 5);
}
