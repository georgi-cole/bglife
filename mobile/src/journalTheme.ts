import { Platform } from "react-native";
import { color } from "./ui";

export const darkJournal = Platform.OS === "ios";

export const journalColor = {
  paper: darkJournal ? "#211B1F" : color.paper,
  card: darkJournal ? "#2B2427" : color.surface,
  raised: darkJournal ? "#362C30" : color.lightGreen,
  rule: darkJournal ? "#534348" : color.line,
  ink: darkJournal ? "#F6EDE2" : color.ink,
  muted: darkJournal ? "#C8B9AF" : color.muted,
  accent: darkJournal ? "#F6A178" : color.green,
  gain: darkJournal ? "#AED6AA" : color.green,
  loss: darkJournal ? "#FFB3A0" : color.red,
  banner: darkJournal ? "#30262B" : color.deep,
  dock: darkJournal ? "#211A1E" : color.surface,
  play: darkJournal ? "#FFBE94" : color.gold,
} as const;
