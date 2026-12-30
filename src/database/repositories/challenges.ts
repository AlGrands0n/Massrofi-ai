import { db } from '../db';
import type { Challenge, ChallengeCheck, ChallengeKind } from '../../types/finance';
import { DomainError } from '../../services/errors';
import { challengeTotalMinor } from '../../services/finance/challenges';
import { getCurrency } from '../../services/finance/money';
import { isIsoDate, todayIso } from '../../utils/date';
import { newId } from '../../utils/id';

/** Longest weekly challenge (ten years) and longest no-spend window. */
export const MAX_CHALLENGE_WEEKS = 520;
export const MAX_NOSPEND_DAYS = 3650;

export interface NewChallengeInput {
  name: string;
  kind: ChallengeKind;
  currency: string;
  /** Week-1 or weekly amount in minor units. Ignored for no-spend challenges. */
  stepMinor?: number;
  length: number;
  startDate: string;
}

export function challengeCheckId(challengeId: string, week: number): string {
  return `${challengeId}|${week}`;
}

function maxLength(kind: ChallengeKind): number {
  return kind === 'nospend' ? MAX_NOSPEND_DAYS : MAX_CHALLENGE_WEEKS;
}

export async function createChallenge(input: NewChallengeInput): Promise<Challenge> {
  const name = input.name.trim();
  if (!name) throw new DomainError('NAME_REQUIRED');
  getCurrency(input.currency);
  if (!isIsoDate(input.startDate)) throw new DomainError('DATE_INVALID');
  if (!Number.isSafeInteger(input.length) || input.length < 1 || input.length > maxLength(input.kind)) {
    throw new DomainError('CHALLENGE_LENGTH_INVALID');
  }

  const stepMinor = input.kind === 'nospend' ? 0 : (input.stepMinor ?? 0);
  if (input.kind !== 'nospend') {
    if (!Number.isSafeInteger(stepMinor) || stepMinor <= 0) throw new DomainError('AMOUNT_INVALID');
    const total = challengeTotalMinor({ kind: input.kind, stepMinor, length: input.length });
    if (!Number.isSafeInteger(total)) throw new DomainError('AMOUNT_TOO_LARGE');
  }

  const now = new Date().toISOString();
  const challenge: Challenge = {
    id: newId(),
    name,
    kind: input.kind,
    currency: input.currency,
    stepMinor,
    length: input.length,
    startDate: input.startDate,
    createdAt: now,
    updatedAt: now,
  };
  await db.challenges.add(challenge);
  return challenge;
}

/** Newest first. */
export async function listChallenges(): Promise<Challenge[]> {
  const rows = await db.challenges.toArray();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listChallengeChecks(): Promise<ChallengeCheck[]> {
  return db.challengeChecks.toArray();
}

/**
 * Marks a week of a savings challenge as saved, or clears the mark. Marking is idempotent: a week
 * keeps the date it was first marked on.
 */
export async function setWeekChecked(challengeId: string, week: number, checked: boolean): Promise<void> {
  await db.transaction('rw', db.challenges, db.challengeChecks, async () => {
    const challenge = await db.challenges.get(challengeId);
    if (!challenge) throw new DomainError('CHALLENGE_NOT_FOUND');
    if (challenge.kind === 'nospend' || !Number.isSafeInteger(week) || week < 1 || week > challenge.length) {
      throw new DomainError('CHALLENGE_WEEK_INVALID');
    }
    const id = challengeCheckId(challengeId, week);
    if (!checked) {
      await db.challengeChecks.delete(id);
      return;
    }
    if (await db.challengeChecks.get(id)) return;
    await db.challengeChecks.add({
      id,
      challengeId,
      week,
      checkedOn: todayIso(),
      createdAt: new Date().toISOString(),
    });
  });
}

/** Removes a challenge together with its week marks. */
export async function deleteChallenge(id: string): Promise<void> {
  await db.transaction('rw', db.challenges, db.challengeChecks, async () => {
    const existing = await db.challenges.get(id);
    if (!existing) throw new DomainError('CHALLENGE_NOT_FOUND');
    await db.challengeChecks.where('challengeId').equals(id).delete();
    await db.challenges.delete(id);
  });
}
