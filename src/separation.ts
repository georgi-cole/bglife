import type { GameState, Text } from "./engine.ts";
import { assetPurchase, goods, ownedAssetDetails, ownedAssets } from "./lifeAssets.ts";
import type { ChildProfile, LifeActivityDefinition, LifeSystems, PartnerId } from "./lifeActivities.ts";
import { currentMarriage, familyMoney, partnerFinances, partnerPay, playerJointShare, playerShare, regimeNames } from "./maritalFinances.ts";
import { policy } from "./pathPolicy.ts";
import { personName, type ContactId } from "./peopleIdentity.ts";

const t = (bg: string, en: string): Text => ({ bg, en });

type Care = "player" | "shared" | "other";
export type Parenting = { other: PartnerId; home: Care };
const arrangement: Record<Care, Text> = {
  player: t("Основно при теб", "Mainly with you"),
  shared: t("Редувате грижите", "Care across both homes"),
  other: t("Основно при другия родител", "Mainly with the other parent"),
};

function minor(s: GameState, child: ChildProfile, index: number) {
  return !s.deceased[`child-${index}`] && child.ageAtJoin + s.age - child.joinedAt < 18;
}

function sharedMinor(s: GameState, partner: PartnerId, child: ChildProfile, index: number) {
  return child.otherParent === partner && minor(s, child, index) && !s.deceased[partner];
}

function withCare(s: GameState, other: PartnerId, home: Care) {
  return s.lifeSystems.family.childProfiles.map((child, index) =>
    sharedMinor(s, other, child, index) ? { ...child, parenting: { other, home } } : child);
}

function maritalEquity(s: GameState, legacyWeddingOnly = false) {
  const { family, bank } = s.lifeSystems;
  const marriage = currentMarriage(s);
  if (!marriage || marriage.regime === "separation" || family.stage !== "married") return null;
  let married = s.history.length - 1;
  while (married >= 0) {
    const { id } = s.history[married];
    if (id === "family.marry" || (!legacyWeddingOnly && (id === "family.marry.dinner" || id === "family.marry.horo"))) break;
    married--;
  }
  if (married < 0) return null;
  let equity = 0;
  let home: { value: number; debt: number } | undefined;
  for (const asset of ownedAssets(s)) {
    if (asset !== "home" && !["vehicles", "art"].includes(goods[asset].shop)) continue;
    const purchase = assetPurchase(s, asset);
    if (!purchase || s.history.indexOf(purchase) <= married) continue;
    const holding = ownedAssetDetails(s, asset)!;
    const securedDebt = (asset === "home" ? bank.mortgage : 0) + (holding.pledge?.redeemFor ?? 0);
    if (asset === "home") home = { value: holding.value, debt: securedDebt };
    equity += Math.max(0, holding.value - securedDebt);
  }
  const share = playerShare(marriage.regime);
  const jointEquity = equity + marriage.partnerMaritalProperty;
  return { equity, jointEquity, share, home };
}

export function maritalEqualization(s: GameState, legacyWeddingOnly = false): number {
  const values = maritalEquity(s, legacyWeddingOnly);
  return values ? values.equity - Math.round(values.jointEquity * values.share) : 0;
}

export function divorcePayout(s: GameState, legacyWeddingOnly = false): number {
  return Math.max(0, -maritalEqualization(s, legacyWeddingOnly)) + playerJointShare(currentMarriage(s));
}

export function settleSeparation(s: GameState, systems: LifeSystems, partner: PartnerId, friendly: boolean, legacyWeddingOnly: boolean): LifeSystems {
  const drama = systems.familyDrama;
  if (!drama) return systems;
  const family = s.lifeSystems.family;
  const marriage = currentMarriage(s);
  const equalization = maritalEqualization(s, legacyWeddingOnly);
  const funds = partnerFinances(s, partner);
  const jointBack = marriage?.joint ? marriage.joint.partner + marriage.joint.player - playerJointShare(marriage) : 0;
  return {
    ...systems,
    family: { ...systems.family, childProfiles: withCare(s, partner, "player") },
    familyDrama: { ...drama, issue: drama.issue?.kind === "relative" ? drama.issue : undefined, lastAt: s.age,
      marriage: undefined, marriagePlan: undefined,
      settlementDue: drama.settlementDue + Math.max(0, equalization),
      ...(equalization > 0 && { settlementTo: { ...drama.settlementTo,
        [partner]: (drama.settlementTo?.[partner] ?? 0) + equalization } }),
      partnerAccounts: { ...drama.partnerAccounts, [partner]: {
        savings: funds.savings + jointBack, property: Math.max(0, funds.property + Math.min(0, equalization)),
      } },
      exes: { ...drama.exes, [partner]: { friendly, bond: friendly ? family.bond : Math.max(16, Math.min(47, family.bond - 30)), steps: 0 } },
    },
  };
}

function settlementPreview(s: GameState, legacyWeddingOnly: boolean): Text[] {
  const marriage = currentMarriage(s);
  if (!marriage) return [];
  const regime = regimeNames[marriage.regime];
  const values = maritalEquity(s, legacyWeddingOnly);
  const account = playerJointShare(marriage);
  const lines = [t(`Уговореният режим е „${regime.bg}“.`, `Your agreed regime is ${regime.en}.`)];
  if (values?.home) {
    const { value, debt } = values.home;
    lines.push(t(`Жилището влиза с оценка ${familyMoney(value, "bg")} и обезпечен дълг ${familyMoney(debt, "bg")}.`,
      `The home is included at ${familyMoney(value, "en")} with ${familyMoney(debt, "en")} in secured debt.`));
  }
  if (values) lines.push(t(
    `Общите придобивки след обезпечените задължения са ${familyMoney(values.jointEquity, "bg")}. Твоят дял е ${Math.round(values.share * 100)}%.`,
    `Joint assets after secured debt are ${familyMoney(values.jointEquity, "en")}. Your share is ${Math.round(values.share * 100)}%.`,
  ));
  if (account) lines.push(t(`От общата сметка към теб се връщат ${familyMoney(account, "bg")}.`,
    `You receive ${familyMoney(account, "en")} from the joint account.`));
  return lines;
}

export function separationOutcome(s: GameState, fallback: Text, preview = false, legacyWeddingOnly = false): Text {
  const partner = s.lifeSystems.family.partner;
  if (!partner || !s.lifeSystems.familyDrama) return fallback;
  const jointChildren = s.lifeSystems.family.childProfiles.some((child, index) => sharedMinor(s, partner, child, index));
  const amount = maritalEqualization(s, legacyWeddingOnly);
  const bgCare = jointChildren ? (preview ? " Децата първоначално ще живеят основно при теб." : " Децата засега остават основно при теб. Можете да уговорите друг режим.") : "";
  const enCare = jointChildren ? (preview ? " The children will mainly live with you at first." : " The children mainly live with you for now. You can agree on another arrangement.") : "";
  const payout = divorcePayout(s, legacyWeddingOnly);
  const previewLines = preview ? settlementPreview(s, legacyWeddingOnly) : [];
  return t(fallback.bg + bgCare + (amount > 0 ? " По подялбата дължиш " + familyMoney(amount, "bg") + " на вноски." : "")
    + (payout ? " Получаваш " + familyMoney(payout, "bg") + " от уреждането на общите финанси." : "")
    + previewLines.map(line => " " + line.bg).join(""),
    fallback.en + enCare + (amount > 0 ? " You owe " + familyMoney(amount, "en") + " in property settlement installments." : "")
    + (payout ? " You receive " + familyMoney(payout, "en") + " from settling your shared finances." : "")
    + previewLines.map(line => " " + line.en).join(""));
}

function coParent(s: GameState, contact?: ContactId): PartnerId | undefined {
  return [...s.lifeSystems.family.formerPartners].reverse().find(({ id }) =>
    (!contact || contact === id) && s.lifeSystems.family.partner !== id
    && s.lifeSystems.family.childProfiles.some((child, index) =>
      child.parenting?.other === id && sharedMinor(s, id, child, index)))?.id;
}

export function parentingActivities(contact?: ContactId): LifeActivityDefinition[] {
  return (Object.keys(arrangement) as Care[]).map(home => ({
    id: (contact ? "people." + contact : "family") + ".parenting-" + home,
    category: "family", contact, minAge: 18, confirm: true, exclusive: "parenting-plan",
    label: arrangement[home],
    description: s => {
      const other = coParent(s, contact);
      if (!other) return t("Уговорете къде ще живеят децата.", "Agree on where the children will live.");
      const name = personName(s, other);
      return t("Обсъди с " + name.bg + " къде ще живеят децата и кой поема разходите.",
        "Talk with " + name.en + " about where the children will live and how you will share costs.");
    },
    result: home === "shared"
      ? t("Уговорихте дни в двата дома и си поделихте разходите.", "You agreed on time in both homes and split the costs.")
      : home === "player"
        ? t("Децата ще живеят основно при теб. Другият родител поема част от разходите.", "The children mainly live with you. The other parent contributes to their costs.")
        : t("Децата ще живеят основно при другия родител. Ще даваш издръжка и ще се виждате по уговорка.",
          "The children mainly live with their other parent. You contribute child support and agree on visits."),
    visible: s => {
      const other = s.lifeSystems.familyDrama && coParent(s, contact);
      return Boolean(other && s.lifeSystems.family.childProfiles.some(child => child.parenting?.other === other && child.parenting.home !== home));
    },
    update: s => ({ ...s.lifeSystems, family: { ...s.lifeSystems.family, childProfiles: withCare(s, coParent(s, contact)!, home) } }),
  }));
}

export function childCareBudget(s: GameState) {
  let care = 0, support = 0, contribution = 0;
  for (const [index, child] of s.lifeSystems.family.childProfiles.entries()) {
    if (!minor(s, child, index)) continue;
    const plan = child.parenting;
    const mode = plan && plan.other !== s.lifeSystems.family.partner && !s.deceased[plan.other] ? plan.home : null;
    const minimumSupport = Math.round(policy.minimumWage * 3);
    const playerIncome = s.path?.work.job?.gross ?? policy.minimumWage;
    const supportFrom = (annual: number) => Math.max(minimumSupport, Math.round(annual * .12));
    if (mode === "other") support += supportFrom(playerIncome * 12);
    else if (mode === "shared") care += minimumSupport;
    else if (mode === "player" && plan) {
      const transfer = supportFrom(partnerPay(s, plan.other));
      contribution += transfer;
      care += minimumSupport + transfer;
    } else care += 84_000;
  }
  return { care, support, contribution };
}
