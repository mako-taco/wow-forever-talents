# Forever Talents

**[Open the calculator](https://mako-taco.github.io/wow-forever-talents/)**

A fast, lightweight talent calculator for **WoW Forever**. It's a static site with no build step, no framework and no ads, and once loaded it works offline.

- All 9 classes, with talent data taken from Wowhead's WoW Forever calculator
- Click to add a point, right-click (or Shift-click, or long-press on mobile) to remove one
- Enforces tier requirements, prerequisites and the 51-point cap
- **Named builds saved in your browser** (localStorage): save, update, rename, delete
- Export and import saved builds as a JSON file, for backup or moving between browsers
- Shareable links: the build is kept in the URL (`#shaman/05-0502-1`)

## Run locally

Open `index.html` in a browser. That's all: no server is needed.

> Builds you save are tied to the browser *and* to where the page lives. Builds saved on
> `file://` don't show up on the GitHub Pages site, and the reverse is also true.
> Use **Export all** / **Import** to move them.

## Host on GitHub Pages

1. Push this folder to a GitHub repo.
2. In the repo, go to **Settings → Pages → Build and deployment**, pick **Deploy from a branch**, then choose `main` and `/ (root)`.
3. The site is published at `https://<user>.github.io/<repo>/`.

## Updating talent data

When Wowhead updates the Forever talents, run this from the repo root on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File tools\update-data.ps1
```

It regenerates `data/talents.js` and downloads any new icons or tree backgrounds. Builds that were saved with an older data version are flagged "older data" in the list, because a talent may have moved.

## Layout

```
index.html          page shell
css/style.css       styles
js/app.js           calculator, URL encoding, saved builds
data/talents.js     generated talent data (window.TALENT_DATA)
img/icons, img/bg   talent icons and tree backgrounds
tools/              data updater
```

## Credits

Talent data, icons and artwork are © Blizzard Entertainment. This is a fan project and is not affiliated with Blizzard.
