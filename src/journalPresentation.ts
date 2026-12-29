import type { Memory } from "./engine.ts";
import { getCityEvent } from "./cityLife.ts";
import { isJournalMilestone } from "./journalCopy.ts";

const routineContact = /^contact-(work|study|relationship|retire)-/;
const priorityEvents = /^(tuition-|school-resit-|work-end-|adoption-offer$|health-|pets-(offer|community-enrolment|extended|departure|postcard|inherited)-|budget-(recovery|emergency-lodging)$)/;

export function journalSceneHeading(entry: Memory, featured: boolean) {
  const event = entry.cityEvent;
  if (event && (featured || event.day !== undefined || event.id.startsWith("guest-") || getCityEvent(entry.city, event.id)?.milestone)) {
    return entry.title;
  }
}

export function presentJournalYear(yearEntries: readonly Memory[], pending?: ReadonlySet<string>) {
  const entries: Memory[] = [];
  const routine: Memory[] = [];
  let featured: Memory | undefined;
  let priority = 0;
  for (const entry of yearEntries) {
    if (entry.kind === "year") continue;
    if (entry.kind === "event" && routineContact.test(entry.id)) {
      routine.push(entry);
      continue;
    }
    entries.push(entry);
    const rank = pending?.has(entry.id) && entry.kind === "event" ? 6
      : entry.kind === "end" || priorityEvents.test(entry.id) ? 5
      : entry.kind === "choice" || entry.decision || entry.cityEvent?.id.startsWith("guest-") ? 4
      : isJournalMilestone(entry) ? 3
      : entry.cityEvent || entry.kind === "action" || entry.id.startsWith("childhood") ? 2 : 1;
    if (rank > priority) {
      featured = entry;
      priority = rank;
    }
  }
  const schoolMilestone = featured?.id === "first-grade" || featured?.id.startsWith("school.enroll.");
  const ordered = featured && !schoolMilestone ? [featured, ...entries.filter(entry => entry !== featured)] : entries;
  return { featured, entries: ordered, routine };
}
