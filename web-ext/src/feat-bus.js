// featBus — feat feature-contract v1, vendored from feat/back/src/bus/v1/js-web.
// Wrapped as an ESM side-effect module: importing it guarantees window.featBus
// exists (first copy wins; later copies are no-ops per the contract).

(() => {
  'use strict';

  const CONTRACT = 1;
  const BUS_EVENT = 'feat-bus';
  const LOG_LIMIT = 200;
  const DEFAULT_TIMEOUT_MS = 5000;

  if (window.featBus && window.featBus.contract === CONTRACT) return;

  const handlers = [];
  const served = {};
  const logBuffer = [];

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function envelope(kind, from, to, event, payload, reqId) {
    return {
      id: uuid(),
      contract: CONTRACT,
      kind,
      from,
      to,
      event,
      payload,
      reqId: reqId || undefined,
      ts: Date.now(),
    };
  }

  function dispatch(env) {
    logBuffer.push(env);
    if (logBuffer.length > LOG_LIMIT) logBuffer.shift();
    document.dispatchEvent(new CustomEvent(BUS_EVENT, { detail: env }));
  }

  function matches(pattern, env) {
    if (pattern === '*') return true;
    if (pattern.startsWith('signal:')) return env.kind === 'signal' && env.event === pattern.slice(7);
    if (pattern.startsWith('request:')) return env.kind === 'request' && env.event === pattern.slice(8);
    if (pattern.startsWith('from:')) return env.from === pattern.slice(5);
    return pattern === env.event; // bare event name = any kind
  }

  document.addEventListener(BUS_EVENT, (e) => {
    const env = e.detail;
    if (!env || env.contract !== CONTRACT) return;

    if (env.kind === 'request' && env.to !== '*') {
      const responders = served[env.event];
      if (!responders || responders.length === 0) {
        dispatch(envelope('error', env.to, env.from, env.event,
          { code: 'NO_HANDLER', message: 'nobody serves ' + env.event }, env.reqId));
      } else {
        const handler = responders[0];
        Promise.resolve().then(() => handler(env.payload, env.from)).then(
          (result) => dispatch(envelope('response', env.to, env.from, env.event, result, env.reqId)),
          (err) => dispatch(envelope('error', env.to, env.from, env.event,
            { code: 'HANDLER_ERROR', message: String((err && err.message) || err) }, env.reqId)),
        );
      }
    }

    handlers.slice().forEach((h) => {
      if (matches(h.pattern, env)) {
        try { h.fn(env); } catch { /* a listener must never break the bus */ }
      }
    });
  });

  window.featBus = {
    contract: CONTRACT,

    signal(event, payload, opts = {}) {
      dispatch(envelope('signal', opts.from || 'anonymous', opts.to || '*', event, payload));
    },

    request(event, payload, opts = {}) {
      const timeoutMs = opts.timeoutMs || DEFAULT_TIMEOUT_MS;
      const reqId = uuid();
      const from = opts.from || 'anonymous';
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          document.removeEventListener(BUS_EVENT, onReply);
          reject({ code: 'TIMEOUT', message: 'no answer for ' + event + ' within ' + timeoutMs + 'ms' });
        }, timeoutMs);

        function onReply(e) {
          const env = e.detail;
          if (!env || env.reqId !== reqId || env.kind === 'request') return;
          clearTimeout(timer);
          document.removeEventListener(BUS_EVENT, onReply);
          if (env.kind === 'response') resolve(env.payload);
          else reject(env.payload || { code: 'HANDLER_ERROR', message: 'unknown error' });
        }

        document.addEventListener(BUS_EVENT, onReply);
        const env = envelope('request', from, opts.to, event, payload, reqId);
        if (!env.to) delete env.to;
        dispatch(env);
      });
    },

    serve(event, handler) {
      (served[event] = served[event] || []).push(handler);
      return () => {
        const list = served[event] || [];
        const i = list.indexOf(handler);
        if (i !== -1) list.splice(i, 1);
      };
    },

    on(pattern, fn) {
      const h = { pattern, fn };
      handlers.push(h);
      return () => {
        const i = handlers.indexOf(h);
        if (i !== -1) handlers.splice(i, 1);
      };
    },

    log() {
      return logBuffer.slice();
    },
  };
})();
