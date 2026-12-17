# Game Brief: King of Bugs

## In your words
PRD_King_of_Bugs.txt (v0.1, GAT BINUS workshop, 10 Dec 2026; 4 sessions x 20 min, 10-40 high-school students, 1 laptop host + phones as controllers over own hotspot). Source: C:\Users\fmp\Downloads\Documents\PRD_King_of_Bugs.txt
Answer to "Build this?": "build the fast prototype"
After play: "in the test run, when the bug reach the finish line doesnt mean finish designing the level. maybe they are just testing it"
After play: "untuk with phones, generate qr code di host untuk mereka buka url dan join"
After play: "qr not shown"
Quick-question answers: none (all provisional).

**Pitch:** Teams of students build trap-filled levels on their phones, then raid each other's levels as a bug stealing the "Release Build", all projected on one laptop screen.

**Genre:** party game · level-builder / trap platformer

**Controls:** Phone: one big TAP = jump. The bug walks on its own and turns at walls. Spectators press "Hint" to cheer. Host uses buttons: Start, Next, Skip, Reset.

**Question:** Do 10 to 40 students stay hooked through build, raid and results in 20 minutes?

**Hooks:** The level you build is the one others fail on. Builders earn points when raiders die, and a Fair Level bonus punishes impossible levels. The traps are QA and programming jokes.

**Intent:** needs N players (10 to 40) *(you said)*

## Look and references
- Look: 2D side view, one screen per level on a 12x8 tile grid. An 8-bit pixel-art "code editor" world: dark navy backdrop (#0b0e16–#171e30) with neon syntax-colour accents (teal #3ee8d8, amber #ffc94d, magenta #b06bff, green #5df06a). The bug is a chunky pixel beetle with a hard dark outline, the Release Build is a gold pixel package box, and each trap is its own blocky pixel sprite. Signature detail: a small "stack trace" line pops up on every death. Everything is drawn as hard-edged rectangles with integer-scaled pixels (image-rendering: pixelated, no anti-aliasing, no gradients, no rounded corners) — chunky 8-bit console look, all four screens (host, phone, intro deck, debrief deck) share the same dark palette and monospace pixel type. Every figure drawn, no emoji, no plain circles.
- Prompt provenance: restyled from the @aisongman entry (aisongman-461057, "Create a 1-on-1 card game like Hearthstone. Just make it. As best you can. In pixel art style.") of yihui-dev/awesome-opus5-5-videos, with zacxbt's pixel rendering technique (integer scaling, image-rendering: pixelated, no anti-aliasing) from the same collection. *(user-selected)*
- References: King of Thieves (build a level, others raid it, the loop); Mario Maker (build, then prove it clearable). *(inferred (strong))*
- View: 2D · Camera: static, the full grid fits the screen

## First minute
Lobby on the projector with a QR code and a growing name list. A student scans, types a name and is auto-assigned to a team. The host presses Start. The phone shows a 12x8 grid, a budget of points and six trap buttons. They tap a trap, tap a tile and see the budget drop. Hook payoff: they press "Test run", watch their own bug walk into their own trap, and learn the loop by doing.

## Challenge
Trouble arrives at the first raid: levels are built to hurt, and the 45-second timer keeps running after each death. A death restarts from Start and costs time only. Builders score when raiders fail, but a level nobody beats loses the Fair Level bonus, so teams balance cruelty against fairness. Later raids hit harder levels as teams learn.

## Core loop
- Build: place traps within the budget → test-run your own level → you lock it yourself, only after clearing a test run.
- Raid: another team's rep taps to jump through your level in 45 s while teammates cheer with Hint.
- Score: +100 plus time bonus for clearing, +50 to the builder per failed raid, +50 Fair Level bonus.
- Repeat per team, then the leaderboard. The host resets for the next batch.

## Goal & fail state
- The best team on the leaderboard after all raids wins. A raid fails at 45 s. A level can't lock until its builders clear it.

## Features
- [ ] Lobby: QR code, name entry, auto-split into 4 to 5 teams, rejoin by the same name
- [ ] Build phase: phone grid editor, 6 traps with prices, budget, Test run, lock after validation
- [ ] Raid phase: level on the projector, TAP to jump from the phone, auto-walk, 45 s timer, respawn on death, Hint button
- [x] The 6 traps: Debugger Turret 3, Firewall 2, Breakpoint 2, Garbage Collector 3, Null Pit 1, Unit Test Spike 1
- [ ] Scoring and leaderboard: raider, builder and Fair Level points
- [x] Host controls: Start, Next, Skip, Reset session, phase timers (3 / 6 / 8 / 3 min)
- [ ] Basic SFX only

## Your systems
- Teams and rejoin · in the slice *(guessed)*
- Level validation · in the slice *(guessed)*
- Hint cheering · thin stand-in *(guessed)*
- Demo level · in the slice *(guessed)*

## Keep
-

## Avoid
- Accounts, a database, saved levels, character customisation, complex music *(from the PRD's out of scope)*

## Out of scope
- Accounts and permanent level storage: not built
- Character customisation: change it after play
- Music: only basic SFX are built
- Online: LAN on your own network, as you asked: a small local server serves the host and phone pages; not checked (the self-check plays one browser)
- Platform: phone: it runs in a phone's browser, with touch controls built from your words, and no check plays them

## Build order
1. The slice: lobby → build → raid → leaderboard, with bots filling empty seats so one person can test alone. Win by topping the leaderboard. Lose a raid when the 45 s run out.
2. A tuning pass on trap timings and prices.

---
**Kill condition:** if the 10-phone test shows input lag above 150 ms or a phase that doesn't fit in 20 minutes.

**Who it's for / what they feel:** SMA students at a workshop, laughing at traps while learning what QA and level design mean.

**Games you love / don't:** King of Thieves (loop), Mario Maker (build, then prove it).
