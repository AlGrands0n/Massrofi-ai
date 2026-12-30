import { db } from '../db';
import {
  createChallenge,
  deleteChallenge,
  listChallengeChecks,
  listChallenges,
  setWeekChecked,
} from './challenges';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const base = { name: 'Save 52 weeks', kind: 'ladder' as const, currency: 'USD', stepMinor: 1000, length: 52, startDate: '2026-12-01' };

describe('createChallenge', () => {
  it('stores a trimmed name and the schedule', async () => {
    const challenge = await createChallenge({ ...base, name: '  Ladder  ' });
    expect(challenge).toMatchObject({ name: 'Ladder', kind: 'ladder', stepMinor: 1000, length: 52, startDate: '2026-12-01' });
    expect(await listChallenges()).toHaveLength(1);
  });

  it('ignores the amount for no-spend challenges', async () => {
    const challenge = await createChallenge({ ...base, kind: 'nospend', stepMinor: 500, length: 7 });
    expect(challenge.stepMinor).toBe(0);
  });

  it('rejects invalid input', async () => {
    await expect(createChallenge({ ...base, name: ' ' })).rejects.toMatchObject({ code: 'NAME_REQUIRED' });
    await expect(createChallenge({ ...base, stepMinor: 0 })).rejects.toMatchObject({ code: 'AMOUNT_INVALID' });
    await expect(createChallenge({ ...base, length: 0 })).rejects.toMatchObject({ code: 'CHALLENGE_LENGTH_INVALID' });
    await expect(createChallenge({ ...base, length: 521 })).rejects.toMatchObject({ code: 'CHALLENGE_LENGTH_INVALID' });
    await expect(createChallenge({ ...base, kind: 'nospend', length: 3651 })).rejects.toMatchObject({
      code: 'CHALLENGE_LENGTH_INVALID',
    });
    await expect(createChallenge({ ...base, startDate: '2026-13-01' })).rejects.toMatchObject({ code: 'DATE_INVALID' });
    await expect(createChallenge({ ...base, stepMinor: 1e15 })).rejects.toMatchObject({ code: 'AMOUNT_TOO_LARGE' });
    expect(await listChallenges()).toHaveLength(0);
  });
});

describe('setWeekChecked', () => {
  it('marks a week once, keeps its first date, and clears it again', async () => {
    const challenge = await createChallenge(base);
    await setWeekChecked(challenge.id, 2, true);
    const first = (await listChallengeChecks())[0];
    await setWeekChecked(challenge.id, 2, true);
    const checks = await listChallengeChecks();
    expect(checks).toHaveLength(1);
    expect(checks[0].checkedOn).toBe(first.checkedOn);

    await setWeekChecked(challenge.id, 2, false);
    expect(await listChallengeChecks()).toHaveLength(0);
  });

  it('rejects weeks outside the challenge, no-spend challenges, and unknown challenges', async () => {
    const challenge = await createChallenge(base);
    await expect(setWeekChecked(challenge.id, 0, true)).rejects.toMatchObject({ code: 'CHALLENGE_WEEK_INVALID' });
    await expect(setWeekChecked(challenge.id, 53, true)).rejects.toMatchObject({ code: 'CHALLENGE_WEEK_INVALID' });

    const noSpend = await createChallenge({ ...base, kind: 'nospend', length: 7 });
    await expect(setWeekChecked(noSpend.id, 1, true)).rejects.toMatchObject({ code: 'CHALLENGE_WEEK_INVALID' });

    await expect(setWeekChecked('missing', 1, true)).rejects.toMatchObject({ code: 'CHALLENGE_NOT_FOUND' });
  });
});

describe('deleteChallenge', () => {
  it('removes the challenge and its week marks', async () => {
    const challenge = await createChallenge(base);
    await setWeekChecked(challenge.id, 1, true);
    await deleteChallenge(challenge.id);
    expect(await listChallenges()).toHaveLength(0);
    expect(await listChallengeChecks()).toHaveLength(0);
    await expect(deleteChallenge(challenge.id)).rejects.toMatchObject({ code: 'CHALLENGE_NOT_FOUND' });
  });
});
