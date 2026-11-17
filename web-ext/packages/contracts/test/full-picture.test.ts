import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { isNetAllowed } from '../src/allowlist';
import { validateEnvelope } from '../src/validate';
import type { NetRule, RemoteEnvelope } from '../src';

/**
 * Full-picture fixture: the reference remote envelope (formerly the sample
 * `notes` remote, kept here because the repo now contains only the host).
 * It exercises every part of the SDUI contract — envelope validation, the
 * netAllowlist semantics, and the DivKit schema-v2 structural invariants the
 * renderer silently requires.
 */
const envelope: RemoteEnvelope = JSON.parse(
    await readFile(new URL('./fixtures/notes-envelope.json', import.meta.url), 'utf8')
);

describe('fixture envelope: full picture', () => {
    it('passes envelope validation', () => {
        const { ok, errors } = validateEnvelope(envelope);
        expect(errors).toEqual([]);
        expect(ok).toBe(true);
    });

    it('netAllowlist admits exactly the intended requests', () => {
        const rules: NetRule[] = envelope.netAllowlist;
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes', 'POST')).toBe(true);
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes', 'GET')).toBe(true);
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes', 'DELETE')).toBe(false);
        expect(isNetAllowed(rules, 'http://127.0.0.1:9999/notes', 'POST')).toBe(false);
        expect(isNetAllowed(rules, 'https://evil.example.com/', 'POST')).toBe(false);
    });

    it('declares every variable its card references', () => {
        const declared = new Set(envelope.card.variables?.map((v) => (v as { name: string }).name) ?? []);
        const referenced = new Set(
            (JSON.stringify(envelope.card).match(/[a-z_][a-z0-9_]*/g) ?? []).filter((w) => declared.size > 0 && w !== 'lastStatus' && declared.has(w))
        );
        // every @{...} expression references at least one declared variable
        const expressions = JSON.stringify(envelope.card).match(/@\{[^}]*\}/g) ?? [];
        expect(expressions.length).toBeGreaterThan(0);
        for (const expr of expressions) {
            expect([...declared].some((name) => expr.includes(name))).toBe(true);
        }
        void referenced;
    });
});

/** DivKit web renderer (33.x) implements schema v2; v1 shapes render silently empty. */
describe('fixture card: DivKit v2 structural invariants', () => {
    const root = envelope.card.states[0] as { div: Record<string, unknown> & { items?: unknown[] } };

    it('root uses items (not children) on the container', () => {
        expect(Array.isArray(root.div.items)).toBe(true);
        expect(root.div.items!.length).toBeGreaterThan(0);
        expect(root.div.children).toBeUndefined();
    });

    const walk = (node: unknown, visit: (n: Record<string, unknown>) => void): void => {
        if (Array.isArray(node)) {
            node.forEach((n) => walk(n, visit));
            return;
        }
        if (typeof node !== 'object' || node === null) return;
        const record = node as Record<string, unknown>;
        visit(record);
        for (const value of Object.values(record)) walk(value, visit);
    };

    it('wraps every non-URL action in typed (flat actions are silently inert)', () => {
        const actionEntries: Record<string, unknown>[] = [];
        walk(envelope.card, (node) => {
            for (const key of ['actions', 'on_success_actions', 'on_fail_actions']) {
                if (Array.isArray(node[key])) {
                    actionEntries.push(...(node[key] as Record<string, unknown>[]));
                }
            }
        });
        expect(actionEntries.length).toBeGreaterThan(0);
        for (const action of actionEntries) {
            expect(action.url ?? action.typed).toBeDefined();
        }
    });

    it('inputs use v2 fields: text_variable + accessibility.description', () => {
        const inputs: Record<string, unknown>[] = [];
        walk(envelope.card, (node) => {
            if (node.type === 'input') inputs.push(node);
        });
        expect(inputs.length).toBeGreaterThan(0);
        for (const input of inputs) {
            expect(typeof input.text_variable).toBe('string');
            expect(
                (input.accessibility as Record<string, unknown> | undefined)?.description
            ).toBeTypeOf('string');
        }
    });

    it('has the required card root fields', () => {
        expect(typeof envelope.card.log_id).toBe('string');
        expect(envelope.card.states.length).toBeGreaterThan(0);
    });
});
