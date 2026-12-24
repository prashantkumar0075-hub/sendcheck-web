# SendCheck Web

**A pre-send check for marketing email, built as an Open Agentic Web site.**
Live site: https://sendcheck-web-preflight.rightwave.chatgpt.site/

Most broken campaigns go out with the same few mistakes: a missing unsubscribe link, a
`{{first_name}}` with no fallback, a landing page on plain http, a link that lost its
`utm_campaign`. SendCheck catches those before the send, and says whether the draft should
be **held**, **reviewed** or is **clear**, with the reason and the fix for each finding.

It never sends email, opens a link or changes a campaign. It reads the draft and reports.

## How it works

The site publishes an agent network that any agent on the web can read and run:

```mermaid
flowchart LR
    V[Visitor or another site's agent] --> R[release_review<br/>front agent]
    R --> C[content_review<br/>subject, fallback, footer]
    R --> T[tracking_review<br/>HTTPS and UTM keys]
    R --> A[review_campaign_draft<br/>site action, read-only]
    R --> S[review_sample_draft<br/>coded tool, SHA-384 pinned]
    C --> R
    T --> R
    R --> D{HOLD / REVIEW / CHECKS PASSED}
```

| File | What it is |
| --- | --- |
| `site/agent-manifest.json` | The site's public manifest: the network, the router, a closed peer policy and the pinned coded-tool bundle |
| `site/sendcheck.network.json` | Three agents. Each treats the draft as data and none can approve a send |
| `site/checks.mjs` | The deterministic rules, registered as the read-only `review_campaign_draft` action |
| `site/review-tools.mjs` | The coded tool the agents call on the shipped samples (integrity `sha384-…` in the manifest) |
| `site/campaign-fixtures.mjs` | A realistic, fictional campaign (Harborline Systems, HL-2027-014, 1,842 recipients) |
| `site/index.html`, `app.mjs`, `lab.mjs` | The page: paste a draft, see findings, ask the demo agent |
| `site/runtime/` | The Open Agentic Web browser runtime, unchanged (Apache-2.0) |

### The rules

| Finding | Severity |
| --- | --- |
| No subject, no body, no recognised unsubscribe placeholder (`{{unsubscribe_url}}` or Marketing Cloud's `%%unsub_center_url%%`) | Block |
| A link that is not a full HTTPS URL, or carries a username or password | Block |
| More than 20 links in one draft | Block |
| A first-name token (`{{first_name}}`, `%%FirstName%%`) with no confirmed fallback | Review |
| A link missing `utm_source`, `utm_medium` or `utm_campaign`, or repeating one | Review |
| A subject over 60 characters, or no links at all | Review |

Any block finding holds the send. Review findings alone mean a person should look first.

## Checks that run on every change

`.github/workflows/ci.yml` runs three things, and again every day:

1. **Unit tests** (`test/checks.test.mjs`): the three shipped samples give HOLD, REVIEW and
   CHECKS PASSED; edge cases for credentials in links, repeated UTM keys, oversized
   drafts and the 20-link limit; the coded-tool bundle matches its SHA-384 integrity
   hash; every file matches `site/SHA256SUMS`.
2. **The challenge's own conformance check** (`conformance/check_site.mjs` from
   cognizant-ai-labs/agentic-web, pinned to one commit), run on this repository's copy of
   the site and on the published site, files and page.
3. **Drift check**: the published site is fetched again and must match `site/SHA256SUMS`,
   so the code here is exactly the code that is live.

Run them yourself with Node.js 22 and Chrome:

```sh
node --test test/*.test.mjs

git clone https://github.com/cognizant-ai-labs/agentic-web aw
node aw/skills/agentify-website/scripts/serve_site.mjs site --port 8091 &
node aw/conformance/check_site.mjs http://127.0.0.1:8091/ --local-site --scripted-only
```

`tools/snapshot.mjs` copies the published site into `site/` and writes `SHA256SUMS`.

## Licence

Apache License 2.0. See `LICENSE` and `NOTICE`.
