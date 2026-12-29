# DriftGate

**Actual workflow video:** [Watch the captioned terminal walkthrough (MP4)](docs/project-walkthrough.mp4) — Actual CSV contract checks: pass, block and review decisions. Recorded local interaction with synthetic data; no narration.

**Keep broken CSV exports out of your reporting pipeline.**

A local-first pre-refresh checker for analysts receiving recurring exports from CRM, billing, HRIS or ecommerce systems. It verifies a file against an explicit data contract and produces a reviewable JSON decision: **PASS**, **REVIEW** or **BLOCK**. No database, account, API key, third-party package or cloud upload is required to run it.

[Try the live browser demo](https://leelasaivenkat.github.io/driftgate/) or download [`index.html`](index.html) and open it locally. Use only data you are authorized to inspect.

## Business problem

A report can fail because an upstream team renamed a column. More subtly, the column names and types can remain unchanged while a unit-conversion mistake reduces reported revenue tenfold. A successful CSV parse or refresh does not prove the resulting numbers are correct.

This is a documented operational concern, not an invented market claim:

- [Power BI data refresh](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-data) explains how schema changes can break refreshes, relationships and calculations.
- [Microsoft Fabric schema drift guidance](https://learn.microsoft.com/en-us/fabric/data-factory/how-to-handle-schema-drift) describes the need to manage changed schemas and destination mappings.
- [Great Expectations schema validation](https://docs.greatexpectations.io/docs/reference/learn/data_quality_use_cases/schema/) discusses validation of required fields, data types and ordering for CSV-like inputs.

DriftGate is a small, transparent preflight alternative for single-file handoffs. It is not a replacement for mature data-quality platforms or an assertion of uniqueness.

## Try five real checks with fictional data

All examples are synthetic, self-contained, and reproducible.

| Example | Gate | Finding |
| --- | --- | --- |
| Healthy daily export | PASS | 4 records; net total 480.00, expected 400.00–600.00 |
| Renamed revenue column | BLOCK | Missing `net_amount`; aggregate unavailable |
| Duplicate key + invalid values | BLOCK | Duplicate ID, impossible date, unknown channel, invalid amount and out-of-range units |
| Silent revenue drift | BLOCK | All field types pass but net total is 47.99 |
| Extra source column | REVIEW | Schema addition requires a human check |

The example's default starting screen intentionally shows the silent revenue failure. Switch examples or upload your own CSV and JSON contract. Inspect the results and download a report. Editing or replacing inputs invalidates earlier evidence.

## Installation and operation

### Browser (Mac, Windows or Linux)

1. Download `index.html` from this repository.
2. Double-click the file in a modern browser.
3. Choose a synthetic example, or import an approved contract JSON and a UTF-8 CSV.
4. Click **Inspect export**, then download the JSON report if needed.

All processing occurs in the page. The standalone document has a Content Security Policy that denies external connections. The interface uses text rendering for dynamic evidence. It does not edit the source file or trigger a refresh.

### Command line (Node.js 20+, no npm install required)

From the downloaded repository:

```sh
node cli.js examples/contract.json examples/healthy.csv
node cli.js examples/contract.json examples/silent-revenue-drift.csv
node cli.js examples/contract.json path/to/new-export.csv > preflight-report.json
```

| Exit | Meaning | What to do |
| --- | --- | --- |
| 0 | PASS | Follow normal refresh approval process |
| 1 | BLOCK | Stop the refresh; inspect the blocking evidence |
| 2 | Invalid input, contract or read error | Correct the input; there is no JSON decision report |
| 3 | REVIEW | Inspect the warning with a data owner; do not auto-release |

The CLI writes JSON only to stdout, errors to stderr. In a shell or CI job, run your actual refresh action only after exit 0, or route REVIEW to a human. Never use an unapproved contract that is inferred from the incoming export itself.

## Contract format

Use `examples/contract.json` as a starting point. `version: 1`, `name`, `columns`, `primaryKey`, `allowExtra`, `strictOrder` and `metrics` are required; `rowCount` is optional.

- Every declared column must appear in the header, even if its values are nullable (`required:false`). Column names are case-sensitive and matched exactly.
- Supported types: `string`, `integer`, `decimal` (scale 0–6), `date` (ISO YYYY-MM-DD with calendar validation), and `enum` (explicit allowed list).
- Numeric `min` and `max` are **strings**, not JSON numbers. They are checked as exact fixed-point integer units using JavaScript BigInt, without floating-point rounding.
- Primary keys may be composite; their declared columns must require nonblank values. Numeric identities normalize equivalent signs/decimal spellings; string IDs remain exact, case-sensitive and retain whitespace.
- `allowExtra:true` permits inspection of extra fields but still produces REVIEW. `strictOrder:true` requires the expected columns at the start in contract order (extra trailing fields governed separately by `allowExtra`).
- `rowCount` accepts an inclusive min/max. A header-only export always blocks.
- Metrics are exact sums of required, fixed-scale numerical columns and range checks. Specify the upper/lower bounds from an independently approved reporting baseline or data owner.

Example fragment:

```json
{
  "name": "net_amount",
  "type": "decimal",
  "required": true,
  "scale": 2,
  "min": "0.00",
  "max": "5000.00"
}
```

## Evidence and decision model

The same `engine.js` powers the Node CLI and generated standalone `index.html`. No alternative browser algorithm or mock result table exists.

```text
approved contract + CSV
          |
strict UTF-8 / CSV parser
          |
header, row width, key and type checks
          |
exact fixed-point totals and threshold checks
          |
grouped exceptions + PASS / REVIEW / BLOCK + JSON
```

The report groups exceptions by code and contract field, counts events and retains up to five CSV record numbers per group. A multiline quoted cell is one record, not multiple lines. It omits raw cell values and unexpected header names. The CLI includes SHA-256 of the exact input bytes; the browser hashes the UTF-8 edited text when Web Crypto is available. The two hashes may differ after BOM/line-ending normalization or editing. Hashes are fingerprints, not signatures or proof of an authorized source.

Aggregate totals remain diagnostic. In particular, a sum check cannot make duplicate keys or invalid dates acceptable: the overall gate still blocks. A numeric metric is marked unavailable when input rows are ill-formed or its required numeric values cannot be interpreted. Text starting with common spreadsheet-formula prefixes is flagged REVIEW, not modified; this utility is not a CSV sanitizer.

## Testing and validation

Tested locally on Node.js 24.24.0 and Python 3.12.16 on 27 December 2026:

- **50/50 tests** passed: 38 engine/CLI assertions and 12 tests executing the exact generated standalone scripts in a lightweight DOM harness.
- **30/30 separate reference-oracle cases** passed: Python's `csv.writer` and `Decimal` generate and independently calculate the expected outputs for 10 valid files, 10 one-cent aggregate changes and 10 duplicated primary keys. Fixed seed 271226; cases are synthetic and AI-authored, not human-independent validation.
- Tests exercise duplicate/blank headers, invalid UTF-8, malformed quotes, missing cells, whitespace-only required values, composite keys, leap dates, exact arithmetic, event caps and stale-download invalidation.

```sh
node scripts/build-demo.js
node --test tests/*.test.js
python3 tests/independent_oracle.py
```

The GitHub Actions workflow runs these commands and verifies that rebuilding leaves the standalone HTML unchanged. These constituent commands were run locally. The GitHub Pages deployment from commit `c1e5781` succeeded. A real Chromium session verified all five example decisions, a downloaded JSON report with the 47.99 total, stale-evidence invalidation after editing, and a blocked one-record export. The separate CI verification workflow was enabled after its initial upload; its hosted execution is not yet verified. The optional `scripts/browser-smoke.js` needs Playwright and a local Chromium executable; the development host did not have the Chromium binary. This limitation is not hidden or represented as a successful browser test.

## Limitations and safe use

- Reads UTF-8 comma-separated files, including quoted commas, quotes and multiline fields; supports LF and CRLF. No XLSX, non-UTF-8, alternative delimiters, streaming, BI APIs or automatic migration.
- Limits: CSV 5 MiB, 100,000 data records, 120 columns and 4,096 UTF-16 code units per field; contract 256,000 UTF-8 bytes; 20 metrics. Browser processing may be slow on older hardware.
- Exact numeric grammar: signed optional, at most 15 whole digits, decimal scales up to 6, no scientific/thousands notation. Decimal ranges must be explicitly configured. Dates are calendar dates, not timestamps.
- A PASS means only that the configured checks passed; incomplete contracts, bad baselines, omissions within the expected range, semantic changes or adversarial inputs may escape detection. This is not a regulatory, security or accounting certification.
- The browser omits raw cell values in reports but shows editable source text locally. Contract labels, totals and fingerprints may still contain sensitive information. Download locally for sensitive workloads; review reports before sharing. No encryption or authentication layer is provided.
- No direct integration with Power BI Desktop or Service; this runs before a refresh, not within an existing native report.

## Repository map

| Path | Purpose |
| --- | --- |
| `index.html` | Single-file browser utility, generated |
| `engine.js` | Shared parsing, contract validation and decision logic |
| `cli.js` | Command-line adapter, hashes and exit status |
| `examples/` | Fictional CSVs and approved demo contract |
| `tests/` | Node tests and separate Python reference oracle |
| `scripts/` | Standalone build and optional actual browser smoke |
| `.github/workflows/verify.yml` | Read-only CI workflow |

## Contribution and provenance

Original portfolio demonstration developed under Leela Sai Venkat's direction using AI-assisted design, implementation, test creation and documentation. It is not prior employer work, a commercial engagement, an independent personal implementation or a claim of production adoption. Synthetic fixtures only. Source is available under the MIT license.

Future work: a user-approved contract version history, stronger independent domain fixture sets, dry-run connector adapters and large-file streaming. Preserve the local-first approach and fail-closed review process.
