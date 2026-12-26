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
