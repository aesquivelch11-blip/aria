# Routing OpenAI Codex (ChatGPT Plus subscription) into opencode

**Date:** 2026-07-21
**Question:** How to drive [opencode](https://opencode.ai) with a ChatGPT Plus subscription (Codex "Sign in with ChatGPT" OAuth) instead of paying metered OpenAI API tokens — to save cost/tokens.
**Method:** Two parallel read-only research agents against primary sources (opencode.ai docs, `anomalyco/opencode` + `openai/codex` repos and issues, OpenAI policies/help, community bridge projects). Every claim is cited inline. Community-only / reverse-engineered facts are labelled as such.

---

## TL;DR / recommendation

- **The subscription auth is real and reusable.** opencode, its plugins, and every bridge all reuse OpenAI's *own* Codex OAuth client (`app_EMoamEEZ73f0CkXaXp7hrann`) and the ChatGPT backend — no new bypass, just a different client pointed at OpenAI's existing "Sign in with ChatGPT" flow.
- **Two viable routes:**
  1. **opencode-specific plugin — `numman-ali/opencode-openai-codex-auth`** (most maintained, purpose-built for opencode). Best default.
  2. **Generic OpenAI-compatible proxy — `EvanZhouDev/openai-oauth`** exposes a real `base_url` (`http://127.0.0.1:10531/v1`) any tool can point at. Use if you want one endpoint for opencode *and* other tools.
- **Native opencode OAuth also exists** (`/connect` → OpenAI → "ChatGPT Plus/Pro") but is **currently regressed/flaky** (menu option missing since v1.14.49; 403 token-exchange errors across OSes). Prefer the plugin until fixed.
- **Caveats that matter:** unofficial / OpenAI-ToS "gray area", personal-use-only, same per-account rate limits as the official CLI, and the whole `chatgpt.com/backend-api` mechanism is community-reverse-engineered (OpenAI could break it anytime).

---

## 0. Repo-identity caveat (read first)

- The canonical opencode is now **`anomalyco/opencode`** (org rename during a rebrand; same history, same `opencode.ai`). — [anomalyco/opencode](https://github.com/anomalyco/opencode), [HN rename thread](https://news.ycombinator.com/item?id=46552218)
- Do **not** confuse with `opencode-ai/opencode` — that original Go project split off and became **Crush** (Charm). Different project.

---

## 1. Does it work? (native support status)

**Yes, documented — but presently unreliable.**

- Official docs list ChatGPT Plus/Pro OAuth as a first-class auth path for the OpenAI provider: `/connect` → **OpenAI** → **"ChatGPT Plus/Pro"** → browser login (alt: "Manually enter API Key"). Listed among subscriptions usable "with zero setup." — [opencode.ai/docs/providers](https://opencode.ai/docs/providers)
  - Note the contrast: opencode's docs flag Anthropic Claude Pro/Max OAuth as *"Anthropic explicitly prohibits this"*; **no** equivalent warning appears in the OpenAI section.
- Technical implementation (from [anomalyco/opencode#3281](https://github.com/anomalyco/opencode/issues/3281)):
  - OAuth 2.0 + PKCE (S256), client_id `app_EMoamEEZ73f0CkXaXp7hrann` ("OpenAI Codex public client")
  - Authorize: `https://auth.openai.com/oauth/authorize`; Token: `https://auth.openai.com/oauth/token`
  - Redirect: `http://localhost:1455/auth/callback` — **port 1455 conflicts with OpenAI's own Codex CLI** if running.
  - Scope: `openid profile email offline_access`
  - Requires a system prompt beginning `"You are Codex, based on GPT-5. You are running as a coding agent in the Codex CLI..."` — backend rejects requests without this exact prompt, even with a valid token.
  - Token at `~/.local/share/opencode/auth.json`, perms `0600`, shape `{"type":"oauth","refresh":...,"access":...,"expires":<unix ms>}`.
- **Currently broken in the wild** (open bugs):
  - [#27905](https://github.com/anomalyco/opencode/issues/27905) / [#28636](https://github.com/anomalyco/opencode/issues/28636) — OAuth option **missing from the `auth login` menu since v1.14.49** (1.14.48 works). Root cause: `auth.methods.length === 1` skips the OAuth submenu; the OAuth code is still in the binary. Workaround: pin old version (`scoop reset opencode@1.14.48`) + `"autoupdate": false` in `~/.config/opencode/opencode.json`.
  - [#16281](https://github.com/anomalyco/opencode/issues/16281), [#14705](https://github.com/anomalyco/opencode/issues/14705), [#7745](https://github.com/anomalyco/opencode/issues/7745) — `Token exchange failed: 403` on browser login (macOS + others).
  - [#32435](https://github.com/anomalyco/opencode/issues/32435) — Codex account lists `-pro` models it can't actually serve (backend rejects). Fix claimed in #32276, not confirmed merged.
  - [#10421](https://github.com/anomalyco/opencode/issues/10421) — feature request for device-code flow (browser OAuth breaks over SSH/remote).

**Verdict:** native support is confirmed-in-docs-and-binary but regressed. Use the plugin route below.

---

## 2. Recommended setup — plugin `numman-ali/opencode-openai-codex-auth`

Purpose-built opencode plugin, most documented (dedicated docs site), actively maintained (v4.4.0, Jan 2026). Works by intercepting opencode's OpenAI SDK calls and rewriting them for the Codex backend (so there's **no `base_url` key** in its config).
Repo: [github.com/numman-ali/opencode-openai-codex-auth](https://github.com/numman-ali/opencode-openai-codex-auth) · Docs: [numman-ali.github.io/opencode-openai-codex-auth](https://numman-ali.github.io/opencode-openai-codex-auth/getting-started.html)

**1. Install** (writes+backs up global config, clears plugin cache; opencode auto-installs plugins, no `npm install`):
```bash
npx -y opencode-openai-codex-auth@latest
# opencode <= v1.0.209: add --legacy
```

**2. Config** — written to `~/.config/opencode/opencode.jsonc`. **Full config required — a minimal `"model": "openai/gpt-5-codex"` alone does NOT work.** Verbatim (modern):
```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-openai-codex-auth"],
  "provider": {
    "openai": {
      "options": {
        "reasoningEffort": "medium",
        "reasoningSummary": "auto",
        "textVerbosity": "medium",
        "include": ["reasoning.encrypted_content"],
        "store": false
      },
      "models": {
        "gpt-5.1-codex-low":    { "name": "GPT 5.1 Codex Low (OAuth)",    "limit": { "context": 272000, "output": 128000 }, "options": { "reasoningEffort": "low",    "reasoningSummary": "auto" } },
        "gpt-5.1-codex-medium": { "name": "GPT 5.1 Codex Medium (OAuth)", "limit": { "context": 272000, "output": 128000 }, "options": { "reasoningEffort": "medium", "reasoningSummary": "auto" } },
        "gpt-5.1-codex-high":   { "name": "GPT 5.1 Codex High (OAuth)",   "limit": { "context": 272000, "output": 128000 }, "options": { "reasoningEffort": "high",   "reasoningSummary": "detailed" } }
        /* full set = 22 presets across gpt-5.2, gpt-5.2-codex, gpt-5.1, gpt-5.1-codex, gpt-5.1-codex-max, gpt-5.1-codex-mini.
           Pull the exact JSON from config/opencode-modern.json (or opencode-legacy.json) in the repo. */
      }
    }
  }
}
```
Source: [config/opencode-modern.json](https://raw.githubusercontent.com/numman-ali/opencode-openai-codex-auth/main/config/opencode-modern.json)

**3. Authenticate:**
```bash
opencode auth login
# -> OpenAI -> "ChatGPT Plus/Pro (Codex Subscription)" -> browser OAuth
# token saved to ~/.opencode/auth/openai.json
```
- **Remote/SSH/WSL (no browser callback):** choose **"ChatGPT Plus/Pro (Manual URL Paste)"** and paste the full redirect URL.
- **Stop the official Codex CLI first** if running — both use `localhost:1455`.

**4. Run:**
```bash
opencode run "write hello world to test.txt" --model=openai/gpt-5.1-codex-medium
# legacy syntax: --model=openai/gpt-5.2-medium
```

**5. Update / uninstall / debug:**
```bash
npx -y opencode-openai-codex-auth@latest              # update
npx -y opencode-openai-codex-auth@latest --uninstall  # remove plugin
npx -y opencode-openai-codex-auth@latest --uninstall --all  # remove config too

ENABLE_PLUGIN_REQUEST_LOGGING=1 opencode run "test" --model=openai/gpt-5-codex
# logs -> ~/.opencode/logs/codex-plugin/ ; auth state -> cat ~/.opencode/auth/openai.json
```

---

## 3. Alternative — generic OpenAI-compatible proxy `EvanZhouDev/openai-oauth`

Use when you want **one `base_url` any tool can point at** (opencode via a generic OpenAI-compatible provider, plus other tools). TypeScript, Apache-2.0, actively developed. Shares credentials with the real Codex CLI (`~/.codex`).
Repo: [github.com/EvanZhouDev/openai-oauth](https://github.com/EvanZhouDev/openai-oauth)
```bash
npx openai-oauth@latest            # also: --detach, status, logs --follow, stop, login
# default bind 127.0.0.1:10531 (override --port/--host)
```
Point any OpenAI-compatible client at `http://127.0.0.1:10531/v1` — **no API key required**.
Exposes `/v1/responses`, `/v1/chat/completions`, `/v1/models`, `/v1/images/generations`, `/v1/images/edits`; streaming + tool calls + reasoning traces.

### Other bridges (context / leads)
| Project | Notes | Source |
|---|---|---|
| `cykonova/ai-opencode-openai-codex-auth` | Fork of numman-ali's plugin | [repo](https://github.com/cykonova/ai-opencode-openai-codex-auth) |
| `open-hax/codex` (`@openhax/codex`) | Alt opencode plugin, 20 presets, minimal deps | [repo](https://github.com/open-hax/codex) |
| `tumf/opencode-openai-device-auth` | Device-code flow for headless/SSH/Docker/CI | [repo](https://github.com/tumf/opencode-openai-device-auth) |
| `ndycode/oc-codex-multi-auth` | Multi-account rotation, quota visibility | [repo](https://github.com/ndycode/oc-codex-multi-auth) |
| `joeychilson/openresponses/codex` (Go) | Cleanest reference impl of the auth+request flow — read if building your own bridge | [pkg.go.dev](https://pkg.go.dev/github.com/joeychilson/openresponses/codex) |
| `lenson78/codex-proxy` (HF Space) | Translates Codex Responses API → OpenAI/Anthropic/Gemini shapes; maintenance unverified | [HF](https://huggingface.co/spaces/lenson78/codex-proxy/blob/main/README_EN.md) |

---

## 4. How the Codex OAuth actually works (for building/debugging bridges)

- **Token storage:** `${CODEX_HOME:-$HOME/.codex}/auth.json` (plaintext) or OS keyring; toggle via `cli_auth_credentials_store` in `~/.codex/config.toml` (`file` default | `keyring` | `auto`). "Treat `~/.codex/auth.json` like a password." — [learn.chatgpt.com/docs/auth](https://learn.chatgpt.com/docs/auth) (official), [config.schema.json](https://github.com/openai/codex/blob/main/codex-rs/core/config.schema.json) (official)
- **auth.json shape:** `{ OPENAI_API_KEY: null, tokens: { id_token, access_token, refresh_token, account_id }, last_refresh, auth_mode: "chatgpt" }`. — [ci-cd-auth](https://developers.openai.com/codex/auth/ci-cd-auth) (official fields), [gist/ravidsrk](https://gist.github.com/ravidsrk/4e72b774c044917cd260560ec5831e1d) (community full shape)
- **OAuth:** PKCE vs `auth.openai.com`, client_id `app_EMoamEEZ73f0CkXaXp7hrann`, scope `openid profile email offline_access api.connectors.read api.connectors.invoke`, callback `http://127.0.0.1:1455`. — [pkg.go.dev/.../codex](https://pkg.go.dev/github.com/joeychilson/openresponses/codex) (community, constants match CLI)
- **Refresh:** automatic pre-expiry + refresh-on-401; access token is a JWT whose `exp` governs expiry (no separate on-disk expiry); rewritten atomically 0600; session "stale" after ~8 days idle. — [learn.chatgpt.com/docs/auth](https://learn.chatgpt.com/docs/auth) (official; names `codex-rs/core/src/auth.rs`, could not fetch — likely moved)
- **Backend (the key non-obvious bit):** requests go to **`https://chatgpt.com/backend-api/codex/responses`** — a *distinct* backend from `api.openai.com`. A normal API key does **not** work there; the OAuth token does **not** work against standard `/v1/responses` (missing `api.responses.write` scope → 401). — [pkg.go.dev](https://pkg.go.dev/github.com/joeychilson/openresponses/codex), [gist](https://gist.github.com/ravidsrk/4e72b774c044917cd260560ec5831e1d) (community, cross-confirmed 2+ impls)
- **Required headers:** `Authorization: Bearer <access_token>`, `chatgpt-account-id` (from JWT claim `https://api.openai.com/auth.chatgpt_account_id`), `originator` (any string), `OpenAI-Beta`. **Body quirks:** `store: false`, non-empty `instructions`, `include: ["reasoning.encrypted_content"]`. — [pkg.go.dev](https://pkg.go.dev/github.com/joeychilson/openresponses/codex) (community)
- **Models exposed:** whatever the ChatGPT plan/Codex entitles — e.g. `gpt-5.1`, `gpt-5.1-codex[-mini|-max]`, `gpt-5.2[-codex]`, `gpt-5.3/5.4-codex`, `gpt-5.5`, `gpt-image-2`; discover via `/v1/models` on bridges that implement it.

> The `chatgpt.com/backend-api` host, its headers, and the client_id are **not** documented by OpenAI anywhere found — entirely community-reverse-engineered, but consistent across 3+ independent codebases. OpenAI can invalidate this without notice.

---

## 5. Rate limits & ToS risk

**Rate limits** (per-account; a bridge draws from the *same* pool as the official CLI):
- Two windows: rolling 5-hour + weekly (7-day rolling), tracked independently. — [OpenAI Community](https://community.openai.com/t/understanding-the-new-codex-limit-system-after-the-april-9-update/1378768)
- Rough Plus band: ~15–80 messages / 5h (community rate-card, volatile). — [GH Discussion #2251](https://github.com/openai/codex/discussions/2251)
- **As of 2026-07-12:** OpenAI temporarily removed the 5-hour cap on Plus/Pro/Business after GPT-5.6 demand spiked; weekly caps remain; framed as an ongoing experiment. — [OpenAI Community](https://community.openai.com/t/pro-plan-hit-5-hour-limit-twice-in-2h-and-1-5h-and-nearly-exhausted-weekly-cap-in-1-day-after-today-s-update/1364782)
- Check live: `/status` inside a Codex CLI session (official).
- Plugins state plainly they **cannot bypass** OpenAI's rate limits.

**ToS risk — this is a gray area, treat as personal-use-only:**
- OpenAI Services Agreement prohibits reverse-engineering the Services, circumventing rate limits, and transferring access. — [openai.com/policies/services-agreement](https://openai.com/policies/services-agreement/)
- ChatGPT Help Center prohibits programmatic data extraction, credential sharing, and "using ChatGPT to power third-party services." — [help.openai.com — Codex with your ChatGPT plan](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)
- **Officially unanswered:** a Codex-repo discussion asks OpenAI directly whether a forked client using the standard "Sign in with ChatGPT" OAuth (respecting limits, no scraping) is allowed — **no official answer recorded.** Legality is genuinely open. — [openai/codex Discussion #8338](https://github.com/openai/codex/discussions/8338)
- Enforcement exists: at least one report of a long-time Pro account banned "with no warning" during heavy Codex use (root cause unconfirmed). — [OpenAI Community](https://community.openai.com/t/codex-chatgpt-pro-account-banned-with-no-warning-no-explanation-18-month-subscriber/1381906)
- Every bridge project (numman-ali, EvanZhouDev, the Go author, the gist author) self-labels this unofficial / "cost hack" and recommends personal-use-only. Consistent across all sources, not one outlier.

---

## Open items / verification gaps

- Could not confirm whether native opencode OAuth (#3281) shipped via a specific tagged PR — issue checklist shows incomplete despite a "COMPLETE" claim; treat native path as regressed, not clean.
- `codex-rs/core/src/auth.rs` / `auth/storage.rs` cited by OpenAI docs but 404'd in the current tree (renamed/moved). Re-locate via repo file tree if you need the literal Rust.
- All `chatgpt.com/backend-api` specifics + rate-limit numbers are community-sourced and explicitly "rapidly changing" as of mid-July 2026.
