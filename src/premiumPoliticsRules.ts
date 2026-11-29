import type { GameState, Text } from "./engine.ts";
import { pathText as t } from "./pathCatalog.ts";

export type CivicCitizenship = "bulgarian-born" | "bulgarian" | "dual-born" | "dual" | "eu" | "other";
export type CivicRecord = {
  citizenship?: CivicCitizenship;
  euResidence?: boolean;
  privateAbroadSince?: number;
  returnedFromPrivateAbroad?: number;
};

export type PoliticalBallot = "council" | "mayor" | "deputy" | "vicePresident" | "president";
export type CivicEligibility = {
  age: number;
  citizenship: CivicCitizenship;
  localMonths: number;
  countryMonths: number;
  abroad: boolean;
  euResidence?: boolean;
};

// Constitution arts. 65, 76, 81, 89, 93–95, 110–112; CEC 2122-MI and 146-PVR.
// Domestic game actions happen at a birthday, the election phase follows two months later.
export const politicalRulebook = {
  version: 2,
  chamberSeats: 240,
  parliamentGroupMinimum: 10,
  partyThresholdBasisPoints: 400,
  localResidenceMonths: 6,
  dualDeputyResidenceMonths: 18,
  presidentialResidenceMonths: 60,
  electionMonthOffset: 2,
  minimumAge: { council: 18, mayor: 18, deputy: 21, vicePresident: 40, president: 40 },
} as const;

export function civicEligibility(life: GameState, record?: CivicRecord): CivicEligibility {
  const recentMove = life.history.reduce((age, event) => event.movedTo === undefined ? age : Math.max(age, event.age), 0);
  const foreignReturn = record?.returnedFromPrivateAbroad;
  const abroad = record?.privateAbroadSince !== undefined;
  const date = life.age * 12 + politicalRulebook.electionMonthOffset;
  return {
    age: life.age,
    citizenship: record?.citizenship ?? "bulgarian-born",
    localMonths: abroad ? 0 : date - 12 * Math.max(recentMove, foreignReturn ?? 0),
    countryMonths: abroad ? 0 : foreignReturn === undefined ? date : 12 * (life.age - foreignReturn),
    abroad,
    euResidence: record?.euResidence,
  };
}

export function candidacyBlock(role: PoliticalBallot, profile: CivicEligibility): Text | undefined {
  const { age, citizenship, localMonths, countryMonths, abroad, euResidence } = profile;
  const minimum = politicalRulebook.minimumAge[role];
  if (age < minimum) return t("Достъпно от " + minimum + " г.", "Available from age " + minimum + ".");
  const dual = citizenship === "dual" || citizenship === "dual-born";
  const bulgarian = citizenship === "bulgarian" || citizenship === "bulgarian-born" || dual;
  if (role === "president" || role === "vicePresident") {
    if (citizenship !== "bulgarian-born" && citizenship !== "dual-born")
      return t("Нужно е българско гражданство по рождение.", "Bulgarian citizenship by birth is required.");
    if (dual) return t("За президентската двойка е нужно да нямаш друго гражданство.", "A presidential ticket cannot hold another citizenship.");
    if (countryMonths < politicalRulebook.presidentialResidenceMonths)
      return t("Нужни са пет години пребиваване в България. Официална задгранична мисия се зачита.",
        "Five years of residence in Bulgaria are required. Official postings abroad count.");
    return undefined;
  }
  if (role === "deputy") {
    if (!bulgarian) return t("Нужно е българско гражданство.", "Bulgarian citizenship is required.");
    if (dual && countryMonths < politicalRulebook.dualDeputyResidenceMonths)
      return t("При двойно гражданство са нужни 18 месеца пребиваване в България.", "Dual citizens need 18 months of residence in Bulgaria.");
    return undefined;
  }
  if (!bulgarian && !(role === "council" && citizenship === "eu" && euResidence))
    return role === "council" ? t("Нужно е българско гражданство или гражданство на ЕС с право на пребиваване.",
      "Bulgarian citizenship or EU citizenship with residence rights is required.")
      : t("За кмет е необходимо българско гражданство.", "Mayoral candidates must be Bulgarian citizens.");
  if (abroad || localMonths < politicalRulebook.localResidenceMonths)
    return t("Нужна е уседналост в тази община поне шест месеца към изборния ден.",
      "You need six months of residence in this municipality by election day.");
  return undefined;
}

export const partyQualifies = (basisPoints: number) => basisPoints >= politicalRulebook.partyThresholdBasisPoints;
export const groupQualifies = (size: number) => size >= politicalRulebook.parliamentGroupMinimum;

export function chamberVote(present: number, yes: number, fullMajority = false) {
  const quorum = present >= politicalRulebook.chamberSeats / 2 + 1;
  const required = Math.floor((fullMajority ? politicalRulebook.chamberSeats : present) / 2) + 1;
  return { quorum, required, passed: quorum && yes >= required };
}

export function presidentialFirstRound(turnoutBasisPoints: number, ballots: readonly number[]) {
  const order = ballots.map((_, index) => index).sort((a, b) => ballots[b] - ballots[a] || a - b);
  const first = order[0];
  const second = order[1];
  return {
    winner: turnoutBasisPoints > 5_000 && ballots[first] > 5_000 ? first : undefined,
    finalists: [first, second] as const,
  };
}
