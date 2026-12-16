# Fenhe 《分合》

**A turn-based grand strategy game of the late Han and Three Kingdoms (184–280 CE), designed for an iPhone held sideways.**

> *The empire, long divided, must unite; long united, must divide.* — the opening line of *Romance of the Three Kingdoms*, from which the game takes its name.

**[▶ Play in your browser](https://kezhiwu.github.io/fenhe/)** · [Download](../../releases/latest) · [How it was made (design log)](docs/PROCESS.md) · [中文说明](README.zh-CN.md)

![Fenhe — the main map in Chinese and English](docs/img/hero.webp)

*Fenhe* is a portfolio project, not a commercial release. It is a complete, playable prototype ("greybox"): three historical start dates, the whole of Han China on one map, hundreds of historical figures with their own careers, and a full English mode alongside the original Chinese.

| | |
|---|---|
| **What** | Single-player turn-based grand strategy; a PvE historical fantasy, not a history simulator |
| **Platform** | Web build for an iPhone in landscape (844 × 390 pt); the same code is meant for Mac, Android and Windows |
| **Status** | Playable prototype v1.5: three scenarios, the full map, Chinese and English |
| **Scale** | 242 places · 352 characters · ~130 historical events · 4,508 interface and content strings |
| **Timeline** | Concept from 20 November 2026; built 14–16 December 2026, in seven phases and 18 playable builds |
| **My role** | Game, systems and interface designer and writer; I wrote the requirements and accepted every build |
| **Code** | TypeScript, Preact and SVG, written with an AI coding assistant from my specifications |

---

## Contents

- [Play it](#play-it)
- [The game in one minute](#the-game-in-one-minute)
- [Information design and user experience](#information-design-and-user-experience)
- [My role](#my-role)
- [Status and next steps](#status-and-next-steps)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Run it locally](#run-it-locally)
- [Quality checks](#quality-checks)
- [Repository layout](#repository-layout)
- [Credits and third-party material](#credits-and-third-party-material)
- [Copyright](#copyright)

---

## Play it

![The title screen in Chinese and English](docs/img/title.webp)

- **In the browser, nothing to install:** <https://kezhiwu.github.io/fenhe/>
- **Download:** the latest [Release](../../releases/latest) has `fenhe-play-v1.5.zip`. Unzip it and double-click `index.html`. If portraits or fonts do not appear, `HOW-TO-PLAY.txt` inside explains how to start it from a local web server instead.
- **Language:** the game opens in Chinese if your browser is set to Chinese and in English otherwise. Switch any time under *Settings* (设置) → **中文 / English**; the choice is remembered.
- **Best on:** a phone in landscape, or a desktop browser window about 844 × 390. Mouse hover and touch long-press both open the tooltips.
- **First game:** choose *Tutorial* — Liu Bei in 184, fifteen guided steps.

## The game in one minute

You rule one of the warlords of the late Han. Each turn is one season. You manage commanderies and counties, keep the great clans of your court content, appoint officers, research statecraft, march armies along supply lines, scheme, make peace — and live through the historical events of the age as choices.

- **Three start dates.** 184 (the Yellow Turban Rebellion, you are still a Han official), 190 (the coalition against Dong Zhuo), 200 (the Battle of Guandu). Play on to 280.
- **One map, 242 places.** 104 commanderies, 76 counties, 12 passes, 6 forts and 44 tribal lands, from Liaodong to Jiaozhi, including the Xiongnu, Xianbei, Wuhuan and Nanman.
- **352 historical figures** who are born, take office, change sides, die and are succeeded. Abilities follow a written rubric based on the *Records of the Three Kingdoms* and the fame of each person in the *Romance*.
- **History as skeleton, the *Romance* as branches.** About 130 scripted events — Guandu, the Red Cliffs, the Empty Fort — appear as A/B/C decisions whose odds are shown before you choose ("odds eight in ten").
- **Systems.** Supply lines and field hosts; negotiated peace terms and a threat score; five great clans and fifteen edicts; salt, iron, horses, silk and copper; trade routes; thirteen wonders; 36 technologies over 12 tiers; twelve idea groups; 94 missions.

**Where the design comes from.** The core loop draws on Paradox-style grand strategy — time advancing season by season, many systems running at once — and on the technology tree of the *Civilization* series. Both were localized to the late Han: the **commandery–county system** (郡县制) as the unit of rule, **court factions** (朝堂集团) as the internal politics, and **A/B/C event choices** (甲乙丙) for historical turning points.

## Information design and user experience

The central design problem: a strategy game of this size has hundreds of people, 242 places, eleven resources and a dozen interacting systems, and it has to fit a phone screen held sideways (844 × 390 points). Nothing here is decoration; every rule below came from a specific problem found while playing.

![Nested tooltips](docs/img/tooltip.webp)

**1. One map, many lenses.** The map is the home screen and the only place the world is drawn. Everything else is a lens over it: one drop-down switches map modes (owner, supply, terrain, trade, loyalty…), and all tabs open as a sheet that slides over the map instead of replacing it.

**2. Eleven pages, four doors.** The original bottom bar had eleven buttons. They are now four groups in the lower left, each a single character a Chinese reader understands at a glance — **政 Realm, 军 War, 人 People, 略 Plans** — and a sheet shows only its group's tabs. The four doors map to the four questions a ruler asks: *how is my land, how are my armies, who serves me, where am I going.*

**3. A hierarchy of numbers.** Four primary resources (grain, coin, manpower, prestige) are large in the top bar with their seasonal change; four secondary ones (iron, horses, learning, legitimacy) are small. Engine values are converted at display time into the units of the period — men, bushels of grain, strings of cash — at historical scale (Yuan Shao fields about 100,000 men at Guandu), and never shown with decimals. English uses compact forms (2,660k) where the Chinese uses 万.

**4. Probabilities in words.** Odds are written the way a court adviser would say them — **胜算八成, "odds eight in ten"** — instead of "success rate ≈ 80%". Bad outcomes read "a seven-in-ten chance of…". Players weigh risk faster in words than in percentages, and it keeps the voice of the period.

**5. One tooltip, nested to any depth.** No help text is sprinkled over the screen. Every number, name and button has the same tooltip (hover on desktop, long-press on touch). Inside a tooltip, underlined keywords open the next tooltip, up to three levels, and any level can be pinned. A grain tooltip shows the ledger (what came in, what went out) and links to *population*, *storage* and *relief*; those link onward. About 100 codex entries power this, and the same entries make up the in-game *Annals*.

**6. "Why not" instead of a dead button.** A disabled button always says why ("Prestige 1,400 (now 309)", "Not enough grain in store"). Requirements show ✓ / ✗ line by line.

**7. Two typefaces, one rule.** Brush calligraphy only where history speaks — titles, people, factions, era names, the great map labels, and historical acts such as *Feast the Court*. Everything you read to make a decision is in a calm regular script (AR PL UKai in Chinese; EB Garamond and Cormorant Garamond in English).

**8. The map decides what not to show.** Fog of war hides foreign troops beyond your sight. Labels have levels of detail: provinces at a distance, commanderies closer, counties only near. Faction names are laid along the main axis of their territory and, when several warlords crowd a small region, are rotated, shrunk, moved or finally hidden — never stacked on top of each other.

**9. Events as a page from a chronicle.** A large portrait, a short passage in plain classical-flavoured prose, and two or three options labelled 甲 乙 丙 (A B C), each listing its effects and odds before you choose.

**10. A second language, not a second game.** English is applied at display time over the same engine, so both languages always show the same rules and numbers. Names follow Hanyu Pinyin with conventional exceptions (Lü Bu, Goguryeo); offices use the standard scholarly renderings (Administrator, Inspector, Governor). The English title screen was repainted without the Chinese calligraphy and set in Latin capitals, so the English interface contains no Chinese at all — and the Chinese interface no English.

| | |
|---|---|
| ![Event](docs/img/event-en.webp) | ![Characters](docs/img/people-zh.webp) |
| ![Court](docs/img/court-en.webp) | ![Statecraft](docs/img/tech-en.webp) |

### How the interface got here

![The main screen before and after the redesign](docs/img/before-after.webp)

The first complete interface (v1.4, left) put every system on an eleven-button bar, showed raw engine numbers with decimals, and drew armies as numbered shields. I wanted it to feel like the period and read calmly on a phone, so the redesign went through three rounds of in-game screenshots and my feedback before any of it was merged:

1. **Structure.** Eleven buttons became four doors; the top bar became light paper with a clear primary/secondary split; armies became banners named after their commander; the map was softened so that the interface sits on it rather than fights it.
2. **Type.** My note that "the fonts don't belong together" produced the two-face rule above; the round end-turn button, which "doesn't fit the style", became a square cinnabar seal.
3. **Voice and numbers.** Period units at historical scale, "odds eight in ten", no decimals, plain classical-flavoured prose for about 120 events, and one tooltip system instead of hints scattered over the screen.

## My role

- **Design, systems and writing — led by me.** I set the direction at every step: the genre mix, the era, "official history as the skeleton, the *Romance* as branching events", which system to build next and in what order, the visual style, the name, how factions are named, the tone of the text, and how numbers and odds are worded.
- **AI-assisted coding and gap-checking.** The code was written with an AI coding assistant (Claude, by Anthropic) from my requirements. It also drafted text to my style rules, translated under my terminology decisions, and checked for gaps with tests, simulations and screen-by-screen crawls.
- **Requirements and acceptance — me.** I broke the game into requirements, reviewed every playable build and screenshot set, and accepted changes or sent them back. Nothing that changed the game's direction was merged before I approved it.

The whole process — from the concept I began on 20 November to every request, option, build and decision during the build — is in the [design log](docs/PROCESS.md) ([中文](docs/PROCESS.zh-CN.md)).

## Status and next steps

This is a prototype, and it is honest about it:

- Balance is tuned for an enjoyable single-player game, not for historical accuracy. The computer does not yet use field hosts.
- 126 of the 352 characters have painted portraits; the rest use procedurally drawn ones.
- The brush-calligraphy fonts load from Google Fonts. Offline, titles fall back to the bundled regular script.
- Saves live in the browser's local storage.
- It runs in a browser; it is not yet packaged as an iPhone app.

Next: portraits for the remaining 226 characters; city, goods and unit icons; event illustrations; field hosts for the computer; packaging for iPhone with Capacitor.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** (strict) | One codebase for iPhone now and Mac / Android / Windows later |
| UI | **Preact 11**, hand-written SVG and CSS | Small, fast on phones; the map is SVG, not a game engine |
| Build | **Vite 8**, `vite-plugin-singlefile` | Fast dev server; a build that runs from static files |
| Map | **Natural Earth** coastlines and rivers (public domain), **d3-delaunay** Voronoi cells for 242 places | Real geography, generated territory shapes |
| Sound | **Web Audio API**, everything synthesised live (Karplus–Strong plucked strings, flute, bells, gongs, drums), pentatonic generative music | No audio files to license or download |
| Tests | **Vitest** (76 tests), batch simulations of whole games | Rules and balance verified automatically |
| QA | **Playwright** headless Chromium | Plays through the UI, takes screenshots, finds untranslated text |
| i18n | TypeScript compiler API extraction, hand translation, runtime template matcher | 4,508 strings; English needs no change to the engine |
| Assets | Python, **OpenCV** (face-centred portrait crops), Pillow, fontTools (font subsetting) | Repeatable asset pipeline |
| Packaging (planned) | Capacitor for iPhone; Tauri/Electron for desktop | Same web build inside native shells |

## Architecture

```
src/
  data/      world.ts (commanderies, factions, adjacency), sites.ts / xian.ts (242 places),
             people.ts / people_early.ts (352 characters + rating rubric), scenarios.ts (184 / 190 / 200)
  engine/    pure TypeScript, no DOM: game.ts (turn loop), econ.ts, war.ts, supply.ts, fronts.ts,
             peace.ts, diplo.ts, estates.ts, trade.ts, missions.ts, ideas.ts, life.ts (birth, death,
             succession, ranks), ai.ts, events.ts + history*.ts (~130 historical events), units.ts (display units)
  ui/        Preact components: MapView (SVG map, label layout in realm.ts), Sheets / Systems / Court /
             Trade (the four groups), tip.tsx (nested tooltip system), codex.ts (~100 entries),
             Title.tsx, Tutorial.tsx, audio.ts (synthesis), portrait.ts (procedural portraits)
  i18n/      lang.ts (language setting), tr.ts (runtime translator), dom.ts (applies English to the page),
             en.gen.json (generated catalogue)
i18n/        strings.json (extracted source strings), names.json (romanised names), en/*.txt (translations)
scripts/     batch simulation, balance probes, i18n extraction/build, font subsetting, portrait import
tests/       engine, scenario, war, estates, trade, i18n
```

Design choices worth noting:

- **Deterministic engine.** Seeded randomness; the same seed and the same choices replay the same game. The engine never touches the DOM, which is what makes batch simulation and tests possible.
- **Display layer for units.** The engine works in compact abstract numbers; `units.ts` turns them into men, bushels and cash, and into "odds eight in ten". Changing how a number reads never changes the rules.
- **Translation without forking.** The engine keeps writing its chronicle in Chinese; `tr.ts` translates whole sentences, then templates (with backtracking when placeholders sit side by side), then splits multi-sentence text at bracket-aware sentence boundaries.

## Run it locally

Requirements: **Node.js 22** or newer.

```bash
npm ci
npm run dev                  # development server, open the printed URL
npm run build                # type-check and build to dist/
VITE_LANG=auto npm run build # follow the browser's language (used for the Release and the web version)
VITE_LANG=en npm run build   # always open in English the first time
npm test                     # 76 tests
S=200 N=20 npm run sim       # computer plays every faction: 20 games from 200 CE
```

`dist/index.html` usually runs straight from disk. If a browser blocks the portraits or fonts in neighbouring folders, serve `dist/` over HTTP:

```bash
cd dist && python3 -m http.server 8000
# then open http://localhost:8000
```

Translation workflow: `node scripts/i18n-extract.cjs` (re-extract strings after changing text), `node scripts/i18n-build.cjs --report` (rebuild the catalogue and list anything untranslated).

## Quality checks

- **Unit and rule tests** (76): map connectivity, reproducibility from a seed, legal game state after whole games, sieges, supply, peace terms, clans, trade, the character rating rubric, and English coverage of every source string.
- **Balance by simulation.** After each system change, the computer played every faction for 20–60 games per scenario. Latest check: in 20 computer-only games from 200 CE, Cao Cao ended up the largest power in 18; Xu You defected to him at Guandu in 14, and Wuchao burned in 10. History tends to repeat itself, but not every time.
- **Interface crawls.** A headless browser starts five scenarios, opens every sheet, clicks counties and characters, advances seasons, resolves events, and records any text in the wrong language. The first English crawl found 3,174 leftovers; the final one none.
- **Repository hygiene.** Before publishing, the tree was scanned for keys, tokens, account details and private files; the public history was started fresh.

## Repository layout

| Path | What |
|---|---|
| `src/` | Game source (see [Architecture](#architecture)) |
| `public/portraits/` | Character portraits (126 painted so far; others are drawn procedurally) |
| `public/fonts/`, `public/ui/` | Bundled fonts and the title background |
| `i18n/` | Source strings, romanised names and English translations |
| `scripts/`, `tests/` | Tooling and tests |
| `docs/` | Design log ([English](docs/PROCESS.md), [中文](docs/PROCESS.zh-CN.md)), version-by-version developer notes in Chinese ([DEVNOTES](docs/DEVNOTES.zh-CN.md)), images |

## Credits and third-party material

- **Map data:** [Natural Earth](https://www.naturalearthdata.com/) — public domain.
- **Fonts:** AR PL UKai (Arphic Public License, notice in `public/fonts/ARPHICPL.txt`); EB Garamond and Cormorant Garamond (SIL Open Font License 1.1, notices in `public/fonts/en/`); Ma Shan Zheng, Zhi Mang Xing and Noto Serif SC are loaded from Google Fonts (SIL Open Font License 1.1).
- **Portraits and title art:** generated by Kezhi Wu with AI image tools from prompts written for this project; the title background was retouched for the English edition.
- **Sound and music:** synthesised in code; no recordings.
- **Libraries:** Preact, d3-delaunay, Vite, Vitest, Playwright, pinyin-pro (build-time romanisation), each under its own licence.
- **Historical sources:** Chen Shou, *Records of the Three Kingdoms*; Luo Guanzhong, *Romance of the Three Kingdoms* (both public domain). The game is an original work; it does not use the names, art or content of other Three Kingdoms games.

## Copyright

© 2026 Kezhi Wu. **All rights reserved.**

This repository is public so that admissions committees and interviewers can read the code and play the game. No licence is granted: you may view the source and run the game for evaluation, but you may not copy, modify, redistribute or use it in other works without written permission. Third-party material listed above remains under its own licence.
