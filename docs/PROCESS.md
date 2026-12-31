# How *Fenhe* was made — a design log

I began working out the concept for *Fenhe* (《分合》) on 20 November 2026. The game itself was built on 14–16, 21–25 and 29–31 December 2026, as a conversation between me (Kezhi Wu) and an AI coding assistant (Claude, by Anthropic) working in a cloud development environment. I set the direction, judged every build and decided what came next; the assistant wrote the code, drafted text and ran the checks. This log records each round of that conversation: what I asked for, what was built, what was found, and what I decided.

Quotes are my own messages, translated from Chinese and shortened; many were voice messages, so slips of the transcription have been corrected. The Chinese version of this log is [`PROCESS.zh-CN.md`](PROCESS.zh-CN.md).

---

## The working loop

Every version went through the same loop:

1. **Ask.** I described what I wanted, usually as player experience ("the map is too sparse, I don't feel immersed") rather than as a feature list.
2. **Options.** When a request could go several ways, the assistant laid out choices and a recommendation, and I picked one (style mock-ups, game names, "which system next").
3. **Build.** The assistant implemented the change in TypeScript.
4. **Check.** Unit tests, then batch simulations in which the computer plays every faction for 20–60 games, then a headless browser that plays through the interface and takes screenshots.
5. **Publish.** A playable build went to the same link every time, so I could play the newest version on my phone. The calendar version (v3.0) had a second link of its own until it was approved, and v2.4 stayed untouched.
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
| 14 Dec | v0.8 | Sound effects and music | Everything synthesized live with Web Audio, no audio files |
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
| 23 Dec | v3.0, builds 1–2 | "How should we improve the game next?" On a card: "a calendar that can be paused; make a small sample first"; then "events should not take over the whole screen" | Time runs day by day; events, councils and battle accounts become windows over the map |
| 23 Dec | builds 3–4 | "The tutorial comes last"; the satisfaction of farming; marriage and character interaction in the manner of CK3 | A city and farm screen, governors who manage a city; marriages, children, tutors, temperament, ties and favors |
| 23 Dec | builds 5–6 | "All of these foreign countries", each with its own character and missions from the sources, divided as finely as possible; then their offices, troops, late events and English | 57 realms beyond the Han border playable; 525 places; 260 events of their own; 70 offices, 43 elite troops |
| 23 Dec | build 7 | "Test it again and again, optimize the code, and look for gaps, as a player, as a game designer and as a complete game company" | Layered architecture guarded by a test, a map twice as fast on slow processors, a list of gaps before a release |
| 23 Dec | builds 8–10 | "The animation inside the cities looks too cheap"; 246 pictures, later 276 more; "the city looks rather blurry" | Painted, moving cities; sharp rendering; all portraits redone; three difficulty levels |
| 23 Dec | build 11 | "Events pop up in a heap"; "if the prerequisites are not met, the mission has to be locked" | Events spread over the whole campaign, 68 new everyday events, missions with visible locks |
| 23–24 Dec | build 12 | "The focus now is the mission trees of each country and region"; sample first; "each country can have only one tree" | 82 mission trees, one for each realm, with 3,769 missions |
| 24 Dec | build 13 | "All of the copy is very colloquial … it should be neutral and objective"; then the rest of the game in the same voice | About 14,000 strings rewritten in Chinese and English; this repository updated |
| 24 Dec | v3.0.1 | "It may open in English, but Settings must be able to switch directly to Chinese, and then every page has to change" | The language switch is back in Settings and in the menu of a campaign |
| 25 Dec | v3.1 | "Give the player a complete, detailed walk through every feature, step by step … and teach them to click the terms and use the pin" | A tutorial of thirteen lessons and 215 steps on the real pages |
| 29–30 Dec | v3.2 | "Improve the architecture of the whole game, as a software architect would … so that later updates are easier" | Code in ordered layers, a calendar that no longer stalls, saves that upgrade themselves, a serious bug in the year 200 removed |
| 30 Dec | v3.3 | "Think about which direction to take next to improve the game as a whole"; then "if a country conquers too fast, a coalition forms … bring in this idea and improve on it a little" | Wariness and coalitions, strain within large realms, fiefs, great upheavals: a late game that stays open |
| 30 Dec | v3.4 | "First A, then C and D, side by side" (A: the late game; C: the phone; D: battles to see and hear) | Every page laid out at the real size of a phone, options next to each other, battles played as moving scenes with sound |
| 31 Dec | v3.5 | "Have another look and strengthen the gameplay … it could move closer to *Europa Universalis IV*"; then, on a card with four packages, "all four, in order" | War goals, land that is occupied before it is owned, treaties priced place by place, registers for new land, unrest |
| 31 Dec | v3.6 | The second package | Spy networks, fabricated claims, forged reports, rivals and ascendancy |
| 31 Dec | v3.7 | The third package | Vassals with disaffection, four grades of tribute, absorption over years, foreign backing |
| 31 Dec | v3.8 | The fourth package | Twenty map modes, with the numbers written on the map and a tooltip for each |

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
- **v0.8.** *"Add sound effects and background music."* Every sound — guqin and pipa (Karplus–Strong plucked strings), xiao flute, bells, gongs, war drums — is synthesized live in the browser; the music improvises on the pentatonic scale and changes between peace, tension and war.
- **v0.9.** *"Give the characters portraits."* Procedural woodcut portraits, seeded by each person's id, that age, and change with office and rank.

## Phase 4 — Systems, one at a time (v1.0–v1.3, 14–15 Dec)

I asked: *"Following EU4, Victoria 3, HOI4 and Civ 6, what do you suggest we add or change next?"* The assistant proposed four packages on a decision card. I took them in order:

- **v1.0 — the war trio** (my pick): supply lines traced from granaries, *field hosts* that command several armies toward one goal, negotiated peace terms (land, indemnity, vassalage, hostages), and a *threat* score that makes neighbors band together against a runaway power.
- **v1.1 — "continue with B": great clans and edicts.** Five interest groups (scholar-gentry, local magnates, military families, kin and consorts, Daoist sects), each with influence and favor; fifteen edicts in five categories; clans that riot when angry; a granary cap so grain cannot pile up forever.
- **v1.2 — "continue with C": goods, trade routes and wonders.** Salt, iron, horses, silk and copper; trade routes whose value depends on distance, markets and what the other side lacks; 13 wonders, six ancient sites to restore and seven to build.
- **v1.3.** Two problems I found while playing: a mission ("The Little Conqueror Does Not Die") still completed after Sun Ce had died, and late in the game the computer sat on huge treasuries and prestige climbed past 3,000. Missions now cancel the moment they become impossible; army pay rises with the years and with technology; prestige above a rank-based cap decays.

Each of these was checked by running the computer against itself: for example, after v1.3 the largest late-game treasuries stopped growing at about 20–25 thousand and army pay settled at 30–40% of income.

## Phase 5 — Identity (v1.4–v1.4.1, 15–16 Dec)

- *"Name every faction the way history names it. Don't start yet — first redesign the game's name and the title screen, and generate images for me to choose."* The assistant produced four title-screen designs and four names. I chose **A, the ink-wash scroll**, and the name **分合 (*Fenhe*)**, from the opening line of the *Romance*: "The empire, long divided, must unite; long united, must divide."
- *"Call separatist factions 'lord + host', e.g. Liu Bei's Host. Change the in-game UI to match. In some periods several warlords share a small area and their names overlap on the map, which looks bad — optimize the logic."* Rebel and tribal groups keep their historical names; kingdoms take their historical dynastic titles; the map labels are laid out along each territory's main axis and shrink, move or hide rather than overlap.
- *"Give me the AI image prompts for every historical figure; I'll have another AI generate them."* → 352 prompts in a spreadsheet, about 56 famous figures described from the sources. I generated the first three packs (126 portraits), and they went into the game as v1.4.1; the fourth pack (226 more, 16 Dec) completed all 352. To stay under the hosting limit on file count, the round heads were then packed into four sprite atlases.

## Phase 6 — Interface redesign, UI2 (16 Dec)

I sent 13 reference designs and wrote: *"For reference — you don't need to accept this design wholesale. Tell me what images you need. Design it yourself first, don't start building, and show me a few in-game screenshots of your redesign; start only after I approve."*

- **Round 1.** Light paper top bar with cinnabar hairlines; the eleven-button bottom bar replaced by four groups in the lower left — **政 Realm, 军 War, 人 People, 略 Plans**; a softened ink-wash map with double-line rivers and brush-line mountains; banners on armies; portrait cards; big portraits on events.
  My feedback: *"Overall it works, but the fonts aren't unified and feel odd. I like the brush font on big event titles and names, but the other default fonts are strange. The round 'Next season / Handle events' button in the lower right doesn't fit the overall style."*
- **Round 2.** One rule for type — brush calligraphy only for titles, names, faction names, era names and large map labels, one regular script face for everything else; the round button became a square cinnabar seal.
- **Round 3.** My feedback, in full: historical actions such as "Feast the Court" keep the brush font, the rest uses a regular *kai* script; people without a post should read "unemployed" (赋闲); the reward/ennoble buttons were too big; probabilities should read like **"odds eight in ten"** (胜算八成), not "success rate about 80%"; text slightly classical but easy to read; **no extra hints scattered on the UI — fold all of them into one Paradox-style tooltip**; no decimals anywhere; grain, horses, cavalry and troops on the real scale of the late Han. *"Think first; start only after I confirm."*
  The assistant wrote a proposal; I chose the free AR PL UKai typeface (the system Kaiti font's license does not allow embedding in an app) and added: *"Don't over-emphasize balance and the historical course. This is a single-player PvE historical fantasy, not a history simulator."*
  The result: a display layer that converts engine numbers into historical units (one battalion = 1,000 men, one grain point = 10,000 bushels), a single tooltip system with nested keywords and pinning, about 100 codex entries, and about 120 events rewritten in plain classical-flavored prose. I approved this round.

## Phase 7 — English and this portfolio (16 Dec)

*"OK, implement it. Then add English in the settings. The English interface must be entirely English and the Chinese interface entirely Chinese. The English text must carry the spirit of the Chinese, not be a simple machine translation."*

The game's engine keeps writing its records in Chinese; English is applied at display time. The pipeline:

1. A script walks the TypeScript syntax tree and extracts every Chinese literal and template — **4,508 strings, about 36,000 characters** — each with a stable id.
2. Names of 352 people and 372 places are romanized with Hanyu Pinyin and then hand-corrected where convention differs (Lü Bu, Langya, Goguryeo, Lake Dongting).
3. The assistant translated the strings one by one in a consistent register, following my rules for terms: offices as the field translates them (Administrator, Inspector, Governor), resources in period units (bushels, cash, men), event prose kept close to the cadence of the original, and *"odds eight in ten"* rather than percentages.
4. At runtime a translator looks up whole sentences first, then templates with placeholders (with backtracking when two placeholders sit side by side), then splits multi-sentence text at sentence boundaries that respect brackets and quotes.
5. A headless browser played five scenarios in English and collected any Chinese left on screen. The first pass found **3,174** leftovers (mostly text the UI assembled from pieces); the last found **none** apart from deliberate cases, and a reverse pass checked that the Chinese interface shows no English.
6. English got its own typography (EB Garamond and Cormorant Garamond), a title screen with the calligraphy painted out of the background and the name set in Latin capitals, and compact numbers (2,660k) that fit the top bar without decimals.

Then: *"Put together a public GitHub portfolio repository for admissions officers and interviewers, not for sale. No open-source license. README based on our conversation and the product, with the tech stack and how to run it, and fill in whatever else is missing. Emphasize information design and user experience. Describe my role clearly. Check for keys, accounts and private files. Attach a playable build to a Release."* That request produced this repository and this log.

## Phase 8 — Polish, rivals, people (v1.6–v1.9, 21 Dec)

*"Next, let's discuss what else the game needs, and which interactions should be better."* The assistant offered four directions on a decision card. I picked polish first, then a few minutes later: *"Just start on 1, 2, 3 and 4."*

- **v1.6 — polish.** Every season opens with a report that separates *ours* from *the realm*. Five automatic season saves, three manual slots, and a button to step back a season. A check before the season ends lists what has been left undone. Each page explains itself the first time it is opened, and never again.
- **v1.7 — rivals and people.** A strategist and a chief clerk bring proposals; taking or refusing them moves their loyalty. Sworn brotherhood, betrayal, regents for a child lord, in-laws and heirs became chains of events. Rare moments such as Mount Dingjun, Yiling and Jieting now depend on the situation rather than on a fixed year, and turned up in most simulated games instead of almost none.
- **v1.8 — towards the iPhone.** A Capacitor project, bundled fonts so nothing loads from the network, and safe areas for the notch. That project is not in this repository and has not been confirmed on a device.
- **v1.8.1 — a bug that looked like balance.** The computer's Cao Cao rarely rose from the 184 start, and tuning did not fix it. The cause was the order of two lines: an event killed a lord before handing over his land, so the "no heir" rule gave it to a neighbor first. With that fixed, Cao Cao became the largest power in 15 of 24 simulated games instead of 1 of 12.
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

## Phase 11 — A calendar (v3.0, builds 1–4, 22–23 Dec)

I asked again how the game should be improved, and then sent a long voice message. The historical sources should be checked first; the overseas regions should be playable, with their own places and native titles; marriage partners should have portraits; and the seasonal turns felt strange, so perhaps time should run in years, months and days as in *Europa Universalis IV*. *"Think it over, make suggestions, and let's discuss."*

The assistant came back with a proposal, the sources behind it, and a card with the options for time. I chose **"a calendar that can be paused; make a small sample first"**.

- **Build 1.** A season became 90 days. An army covers thirty *li* a day, so neighboring cities are mostly 8 to 20 days apart; a siege assaults every ten days; orders can be given at any time, also while the calendar is paused. In twelve simulated years, cities changed hands at about the same rate as before, so the balance held.
  My feedback: *"Good, this direction is right. From now on an event should not take over the whole screen. Let it pop up around the middle, as in Europa Universalis. See whether anything else needs the same change."*
- **Build 2.** Events, proposals, councils and battle accounts became windows over the map. They can be folded to look at the map first. A double click on a city highlights its whole commandery, which I had asked for in between. Income and army pay are settled each month.
- *"No hurry with the tutorial. I want to do it after everything else is in place."* In the same message I asked for richer marriages in the manner of *Crusader Kings III*, for the satisfaction of farming, and for every foreign country.
- **Build 3.** The city page became a picture of the land: plots to improve, buildings to raise, a monthly yield, and a governor who can be put in charge.
- **Build 4.** Marriage partners became people with a family, a temperament and a portrait. Children grow up with tutors. Every relationship lists its reasons, and there are open and covert ways to act on it.

## Phase 12 — Every realm playable (v3.0, builds 5–6, 23 Dec)

- **Build 5.** 57 peoples and states beyond the Han border became playable. The map grew from 319 to 525 places, with local names for the people who live there and the names of the Chinese histories for everyone else. The realms received 184 events of their own. Where history split a state, the game does as well: the Year of the Five Emperors can break Rome into three. A ruler whose name is not recorded is called by title; no names were invented. The sources are listed in [海外史料.md](海外史料.md).
- I asked: *"The events of the later years: not only China's. Have you added them for the other countries too?"* They ended early, so **build 6** added 76 late events overseas (Ardashir and Shapur, the Goths on the Danube, Himiko's successors), late wars, 70 offices and 43 elite troops with their own names, and English for all of it.

## Phase 13 — Testing, speed and pictures (v3.0, builds 7–10, 23 Dec)

While I prepared pictures, I asked for a full review: *"Test it again and again, optimize the code, and look for gaps … From the point of view of a player, a game designer and a complete game company, what is the game still missing? Improve the architecture as well."*

- **Build 7.** The code was sorted into four layers; a test now fails if rules or data refer to the interface, or if modules refer to each other in a circle. All cached figures live in one place. On a processor slowed to a quarter of its speed, dragging the map rose from 25 to 49 frames per second and the running calendar from 20 to 40. The assistant also wrote a list of what a commercial release would still need: a tutorial, tests on a device and with outside players, a privacy page, and more.
- *"The animation inside the cities looks too cheap. Does it need textures? Give me prompts and I'll generate the pictures."* I returned 246 pictures the same evening. **Build 8** composes a city from them as one scene, with travelers, herds, smoke, water, weather, night, building sites, and a hostile camp during a siege.
- *"The city is fine, but it looks low in resolution, rather blurry."* The pictures were being reduced in three separate places and then enlarged. **Build 9** draws at the real resolution of the screen, and adds three difficulty levels.
- Then came another 276 pictures. **Build 10** redid all 657 portraits from the originals at a larger size, and gave the streets local people: togas and legionaries in Rome, camels in Persia, elephants in India.
- I postponed the phone version again: *"Don't package it for iPhone yet. Keep developing the prototype; I'll tell you when to move to iPhone."*

## Phase 14 — Pace and locks (v3.0, build 11, 23 Dec)

Two things bothered me while playing. *"Events pop up in a heap right after the start of each month. Spread them out evenly … Don't throw a pile of events at the player early on and have none left later. Only specific ones, such as the Three Visits, belong to a fixed time."* And: *"Some missions could be pursued although their prerequisites were not met. That can't be. The mission has to be locked, and unlock only when the prerequisites are met."*

- The assistant looked first at where the heaps came from: events were created when a season was settled, so nearly all of them appeared on the 1st, 3rd or 17th of a month. In test games played by the computer as three realms (measured again on 25 December), those three days held between 85% and 98% of all events, and five years could bring as few as 6 or as many as 64. Events now pass through a pacing layer: at least eight days apart, urgent ones two, about seven a year through 280, with those that depend on history or on earlier choices keeping their place. 68 new everyday events fill the quiet decades. In the same tests, no day of the month now has more than a tenth of the events, and every five years bring between 35 and 40.
- Every mission lists its prerequisites, and what is missing is written in red. A mission under way pauses when a prerequisite is lost, and is canceled only when it has become impossible.

## Phase 15 — Mission trees and one voice (v3.0, builds 12–13, 23–24 Dec)

*"The focus now is the mission trees of each country and region. They have to be interesting and fun; they give the player a direction for the later game … Don't start yet. Do the research first, then pick some of the main powers, design a sample and show it to me."* I named two references for the richness I wanted: a large mission mod for *Europa Universalis IV* and the national focus trees of *Hearts of Iron IV*.

The assistant studied how those trees are built, read the sources again, and made a sample with three realms: Cao Cao, Goguryeo and Rome. I reviewed it at midnight:

- The direction and the structure were right.
- *"Rewards such as claims or permanent modifiers would be better."*
- The endings were unclear. *"Does the game simply end when it is completed, with a different closing screen, or what is it?"*
- *"All of the copy is very colloquial. It does not read like the neutral, objective statements of a game … it sounds very much like AI."*

The second sample followed written rules: third-person statements, the historical fact first and the effect second, fixed terms, no address to the player. Rewards were divided into six kinds, each with its own seal. Endings became two kinds with a label. I approved it an hour later: *"Good. The writing is fine now."* I added one more rule: *"Each country can have only one tree."*

- **Build 12.** 82 trees, one for each playable realm: 131 missions for Cao Cao and for Liu Bei, 114 for the Sun family, 96 for Yuan Shao, 71 for Rome, 67 for Goguryeo, and at least 31 for the smallest. Altogether 3,769 missions, 405 endings, 3,213 permanent modifiers and 632 claims. The targets were set by measurement: the computer played all realms for decades, and missions that would have been completed within a year or two were raised.
- **Build 13.** I asked for the rest of the game's text to be rewritten in the same voice, and for this repository to be updated afterwards. About 14,000 strings changed in both languages: events, battle accounts, tooltips, biographies, openings. The English pages were laid out again, and random clicking (more than 10,000 clicks) confirmed that no page breaks and nothing is left untranslated.

## Phase 16 — The tutorial (v3.1, 25 Dec)

I had held the tutorial back until everything it teaches was in place. On 25 December, after releasing v3.0.1, I asked for it: *"Take the player through every feature, step by step and in full detail, so that nobody is left wondering how to play or how to get started … The terms can be clicked, and there is the pin; teach them to use that too. Make the tutorial as detailed as possible."*

- **Inventory first.** Every page, button and panel was listed, then divided into thirteen lessons: six basic ones (the map, time, terms, cities, people, armies) and seven advanced ones (war and peace, diplomacy, missions and statecraft, commerce and court, household, events, the late game).
- **Real pages, prepared positions.** Each lesson opens its own small campaign in You Province in 184. The neighbors stand still, checks succeed, and the saved campaign is left alone.
- **A step is finished by doing it.** A red frame shows where; the card says why. If the wrong page is open, the frame first points the way back.
- **Terms and pins.** The third lesson teaches the tooltips: open, pin, follow a term to the next level, close. All 138 terms come up somewhere in the lessons.
- **Checked by walking it.** A script followed the red frame through all 215 steps with a mouse and by touch, in both languages. It found a frame hidden behind tooltips, a card covering its own target, a button under a toolbar, and several English sentences assembled in the wrong order; all were corrected.

## Phase 17 — Architecture, smoothness, stability (v3.2, 29–30 Dec)

On 29 December I asked for a pass over the code itself: *"Improve the architecture of the whole game, in the role of a software architect, so that it runs more smoothly and later updates are easier. Remove the unnecessary, redundant code along the way and fix bugs, so that the game becomes smoother and more stable … up to commercial grade."*

- **The rules were locked first.** Eight games with fixed seeds were recorded season by season. After each change to the code they were played again and had to match the record to the letter, so moving things around could not alter the game without being noticed.
- **Layers.** The engine is now ten folders and the interface twelve, each allowed to refer only to those before it, and a test enforces the order. What happens in a day, at the end of a season and in the turn of a computer player became three lists of named steps. Each kind of change, such as a city changing hands or an officer changing sides, goes through one function.
- **A calendar that does not stall.** The work of a heavy day is cut into slices of a few milliseconds and spread over several frames. Long lists draw one screen first and the rest afterwards, and saves are compressed piece by piece. With the processor slowed to a quarter of its speed, in a campaign twelve years old, the fastest setting rose from 16 to 34 frames per second, and the longest pause at normal speed fell from 0.39 to 0.08 seconds.
- **A faster start.** The map and the mission trees are prepared while the player is still on the title screen. Returning to a saved game takes 0.7 seconds in place of 1.5 under the same conditions, and the page *Choose a Lord* opens in 0.25 seconds in place of 2.
- **Faults stay small.** If one step of a day fails, it is recorded and skipped. If the running game cannot be read, the newest readable automatic save is opened and the player is told. Saves from the previous version are upgraded when they are opened.
- **A serious bug came to light.** In the year 200, whenever the computer played Cao Cao, his mission tree completed the Battle of Guandu and the raid on Wuchao on the first day. A player who chose Yuan Shao began with three fifths of the army and two fifths of the grain, and two generals had already changed sides. Computer players now wait for the same dates and terms as the player.
- **English filed by source.** Every English line is now kept under the source file it belongs to, with the Chinese beside it. The search that went with this found nearly a hundred missing or wrong lines, among them the Ma clan, which had been rendered as "Lady Horses".
- **Closing the page no longer changes the game.** Reopening a save used to lose the bonuses of offices granted by the mission tree until the next season, and it reshuffled the year's deaths and debuts. A saved game now plays on exactly as if the page had never been closed. A test loads a save into a fresh copy of the engine and compares every number.
- **Checked again.** 867 automated tests, 40 games played by a script and searched for impossible data, about 10,000 random clicks and all thirteen lessons, in both languages, without an error.

## Phase 18 — A late game that stays open (v3.3, 30 Dec)

On the morning of 30 December I asked for a direction and not for a feature: *"Think about which direction to take next to improve the game as a whole."* The assistant measured before it answered. In 42 games played by the computer from 200 CE, 23 were decided within fifteen years and 28 within thirty-six, and only 4 still had three comparable powers at the end. When a script played in my place for five games of forty years, 57% of the years after the twentieth passed without a battle for the player's realm. The answer was a one-page note with four directions: the late game, play-tests with a few people, reading and pressing on a phone, and battles to see and hear. I chose the late game first, then the phone and the battles together.

I also named the first idea: *"I remember that Europa Universalis IV has something called a coalition: if a country conquers too fast, a coalition forms and limits how much it can expand in a short time. You could bring in this idea and improve on it a little."*

- **Wariness and coalitions.** Every realm keeps a measure of its wariness toward each of the others. Fast conquest adds to it and fades with time; great size and land taken from others do not fade. Three realms at 50 can form a coalition. An attack on one of them is then a war with all, and a coalition that feels strong enough attacks together after a season's notice.
- **What was developed further.** The player is told beforehand who would pass 50. A coalition can be taken apart one member at a time, with an envoy sent to explain, a gift, the return of land or a separate peace. Standing up to an attack lowers everyone's wariness. The player can also join a coalition, lead it or propose one.
- **Strain within.** A realm that has grown too large pays for it at home: border commanderies withhold taxes, and generals break away. Each case is put to the player first. Distant cities can be granted to relatives or generals as fiefs, and count as vassals from then on.
- **Great upheavals.** From 206 on, every twelve to sixteen years, one of five kinds, such as *The Contested Mandate* or *The Lords Convene*. The news arrives half a year ahead; when the day comes, each realm chooses a side and borders move.
- **The root of the quiet years.** Large realms were nearly always at war with some small neighbor. Their war weariness therefore never fell, and they did not dare to begin anything else. Skirmishes no longer add to it.
- **Measured again.** Of 20 new computer-only games from 200 CE, 2 were decided within fifteen years and 3 within thirty-six; the old rules gave 7 and 15 of 20. Two comparable powers remained at the end of 17 games (5 before) and three at the end of 7 (none before), and the largest realm held 47% of China on average in place of 66%. When the script played in my place again, the quiet years after the twentieth fell from 57% to 14%.

## Phase 19 — The phone, and battles to watch (v3.4, 30 Dec)

- **Measured first.** Fourteen pages were measured at the size of a phone. Between 7% and 52% of the text on a page was smaller than 11 points, because the whole interface was drawn at one fixed size and then scaled down.
- **The layout follows the screen.** The interface now takes the real size of the screen. On a phone every page and window was laid out again at full size, with content first and explanations folded. The map runs behind the camera cutout. Tablets and computers show more of the same page. No text is smaller than 11 points on any of the fourteen pages.
- **Options that could not be pressed.** Measuring every window brought an older fault to light. In all 40 mission windows with three or more options, at least one was partly cut off, and in 22 of them the last one lay entirely outside the window, on every screen size. On a phone the options now stand next to each other. All 465 windows with a choice were measured again on three kinds of screen, and nothing is cut off.
- **Battles as scenes.** The account of a battle already existed as text. Each sentence now carries a code for what it describes, and a moving scene plays it: the night raid in the dark, the fire with the wind, the flood at the walls, the open gates of an empty city. Drums, horns, hooves, blades, arrows and fire are synthesized like the rest of the sound. The figures are cut from the woodcut troop pictures. I asked for prompts so that I can make paintings and music for these scenes myself.
- **English, once more.** Before this repository was updated, the English of more than 9,500 sentences from test games was translated again and compared. About a dozen kinds of sentence had been put together in the wrong order, so that "Sun Quan's army marches west" had become "marching west of Sun Quan's Host". They are now translated as whole sentences, and two new tests watch over them.
- **Checked again.** 905 automated tests; eight reference games that match to the letter, since the rules did not change; about 4,700 random clicks; the text of 503 events measured on a phone; all thirteen lessons in both languages, without an error.

## Phase 20 — Wars with an aim (v3.5, 31 Dec)

On the morning of 31 December I turned from the interface back to the rules: *"Have another look and strengthen the gameplay. It could move closer to the way Europa Universalis IV works."* The assistant compared the two games system by system and grouped what was missing here into four packages: how a war ends and how new land is digested; what two realms can do to each other in times of peace; vassals with a will of their own; and a map that can be read without opening a page. It asked which one should come first. I chose to do all four, in that order. For each package it first read how the original system works, then proposed what to change for this game, and whenever the rules had changed it let the computer play another 20 games.

- **The gap.** A captured city used to pay nine tenths of its taxes in the first season. A treaty was a choice between a few totals, and the way a war ended had nothing to do with the way it began.
- **A cause and a goal.** Each cause of war names what has to be achieved: hold a commandery, take a capital, or defeat the armies of the enemy. Once the goal is reached, the war score rises every season. If it is still out of reach after a year, the score moves toward the defender.
- **Occupied is not owned.** Land taken during a war still belongs to its former realm in name. It pays a fifth, raises no troops, and causes no wariness until a treaty hands it over.
- **A treaty with prices.** Every place has its own price, and whatever is not written into the treaty goes back. The window shows how much the other side is still missing and why, and it can draft the terms the other side would accept.
- **Registers.** New land has to be entered in the household registers. This takes ten seasons as a rule; until then the land pays four tenths and raises no troops. A realm that takes more than its officials can handle loses support everywhere, and a discontented city without a garrison may rise and return to its former realm.
- **Measured.** Of the wars between the lords of Han China in the first fifteen years of a game, 48% now ended with terms, against 9% before, and 19% ended with the destruction of one side, against 48%.

## Phase 21 — Spies, claims and rivals (v3.6, 31 Dec)

- **Where a cause comes from.** An agent builds a network in another realm, faster if the agent is clever and slower if the other side has a good adviser. Beyond a depth of 20 the network shows the troops of that realm, and it helps sieges and schemes. It can be spent on a claim to a commandery, on unrest in a city, or on a forged border report that raises the wariness of the neighbors.
- **What was changed.** The agent is an officer of the realm, who may be caught and then recruited, released or executed by the other side. A retainer can be hired where nobody can be spared. The forged report is an addition of our own, and it ties the spies to the coalitions.
- **Rivals.** A realm can name up to three rivals. Success against them raises its ascendancy, which adds to prestige, morale and loyalty. The old grudges of the period, such as Yuan Shao against Cao Cao in the year 200, are in place from the start.
- **A number that was wrong at first.** The first version of the forged report had no limit, and the computer players used it so often that a game saw 3.7 coalitions on average. A report about one realm is now believed only once in two years, and the average came back to 1.6.

## Phase 22 — Vassals with a will of their own (v3.7, 31 Dec)

- **Disaffection.** Every vassal has a measure from 0 to 100, and each reason is listed: its strength beside the overlord, the combined strength of all the vassals, favor, legitimacy, kinship, hostages, and the years it has served. From 50 on, a vassal keeps its troops at home, pays half, and may revolt. The human side follows the sources: Zang Ba and other commanders sent their families to Ye as hostages (*Records of the Three Kingdoms*, book 18).
- **Tribute in four grades**, from none at all to a quarter of the income. The heavier the grade, the higher the disaffection.
- **Absorption takes years.** It used to be a single act. It now requires three years of service, takes from two years to more than five, costs prestige every season, stops when the relationship turns bad, and alarms the other vassals.
- **Foreign backing.** Another realm can promise in secret to join a revolt. The promise may leak, and a promise that has leaked is a cause of war. The player can be on any side of this: the overlord, the backer, or the vassal in search of one.
- **Measured.** In a game of thirty-six years, vassals now revolt about four times in place of two, and about four of them are absorbed in place of eight. The balance between the large powers hardly changed.

## Phase 23 — A map that can be read (v3.8, 31 Dec)

- **From nine map modes to twenty**, in four groups: territory, diplomacy, home affairs and war. The color gives the grade, and the number behind it is written under the cities. In the modes of diplomacy it stands under the capital of each realm.
- **The tooltip follows the mode.** Pointing at a place, or holding a finger on it, lists the account behind the color: where support comes from, what a city can feed, what one realm thinks of another. Before this version a player had to open one city after another.
- **From the position of another realm.** The four modes of diplomacy can be seen as any realm sees them, which shows, for example, whom a neighbor fears.
- **Colors that hold up.** Each set of colors was measured under simulated color blindness, and the worst grade is also striped.
- **A warning below the edge.** While taking the pictures for this repository, the assistant found that on a phone the lines on legitimacy and wariness in the declaration of war had to be scrolled into view, above all in English. They now stay in place at the foot of the window.
- **Checked again.** 983 automated tests; eight reference games that match to the letter, since the rules did not change from version 3.7; every map mode read by mouse and by touch in both languages; all thirteen lessons; about 2,500 random clicks, without an error. With the processor slowed to a quarter of its speed, the map moves as fast as before.

---

## Decisions that shaped the game

| Decision | Made by | Why |
|---|---|---|
| Three Kingdoms, commercial ambition | Me | Era I know and care about |
| History as skeleton, *Romance* scenes as branching events | Me | Recognizable moments without locking the player into history |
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
| From seasonal turns to a calendar that can be paused | Me (decision card), after a sample | Seasonal turns felt strange: an army moved one commandery a season, and everything happened at the same moment |
| Every realm beyond the border playable, with native titles | Me | The overseas regions should offer an experience of their own |
| Events in a window in the middle of the screen | Me | An event should not take over the whole screen |
| One mission tree for each realm, and only one | Me | A Han warlord should not carry missions that belong to another realm |
| Missions reward mainly permanent claims and modifiers | Me | The reward lasts for the rest of the campaign |
| Neutral, objective text throughout | Me | Colloquial text read oddly in a game of this kind |
| The tutorial comes last | Me | Everything it teaches should be in place first |
| The tutorial covers every feature by doing, not by reading | Me | A new player should never be unsure what to do next |
| Rework the architecture of the whole game | Me | Later updates should be easier, and the game smoother and more stable |
| The late game first, then the phone and the battles | Me, from four directions the assistant proposed | The measurements showed games decided early and quiet years late |
| Coalitions against fast conquest, with improvements | Me | To limit how much one realm can take in a short time |
| Four packages of rules in the direction of *Europa Universalis IV*, each adapted | Me (decision card), from a list the assistant drew up | To strengthen the gameplay: war, peace, vassals and the map were thinner than the other systems |
| Fantasy over simulation | Me | It is a PvE game; enjoyment comes before strict historical accuracy |

## Problems we found and how they were solved

- **Stalemate in the paper prototype** → three fronts and Yuan Shao's succession crisis.
- **Money and grain with nothing to buy** → buildings and policies (v0.2), then clans and edicts, a granary cap, trade, wonders, and rising army pay.
- **Yuan Shao too strong or too weak** depending on version → measured over 20–60 simulated games per change. In the latest check, 20 computer-only games from 200 CE, Yuan Shao's side ended as the largest power in China in 15 and Cao Cao's in 5, and Xu You defected to Cao Cao in 16. The course of history is possible and not guaranteed.
- **Missions completing after they became impossible** → explicit failure conditions.
- **Faction names like "荀和"** (random names inherited by a dynasty) and anachronistic Warring States titles → historical naming rules.
- **Map labels overlapping** in crowded periods → a label layout that rotates, shrinks, moves and finally hides labels.
- **Fonts that didn't belong together** → a two-face rule in Chinese and in English.
- **Assembled UI text that no dictionary could translate** ("Yuan Shao's Host (stores 5,618k) · Odds 7 in 10") → template matching with backtracking, sentence-level splitting and a reverse check in the browser.
- **The computer's Cao Cao stayed small** → not a number to tune but a bug in the order of two steps (v1.8.1).
- **A long game with nothing at the end of it** → state works, late events, early endings and a verdict (v2.1).
- **Distant lands squashed on the map** → one scale for the whole world (v2.0.1).
- **Round portraits out of line for 52 people**, among them Zhao Yun and Zhuge Liang, in the public v1.5.1 → the last sprite sheet was shorter than the others and was being stretched; every sheet now has the same size.
- **Too many picture files for the host** (509 of 512 allowed) → portraits packed four to a sheet, later nine; the game now has more than a thousand pictures in 507 files.
- **Everything happened on the first day of a season** → a calendar, with its own day for each siege, each decision of the computer players and each event (v3.0).
- **Events in heaps early on and none later** → a pacing layer and everyday events (build 11).
- **Missions that could be started too early** → prerequisites, years and conditions are all checked in one place, and the reason is shown (build 11).
- **Slow map on weak processors** → while a finger moves the map, the finished picture is moved, and it is drawn again when the finger stops (build 7).
- **Blurry cities** → pictures were reduced three times before being enlarged; now they are drawn once at the resolution of the screen (build 9).
- **Overseas scenes painted with Han clothing**, because the prompts had not named the place → prompts now open with the place and the local dress, and every picture is looked at before it is assigned.
- **Text that sounded colloquial or machine-written** → written rules, a sample approved by me, a script that flags forbidden phrases, then a full rewrite (builds 12–13).
- **A blank page on slow connections** while several megabytes of script arrived → the page now shows the title first and loads the script last.
- **A missing language switch**: it was taken out of Settings during the change to the calendar and not put back. I found this when I opened the web version → it is now the first line of Settings and of the campaign menu, and a test fails if any module is written but not used (v3.0.1).
- **Lost days**: leaving through the menu or closing the page while the calendar was running returned to the last pause → the game is now saved whenever a page opens, every eight seconds while time runs, and at the moment the page closes (v3.0.1).
- **Yuan Shao lost two fifths of his army on the first day** whenever the computer played Cao Cao, because the computer's missions could be completed at once → they now keep the same calendar as the player's, and a completed mission of a computer player no longer takes troops or grain from another realm (v3.2).
- **Busy days stopped the screen** for up to 0.4 seconds in a long campaign → the day is cut into slices of a few milliseconds (v3.2).
- **Games decided within fifteen years, then decades of quiet** → coalitions, strain within large realms and great upheavals; skirmishes with small neighbors no longer wear a large realm out (v3.3).
- **Text too small on a phone** → the interface takes the size of the screen and is no longer scaled down to fit (v3.4).
- **An option that could not be pressed**, because it lay outside the window → every window with a choice was opened and measured on three kinds of screen (v3.4).
- **Two battles in one account**: when armies met twice at the same place in a season, the report mixed the two and could stamp a victory on a retreat → each account now keeps to a single battle (v3.4).
- **English sentences put together in the wrong order** → whole sentences are translated as whole sentences, and 9,500 lines from test games were compared (v3.4).
- **A captured city that paid like an old one at once** → occupation, treaties priced place by place, and household registers (v3.5).
- **Wars that went on until one side was gone** → a goal for every war, a score with three visible parts, and terms the other side can accept (v3.5).
- **Too many coalitions** after forged border reports → a report about one realm is believed only once in two years (v3.6).
- **Vassals that could be swallowed in one act** → disaffection, tribute in grades, and absorption over years (v3.7).
- **A lesson that could not go on**: *Next* and *Skip this step* share one place on the card, so a click that arrived just after the lesson had moved on by itself skipped the following step, and the step after that could not be done → such a click is ignored, a skipped step can be carried out later, and a step that cannot be done says so (v3.8).
- **A map that showed grades and no numbers** → numbers under the cities and an account for every place (v3.8).
- **Two realms with nearly the same name**, such as a second Parthia called "Parthia of Parthia" → a realm that splits off is named after a direction, a province or its capital, whichever is still free (v3.8).

## Numbers

- 525 places: 211 commandery seats, 212 counties, 12 passes, 6 forts and 84 settlements of frontier peoples; 281 of them lie outside Han China
- 760 named characters; 3 scenarios (184, 190, 200 CE) that open with 73 to 93 powers on the map; play to 280 CE
- 82 playable realms: 25 powers of Han China across the three scenarios, 57 beyond the border
- 82 mission trees: 3,769 missions, 405 endings (243 that let the campaign go on, 162 that close it), 431 crises, 36 hidden missions, 3,213 permanent modifiers, 632 claims
- 614 scripted events, 261 of them overseas
- 36 technologies in 12 tiers, 12 idea groups with 12 combinations, 5 great clans, 16 edicts, 5 goods, 13 wonders, 12 state works in 4 stages, 13 battle plans, 5 kinds of great upheaval, 70 offices and 43 elite troops of foreign realms, 20 map modes in 4 groups, 3 difficulty levels
- 657 painted portraits, 201 event scenes, 125 city pictures, 58 troop pictures, 30 landscapes
- 15,023 interface and content strings, all available in English
- About 73,000 lines of TypeScript, of which 27,000 are mission trees in their own notation
- 983 automated tests in 46 files; batch simulation of whole games; headless-browser checks in both languages

## What's next

Paintings and music for the battle scenes, and the iPhone build. Under consideration: play-tests with people who have never seen the game.
