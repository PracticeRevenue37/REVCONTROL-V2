import { describe, expect, it, vi } from 'vitest';

const provider = vi.hoisted(() => ({ deliver: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock('../src/backend/fns/email-delivery.server', () => ({
  deliver: provider.deliver, providerConfigured: () => true, emailProvider: () => 'resend',
  baaPdf: () => { throw new Error('Email must not generate a PDF'); },
}));
import { processOutbox } from '../src/backend/fns/send-email.server';

describe('BAA email delivery boundary', () => {
  it('does not fetch signer records or pass PDF attachments to the provider', async () => {
    const chain = { in: () => chain, lt: () => chain, order: () => chain,
      limit: async () => ({ data: [{ id: 1, to_email: 'synthetic@example.test', template: 'baa_signed',
        attempts: 0, dedupe_key: 'baa:synthetic', data: { signer: 'Patient, Test 0115', path: '/app/baa' } }] }) };
    const from = vi.fn((table: string) => {
      if (table !== 'email_outbox') throw new Error('Signer metadata must never be queried for email');
      return { select: () => chain, update: () => ({ eq: async () => ({ error: null }) }) };
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const result = await processOutbox({ from } as unknown as Parameters<typeof processOutbox>[0]);
      expect(result.sent).toBe(1);
      expect(provider.deliver).toHaveBeenCalledTimes(1);
      const outgoing = provider.deliver.mock.calls[0]?.[0];
      expect(outgoing).not.toHaveProperty('attachments');
      expect(outgoing.html).not.toContain('Patient, Test 0115');
      expect(from).toHaveBeenCalledWith('email_outbox');
    } finally { log.mockRestore(); }
  });
});