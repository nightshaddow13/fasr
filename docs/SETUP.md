# Production setup

Do these once, in order.

## 0. Permission
Get the council's OK to publish a site under the camp's name, and each campmaster's OK to show their phone number publicly.

## 1. Create the Static Web App
Azure portal > **Create a resource** > **Static Web App**.
- Resource group: new, for example `rg-fasr`
- Name: `fasr`
- Plan: **Free**
- Deployment source: **GitHub**, repo `nightshaddow13/fasr`, branch `main`
- Build preset: **Custom**. App location `site`, API location `api`, output location blank

## 2. Check deployment
Azure adds the deploy token as a repository secret and commits a workflow to `.github/workflows/`. This repo's copy has been edited so that checks run before every deploy and pull requests get no preview deployment. If you ever recreate the app, Azure writes a new file: keep one workflow, and carry those two changes over.

GitHub > **Actions**: the latest **Azure Static Web Apps CI/CD** run should be green. Never commit the token.

## 3. Create storage for campmaster listings
1. Azure portal > **Storage account** > create (same resource group; Standard, LRS).
2. Open it > **Security + networking** > **Access keys** > copy a **Connection string**.
3. Static Web App > **Settings** > **Environment variables** > add `STORAGE_CONNECTION_STRING` with that value, then **Apply**.

The table (`fasr`) is created on the first save.

## 4. Invite people
Static Web App > **Settings** > **Role management** > **Invite**. Pick the provider for the account they'll sign in with:
- **Microsoft Entra ID** with their email address, for a Microsoft account (Outlook, Hotmail, Live, or a work or school account). Someone with a Gmail address can create a free Microsoft account with it at signup.live.com.
- **GitHub** with their GitHub username.

Then your site's domain and a role. Each person signs in at the **Staff sign-in** page, which opens whenever they visit a staff page signed out. Azure allows **25 people with roles** on this plan (all providers together); the Standard plan removes that limit.

Each camp has its own roles, so people only see and change their own camp. `<camp>` is `fasr` (Flaming Arrow), `shsr` (Sand Hill), `cs` (Soule) or `cojb` (Brorein). A person can hold several roles: enter them comma separated, for example `campadmin_cs,tradingpost_shsr`.

| Role | Can do |
| --- | --- |
| `campadmin` | Everything at every camp, including alerts to all camps |
| `campadmin_<camp>` | At that camp: everything a coordinator can do, set trading post hours, send that camp's alerts |
| `campmaster_<camp>` | Sign up for a weekend at that camp as Primary or Secondary (`/campmaster`). A coordinator approves it; then they show on the camp page for that weekend. Up to the camp's limit of weekends at a time, so everyone gets a chance to volunteer (3 unless changed; weekends in the next 30 days don't count, also changeable). Can turn on camp alerts for their device, which then come automatically during their approved shifts |
| `tradingpost_<camp>` | Set trading post hours for that camp |
| `campmaster`, `tradingpost` | Like the two above, but for any camp |
| `coordinator` | Campmaster scheduling at every camp (`/coordinator`): add the units coming to camp, mark calendar events that need campmasters, add campmasters, assign each weekend's Primary and Secondary, approve or decline sign-ups, set the sign-up rules, and get a notification on their device when someone signs up. Camp admins can do this too |
| `coordinator_<camp>` | The same, at that camp |
| `huntmaster` | The scavenger hunt scorecard at every camp with a hunt (`/huntmaster`): see who's playing and their scores, read written answers (they aren't scored), edit questions, add new ones and set their right answers, and add, rename or take out sections (Questions and answers tab; the right answers score pick-one and pick-any questions), remove players, download scores as CSV. Camp admins can do this too |
| `huntmaster_<camp>` | The same, at that camp |
| `slideshow` | The TV slideshow at every camp (`/slideshow`): add and remove pictures, put them in order, give each a caption and show-from and show-until dates, and set the seconds per picture and whether pictures fill the screen. Camp admins can do this too |
| `slideshow_<camp>` | The same, at that camp |
| `developer` | Sees the developer preview dashboard (bottom of the home page, and `/developer`) to preview any camp's weather, time, season and temperature. Camp admins (`campadmin`) see it too |

Invite yourself as `campadmin` first.

### Importing reservations from 247scouting
Coordinators can bring in units from the camp reservation system instead of typing them: on the schedule's **Add a unit** tab, **Import from 247scouting** has the steps (run the **Ranger - Attending** report for the camp, save it as **CSV**, choose the file). One unit per reservation, matched by its reservation number, so importing again updates units instead of duplicating them; a unit already typed in by hand is matched by type and number (or group name) and overlapping dates. In-Council, Out of Council and Non-BSA reservations are imported; council events and nameless reservations are skipped. Imported units that arrive within the report's dates but are missing from a newer report are removed (cancelled), and the report's details replace edits made on the site. The file itself isn't stored, only the units made from it.

### Beta features
New features go out in beta first. Open any page with `?beta=true` (for example `https://fasr.goss.quest/flamingarrow/?beta=true`) and beta stays on for every page after that on that device, with a purple Beta bar at the top. Tap **Leave beta** on the bar, or open any page with `?beta=false`, to turn it off. In the code, anything marked `data-beta` is hidden unless beta is on, and a whole page marked `<body data-beta-page>` shows only to beta visitors. To make a feature final, remove those attributes.

The phone tab bar on every other page comes from `js/appbar.js`: staff pages get Staff home plus the tools the account has; camp pages and pages that belong to a camp get that camp's tabs.

Currently in beta: nothing. The Flaming Arrow scavenger hunt (its page, its cards on the camp and activities pages, and its phone tab) went live for everyone in December 2026, after the camp page layout (`js/simplify.js`) and the activities page.

If you set up a custom domain (step 5), do it first so invitations use that domain.

## 4b. Phone notifications (optional)
Alerts always show on the site. To also send them to phones, the site needs a pair of VAPID keys.
1. On your computer, in the `api` folder: `npx web-push generate-vapid-keys`
2. Static Web App > **Settings** > **Environment variables** > add three values, then **Apply**:
   - `VAPID_PUBLIC_KEY`: the public key
   - `VAPID_PRIVATE_KEY`: the private key (keep it secret; never commit it)
   - `VAPID_SUBJECT`: `mailto:` and your email address
3. Redeploy or wait a minute. The **Phone alerts** page on each camp then lets visitors turn notifications on, and **Send an alert** shows how many phones are signed up.

Visitors choose camps on **/settings.html**. If they block notifications, a website cannot ask again; that page shows how to allow them in the browser settings. iPhones only get notifications for a site added to the Home Screen (iOS 16.4 or newer). Visitors pick each camp and the last day they want its alerts (it starts at the end of the weekend, or the end of an event happening at the camp now), and come back to extend it. Alerts for a camp go to phones following that camp; alerts for all camps go to every phone that still follows at least one. Phones whose dates have all passed are dropped.

## 4c. Automatic storm notifications (optional)

A GitHub Actions job (`.github/workflows/storm-check.yml`) asks the site every 10 minutes to check each camp's lightning alert and thunderstorm forecast. When a lightning alert starts, or thunderstorms are forecast within about 3 hours, the camp page shows a warning and phones following that camp get a notification. Each storm is announced once. Needs 4b (VAPID keys) first.

1. Make a long random key (PowerShell): `[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))`. Keep it private.
2. Azure portal, the Static Web App, Settings, Environment variables: add `STORM_CRON_KEY` with that key. Save.
3. GitHub, the repo, Settings, Secrets and variables, Actions, New repository secret: name `STORM_CRON_KEY`, same value.
4. Actions tab, "Storm check", Run workflow, to test. A green run means the site accepted the key. Scheduled runs can be a few minutes late, and GitHub pauses schedules on a repo with no activity for 60 days (turn it back on in the Actions tab).

## 5. Custom domain (optional)
Static Web App > **Custom domains** > **Add**. Create the CNAME record Azure shows at your DNS provider, then validate.

## 6. Smoke test
- [ ] Home page loads and events appear
- [ ] Visiting `/staff.html` signed out shows **Staff sign-in**; both **Microsoft** and **GitHub** sign you in and bring you back
- [ ] Save a listing; it appears on the home page
- [ ] In a private window, a GitHub account with no role gets **No access**
- [ ] Remove the test listing
- [ ] **Send an alert** (as `campadmin`): it appears on the camp page within a minute, then end it
- [ ] Set and save trading post hours; they show on the camp page
- [ ] On a phone, **Phone alerts** > turn on, send an alert with the notification box ticked, and it arrives

## 7. Lock down pull requests
GitHub repo > **Settings** > **Rules** > **Rulesets** > **New branch ruleset**.
- Target: the default branch. Enforcement: **Active**
- **Restrict deletions** and **Block force pushes**
- **Require a pull request before merging**: 1 approval, **Require review from Code Owners**, dismiss stale approvals
- **Require status checks to pass**: add `validate` (it is listed after it has run on one pull request)

GitHub does not let you approve your own pull request. While you are the only maintainer, add yourself to the ruleset's **bypass list** for pull requests only.

Rulesets are free on public repositories; private repositories need a paid GitHub plan.

Also under **Settings** > **Actions** > **General**, require approval for workflows from outside contributors.

## Still to do
- Check the starter events against the council calendar.
- The ranger's contact is written in `site/flamingarrow/index.html` and `site/js/home.js`.
