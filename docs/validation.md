# Validation record: v1.0.0 development candidate (2026-12-27 IST)

Runtime: Node.js v24.24.0, Python 3.12.16, cloud Linux development environment.

| Check | Outcome |
| --- | --- |
| Engine + CLI | 38/38 tests passed |
| Exact embedded renderer + event wiring, DOM harness | 12/12 tests passed |
| Separate Python CSV/Decimal oracle (seed 271226) | 30/30 passed |
| Deterministic HTML rebuild | Byte hash unchanged |
| Real Chromium screenshot/layout/download smoke | Not verified; local browser executable missing |
| GitHub-hosted CI and Pages | Not verified during staging |

Examples: PASS total 480.00; silent drift BLOCK total 47.99; schema change BLOCK total unavailable; extra column REVIEW. The combined bad-value fixture blocks duplicate keys, invalid dates, enum drift and invalid numeric cells. This record lists actual checks only. It does not establish performance, production readiness or independently human-verified accuracy.

Reproduce with the README commands. Optional Chromium smoke: install Playwright separately on a development machine and provide `CHROMIUM_PATH` pointing to a local Chromium binary. Set `DRIFTGATE_SCREENSHOT=/path/preview.png` if an actual screenshot is wanted. The project itself has no external runtime dependencies.

## Published-browser verification (27 December 2026 IST)

The public GitHub repository archive at commit `c1e5781` matched all 20 staged files byte-for-byte. The archive was extracted and all 50 Node tests and 30 Python oracle cases passed again; rebuilding the HTML preserved the SHA-256 hash. [GitHub Pages deployment](https://github.com/Leelasaivenkat/driftgate/actions/runs/52023739204) completed successfully. On [the deployed demo](https://leelasaivenkat.github.io/driftgate/), real Chromium displayed PASS (480.00), BLOCK (missing metric column), BLOCK (six invalid-data checks), REVIEW (480.00 with extra column), and BLOCK (47.99). The actual downloaded JSON for silent revenue drift was parsed and verified (four rows, BLOCK, total 47.99, no raw order identifier). Editing to one record invalidated the previous report and disabled download; rerun correctly blocked and selecting the default scenario restored its expected result. Desktop layout was visually inspected. This is real functional smoke evidence, not exhaustive browser/device or production validation. Hosted Verify DriftGate workflow had not run at the time of these checks.
