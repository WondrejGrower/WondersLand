# Browser verification · 0.3.1

- npm build succeeds and generates the actual browser client in dist (~85 KB
  before transfer compression, including configuration and public sample).
- npm test: 14 unit/integration checks pass for mapping, queue, resets,
  cumulative progression, rewards/training, physics caps/fuel, transaction
  identity, migration/recipes, research/classes, cancelled selection,
  milli-coin accumulation, Worker API allowlist/failure and canonical redirect.
- Native version: QtTest 25 passes and Python 3 passes; see JOURNEY_VERIFICATION.md.
- Actual Chromium browser journey passes: creation with letter input, both
  direction key sets, held E cannot select on the next screen, portal,
  three skills, run, exact collision TXID, next run at 0 m, camp, station
  purchase, live English/Czech change and persistence after character reset.
- Native schema-3 progress import is checked through the browser's file input
  and keyboard confirmation, retaining coins and stat level. Export is available.
- Browser resize/click positions exercised at 1280×720, 1366×768, 1920×1080,
  640×520; an additional render at 2× device pixel ratio checks the high-DPI view.
- Ten English/Czech screen captures inspected. Test progress is synthetic;
  run/result captures use the explicitly marked reward-free recorded dataset
  of 10 actual public TXs. Production defaults to the Worker live endpoint.
- Wrangler 4.158.0 deploy dry-run passes, with ASSETS binding and automatic build.

| Screen | English | Čeština |
| --- | --- | --- |
| Camp | [image](browser/camp-en.png) | [image](browser/camp-cs.png) |
| Skills | [image](browser/skills-en.png) | [image](browser/skills-cs.png) |
| Training Grounds | [image](browser/training-en.png) | [image](browser/training-cs.png) |
| Results | [image](browser/results-en.png) | [image](browser/results-cs.png) |
| Settings | [image](browser/settings-en.png) | [image](browser/settings-cs.png) |

[High-DPI camp](browser/camp-dpi2.png).

The browser and native versions share data/art, with separately tested runtime
ports. Cross-runtime RNG equivalence, Safari/Firefox/mobile touch ergonomics,
authoritative online economy and automatic save sync are not claimed. Desktop
keyboard/mouse is the tested browser target. Progress is local to a browser
profile; deleting its storage removes it unless exported. Amounts remain exact
strings/BigInt; mechanical curve interpolation intentionally uses floating point.
Balance thresholds remain draft and have no long-term human calibration.

Production deployment verification is recorded below after publishing. A
successful build or dry-run alone is not a claim that the domain changed.

## Actual production verification

The original site was replaced through a normal Git main merge, not a force
push, with archive/history preserved. Deployment commit 7a0f0bc received
**Workers Builds: wondersland — success** (Cloudflare version
`e017148e-eafb-4342-991f-f3b965ba7aaa`). Actual checks on wondersland.online:

- GET /health: HTTP 200, application WondersLand [WL], version 0.3.1,
  balance wl-0.3-journey-2.
- GET /: HTTP 200, WondersLand game HTML instead of the old website.
- GET /api/mempool: HTTP 200, 10 genuine recent transactions.
- www.wondersland.online: HTTP 301 to wondersland.online.
- A fresh Chromium profile loaded Czech, created a synthetic Willow character,
  entered the live portal, chose a skill and ran the actual deployed client;
  no JavaScript errors. [Live camp](browser/live-domain-camp-cs.png),
  [live run](browser/live-domain-run-cs.png). These use the real Worker endpoint,
  unlike the explicitly recorded dataset in the comparison screenshots.

GitHub Actions did not start its runner: GitHub's annotation says the account
is locked due to a billing issue. This is not reported as passed CI. The
separate Cloudflare Git integration did run and deploy successfully. Unit and browser tests passed locally. GitHub Actions verification remains
blocked by the account, separately from the Cloudflare Git deployment.
The CLI Cloudflare login remains unnecessary for the working Git deployment.

Follow-up browser checks confirmed native save import (coins and Strength),
2× DPI, and persistence of both language choices after reload. The initial
?lang=cs parameter is consumed after storing the preference, so it cannot
silently override a later English choice. Fractional fuel/glide values also
format with the selected locale in both clients.

Final production source commit **ccf48d4** also received
**Workers Builds: wondersland — success**, build
`99bd3b40-7ffb-4986-bfa0-e89ebde4e65f`, deployed version
`a8975a0f-6db7-4386-9573-5b7dcaabfe62`. The published app.mjs was checked for
the final locale-formatting code. The unnecessary nested npm prebuild hook
was removed; the explicit build/deploy dry-run and 14 local tests pass.
A fresh live browser profile confirmed ?lang=cs stores Czech, removes the
one-time parameter, and a later English choice survives reload without
JavaScript errors. GitHub Actions remains separately blocked by billing.

## Results and long-run rendering fix

The generated Canvas renderer used `t` both for animation time and translation.
A flying upgrade label (after 30 seconds) or tall-canopy label called the
numeric animation clock, throwing `t is not a function` and preventing the
interface from updating. Generated renderer functions now use a distinct
`wlTranslate` callback while keeping animation timing unchanged.

Space is reserved for jumping: menu keydown AND keyup suppress browser-default
button activation. Enter is handled explicitly without auto-repeat; E and
mouse activation remain supported. Result actions read Try again / Return to
Base Camp, with a visible navigation hint. Saves and reward logic are unchanged.

`npm run test:results` reproduces a synthetic giant collision with jump held
across death, repeated/fresh jump presses on the results, explicit retry from
0 m, and keyboard return to camp. It also directly renders a flying upgrade
and a tall tree and checks both translated labels. The test passes and checks
caught error UI as well as uncaught browser exceptions. Unit/Python checks and
Wrangler deploy dry-run also pass. No synthetic fixture is used in production.
The complete Chromium journey also passed after the input change (creation,
menus, live-language switching, reload persistence, purchase, native-save import,
reset and window/DPI variants). The updated Czech/English result captures show
the two explicit actions and navigation hint.


## Permanent roles selected at creation

The later explicit role instruction supersedes gradual class unlocking and
free camp changes. The character creator offers Gardener, Explorer and
Collector immediately, with effects and a clear permanent-choice notice.
Camp/home/training no longer contain role-switch controls; both C++ and
browser compatibility changeClass methods refuse changes. Creation itself
refuses to replace an existing character. Only the existing confirmed reset
opens a new choice. The progression configuration no longer contains a
classes milestone. Old pending classes notices are removed on load without
changing the character's selected class, coins, equipment or purchased levels.

QtTest: 26 passes, Python: 3 passes. Browser/core coverage includes each of
the three creation choices, refusing edits, save/reload, old notices and reset.
The dedicated actual-Chromium `npm run test:roles` verifies keyboard selection
of all three roles, absent camp switches, retained coins and level after load,
and availability after reset. [Czech role picker](browser/creation-role-cs.png).
The full browser journey and the long-run/results regression also passed with
the fixed-role creator enabled. Updated Training Grounds captures no longer
show role switching. These UI changes preserve existing character data.

## Keyboard and continuous transaction reserve · 2026-11-08

Browser controls now use physical WASD/E/F/P/B codes, independent of Shift,
Caps Lock and the selected keyboard layout. Text inputs retain normal typing;
closing a sheet releases its hidden input focus. Browser shortcuts with
Ctrl/Alt/Meta do not become game actions.

The live recent feed now uses one scheduled, non-overlapping request with a
12 s timeout. During expeditions a reserve below 40 polls every 5 s; otherwise
checks are 15 s apart and skip networking at 80 pending transactions. Camp
stops fetching at 20; hidden tabs make no feed requests. Failures back off
from 5 s to 60 s. Recorded playback loads once. The browser bypasses its HTTP
cache; the Worker shares recent results for 5 s at the edge. There is no
network request per animation frame or per obstacle. Upstream still supplies
only its latest ten real transactions per response; if unavailable or unchanged,
the game honestly waits, never inventing or reusing TXIDs in the same run.

18 unit/integration tests pass. `npm run test:input-feed` passes in Chromium:
uppercase/physical WASD in camp and menu, exhaustion of ten synthetic zero-value
transactions, refill with ten distinct IDs, countdown and continuation to 20.
Synthetic rows exist only in tests. Feed tests also cover reserve limits, hidden
tabs, backoff/recovery and one-shot recorded playback.

The full Chromium journey also passes (creation, held confirmation, menus,
languages, persistence, purchase, import/reset and four viewport sizes).
Wrangler deploy dry-run passes with the two new client modules included.

## Character inventory and Training Grounds explanations · 0.3.2

The 16 hairstyle variants, initial outfits, independent clothing inventory,
shared animated layers and schema-5 migration are implemented in both clients.
All five Training Grounds stats now explain their real effects in English and
Czech. See [the verification report](CHARACTER_INVENTORY_VERIFICATION.md) for
commands, observed checks and desktop/mobile/Qt captures.

## Botanical camp, Agility and clothing motion · 0.3.3

New camp/plant art, 420 cannabis, the capped 2% Agility time scale and corrected
wearable attachment/deformation are implemented in both clients. See
[the verification report](BOTANICAL_TIME_VERIFICATION.md) for observed checks,
startup/per-frame work and the full/isolated clothing pose captures.

## Plant morphology and model practice · 2026-11-08

At the user's explicit request, commit `554615d` was pushed to main and
codex/plant-morphology. The existing Cloudflare Git integration deployed it.
Production `/health` returned 200, apex HTML returned 200, www redirected 301,
and `/api/mempool` returned ten live rows. Production core.mjs, environment.mjs,
plant-visual.mjs, app.mjs and balance.json matched the local build byte for byte.

An actual production Chromium check exposed training canvases inheriting the
world canvas's 100% height and intercepting lower model buttons. The follow-up
fix gives decorative previews explicit 128×100 dimensions and disables their
pointer events. The full browser journey and 32 unit tests pass. A separate
Chromium check at 1280×800 and 390×844 verifies nine previews, unobstructed
Birch/Cannabis/Sequoia buttons, starting Birch practice and jumping. The normal
browser suite now also checks preview dimensions and button hit targets.
Deployment dry-run passes. Existing native verification is unchanged by this
CSS-only fix (31 Qt and 3 Python tests; native runner exits normally).

## Strength progression · wl-0.3-journey-4

The subsequent playtest request replaces the generous initial jump with a small
~23 px peak and permanent development through shrubs and trees to late sequoias.
Small practice cannabis is the baseline limit; all transaction size curves
remain unchanged. Purchased levels, coins and unlocked systems are preserved.
[The detailed report](JUMP_PROGRESSION.md) includes launch-sweep results,
desktop/mobile practice screenshots and the actual verification commands.

## Playable tap timing and movement starters · wl-0.3-journey-5

Journey-4's theoretical cannabis clearance required as little as 19 ms launch
precision. User feedback triggered a slower low jump and ascent-preserving tap
control. All baseline plant trials now run through actual DOM input handlers
and browser animation frames: Space/W/Up, mouse and touch; all three roles;
early/late offsets; fresh shrubs still blocked. Forty-two such trials passed.
The three starting choices are Basic Jump +15%, Time Slow 15%, and Double Jump
with a ten-active-second cooldown, visible in the HUD. Practice stays skill-free.

Final checks: npm ci; 38 unit tests; full browser journey; jump-input browser
regression; environment browser regression; low/late-game crossing previews;
Wrangler dry-run; native build; 33 Qt + 3 Python tests. All passed locally.
[Detailed tuning and screenshots](JUMP_PROGRESSION.md). GitHub Actions retains
the previously documented account billing restriction.

## Responsive fullscreen and persistent monthly records · journey-6

[Full verification report](FULLSCREEN_MONTHLY.md): 43 unit tests; full browser
journey; 54 actual keyboard/mouse/touch trials; real browser plus shared SQLite
ranking integration on desktop/mobile; results, roles, input/refill, inventory,
environment and packaging checks all passed locally. Native build plus 33 Qt
and 3 Python tests passed. A real local Workerd/SQLite binding was also exercised.
The first-sequoia rule is covered in isolated and end-to-end regressions; no
safe-start filtering was introduced. Public leaderboard checks after deployment
must be read-only: local synthetic fixture scores must never be seeded there.

### Automatic phone layout · 2026-11-08

Mobile play now uses the full available page automatically, with safe-area-aware
thumb controls and orientation/VisualViewport resizing. Training previews have
independent clipping. See FULLSCREEN_MONTHLY.md and `npm run test:mobile` for
four emulated phone sizes and touch input coverage. Real phone testing remains
Wondrej's device check; browser fullscreen availability is platform-dependent.

### Installable mobile PWA · 2026-11-08

Manifest, install icons, Apple home-screen metadata, EN/CS installation guidance
and a network-first navigation service worker are implemented. Only the offline
notice is cached; live APIs and private player data are excluded.
`npm run test:pwa` passed Chromium CDP installability with a persistent profile,
icon sizes, one-shot prompt UI, offline/reconnect and unchanged local storage.
Browser journey, mobile, monthly and environment suites, 43 Node tests, native
build/tests (33 Qt + 3 Python) and deploy dry-run also passed.
See [PWA.md](PWA.md) for installation, cache policy, screenshots and limitations.

### Security hardening, verified progression and private admin test · 2026-11-08

Separate zero-based server profiles and sequenced authoritative input simulation
replace client-reported writes. Legacy monthly results remain read-only. API
rate/byte/time limits, indexes/cache, shared profile validation, CSP/HSTS and
pinned/audited CI are implemented. `/test` uses an expiring signed private
capability and separate local test storage with unlimited coins.

Observed checks: npm ci; 61 Node tests; all browser journey/results/roles,
54 input timing trials, feed/input, mobile, PWA, verified, monthly, inventory and
environment browser checks passed. Native build and 35 Qt + 3 Python tests
passed. Checked deploy dry-run passed. Actual local Workerd (HTTPS, native rate
bindings, SQLite) also passed live-source simulation, duplicate finish, retired
endpoint, headers and signed admin cookie checks. Production verification is
performed after publishing; no fabricated production scores are inserted.
See [SECURITY_HARDENING.md](SECURITY_HARDENING.md) for protocol bounds, admin
key handling and the distinction between verified simulation and paid ranked.

Production security check passed: signed private admin flow, cookie flags,
unlimited isolated test coins and preserved personal save, verified/history
board reads, CSP/HSTS and offline PWA. No public score/profile fixtures were
created. `npm run test:admin` additionally covers fragment-only arrival on an
already-open gate, with real signing/cookie checks handled separately.

## Skill interface and local Nostr signing · 2026-11-26

The live Cloudflare release from PR #14 was verified on wondersland.online.
Production `app.mjs`, `style.css`, `skill-icons.mjs` and the local signing
worker matched the tested build. The signing worker responded with
`Cache-Control: no-store` and a CSP that denies network connections. Production
`/health`, the anonymous account session and the mempool proxy responded
successfully with the Supabase backend on player epoch 2.

The full Chromium journey, ranked browser test and local signing browser test
passed. The signing test uses an ephemeral key and inspects requests, browser
storage and console output. The Czech skill picker was checked at 320, 390 and
1280 px, and the skill book rendered a distinct icon for all nine skills.

## Nostr cookie forwarding and mobile errors · 2026-11-26

Cloudflare release `1984207` serves the updated login UI and stylesheet.
The production challenge returned one first-party cookie that the cookie jar
accepted. Production verification reached signature validation with that
cookie, and the Supabase health response succeeded. The live probe created no
account. The Chromium scenario at 320 px used a disposable key to verify the
Czech inline error, a fresh challenge on retry, and successful local signing.
The checked deployment and cookie forwarding regression passed.

## Window close controls · 2026-11-26

Cloudflare release `0bfadbe` served matching application, CSS and
Czech translations on wondersland.online. The production health check passed.
Chromium at 320 px verified the close control for the welcome screen, NSEC,
character creation, settings, reset confirmation and installation guide, plus
keyboard activation and visibility while scrolling. The full browser journey,
local NSEC sign-in and checked deployment build also passed.

## Painted camp and shared Ranked registration · 2026-11-26

Cloudflare release `61784b9` served byte-identical copies of the tested
application, layout, simulation, styles, Czech translations and camp art.
Supabase Edge Function `wondersland` v9 used the same source revision. Public
health, the Nostr session endpoint and the Ranked leaderboard returned
successful responses with player epoch 2.

Two production sessions using the same disposable Nostr identity restored the
same saved character and Ranked player ID. The server rejected creation of a
Ranked profile with no saved character and reused the existing ID on retry.
The test account and Ranked fixture were removed after verification. The
checked deployment, mobile/desktop camp checks, Ranked browser test and local
NSEC browser test passed. GitHub Actions could not start its verification job
because of the existing account billing lock. Cloudflare Workers Builds
reported success.

## Sharp camp sprites and frame pacing · 2026-11-26

Cloudflare release `9ba3288` served byte-identical application, renderer,
sprite, camera, timing, style, translation and balance files. Production
health reported Supabase and Journey-10.

Local Chromium verified a native-resolution camp canvas at 1684 × 1320
viewport size and binary sprite alpha under fractional scaling. At a
synthetic 144 Hz callback rate, the app painted 120 and 288 frames over two
seconds at the 60 and 144 FPS caps, with identical simulation results.
The browser journey, mobile controls, Ranked flow and checked dry-run passed.
The GitHub Actions verification job could not start because of account billing.

## Temporary /test renewal · 2026-11-26

Production release `4e3ae56` served the renewed verification deadline. The
public gate remained protected. A newly signed capability established a
session and loaded the authenticated test game. The browser fragment-flow
regression and checked deployment dry-run passed locally.

## Training Grounds unlock all attributes · 2026-11-26

Cloudflare release `2d20848` and Supabase Edge Function v10 both ran
Journey-11. Production web assets matched the tested build, Ranked reported
the new rules, and a signed private session still loaded /test. An existing
training save with Strength level 7 exposed all five attributes and retained
that level. The 87 unit/integration checks, inventory and Ranked browser
checks and checked deploy dry-run passed.

## Smaller Bug and sequoia jump balance · 2026-11-27

Cloudflare release `6246d1e` served byte-identical copies of the tested game,
simulation, rendering, sprites, Czech translations and balance. Supabase Edge
Function `wondersland` v11 was active. Production health and the Ranked
leaderboard reported Journey-12.

All 88 Node tests and the checked deploy dry-run passed. Chromium verified
sharp sprites under fractional scaling, jump progression, keyboard, mouse
and touch timing, the mobile and full game journeys, and the Ranked flow.
The physics tests produced identical results at simulated 60 and 144 FPS.

## Mempool Siege · 2026-12-15

Cloudflare release `7f4d4e8` served byte-identical copies of the tested
HTML, app, simulation, renderer, styles, balance and Czech translations.
Supabase Edge Function `wondersland` v12 was active on player epoch 2.
Production health, anonymous Nostr session and the Ranked leaderboard
responded successfully with Journey-12 rules.

An isolated guest browser on desktop and mobile entered the production
Siege through the camp gate, matched an enemy's satoshi amount to a live
mempool response, chose an upgrade after wave one and saved the rewards.
The local PostgreSQL account test restored the Siege record and discovered
skills in a second Nostr session. All 94 tests, the local browser journeys,
npm audit and the checked deploy dry-run with Wrangler 4.173.1 passed.

## Manual Siege attacks · 2026-12-15

Cloudflare release `5e1564c` served matching HTML, scripts, styles, balance
and Czech translations for `wl-siege-2`. Supabase Edge Function `wondersland`
v13 was active, and the production Ranked leaderboard served Journey-12.

Production Chromium verified the direct Siege entry in camp, a real mempool
enemy, an aiming hold, independent rune activation and a single release
attack. The checks used mouse and keyboard on desktop and two touches at a
mobile landscape size. Both opened Forest run from the camp menu afterward.
The 95 Node tests, portrait and landscape controls, browser journeys,
npm audit and checked deployment dry-run passed locally.

## Full-viewport Siege · 2026-12-15

Cloudflare release `6d8580e` served matching HTML, scripts, styles, balance
and Czech translations for `wl-siege-3`. Supabase Edge Function `wondersland`
v14 was active, and the production Ranked leaderboard served Journey-12.

Production WebKit with an iPhone 14 viewport verified the full-height arena,
cleared camp bitmap, aiming at an edge enemy, landscape insets and return
to camp. Production Chromium verified a live mempool enemy, manual attack
and independent rune activation with keyboard and multitouch. Locally,
all 97 tests, viewport rotation, browser journeys, npm audit and the
checked deployment dry-run passed.

## Held touch aim · 2026-12-15

Cloudflare release `5aed364` served matching application, simulation, balance
and Czech translations for `wl-siege-4`. Production Chromium verified a shot
while the first touch was still held, an independent second-touch rune, and
desktop manual fire. Production WebKit with an iPhone 14 viewport accepted
touch targeting after entering the full-screen arena. All 98 tests, phone
portrait and landscape checks, npm audit and checked deploy dry-run passed.

The Supabase deployment connector returned an internal error. The client
input release uses the existing progress format and Journey-12 Ranked
protocol. Production account sessions and the Ranked API responded normally.

## Held mouse aim · 2026-12-15

Cloudflare release `5b816c7` served matching application and Czech copy.
Production Chromium confirmed that dragging a held mouse button onto a live
mempool enemy fires before release, and that Space still triggers the rune
during the hold. The landscape multitouch flow also passed. Local Chromium
verified a single click, release cancellation and mobile portrait controls.
Desktop WebKit verified firing during a real held mouse drag. All 98 tests,
npm audit and the checked deploy dry-run passed.

## Permanent Siege training · 2026-12-15

Cloudflare release `f663151` served matching application, simulation, styles,
balance and Czech translations for `wl-siege-5`. Supabase Edge Function
`wondersland` v15 was active and production Ranked served Journey-12.

Production Chromium bought two attributes at Training Grounds, restored both
levels after reloading and applied the higher damage and faster reload to a
Siege populated with live mempool transactions. The training panel fit a
320-pixel viewport. All 99 Node tests, browser journeys, npm audit and the
checked deployment dry-run passed locally.
