<!-- AI-Model: claude-opus-5-6 -->
# How it works

## The limits

Antigravity CLI reports what is left in the weekly and the five-hour window. Each window allows its rest divided by the time to its reset, and the stricter one sets the speed.

What a prayer costs is learned from real use: tokens weighted by their API price, compared with how the reported numbers move. The plan is made again after every prayer, so a wrong guess corrects itself. `test/pacing.test.ts` lives through whole weeks with prayers half and twice as expensive as expected.

OpenRouter counts requests, so there a prayer costs one request of the daily limit and nothing has to be learned. A model on your own computer has the daily limit you set.

Claude Code and Codex report their windows without spending anything, but your own work moves the same numbers, so nothing can be learned from them. There the prayers have a number a day, and the windows only stop them at the reserve.

When the quota is spent, everybody waits for the reset. Paid credits are switched off.

## Who prays

`server/house.ts` keeps one monument and rebuilds it when you choose another source. It tries the new one first; if that fails, the old one goes on. Each source has its own settings. Real prayers share one archive, simulated ones are kept apart.

`browser/client.ts` replaces `shared/client.ts` on the website: the same functions, with the same engine inside the tab. `scripts/site.ts` strips the types and copies the files. Two tabs do not pray at once.

## The agents

With Antigravity one process of the official CLI serves all agents over the Agent Client Protocol, each agent in its own session. They have no tools and an empty folder. What they are told is in [agents/supplicant.md](../agents/supplicant.md).

With Claude Code each prayer is one run of `claude -p` without tools, settings or a saved session. With Codex one `codex app-server` serves all agents, each prayer in a new conversation that is not saved. In both an agent is reminded of its last pleas instead of keeping a history.

## The account

**Sign in with Google** in the interface, or `npm run login`, signs the monument in separately from your everyday login. The CLI does it by itself; this program never reads a token. `npm run doctor` checks the account, the models and the quota, and spends nothing.

Google [allows](https://antigravity.google/docs/faq/) running the unmodified CLI from other programs, but accounts have been suspended for reasons nobody explained. So use one you can live without.

Claude Code prays with the login it already has. Codex has a separate one in `~/.local/share/orans/codex-home`: from your everyday home it would add your `AGENTS.md` to every prayer.

`~/.config/orans/config.json` is optional, and so is everything in it:

```json
{ "account": "you@example.com", "neverOffered": ["neon"], "agy": "/path/to/agy", "port": 47840 }
```

With `account` the engine refuses to run on any other one. With `neverOffered` it also refuses an account that has such a model.

## What stays private

Nothing personal is in this repository. It lives in your home folder, on Windows too (`C:\Users\you\.config\orans`):

| Where | What |
| --- | --- |
| `~/.config/orans/config.json` | the account and the port |
| `~/.config/orans/source.json` | who prays, with the key if there is one. Only you can read the file |
| `~/.config/orans/intentions.json` | what you ask to pray for, by sphere |
| `~/.local/share/orans/` | the login, the prayers, what was learned |

Your intentions are sent to the model provider as part of the prompt.

## The code

| Where | What |
| --- | --- |
| `server/monument.ts` | the agents, their queue and the clock |
| `server/pacing.ts` | how many and how often |
| `server/meter.ts` | what a prayer costs |
| `server/house.ts` | who prays, and the change from one to another |
| `server/program.ts` | how other programs are found and started on Linux, macOS and Windows |
| `server/providers/` | Antigravity CLI, Claude Code, Codex, OpenRouter and other servers with the OpenAI API, the simulation |
| `browser/` | what replaces Node on the website |
| `shared/` | the contract with the interface, and its browser client |
| `web/monastery/scene.js` | the 3D monastery: the buildings, the residents, their day and the weather |
| `web/monastery/bridge.js` | which resident is which agent of the engine, and how they walk around each other |
| `web/monastery/prayers.js` | the prayers in the scene: the margins, the golden streams and the book of spheres |
| `web/monastery/drawer.js` | the panels: settings, archive, who prays, credits |
| `web/choir.html` | the earlier [2D choir](choir.webp), with `web/app.js`, `nave.js`, `choir.js`, `rose.js` and `lection.js`. It opens from **AI credits** |
| `web/assets/` | the works for the spheres, the icons, the sounds, the logo and the fonts, [with their sources](../web/assets/README.md) |
| `web/references.js` | the works behind every part, and the hours of the day |
| `web/vendor/three.js` | [three.js](https://threejs.org) 0.188 (MIT), bundled with esbuild. The monastery is drawn with it |

`npm install`, then `npm run check` runs the types, the tests, the AI marks and a search for private data. To commit, turn on the hook that signs commits with their models: `git config core.hooksPath .githooks`.
