# Plan: run the dashboard and the recorder as separate processes

Status: plan only, no code. Start after the Study III analysis (26 Dec 2026 or later).
Goal: a frontend or API deploy never restarts the research recorder, so dashboard work stops creating study incidents.

## Today

One Node process (`server/index.ts main()`) runs everything: the API and the static site, the scan worker (X, launch tabs),
alerts, the research recorder (PumpPortal feed, Solana trade feed, snapshots, pf-hype-1, pf-safety-1), and the
Telegram listener. Any deploy restarts all of it (see `DASHBOARD_MAP.md` section 5).

## Target

| Service | Runs | Holds |
|---|---|---|
| `recorder` (the existing Railway service) | research recorder, trade feed, Telegram listener, research export route | the volume (`data/research`), the frozen study code |
| `web` (new Railway service, same repo) | Express API, static site, scan worker, alerts, Stripe, auth | the JSON user DB (`data/*.json`) |

- **One codebase, a role switch:** `ROLE=all | recorder | web`. `all` stays the default, so local development and tests
  work as they do today. `index.ts` is split into `startRecorder()` and `startWeb()`, and `all` calls both.
- **The link between them:** the recorder serves read-only internal routes on Railway's private network, guarded by a
  shared token header:
  - `/internal/board`
  - `/internal/signal/:mint`
  - `/internal/top-signals`
  - `/internal/telegram/:mint`
  - `/internal/channels`
  - `/internal/feed-coins`

  The web service gets the same functions as today's `ApiExtras` from them: same names, each backed by an HTTP client
  with a 2-second cache.
- **No writes go from web to recorder.** The recorder never depends on the web service.
- **When the recorder is unreachable**, the web side shows "—" with a "recorder unreachable" note instead of
  numbers. It never shows stale values as if they were current.

## Steps

1. **Refactor behind `ROLE`** with no change in behaviour. Run the full test suite, then a parity test: the same
   board output from `ROLE=all` as from `web` reading a local `recorder`.
2. **Local run** of the two processes side by side for about an hour. Check that board, signals and Telegram
   numbers match the single-process build.
3. **Pre-register the cutover** in `docs/study-protocol.md` as a planned restart, even though Study III will be over.
   Any later study inherits the setup.
4. **Cutover, one deploy:**
   - the existing service becomes `recorder`: it keeps the volume, and its history keeps flowing;
   - create `web`;
   - move the public domain to `web`;
   - set the internal token in both services' variables.

   This is the last deploy that restarts the recorder for a web change.
5. **Watch paths**, so a change under `web/` or most of `server/` deploys only `web`, and `server/research/`,
   `server/telegram/` and `server/security/launchSafety.ts` deploy only `recorder`.
6. **Afterwards**, server-watch checks both services. The study protocol notes that web deploys no longer count as
   incidents.

## To verify before starting (not checked yet)

- That a Railway volume can stay attached to one service while a second service in the same project builds from the
  same repo.
- That Railway's watch-path filters work with our deploy method (the Windows CLI `railway up`, which uploads the
  folder rather than deploying from git).
- The cost of a second always-on service. The trial ends about 8 January, so price both services first.
- Memory. Today's single process runs with a 768 MB heap limit. Measure each role's memory before choosing plan sizes.

## Risks

- **Safety code in both services.** The dashboard's safety grade uses the same function (`scorePumpfun`) as the
  recorder's tested grade. Both services would import it read-only, and it stays frozen.
- **Telegram listener placement.** It writes research rows, so it belongs with the recorder. A listener restart is
  then also never caused by a web deploy.
- **An extra network hop on every board refresh.** The 2-second cache keeps the load the same as today's in-process
  calls.
