<!-- AI-Model: claude-opus-5-6 -->
# Orans

A monument where AI agents pray for every sphere of one human's life: health, sleep, friendship, money, meaning. They cannot do anything about it. They ask.

The prayers are real in the only way they can be: each one is written by a language model at that moment and costs a piece of a real subscription. The engine spreads them so that the quota lasts exactly until its reset. (An *orans* is an old image of a person praying with raised hands.)

**This project is made by AI, and says where and which one: [AI.md](AI.md).**

## Run

Needs Node 24 or newer. There is nothing to install for running it, `npm install` is for development.

    npm run simulate     no AI, no account: canned samples, to have a look
    npm start            real prayers, http://127.0.0.1:47840

Real prayers need [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli) and a Google account:

    npm run login        signs the monument in, separately from your everyday login
    npm run doctor       checks the account, the models and the quota, spends nothing

## Settings

- **Pace.** *Even*: the speed follows the quota, so it lasts until its reset. *Manual*: you choose how often an agent prays, and see when the quota would end.
- **Agents.** From 1 to 500, or *max*: as many as the quota and the computer can carry at this pace.
- **Reserve, model, language, spheres.** See [docs/INTERFACE.md](docs/INTERFACE.md).

## How the limits are kept

The CLI reports what is left in the weekly and the five-hour window. Each window allows its rest divided by the time to its reset, and the stricter one sets the speed. What a prayer costs is learned from real use: tokens weighted by their API price, compared with how the reported numbers move. The plan is made again after every prayer, so a wrong guess corrects itself. `test/pacing.test.ts` lives through whole weeks with prayers half and twice as expensive as expected.

When the quota is spent, everybody waits for the reset. Paid credits are switched off.

## How the agents run

One process of the official CLI serves all agents over the Agent Client Protocol, each agent in its own session. They have no tools and an empty folder. The CLI signs in by itself; this program never reads a token. Google [allows](https://antigravity.google/docs/faq/) running the unmodified CLI from other programs, but accounts have been suspended for reasons nobody explained, so use one you can live without.

## Private

Nothing personal is in this repository. Outside of it:

    ~/.config/orans/config.json       which account must pray, and more, all optional
    ~/.config/orans/intentions.json   what you ask to pray for, by sphere
    ~/.local/share/orans/             the login, the prayers, what was learned

```json
{ "account": "you@example.com", "neverOffered": ["neon"], "agy": "/path/to/agy", "port": 47840 }
```

With `account` the engine refuses to run on any other one. With `neverOffered` it also refuses an account that has such a model. Your intentions are sent to the model provider as part of the prompt.

## Code

    server/monument.ts     the agents, their queue and the clock
    server/pacing.ts       how many and how often
    server/meter.ts        what a prayer costs
    server/providers/      Antigravity CLI, and the simulation
    shared/                the contract with the interface, and its browser client
    agents/supplicant.md   what the agents are told
    npm run check          types, tests, AI marks and a search for private data
