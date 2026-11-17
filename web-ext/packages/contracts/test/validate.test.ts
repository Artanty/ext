import { describe, expect, it } from 'vitest';
import { validateEnvelope } from '../src/validate';

const validEnvelope = {
    envelopeVersion: 1,
    remoteId: 'notes',
    name: 'Notes',
    netAllowlist: [{ urlPrefix: 'http://127.0.0.1:8787/', methods: ['GET', 'POST'] }],
    card: {
        log_id: 'notes',
        states: [{ state_id: 0, div: { type: 'container' } }],
        variables: [{ name: 'counter', type: 'integer', value: 0 }],
    },
};

describe('validateEnvelope', () => {
    it('accepts a well-formed envelope', () => {
        const result = validateEnvelope(validEnvelope);
        expect(result.ok).toBe(true);
        expect(result.errors).toEqual([]);
        expect(result.envelope?.remoteId).toBe('notes');
    });

    it('rejects an unknown envelope version', () => {
        const result = validateEnvelope({ ...validEnvelope, envelopeVersion: 2 });
        expect(result.ok).toBe(false);
        expect(result.errors.some((e) => e.includes('envelopeVersion'))).toBe(true);
    });

    it('rejects a bad remoteId', () => {
        const result = validateEnvelope({ ...validEnvelope, remoteId: 'Bad_Id' });
        expect(result.ok).toBe(false);
    });

    it('rejects non-http net prefixes', () => {
        const result = validateEnvelope({
            ...validEnvelope,
            netAllowlist: [{ urlPrefix: 'chrome-extension://x/' }],
        });
        expect(result.ok).toBe(false);
    });

    it('requires states and log_id on the card', () => {
        const result = validateEnvelope({ ...validEnvelope, card: { states: [] } });
        expect(result.ok).toBe(false);
        expect(result.errors.some((e) => e.includes('log_id') || e.includes('states'))).toBe(true);
    });

    it('rejects unknown top-level properties', () => {
        const result = validateEnvelope({ ...validEnvelope, scripts: ['evil.js'] });
        expect(result.ok).toBe(false);
    });
});
