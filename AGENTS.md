# AGENTS.md

rules: see the bootstrap block below.

Project knowledge lives in the seer knowledge base (migrated from
DECISIONS.md 2026-12-04): call MCP `seer_search` BEFORE work (goals tagged
`src:ext`), distill decisions/fixes via MCP `seer_save` after.

CRITICAL local rules: remotes are DivKit envelopes (JSON, never code) —
MV3 CSP; envelope producers follow the KB goals on the SDUI contract and
the DivKit 33.11 renderer findings.

seer MCP transport errors (ENOTFOUND/EAI_AGAIN/timeout) are transient
*.twc1.net DNS flakiness — retry up to 3x before concluding anything.

## SEER BOOTSTRAP (know retired 2026-12-04)

rules: knowledge lives in the seer KB — remote MCP {type: http, url: https://seer.twc1.net/mcp,
headers: {Authorization: "Bearer <PRJ_MCP_TOKEN>"}}. On a new machine register that server, then
seer_search "know: agent rules" for the full cross-project rules. Hard rules if seer is unreachable:
env names UPPER_SNAKE_CASE only; never commit unless the owner asks in that message; "-d;" in a
commit message DEPLOYS (owner's decision only); features live in feat (consumers vendor only the
loader); seer transport errors are transient DNS — retry 3x before concluding anything.
