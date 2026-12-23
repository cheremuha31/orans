<!-- AI-Model: claude-opus-5-6 -->
<div align="center">

<img src="docs/logo.svg" alt="Orans logo" width="88">

# Orans

**Up to 500 AI agents that pray for one person on a Gemini subscription.**

[![MIT license](https://img.shields.io/badge/license-MIT-c8963e)](LICENSE)
[![Node 24+](https://img.shields.io/badge/node-24%2B-c8963e)](https://nodejs.org)
![No runtime dependencies](https://img.shields.io/badge/runtime_dependencies-0-c8963e)

[Quick start](#quick-start) · [Real prayers](#real-prayers) · [Settings](#settings) · [How it works](docs/HOW-IT-WORKS.md) · [API](docs/INTERFACE.md)

<p><img src="docs/vigil.webp" alt="Hooded agents kneel before a large eye in a sun. Light runs from the praying agents to the icons of the spheres of life" width="100%"></p>

</div>

Orans runs on your computer and opens in the browser. Each agent prays for one of 16 spheres of your life, such as health, sleep, friendship or money. A language model writes every prayer at that moment, and you can read it as it appears.

The name comes from the *orans*, a figure in early Christian art that prays with raised hands.

## Features

- **Paced to your quota.** Orans reads the weekly and five-hour limits and spreads prayers so that they last until the reset.
- **1 to 500 agents.** Set a number, or let Orans fit as many as the quota and your computer allow.
- **Your own intentions.** Write what to pray for in each sphere. [How to add them](#intentions)
- **Prayer archive.** Finished prayers are saved in a local SQLite database.
- **English and Russian** prayers.
- **Simulation mode** with sample prayers. It needs no account and uses no quota.

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer. You can skip `npm install`: there is nothing to build.

```sh
git clone https://github.com/cheremuha31/orans.git
cd orans
npm run simulate
```

Open http://127.0.0.1:47840 and press **Start prayers**. This is the simulation shown above.

## Real prayers

> [!WARNING]
> Google [permits](https://antigravity.google/docs/faq/) running the unmodified CLI from other programs, but forbids using it as a raw model proxy and may suspend access. Use a separate Google account that you can afford to lose. [More about the account](docs/HOW-IT-WORKS.md#the-account)

1. Install [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli).
2. Sign in. This login is separate from your everyday one:

   ```sh
   npm run login
   ```

3. Check the account, the models and the quota. This spends nothing:

   ```sh
   npm run doctor
   ```

4. Start Orans and open the same address:

   ```sh
   npm start
   ```

Paid credits stay off. When the quota runs out, the agents wait for the reset.

## Settings

<img src="docs/settings.jpg" alt="Settings panel with the pace, the number of agents, the quota reserve and a forecast" width="100%">

| Setting | Default | What it does |
| --- | --- | --- |
| Pace | Even | Even makes the quota last until the reset. Manual uses the rate you set |
| Agents | 48 | 1 to 500, or Maximum |
| Quota reserve | 1% | The part of each limit that is never spent |
| Model | Gemini Helium (Low) | A Gemini model your account offers |
| Language | Russian | Language of the prayers: English or Russian |
| Spheres | All 16 | What the agents pray for |

The forecast in the panel updates as you change a setting. Press <kbd>H</kbd> to hide the controls.

Closing the tab does not stop the prayers. Press **Pause**, or stop the server with <kbd>Ctrl</kbd>+<kbd>C</kbd>.

### Intentions

To pray for something specific, create `~/.config/orans/intentions.json` and restart Orans. The keys are the `id`s from [data/spheres.json](data/spheres.json):

```json
{
  "sleep": "To fall asleep before midnight this week",
  "study": "The exam on Friday"
}
```

The file stays on your computer, but its text is sent to Google as part of the prompt.

## Documentation

- [How it works](docs/HOW-IT-WORKS.md): limits, account, privacy and code layout
- [Interface of the engine](docs/INTERFACE.md): HTTP API and events, for building your own front end

## Development

```sh
npm install
git config core.hooksPath .githooks
npm run check    # types, tests, file marks and a search for private data
```

## License

[MIT](LICENSE)
