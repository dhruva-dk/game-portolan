# Portolan

Portolan is a single-player, offline game for iPad in landscape. You own and captain a two-ship racing team of sailing ships crewed by gulls in sunglasses. Each race is a five-minute, 80-ship battle royale on a small planet generated from a seed: 40 teams of two ships. You sail one ship by hand; a hired driver (at first your Uncle) sails the other as a bot. Between races you spend money in a lobby centered on your ship: you hire a driver, a designer and a mechanic, develop and build ship parts and guns, and sign sponsors. The other 39 teams play by exactly the same rules through a seeded policy. One league, ten races a season, seasons without end. You start last with a junk ship and climb. The tone is deliberate comedy: motorsport-team words applied to galleons.

The game generates all its art, sound and worlds in TypeScript and three.js; the tree at `main` imports no asset files. The first two attempts in the history (before the `reset` tag) imported textures and fonts; they were deleted with those attempts, which is why a full clone is large (`git clone --depth 1` avoids it).

## Setup

Requires Node 22.18 or newer, on macOS or Linux (the build script uses POSIX shell syntax). `npm run ios` also needs Xcode and `npx playwright install chromium`, which draws the app icon.

```sh
npm install
npm run build   # type-check and build the web app into dist/ (npm run ios runs this for you.)
npm test        # type-check, lint, format check and about 1,500 node tests (about 80 s)
npm run dev     # play in a browser with WebGPU: Chrome, Edge or Safari 26
npm run sim -- match --seed 1   # run a race headless and print its figures and hash
PORTOLAN_TEAM=<team id> npm run ios   # install on a connected iPad (iPadOS 26); needs Xcode
PORTOLAN_MODE=demo PORTOLAN_TEAM=<team id> npm run ios   # the same, with a staged career and race for showing the game
```

`ios/` is generated, not committed: `tools/app/ios/cli.ts` runs `cap add ios` when
it is missing, then applies every native change and draws the launch screen and
icon. Make native changes there, not in Xcode.

The demo, the project's history, its architecture and its known limits are in
[`evidence/overview.md`](evidence/overview.md). The results the write-up cites,
and how to remake them, are in [`evidence/`](evidence/README.md).
