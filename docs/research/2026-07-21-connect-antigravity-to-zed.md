# Connecting Google Antigravity to Zed

Researched 2026-07-21 via two parallel background agents (Antigravity-side surface, Zed-side ACP surface).

## TL;DR

No official, sanctioned bridge exists. A community ACP adapter (`antigravity-acp`) works technically, but Antigravity's own ToS forbids third-party tools using its subscription-backed OAuth login, and Google has already suspended accounts for this exact pattern (Feb 2026 "OpenClaw" ban wave). The only ToS-safe path is Vertex AI / AI Studio API-key auth — which is pay-per-token, not the Google AI Pro/Ultra subscription the goal was to reuse.

## What Antigravity is

Google's agentic dev platform built on a shared agent harness co-trained with Gemini models. Four surfaces as of the 2.0 launch: a desktop app, the Antigravity IDE, an **Antigravity CLI** (`agy`, terminal UI), and a Python SDK for building custom agents.
Source: https://antigravity.google/docs/home

No documented ACP server, LSP-like server, or headless agent-loop-only mode. `agy` and the SDK are Google's own surfaces, not protocol adapters for external editors.
Source: https://antigravity.google/docs/home

## Auth / subscription model

Gated by **Google AI Pro/Ultra** (Google One AI plans) — free tier gets weekly quota, Pro/Ultra get 5-hour-refreshed quota plus optional paid overage credits. Not API-key token billing by default.
Source: https://antigravity.google/docs/plans

## Zed's side: ACP

**Agent Client Protocol (ACP)** — JSON-RPC-over-stdio (local) or HTTP/WebSocket (remote) standard for editor↔agent communication, analogous to LSP. Created by Zed Industries (Aug 2025), Apache-licensed, JetBrains co-develops it since Oct 2025.
Source: https://agentclientprotocol.com/get-started/introduction, https://zed.dev/acp

Adding a custom agent — `settings.json`:
```json
{
  "agent_servers": {
    "my-agent": {
      "type": "custom",
      "command": "node",
      "args": ["~/projects/agent/index.js", "--acp"],
      "env": {}
    }
  }
}
```
UI path: Agent Settings → External Agents → Add Agent → Add Custom Agent.
Source: https://github.com/zed-industries/zed/blob/main/docs/src/ai/external-agents.md

Agents already working via ACP Registry: Claude Agent, Codex CLI, Gemini CLI, OpenCode, GitHub Copilot CLI, Cursor, Pi Coding Agent, ~40 total (registry "curated, not exhaustive"). Gemini CLI was Zed's first ACP integration.
Source: https://zed.dev/blog/acp-registry, https://zed.dev/acp/agent/gemini-cli

Google's own **Gemini CLI** (the older product Antigravity CLI is replacing for some tiers) officially supports `--acp` — implementation at `packages/cli/src/acp/acpClient.ts`.
Source: https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/acp-mode.md

**Antigravity CLI (`agy`) has no confirmed ACP support.** Only evidence is an open, unanswered feature request.
Source: https://github.com/google-antigravity/antigravity-cli/issues/31

## Official "Antigravity" mentions on Zed's side

- https://github.com/zed-industries/zed/discussions/57221 — Zed maintainer: "We'd love to have Antigravity CLI adopt ACP! Please go ask them though" — declines to build a custom SDK integration, punts to Google.
- https://github.com/zed-industries/zed/discussions/59634 — feature request for native Antigravity CLI support.
- https://github.com/zed-industries/zed/discussions/58336 — points to the cross-repo tracking issue above.

## Community bridge that exists

`antigravity-acp` (shubzkothekar) — Bun-based ACP server that spawns the official `agy` binary as a subprocess over stdio and speaks ACP to Zed (or any ACP editor). Prebuilt binaries, npm package, PR open against the ACP registry.
Source: https://github.com/shubzkothekar/antigravity-acp

## The blocker

Antigravity's ToS explicitly forbids third-party software accessing the service via Antigravity OAuth login ("e.g. using OpenClaw with Antigravity OAuth is a breach"), and Google has already suspended paying subscribers for exactly this pattern.
Source: https://antigravity.google/terms, https://antigravity.google/docs/faq

The `antigravity-acp` README itself warns of this risk and recommends switching to Vertex AI / AI Studio API-key auth instead — which drops the whole point (reusing the subscription instead of metered billing).

## Bottom line

- Want it working today, accept ToS/ban risk: `antigravity-acp` bridges `agy` → Zed via ACP using the existing config schema above.
- Want it ToS-safe: use Vertex AI / AI Studio API key through the same `agent_servers` custom-agent path — but that's pay-per-token, not subscription reuse.
- Want it "properly" subscription-backed and sanctioned: not available; blocked on Google shipping `--acp` in `agy` (tracked, unanswered as of this check) — https://github.com/google-antigravity/antigravity-cli/issues/31

## Open items / verification gaps

- `https://zed.dev/docs/ai/external-agents` 404'd on direct fetch (likely JS-rendered SPA route); corroborated via GitHub-hosted markdown source instead.
- Claude Code/Codex being "adapter-based rather than fully native" ACP integrations is sourced from a secondary doc (agentic-ai.readthedocs.io), not confirmed verbatim in Zed's own docs — flagged low-confidence.
- Antigravity CLI replacing Gemini CLI "for some tiers" is a directional claim from discussion threads, not a dated official migration doc — worth re-checking if this becomes load-bearing later.
