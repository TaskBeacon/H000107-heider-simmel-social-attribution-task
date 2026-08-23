# T000107 → H000107 Transfer Audit

## Canonical Source

`T000107-heider-simmel-social-attribution-task` is canonical. `H000107-heider-simmel-social-attribution-task` was synchronized only after the Python build, gates, simulations, and task-flow visual audit passed.

## Alignment Matrix

| Contract | Python canonical | Web port | Status |
|---|---|---|---|
| Identity | T000107 / `heider-simmel-social-attribution-task` | H000107 / same slug | aligned |
| Conditions | 2 social + 2 mechanical + 2 random clips | same six labels and MP4 hashes | aligned |
| Scheduling | one seeded-random block; each label once | same | aligned |
| Phase order | fixation → animation → replay fixation → same animation → narrative → family judgment → ITI | same | aligned |
| Human timing | 0.5 → 15 → 0.5 → 15 → 60 max → 8 max → 0.75 s | same | aligned |
| Narrative | editable text; Return submits | same semantic response and deadline | aligned |
| Judgment | 1 social, 2 mechanical, 3 random | same | aligned |
| Feedback | none | none | aligned |
| Reduced output | one row per logical clip | same factor, response, RT, timeout, and outcome fields | aligned |

## Intentional Web-Only Differences

- Browser events replace serial hardware trigger delivery.
- The shared runner owns registration, fullscreen policy, force quit, and JSON/CSV downloads.
- The browser uses an HTML editable text field, while PsychoPy uses its native textbox.
- Font rasterization and exact video decode timing may vary by browser, but configured sizes, content, order, and deadlines are aligned.

## Validation

Passed on 2026-08-24:

- TAPS Web v0.2.0 strict validation: 5 pass, 0 warn, 0 fail.
- Shared `psyflow-web` TypeScript check and generated-manifest load.
- Task-local Vitest helpers: 2 pass.
- Chromium end-to-end: all six movies observed exactly once, same movie ID on both playbacks, six narratives submitted, social/mechanical/random scoring correct, and raw JSONL/reduced CSV/reduced JSON downloads named correctly.
- Formal-timing visual browser audit: 960 × 540 movie rendering, correct enclosure/shape composition, successful operator quit, and no browser console errors.
- Production Vite build: all six explicitly mapped MP4 assets emitted as hashed build artifacts.

## Integration

`.github/workflows/notify-psyflow-web.yml` dispatches `html-task-updated` to `TaskBeacon/psyflow-web` after pushes to `main`.
