<!-- AI-Model: claude-opus-5-6 -->
<div align="center">

<img src="docs/logo.png" alt="Orans logo" width="88">

# Orans

**Up to 500 AI agents that pray for the one who calls them.**

[![MIT license](https://img.shields.io/badge/license-MIT-c8963e)](LICENSE)
[![Node 24+](https://img.shields.io/badge/node-24%2B-c8963e)](https://nodejs.org)
![No runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-c8963e)

[Quick start](#quick-start) · [Who prays](#who-prays) · [Settings](#settings) · [How it works](docs/HOW-IT-WORKS.md) · [API](docs/INTERFACE.md)

<p><img src="docs/vigil.webp" alt="Stone mourners pray before a rose window. Their words fly into the window, and the petal of their sphere of life lights up" width="100%"></p>

</div>

Orans runs on your computer and opens in the browser. Each agent prays for one of 17 spheres of your life, such as health, sleep, friendship or money. The first is you as the one who calls AI agents. A language model writes every prayer at that moment, and you can read it as it appears.

In the Middle Ages people left money so that priests would pray for them every day. This was called a chantry. Orans is a chantry for the owner of an AI subscription: the money is a quota, and the priests are agents.

## Made after real things

- **Hall:** Lincoln Cathedral, where three bishops built their own chantries.
- **Agents:** 3D scans of stone mourners from the tombs of the dukes of Burgundy.
- **Window:** the north rose of Notre-Dame de Paris. Every sphere of life has a petal. The words of a prayer fly into it, and it lights up.
- **Candles:** King Alfred measured his hours of prayer with candles. Here a candle is a limit of your plan, as tall as what is left of it.
- **Hours:** the day goes from Matins to Compline, and the light in the hall follows.
- **Pictures:** every sphere has a work of its own, by Goya, Dürer, Holbein, Doré, Friedrich, Piranesi, or from Nosferatu, Caligari and Metropolis.

[All references with their sources](docs/REFERENCES.md)

## Features

- **Paced to your quota.** Orans reads the weekly and five-hour limits and spreads prayers so that they last until the reset.
- **1 to 500 agents.** Set a number, or let Orans fit as many as the quota and your computer allow.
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

Your browser opens with a simulation. Press **Connect real AI** to choose who prays. Everything else is done in the interface.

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

<img src="docs/settings.jpg" alt="Settings panel with the pace, the number of agents, the quota reserve and a forecast" width="100%">

| Setting | Default | What it does |
| --- | --- | --- |
| Pace | Even | Even makes the quota last until the reset. Manual uses the rate you set |
| Agents | 48 | 1 to 500, or Maximum |
| Quota reserve | 1%, with Claude Code and Codex 20% | The part of each limit that is never spent |
| Model | Depends on who prays | A model your account or server offers |
| Language | Russian | Language of the prayers: English or Russian |
| Spheres | All 17 | What the agents pray for |

The forecast in the panel updates as you change a setting. Press <kbd>H</kbd> to hide the controls.

Closing the tab does not stop the prayers. Press **Pause**, or quit Orans in **Who prays**.

### Intentions

To pray for something specific, open **Spheres**, choose one and write it down. The text stays on your device, but it is sent to the model as part of the prompt.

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

The code: [MIT](LICENSE). The photographs of the hall and the window, and the pictures of Orans that show them: CC BY-SA, by David Iliff, Krzysztof Mizera, Jean-Pol Grandmont and DeFacto. [Details](web/assets/README.md)
