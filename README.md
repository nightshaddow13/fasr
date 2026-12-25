# fasr

Web portal for the Greater Tampa Bay Area Council camps: current campmasters, upcoming events, trading post hours, live weather, lightning and phone alerts.
Plain HTML, CSS and JavaScript (no build step) on Azure Static Web Apps, with a small Azure Functions API (Node 22) and Table Storage.

| Camp | Page | Short link |
| --- | --- | --- |
| Flaming Arrow | `/flamingarrow/` | `/fasr` |
| Sand Hill | `/sandhill/` | `/shsr` |
| Camp Soule | `/soule/` | `/cs` |
| Brorein | `/brorein/` | `/cojb` |

First-time Azure and GitHub setup is in [docs/SETUP.md](docs/SETUP.md).

## Add or update an event

Most events appear by themselves, without a pull request. The site reads the [council calendar](https://tampabayscouting.org/calendar) and the [Heartland District feed](https://heartland.goss.quest/data/events.json), keeps Flaming Arrow events, and refreshes about every 15 minutes.

Use [`site/data/events.json`](site/data/events.json) to add an event neither feed has, or to add details (cost, note, links) to one they do.

- To match a council event, set `councilSid` to its `SID` in the [council feed](https://scoutcal.com/18765.json). Without it, events match on `id`, or on the same dates and title.
- Council dates win over dates in this file.
- To remove an event from the site, add `"hidden": true` to its entry.

The home page shows events starting in the next 30 days, puts later ones under **See more**, and hides events after their end date.

### The format

Copy an existing block, paste it inside the `"events"` list and change it. Blocks are separated by commas, with no comma after the last one.

```json
{
  "id": "spook-o-ree-2027",
  "title": "Spook-O-Ree",
  "start": "2027-10-08",
  "end": "2027-10-10",
  "audience": "Cub Scouts",
  "cost": "Youth $00 · Adults $00",
  "note": "One or two short sentences.",
  "links": [{ "label": "Details & register", "url": "https://scoutingevent.com/..." }]
}
```

(The values above only show the shape. Use the real details.)

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | Unique; lowercase letters, numbers, dashes |
| `title` | yes | Event name |
| `start`, `end` | yes | `YYYY-MM-DD`. Same date for a one-day event |
| `councilSid` | no | Links this entry to a council calendar event |
| `hidden` | no | `true` removes the event from the site |
| `location` | no | Defaults to Flaming Arrow Scout Reservation |
| `audience`, `cost`, `note` | no | Short text; leave out if unknown |
| `links` | no | `https://` only. The first one is the orange button |

Find events on the [council calendar](https://tampabayscouting.org/calendar) and link to the event's own page.

### Open a pull request in the browser (easiest)

1. Sign in to GitHub and open `site/data/events.json`.
2. Click the pencil icon (**Edit this file**). If you do not have write access, GitHub makes a fork for you.
3. Make your change, then click **Commit changes**.
4. Choose **Create a new branch** (name it something like `event/spook-o-ree-2027`) and **Propose changes**.
5. Fill in the description, including a link to your source, and click **Create pull request**.
6. Wait for the **validate** check. If it fails, open it to see which event and field to fix, then edit the file again on the same branch.
7. A maintainer reviews and merges. The site updates a few minutes later.

### Open a pull request from your computer

Without write access, fork the repo first and clone your fork.

```bash
git clone https://github.com/nightshaddow13/fasr
cd fasr
git switch -c event/spook-o-ree-2027
# edit site/data/events.json
node scripts/validate-events.js
git add site/data/events.json
git commit -m "Add Spook-O-Ree 2027"
git push -u origin event/spook-o-ree-2027
```

Then open the pull request from the link Git prints.

## Campmaster listings

Each camp has its own list. These are **not** stored in the repo. Campmasters sign in with GitHub from the **Campmaster sign-in** link in the footer. Never put campmaster names or phone numbers in a pull request.

Trading post hours and alerts are also stored in the API, not the repo. Roles are per camp (`campadmin_cs`, `campmaster_fasr`, `tradingpost_shsr`, and so on; see `docs/SETUP.md`). Visitors can get alerts as phone notifications from the **Phone alerts** link; see `docs/SETUP.md` for the keys it needs.

## Camp TV slideshow

`/tv.html?camp=fasr` (or `shsr`, `cs`, `cojb`) plays a camp's pictures full screen, one after another, for a TV showing news and announcements. Open it in the TV's browser and click or press **F** for full screen; arrow keys step through the pictures and space pauses. It checks for changes every minute, so the TV never needs touching after setup.

People with the `slideshow` or `slideshow_<camp>` role (and camp admins) manage it at `/slideshow`: add pictures (shrunk to TV size in the browser before upload), put them in order, add a caption and show-from and show-until dates, and set the seconds per picture (3 to 600, 10 to start) and whether pictures fill the screen. The pictures are stored in the API (Table Storage), not the repo.

## Seasons, weather and the intro

**Holiday decorations** (`site/js/season.js`) switch on by date: garland and lights from the day after Thanksgiving to January 7, and icicles until the end of February. Icicles slowly melt, shatter and regrow. At Flaming Arrow only, they also drip water down to the snow while the fire is burning or it is sunny (not in rain, storms or fog, and never on the camp chooser). Visitors can turn the decorations off with the button at the bottom of the page. Reduced-motion settings get a static version.

**Weather** (`site/js/wx.js`, `weather.js`) shows the current conditions and a forecast, animates the header (sun, clouds, rain, storm, fog, wind, and stars with the occasional shooting star at night), and shows a banner when a storm is in the forecast. In rain or storms the fire along the bottom of the header slowly dies back (faster in storms) and smoke takes its place. In wind or storms the camp description loses a letter at a time to the wind, and in wind the fire leans downwind and is slowly blown out from left to right before it catches again.

**Intro** (`site/js/intro.js`) plays once at the top of the page. At Flaming Arrow the arrow flies in, lights the flame on the patch logo, then the bottom fire ignites (or, in rain, ignites and fades to smoke) before the logo glides up into the header.

### Preview any season or weather

Add these to any camp page URL, for example `/flamingarrow/?season=on&weather=rain`:

| Parameter | Values | Effect |
| --- | --- | --- |
| `season` | `on`, `winter`, `off` | `on` shows garland and icicles; `winter` shows icicles only; `off` hides them all |
| `weather` | `clear`, `partly`, `cloudy`, `rain`, `storm`, `fog`, `windy` | Replaces the real forecast on this page only |
| `time` | `night` | With `weather`, shows the night scene |
| `temp` | a number (°F) | With `weather`, sets the preview temperature (default 72) |
| `lightning` | `on` | Previews an active lightning alert: the alert banner (marked "preview") and the lightning strikes |
| `storm` | `on` | Previews the yellow thunderstorm forecast banner (marked "preview") |
| `notice` | `info` or `warning` | Previews a staff notice (marked "Preview"); `noticeText` sets its message |

People with the `developer` role (or `campadmin`) get a dashboard for these at the bottom of the home page, and at `/developer`: pick a camp and conditions (including a lightning alert, the thunderstorm banner and a staff notice) and open the preview, or send a test phone alert to your own device.

### Highlights for the crew

The best effects, one click each:

- Rain, the fire dies to smoke: https://fasr.goss.quest/flamingarrow/?season=off&weather=rain
- Wind, the whole page blows away in 30 seconds: https://fasr.goss.quest/flamingarrow/?season=off&weather=windy
- Storm: https://fasr.goss.quest/flamingarrow/?season=off&weather=storm&time=night
- Fog, everything vanishes but a glow: https://fasr.goss.quest/flamingarrow/?season=off&weather=fog
- Starry night with shooting stars: https://fasr.goss.quest/flamingarrow/?season=off&weather=clear&time=night
- Winter: garland, icicles and drips: https://fasr.goss.quest/flamingarrow/?season=on&weather=clear
- Camp Soule's lighthouse at night: https://fasr.goss.quest/soule/?season=off&weather=clear&time=night
- Camp Soule's lighthouse in fog: https://fasr.goss.quest/soule/?season=off&weather=fog

Ready-made links (swap the host for another camp page to test it there, for example `/sandhill/`):

| What to check | Link |
| --- | --- |
| Clear, sunny | https://fasr.goss.quest/flamingarrow/?season=off&weather=clear |
| Partly cloudy | https://fasr.goss.quest/flamingarrow/?season=off&weather=partly |
| Cloudy | https://fasr.goss.quest/flamingarrow/?season=off&weather=cloudy |
| Rain (fire dies to smoke) | https://fasr.goss.quest/flamingarrow/?season=off&weather=rain |
| Storm (letters blow away, fire dies faster) | https://fasr.goss.quest/flamingarrow/?season=off&weather=storm |
| Fog (logo and text hidden; fire is only a glow) | https://fasr.goss.quest/flamingarrow/?season=off&weather=fog |
| Camp Soule lighthouse (fog) | https://fasr.goss.quest/soule/?season=off&weather=fog |
| Camp Soule lighthouse (night) | https://fasr.goss.quest/soule/?season=off&weather=clear&time=night |
| Windy (over 30 seconds: letters blow away one at a time, the fire leans and is blown out, the logo swings and blows off for good) | https://fasr.goss.quest/flamingarrow/?season=off&weather=windy |
| Soule water: calm / windy / storm | https://fasr.goss.quest/soule/?season=off&weather=clear , https://fasr.goss.quest/soule/?season=off&weather=windy , https://fasr.goss.quest/soule/?season=off&weather=storm |
| Sand Hill sawgrass: calm / windy | https://fasr.goss.quest/sandhill/?season=off&weather=clear , https://fasr.goss.quest/sandhill/?season=off&weather=windy |
| Brorein oaks: calm / windy | https://fasr.goss.quest/brorein/?season=off&weather=clear , https://fasr.goss.quest/brorein/?season=off&weather=windy |
| Brorein hero sky at night (fireflies) | https://fasr.goss.quest/brorein/?season=off&weather=clear&time=night |
| Clear night (stars, shooting stars) | https://fasr.goss.quest/flamingarrow/?season=off&weather=clear&time=night |
| Rain at night | https://fasr.goss.quest/flamingarrow/?season=off&weather=rain&time=night |
| Storm at night | https://fasr.goss.quest/flamingarrow/?season=off&weather=storm&time=night |
| Lightning alert strikes (storm, at night) | https://fasr.goss.quest/flamingarrow/?season=off&weather=storm&time=night&lightning=on |
| Winter: garland, garland, icicles, drips | https://fasr.goss.quest/flamingarrow/?season=on&weather=clear |
| Winter: icicles only | https://fasr.goss.quest/flamingarrow/?season=winter&weather=partly |
| Winter in rain (drips stop) | https://fasr.goss.quest/flamingarrow/?season=on&weather=rain |

Reload to replay the intro. After a deploy, hard-refresh once because the service worker (`site/sw.js`) caches the site. Bump its cache name (`camps-vN`) whenever shipped assets change.

## Environment settings

The API reads these from the Static Web App configuration (never commit them). See `docs/SETUP.md`.

| Setting | Used for |
| --- | --- |
| `STORAGE_CONNECTION_STRING` | Table Storage (campmasters, hours, alerts) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Phone push notifications; alerts will not reach phones without them |
| `STORM_CRON_KEY` | Lets the scheduled storm-check workflow trigger storm alerts |

## Working on the site

| Path | What it is |
| --- | --- |
| `site/` | Pages, styles, scripts, event data, `staticwebapp.config.json` |
| `site/assets/` | Camp logo and browser icon |
| `site/index.html` | Camp chooser |
| `site/flamingarrow/`, `site/sandhill/`, `site/soule/`, `site/brorein/` | One page per camp |
| `api/` | Azure Functions: campmaster listings, event feeds, lightning alert, weather forecast, trading post hours, alerts and push notifications |
| `scripts/validate-events.js` | Event file check |
| `.github/workflows/` | `pr-checks.yml` on pull requests, `azure-static-web-apps-*.yml` deploys `main` |

Preview events and layout (campmasters show the ranger fallback, since there is no API):

```bash
npx serve site
```

API tests: `cd api && npm ci && npm test`

Full local run with the API and a pretend sign-in (needs Node 22; storage needs [Azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite) or a real connection string in `api/local.settings.json`):

```bash
npx @azure/static-web-apps-cli start site --api-location api
```
