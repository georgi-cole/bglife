import { isKin } from "./birthFamily.ts";
import { isContactId, type PeopleId } from "./peopleIdentity.ts";

export function giftAmount(input: string): number | null {
  const amount = /^(\d{1,14})(?:[,.](\d{1,2}))?$/.exec(input.trim());
  if (!amount) return null;
  const cents = Number(amount[1]) * 100 + Number((amount[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

export function giftRecipient(source: string): PeopleId | undefined {
  const [scope, contact, action] = source.split(".");
  if (scope === "people" && action === "give-money" && (isContactId(contact) || isKin(contact))) return contact;
}

export function customGiftId(contact: PeopleId, cents: number) {
  return "people." + contact + ".give-money.custom-" + cents;
}

export function customGiftCents(token: string): number | null {
  if (!/^custom-[1-9]\d{0,15}$/.test(token)) return null;
  const cents = Number(token.slice("custom-".length));
  return Number.isSafeInteger(cents) ? cents : null;
}
