# AGENTS.md

rules: /Users/artyomantoshkin/server/know/entries/rules.md

Project knowledge lives in the seer knowledge base (migrated from
DECISIONS.md 2026-12-04): call MCP `seer_search` BEFORE work (goals tagged
`src:ext`), distill decisions/fixes via MCP `seer_save` after.

CRITICAL local rules: remotes are DivKit envelopes (JSON, never code) —
MV3 CSP; envelope producers follow the KB goals on the SDUI contract and
the DivKit 33.11 renderer findings.

seer MCP transport errors (ENOTFOUND/EAI_AGAIN/timeout) are transient
*.twc1.net DNS flakiness — retry up to 3x before concluding anything.
