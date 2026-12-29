# ContractLens

**[Launch ContractLens →](https://contractlens-dusky.vercel.app/)** · [Source repository](https://github.com/Tamanash-009/contractlens) · No sign-in or API key

**Review the contract before release.** A local-first OpenAPI JSON comparison and review desk for developers, code reviewers, and student project teams.

![Desktop review with a synthetic API comparison](docs/previews/desktop-review.png)

<img src="docs/previews/mobile-empty.png" width="390" alt="Actual ContractLens mobile import workspace" />

## The problem

A release can change API operations, required parameters, response codes or data shapes without making the risk obvious in a textual diff. ContractLens groups changes into a reviewable list and provides a human decision step. An explicit redacted export is designed for sharing progress without exposing private API paths or values.

## Who it helps

| Audience | Practical benefit |
| --- | --- |
| Frontend and backend developers | Identify potentially risky contract changes before integration. |
| Pull-request reviewers | Record decisions and unresolved items instead of relying on a raw textual diff. |
| Student and project teams | Practise contract review using a synthetic API without uploading project files. |

## Try a review

1. Open the [live demo](https://contractlens-dusky.vercel.app/) and load the synthetic comparison, or choose two OpenAPI JSON files.
2. Review the findings; filter by severity and set a decision for each relevant item.
3. Export a strictly redacted JSON or Markdown summary and manually verify high-risk changes against the source.

## What it does

- Import two genuine OpenAPI 3.0 or 3.1 JSON files (2 MB each, bounded depth and operation count).
- Compare endpoint presence, inherited/operation parameters, requiredness, request/response media and status codes, inline property/type/enum/constraint changes.
- Flag security or deprecation changes, references and complex schemas for manual review. Never resolve references, run API calls or execute user data.
- Review findings by severity or search. Mark open, accepted or follow-up decisions.
- Download actual JSON and Markdown summaries. Strict exports omit raw endpoint paths, names, statuses, arbitrary source values, examples, server hosts and references; stable local IDs remain.
- Work offline with an installable static PWA and synthetic demonstration. No sign-in, account sync, remote API or source storage.
- Responsive keyboard-accessible controls, application menu, overview, reduced-motion-aware intro and explicit error states.

## Run and deploy

Node.js 22+ and Python 3 are enough; no npm runtime libraries.

```sh
npm test
npm run build
npm run preview
```

Open http://127.0.0.1:4174. Serve at localhost or HTTPS to enable the service worker. For Vercel, import as a static app; `vercel.json` uses `npm run build` and the `dist` directory. No secrets or environment variables.

## Architecture

![ContractLens architecture: two local OpenAPI JSON files become bounded models, heuristic findings, human review decisions, and redacted export, with offline service worker support](docs/architecture.svg)

```mermaid
flowchart LR
  A[Baseline & candidate JSON] --> B[Bounded parser]
  B --> C[Operation and inline schema model]
  C --> D[Heuristic change inventory]
  D --> E[Filter and review decisions]
  E --> F[Strictly redacted export]
  H[Service worker] --> I[Static shell and synthetic fixtures]
```

`public/core.js` contains parsing, change detection and the deliberately narrow export serializer. `public/app.js` handles input, review and the browser session. All imported content is transient memory; reload and clearing reset it. A deployment host may see ordinary static page requests; the app does not transmit the selected contract.

## Limits

Not a full standards validator, schema resolver, formal API compatibility checker or guarantee of safe release. Operation comparison is heuristic, case-sensitive and name-based. Component changes and composed schemas are manual-review signals; arbitrary raw values are intentionally omitted from exports. A zero-result review does not prove compatibility. No YAML, API execution, remote reference resolution, shared storage or authentication. Source files are intentionally limited to 2 MB, 600 operations and bounded nodes/depth; results cap at 3,000 rows.

## Verification

- `npm test`: 18/18 model checks passed.
- `npm run build`: successful static build.
- `python3 tests/browser.py`: 24/24 actual Chromium checks passed (requires Playwright; set `CHROMIUM_PATH` to an installed Chromium executable when necessary).
- Browser checks cover synthetic comparison (3 → 3 operations, 5 potential-risk, 1 manual-review, 4 additions), filters, decisions, real JSON/Markdown downloads, source replacement and invalidation, literal hostile content, no external references fetched, redacted exports, offline reload/export, 320/390/768px layouts and no uncaught errors.

Hosted verification: all 12 deployed static assets are byte-exact to the tested build. Signed-out hosted Chromium at 390 px: 10 synthetic findings, changed review decision, actual redacted JSON download, then cold offline reload and Markdown download. Same-origin requests and no uncaught page errors.

Four genuine screenshots included. No physical mobile installation, formal accessibility conformance, or cross-browser behavior has been verified.

MIT licensed. Synthetic demonstration and original graphic assets included.
