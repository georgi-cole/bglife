import assert from "node:assert/strict";
import test from "node:test";
import { advance, decodeSave, doPremiumAction, encodeSave, newLife, startCareerLife } from "../src/engine.ts";
import { agendaExpiries, orderAgenda } from "../src/premiumAgenda.ts";
import { familyOriginEvents, validateEventCatalog } from "../src/premiumEventCatalog.ts";
import { premiumAgenda } from "../src/premiumGameplay.ts";
import { applyVerifiedEntitlements, emptyBillingAccess, markAwaitingPurchase, premiumProducts,
  readStorePurchases, storeIdentifier } from "../src/premiumCommerce.ts";

const text = (bg, en = bg) => ({ bg, en });
const row = (id, priority, dueAge, extra = {}) => ({
  id, priority, dueAge, title: text(id), detail: text(id), cause: text(id), resources: ["attention"], ...extra,
});

test("the shared calendar orders family, immediate danger, due date and stable ID, then explains expiry", () => {
  const life = { ...newLife(19), age: 31 };
  const rows = [row("b", "deadline", 31, { pack: "creator" }), row("a", "deadline", 31, { pack: "creator" }),
    row("campaign", "deadline", 32, { pack: "politics" }), row("hunter", "immediate", 31, { pack: "vampire" }),
    row("naming", "family", 31)];
  assert.deepEqual(orderAgenda(rows, life.age).map(event => [event.id, event.heldBy]), [
    ["naming", undefined], ["hunter", "naming"], ["a", "naming"], ["b", "naming"], ["campaign", "naming"],
  ]);
  assert.equal(orderAgenda(rows.slice(0, 2), life.age)[1].heldBy, "a");
  assert.equal(agendaExpiries(life, rows).length, 3);
  assert.match(agendaExpiries(life, rows)[1].text.en, /naming/);
  assert.deepEqual(orderAgenda(rows, 32).map(event => event.id), ["campaign"]);
});

test("the live catalog validates and rejects duplicated IDs, missing text, dead branches and no-op outcomes", () => {
  const catalog = Object.values(familyOriginEvents);
  assert.deepEqual(validateEventCatalog(catalog), []);
  const [event] = catalog;
  assert.match(validateEventCatalog([event, event]).join("\n"), /duplicate event ID/);
  assert.match(validateEventCatalog([{ ...event, title: text("", ""), closesAt: 0, repeatAfter: 0, choices: [
    { id: "same", label: text("ok"), effects: { outcome: text("nothing") } },
    { id: "same", label: text("ok"), effects: { outcome: text("nothing") } },
  ] }]).join("\n"), /missing translation[\s\S]+unreachable[\s\S]+repeat cooldown[\s\S]+duplicate branch[\s\S]+no state consequence/);
});

test("adult VIP studio branches open in the same life, resolve once, and reproduce across a save", () => {
  const own = ["vip"];
  let life = startCareerLife(newLife(41, null, "sofia"));
  life = doPremiumAction(life, "vip", "studio", own);
  for (let years = 0; years < 15; years++) life = advance(life);
  life = doPremiumAction(life, "vip", "family", own);
  for (let years = 0; years < 4; years++) life = advance(life);
  assert.equal(life.age, 19);
  assert.ok(premiumAgenda(life).some(event => event.id === "vip.studio.first-order"));
  life = advance(life);
  assert.equal(life.age, 20);
  life = advance(life);
  assert.equal(life.age, 21);
  const first = doPremiumAction(life, "vip", "vip.studio.first-order.accept", own);
  const other = doPremiumAction(life, "vip", "vip.studio.first-order.decline", own);
  assert.equal(first.cash - life.cash, 36_000);
  assert.equal(other.cash, life.cash);
  assert.equal(doPremiumAction(first, "vip", "vip.studio.first-order.accept", own), first);
  assert.deepEqual(decodeSave(encodeSave(first)), first);
  assert.ok(advance(life).history.some(entry => entry.id === "agenda-expired-vip.studio.first-order"));
});

test("native store ownership is per SKU and handles pending, refund and restoration", () => {
  assert.equal(new Set(premiumProducts.map(storeIdentifier)).size, 10);
  let access = markAwaitingPurchase(emptyBillingAccess, "writer");
  assert.deepEqual(access.pending, ["writer"]);
  assert.deepEqual(access.owned, []);
  const writer = { store: "apple", productId: storeIdentifier("writer"), purchaseState: "purchased", purchaseToken: "writer-proof" };
  const rows = [
    writer,
    { ...writer, store: "google", productId: storeIdentifier("actor") },
    { ...writer, productId: "different.game.vip" },
    { ...writer, productId: storeIdentifier("vip"), purchaseToken: null },
    { ...writer, productId: storeIdentifier("aesthetics"), revocationDateIOS: 1 },
    { ...writer, productId: storeIdentifier("vampire"), purchaseState: "pending" },
  ];
  const snapshot = readStorePurchases(rows, "apple");
  assert.deepEqual(snapshot, { owned: ["writer"], pending: ["vampire"] });
  assert.deepEqual(readStorePurchases(rows, "google"), { owned: ["actor"], pending: [] });
  assert.equal(applyVerifiedEntitlements(access, null), access);
  access = applyVerifiedEntitlements(access, snapshot.owned);
  assert.deepEqual(access.owned, ["writer"]);
  assert.deepEqual(access.pending, []);
  access = applyVerifiedEntitlements(access, readStorePurchases([], "apple").owned);
  assert.deepEqual(access.revoked, ["writer"]);
  assert.deepEqual(access.owned, []);
  access = applyVerifiedEntitlements(access, snapshot.owned);
  assert.deepEqual(access.owned, ["writer"]);
  assert.deepEqual(access.revoked, []);
});
