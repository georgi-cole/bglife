import assert from "node:assert/strict";
import test from "node:test";
import { newLife, startCareerLife } from "../src/engine.ts";
import { applyRentals, closeRentals, rentalsView } from "../src/premiumRentals.ts";

function adult(seed = 894, age = 30, cash = 18_000_000) {
  const base = startCareerLife(newLife(seed));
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
  const listing = action(life, purchase.state, "rentals.list.1");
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