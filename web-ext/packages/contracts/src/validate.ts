import type { RemoteEnvelope } from './index';

export interface EnvelopeValidation {
    ok: boolean;
    errors: string[];
    envelope?: RemoteEnvelope;
}

/**
 * Hand-rolled structural validation of the envelope, mirroring
 * schema/envelope.schema.json. Deliberately not Ajv: Ajv compiles schemas
 * with `new Function`, which violates the extension's MV3 CSP
 * (script-src 'self' — no unsafe-eval). This same validator runs at compose
 * time, so build and runtime enforce identical rules.
 */
const REMOTE_ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
const URL_PREFIX_RE = /^https?:\/\//;
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];
const TOP_LEVEL_KEYS = ['envelopeVersion', 'remoteId', 'name', 'netAllowlist', 'templates', 'card'];
const CARD_KEYS = ['log_id', 'states', 'variables', 'variable_triggers', 'timers', 'functions'];
const RULE_KEYS = ['urlPrefix', 'methods'];

const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateEnvelope(data: unknown): EnvelopeValidation {
    const errors: string[] = [];
    const fail = (path: string, msg: string) => errors.push(`${path} ${msg}`);

    if (!isObject(data)) {
        return { ok: false, errors: ['/ must be an object'] };
    }

    if (data.envelopeVersion !== 1) fail('/envelopeVersion', 'must be 1');
    if (typeof data.remoteId !== 'string' || !REMOTE_ID_RE.test(data.remoteId)) {
        fail('/remoteId', 'must match ^[a-z][a-z0-9-]{1,31}$');
    }
    if (typeof data.name !== 'string' || data.name.length < 1 || data.name.length > 64) {
        fail('/name', 'must be a string of 1..64 characters');
    }

    if (!Array.isArray(data.netAllowlist)) {
        fail('/netAllowlist', 'must be an array');
    } else {
        if (data.netAllowlist.length > 32) fail('/netAllowlist', 'must have at most 32 items');
        data.netAllowlist.forEach((rule, i) => {
            const path = `/netAllowlist/${i}`;
            if (!isObject(rule)) {
                fail(path, 'must be an object');
                return;
            }
            for (const key of Object.keys(rule)) {
                if (!RULE_KEYS.includes(key)) fail(path, `unknown property "${key}"`);
            }
            if (typeof rule.urlPrefix !== 'string' || !URL_PREFIX_RE.test(rule.urlPrefix)) {
                fail(`${path}/urlPrefix`, 'must be an http(s) URL prefix');
            }
            if (rule.methods !== undefined) {
                const methods = rule.methods;
                const valid =
                    Array.isArray(methods) &&
                    methods.length > 0 &&
                    new Set(methods).size === methods.length &&
                    methods.every((m) => typeof m === 'string' && METHODS.includes(m));
                if (!valid) {
                    fail(`${path}/methods`, `must be a non-empty duplicate-free list of ${METHODS.join('|')}`);
                }
            }
        });
    }

    if (!isObject(data.card)) {
        fail('/card', 'must be an object');
    } else {
        const card = data.card;
        for (const key of Object.keys(card)) {
            if (!CARD_KEYS.includes(key)) fail('/card', `unknown property "${key}"`);
        }
        if (typeof card.log_id !== 'string' || card.log_id.length < 1) {
            fail('/card/log_id', 'must be a non-empty string');
        }
        if (!Array.isArray(card.states) || card.states.length < 1) {
            fail('/card/states', 'must be a non-empty array');
        } else {
            card.states.forEach((state, i) => {
                if (!isObject(state)) {
                    fail(`/card/states/${i}`, 'must be an object');
                } else {
                    if (!('state_id' in state)) fail(`/card/states/${i}`, 'must have state_id');
                    if (!('div' in state)) fail(`/card/states/${i}`, 'must have div');
                }
            });
        }
    }

    if (data.templates !== undefined && !isObject(data.templates)) {
        fail('/templates', 'must be an object');
    }

    for (const key of Object.keys(data)) {
        if (!TOP_LEVEL_KEYS.includes(key)) fail(`/${key}`, 'is not an allowed property');
    }

    if (errors.length > 0) return { ok: false, errors };
    return { ok: true, errors: [], envelope: data as unknown as RemoteEnvelope };
}
