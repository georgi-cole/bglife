import type { Text } from "../engine.ts";

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const validContentText = (value: unknown, maximum = 2400): value is Text => isRecord(value)
  && Object.keys(value).every(key => key === "bg" || key === "en")
  && typeof value.bg === "string" && value.bg.trim().length > 0 && value.bg.length <= maximum
  && typeof value.en === "string" && value.en.trim().length > 0 && value.en.length <= maximum
  && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value.bg + value.en);
