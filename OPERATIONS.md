# Production observability and triage runbook

QuestCraft emits metadata-only operational signals. Prompt and response content
is never logged, stored, or sent to the error-reporting endpoint. See
`public/docs/privacy.md` for the user-facing promise.

## Signals

### 1. Structured edge logs (`api/generate.ts`)

Every gateway request emits one JSON line:

```json
{
    "timestamp": "2026-12-20T12:00:00.000Z",
    "level": "info",
    "event": "gateway_request",
    "requestId": "req_8f2c...",
    "release": "git-sha",
    "method": "POST",
    "action": "chat",
    "status": 200,
    "outcome": "success",
    "durationMs": 842,
    "model": "nex-agi/nex-n2.5-pro:free",
    "attempts": 2,
    "fallbackUsed": true,
    "errorClass": null,
    "usage": { "inputTokens": 120, "outputTokens": 410, "totalTokens": 530 }
}
```

Related event lines are also JSON:

- `gateway_model_failure` — one model/attempt failed (includes `model`, `client`,
  `attempt`, `consecutiveFails`, `cooldownMs`, `errorClass`, sanitized
  `errorMessage`, optional `upstreamStatus`).
- `gateway_handler_error` — request handler failed with a 500.
- `client_error` — browser error report accepted by `/api/telemetry`.

Responses carry `X-Request-Id`; use it to correlate a user report with the
`gateway_request` line. `release` comes from `VERCEL_GIT_COMMIT_SHA` /
`GITHUB_SHA`.

### 2. Client error reporting (`services/clientErrorReporter.ts` → `/api/telemetry`)

- `installGlobalErrorReporting()` in `index.tsx` captures `window.onerror` and
  `unhandledrejection`.
- `logger.error(...)` reports errors automatically in production builds.
- `ErrorBoundary` render errors go through `logger.error`, so they are reported
  with component stacks.
- Reports are deduplicated for 10s and scrubbed (emails, bearer tokens, key
  assignments, long token-like strings) before sending and again at the edge.
- `/api/telemetry` accepts only the strict `client_error` schema, same-origin
  requests, and is rate-limited per IP (default 30/min).
- Set `VITE_ERROR_REPORT_ENDPOINT` at build time to forward to an external
  collector; the default is first-party `/api/telemetry`.

### 3. `gatewayStatus` ops surface

`POST /api/generate` with `{"action":"gatewayStatus"}` returns:

- `providers` — configured provider keys (`openrouter`, `nim`, `jev`)
- `chain` — per-model health/cooldown state for this isolate
- `allModelsCooling` — true when the whole chain is in cooldown
- `metrics` — per-isolate counters: requests, byAction, byStatus, rateLimited,
  fallbackRequests, upstreamAttempts, upstreamFailures, jevRequests,
  jevFailures, per-model attempts/successes/failures, uptimeSeconds
- `release`, `authRequired`, `timestamp`

Set `OPS_TOKEN` in Vercel to require
`Authorization: Bearer <token>` (or `X-Ops-Token`). With `OPS_TOKEN` unset the
endpoint keeps its legacy public behavior; configure it for production.

Note: `metrics` and `healthLedger` are per edge isolate, not global
aggregates. Use structured logs/log drains for fleet-wide numbers.

### 4. Production smoke check

`.github/workflows/deploy.yml` runs `scripts/smoke-production.mjs` after deploy
(retries 5x, 10s apart), calling `gatewayStatus` and `testConnection`. It passes
`OPS_TOKEN` from GitHub secrets when configured. Run locally:

```bash
PRODUCTION_URL=https://questcraft-srikanthlogics-projects.vercel.app \
OPS_TOKEN=... node scripts/smoke-production.mjs
```

## Suggested alerts (Vercel log drain / aggregator)

Create these on the JSON logs. Thresholds are starting points; tune after a week
of baseline traffic.

| Alert                  | Query shape                                                    | Suggested threshold                                      |
| ---------------------- | -------------------------------------------------------------- | -------------------------------------------------------- |
| Gateway 5xx            | `event=gateway_request AND status>=500`                        | > 2% of requests over 5m, or > 5 errors in 5m            |
| Rate limiting          | `event=gateway_request AND status=429`                         | > 10% over 5m or > 100 in 5m                             |
| Fallback storm         | `event=gateway_request AND fallbackUsed=true`                  | > 25% over 10m                                           |
| Whole chain cooling    | `event=gateway_request AND errorClass=GatewayUnavailableError` | any occurrence, or `gatewayStatus.allModelsCooling=true` |
| Jev decision failures  | `event=gateway_model_failure AND model=typesafe/jev-1.13`      | > 20% over 10m                                           |
| Client error spike     | `event=client_error`                                           | > 20 in 5m, or new `name`/`context`                      |
| Provider misconfigured | `gatewayStatus.providers.openrouter=false && nim=false`        | any deploy smoke failure                                 |

Wire the alert destination to the on-call rotation/channel. Vercel log drains
can forward to your aggregator (Datadog, Better Stack, Grafana Cloud, etc.);
configure the drain in Vercel project settings → Log Drains.

## Triage runbook

1. **Confirm scope**: check `gatewayStatus` (with token) for `providers`,
   `allModelsCooling`, and per-isolate `metrics`. Remember one isolate is not
   the fleet.
2. **Find a failing request**: pull `gateway_request` lines for the window,
   group by `status`/`errorClass`, and note the `requestId`, `action`, `model`,
   `attempts`, and `fallbackUsed`.
3. **Follow one request**: locate `gateway_model_failure` lines with the same
   `requestId`. `cooldownMs`/`consecutiveFails` show whether failover is working;
   `errorMessage`/`upstreamStatus` identify provider-side failures.
4. **All models failing** (`GatewayUnavailableError`): verify provider keys
   (`gatewayStatus.providers`), check provider status pages, and confirm the
   chain's non-NVIDIA entry (`COMMUNITY_MODELS[1]`) was attempted. Do not
   reorder the chain without a dated live probe (see `AGENTS.md`).
5. **429s**: distinguish client abuse (single IP in logs) from gateway budget or
   upstream throttling. Adjust `RATE_LIMIT_PER_MINUTE` only with capacity
   headroom; provider-side budgets still need provider dashboards.
6. **Client errors**: filter `event=client_error` by `release`, `name`,
   `context`, and `route`. Reproduce on the matching build; compare against the
   previous release. `/api/telemetry` rate limiting is expected under a crash
   loop, so fix the triggering `name`/`route`.
7. **Bad deploy**: roll back via the Vercel dashboard or promote the previous
   successful deployment, then confirm the smoke check and logs recover.

## Environment reference

Server-only (Vercel):

- `OPS_TOKEN` — bearer token protecting `gatewayStatus` (recommended).
- `TELEMETRY_RATE_LIMIT_PER_MINUTE` — `/api/telemetry` per-IP limit (default 30).

Client build:

- `VITE_ERROR_REPORT_ENDPOINT` — override for browser error reports (default
  `/api/telemetry`).
- `APP_RELEASE` / `GITHUB_SHA` / `VERCEL_GIT_COMMIT_SHA` — release tag attached
  to client and server log lines.
