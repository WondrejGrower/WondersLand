![WondersLand v prohlížeči](docs/browser/camp-cs.png)

# WondersLand [WL] · 0.3.3

**Pro hráče i LLM: [Jak funguje aktuální balance](docs/BALANCE.md).**
[Ověřené serverové běhy, bezpečnostní opravy a dočasný admin test](docs/SECURITY_HARDENING.md).
V táboře vyber **Bránit svatyni** a spusť **Obléhání mempoolu**. Braň svatyni před
nepřáteli z nedávných bitcoinových transakcí, trefuj načasované runy a po
každé vlně si vyber schopnost do konce obrany. Mince a oblečení se ukládají
do téhož postupu jako v táboře. Běh lesem najdeš jako vedlejší režim v nabídce
tábora nebo u brány.
Ranked používá serverově ověřovanou běžeckou simulaci Journey-12.

Jedinou verzí je **webová hra a instalovatelná PWA na wondersland.online**. Podle
nového výslovného zadání nahrazuje původní web; ten zůstává v archivní větvi.
Kód je v `web/`; desktopová i mobilní instalace používají tutéž hru.
Samostatná Qt aplikace byla z repozitáře odstraněna; starší exporty postupu
lze stále importovat. Nastavení nabízí limit **60 / 144 FPS**, výchozí 144.
144 FPS potřebuje odpovídající displej; fyzika běží stejně při obou volbách.

```sh
npm ci
npm test
npm run test:browser
npm run deploy:check
npm run dev
```

**Aplikace pro počítač i mobil (PWA):** [instalace](docs/PWA.md).
V Nastavení hry vyber Nainstalovat aplikaci; na iPhonu použij Safari → Sdílet → Přidat na plochu.

Cloudflare: [nasazení přes GitHub](docs/CLOUDFLARE_DEPLOYMENT.md).
[Webové náhledy, výsledky kontrol a ověřené nasazení](docs/BROWSER_VERIFICATION.md).
Postup z desktopu lze přenést v Nastavení → Importovat postup.

Větev: [game/roguelite-0.3](https://github.com/WondrejGrower/WondersLand/tree/game/roguelite-0.3).

| Kde | Ovládání |
| --- | --- |
| Všechny nabídky | WASD nebo šipky, E potvrdit, Esc zpět; funguje i myš |
| Zadávání jména | Písmena jsou text, Enter/Esc ukončí editaci; Tab také funguje |
| Tábor | WASD/šipky nebo kliknutí pro pohyb, E u stanoviště |
| Obrana | Podrž levé tlačítko myši nebo prst a najeď kruhem na nepřítele. Klik nebo Enter vystřelí jednou. Runu trefíš mezerníkem nebo druhým prstem při spojení kruhů. |
| Běh | Mezerník/W/↑/klik pro skok, podržení pro výšku; F pro získaný jetpack |
| Pauza a návrat | P/Esc pauza, B návrat do tábora |
| Nastavení, nápověda, celá obrazovka | F10, ?, F11 |

Při tvorbě postavy si vybereš Zahradníka, Průzkumníka nebo Sběratele.
Všechny role jsou dostupné od začátku; uloženou roli změníš pouze resetem
postavy a vytvořením nové. Cvičiště se otevře po prvním živém běhu,
další systémy postupně podle celkových živých metrů a nejlepšího běhu.
Statistiky jsou na Cvičišti, výroba v Runové dílně, vybavení a vzhled v Šatníku,
výzkum v Zahradě kouzel. Role se v táboře nemění.
Trénink a záznamy neposkytují trvalé odměny. Platby hra neobsahuje.

Nastavení obsahuje English / Čeština a přepíná celé rozhraní za běhu.
Jazyk přežije restart i reset postavy; nová instalace má angličtinu.

## Sestavení a kontroly

Node.js 24+ a npm; Python 3 pouze pro analytické nástroje. Z kořene projektu:

```sh
npm ci
npm run build
npm run preview # http://127.0.0.1:4173
npm test
npm run test:siege
npm run test:timing
npm run test:pwa
npm run test:analysis
npm run deploy:check
```

Desktop: otevři hru v Chrome/Chromiu → Nastavení hry → Nainstalovat aplikaci,
případně nabídka prohlížeče → Nainstalovat aplikaci. Otevře se samostatné okno
se stejným webovým kódem. [FPS, architektura a ověření](docs/WEB_PWA_TIMING.md).
Uživatelská data původní Qt aplikace zůstávají v `~/.local/share/wondersland-game/`;
starší `progress.json` lze přenést přes Nastavení → Importovat postup.

```sh
python3 tools/record_mempool.py --help
python3 tools/analyze.py docs/live-recent-sample.json --seeds 50
```

[Popis změn a migrace](docs/JOURNEY_UPDATE.md) ·
[Ověření a náhledy](docs/JOURNEY_VERIFICATION.md) ·
[Konfigurace](src/balance.json).

Živý zdroj vrací jen nedávné transakce, nikoliv celý mempool. Velké transakce
mohou být nepřekonatelné; nevzniká povinně bezpečná cesta. Ekonomika a hranice
odemykání jsou pracovní návrh bez dlouhodobého lidského vyvážení. Tvrdý pád
může ztratit posledních několik sekund neuložených odměn.

## Postava a inventář

[Postava, startovní oblečení a inventář](docs/CHARACTER_INVENTORY_BRIEF.md) ·
[Grafické podklady a náhled nové sady](assets/art-source/2026-11-08/README.md).

Ve tvorbě postavy je 16 účesů a výběr základního oblečení. Inventář je od
začátku dostupný tlačítkem v táboře, podporuje nasazení/sundání a bezplatné
získání dalších základních kusů. Oblečení je kosmetické; původní diamantové
schopnosti a postup zůstávají zachované. Ukládání používá schéma 5.
Cvičiště u každého z pěti statů vysvětluje účinek česky i anglicky.

```sh
npm run test:inventory
node tools/build-character-sprites.mjs # pouze při změně PNG; vyžaduje ImageMagick 7
```

[Produkční vrstvy a jejich generování](assets/runtime/README.md).

## Botanický tábor a obratnost · 0.3.3

Tábor i les používají nové pixelarty. Konopí se vybírá pro částky v satoshi,
jejichž zápis začíná 420; TXID a rozměry transakce se tím nemění. Inventářové
oděvy sledují klouby a náklon postavy při pohybu.

Obratnost nově velmi mírně zpomaluje čas výpravy: 0,04 % za úroveň,
nejvýš 2 %. Skoky a překážky zpomalují společně. Tábor a výzkum zůstávají
běžným tempem; stávající koupené úrovně zůstávají zachované.

```sh
npm run test:environment
```

## Celá herní plocha a měsíční žebříček

Web nyní využívá celou dostupnou herní plochu i na mobilu; tlačítko Fullscreen
nebo F11 přepne do celoobrazovkového režimu. Měsíční komunitní žebříček sdílí
nejlepší běh, celkové metry a počet živých pokusů. Trénink a záznamy se nepočítají.
První transakce může stále být nepřekonatelná sekvoje — fronta se nefiltruje.
Běžné keře a kapradiny jsou dostupnější, vyšší stromy vyžadují Sílu.

[Mechaniky, ukládání, omezení a náhledy](docs/FULLSCREEN_MONTHLY.md).
Webové kontroly vyžadují Node.js 24+; přibylo `npm run test:monthly` a `npm run test:mobile`.
Na telefonu se běh automaticky roztáhne přes dostupnou plochu, přizpůsobí se
otočení a nabídne velká tlačítka Skok, Pauza a případně Let.

## Ověřené běhy a historie

V táboře otevři **Ověřené běhy**. Mají samostatný serverový postup od nuly;
tvoje místní postava zůstává zachovaná. Nový měsíční žebříček vychází ze
serverové simulace vstupů, nikoli z odeslaného skóre. Staré komunitní výsledky
jsou dál dostupné jako neověřená historie. Nejde o placený ranked.
Admin `/test` má neomezené mince, oddělené testovací uložení a vyžaduje
soukromý časově omezený přístup. Přihlašovací odkaz není veřejnou součástí repozitáře.

## Vyšší základní skok · journey-7

Nová postava má přibližně o 50 % vyšší skok se svižnějším odrazem a pevným
klesáním. Nohy se před dopadem postupně natahují a postava měkce propruží.
Síla dál otevírá vyšší stromy, koupené úrovně a ceny zůstávají zachované.
[Podrobnosti a ověření](docs/JUMP_FEEL.md).

```sh
npm run test:jump-feel
npm run test:jump-input
```

## Supabase server and Nostr plan

Server migration and deployment: [docs/SUPABASE_SERVER.md](docs/SUPABASE_SERVER.md).
Future Nostr registration/login: [docs/NOSTR_AUTH_PLAN.md](docs/NOSTR_AUTH_PLAN.md).
User NSEC must never enter or be stored by WondersLand; this is a binding
project rule in [AGENTS.md](AGENTS.md). Nostr login is planned, not implemented.
