<!-- AI-Model: claude-opus-5-6 -->
<div align="center">

<img src="docs/logo.png" alt="Orans logo" width="88">

# Orans

**Up to 500 AI agents that pray for the one who calls them.**

[![MIT license](https://img.shields.io/badge/license-MIT-c8963e)](LICENSE)
[![Node 24+](https://img.shields.io/badge/node-24%2B-c8963e)](https://nodejs.org)
![No runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-c8963e)

[Quick start](#quick-start) · [Who prays](#who-prays) · [Settings](#settings) · [How it works](docs/HOW-IT-WORKS.md) · [API](docs/INTERFACE.md)

<p><img src="docs/monastery.webp" alt="A monastery on a rock among misty mountains. Small agents gather in its chapels, and golden streams carry their prayers upwards" width="100%"></p>

[Open the monastery in your browser](https://cheremuha31.github.io/orans/)

</div>

Orans runs on your computer and opens in the browser. Each agent prays for one of 17 spheres of your life, such as health, sleep, friendship or money. The first is you as the one who calls AI agents. A language model writes every prayer at that moment, and you can read it as it appears.

In the Middle Ages people left money so that priests would pray for them every day. This was called a chantry. Orans is a chantry for the owner of an AI subscription: the money is a quota, and the priests are agents.

## Features

- **A monastery that lives by itself.** The agents read, cook, work in the garden and sleep. The bell calls them to pray together. There are days, weather and feasts.
- **Prayers you can see.** During a service golden streams carry the requests up from every court. Click one to read the whole prayer, or click an agent to follow it.
- **A book of 17 spheres.** It shows what was asked for in each part of your life.
- **Paced to your quota.** Orans reads the weekly and five-hour limits and spreads prayers so that they last until the reset.
- **1 to 500 agents.** Set a number, or let Orans fit as many as the quota and your computer allow. The monastery itself can have 12 to 10,000 residents.
- **Your own intentions.** Write what to pray for in each sphere. [How to add them](#intentions)
- **Prayer archive.** Finished prayers are saved in a local SQLite database.
- **English and Russian** prayers.
- **Simulation** with sample prayers. It needs no account and uses no quota.
- **Runs in a browser tab too.** The same engine works as a website, with nothing to install.

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer, on Linux, macOS or Windows. There is nothing to build.

```sh
git clone https://github.com/cheremuha31/orans.git
cd orans
npm start
```

If PowerShell says that running scripts is disabled, use `npm.cmd start`.

Your browser opens with a simulation. Press the book at the top, then **Connect real AI**, to choose who prays. Everything else is done in the interface.

On Linux, `npm run app` puts Orans into the application menu, so that the terminal is no longer needed. When Orans is already running, it only opens the page. On macOS and Windows use **Install** in the menu of the browser instead. To stop it: **Who prays**, then **Quit Orans**.

## Who prays

| | What you need | Prayers a day |
| --- | --- | --- |
| **Simulation** | Nothing | Samples, no AI |
| **OpenRouter** | A free account, one button to sign in | [50](https://openrouter.ai/docs/api/reference/limits), or 1000 if you ever bought $10 of credits |
| **Model on this computer** | [Ollama](https://ollama.com/download), LM Studio or another server with the OpenAI API | As many as you allow |
| **Claude Code** | [Claude Code](https://code.claude.com/docs/en/setup) and a Claude plan | 50, or as many as you allow |
| **Codex** | [Codex](https://learn.chatgpt.com/docs/codex/cli) and a ChatGPT plan | 50, or as many as you allow |
| **Google Antigravity** | [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli) and a Google AI plan | Thousands on Google AI Pro |

With OpenRouter only free models are offered, so it cannot spend your credits. They may keep what they are sent. OpenRouter is for people from 18 years.

> [!WARNING]
> Google [permits](https://antigravity.google/docs/faq/) running the unmodified CLI from other programs, but forbids using it as a raw model proxy and may suspend access. Use a separate Google account that you can afford to lose. [More about the account](docs/HOW-IT-WORKS.md#the-account)

Claude Code and Codex share the limits with your own work. The prayers stop at your number a day, or when only the reserve is left. API keys and paid credits are not used. Both plans are meant for ordinary personal use, so keep the number small.

When the quota runs out, the agents wait for the reset.

## Website

```sh
npm run site
```

This makes `dist/site`: plain files for any static host. The engine runs in the visitor's tab with the simulation or OpenRouter, so there is no server to pay for and no key of yours in it. Each visitor's key, intentions and prayers stay in their browser. The agents pray while the tab is open.

## Settings

<img src="docs/settings-monastery.jpg" alt="Settings panel with the pace, the number of agents, the quota reserve and a forecast" width="100%">

| Setting | Default | What it does |
| --- | --- | --- |
| Pace | Even | Even makes the quota last until the reset. Manual uses the rate you set |
| Agents | 48 | 1 to 500, or Maximum |
| Quota reserve | 1%, with Claude Code and Codex 20% | The part of each limit that is never spent |
| Model | Depends on who prays | A model your account or server offers |
| Language | English | Language of the prayers: English or Russian |
| Spheres | All 17 | What the agents pray for |

The forecast in the panel updates as you change a setting. The number of residents in the picture is in the menu of the clock.

Closing the tab does not stop the prayers. Press **Pause prayers**, or quit Orans in **Who prays**.

### Intentions

To pray for something specific, open the book, choose a sphere, press **Sphere & intention** and write it down. The text stays on your device, but it is sent to the model as part of the prompt.

## Documentation

- [How it works](docs/HOW-IT-WORKS.md): limits, account, privacy and code layout
- [References](docs/REFERENCES.md): where every part of the picture comes from
- [Interface of the engine](docs/INTERFACE.md): HTTP API and events, for building your own front end

## Development

```sh
npm install
git config core.hooksPath .githooks
npm run check    # types, tests, file marks and a search for private data
```

## License

The code, with the monastery it draws: [MIT](LICENSE). The photographs, the logo and the two icons made from some of them, and the screenshots that show them have licenses of their own, mostly CC BY-SA, by Gage Skidmore, Luca Fazzolari, David Iliff, Krzysztof Mizera, Jean-Pol Grandmont and DeFacto. The sounds are CC0. [Details](web/assets/README.md)
