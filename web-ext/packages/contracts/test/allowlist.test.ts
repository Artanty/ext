import { describe, expect, it } from 'vitest';
import { isNetAllowed, isNetAllowedAny } from '../src/allowlist';

const rules = [
    { urlPrefix: 'http://127.0.0.1:8787/', methods: ['GET', 'POST'] },
    { urlPrefix: 'https://api.example.com/v1/' },
];

describe('isNetAllowed', () => {
    it('allows url+method pairs matching a rule', () => {
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes', 'POST')).toBe(true);
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes?id=1', 'get')).toBe(true);
    });

    it('blocks urls outside every prefix', () => {
        expect(isNetAllowed(rules, 'http://127.0.0.1:9999/notes', 'POST')).toBe(false);
        expect(isNetAllowed(rules, 'https://evil.example.com/', 'GET')).toBe(false);
    });

    it('blocks methods not listed by the matching rule', () => {
        expect(isNetAllowed(rules, 'http://127.0.0.1:8787/notes', 'DELETE')).toBe(false);
    });

    it('defaults to GET-only when methods are omitted', () => {
        expect(isNetAllowed(rules, 'https://api.example.com/v1/items', 'GET')).toBe(true);
        expect(isNetAllowed(rules, 'https://api.example.com/v1/items', 'POST')).toBe(false);
    });

    it('does not bypass via sibling path without trailing slash', () => {
        const strict = [{ urlPrefix: 'http://h/api/' }];
        expect(isNetAllowed(strict, 'http://h/apiV2/x', 'GET')).toBe(false);
        expect(isNetAllowed(strict, 'http://h/api/x', 'GET')).toBe(true);
    });

    it('treats missing rules as deny-all', () => {
        expect(isNetAllowed(undefined, 'http://127.0.0.1:8787/notes', 'GET')).toBe(false);
        expect(isNetAllowed([], 'http://127.0.0.1:8787/notes', 'GET')).toBe(false);
    });
});

describe('isNetAllowedAny (page-level union of mounted remotes)', () => {
    const map = new Map([
        ['notes', [{ urlPrefix: 'http://127.0.0.1:8787/', methods: ['GET', 'POST'] as const }]],
        ['version-display', [{ urlPrefix: 'http://127.0.0.1:5477/' }]],
    ]);

    it('admits when any mounted remote allows', () => {
        expect(isNetAllowedAny(map, ['version-display', 'notes'], 'http://127.0.0.1:8787/notes', 'POST')).toBe(true);
        expect(isNetAllowedAny(map, ['notes', 'version-display'], 'http://127.0.0.1:5477/envelope.json', 'GET')).toBe(true);
    });

    it('blocks when none of the mounted remotes allows', () => {
        expect(isNetAllowedAny(map, ['version-display'], 'http://127.0.0.1:8787/notes', 'POST')).toBe(false);
        expect(isNetAllowedAny(map, ['notes'], 'http://127.0.0.1:5477/x', 'GET')).toBe(false);
        expect(isNetAllowedAny(map, ['unknown-remote'], 'http://127.0.0.1:8787/', 'GET')).toBe(false);
    });
});
