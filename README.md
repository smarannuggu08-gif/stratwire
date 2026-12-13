# StratWire

Defence news, India first. Every hour StratWire reads about 35 news feeds, keeps the defence stories and tags them by region, topic and source type. It merges duplicate reports of the same event and publishes everything as a free website on GitHub Pages.

**Pages:**
- Latest news
- Five region pages
- Industry & startups (with an automatic startup radar)
- Compare arsenals (16 militaries)
- Equipment
- Weekly digest
- Conflict map
- About

---

## Put it online (one-time setup, about 15 minutes)

You need a GitHub account (you have one) and **GitHub Desktop**, a free app that uploads the folder for you. No command line needed.

1. **Install GitHub Desktop** from <https://desktop.github.com> and sign in with your GitHub account.
2. **Add this folder.**
   - Choose **File → Add local repository…** and pick the `stratwire` folder.
   - GitHub Desktop will say it isn't a repository yet. Click **create a repository**, then **Create repository**.
3. **Publish it.**
   - Click **Publish repository**.
   - **Untick "Keep this code private"**: free GitHub Pages sites must be public.
   - Click **Publish repository**.
4. **Turn on GitHub Pages.**
   - On github.com, open your new `stratwire` repository.
   - Go to **Settings → Pages**.
   - Under **Build and deployment → Source**, choose **GitHub Actions**.
5. **Run the first update.**
   - Open the **Actions** tab.
   - Click **Update StratWire** on the left, then **Run workflow → Run workflow**.
   - It takes about 2 minutes. A green tick means it worked.
   - You may already see one run with a red ✗, started automatically when you published, before Pages was switched on. That's expected; ignore it.
6. **Visit your site** at `https://YOUR-USERNAME.github.io/stratwire/`. The address is also shown under Settings → Pages.

From then on it updates itself every hour, for free. You don't need to keep your computer on.

> **Good to know**
> - GitHub sometimes runs hourly jobs a few minutes late.
> - If GitHub ever emails you that the workflow was disabled (it can happen after long inactivity), open the **Actions** tab and click **Enable workflow**.

### Making changes later

Edit files on your computer, then in GitHub Desktop:

1. Write a short summary.
2. Click **Commit to main**.
3. Click **Push origin**.

The site republishes automatically.

---

## Where things are

| You want to… | Edit this file |
|---|---|
| Add or remove a news source | `config/feeds.json` |
| Change which stories count as defence, or how they're tagged | `config/keywords.json` |
| Add a company to the startup directory | `config/companies.json` |
| Update arsenal numbers on Compare | `site/data/arsenal.json` |
| Add an equipment page | `site/data/equipment.json` |
| Add a glossary pop-up term | `site/data/glossary.json` |
| Update the spending table (once a year, when SIPRI publishes) | `site/data/budgets.json` |
| Add a map hotspot | `site/data/hotspots.json` |
| Change colours or fonts | `site/assets/css/style.css` |

**Where the news itself is stored:**
- It is generated automatically and lives on a separate branch called `data`, one file per month (`archive/2026-12.json`, …).
- Nothing is ever deleted.
- Keeping it off `main` stops the repository from growing every hour.

---

## Try it on your own computer

You need [Node.js](https://nodejs.org) 20 or newer. You already have it. Open a terminal in the `stratwire` folder and run:

```powershell
npm install
```

```powershell
npm run fetch
```

```powershell
npm run serve
```

Then open <http://localhost:8080>.

Other commands:
- `npm run test-feeds` checks which news feeds are working.
- `npm run digest` rebuilds this week's digest.

---

## How it works

**Every hour, `scripts/fetch.mjs`:**
1. Downloads every feed in `config/feeds.json`. Outlets without a usable feed are covered by Google News search feeds, which link to the original article.
2. Keeps stories that match the defence keywords. Dedicated defence outlets keep everything except obvious off-topic items.
3. Tags each story:
   - Region: India, Pakistan & Afghanistan, Russia–Ukraine, China & Indo-Pacific, Middle East.
   - Topic: Army, Navy, procurement, and so on.
   - Source type: Official, Wire, News, Analysis, Opinion.
4. Groups reports of the same event from different outlets into one story, with "also reported by…".
5. Updates the startup radar:
   - Company names are spotted in startup, funding and contract stories.
   - New names show as **unverified** until you add them to `config/companies.json`.

**`scripts/digest.mjs`** ranks the week's stories by how many outlets covered them. The digest for each week is final after Sunday night (UTC).

**Copyright:**
- The site shows only headlines and the short snippets publishers put in their own feeds.
- It always links to the original article.

**Accuracy:**
- Arsenal counts, specifications and budgets are approximate and maintained by hand.
- Check SIPRI, the IISS Military Balance or official sources before quoting a number.
