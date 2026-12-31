# Dear FirstName

**See what a contact with no first name will read, before you hit send.**

Live site: https://prashantkumar0075-hub.github.io/sendcheck-web/
Partner demo: https://prashantkumar0075-hub.github.io/sendcheck-web/desk/

A merge tag with no default prints nothing when the field is empty, so the reader gets "Dear ,". The test send looks fine, because the tester has a first name on file. Dear FirstName shows both versions of an email side by side, holds the ones that would go out broken, and fixes the parts that need no judgement. It runs in the browser: the draft is not uploaded and nothing is ever sent.

![Two readers, one email](docs/readers.png)

## Two agentic sites

```mermaid
flowchart LR
    subgraph desk [Harborline Send Desk]
      P[send_planner]
    end
    subgraph dfn [Dear FirstName]
      R[release_desk] --> C[copy_reviewer]
      R --> L[link_reviewer]
      R --> A[read_open_draft<br/>apply_safe_fixes]
      R --> K[check_email_draft]
    end
    P -- "asks first, then hands over one draft" --> K
```

1. **Dear FirstName** publishes `dear_firstname`: a front agent, two reviewers and three site actions. The agent works on the draft that is open on the page and can apply the safe fixes there, with Undo.
2. **Harborline Send Desk** is a separate demo site: a campaign calendar with its own agent. It knows dates and lists, not email mistakes, so it loads the Dear FirstName network and asks. Only sends with a current CHECKS PASSED verdict and no findings can be locked; a new check clears any earlier lock. A held draft can now be manually revised in the Send Desk and rechecked without losing the calendar context: edits invalidate both the old verdict and any lock. No draft or recipient data is persisted or sent.

Any other site can do the same. Add this address to your network's `tools`, and its origin to `allowed_peers`:

```
https://prashantkumar0075-hub.github.io/sendcheck-web/dear_firstname
```

Your agent gets one read-only action, `check_email_draft`, through the action bridge. It sees only the draft you pass in.

Both sites work without an AI key: the page checks, the calendar's cross-site check and a labelled replay of the agent's steps call the same published actions. A key adds the chat.

## What it checks

| Finding | Result |
| --- | --- |
| A name tag with no default, such as `{{lead.First Name}}` | Look, with the platform's own default syntax as a fix |
| A tag from another platform, such as `*\|FNAME\|*` in a Marketing Cloud email | Hold |
| A tag that is not closed, "Dear FirstName", lorem ipsum, "TBC" | Hold |
| No unsubscribe tag or link | Hold, with a fix |
| A dead, relative, staging or http link, or a login in a link | Hold, http has a fix |
| Missing, repeated or mixed `utm_` values | Look, with a fix when the other links agree |
| Image without alt text, long or empty subject | Look, or Hold when empty |

Tags are read in six dialects: Marketo, Salesforce Marketing Cloud (including AMPscript defaults), HubSpot, Mailchimp, Account Engagement (Pardot), and Liquid or Handlebars.

It does not open links, test inbox placement or judge legal compliance, and it never says an email is approved. A person decides to send.

## Files

| Path | What it is |
| --- | --- |
| `site/lib/rules.mjs` | Every rule. The page, the agent and other sites all run this one file |
| `site/lib/app.mjs`, `site/site.js` | The page, and the assistant mount |
| `site/dear_firstname.hocon` | The network's source. `tools/build.mjs` writes the `.network.json` |
| `site/bridge/bridge-actions.js` | What other sites may call |
| `site/desk/` | The partner site, with its own manifest and network |
| `site/runtime/`, `site/desk/runtime/` | The Open Agentic Web browser runtime, unchanged (Apache-2.0) |

## Run the checks

Node.js 22 and Chrome:

```sh
node --test test/*.test.mjs
git clone https://github.com/cognizant-ai-labs/agentic-web aw
node tools/build.mjs aw http://127.0.0.1:8091/
python3 -m http.server 8091 -d site &
node aw/conformance/check_site.mjs http://127.0.0.1:8091/ --local-site --scripted-only
```

CI runs the tests and the challenge's conformance check on both sites.

## Notes

This project started as SendCheck Web, which is why the repository has that name. It was built with AI assistance. All companies, people and campaigns in the examples are made up.

Apache License 2.0. See `LICENSE` and `NOTICE`. The fonts are under the SIL Open Font License, in `site/fonts/`.

### Independent publication inspection (optional)

The Send Desk can elect a stricter mode before locking a draft. It asks Agent Customs to inspect only the fixed public Dear FirstName network URL, using the published read-only bridge, without contact data, subjects, message text, credentials or a model key. A new inspection clears prior draft verdicts and locks. Only an unexpired, fully cleared publication report permits fresh draft checks; the same current draft pass is still mandatory. A held, malformed, expired or unavailable inspection blocks checks and locking. The visitor must click to request it, and it never calls the inspector in the background.

Agent-facing actions refuse common literal identifiers and secrets before returning results, and instruct the visitor to use synthetic or redacted templates with placeholders only. Detection is not anonymization; the offline editor remains available without sending the draft to a model.

Test the independent transport with the local synthetic fixture: `node test/browser-peer-audit.cjs` (Playwright Chromium). This is explicitly a fixture, not an external audit. A separate opt-in one-off test `node test/browser-peer-live.cjs` exercises the real public read-only bridge and reports its actual answer; do not run it periodically or interpret its verdict as an official contest score.
