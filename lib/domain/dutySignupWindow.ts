const ganClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Compare a shift's wall-clock end with the time at the gan, not the visitor's device timezone. */
export function hasDatedDutyEnded(dateIso: string, endTime: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime)) {
    return true; // A malformed dated shift cannot safely accept signups.
  }
  const parts = Object.fromEntries(ganClock.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` >= `${dateIso}T${endTime}`;
}
