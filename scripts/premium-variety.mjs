import { pathToFileURL } from "node:url";
import { defaultAvatar } from "../src/avatar.ts";
import { doJusticeAction, doLifeActivity, doPathAction, doPremiumAction, hasPendingStoryDecision, newLife, playYear, startCareerLife } from "../src/engine.ts";
import { hasCourtDecision, justiceRestriction } from "../src/justiceState.ts";
import { healthCareCase } from "../src/lifeHealth.ts";
import { politicalOfficeDecision } from "../src/politicalOffice.ts";
import { premiumAgenda, premiumView } from "../src/premiumGameplay.ts";

const cities = ["sofia", "plovdiv", "varna", "tryavna"];
const strategies = ["steady", "ambitious", "experimental", "selective"];
const seedCount = 500;
const definitions = {
  actor: {
    start: 17, years: 20, budget: 420_000, turns: 7,
    expected: {
      performance: ["community", "theatre", "screen", "television", "voice"],
      reception: ["strong", "mixed", "poor", "nomination", "award"],
      contracts: ["fixed", "rights", "queue", "replace", "delay", "recast"],
    },
    delayed: /^(release|credit|nomination|delay|recast|queue-expired)[.-]/,
  },
  creator: {
    start: 14, years: 17, budget: 560_000, turns: 6,
    expected: {
      coverage: ["market", "stage", "library", "walk", "museum"],
      copyright: ["replacement", "appeal", "license", "expired"],
      brand: ["disclosed", "withdrawn", "corrected", "expired"],
      public: ["backlash", "recovery", "boycott"],
    },
    delayed: /^(copyright-expired|missed-|membership)/,
  },
  writer: {
    start: 18, years: 19, budget: 800_000, turns: 6,
    expected: {
      publishing: ["poetry", "novel", "article", "nonfiction", "independent", "publisher"],
      reception: ["bestseller", "wide", "reviews", "quiet", "readers", "prize"],
      rights: ["screen", "voice", "translation", "premiere"],
    },
    delayed: /(?:^w\d+\.(?:reviews|honour|prize|screen|voice)|premiere|column|deadline|edition)/,
  },
  politics: {
    start: 40, years: 21, budget: 1_800_000, turns: 9,
    expected: {
      election: ["municipal", "parliamentary", "presidential", "runoff", "loss"],
      projects: ["education", "transport", "economy", "culture"],
      mandate: ["challenge", "term-end", "duty-missed", "appointment"],
    },
    delayed: /^(challenge-|term-end|missed-election|duty-missed|appointment-end|presidency-vacancy)/,
  },
  rentals: {
    start: 27, years: 15, budget: 20_000_000, turns: 5,
    expected: {
      market: ["sofia", "plovdiv", "varna", "tryavna"],
      tenancy: ["stable", "flexible", "arrears", "turnover"],
      upkeep: ["repair", "wear", "repayment", "notice"],
    },
    delayed: /^rentals\.(?:arrears|turnover|wear|tax)\b/,
  },
  vampire: {
    start: 24, years: 18, budget: 650_000, turns: 6,
    cities: ["sofia", "plovdiv", "burgas", "tryavna"],
    expected: {
      hunger: ["synthetic", "donor", "shortage"],
      hunters: ["inquiry", "watch", "clash", "pursuit", "truce"],
      legacy: ["keeper", "lore", "decade", "ritual"],
    },
    delayed: /^vampire\.(?:shortage|hunter\.|decade\.|milestone\.|kin\.)/,
  },
};
export const simulatedPacks = Object.keys(definitions);

// Keep the seed cohort independent of city and playing style. No random global state or save mutation.
const seedAt = index => (14591 + index * 40499) >>> 0;
function draw(seed, age, turn) {
  let hash = (seed ^ Math.imul(age + 1, 0x9e3779b1) ^ Math.imul(turn + 7, 0x85ebca77)) >>> 0;
  hash = Math.imul(hash ^ hash >>> 16, 0x7feb352d);
  hash = Math.imul(hash ^ hash >>> 15, 0x846ca68b);
  return ((hash ^ hash >>> 16) >>> 0) / 0x100000000;
}

function plan(pack, life, profile) {
  const { strategy, city, index } = profile;
  const cohort = Math.floor(index / cities.length);
  const independentTrack = (cohort + Math.floor(cohort / strategies.length)) % strategies.length;
  const state = life.premium?.[pack];
  const steady = strategy === "steady";
  const risky = strategy === "experimental";
  const selective = strategy === "selective";
  switch (pack) {
    case "actor": {
      const train = /^train\./;
      const trainingRounds = life.age < 20 || (state?.skill ?? 0) < (steady ? 55 : 30);
      return [
        ...(life.age < 18 ? [/^join\.troupe$/, /^troupe\.rehearse$/, /^troupe\.perform$/] : []),
        ...(trainingRounds ? [train] : []),
        /^showreel$/, /^agent$/, /^permit$/,
        ...(state?.contract ? [/^rehearse$/, /^notes$/, ...(risky ? [/^reschedule$/] : []), /^press$/] : []),
        ...(risky || strategy === "ambitious" ? [/^sign\.queue/, /^sign\.replace/] : []),
        ...(risky && life.age % 7 === 0 ? [/^leave$/] : []),
        ...(steady ? [/^sign\.fixed/, /^sign\.rights/] : [/^sign\.rights/, /^sign\.fixed/]),
        ...(selective ? [/^hold\./] : []), /^invite\./, /^audition\./, train,
      ];
    }
    case "creator": {
      const platform = ["short", "long", "social"][cohort % 3];
      const ignoreClaim = selective && life.age % 5 <= 1;
      return [
        new RegExp("^open\\." + platform + "$"), /^open\./,
        ...(ignoreClaim ? [] : [/^copyright\.(?:appeal|license)$/, /^copyright\.replace$/]),
        ...(selective ? [/^sponsor\.(?:correction\.withdraw|withdraw)$/] :
          risky && life.age % 3 === 0 ? [] : [/^sponsor\.correct$/]),
        /^crisis\.(?:address|apology|apologize|appeal|return|pause|resume)/,
        ...(!state?.topic ? [/^topic\./] : []),
        ...(risky ? [/^sponsor\.publish\.unclear$/, /^post\.remix\.unverified$/] : []),
        /^sponsor\.(?:sign\.|publish$|disclos)/,
        ...(steady ? [/^ads\.enable$/] : []), /^calendar\.event$/, /^collab\./,
        ...(steady ? [/^post\.(?:guide|story)$/, /^post\.remix\.own$/] : []),
        /^follow\./, /^goals?\./, /^membership\./, /^post\./,
      ];
    }
    case "writer": {
      const genre = ["article", "novel", "poetry", "nonfiction"][independentTrack];
      const current = state?.works?.find(work => work.stage !== "published");
      return [
        /^extend\./, /^factcheck\./, /^counter-/, /^accept\./,
        ...(risky ? [/^revise\./] : []),
        ...(selective || genre === "article" ? [/^pitch\./] : [/^publish\./]),
        /^edit\./, /^research\./, /^draft\./,
        ...(current ? [] : [new RegExp("^start\\." + genre + "$")]),
        /^rights-(?:voice|screen|translation)/, /^correct\./, /^column\./, /^reading\./, /^review\./, /^interview\./, /^pitch\./,
      ];
    }
    case "politics": {
      const race = ["council", "deputy", "president", "mayor"][independentTrack];
      return [
        /^office\.confirm$/, /^runoff\.appeal$/, /^runoff\.vote$/, /^challenge\.(?:address|defer)$/,
        /^campaign\.signatures$/, /^campaign\.register$/,
        ...(state?.campaign?.partner ? [] : [/^partner\.(?:rada|miro)$/]),
        ...(risky && state?.campaign?.meetings >= 2 ? [/^vote$/] : []),
        /^canvass$/, /^debate$/, ...(steady ? [/^fund$/] : []),
        /^vote$/, /^(?:assembly|cabinet|president|vice|local|minister|diplomat)\./,
        /^opposition$/, ...(state?.support < 25 || !state ? [/^community$/] : []),
        new RegExp("^candidate\\." + race + "$"), /^community$/, /^candidate\.(?:council|deputy)$/,
      ];
    }
    case "rentals": {
      const market = risky ? cities[(cities.indexOf(city) + 1) % cities.length] : city;
      const mode = steady || selective ? "mortgage" : "cash";
      const longerLease = steady || strategy === "ambitious";
      return [
        ...(state?.properties?.length ? [] : [new RegExp("^rentals\\.buy\\." + market + "\\." + mode + "$"), /^rentals\.buy\./]),
        ...(risky ? [/^rentals\.delegate\./] : [/^rentals\.visit\./]),
        steady ? /^rentals\.plan\./ : /^rentals\.warn\./,
        /^rentals\.list\./, longerLease ? /^rentals\.lease\.\d+\.stable$/ : /^rentals\.lease\.\d+\.flexible$/,
        ...(steady ? [/^rentals\.renew\./] : []),
        /^rentals\.repair\./,
      ];
    }
    case "vampire": {
      const feed = state?.hunger >= 32 || risky;
      return [
        risky ? /^vampire\.awaken\.stranger$/ : /^vampire\.awaken\.legacy$/, /^vampire\.awaken\./,
        ...(city === "burgas" && (life.age - 24) % 3 === 1 ? [/^vampire\.travel\.sozopol$/] : []),
        ...(risky && life.age % 4 === 0 ? [/^vampire\.hunter\.parley$/, /^vampire\.hunter\.hide$/] : []),
        ...(risky && (state?.ritual || life.age % 4 === 1) ? [/^vampire\.ritual\.perform$/, /^vampire\.invite\./] : []),
        ...(risky ? [/^vampire\.confront\.commit$/, /^vampire\.confront\.(?!cancel)/] :
          [/^vampire\.hunter\.(?:parley|hide)$/, /^vampire\.lay-low$/]),
        /^vampire\.hunter\.(?:inquiry|watch|clash)$/,
        /^vampire\.ritual\.perform$/, /^vampire\.invite\./, /^vampire\.decade\.(?:act|leave)$/,
        ...(feed && !steady ? [/^vampire\.donor\./] : []),
        ...(feed ? [/^vampire\.drink$/] : []),
        /^vampire\.lore$/, /^vampire\.keeper$/, /^vampire\.buy$/, /^vampire\.trade$/, /^vampire\.refuge$/,
      ];
    }
  }
}

function preferredAction(pack, life, profile, eligible, turn) {
  const candidates = plan(pack, life, profile);
  for (const pattern of candidates) {
    const matches = eligible.filter(action => pattern.test(action.id));
    if (matches.length) return matches[Math.floor(draw(life.seed, life.age, turn) * matches.length)];
  }
  return undefined;
}

function familyVariant(pack, id, entry, life, previous) {
  const text = entry.text.en;
  const state = life.premium?.[pack];
  const was = previous?.premium?.[pack];
  switch (pack) {
    case "actor": {
      const credit = state?.credits?.at(-1);
      if (id === "troupe.perform") return ["performance", "community"];
      if (/^release\./.test(id) && credit) return ["performance", credit.medium, credit.reviews < 45 ? "poor" : credit.reviews < 75 ? "mixed" : "strong"];
      if (/^nomination\./.test(id)) return ["reception", /won/.test(text) ? "award" : "nomination"];
      if (/^sign\./.test(id)) return ["contracts", id.split(".")[1]];
      if (/^(delay|recast)\./.test(id)) return ["contracts", id.split(".")[0]];
      if (id === "reschedule" && state?.contract?.due > was?.contract?.due) return ["contracts", "delay"];
      if (id === "leave" && !state?.contract) return ["contracts", "recast"];
      return null;
    }
    case "creator": {
      if (id === "calendar.event" || id.startsWith("missed-event-")) {
        const local = text.toLowerCase();
        const event = /makers|market/.test(local) ? "market" : /open mic/.test(local) ? "stage" :
          /book festival/.test(local) ? "library" : /city walk/.test(local) ? "walk" : /museum/.test(local) ? "museum" : "";
        if (event) return ["coverage", event];
      }
      if (id.startsWith("copyright.") || id === "copyright-expired")
        return ["copyright", { "copyright.replace": "replacement", "copyright.appeal": "appeal", "copyright.license": "license", "copyright-expired": "expired" }[id] ?? id];
      if (/^sponsor\./.test(id) || id === "missed-correction")
        return ["brand", id === "missed-correction" ? "expired" : /withdraw/.test(id) ? "withdrawn" :
          /correct/.test(id) ? "corrected" : (/disclos/.test(id) || id === "sponsor.publish") ? "disclosed" : id];
      if (state?.crisis?.stage !== was?.crisis?.stage)
        return ["public", state?.crisis?.stage ?? "recovery"];
      return null;
    }
    case "writer": {
      if (/^(publish|accept)\./.test(id)) {
        const work = state?.works?.find(row => row.id === id.split(".")[1]);
        if (work) return ["publishing", work.genre, work.channel];
      }
      if (/\.reviews$/.test(id)) return ["reception", /^Bestseller/.test(text) ? "bestseller" : /^Wide/.test(text) ? "wide" :
        /^(?:Strong|Literary)/.test(text) ? "reviews" : /^Quiet/.test(text) ? "quiet" : "readers"];
      if (/\.(?:honour|prize)$/.test(id)) return ["reception", "prize"];
      if (/^rights-/.test(id)) return ["rights", id.split(/[-.]/)[1]];
      if (/premier/i.test(text) && entry.kind === "event") return ["rights", "premiere"];
      return null;
    }
    case "politics": {
      if (/^(?:vote|runoff\.vote)$/.test(id)) {
        if (state?.campaign?.runoff !== undefined) return ["election", "runoff"];
        if (state?.lastLoss && state.lastLoss !== was?.lastLoss) return ["election", "loss"];
        const role = was?.campaign?.role;
        if (role) return ["election", /presiden/i.test(role) ? "presidential" : role === "deputy" ? "parliamentary" : "municipal"];
      }
      if (/^local\./.test(id)) return ["projects", id.slice(6)];
      if (/^challenge[.-]/.test(id)) return ["mandate", "challenge"];
      if (/^(?:term-end|duty-missed|office\.confirm|appointment-end)$/.test(id)) return ["mandate", /^office|^appoint/.test(id) ? "appointment" : id];
      return null;
    }
    case "rentals": {
      if (/^rentals\.buy\./.test(id)) return ["market", id.split(".")[2]];
      if (/^rentals\.lease\./.test(id)) return ["tenancy", id.split(".")[3]];
      if (/^rentals\.(arrears|turnover)\./.test(id)) return ["tenancy", id.split(".")[1]];
      if (/^rentals\.(repair|wear|plan|warn)\./.test(id))
        return ["upkeep", { plan: "repayment", warn: "notice" }[id.split(".")[1]] ?? id.split(".")[1]];
      return null;
    }
    case "vampire": {
      if (/^vampire\.(buy|trade|drink|reserve)$/.test(id)) return ["hunger", "synthetic"];
      if (/^vampire\.donor\./.test(id)) return ["hunger", "donor"];
      if (id === "vampire.shortage") return ["hunger", "shortage"];
      if (/^vampire\.hunter\./.test(id)) {
        const phase = id.split(".")[2];
        return ["hunters", phase === "parley" ? "truce" : phase === "hide" ? "pursuit" : phase];
      }
      if (/^vampire\.(lore|keeper|decade|ritual)\b/.test(id)) return ["legacy", id.split(".")[1]];
      return null;
    }
  }
}

function noteEntries(report, pack, life, previous, seen, lastRepeated, entries) {
  const prefix = "premium-" + pack + "-";
  let delayed = 0;
  for (const entry of entries) {
    if (!entry.id.startsWith(prefix)) continue;
    const id = entry.id.slice(prefix.length);
    const event = entry.kind === "event";
    const family = familyVariant(pack, id, entry, life, previous);
    if (family) {
      const [name, variant, secondary] = family;
      const keys = [name + "." + variant];
      if (secondary) keys.push((pack === "actor" ? "reception" : name) + "." + secondary);
      for (const key of keys) {
        seen.add(key);
        const variants = report.regionalVariants[key] ??= {};
        variants[entry.city] = (variants[entry.city] ?? 0) + 1;
        if (event) {
          const priorAge = lastRepeated[key];
          if (priorAge !== undefined) {
            const gaps = report.repeatGaps[key] ??= {};
            const gap = entry.age - priorAge;
            gaps[gap] = (gaps[gap] ?? 0) + 1;
          }
          lastRepeated[key] = entry.age;
        }
      }
    }
    if (event && definitions[pack].delayed.test(id)) delayed++;
  }
  return delayed;
}

function runLife(pack, definition, profile, report) {
  const { index, city, strategy } = profile;
  const initial = startCareerLife(newLife(seedAt(index), defaultAvatar, city));
  let life = {
    ...initial, age: definition.start, cash: definition.budget,
    stats: { ...initial.stats, health: 85 },
    ...(pack === "vampire" && { trust: { ...initial.trust, friend: 64 + index % 34 } }),
  };
  const seen = new Set();
  const lastRepeated = {};
  let pendingMax = 0;
  let delayedYears = 0;
  let idleStreak = 0;
  for (let season = 0; season < definition.years && !life.finished; season++) {
    const used = new Set();
    const turns = strategy === "selective" && season % 5 === 4 ? 0
      : strategy === "experimental" ? definition.turns - 1 : definition.turns;
    let actions = 0;
    let seasonEvents = 0;
    if (hasCourtDecision(life)) {
      for (const id of ["defense", "counsel.appointed", "trial", "accept"]) life = doJusticeAction(life, id);
    }
    const officePrompt = politicalOfficeDecision(life);
    if (officePrompt) {
      const preferred = strategy === "experimental" ? /\.(accept|deflect)$/ : /\.(report|answer|account)$/;
      const response = officePrompt.choices.find(choice => preferred.test(choice.id)) ?? officePrompt.choices[0];
      const next = doPathAction(life, response.id);
      if (next !== life) {
        actions++;
        life = next;
      }
    }
    const { pregnancy, naming, notice } = life.lifeSystems.reproduction;
    const globallyBlocked = justiceRestriction(life) || hasPendingStoryDecision(life) || naming || notice || pregnancy?.gestation;
    if (globallyBlocked) report.globalBlockedYears++;
    for (let turn = 0; turn < turns && !globallyBlocked; turn++) {
      const view = premiumView(life, pack);
      const eligible = view.actions.filter(action => !action.disabled && !used.has(action.id));
      const choice = preferredAction(pack, life, profile, eligible, turn);
      if (!choice) break;
      const input = choice.input ? "Season " + life.age + " / " + turn : undefined;
      const next = doPremiumAction(life, pack, choice.id, [pack], input, life.age);
      used.add(choice.id);
      if (next === life) {
        const key = choice.id.replace(/([.-]|\.w)\d+\b/g, "$1#");
        report.rejectedEnabled[key] = (report.rejectedEnabled[key] ?? 0) + 1;
        continue;
      }
      actions++;
      seasonEvents += noteEntries(report, pack, next, life, seen, lastRepeated, next.history.slice(life.history.length));
      life = next;
    }
    const view = premiumView(life, pack);
    for (const action of view.actions) {
      if (used.has(action.id) && action.disabled) report.sameYearBlocks++;
    }
    const outstanding = premiumAgenda(life).filter(entry => entry.pack === pack);
    pendingMax = Math.max(pendingMax, outstanding.length);
    report.totalQueued += outstanding.length;
    if (outstanding.length >= 3) report.yearsWithStackedNotices++;
    report.actionsApplied += actions;
    if (!actions) report.activityFreeYears++;
    report.years++;
    if (healthCareCase(life)?.severity === "urgent") life = doLifeActivity(life, "hospital.emergency");
    const next = playYear(life);
    if (next === life || next.age !== life.age + 1 && !next.finished) {
      report.calendarStops++;
      break;
    }
    const newEvents = next.history.slice(life.history.length);
    seasonEvents += noteEntries(report, pack, next, life, seen, lastRepeated, newEvents);
    if (seasonEvents) delayedYears++;
    const noteworthy = seasonEvents > 0 || newEvents.some(entry => entry.kind === "event" && entry.id.startsWith("premium-" + pack + "-")
      && !/(?:ledger|royalties|\.annual|\.tax)$/.test(entry.id));
    if (!noteworthy) {
      report.blankEventYears++;
      idleStreak++;
      report.longestBlankStreak = Math.max(report.longestBlankStreak, idleStreak);
    } else {
      idleStreak = 0;
    }
    life = next;
  }
  if (pendingMax > report.peakNotifications) report.peakNotifications = pendingMax;
  if (delayedYears) report.livesWithDelayedConsequences++;
  if (life.premium?.[pack]) report.entered++;
  if (life.finished) report.ended++;
  for (const key of seen) report.variants[key] = (report.variants[key] ?? 0) + 1;
}

export function simulatePremiumVariety(pack, count = seedCount) {
  const definition = definitions[pack];
  if (!definition || !Number.isInteger(count) || count < 1 || count > seedCount) throw new Error("Invalid simulation cohort");
  const report = {
    lives: count, entered: 0, ended: 0, years: 0, actionsApplied: 0, activityFreeYears: 0, calendarStops: 0, globalBlockedYears: 0,
    blankEventYears: 0, longestBlankStreak: 0, livesWithDelayedConsequences: 0,
    peakNotifications: 0, totalQueued: 0, yearsWithStackedNotices: 0, sameYearBlocks: 0,
    cohorts: {}, variants: {}, regionalVariants: {}, repeatGaps: {}, rejectedEnabled: {},
  };
  const cohort = definition.cities ?? cities;
  for (let index = 0; index < count; index++) {
    const city = cohort[index % cohort.length];
    const strategy = strategies[Math.floor(index / cohort.length) % strategies.length];
    const cityCohorts = report.cohorts[city] ??= {};
    cityCohorts[strategy] = (cityCohorts[strategy] ?? 0) + 1;
    runLife(pack, definition, { index, city, strategy }, report);
  }
  const expected = Object.entries(definition.expected).flatMap(([family, options]) => options.map(option => family + "." + option));
  const variants = Object.fromEntries(expected.map(key => {
    const lives = report.variants[key] ?? 0;
    const frequency = lives === 0 ? "unobserved" : lives / count < .05 ? "rare" : "common";
    const cityEvents = report.regionalVariants[key] ?? {};
    const appearances = Object.values(cityEvents).reduce((sum, occurrences) => sum + occurrences, 0);
    return [key, { lives, appearances, frequency, cities: cityEvents }];
  }));
  return { ...report, variants };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const packs = process.argv[2] ? process.argv[2].split(",") : simulatedPacks;
  const count = process.argv[3] ? Number(process.argv[3]) : seedCount;
  for (const pack of packs) console.log(JSON.stringify({ pack, ...simulatePremiumVariety(pack, count) }));
}
