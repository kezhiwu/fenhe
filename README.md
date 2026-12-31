# Fenhe 《分合》

**A grand strategy game of the late Han and Three Kingdoms (184–280 CE), played on a day-by-day calendar and designed for an iPhone held sideways.**

> *The empire, long divided, must unite; long united, must divide.*
> The opening line of *Romance of the Three Kingdoms*, from which the game takes its name.

**[▶ Play in your browser](https://kezhiwu.github.io/fenhe/)** · [Short introduction (3 minutes)](https://kezhiwu.github.io/#fenhe) · [Download](https://github.com/kezhiwu/fenhe/archive/refs/heads/gh-pages.zip) · [Design log: how it was made](docs/PROCESS.md) · [中文说明](README.zh-CN.md)

![The main map in Chinese and in English](docs/img/hero.webp)

*Fenhe* is a portfolio project, not a commercial release. It is a complete, playable prototype: three historical start dates, one map that runs from the Atlantic to Japan, 82 playable realms with a mission tree each, several hundred historical figures with painted portraits, and a full English version beside the original Chinese.

| | |
|---|---|
| **What** | Single-player grand strategy; a historical fantasy played against the computer, not a history simulator |
| **Platform** | Web build, laid out first for a phone in landscape; a tablet or a computer shows more of the same page. The same code is meant for iPhone, Mac, Android and Windows |
| **Status** | Playable prototype v3.8: three scenarios, start to finish, and a tutorial of thirteen lessons, in Chinese and English |
| **Scale** | 525 places · 82 playable realms · 82 mission trees with 3,769 missions · 760 named characters · 614 scripted events · 15,023 interface and content strings |
| **Timeline** | Concept from 20 November 2026; built 14–16, 21–25 and 29–31 December 2026, in twenty-three phases and more than 40 playable builds |
| **My role** | Designer of the game, its systems and its interface, and lead on the writing; I wrote the requirements and accepted every build |
| **Code** | TypeScript, Preact, SVG and Canvas, written with an AI coding assistant from my specifications |

---

## Contents

- [Play it](#play-it)
- [My role](#my-role)
- [The game in one minute](#the-game-in-one-minute)
- [Information design and user experience](#information-design-and-user-experience)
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

![The title screen in Chinese and in English](docs/img/title.webp)

- **In the browser, nothing to install:** <https://kezhiwu.github.io/fenhe/>
- **Download:** [the current build as a zip](https://github.com/kezhiwu/fenhe/archive/refs/heads/gh-pages.zip) (about 135 MB). Unzip it and double-click `index.html`. If portraits or fonts do not appear, `HOW-TO-PLAY.txt` inside explains how to start it from a local web server instead.
- **Language:** the game opens in English. The first line of *Settings* switches the whole interface between **中文 and English**, and so does the menu inside a campaign, which then returns to the same day. The choice is remembered. [This link](https://kezhiwu.github.io/fenhe/?lang=zh) opens it in Chinese.
- **Screen:** a phone in landscape, a tablet, or any desktop browser window. The layout follows the size of the screen. Mouse hover and touch long-press both open the tooltips.

**New to the game?** Choose *Tutorial* on the title screen. Thirteen short lessons go through every page, hands-on: a red frame marks the place to click, and the lesson moves on once the action is done. The first six, about half an hour in all, are enough for a first campaign.

**A first campaign in five steps**

1. *New Campaign* → *The Battle of Guandu* (year 200) → *Cao Cao* → difficulty *At Ease* → *Begin*. The first time *New Campaign* is chosen, the game offers the tutorial; *Start a campaign* goes straight on.
2. Press **Advance** or the space bar to let the days run. Keys `1`–`4` run the calendar at one of four speeds, and `N` runs to the next event. Orders can also be given while the calendar is paused.
3. The calendar stops when there is a decision to make: an event, a council before a battle, the result of a battle.
4. Open **Aims** at the left edge to see the mission tree. A mission with a green frame is ready.
5. Hover over (or hold a finger on) any number, name or button for an explanation. Underlined words inside it open the next one.

## My role

- **Design and systems, led by me.** I set the direction at every step: the mix of genres, the era, "official history as the skeleton, the *Romance* as branching events", which system to build next and in what order, the change from turns to a calendar, the visual style, the name, how realms are named, and how numbers and odds are worded.
- **Text, led by me.** I set the rules for the writing, rejected drafts that read as colloquial or machine-written, and approved the sample that the rest of the text then followed. The assistant drafted and translated under those rules.
- **Art, produced by me.** Portraits, cities, event scenes, landscapes and troops were generated by me with AI image tools, from prompts written for this project, and sent back for the build.
- **AI-assisted coding and gap-checking.** The code was written with an AI coding assistant (Claude, by Anthropic) from my requirements. The assistant also researched sources, and looked for gaps with tests, simulations and screen-by-screen checks.
- **Requirements and acceptance, mine.** I broke the game into requirements, reviewed playable builds and screenshot sets, and accepted changes or sent them back. Nothing that changed the direction of the game was merged before I approved it.

The whole process, from the concept I began on 20 November through each request, option, build and decision, is in the [design log](docs/PROCESS.md) ([中文](docs/PROCESS.zh-CN.md)).

## The game in one minute

The player rules one realm: a warlord of the late Han, or one of 57 peoples and states beyond its borders, from Goguryeo and the Xiongnu to the Kushans, Parthia and Rome. The work is to govern commanderies and counties, keep the great clans of the court content, appoint officers, raise and marry off children, research statecraft, march armies along supply lines, choose how the large battles are fought, negotiate treaties, hold vassals together, and decide the turning points of the age.

![The whole map at one scale, from Rome to Japan](docs/img/world-en.webp)

- **Three start dates.** 184 (the Yellow Turban Rebellion), 190 (the coalition against Dong Zhuo) and 200 (the Battle of Guandu). A campaign runs to 280 at the latest and can end earlier. At the end, court historians give the ruler a posthumous name and a verdict based on the decisions of that campaign.
- **One map without edges.** 525 places, 281 of them outside Han China, drawn at one scale. The map scrolls east and west without end.
- **82 playable realms.** 25 powers of Han China across the three starts, and 57 frontier and overseas realms with their own titles, offices, troops, places and stories.
- **One mission tree for each realm.** Between 31 and 131 missions, divided into volumes, with exclusive branches, crises, hidden missions and explicit endings. Rewards are mainly permanent claims and permanent modifiers.
- **760 named characters** who are born, take office, marry, change sides, swear brotherhood, fall out, die and are succeeded. Abilities (1–20) follow a written rubric, and a test checks them one by one: up to 20 for a person with a biography in an official history, 18 for one mentioned only in passing (19 if prominent in the *Romance*), and 17 for one invented by the *Romance*.
- **History as the skeleton, the *Romance* as branches.** 614 scripted events (Guandu, the Three Visits, the Red Cliffs, the Empty Fort and others) appear as A/B/C decisions whose effects and odds are shown before the choice. Events open possibilities and do not hand out provinces: Liu Bei receives a claim to the west only if the conditions are met, and still has to take the land.
- **Battles with a council.** Before a major battle the officers meet: seven ways to attack and six to defend, each with its conditions, its odds and the scouts' estimate of the enemy's answer. Afterward the account of the battle is played as a moving scene.
- **Wars with a stated aim.** A war is declared with a cause and a goal, such as holding one commandery or taking a capital. Land taken in the fighting is only occupied: it pays a fifth of its taxes and raises no troops. The treaty then names, place by place, what changes hands, and the rest goes back. New land has to be entered in the household registers before it pays in full, and a realm that takes more than its officials can handle loses support everywhere.
- **Neighbors, rivals and vassals.** Agents build networks in other realms, which reveal troops, fabricate claims and stir up unrest; an agent can be a named character, who may then be caught. Up to three realms can be named as rivals. Every vassal has a measure of disaffection and one of four grades of tribute. A content one can be absorbed over several years. A disaffected one keeps its troops at home, may accept the secret support of a foreign power, and may revolt together with others.
- **A late game that stays open.** A realm that conquers too fast meets a coalition of its neighbors. One that grows too large comes under strain from within: border commanderies withhold taxes, generals break away, and distant cities can be granted as fiefs to ease it. From 206 on, a great upheaval every twelve to sixteen years makes each realm choose a side, and borders move.
- **Cities that can be entered.** Each place is a painted, moving scene with walls, fields, workshops, travelers, weather and nightfall, in which plots are improved and buildings raised.
- **Other systems.** Supply lines; proposals from advisers; five great clans and sixteen edicts; salt, iron, horses, silk and copper; trade routes; thirteen wonders; 36 technologies in 12 tiers; twelve idea groups; twelve great state works; three difficulty levels.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/img/battle-still-en.webp">
  <img alt="The account of a battle played as a scene: fire arrows are loosed at a besieged city after dark" src="docs/img/battle-en.webp">
</picture>

*The account of a battle, played as a scene: a fire attack on a besieged city after dark.*

**Where the design comes from.** The core loop draws on Paradox-style grand strategy (time that moves forward with accounts settled month by month and season by season, and many systems running at once) and on the technology tree of the *Civilization* series. Both were localized to the late Han: the **commandery–county system** (郡县制) as the unit of rule, **court factions** (朝堂集团) as internal politics, and **A/B/C event choices** (甲乙丙) for historical turning points. Several later systems take up ideas from *Europa Universalis IV*: coalitions, war goals and occupied land, spy networks, rivals, disaffected vassals, and grouped map modes. Each was adapted to this game. The player is warned who would join a coalition before the act, and a coalition can be taken apart one member at a time. A spy network can be run by an officer of the realm, who may be caught. The absorption of a vassal comes to a halt when the relationship turns bad. The numbers behind a map mode are written on the map itself, so that it can be read on a phone.

## Information design and user experience

The central problem: a strategy game of this size has hundreds of people, 525 places, eight resources and more than a dozen connected systems, and all of it has to fit a phone screen held sideways (844 × 390 points). Each rule below came from a specific problem found while playing.

### Structure: where things are

**1. One map, twenty questions.** The map is the home screen and the only place where the world is drawn. One drop-down switches between twenty map modes in four groups: territory (such as control, vassals, terrain), diplomacy (favor, wariness, strength), home affairs (support, taxes, surplus grain, administrators) and war (defenses, recruitment, supply, intelligence). The number behind each color is written under the cities. Pointing at a place, or holding a finger on it, lists what that mode is about: in the mode *Support*, everything that raises or lowers it there. The four modes of diplomacy can be seen from the position of any realm. The colors were checked under simulated color blindness, and the worst grade is also striped, so that nothing depends on red and green alone. Pages open as sheets that slide over the map and do not replace it, and seven of them have a button that shows the same subject on the map.

![Four of the twenty map modes: control, support, taxes and administrators](docs/img/modes-en.webp)

**2. Thirteen pages behind five doors.** The first interface had a bar of eleven buttons. The pages are now grouped behind five buttons at the left edge, each named with a single character in Chinese: **志 Aims, 政 Realm, 军 War, 人 People, 略 Plans**. They match the questions a ruler asks: where the realm is going, how the land is doing, how the armies are doing, who serves, and which policies to pursue. A sheet shows only the tabs of its own group, so a new page usually leaves the main screen unchanged.

**3. The map decides what to leave out.** Fog of war hides foreign troops beyond sight. Labels have levels of detail: provinces at a distance, commanderies closer, counties only near. The name of a realm is laid along the main axis of its territory; where several warlords share a small area, names are rotated, reduced, moved or finally hidden, and never overlap.

**4. The layout follows the screen.** Until version 3.3 the whole interface was drawn on a fixed stage of 844 × 390 points and scaled to fit the window. On a phone with a camera cutout everything shrank by another tenth, and between 7% and 52% of the text on a page was smaller than 11 points. The stage now takes the size of the screen. A phone shows the page at full size, with less on it at once; a tablet or a computer enlarges it a little and shows more. The map runs behind the cutout, while text and buttons stay inside the safe area. No text is smaller than 11 points (10 on an iPhone SE, the smallest screen it is laid out for), the buttons used most are at least 34 points high, and content comes before explanation, which stays folded until it is opened.

![The same page on a phone, a tablet and a computer, at one scale](docs/img/screens-en.webp)

### Reading: numbers, odds and words

**5. A hierarchy of numbers.** Four primary resources (grain, coin, manpower, prestige) are large in the top bar and show their monthly change; four secondary ones (iron, horses, learning, legitimacy) are small. Engine values are converted at display time into the units of the period, such as men, bushels of grain and strings of cash, at historical scale: Yuan Shao fields about 100,000 men at Guandu. Decimals are never shown. English uses compact forms (2,660k) where Chinese uses 万.

**6. Odds in words.** In Chinese, odds are written the way a court adviser would report them: 胜算八成, eight parts in ten. English uses "8 in 10" for battles and schemes and "80% chance" in events. Before a battle the breakdown stands next to the odds: base value, commander, season, terrain, likely answer of the enemy.

**7. One tooltip, nested to any depth.** There is no help text scattered over the screen. Every number, name and button uses the same tooltip. Underlined keywords inside it open the next one, up to three levels, and any level can be pinned. A tooltip on grain shows the ledger (income and expenditure by source) and links to *storage* and *relief*; those link onward. The 154 entries behind this system also form the in-game reference book, the *Annals*.

![Three nested tooltips](docs/img/tooltip-en.webp)

**8. A disabled button states the reason.** Examples: "Prestige 1,400 (now 309)", "Not enough grain in store". Requirements are listed line by line with ✓ or ✗.

**9. Two typefaces, one rule.** Brush calligraphy appears only where history speaks: titles, people, realms, era names, the large map labels, and historical acts such as *Feast the Court*. Everything that is read in order to decide is set in a calm regular script (AR PL UKai in Chinese; EB Garamond and Cormorant Garamond in English).

**10. One neutral voice.** All text is written as third-person statements: the historical fact first, then the purpose or the effect. It does not address the player, exclaim or moralize. Costs, conditions and rewards use fixed terms, so that the same thing has the same name on every page. Invented material is marked as fictional. About 14,000 strings were rewritten to this standard in both languages.

### Time and attention

**11. A calendar that stops for decisions.** The first version advanced one season per turn. It is now a calendar that runs day by day, with one large button to start and pause it, four speeds, and a button that runs to the next event. Orders can be given at any time. The calendar stops by itself when something requires a decision, and when the window is hidden.

**12. Interruptions are rationed.** In earlier builds, events came in heaps. In test games played by the computer as three different realms, between 85% and 98% of all events fell on the same three days of the month, and a period of five years could bring as few as 6 or as many as 64. Decisions are now spaced at least eight days apart, urgent ones two, and everyday events are spread over the whole campaign at about seven a year. In the same tests, no day of the month now has more than a tenth of the events, and every five years bring between 35 and 40. At most three notices are on screen at once. The seasonal report separates *ours* from *the realm*. Everything else waits in a list.

![Events by day of the month before and after the change, in two test games of fifty years as Cao Cao, on the same scale](docs/img/pacing-en.webp)

**13. Events are windows, not pages.** A decision opens in the middle of the screen, so the region it concerns remains visible around it. A strip of the painting runs along the top. The eye button shows the whole painting, and the minus button folds the window away to let the player check the map before choosing. The effects and odds of every option are listed before the choice.

| | |
|---|---|
| ![An event as a window over the map](docs/img/event-en.webp) | ![The whole painting of an event](docs/img/scene-en.webp) |

**14. All options in one view.** A decision is a comparison, so its options have to be seen together. The mission windows of version 3.2 were opened one by one and measured. In all 40 with three or more options, at least one option was partly cut off at the lower edge, and in 22 of them the last one lay entirely outside the window and could not be pressed, on a phone and on a computer alike. On a phone the options now stand next to each other, each with its costs and gains in the same order. All 465 windows with a choice were then measured again on a phone, a tablet and a computer, and every option is complete.

![The same decision on a phone, in version 3.2 and in version 3.4](docs/img/phone-en.webp)

*The same decision on a phone: version 3.2 on the left, version 3.4 on the right.*

**15. A battle begins with a council.** The two commanders face each other; below them are the available plans, the odds, the scouts' report and the strategist's advice. The decision can always be left to the general, once or for the rest of the campaign.

![The council before a battle](docs/img/council-en.webp)

**16. The account of a battle is played.** The result of a large battle used to be a column of text. The text is still there, and a moving scene above it now plays it sentence by sentence: a night raid takes place in the dark, fire spreads with the wind, a flood rises to the walls, and the gates of an empty city stand open. The figures are the 58 troop types of the game, and the number that fall matches the losses in the report. A click moves on to the next passage. The scene can be skipped or played again, and a setting shows only the result.

### Long-term direction

**17. The warning comes before the act.** Rapid conquest has a price, and the player learns the price in advance. Every realm keeps a measure of its wariness toward each of the others, from 0 to 100, and three realms at 50 or more can form a coalition. The page of a city and the terms of a peace state whose wariness would rise, to what value, and who would pass 50. The map mode *Wariness* shows the whole situation at a glance: pale for little, orange from 25, red from 50, dark red for the members of a coalition. A coalition can be taken apart one member at a time, with an envoy sent to explain, a gift, the return of land or a separate peace. The declaration of a war follows the same rule. Its window lists the causes and their goals, who would fight on each side, the price in legitimacy, and whose wariness would grow if the goal were taken. These last lines stay in view however long the list above them becomes.

| | |
|---|---|
| ![Declaring war: the cause, the goal, both sides, and who would grow wary](docs/img/declare-en.webp) | ![The map mode Wariness: a coalition against Wei](docs/img/wary-en.webp) |

**18. A treaty is a list with prices.** Earlier versions offered a few totals, such as land to be ceded or coin to be paid, and the way a war ended had nothing to do with the way it began. Now every place that can be asked for has its own price: low for land already occupied, for an old homeland and for the goal of the war, high for a capital. The column on the right lists what the other side is thinking, one number for each reason, and how much is still missing. The line at the foot states the consequences before anything is signed: the length of the truce, the places that go back, the places that are recovered, and the share of the realm that would be without registers. One button drafts the terms the other side would accept.

![Peace talks: every place with its price, and the reasons of the other side](docs/img/peace-en.webp)

**19. A mission tree that explains itself.** The tree is the player's long-term direction, so the state of every mission has to be readable without opening it. A card carries a letter for its type (policy, goal, event, exclusive choice, crisis, verse, ending), seals for the kinds of reward (claim, permanent modifier, unlock), and one line of status. Locked missions are gray, and what is missing is written in red. The panel on the right lists prerequisites, conditions, cost, time and rewards in a fixed order.

![Cao Cao's mission tree with a locked, exclusive mission](docs/img/tree-en.webp)

**20. Endings are stated.** There are two kinds. A *route ending* settles the form of the state, gives a permanent modifier and lets the campaign continue. A *final ending* closes the campaign with its own full-screen picture and the historians' account. The label on the card says which kind it is.

| | |
|---|---|
| ![A final ending for Wei](docs/img/ending-en.webp) | ![A final ending for Rome](docs/img/ending-rome-en.webp) |

**21. The first choice shows what differs.** The page *Choose a Lord* groups the realms by region; one line per region describes the situation of that year. For the selected realm it shows cities, troops, stores, the special trait and the starting position. The difficulty setting states what it changes.

![Choosing a realm on the shores of the Western Sea](docs/img/realms-en.webp)

### Learning the game

**22. The tutorial is the game itself.** A new player opens a map with five doors, eight resources and several hundred names. A note on the first visit to each page was not enough, so the tutorial has the player do everything once: thirteen lessons and 239 steps, 164 of them carried out by hand, on the pages of the game itself. A red frame marks the place; a small card gives the purpose in two or three sentences and the action in one line. A step ends when the action is done, not when a button on the card is pressed. A player who opens the wrong page is led back, and any step can be repeated, skipped or demonstrated.

**23. Every term is met once.** One lesson is about tooltips alone: opening one, pinning it to the screen, and following the underlined words down to the third level. From then on every underlined word in a lesson can be opened. All 154 terms of the glossary come up in the lessons, and a test fails when a term is added that no lesson mentions.

| | |
|---|---|
| ![The thirteen lessons](docs/img/lessons-en.webp) | ![A lesson on terms and pinned tooltips](docs/img/tutorial-en.webp) |

### Two languages

**24. English is a layer over the same game.** The engine keeps its records in Chinese and English is applied at display time, so both languages always show the same rules and numbers. Names follow Hanyu Pinyin with conventional exceptions (Lü Bu, Goguryeo); offices use the standard scholarly renderings (Administrator, Inspector, Governor). Layouts were measured in both languages, because an English label often takes two to three times the width of the Chinese one. The English interface contains no Chinese and the Chinese interface no English.

### More screens

| | |
|---|---|
| ![Inside a city](docs/img/city-en.webp) | ![A character card](docs/img/charcard-en.webp) |
| ![Court: the great clans and edicts](docs/img/court-en.webp) | ![Household: marriages, children and tutors](docs/img/home-en.webp) |
| ![A vassal close to revolt: its disaffection, its tribute and what can be done](docs/img/vassal-en.webp) | ![Networks in other realms and what they can be used for](docs/img/spies-en.webp) |
| ![Statecraft: the technology tree](docs/img/tech-en.webp) | ![The mission tree of Rome](docs/img/rome-en.webp) |

### How the interface got here

![The main screen before and after the redesign of 16 December](docs/img/before-after.webp)

The first complete interface (v1.4, left) put every system on a bar of eleven buttons, showed raw engine numbers with decimals, and drew armies as numbered shields. I wanted it to belong to the period and to read calmly on a phone, so the redesign went through three rounds of in-game screenshots and my feedback before any of it was merged:

1. **Structure.** Eleven buttons became a few doors; the top bar became light paper with a clear primary/secondary split; armies became banners named after their commander; the map was softened so that the interface sits on it.
2. **Type.** My note that "the fonts aren't unified" produced the two-typeface rule above; the round end-turn button, which "doesn't fit the overall style", became a square cinnabar seal.
3. **Numbers and hints.** Period units at historical scale, odds in words in place of percentages, no decimals, and one tooltip system in place of hints scattered over the screen.

Version 3.0 changed it again: the end-turn button became the calendar control, events moved from full pages to windows in the middle of the screen, mission trees received a door of their own, and all text was rewritten in one neutral voice. Version 3.4 laid every page and window out again at the real size of a phone, let tablets and computers use their extra room, and gave battles a scene of their own. Versions 3.5 to 3.8 added windows for declaring war and for the treaty, and turned the map into something that can be read without opening a page. The [design log](docs/PROCESS.md) has each round in detail.

## Status and next steps

This is a prototype with known limits:

- Balance is tuned for an enjoyable single-player game, not for historical accuracy.
- It has been tested by playing, by simulation and by automated interface runs, but not yet in structured play-tests with new players.
- The phone layout was measured on simulated screens of several sizes. A check on real phones is still to come.
- The battle scenes use the troop pictures of the game and landscapes drawn in code; paintings and music made for them are planned.
- The tutorial teaches what each page does, not how to win. Its positions are prepared for each lesson, and checks in them always succeed.
- Two of the 201 event paintings are not true to the period (the distant ships at the Red Cliffs, the chair and hats at the Bronze Bird Terrace), and two portraits are waiting to be redrawn.
- Saves live in the browser (IndexedDB): the running game, five automatic seasonal saves and three manual slots. If the running game cannot be read, the newest readable automatic save is opened and the player is told.
- It runs in a browser. An iPhone project (Capacitor) exists but has not yet been confirmed on a device, so it is not in this repository.

Next: the iPhone build. Under consideration: play-tests with people who have never seen the game.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** (strict) | One codebase for iPhone first and Mac / Android / Windows later |
| Interface | **Preact 11**, hand-written SVG and CSS | Small and fast on phones; the map is SVG and needs no game engine |
| Cities and battles | **Canvas 2D** | One still background, with only the moving parts redrawn; a battle scene follows the written account sentence by sentence |
| Build | **Vite 8**, `vite-plugin-singlefile` | One HTML file (2.6 MB compressed) plus pictures and fonts loaded when needed; runs from static files |
| Map | **Natural Earth** coastlines and rivers (public domain), **d3-delaunay** Voronoi cells for 525 places | Real geography at one scale, with generated territory shapes |
| Saves | **IndexedDB** in the browser, files on iPhone | Large saves are copied and compressed in small pieces, so the screen does not freeze; a new file is written before the old one is replaced |
| Sound | **Web Audio API**, everything synthesized live (Karplus–Strong plucked strings, flute, bells, gongs, drums), pentatonic generative music | No audio files to license or download |
| Tests | **Vitest** (983 tests), batch simulations of whole games | Rules and balance checked automatically |
| Interface checks | **Playwright** with headless Chromium | Plays through the interface, takes screenshots, clicks at random, finds untranslated text |
| Languages | Extraction with the TypeScript compiler API, translation by the assistant under my rules for terms, a template matcher at run time | 15,023 strings; English needs no change to the engine |
| Pictures | Python, **OpenCV** (face-centered portrait crops), Pillow (sprite sheets, trimming, color keying), fontTools (font subsetting) | A repeatable pipeline |

## Architecture

Four blocks: data, engine, languages and interface. The data and the engine never refer to the interface. Inside the engine and the interface the folders stand in a fixed order, and a folder may refer only to itself and to the folders before it. No modules refer to each other in a circle, and none is left unused. `tests/layers.test.ts` fails if any of these rules is broken.

```
src/
  data/       Sources only, no rules
              world.ts, sites.ts, xian.ts, lands.ts   the 525 places
              people*.ts, scenarios.ts                characters and their rubric; 184 / 190 / 200
              tribes.ts, realms.ts, offices.ts, corps.ts
              abroad/   the 57 realms beyond the border, with tales/ (their events)
              trees/    82 mission trees, one file each, in a small notation of their own
              tales/    everyday events, written as plain text
  engine/     The rules, in pure TypeScript without a DOM; runs from the command line
              core/     types, constants, random numbers, caches, cutting long work into slices
              world/    the map, who holds what, occupied land, wariness, spy networks, rivals,
                        the mood of vassals, fog of war, modifiers, read-only queries
              econ/     buildings, ledgers, supply, trade, technology, ideas, state works
              people/   births and deaths, offices, households, friendships, clans
              realm/    diplomacy, causes of war, peace terms, registers for new land, spies, vassals,
                        coalitions, internal strain, fiefs, upheavals, frontier peoples, envoys,
                        the closing age
              war/      marching, sieges, battles, battle plans, recruiting
              tree/     the interpreter for mission trees
              tales/    scripted events, and pace.ts, which decides when each may appear
              ai/       the computer players and the advisers
              game/     the start, the day, the end of a season, old saves, tutorial positions
  i18n/       tr.ts (run-time translator), dom.ts (applies English to the page), catalogs
  ui/         The interface
              art/      which picture, and where on its sheet
              kit/      windows, menus, nested tooltips, the 154 entries, the only animation loop,
                        and the stage that takes the size of the screen
              sound/    music and effects, synthesized live
              state/    the clock, the running game, saves, preferences
              map/      ground, borders, towns, units, camera, the table of map modes
              scene/    living cities and battles on canvas
              panel/    cities, commanderies, armies, realms, characters
              sheet/    one file per page, listed in list.ts
              tree/     the page of the mission tree
              window/   events, councils, declarations of war, treaties, reports, the ending
              teach/    the thirteen lessons
              app/      the title, the main screen, alerts, open windows
              css/      style sheets; the phone layout and the safe area have their own
i18n/         extracted strings, romanized names, English text (one file for each source file)
scripts/      simulation, translation, font subsetting, picture import; dev/ holds checks and measurements
tests/        46 test files, their helpers, and saves in the three previous formats
```

Design choices worth noting:

- **Deterministic engine.** Randomness is seeded; the same seed and the same choices replay the same game. The engine never touches the page, which makes batch simulation and tests possible. It is also how a change to the code is checked: eight reference games are on record, and a change that should not touch the rules has to reproduce them to the letter (`npm run golden`). A save opened in a fresh page also plays on exactly as if the page had never been closed, and a test covers this.
- **Lists in place of long functions.** What happens in a day, at the end of a season and in the turn of a computer player is written as three lists of named steps (`DAY`, `CLOSING`, `TURN`). A new routine is one more line. If a step fails during play, it is recorded and skipped, and the game goes on.
- **One day per step, cut into slices.** The interface, the tests and the simulations run the same day. A test finishes it in one go; the interface does a few milliseconds of it in each frame, so a heavy day does not stop the screen. If a large battle of the player's is due, the step returns the question first; a simulation answers it automatically. A season has 90 days; armies march by distance, sieges assault every ten days, and accounts are settled at the end of each month.
- **Missions as data.** A tree is a text file: volumes, cards, prerequisites, conditions, costs and rewards. One interpreter evaluates it, and the interface, the computer players and the tests all ask that interpreter whether a mission is available. The tests walk every route of every tree to its ending, check prerequisites and exclusive branches against each other, cap the sum of permanent modifiers, and flag text that breaks the writing rules.
- **Saves that can be upgraded.** The format has a number and a list of upgrade steps, and an older save is brought up one step at a time. Saves in the three previous formats are kept in the tests.
- **A pacing layer for events.** Rules only place an event in a queue. `pace.ts` decides on which day it may appear.
- **The battle scene reads the report.** Each sentence of a battle account carries a code for what it describes, and the scene plays one act for each code. It decides nothing, so it can be skipped, or fail to load, without changing the battle. A test plays real battles through to the end and compares the fallen on the field with the losses in the report.
- **A display layer for units.** The engine works with compact abstract numbers; `units.ts` turns them into men, bushels and cash, and into "8 in 10". Changing how a number reads never changes a rule.
- **Translation without a fork.** `tr.ts` translates whole sentences first, then templates (with backtracking where placeholders stand side by side), then splits longer text at sentence boundaries that respect brackets and quotation marks.

More detail, in Chinese: [architecture rules](docs/架构.md) · [how to write a mission tree](docs/任务树写法.md) · [sources for the overseas realms](docs/海外史料.md) · [change log by version](docs/更新记录.md).

## Run it locally

Requirements: **Node.js 22** or newer.

```bash
npm ci
npm run dev                  # development server, open the printed URL
npm run build                # type-check and build to dist/
VITE_LANG=en npm run build   # open in English the first time (used for the web version and the download)
VITE_LANG=auto npm run build # follow the browser's language the first time
npm test                     # 983 tests, about six minutes
npm run check                # types and layer rules only, about ten seconds
S=200 N=20 npm run sim       # the computer plays every realm: 20 games from 200 CE
```

`dist/index.html` usually runs straight from disk. If a browser blocks the portraits or fonts in neighboring folders, serve `dist/` over HTTP:

```bash
cd dist && python3 -m http.server 8000
# then open http://localhost:8000
```

Translation workflow: after a change to the text, `node scripts/i18n-extract.cjs` extracts the strings again, `node scripts/i18n-sort.cjs` files each one under its source file with the Chinese beside it, and `node scripts/i18n-build.cjs --report` rebuilds the catalog and lists anything untranslated.

## Quality checks

- **Rule tests** (983 in 46 files): map connectivity, reproducibility from a seed, a legal game state after whole games, sieges, battle plans, battle scenes, supply, causes and goals of war, occupation and registers, peace terms, spies and rivals, vassals, wariness and coalitions, internal strain and fiefs, the colors and legend of every map mode, clans, trade, frontier and overseas realms, all 82 mission trees, event pacing, difficulty, saves, the rating rubric, a picture for every place and scene, English for every source string, and the layer rules above.
- **Balance by simulation.** After changes to a system, the computer plays every realm for whole games. The table below shows the latest check, 20 computer-only games from 200 CE of up to 36 years each. Yuan Shao's side ended as the largest power in China in 15 of them and Cao Cao's in 5; Xu You defected to Cao Cao in 16, and the stores at Wuchao burned in 9. The events of history can take place without deciding the campaign: this is a historical fantasy, and the victory of Cao Cao is for the player to achieve or to prevent.
- **Long runs.** For v3.2 a script played another 40 games of several years and searched the state of the game every week for impossible data, such as an office held by the dead. It found none.
- **Interface runs.** A headless browser opens every sheet in both languages, plays through events and records text in the wrong language. For v3.0 it also clicked at random more than 10,000 times, in several realms and both languages, without an error or an untranslated string. For v3.1 it carried out all 215 steps of the tutorial by following the red frame, with a mouse and by touch, in both languages. For v3.2 the random clicking (about 10,000 clicks) and all thirteen lessons were repeated, and for v3.4 again, with about 4,700 clicks, without an error. For v3.8 every map mode was read by mouse and by touch in both languages, followed by all 239 steps of the tutorial and about 2,500 random clicks, again without an error.
- **Layout.** For v3.4 the text of 503 events was measured on a phone, and all 465 mission windows with a choice on a phone, a tablet and a computer, for anything cut off. *Choose a Lord* was checked for each of its 205 entries on six screen sizes in both languages.
- **English.** The English of more than 9,500 sentences from test games was translated again after the last changes to the translator, and every kind of difference was read.
- **Speed.** Measured in a desktop browser with the processor slowed to a quarter of its speed. For v3.0, dragging the map rose from 25 to 49 frames per second and zooming from 6 to 42. For v3.2, in a campaign twelve years old, the calendar rose from 16 to 34 frames per second at its fastest setting and from 29 to 52 at the one below; the longest pause at normal speed fell from 0.39 to 0.08 seconds, and returning to a saved game from 1.5 to 0.7 seconds. For v3.4, a frame of the battle scene takes at most 7 milliseconds. For v3.8, a change of map mode takes between 30 and 115 milliseconds, and the map moves as fast as before.
- **Repository hygiene.** Before each publication the files are scanned for keys, tokens, account details and private files. The public history was started fresh.

What the rules since v3.3 changed, in 20 computer-only games from 200 CE on the middle difficulty. Version 3.3 brought coalitions and strain within large realms, and versions 3.5 to 3.7 brought war goals, treaties, spies and vassals:

| | v3.2 | v3.4 | v3.8 |
|---|---|---|---|
| Games decided within fifteen years | 7 of 20 | 2 of 20 | none |
| Games decided within thirty-six years | 15 | 3 | 2 |
| Two comparable powers at the end | 5 | 17 | 16 |
| Three comparable powers at the end | 0 | 7 | 12 |
| Share of China held by the largest realm at the end, on average | 66% | 47% | 44% |
| Years without a battle for a large realm, after the twentieth year | 33% | 19% | 18% |

## Repository layout

| Path | What |
|---|---|
| `src/` | Game source (see [Architecture](#architecture)) |
| `public/portraits/` | 657 painted portraits, nine to a sheet, and the round heads in atlases (sources in `art/`) |
| `public/events/`, `public/cities/`, `public/regions/` | 201 event scenes, 125 city pictures, 30 landscapes |
| `public/tiles/`, `public/unit/`, `public/thumbs/` | Building blocks of the city scenes, 58 troop pictures and the figures cut from them for the battle scenes, small pictures for the mission cards |
| `public/fonts/`, `public/ui/` | Bundled fonts; backgrounds for the title, the endings and the tutorial |
| `i18n/` | Source strings, romanized names and English text |
| `scripts/`, `tests/` | Tooling and tests |
| `docs/` | Design log ([English](docs/PROCESS.md), [中文](docs/PROCESS.zh-CN.md)), developer notes in Chinese, images |

## Credits and third-party material

- **Map data:** [Natural Earth](https://www.naturalearthdata.com/), public domain.
- **Fonts:** AR PL UKai (Arphic Public License); EB Garamond, Cormorant Garamond, Ma Shan Zheng and Zhi Mang Xing (SIL Open Font License 1.1). All are bundled as subsets; the full license texts are in `public/fonts/LICENSES.txt`.
- **Portraits, event scenes, city pictures, landscapes, troops and title art:** generated by Kezhi Wu with AI image tools from prompts written for this project; the title background was retouched for the English edition.
- **Sound and music:** synthesized in code; no recordings.
- **Libraries:** Preact, d3-delaunay, Capacitor (file access only), Vite, Vitest, Playwright, pinyin-pro (romanization at build time), each under its own license.
- **Historical sources:** Chen Shou, *Records of the Three Kingdoms*, with Pei Songzhi's notes; the *Book of the Later Han*; Luo Guanzhong, *Romance of the Three Kingdoms*. The sources for the overseas realms are listed in [docs/海外史料.md](docs/海外史料.md). Borders, armies and finances were set for play. The game is an original work and does not use the names, art or content of other games.

## Copyright

© 2026 Kezhi Wu. **All rights reserved.**

This repository is public so that admissions committees and interviewers can read the code and play the game. No license is granted: the source may be viewed and the game may be run for evaluation, but it may not be copied, modified, redistributed or used in other works without written permission. Third-party material listed above remains under its own license.
