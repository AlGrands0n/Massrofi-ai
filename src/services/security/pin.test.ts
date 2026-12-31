import { clearPinRecord, createPinRecord, isValidPin, loadPinRecord, savePinRecord, verifyPin, type Deriver } from './pin';

/** A stand-in for PBKDF2 so the record logic can be tested without the browser's crypto. */
const fakeDerive: Deriver = async (pin, salt, iterations) => {
  const out = new Uint8Array(32);
  const text = new TextEncoder().encode(`${pin}|${iterations}|${salt.join(',')}`);
  for (let i = 0; i < text.length; i += 1) out[i % 32] ^= text[i];
  return out;
};

const salt = new Uint8Array(16).fill(7);

describe('isValidPin', () => {
  it('accepts 4 to 8 ASCII digits', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('12345678')).toBe(true);
  });

  it('rejects other lengths, letters, empty text and non-ASCII digits', () => {
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('123456789')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
    expect(isValidPin('')).toBe(false);
    expect(isValidPin('١٢٣٤')).toBe(false);
  });
});

describe('createPinRecord and verifyPin', () => {
  it('accepts the right PIN and rejects a wrong one', async () => {
    const record = await createPinRecord('1234', { derive: fakeDerive, salt });
    expect(await verifyPin('1234', record, { derive: fakeDerive })).toBe(true);
    expect(await verifyPin('1235', record, { derive: fakeDerive })).toBe(false);
    expect(await verifyPin('12345', record, { derive: fakeDerive })).toBe(false);
  });

  it('stores the salt and iteration count next to the hash', async () => {
    const record = await createPinRecord('1234', { derive: fakeDerive, salt });
    expect(record.salt).toBe(btoa(String.fromCharCode(...salt)));
    expect(record.iterations).toBeGreaterThan(0);
  });
});

describe('stored PIN record', () => {
  beforeEach(() => {
    clearPinRecord();
  });

  it('saves, loads and clears the record', async () => {
    const record = await createPinRecord('1234', { derive: fakeDerive, salt });
    savePinRecord(record);
    expect(loadPinRecord()).toEqual(record);
    clearPinRecord();
    expect(loadPinRecord()).toBeNull();
  });

  it('treats unreadable or incomplete stored data as no PIN', () => {
    localStorage.setItem('masroofi-pin', '{not json');
    expect(loadPinRecord()).toBeNull();
    localStorage.setItem('masroofi-pin', JSON.stringify({ salt: 'x' }));
    expect(loadPinRecord()).toBeNull();
  });
});
