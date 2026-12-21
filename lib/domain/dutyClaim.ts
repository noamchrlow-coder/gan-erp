export type DutyClaimResult = 'claimed' | 'unavailable' | 'unconfirmed';

interface DutyClaimWrites {
  updateIfOpen: () => Promise<boolean>;
  insertIfMissing: () => Promise<boolean>;
}

/** Each supplied write must be conditional in the database and acknowledge the affected row. */
export async function confirmDutyClaim(writes: DutyClaimWrites): Promise<DutyClaimResult> {
  try {
    if (await writes.updateIfOpen()) return 'claimed';
    if (await writes.insertIfMissing()) return 'claimed';
    return 'unavailable';
  } catch {
    return 'unconfirmed';
  }
}
