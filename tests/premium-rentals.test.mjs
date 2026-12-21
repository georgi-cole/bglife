import assert from "node:assert/strict";
import test from "node:test";
import { defaultAvatar } from "../src/avatar.ts";
import { decodeSave, doAction, doLifeActivity, doPremiumAction, encodeSave, getEstate, newLife, newProfileLife, playYear, startCareerLife } from "../src/engine.ts";
import { premiumView } from "../src/premiumGameplay.ts";
import { applyRentals, closeRentals, onRentalContactDeath, rentalsAgenda, rentalsEstateValues, rentalsView, settleRentalsOffice } from "../src/premiumRentals.ts";

function adult(seed = 894, age = 30, cash = 18_000_000) {
  const base = startCareerLife(newLife(seed, null, "tryavna"));
  return {
    ...base, age, cash,
    lifeSystems: { ...base.lifeSystems, bank: { ...base.lifeSystems.bank, accountOpen: true } },
    path: { ...base.path, work: { ...base.path.work, job: { gross: 250_000, monthsLeft: null } } },
  };
}

function action(life, state, id) {
  const result = applyRentals(life, state, id);
  assert.ok(result, id);
  return result;
}

function buyAndLease(life, market = "tryavna", loan = "cash", tenant = "stable") {
  const purchase = action(life, undefined, "rentals.buy." + market + "." + loan);
  const ready = life.city === market ? purchase.state : action(life, purchase.state, "rentals.visit.1").state;
  const listing = action(life, ready, "rentals.list.1");
  return action(life, listing.state, "rentals.lease.1." + tenant);
}

test("rental markets retain distinct capital needs and a three-home cap", () => {
  const life = adult();
  const cities = ["sofia", "plovdiv", "varna", "tryavna"];
  const cashNeeds = cities.map(city => -action(life, undefined, "rentals.buy." + city + ".cash").cashDelta);
  assert.equal(new Set(cashNeeds).size, 4);
  assert.equal(cashNeeds[3], Math.min(...cashNeeds));
  let state;
  for (const city of cities.slice(1)) state = action(life, state, "rentals.buy." + city + ".cash").state;
  assert.deepEqual(state.properties.map(home => home.id), [1, 2, 3]);
  assert.equal(applyRentals(life, state, "rentals.buy.tryavna.cash"), null);
  assert.match(rentalsView(life, state).facts[0].en, /3\/3/);
  assert.equal(applyRentals({ ...life, age: 17 }, undefined, "rentals.buy.tryavna.cash"), null);
});

test("investment mortgage is separate from the home loan and requires an income and buffer", () => {
  const life = adult();
  const low = { ...life, cash: 100_000 };
  assert.equal(applyRentals(low, undefined, "rentals.buy.tryavna.mortgage"), null);
  const inactive = { ...life, path: { ...life.path, work: { ...life.path.work, job: null } } };
  assert.equal(applyRentals(inactive, undefined, "rentals.buy.tryavna.mortgage"), null);
  const personalDebt = { ...life, lifeSystems: { ...life.lifeSystems, bank: { ...life.lifeSystems.bank, mortgage: 45_000 } } };
  const home = action(personalDebt, undefined, "rentals.buy.tryavna.mortgage").state.properties[0];
  assert.ok(home.mortgage > 0 && home.installment > 0);
  assert.equal(personalDebt.lifeSystems.bank.mortgage, 45_000);
});

test("leases start after listing and deposits do not enter spendable income", () => {
  const life = adult();
  const { state } = action(life, undefined, "rentals.buy.tryavna.cash");
  assert.equal(applyRentals(life, state, "rentals.lease.1.stable"), null);
  const lease = buyAndLease(life);
  assert.equal(lease.cashDelta, undefined);
  assert.ok(lease.state.properties[0].lease.deposit > 0);
  const updated = closeRentals(life, lease.state, false);
  assert.ok(updated.state.lastYear.rentalIncome <= lease.state.properties[0].lease.annualRent);
  assert.ok(updated.events.some(event => event.id === "rentals.annual"));
});

test("renewal preserves escrow and no duplicate settlement can charge the wallet again", () => {
  const life = adult();
  const { state } = buyAndLease(life, "varna", "cash", "flexible");
  const previousLease = state.properties[0].lease;
  const renewed = action(life, state, "rentals.renew.1").state;
  assert.equal(renewed.properties[0].lease.deposit, previousLease.deposit);
  assert.equal(renewed.properties[0].lease.endsAt, previousLease.endsAt + 1);
  assert.equal(applyRentals(life, renewed, "rentals.renew.1"), null);
  const first = closeRentals(life, renewed, false);
  assert.deepEqual(closeRentals(life, first.state, false), { state: first.state });
  assert.deepEqual(closeRentals(life, renewed, false), first);
});

test("arrears can be managed, settlement can use escrow once, and strict conflicts preserve existing obligations", () => {
  const life = adult();
  const { state } = buyAndLease(life);
  let late;
  for (let seed = 1; seed <= 80 && !late; seed++) {
    const aged = { ...life, seed };
    const settled = closeRentals(aged, state, false);
    if (settled.state.properties[0].lease.arrears) late = { life: { ...aged, age: aged.age + 1 }, rentals: settled.state };
  }
  assert.ok(late, "arrears appear with at least one deterministic seed");
  const warning = action(late.life, late.rentals, "rentals.warn.1");
  assert.equal(warning.state.properties[0].lease.noticeAt, late.life.age);
  const turnover = closeRentals(late.life, warning.state, false);
  assert.ok(turnover.events.some(event => event.id === "rentals.turnover.1"));
  assert.equal(turnover.state.properties[0].lease, undefined);
  const conflict = { bg: "Несъвместимост", en: "Incompatible duties" };
  assert.equal(applyRentals(late.life, late.rentals, "rentals.buy.tryavna.cash", undefined, conflict), null);
  assert.ok(applyRentals(late.life, late.rentals, "rentals.repair.1", undefined, conflict));
  assert.ok(applyRentals(late.life, late.rentals, "rentals.sell.1", undefined, conflict));
});

test("annual running costs never overspend cash and any unpaid costs remain attached to the home", () => {
  const funded = adult();
  const { state } = action(funded, undefined, "rentals.buy.tryavna.mortgage");
  const year = closeRentals({ ...funded, cash: 500 }, state, false);
  assert.equal(year.cashDelta, -500);
  assert.ok(year.state.properties[0].operatingDebt > 0);
  assert.ok(year.state.properties[0].mortgage > state.properties[0].mortgage);
  assert.equal(year.state.lastYear.mortgagePaid, 0);
});

test("death closes leases and assets, transfers net proceeds, and records one estate settlement", () => {
  const life = adult();
  const { state } = buyAndLease(life, "tryavna", "mortgage");
  const final = closeRentals(life, state, true);
  assert.equal(final.state.properties.length, 0);
  assert.ok(final.cashDelta > 0);
  assert.ok(final.events.some(event => event.id === "rentals.estate"));
  assert.deepEqual(closeRentals(life, final.state, true), { state: final.state });
});
test("v1 keeps the original remote lease, fees and estate liquidation for old command histories", () => {
  const life = { ...adult(), city: "sofia" };
  const apply = (state, id) => applyRentals(life, state, id, undefined, undefined, 1).state;
  const bought = apply(undefined, "rentals.buy.tryavna.cash");
  assert.equal(applyRentals(life, bought, "rentals.delegate.1", undefined, undefined, 1), null);
  assert.equal(applyRentals(life, bought, "rentals.list.1"), null);
  const listed = apply(bought, "rentals.list.1");
  const signed = apply(listed, "rentals.lease.1.stable");
  assert.equal(signed.properties[0].lease.contractId, undefined);
  const year = closeRentals(life, signed, false, 1);
  assert.equal(year.state.lastYear.taxPaid, undefined);
  assert.equal(year.cashDelta, year.state.lastYear.rentalIncome - year.state.lastYear.operatingPaid);
  assert.equal(closeRentals(life, year.state, true, 1).events[0].id, "rentals.estate");
});

test("moving keeps the address and tenant, while remote work needs a visit or an agency and public office can delegate", () => {
  const original = adult();
  const before = { ...original, path: { ...original.path, work: { ...original.path.work, job: null } },
    premium: { rentals: buyAndLease(original).state } };
  const moved = doAction(before, "move.varna");
  assert.equal(moved.city, "varna");
  const remote = moved.premium.rentals;
  assert.equal(remote.properties[0].market, "tryavna");
  assert.deepEqual(remote.properties[0].lease, before.premium.rentals.properties[0].lease);
  assert.equal(applyRentals(moved, remote, "rentals.repair.1"), null);
  const visited = action(moved, remote, "rentals.visit.1");
  assert.ok(visited.cashDelta < 0);
  assert.ok(applyRentals(moved, visited.state, "rentals.repair.1"));
  assert.equal(applyRentals(moved, visited.state, "rentals.visit.1"), null);
  const conflict = { bg: "Несъвместима служба", en: "Incompatible office" };
  const frozen = settleRentalsOffice(remote, "freeze");
  assert.equal(frozen.officeFrozen, true);
  assert.equal(applyRentals(moved, frozen, "rentals.buy.varna.cash", undefined, conflict), null);
  const delegated = applyRentals(moved, frozen, "rentals.delegate.1", undefined, conflict);
  assert.ok(delegated?.state.properties[0].managed);
  assert.ok(settleRentalsOffice(frozen, "delegate").properties[0].managed);
  assert.equal(applyRentals(moved, delegated.state, "rentals.self-manage.1", undefined, conflict), null);
  const annual = closeRentals(moved, delegated.state, false);
  assert.ok(annual.state.lastYear.managementPaid > 0);
  assert.equal(annual.state.properties[0].lease.contractId, remote.properties[0].lease.contractId);
  assert.equal(annual.state.properties[0].lease.deposit, remote.properties[0].lease.deposit);
});

test("a designated living heir receives the same properties and escrow once, while an invalid plan falls back to sale", () => {
  const base = adult();
  const life = { ...base, lifeSystems: { ...base.lifeSystems, legacy: { heirs: ["friend"], prepared: true } } };
  const { state } = buyAndLease(life, "tryavna", "mortgage");
  const planned = action(life, state, "rentals.heir.friend").state;
  const before = planned.properties[0];
  const death = { ...life, finished: true, death: { age: life.age, cause: "oldAge" } };
  const result = closeRentals(death, planned, true);
  assert.equal(result.state.inherited.owner, "friend");
  assert.deepEqual(result.state.inherited.properties[0], before);
  assert.ok(before.mortgage > 0 && before.lease.deposit > 0);
  assert.equal(result.cashDelta, undefined);
  assert.deepEqual(rentalsEstateValues(result.state), { value: 0, debt: 0 });
  assert.ok(rentalsView(death, result.state).facts.some(fact => fact.en.includes("active leases and escrow")));
  assert.deepEqual(closeRentals(death, result.state, true), { state: result.state });
  const successorDies = onRentalContactDeath(life, planned, "friend");
  assert.equal(successorDies.rentalHeir, undefined);
  assert.deepEqual(successorDies.properties, planned.properties);
  for (const ended of [
    { ...death, deceased: { friend: { age: 44, cause: "oldAge" } } },
    { ...death, death: null, endReason: "gaveUp" },
  ]) {
    const liquidated = closeRentals(ended, planned, true);
    assert.equal(liquidated.state.inherited, undefined);
    assert.equal(liquidated.events[0].id, "rentals.estate");
  }
});

test("strategy can favor short leases in Sofia and stable occupancy in Tryavna", () => {
  function total(city, strategy) {
    const template = { ...adult(), city };
    const { state } = buyAndLease(template, city, "cash", strategy);
    let result = 0;
    for (let seed = 1; seed <= 120; seed++) result += closeRentals({ ...template, seed }, state, false).state.lastYear.net;
    return result;
  }
  assert.ok(total("sofia", "flexible") > total("sofia", "stable"));
  assert.ok(total("tryavna", "stable") > total("tryavna", "flexible"));
});

test("one property can be signed, renewed, fall into arrears, settle escrow, and be sold", () => {
  function scenario(seed) {
    let life = { ...adult(seed), city: "varna" };
    let state = buyAndLease(life, "varna", "cash", "flexible").state;
    const firstLease = state.properties[0].lease;
    const deadline = rentalsAgenda(life, state)[0];
    assert.equal(deadline.action, "rentals.renew.1");
    assert.equal(deadline.dueAge, life.age);
    state = action(life, state, deadline.action).state;
    const first = closeRentals(life, state, false);
    state = first.state;
    const remaining = state.properties[0].lease;
    if (!remaining?.arrears) return;
    assert.equal(remaining.contractId, firstLease.contractId);
    assert.equal(remaining.deposit, firstLease.deposit);
    assert.equal(state.lastYear.taxPaid, Math.round(state.lastYear.rentalIncome * .09));
    assert.match(rentalsView(life, state).facts.at(-1).en, /Tax on collected rent/);
    life = { ...life, age: life.age + 1, cash: life.cash + first.cashDelta };
    const warning = action(life, state, "rentals.warn.1");
    const next = closeRentals(life, warning.state, false);
    assert.ok(next.events.some(event => event.id === "rentals.turnover.1"));
    assert.equal(next.state.properties[0].lease, undefined);
    life = { ...life, age: life.age + 1, cash: life.cash + next.cashDelta };
    const sale = action(life, next.state, "rentals.sell.1");
    assert.ok(sale.cashDelta > 0);
    assert.equal(sale.state.properties.length, 0);
    return sale;
  }
  assert.ok(Array.from({ length: 40 }, (_, index) => index + 1).some(scenario));
});

test("the normal life tape replays death with a tenant, escrow and a verified property successor", () => {
  const profile = { name: "Мила Иванова", talent: "none", vip: true, wealthy: true, disposition: null };
  let life = startCareerLife(newProfileLife({ seed: 1, city: "tryavna", presentation: "female", avatar: defaultAvatar, profile }));
  while (life.age < 27 && !life.finished) life = playYear(life);
  assert.equal(life.age, 27);
  const owned = ["rentals"];
  const rent = id => {
    const next = doPremiumAction(life, "rentals", id, owned);
    assert.notEqual(next, life, id);
    life = next;
  };
  rent("rentals.buy.tryavna.cash");
  for (const id of ["legacy.add.friend", "legacy.prepare"]) life = doLifeActivity(life, id);
  rent("rentals.heir.friend");
  let lastProperty;
  while (!life.finished && life.age < 110) {
    for (const action of ["rentals.list.1", "rentals.lease.1.stable", "rentals.renew.1", "rentals.repair.1"]) {
      if (action === "rentals.repair.1" && life.premium.rentals.properties[0].condition >= 58) continue;
      if (premiumView(life, "rentals").actions.some(candidate => candidate.id === action && !candidate.disabled)) rent(action);
    }
    lastProperty = life.premium.rentals.properties[0];
    const next = playYear(life);
    assert.notEqual(next, life);
    life = next;
  }
  assert.ok(life.death);
  assert.ok(lastProperty.lease.contractId && lastProperty.lease.deposit);
  assert.equal(life.premium.rentals.inherited.owner, "friend");
  assert.deepEqual(life.premium.rentals.inherited.properties[0], lastProperty);
  assert.equal(getEstate(life).investmentHomes, undefined);
  assert.equal(life.history.filter(row => row.id === "premium-rentals-rentals.inherited").length, 1);
  assert.deepEqual(decodeSave(encodeSave(life)), life);
});
