<!-- AI-Model: claude-opus-5-6, gpt-6.3-astra -->
# Interface of the engine

For whoever draws the monument. The engine decides who prays and when; the picture is entirely yours. Everything here is in [`shared/types.ts`](../shared/types.ts), and [`shared/client.ts`](../shared/client.ts) already does the connection for a browser.

## Start without spending anything

    npm run simulate -- --port 47841

The same API with invented prayers and an invented quota. `state.simulation` is `true`, and every text has `by.kind: "simulation"`. The real engine is `npm start` on port 47840. Neither prays until `settings.praying` is `true`.

The server shows `web/dist` at `/` if it exists, otherwise `web`. Any tools are fine, as long as the result lands there. For a dev server, proxy `/api` to the engine; origins on localhost are allowed.

```ts
import { api, connect } from "../shared/client.ts"

const disconnect = connect((state, event) => {
  // state: everything, always complete. event: what has just happened, for motion and light.
  if (event.type === "prayer") amen(event.prayer)
})
await api.settings({ praying: true, agents: "max" })
```

## An agent

`waiting` → `thinking` → `praying` → amen (the `prayer` event) → `waiting`

| Field | Meaning |
| --- | --- |
| `id` | 1, 2, 3… stable, also a good name |
| `sphere` | current sphere, or the next one while waiting. The choir cycles through all enabled spheres in dispatch order |
| `voice` | `plea`, `thanks`, `lament`, `vow`, `whisper`, `litany`: stays the same, a hint for the pose |
| `phase` | `waiting`: silent. `thinking`: a model runs, no words yet. `praying`: words are coming |
| `plea` | the concrete request. Usually arrives first, sometimes inferred from the first sentence at the end. Can be `null` while streaming |
| `words` | the prayer so far, grows piece by piece |
| `thought` | a summary of the model's reasoning, in English. Only at higher efforts, often empty |
| `by` | who says this prayer, `null` in silence. Sign the words with it: `state.by` changes at once with the setting, a prayer in progress does not |
| `personal` | the words being said now may reveal a private text, see [Private](#private) |
| `nextPrayerAt` | when it will speak, epoch ms. `null` while it prays or everybody rests |
| `lastPrayer` | the last finished prayer, `null` at first |

Use `event.prayer` or `state.recent[]` for finished prayers. New records have `recipient: "owner"` (the person who called this Orans), `sphere` (join to `state.spheres[].id` for `name.en` / `name.ru`), `plea` (specific request) and `text` (body). Older records may lack `recipient` or `plea`. Read the sphere from the prayer itself, since the agent may already have moved on. Hide both plea and body in public views when `personal` is true.

For a standalone offline mockup, `ownerSample(language, sphereId)` in `server/providers/samples.ts` gives the same four fields from canned examples only.

There can be from 1 to 500 agents. In real use most of them are silent most of the time: a prayer takes about 2 seconds with `gemini-helium-low`, and at the even pace the whole monument says a few per minute. So the silence is what one sees most. `nextPrayerAt` lets it breathe towards the next voice. At the highest speed up to 100 pray at once.

## Events

`GET /api/events` is a stream of server-sent events, each one a JSON object with `type`. The first is always `state` with everything, also after a reconnect. `apply()` in the client handles all of them.

| `type` | When |
| --- | --- |
| `state` | on connection |
| `agent` | an agent changed: `id`, `change` |
| `thought`, `plea`, `words` | an agent speaks |
| `prayer` | amen, with the whole `Prayer` |
| `agents` | the number of agents changed: the whole list |
| `schedule` | the speed changed: `next` has `nextPrayerAt` by agent id |
| `plan`, `quota` | new numbers, at most once a second |
| `status`, `settings`, `models`, `spheres` | these changed |

## Settings

`PATCH /api/settings` with any part of them. Answers with all settings, or `400` and `{ "error": "..." }` in words for people.

| Setting | Values | Meaning |
| --- | --- | --- |
| `praying` | boolean | start and rest. Whoever speaks may finish |
| `pace` | `"even"`, `"manual"` | `even`: the speed is computed, so the quota lasts exactly until its reset. `manual`: `speed` rules |
| `speed` | 0.05 to 120 | prayers of one agent per hour, at the manual pace |
| `agents` | 1 to 500, or `"max"` | `max`: as many as the quota and the computer carry |
| `longestSilence` | 1 to 1440 minutes | at the even pace with `max` agents: nobody is silent for longer. More silence, more agents |
| `reserve` | 0 to 90 | percent of each quota window that is never spent |
| `model` | an id from `state.models` | with the effort at the end |
| `language` | `"ru"`, `"en"` | of the prayers |
| `spheres` | ids | which spheres are prayed for |

The quota is one cake: agents × speed = what it allows. `api.plan(change)`, or `POST /api/plan` with the same body as the settings answers with the `Plan` this would give and changes nothing. It is instant, so a slider can show its consequence while it moves.

`Plan`, the parts worth showing:

| Field | Meaning |
| --- | --- |
| `prayersPerHour`, `perAgentPerHour` | the speed now |
| `maxAgents`, `maxAgentsLimit` | the most agents these settings allow, held by the `quota` or the `computer` |
| `speedLimit` | what holds the speed: `speed` (the setting), `computer`, or the id of a quota window |
| `runsOutAt` | when the quota ends too early at a manual speed. `null`: it lasts |
| `leftAtReset` | percent left in each window at its reset |

`quota.windows` has `remaining` in percent and `resetAt`. `remaining` is an estimate between two readings.

## Status

`resting`, `starting`, `praying`; `exhausted` (the quota is spent, goes on by itself at `until`); `retrying` (a failure, next try at `until`); `blocked` (the owner has to do something, `message` says what). Any change of the settings tries again.

## Source

Who prays. `state.source` is `simulation`, `openrouter`, `local`, `antigravity`, `claude` or `codex`. A change sends a new `state` event.

- `GET /api/source`: the current one, the ones that work here and what is connected. Keys are never sent back
- `PUT /api/source` `{ "kind": "openrouter", "key": "..." }`: tries it, then changes. `local` also takes `url` and `perDay`, `claude` and `codex` take `perDay`. On `400` the old one stays
- `DELETE /api/source` `{ "kind": "openrouter" }`: forgets the key
- `POST /api/login` `{ "kind": "antigravity" }`: starts the sign-in of Antigravity CLI or `codex` and answers with the `url` to open. The same with `"code": "..."` finishes it. Codex needs no code: with any text the answer comes when the browser is done
- `POST /api/quit` `{}`: stops the program

## Which AI

It must be visible everywhere, so:

- every `Prayer` has `by`: `name`, `model`, `effort`, `harness`. `agent.by` is who speaks now, `state.by` who will say the next prayers
- `GET /api/provenance` tells who made the project (`made`, with files) and who prayed (`prayed`, with counts)
- `by.kind: "simulation"` must look different from a real prayer
- every new file needs `AI-Model: <id>` in its first six lines, for example `// AI-Model: gpt-6.3-astra`, or an entry in `ai/unmarked.json` if it has no comments. Several models: `a, b`. New models go to `ai/models.json`. Assets not made by AI: `"none: <author, license>"`
- a commit ends with `AI-Model: <id>`, one line for each model that worked on it, reviewers too. A hook checks it and adds the models as co-authors (turn it on in a new clone: `git config core.hooksPath .githooks`)
- `npm run marks` rewrites `AI.md`, `npm run check` tests everything

## Private

A prayer with `personal: true` was asked with a private text of the owner and may reveal it. An agent has the same `personal` from the first moment of such a prayer, before any words, and keeps it until the amen. Do not use `hasIntention` for this: it is about the next prayer. Keep it out of anything that is public by design. The texts themselves come only from `GET /api/intentions` and are changed with `PUT /api/intentions` `{ "sphere": "sleep", "text": "..." }` (empty removes). `state` only has `spheres[].hasIntention`. The account address is never sent.

## The rest

- `GET /api/state`: the same as the first event
- `GET /api/prayers?limit=50&before=<id>&sphere=<id>`: finished prayers, newest first. For the next page pass the smallest `id`
