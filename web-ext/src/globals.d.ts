/// <reference types="chrome" />

declare module '*.css';

// values injected at build time by esbuild `define` from web-ext/.env
declare const process: {
    env: Record<string, string | undefined>;
};

// Modern @types/chrome only declares `var browser`; re-expose the classic name.
declare var chrome: typeof browser;
