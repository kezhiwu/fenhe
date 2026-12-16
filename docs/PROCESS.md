# How *Fenhe* was made — a design log

I began working out the concept for *Fenhe* (《分合》) on 20 November 2026. The game itself was built from 14 to 16 December 2026, as a conversation between me (Kezhi Wu) and an AI coding assistant (Claude, by Anthropic) working in a cloud development environment. I set the direction, judged every build and decided what came next; the assistant wrote the code, drafted text and ran the checks. This log records every round of that conversation: what I asked for, what was built, what we found, and what I decided.

Quotes are my own messages, translated from Chinese. The Chinese version of this log is [`PROCESS.zh-CN.md`](PROCESS.zh-CN.md).

---

## The working loop

Every version went through the same loop:

1. **Ask.** I described what I wanted, usually as player experience ("the map is too sparse, I don't feel immersed") rather than as a feature list.
2. **Options.** When a request could go several ways, the assistant laid out choices and a recommendation, and I picked one (style mock-ups, game names, "which system next").
3. **Build.** The assistant implemented the change in TypeScript.
4. **Check.** Unit tests, then batch simulations in which the computer plays every faction for 20–60 games, then a headless browser that plays through the interface and takes screenshots.
5. **Publish.** A playable build went to the same link every time, so I could play the newest version on my phone.
6. **Review.** I played, looked at the screenshots, and gave the next round of feedback. Nothing that changed the direction of the game was merged before I approved it.

Facts and decisions that had to outlive one session (my preferences, balance numbers, what each version contained) were written to a shared project memory, so that later sessions picked up exactly where earlier ones stopped.

---

## Timeline at a glance

| Date | Version | What I asked for | What came out |
|---|---|---|---|
| 20 Nov – 13 Dec | Concept | Working out the idea on my own, before any code | The brief for the first session |
| 14 Dec | Outline | "An EU4-like history game with the interactivity of CK3 and a combat system like HOI4." | Creative outline, four interface styles with image prompts, two balance spreadsheets |
| 14 Dec | v0.1–v0.4 | A playable prototype; then "the map is too sparse", "resources have nothing to spend on", "borrow more from Paradox and Civilization 6", "make the map as big as Total War: Three Kingdoms" | Three-front prototype → 100 commanderies → 202 places, 15 factions, 280 CE end date, characters who live, die and inherit |
| 14 Dec | v0.5 | A guided tutorial, start from the Yellow Turbans (184), more events and people, abilities from the *Records* and the *Romance*, Xiongnu and Nanman | 3 scenarios, 242 places, 349 people, rating rubric, 15-step tutorial |
| 14 Dec | v0.6 | Hide enemy troops; one-tap army templates; a tech tree as long as the game; EU4-style ideas; HOI4-style mission trees; connect GitHub | Fog of war, muster templates, 36 techs over 12 tiers, 12 idea groups, ~90 missions |
| 14 Dec | v0.7 | Continue | 33 events for 184–200, balance passes |
| 14 Dec | v0.8 | Sound effects and music | Everything synthesised live with Web Audio, no audio files |
| 14 Dec | v0.9 | Character portraits | Procedural woodcut portraits for every character |
| 14–15 Dec | v1.0 | "What should we add or change next, following EU4, Victoria 3, HOI4 and Civ 6?" → picked "the war trio" | Supply lines, field hosts, peace terms, threat |
| 15 Dec | v1.1 | "Continue with B" | Great clans and edicts |
| 15 Dec | v1.2 | "Continue with C" | Goods, trade routes, wonders |
| 15 Dec | v1.3 | Missions should cancel when they become impossible; the late game hoards money and prestige | Mission failure conditions, rising army pay, prestige decay |
| 15 Dec | v1.4 | Name factions as history does; redesign the game's name and title screen first, and let me choose | Game renamed *Fenhe*; ink-wash title; "Liu Bei's Host"-style faction names; label layout on the map |
| 15–16 Dec | v1.4.1 | Prompts for every portrait so I can generate them; then three portrait packs | 352 prompts; 126 painted portraits in the game (all 352 after the fourth pack) |
| 16 Dec | UI2 round 1–3 | 13 reference images from me: "don't take them wholesale, design it yourself and show me screenshots before you build" | Three rounds of redesign; approved |
| 16 Dec | v1.5 + English | "Implement it; add English in settings — fully English, with the spirit of the Chinese, not machine translation; then turn it into a public portfolio" | UI2 shipped, full English mode, this repository |

---

## Phase 1 — Concept (20 Nov – 14 Dec)

I started shaping the idea on 20 November: a history strategy game that combines the state management of *Europa Universalis IV*, the character interaction of *Crusader Kings III* and the warfare of *Hearts of Iron IV*. On 14 December I brought it to the assistant.

**My first message:** *"Generate a creative outline first. I want to design a history game like Europa Universalis IV, with the interactivity of Crusader Kings III and a combat system like Hearts of Iron IV."*

The assistant came back with an outline and a list of open questions. My answers fixed the frame of the whole project:

- *"Three Kingdoms. Turn-based is fine. I'm serious about shipping commercially."*
- *"Official history is the skeleton; famous scenes from the* Romance *(like the Empty Fort) become events that can branch. Open Yuan Shao as playable too. You write the code. Make several interface styles for me to choose from — you can give me prompts and I'll generate the images."*
- *"The UI and interaction logic can follow Paradox's interfaces."* — we agreed to borrow the **logic** (alerts, map modes, an outline panel, long-press for nested explanations, previewed event effects, the ledger) but not the look.
- I picked style **A, woodcut and ink wash**: rice paper `#F4ECDA`/`#E9DFC8`, ink `#1E1A16`, cinnabar `#A8322A`.
- *"I may later port to Mac, Android and Windows."* That ruled out a Swift-only stack; I chose **one TypeScript codebase** for every platform.

Before writing any game code, the assistant built two **balance spreadsheets** to test the core loop on paper. Version 0 was stable but produced stalemates, and money had nothing to buy. Version 1 added three fronts and Yuan Shao's succession crisis, which broke the stalemate; the "money has no outlet" problem stayed open, and was finally solved by v1.1–v1.3.

## Phase 2 — From prototype to a full map (v0.1–v0.4, 14 Dec)

- **v0.1** was a three-front prototype of the Battle of Guandu.
- My feedback: *"The map is too simple — playing it I'm not immersed. Make the fronts panel on the right collapsible. The gameplay is too thin, and the resources in the top bar have nothing to be spent on. Borrow more from Civilization 6 and Paradox games."*
- **v0.2** added building, national policies, loyalty, schemes and diplomacy.
- *"Enlarge the map to the standard of Three Kingdoms games on the market."* → **v0.3**: all 100 commanderies of the realm, land development, a tech tree, missions.
- *"This version is clearly much better. Enrich the content and details, add more historical interaction, try for a complete version, enlarge the map again — you can use Total War: Three Kingdoms for scale."* → **v0.4**: 202 places, play until 280 CE, 15 factions, characters who are born, die and are succeeded, ranks and vassals, character sheets and court actions, and about 40 historical events after Guandu.

## Phase 3 — Depth (v0.5–v0.9, 14 Dec)

- **v0.5.** I asked for *"a guided tutorial, starting from the Yellow Turban Rebellion; more historical events and people; abilities set by how well-known each person is in the* Romance *plus what the* Records of the Three Kingdoms *say; territories that match history in each period; a bigger map; and the Xiongnu and Nanman, who were really there."* The result: three scenarios (184, 190, 200), 242 places, 349 characters, and a written **rating rubric** — a person with a biography in the *Records* can reach 20, someone only mentioned in passing 18, an invention of the *Romance* 17, and 19+ requires real fame in the *Romance*. A test checks every character against it. The tutorial walks Liu Bei through 15 steps of 184.
- **v0.6.** *"Don't show neutral or hostile troop positions on the main map."* → fog of war. I also asked for one-tap army templates (EU4-style), a tech tree as long as the game with a penalty for racing ahead, EU4-style idea groups and HOI4-style mission trees that can follow history or go fantasy. GitHub was connected here.
- **v0.7.** 33 events covering 184–200 and a balance pass on Yuan Shao.
- **v0.8.** *"Add sound effects and background music."* Every sound — guqin and pipa (Karplus–Strong plucked strings), xiao flute, bells, gongs, war drums — is synthesised live in the browser; the music improvises on the pentatonic scale and changes between peace, tension and war.
- **v0.9.** *"Give the characters portraits."* Procedural woodcut portraits, seeded by each person's id, that age, and change with office and rank.

## Phase 4 — Systems, one at a time (v1.0–v1.3, 14–15 Dec)

I asked: *"Following EU4, Victoria 3, HOI4 and Civ 6, what do you suggest we add or change next?"* The assistant proposed four packages on a decision card. I took them in order:

- **v1.0 — the war trio** (my pick): supply lines traced from granaries, *field hosts* that command several armies toward one goal, negotiated peace terms (land, indemnity, vassalage, hostages), and a *threat* score that makes neighbours band together against a runaway power.
- **v1.1 — "continue with B": great clans and edicts.** Five interest groups (scholar-gentry, local magnates, military families, kin and consorts, Daoist sects), each with influence and favour; fifteen edicts in five categories; clans that riot when angry; a granary cap so grain cannot pile up forever.
- **v1.2 — "continue with C": goods, trade routes and wonders.** Salt, iron, horses, silk and copper; trade routes whose value depends on distance, markets and what the other side lacks; 13 wonders, six ancient sites to restore and seven to build.
- **v1.3.** Two problems I found while playing: a mission ("The Little Conqueror Does Not Die") still completed after Sun Ce had died, and late in the game the computer sat on huge treasuries and prestige climbed past 3,000. Missions now cancel the moment they become impossible; army pay rises with the years and with technology; prestige above a rank-based cap decays.

Each of these was checked by running the computer against itself: for example, after v1.3 the largest late-game treasuries stopped growing at about 20–25 thousand and army pay settled at 30–40% of income.

## Phase 5 — Identity (v1.4–v1.4.1, 15–16 Dec)

- *"Name every faction the way history names it. Don't start yet — first redesign the game's name and the title screen, and generate images for me to choose."* The assistant produced four title-screen designs and four names. I chose **A, the ink-wash scroll**, and the name **分合 (*Fenhe*)**, from the opening line of the *Romance*: "The empire, long divided, must unite; long united, must divide."
- *"Call separatist factions 'lord + host', e.g. Liu Bei's Host. Change the in-game UI to match. In some periods several warlords share a small area and their names overlap on the map, which looks bad — optimise the logic."* Rebel and tribal groups keep their historical names; kingdoms take their historical dynastic titles; the map labels are laid out along each territory's main axis and shrink, move or hide rather than overlap.
- *"Give me the AI image prompts for every historical figure; I'll have another AI generate them."* → 352 prompts in a spreadsheet, about 56 famous figures described from the sources. I generated the first three packs (126 portraits), and they went into the game as v1.4.1; the fourth pack (226 more, 16 Dec) completed all 352. To stay under the hosting limit on file count, the round heads were then packed into four sprite atlases.

## Phase 6 — Interface redesign, UI2 (16 Dec)

I sent 13 reference designs and wrote: *"For reference — you don't need to accept this design wholesale. Tell me what images you need. Design it yourself first, don't start building, and show me a few in-game screenshots of your redesign; start only after I approve."*

- **Round 1.** Light paper top bar with cinnabar hairlines; the eleven-button bottom bar replaced by four groups in the lower left — **政 Realm, 军 War, 人 People, 略 Plans**; a softened ink-wash map with double-line rivers and brush-line mountains; banners on armies; portrait cards; big portraits on events.
  My feedback: *"Overall it works, but the fonts aren't unified and feel odd. I like the brush font on big event titles and names, but the other default fonts are strange. The round 'Next season / Handle events' button in the lower right doesn't fit the overall style."*
- **Round 2.** One rule for type — brush calligraphy only for titles, names, faction names, era names and large map labels, one regular script face for everything else; the round button became a square cinnabar seal.
- **Round 3.** My feedback, in full: historical actions such as "Feast the Court" keep the brush font, the rest uses a regular *kai* script; people without a post should read "unemployed" (赋闲); the reward/ennoble buttons were too big; probabilities should read like **"odds eight in ten"** (胜算八成), not "success rate about 80%"; text slightly classical but easy to read; **no extra hints scattered on the UI — fold all of them into one Paradox-style tooltip**; no decimals anywhere; grain, horses, cavalry and troops on the real scale of the late Han. *"Think first; start only after I confirm."*
  The assistant wrote a proposal; I chose the free AR PL UKai typeface (the system Kaiti font's licence does not allow embedding in an app) and added: *"Don't over-emphasise balance and the historical course. This is a single-player PvE historical fantasy, not a history simulator."*
  The result: a display layer that converts engine numbers into historical units (one battalion = 1,000 men, one grain point = 10,000 bushels), a single tooltip system with nested keywords and pinning, about 100 codex entries, and about 120 events rewritten in plain classical-flavoured prose. I approved this round.

## Phase 7 — English and this portfolio (16 Dec)

*"OK, implement it. Then add English in the settings. The English interface must be entirely English and the Chinese interface entirely Chinese. The English text must carry the spirit of the Chinese, not be a simple machine translation."*

The game's engine keeps writing its records in Chinese; English is applied at display time. The pipeline:

1. A script walks the TypeScript syntax tree and extracts every Chinese literal and template — **4,508 strings, about 36,000 characters** — each with a stable id.
2. Names of 352 people and 372 places are romanised with Hanyu Pinyin and then hand-corrected where convention differs (Lü Bu, Langya, Goguryeo, Lake Dongting).
3. All strings were translated by hand in a consistent register: offices as the field translates them (Administrator, Inspector, Governor), resources in period units (bushels, cash, men), event prose kept close to the cadence of the original, and *"odds eight in ten"* rather than percentages.
4. At runtime a translator looks up whole sentences first, then templates with placeholders (with backtracking when two placeholders sit side by side), then splits multi-sentence text at sentence boundaries that respect brackets and quotes.
5. A headless browser played five scenarios in English and collected any Chinese left on screen. The first pass found **3,174** leftovers (mostly text the UI assembled from pieces); the last found **none** apart from deliberate cases, and a reverse pass checked that the Chinese interface shows no English.
6. English got its own typography (EB Garamond and Cormorant Garamond), a title screen with the calligraphy painted out of the background and the name set in Latin capitals, and compact numbers (2,660k) that fit the top bar without decimals.

Then: *"Put together a public GitHub portfolio repository for admissions officers and interviewers, not for sale. No open-source licence. README based on our conversation and the product, with the tech stack and how to run it, and fill in whatever else is missing. Emphasise information design and user experience. Describe my role clearly. Check for keys, accounts and private files. Attach a playable build to a Release."* That request produced this repository and this log.

---

## Decisions that shaped the game

| Decision | Made by | Why |
|---|---|---|
| Three Kingdoms, turn-based, commercial ambition | Me | Era I know and care about; turn-based suits a phone |
| History as skeleton, *Romance* scenes as branching events | Me | Recognisable moments without locking the player into history |
| Borrow Paradox's interaction logic, not its look | Me | Proven way to show a lot of state; the look should be our own |
| Woodcut / ink-wash style | Me (from four mock-ups) | Fits the period and stays readable on a small screen |
| One TypeScript codebase | Me | iPhone first, Mac/Android/Windows later |
| Rating rubric for 352 characters | Assistant proposed, I approved | Abilities must be defensible against the sources |
| War → clans → trade, in that order | Me (decision card) | Each one fixed a specific weakness found in play |
| Name *Fenhe*, faction names "X's Host" | Me | Short, literary, and true to how history speaks of them |
| Single tooltip system, no scattered hints | Me | A clean screen; depth on demand |
| "Odds eight in ten", period units, no decimals | Me | Reads like the period, never like a spreadsheet |
| Fantasy over simulation | Me | It's a PvE game; fun beats strict historical accuracy |

## Problems we found and how they were solved

- **Stalemate in the paper prototype** → three fronts and Yuan Shao's succession crisis.
- **Money and grain with nothing to buy** → buildings and policies (v0.2), then clans and edicts, a granary cap, trade, wonders, and rising army pay.
- **Yuan Shao too strong or too weak** depending on version → measured over 20–60 simulated games per change; in the latest check, Cao Cao ended up the largest power in 18 of 20 computer-only games from 200 CE, and Xu You defected to him in 14.
- **Missions completing after they became impossible** → explicit failure conditions.
- **Faction names like "荀和"** (random names inherited by a dynasty) and anachronistic Warring States titles → historical naming rules.
- **Map labels overlapping** in crowded periods → a label layout that rotates, shrinks, moves and finally hides labels.
- **Fonts that didn't belong together** → a two-face rule in Chinese and in English.
- **Assembled UI text that no dictionary could translate** ("Yuan Shao's Host (stores 5,618k) · Odds 7 in 10") → template matching with backtracking, sentence-level splitting and a reverse check in the browser.

## Numbers

- 242 places (104 commanderies, 76 counties, 12 passes, 6 forts, 44 tribal lands), 352 characters, 18 factions, 3 scenarios (184, 190, 200 CE), play to 280 CE
- 36 technologies in 12 tiers, 12 idea groups with 12 combinations, 94 missions, 5 great clans, 15 edicts, 5 goods, 13 wonders, about 130 scripted historical events
- 4,508 interface and content strings, all available in English
- 76 automated tests; batch simulation of whole games; headless-browser QA in both languages

## What's next

City, goods and unit icons; event illustrations; giving field hosts to the computer; packaging for iPhone with Capacitor.
