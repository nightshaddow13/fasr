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
Static Web App > **Settings** > **Role management** > **Invite**. Provider **GitHub**, their GitHub username, your site's domain, and a role:

| Role | Can do |
| --- | --- |
| `campadmin` | Add, update and remove any listing; add a list |
| `campmaster` | Create, update and remove only their own listing |

Invite yourself as `campadmin` first. Send each person their link; it expires, and they must open it to accept. The Free plan allows 25 invited users.

If you set up a custom domain (step 5), do it first so invitations use that domain.

## 5. Custom domain (optional)
Static Web App > **Custom domains** > **Add**. Create the CNAME record Azure shows at your DNS provider, then validate.

## 6. Smoke test
- [ ] Home page loads and events appear
- [ ] **Campmaster sign-in** sends you to GitHub and back
- [ ] Save a listing; it appears on the home page
- [ ] In a private window, a GitHub account with no role gets **No access**
- [ ] Remove the test listing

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
- Replace `site/assets/logo.svg` with the real logo. For a PNG, add it to `site/assets/` and update the `logo.svg` references in `site/*.html`.
- Check the starter events against the council calendar.
- The ranger's contact is written in `site/index.html` and `site/js/home.js`.
