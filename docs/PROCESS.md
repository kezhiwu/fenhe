# How *Fenhe* was made — a design log

I began working out the concept for *Fenhe* (《分合》) on 20 November 2026. The game itself was built on 14–16 and 21–22 December 2026, as a conversation between me (Kezhi Wu) and an AI coding assistant (Claude, by Anthropic) working in a cloud development environment. I set the direction, judged every build and decided what came next; the assistant wrote the code, drafted text and ran the checks. This log records every round of that conversation: what I asked for, what was built, what we found, and what I decided.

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
| 21 Dec | v1.6 | "What else does the game need, and which interactions should be better?" → "just start on 1, 2, 3 and 4" | Season reports, automatic and manual saves, step back a season, end-of-season check, first-visit guides |
| 21 Dec | v1.7 | The second and third items: rivals and the late game, character interaction | Advisers with proposals, sworn brothers, regents, in-laws, heirs; late-game missions |
| 21 Dec | v1.8, v1.8.1 | The fourth item: iPhone | An iPhone project (not in this repository), bundled fonts, safe areas; a bug that had kept the computer's Cao Cao weak |
| 21 Dec | v1.9 | "Do the item below 'rivals and the late game'" | Eight more character events, a personal history on every character card |
| 21 Dec | v2.0 | "Don't go to iPhone yet." Peoples beyond the frontier as real powers; a map without edges like Civ 6; foreign countries; delete field hosts; no more free provinces | 18 frontier peoples, 12 distant realms, an endless map, envoys, investiture, guest lords, long marches |
| 22 Dec | v2.0.1 | The foreign lands look squashed: "make it level" | One flat map at one scale, 22 more foreign towns, missions for the wider world |
| 22 Dec | v2.1 | "Do A first, then B" (A: give the late game an ending) | Twelve state works, 32 late events, ways to finish early, posthumous names and historians' verdicts |
| 22 Dec | v2.2 | B: a hand in the battles | A council before big battles, 13 battle plans, written accounts of each fight |
| 22 Dec | v2.3 | Prompts for the characters still without a painting, and for the great cities; then 139 pictures from me | 64 portraits, 75 city pictures, some of which change with events |
| 22 Dec | v2.4 | "Write prompts for the events that need pictures too"; then 136 pictures from me | 98 event scenes, 38 portraits for unnamed people, a new event card |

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

## Phase 8 — Polish, rivals, people (v1.6–v1.9, 21 Dec)

*"Next, let's discuss what else the game needs, and which interactions should be better."* The assistant offered four directions on a decision card. I picked polish first, then a few minutes later: *"Just start on 1, 2, 3 and 4."*

- **v1.6 — polish.** Every season opens with a report that separates *ours* from *the realm*. Five automatic season saves, three manual slots, and a button to step back a season. A check before the season ends lists what has been left undone. Each page explains itself the first time it is opened, and never again.
- **v1.7 — rivals and people.** A strategist and a chief clerk bring proposals; taking or refusing them moves their loyalty. Sworn brotherhood, betrayal, regents for a child lord, in-laws and heirs became chains of events. Rare moments such as Mount Dingjun, Yiling and Jieting now depend on the situation rather than on a fixed year, and turned up in most simulated games instead of almost none.
- **v1.8 — towards the iPhone.** A Capacitor project, bundled fonts so nothing loads from the network, and safe areas for the notch. That project is not in this repository and has not been confirmed on a device.
- **v1.8.1 — a bug that looked like balance.** The computer's Cao Cao rarely rose from the 184 start, and tuning did not fix it. The cause was the order of two lines: an event killed a lord before handing over his land, so the "no heir" rule gave it to a neighbour first. With that fixed, Cao Cao became the largest power in 15 of 24 simulated games instead of 1 of 12.
- **v1.9 — more people.** Eight more character events, two proposals a season, and a *Past* section on each character card that remembers what happened to them.

## Phase 9 — The world beyond the wall (v2.0, 21–22 Dec)

I changed the order of work: *"Don't go straight to iPhone. Keep polishing this greybox first, then move it to the iPhone in one go."* And I described, at length, what was missing. The lands beyond the frontier were blank; the Wuxi people and their king Shamoke, who fought beside Shu, should be a power of their own; the map should be *"like Civilization 6 … scroll left and right … no sense of an edge"*; there should be foreign countries to deal with; and field hosts could go. *"Sum up and review first. Start only when I've confirmed."*

While reviewing that plan I added the point that changed the game most. History should not simply hand people their provinces: *"At most the one time after the Yellow Turbans … give more events … leave more to the player … Liu Bei entering Shu … should need certain conditions … different historical choices."* The assistant put this at the top of the plan, and I approved it on a decision card: all of it, in order.

1. **No free cities.** Grants happen once, for merit, and the player chooses where. Events now give openings: a claim, an ally inside the walls, reinforcements, people who come to join. Unclaimed places can be won over with money and reputation. A lord with no city can live as a guest, run errands, and one day take over. Field hosts, my pick only a week earlier, were deleted; a single army can be sent on a long march instead.
2. **Frontier peoples as powers.** Ten new ones joined the Xiongnu, Wuhuan, Xianbei and Nanman, with markets, hired troops, raids and stories of their own, Shamoke's among them. Chiefs whose names the histories do not record are called by their titles; no names were invented.
3. **A map without edges.** The map wraps around like a globe and reaches Rome, India and Japan.
4. **Dealing with distant realms.** Envoys travel stage by stage and can be delayed, turned back or lost. After that come trade, investiture, borrowed troops, marriages, and 17 events drawn from the histories.

Then I played it. *"The foreign countries' shapes are squashed in a strange way. Make it level … it feels stretched, like the real globe."* The far west had been compressed to save space. **v2.0.1** redrew the whole map at one scale, east to west, and gave the distant realms 22 more towns whose names come from the Chinese histories.

## Phase 10 — Endings, battles, pictures (v2.1–v2.4, 22 Dec)

I asked again how the game could be better. This time the assistant played eight whole games by script before answering, and brought numbers: five of the eight ran for more than forty years without a result, new events dried up after 235, the treasury grew nearly a hundredfold with nothing to spend it on, the player had no say in a battle once it began, and the ending was a single line. It offered three ways forward. I answered: *"Do A first, then B."*

- **v2.1 — A, an ending worth reaching.** Twelve great works that take a whole state, 32 late events that follow the situation rather than the calendar, surrender by persuasion, and several ways to close the age before 280. The ending gives you a posthumous name, a verdict in the historians' manner drawn from your own decisions, and a chart of your territory over the years.
- **v2.2 — B, a hand in the battles.** The season was split in two so the game can stop at the gates and ask. Seven ways to attack and six to defend, each with conditions and counters; commanders answer according to temperament and remember what you did last time. A written account follows, different by place, season, plan and outcome.
- **v2.3 — people and cities.** *"The newer characters still use the pictures you made yourself. Write up what each picture needs, and the great historical cities too … I'll have another AI generate them."* I came back with 139 pictures the same night. Some cities change with history: Luoyang before and after the fire, Ye before and after the Bronze Bird Terrace, Xiapi under water.
- **v2.4 — scenes.** *"Good. Now write prompts for the events that need pictures too."* I returned 136 more. The event card was rebuilt around them: a full-height painting on the left, a column of text on the right, and one tap to see the picture alone.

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
| Delete field hosts, a system I had chosen a week earlier | Me | A single army on a long march covers the same need more simply |
| Events open doors; they do not hand out provinces | Me | A campaign should be the player's own |
| Frontier peoples and distant realms as real powers | Me | The period did not end at the Great Wall |
| Fix the ending before adding anything new | Assistant measured, I chose | Eight simulated games showed where the game ran dry |
| Fantasy over simulation | Me | It's a PvE game; fun beats strict historical accuracy |

## Problems we found and how they were solved

- **Stalemate in the paper prototype** → three fronts and Yuan Shao's succession crisis.
- **Money and grain with nothing to buy** → buildings and policies (v0.2), then clans and edicts, a granary cap, trade, wonders, and rising army pay.
- **Yuan Shao too strong or too weak** depending on version → measured over 20–60 simulated games per change; in the latest check, Cao Cao's side ended up the largest power in 18 of 21 computer-only games from 200 CE, and Xu You defected to him in 19.
- **Missions completing after they became impossible** → explicit failure conditions.
- **Faction names like "荀和"** (random names inherited by a dynasty) and anachronistic Warring States titles → historical naming rules.
- **Map labels overlapping** in crowded periods → a label layout that rotates, shrinks, moves and finally hides labels.
- **Fonts that didn't belong together** → a two-face rule in Chinese and in English.
- **Assembled UI text that no dictionary could translate** ("Yuan Shao's Host (stores 5,618k) · Odds 7 in 10") → template matching with backtracking, sentence-level splitting and a reverse check in the browser.
- **The computer's Cao Cao stayed small** → not a number to tune but a bug in the order of two steps (v1.8.1).
- **A long game with nothing at the end of it** → state works, late events, early endings and a verdict (v2.1).
- **Distant lands squashed on the map** → one scale for the whole world (v2.0.1).
- **Round portraits out of line for 52 people**, among them Zhao Yun and Zhuge Liang, in the public v1.5.1 → the last sprite sheet was shorter than the others and was being stretched; every sheet now has the same size.
- **Too many picture files for the host** (509 of 512 allowed) → portraits packed four to a sheet; 305 files with 136 more pictures than before.

## Numbers

- 319 places (104 commanderies, 76 counties, 12 passes, 6 forts, 121 beyond the frontier), 406 named characters, 3 scenarios (184, 190, 200 CE) that open with 37 to 58 powers on the map, play to 280 CE
- 18 frontier peoples and oasis states, 12 distant realms
- 36 technologies in 12 tiers, 12 idea groups with 12 combinations, 111 missions, 5 great clans, 16 edicts, 5 goods, 13 wonders, 12 state works, 13 battle plans, over 230 scripted events
- 454 painted portraits, 98 event scenes, 75 city pictures
- 7,541 interface and content strings, all available in English
- 206 automated tests; batch simulation of whole games; headless-browser QA in both languages

## What's next

The iPhone build, once the prototype has settled. Under consideration: play-tests with people who have never seen the game.
