# Glass Harbor — Server-Authoritative Citizen AI Architecture

**Status:** Current `main` contains a server-hosted 40-citizen simulation, a bounded event-driven Workers AI cognition layer, versioned WebSocket sessions, and a first server-authoritative resident-interaction path. This branch hardens resident privacy, request validation, history retention and abuse limits. Free-text resident dialogue, additional playable districts, independent per-player world simulation and physical-device acceptance remain incomplete.  
**Owner requirement:** Server-Authoritative Human AI City, Master Development Prompt v2.0.  
**Active client:** `Mobile/` (TypeScript, Three.js, WebGL 2, landscape mobile PWA).  
**Backend:** existing Cloudflare Worker `glass-harbor`.

## 1. Non-negotiable invariants

1. Every ordinary civilian has a stable `citizenId` and a separate stable `agentId`. The 40 existing named citizens are migrated, not discarded or replaced by anonymous pedestrians.
2. Each agent owns isolated personality, needs, emotions, goals, schedule, memories, knowledge and relationship state. Shared infrastructure may process agents together; state and decisions may never be shared across identities.
3. The server is the sole authority for citizen position, movement intent, activity, goal, memory, relationship, emotion, interaction outcome and life progression.
4. The client sends player input, presence and interaction requests. It renders server snapshots and deltas, interpolates positions for presentation, and never advances citizen decisions.
5. Loss of connectivity freezes the last received citizen presentation state and displays a reconnecting state. There is no local AI takeover or fabricated authoritative decision. The campaign/player save system and offline asset cache remain separate.
6. LLM output is an untrusted proposal. Validated server-side game logic alone may apply an allowed decision. Dialogue never grants items, currency, quests or other gameplay state by itself.
7. Do not allocate one permanently active Durable Object per pedestrian. Use a district/simulation-shard Durable Object with isolated records for each agent.
8. Do not claim completion from types, interfaces, seeded animation or a successful chat response. Acceptance requires a running connected client, server-originated decisions, persistence and reconnect tests.

## 2. Phase 0 repository and deployment baseline

### Mobile client

- `Mobile/src/sim/citizens.ts` currently creates 40 named citizens using `SEED = 913`, an eight-minute compressed day (`DAY = 480`), a 30 Hz local step and half-second decision intervals.
- The local `City` implementation already has needs, seven personality traits, money, schedules, movement routes, bounded memories (up to ten), social bonds/friends, trust/wariness and reactions to gunfire, harm, help, machines and tide changes.
- Citizen state is rebuilt from a fixed seed and campaign clock. Individual citizens and memories are not persisted as independent durable records.
- `Mobile/src/render/crowd.ts` owns a `City` instance and calls its follow/update path before copying positions and poses into render records. This is a client-side simulation/render coupling to remove.
- `Mobile/src/render/people.ts` builds the generic crowd body meshes. `Mobile/src/render/characters.ts` contains the separately authored named cast. Rendering, visual identity and animation must remain separate from agent authority.
- The player campaign saves remain local and versioned. Existing save keys, exported v1 files, checkpoint recovery, autosave and offline asset installation are compatibility requirements. Citizen memories must not be smuggled into an unbounded campaign save.

### Worker and deployed Cloudflare resources

- `wrangler.jsonc` names the Worker `glass-harbor`, serves `Mobile/site` through `ASSETS`, binds Workers AI as `AI`, and has the existing `CHAT_LIMIT` rate-limit binding.
- `worker/chat.mjs` exposes only `POST /api/chat` plus static asset delivery. It validates a six-character cast, a short message history and basic request size/origin, then uses `@cf/google/gemma-4-26b-a4b-it`. It is optional dialogue; it does not simulate citizens or persist dialogue memory.
- The deployed Worker script was read through the Cloudflare API and matches the chat/static-asset design. The live architecture inspection found no Durable Object binding/namespace, D1 binding, district WebSocket service or NPC persistence layer. Existing AI and chat rate-limit bindings are not an NPC backend.
- The production deployment was inspected read-only. No Worker settings, bindings, script, routes or production data were changed.

### Existing project conflicts to resolve

- Older `AGENTS.md` and mobile copy described a no-backend, fully offline game. The owner-approved v2.0 brief supersedes that rule for ordinary-citizen intelligence only.
- Keep the first-person campaign, mobile UX, local campaign saves and offline asset install intact. Citizen simulation and meaningful NPC interaction are online-required; on disconnect citizen state is frozen, not locally simulated.
- The GDD still describes one compact Lantern Row campaign and marks open world as an expansion target. Only Lantern Row currently has placed district bounds; the other district registry entries are not proof of playable or populated districts.
- The world/chunk save foundation is separate from citizen persistence. Do not treat it as a migration of the 40 agents.

## 3. Target system topology

```text
Mobile PWA
  ├─ Player input / interaction intents
  ├─ WebSocket client + reconnect/session state
  └─ Three.js renderer (snapshots + interpolation only)
             │ HTTPS / versioned WebSocket
             ▼
Cloudflare Worker: glass-harbor
  ├─ Request/origin/session validation
  ├─ Rate limits and protocol version gate
  ├─ Existing /api/chat (kept separate)
  └─ District Durable Object router
             │
             ▼
CitizenDistrict Durable Object (one per active district/shard)
  ├─ Hibernatable WebSocket sessions
  ├─ Server-authoritative simulation coordinator
  ├─ Independent CitizenAgent records
  ├─ Event/perception filters + bounded decision queue
  ├─ Validated action application
  ├─ SQLite-backed persistent state and revisions
  └─ Workers AI reasoning adapter (event-triggered only)
```

This is the target design, not the current deployed topology.

### Worker responsibilities

- Validate paths, methods, Origin, session ticket, district ID, message version, payload size, sequence/replay window and per-session rate.
- Route a session to the deterministic Durable Object name for its world/district/shard.
- Keep `/api/chat` separate from simulation authority. A chat response cannot write agent state.
- Expose health/capability status so clients know whether the online NPC service is available.
- Keep secrets in Worker bindings/secrets. Never send secrets or administrative credentials to the phone.

### District Durable Object responsibilities

- Own the active district's authoritative agent registry, server clock, event queue, connected sessions and simulation revisions.
- Use SQLite-backed Durable Object storage as the durable source of truth. Rebuild in-memory indexes after hibernation/restart.
- Use the Durable Object WebSocket Hibernation API for client sessions where compatible; persist important state before yielding and recover sessions/snapshots from storage.
- Run only bounded active-district work while players are present. Stop active cadence when the district has no active session; resume by bounded server-side elapsed-time reconciliation when it wakes. Never simulate behavior on the mobile client.
- Route cross-district transfers through server-to-server operations and transfer IDs; do not trust the client to move a citizen between districts.

### Independent agent record

Each agent record must include, at minimum:

- `agentId`, `citizenId`, `worldId`, `districtId`, schema version and monotonically increasing revision.
- Stable appearance seed and authored identity reference.
- Full personality vector: sociability, intelligence, courage, honesty, patience, empathy, curiosity, aggression, friendliness, suspicion, ambition, discipline, risk tolerance, emotional stability, trust tendency, conflict avoidance and adaptability.
- Needs, emotional state, current activity, current goal, goal history and schedule.
- Position, facing, movement intent, navigation target and last authoritative update time.
- Job/occupation, home, workplace, funds and bounded economic counters.
- Relationship edges with trust/affinity/history and independent relationship revisions.
- Knowledge boundaries, recent perceptions, memory references and decision history.
- Persistence revision, last event sequence and safe recovery state.

Agent identity and schema are stable across chunk unloads, reconnects, Worker updates and Durable Object hibernation. A rendered mesh is never the owner of citizen identity.

## 4. SQLite storage model (initial proposal)

Use the Durable Object's SQLite storage for district-local consistency and transactions. The first schema should be deliberately small:

- `citizens`: primary key `citizen_id`; agent ID, identity/personality, needs/emotion, schedule/job, goal/activity, transform, appearance seed, revision, timestamps.
- `relationships`: composite key `(citizen_id, other_citizen_id)`; affinity, trust, familiarity, flags, last interaction, revision.
- `memories`: primary key `memory_id`; owner citizen, kind, importance, visibility/source, subjects, bounded payload, occurred-at and created-at.
- `events`: idempotent event ID, district sequence, type, location, radius/visibility metadata, created-at, processed status and expiry.
- `reasoning_jobs`: job ID, citizen ID, trigger event, priority, retry count, budget class, status, due time and bounded prompt-context hash.
- `district_meta`: world/district schema version, sim clock, event sequence, manifest version and migration marker.

Add indexes for nearby citizens, relationship lookups, per-agent memory retrieval, due reasoning jobs and event expiry. All serialized payloads require strict size and version limits. Memory compaction must retain high-importance records and never turn one citizen's private memories into another citizen's knowledge.

D1 is not required for the first district-local implementation. Revisit D1 only if measured cross-district registry/query needs cannot be handled by routed Durable Object operations. R2, external databases, account systems and paid third-party services are out of scope without separate approval.

## 5. Simulation and reasoning model

### Server-side routine simulation

Port the existing utility logic into a server-only module without changing its behavior all at once. Keep the legacy implementation temporarily available only to tests during migration; do not call it as a runtime fallback.

- Use elapsed-time-based, bounded simulation steps for schedules, needs, movement intent, navigation, economy and simple reactions.
- Keep the current eight-minute compressed day as a compatibility baseline until gameplay tests approve a new clock.
- Process only agents relevant to the active district/session at the fine simulation cadence. Use bounded/coarse server-side catch-up for inactive time.
- Spatially filter events by distance, visibility, line of sight and knowledge. Do not tell agents about events outside their perception.
- Publish compact authoritative updates at a measured rate; client interpolation is visual only. The 30 FPS render loop must not dictate server tick frequency.

### Event-driven Workers AI reasoning

Use the existing Workers AI binding for model-assisted cognition only after a bounded job is admitted by the district scheduler. Examples: an ambiguous threat, a major social conflict, a new relationship decision, an exceptional moral choice or a context-rich player conversation.

- Do not call an LLM per frame, per citizen movement step or for every routine.
- Build prompts from the exact agent's identity, relevant memories, perceived events, relationships and knowledge boundary.
- Pass a strict schema and require a structured proposed decision. Validate citizen/target IDs, allowed goal/action, cooldown, district bounds, prerequisites and budget before applying it.
- Give jobs explicit priority, timeout, max retries, deduplication key, per-district concurrency and usage counters. Use backpressure and a server-side safe policy that retains the last validated goal when inference is unavailable.
- The safe policy remains on the server. It is not a client-side offline AI fallback.
- Keep chat generation and cognitive reasoning metered separately even if they use the same Workers AI binding/model family. Measure actual usage and free/paid limits before increasing active population.

## 6. Network protocol

All messages are versioned JSON envelopes. Every inbound client message includes protocol version, session ID, client sequence and idempotency key where appropriate. Payloads are size-bounded and schema-validated.

Initial message families:

- `WORLD_JOIN`, `WORLD_SNAPSHOT`, `WORLD_DELTA`, `WORLD_STATUS`
- `PLAYER_PRESENCE`, `PLAYER_EVENT`
- `NPC_UPDATE`, `NPC_EVENT`, `NPC_INTERACTION`, `NPC_DIALOGUE`, `NPC_MEMORY_EVENT`
- `HEARTBEAT`, `RECONNECT`, `ERROR`

Server-to-client NPC state messages include district/world revision and per-agent revision. Ignore stale/out-of-order updates. A snapshot is authoritative and replaces the local presentation cache; deltas apply only when their base revision matches. Duplicate interaction IDs must not apply twice.

Client reconnect sequence:

1. Show reconnecting state immediately when the socket closes or heartbeats expire.
2. Freeze citizen positions/poses at the last received snapshot; no client behavior tick is allowed.
3. Reconnect with exponential backoff and jitter, bounded by a user-visible connection state.
4. Reauthorize the session and request a full snapshot after a gap, version mismatch or unknown base revision.
5. Resume interpolation only after the server snapshot is accepted.

Use WebSocket batching and hibernation where supported. Validate real mobile network loss, backgrounding and server restart. Never report a client connection as proof of simulation authority.

## 7. Security and abuse controls

- Use scoped server-issued session authorization; no personal account system is required for the initial single-player product.
- Bind the ticket to world, district, session, expiry and protocol version. Validate Origin and WebSocket upgrade. Never accept a citizen ID, memory, position, relationship or goal write from the client.
- Client messages may express player presence or an interaction intent only. Derive the actor and allowed action from server state.
- Validate player movement/presence bounds and rate. Enforce message size, schema, sequence, replay protection and request timeouts.
- Treat Workers AI output and player text as untrusted data. No model-generated code execution or direct database mutation.
- Keep logs structured and low-PII; avoid logging full conversation or personal text by default.

## 8. Migration plan

### Phase 0 — Audit (this change)

- Identify the actual repository, active mobile client, existing 40-citizen simulation, rendering coupling, saves and deployed Worker.
- Record the discrepancy between old offline-only instructions and the new owner-approved online citizen requirement.
- No runtime or production changes.

### Phase 1 — Backend foundation

- Add a `CitizenDistrict` Durable Object export and SQLite schema migration.
- Add a Worker route, scoped session ticket, versioned WebSocket handshake and snapshot/status protocol.
- Add isolated preview bindings/migrations without modifying production resources.
- Add storage recovery, hibernation, duplicate-message and reconnection tests before moving gameplay authority.

### Phase 2 — Server-authoritative citizen agents

- Move identity, personality, schedule, needs, goals, decisions, movement and event perception to server modules.
- Seed the 40 current citizens deterministically from a server-owned manifest, preserving names and stable appearance IDs.
- Persist independent records, memories and relationships in the district DO.
- Replace the renderer's local `City` dependency with a network presentation cache. Disconnect must freeze; it must not run `City.follow` or any replacement local AI.

### Phase 3 — Model-assisted cognition and online dialogue

- Add a priority scheduler and validated Workers AI decision adapter.
- Separate dialogue from state-changing decisions.
- Add memory retrieval, relationship reasoning and knowledge-bound conversations with budget accounting.

### Phases 4–6 — Human presentation and autonomous life

- Improve human mesh/face/body/skin/hair/clothing identity diversity and occupation-specific visual language.
- Add natural locomotion, pose variation, gaze, gestures and social animation while preserving mobile draw/texture budgets.
- Expand validated jobs, schedules, economy, social events and consequential relationships.

### Phases 7–9 — Persistence, world expansion and release validation

- Prove persistence across reload, reconnect, region unload/reload, DO hibernation and Worker restart.
- Connect each actually playable district to the same world identity and stable agent system.
- Run unit/integration/browser/network/storage/performance tests. Report physical device acceptance only after tests on the actual required phones.

## 9. Acceptance evidence required

A release candidate must include evidence for all of the following:

- The network protocol and Worker/DO preview deployment are running; no production deployment is implied.
- A connected client receives positions/goals/activities generated by the server. Blocking or disabling the server freezes citizens, and the client cannot make them move or decide.
- Tampering with a client NPC ID, position, memory, relationship or goal is rejected and produces no durable change.
- Two citizens exposed to the same event make observably different choices for personality/memory reasons, demonstrated by deterministic integration fixtures.
- Agent IDs, appearance seeds, memories, relationship edges and revisions survive Durable Object restart/hibernation and client reconnection.
- Duplicate/replayed requests do not duplicate transactions or events.
- AI queue depth, accepted/rejected jobs, latency, errors and usage are measured under a bounded load test.
- Existing campaign saves, v1 import/export, PWA installation and offline asset cache remain compatible.
- Mobile browser tests verify frozen disconnect presentation, successful snapshot resync, 30 FPS rendering budgets and bounded memory. Physical phone tests are reported separately.

## 10. Implemented runtime baseline and Phase 4 hardening

### Phases 1–2 — server-authoritative population and transport

- A SQLite-backed `CitizenDistrict` Durable Object owns the currently playable `lantern-row` district and the 40 original named citizens as stable citizen/agent records.
- Server-hosted utility AI advances resident needs, schedules, movement, relationships and world perceptions. The client receives versioned snapshots/deltas and interpolates for rendering; it does not simulate resident decisions locally.
- Browser sessions use a versioned WebSocket protocol, same-origin request checks, Secure/HttpOnly/SameSite cookies, server-side ticket hashes, replay detection, rate limits and reconnect handling.
- Existing campaign saves and offline assets remain separate from the online-required citizen simulation.

### Phase 3 — event-triggered cognition

- The persistent reasoning queue admits bounded witnessed events for limited model appraisal.
- Workers AI can return only a constrained temporary focus bias, confidence, emotion label and reflection. Server utility AI remains authoritative for all actions and movement.
- Reasoning budgets, retry limits, and strict output validation bound model usage and reject malformed or out-of-policy proposals.

### Phase 4 — current-main resident interaction baseline

- The Worker issues an anonymous 90-day player identity cookie and links the short-lived world session to that identity. The Durable Object stores only the ticket hash.
- The WebSocket accepts five enumerated resident intents: greet, local information, work information, thanks, and challenge. Arbitrary player-supplied reply text, trust, memory and state writes remain disallowed.
- When no campaign device/story interaction has priority, the existing Use control opens a compact resident conversation panel for a nearby citizen. It exposes the five enumerated intents: greet, ask about the harbor, ask about work, thank, and challenge. The client sends only the selected topic and request identity; it cannot supply the reply or relationship outcome. The server returns an authored, personality-sensitive line and the updated per-player trust/rapport.
- The current implementation already persists player-to-resident trust/rapport and interaction records. The hardening branch additionally makes these records explicitly private: it does not write private dialogue into the shared citizen memory or public event stream.
- The Durable Object enforces a fresh validated heartbeat position (maximum age 2.5 seconds) and a server-measured proximity of 2.8 world units. Fleeing or highly frightened residents decline conversation.
- Per-player cooldowns, a 100-interaction UTC-day cap and 90-day interaction-history retention bound abuse and storage growth. UUID interaction IDs make accepted requests idempotent.
- Private conversations do not modify shared citizen revision, global event sequence, city memory or world revision. Different anonymous browser identities therefore maintain independent trust values for the same resident.

**Known limits.** Responses remain authored deterministic lines, not free-text Workers AI dialogue. The panel displays relationship values only after the server returns them; it does not yet fetch a full conversation history or social-memory summary. Player identity is anonymous and browser-cookie based, not account-backed. The district simulation is still one shared shard, and only Lantern Row is playable.

**Validation status.** The hardening branch includes tests for per-player isolation, no shared citizen-memory mutation, replay/idempotency, proximity, resident fear, cooldowns, expired identities, daily caps, interaction retention and cookie forwarding. The mobile conversation panel adds rendering/escaping/pending-state tests. Full CI and Cloudflare preview validation are pending; no production deployment is implied.

## 11. Cloudflare references and operational caveats

- [Durable Object lifecycle and hibernation](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)
- [Durable Objects with WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Durable Object limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [Workers AI bindings](https://developers.cloudflare.com/workers-ai/configuration/bindings/)
- [Workers AI limits](https://developers.cloudflare.com/workers-ai/platform/limits/)
- [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

Durable Objects can be hibernated and restarted. Important state must therefore live in durable storage, not only in memory. Hibernation WebSockets keep supported client connections alive while an object is idle, but in-memory state is discarded and must be reconstructed. A recurring simulation timer/alarm can change hibernation and duration behavior; measure its lifecycle and billing before choosing the active tick mechanism.

Workers AI limits and pricing are model/task dependent and can change. The current district cognition queue has a separate 24-inference-per-UTC-day cap and an eight-second spacing rule; those are admission limits, not measured cost or load-test results. Queue depth, accepted/rejected jobs, end-to-end inference latency and actual usage still need production-like observation under bounded load.

## 12. Explicitly not complete

The current implementation is a server-authoritative population and first interaction slice, not the finished human-AI city. Remaining work includes:

- **Conversation depth.** The five enumerated topics are exposed in a compact choice panel, with authored deterministic replies. Free-text resident dialogue, LLM-authored character responses, explicit dialogue knowledge boundaries, a full conversation history and persistent per-player social-memory summaries are not implemented.
- **Private social memory.** Player-to-resident trust/rapport and bounded interaction history are private to an anonymous browser identity. A complete per-player resident memory/knowledge model that informs future dialogue without contaminating the shared citizen simulation is not yet implemented.
- **Broader perception.** Not every combat, drone, kindness, rescue, public incident, ambient event and player action is routed through a complete, validated perception pipeline. Cognition currently receives the event types that are persisted by the existing simulation.
- **Operational observability.** The cognition scheduler has admission limits and bounded retries, but end-to-end queue depth, latency, accepted/rejected job counts, failure rates and actual model usage have not been load-measured.
- **World scope.** Only Lantern Row is playable. Other district registry entries are not proof of playable population, and cross-district transfers, account identity and independent per-player world simulations are not implemented.
- **Human presentation.** A broader mesh/face/body/skin/hair/clothing identity pass, occupation-specific presentation, and full natural gaze/gesture/locomotion range remain incomplete.
- **Release acceptance.** Browser/offline and installed-save test coverage exists in CI, but physical-device frame pacing, memory, heat, battery and sustained multi-player interaction have not been accepted on the target phones. Production rollout is not implied by a pull-request preview.

No model output, player request or client state is allowed to write arbitrary citizen goals, memories, relationships or world outcomes. Those remain server-validated contracts.
