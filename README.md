# TakeGrain

**English** · [Tiếng Việt](README.vi.md)

A local video studio for you and your AI assistant. Start from an idea, find a style, borrow single techniques from finished films, and copy a ready prompt into the AI you already use. It also helps you plan channels, check a posting schedule and read results.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/films-still.webp">
  <img src="docs/images/films.webp" width="1200" alt="Moments from POP. and BLOOM.: a toy robot, a ball on a track, a smiling flower and a wall of coloured pegs">
</picture>

Two 35-second sample films, **POP.** and **BLOOM.**, come with their full scene code, music and recipes.

![TakeGrain, Explore page: start from an idea, a mood or a subject](docs/images/explore.png)

## Start

You need [Node.js 22 or newer](https://nodejs.org/). There is nothing else to install and no API key to add.

```sh
git clone https://github.com/wblekhoa/takegrain.git
cd takegrain
npm start
```

No Git? Choose **Code**, then **Download ZIP**, and run `npm start` in the unzipped folder.
The app opens in your browser and runs only on your computer. The interface is in English; choose **VI** at the bottom of the sidebar for Vietnamese. Some longer guides are in Vietnamese only.

Next time, run `npm start` again or double-click `TakeGrain.command` (macOS) or `TakeGrain.cmd` (Windows). Only macOS has been tested so far; if something breaks on Windows or Linux, please [open an issue](https://github.com/wblekhoa/takegrain/issues).

## Try this first

1. In **Explore**, type an idea such as "a cozy coffee shop" or pick a mood.
2. Open **Styles**, find BLOOM. and choose **Use as a template**.
3. Change one ingredient, then choose **Copy for AI** and paste it into your assistant.

## Start with an AI assistant

Open this folder in an AI tool that can read files and run commands, then paste:

> Read README.md and docs/AI.md. Check Node and run `node ph.mjs doctor --check`. Tell me where my data folder is. If there is none, create it with the two sample films and open TakeGrain. If there is one, keep it and use it. Show me how to view POP. and BLOOM., then mix the camera of POP. with the material of BLOOM. for a 35-second vertical video about a coffee shop. Show me the prompt and a 3-second test plan first. Do not install tools, spend money or post anything.

## Useful commands

| I want to | Command |
|---|---|
| Check my setup without changing anything | `node ph.mjs doctor --check` |
| Start with an empty library | `node ph.mjs init --empty` |
| List my projects | `node ph.mjs list --summary` |
| Get style ideas for a brief | `node ph.mjs style suggest "a cozy coffee shop"` |
| Search techniques and tools | `node ph.mjs find "Three.js"` |
| Mix two films | `node ph.mjs style mix "Coffee shop" POP.=Camera "BLOOM.=Material"` |
| Create a new project | `node ph.mjs new morning "Morning coffee"` |
| Get newer styles from public GitHub sources | `node ph.mjs sources sync` |

## Your data

Your projects live in `~/TakeGrain/Data`, outside this folder, so updating the app does not touch them. If you already have a `Production House` folder, the app keeps using it. Use `node ph.mjs use "/full/path/to/a-new-folder"` to choose another place. Keep personal files out of this repository.

To update, run `git pull --ff-only` and restart the app.

## What is included

- Two sample films, 59 style references, more than 1,900 techniques and 21 tool and method notes. Many entries are a name, a short note and a link; the full work stays at its source.
- Channel planning with CSV import. YouTube and Buffer connections are optional, and you connect your own accounts.
- **References**, **Showcase** and **Sound** start empty. Your own material goes there.

Rendering new 3D scenes needs extra tools; see [the AI guide](docs/AI.md). Saving a recipe from a finished video needs FFmpeg.

## More

- [Work with an AI assistant](docs/AI.md)
- [Channels, schedule and results](docs/COMMUNICATIONS.md) (Vietnamese)
- [Full guide](README.vi.md) (Vietnamese)
- Contributors: run `npm test` and `npm run privacy` before you share a change. `npm run test:ui` also needs Chrome and Playwright.

## Rights and credits

[MIT](LICENSE) © 2026 Lê Khoa. Material from other sources keeps its own terms; see [third-party sources and terms](docs/THIRD-PARTY.md).
