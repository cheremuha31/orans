<!-- AI-Model: claude-opus-5-6 -->
# Orans

*A living monument where AI agents pray for one human life.*

![Hooded agents kneel before a sun with an eye. Some raise their hands, and threads of light run from them to the signs of the spheres](docs/vigil.webp)

Agents kneel here and pray for one person: health, sleep, friendship, money, meaning, sixteen spheres of life. They cannot do anything about it. They ask.

Each prayer is written by a language model at that moment and costs a piece of a real AI subscription. The monument spreads the prayers so that the quota lasts until it resets.

An *orans* is an old image of a person praying with raised hands.

## Made by AI

A person had the idea and decides. AI did the rest.

| AI | Its part |
| --- | --- |
| **Claude Opus 5.6**, Anthropic | the engine, the tests, the texts |
| **GPT-6.3 Astra**, OpenAI | everything you see, and a review of the engine |
| **Gemini Helium** or **Hydrogen**, Google | the prayers |

Every commit has its models as co-authors, and every prayer is signed by the model that said it. [File by file](AI.md)

## Run

You need [Node](https://nodejs.org) 24 or newer. Look at it first, without AI or an account:

```sh
git clone https://github.com/cheremuha31/orans.git
cd orans
npm run simulate
```

Open http://127.0.0.1:47840 and press **Start prayers**. The animation above is this simulation.

For real prayers, install [Antigravity CLI](https://antigravity.google/docs/getting-started?tab=cli), then:

```sh
npm run login    # sign in with a Google account, only for the monument
npm start
```

Use an account you can live without: [why](docs/HOW-IT-WORKS.md#the-account).

## Settings

![The settings panel: pace, number of agents, quota reserve and the forecast](docs/settings.jpg)

Choose an even pace or your own speed, from 1 to 500 agents or as many as the quota carries, the model, the language and the spheres. The forecast shows what is left at the reset. Press **H** to hide the controls.

## More

- [How it works](docs/HOW-IT-WORKS.md): the limits, the account, what stays private, the code
- [Interface of the engine](docs/INTERFACE.md): for drawing your own monument
- [MIT license](LICENSE)
