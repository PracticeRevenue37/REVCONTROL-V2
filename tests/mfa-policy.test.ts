import { describe, expect, it } from 'vitest';
import { canTurnOffTwoStep, needsCodeScreen, readPendingSetup, savePendingSetup, PENDING_SETUP_MS } from '../src/lib/mfa-policy';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('two-step sign-in rules (PRD 13.2)', () => {
  it('practice user with two-step off is not asked for a code', () => {
    expect(needsCodeScreen('practice_owner', { currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
  });
  it('practice user with two-step on is asked for a code', () => {
    expect(needsCodeScreen('practice_member', { currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
  });
  it('staff are always asked, even without an authenticator yet', () => {
    for (const r of ['admin', 'coder', 'sales'] as const) expect(needsCodeScreen(r, { currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(true);
  });
  it('nobody is asked again after entering the code', () => {
    expect(needsCodeScreen('admin', { currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
  });
  it('staff cannot turn two-step off; practice users can', () => {
    expect(canTurnOffTwoStep('admin')).toBe(false);
    expect(canTurnOffTwoStep('coder')).toBe(false);
    expect(canTurnOffTwoStep('sales')).toBe(false);
    expect(canTurnOffTwoStep('practice_owner')).toBe(true);
  });
  it('reloading /mfa keeps the same QR for 10 minutes, then expires', () => {
    const s = mem();
    savePendingSetup({ userId: 'u1', id: 'f1', qr: '<svg/>', secret: 'S', createdAt: 0 }, s);
    expect(readPendingSetup('u1', 9 * 60_000, s)?.id).toBe('f1');
    expect(readPendingSetup('u1', PENDING_SETUP_MS + 1, s)).toBeNull();
  });
  it('a pending setup is never reused for another user', () => {
    const s = mem();
    savePendingSetup({ userId: 'u1', id: 'f1', qr: '<svg/>', secret: 'S', createdAt: 0 }, s);
    expect(readPendingSetup('u2', 1000, s)).toBeNull();
  });
});
