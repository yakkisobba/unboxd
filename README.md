# un[boxd]

**Your Letterboxd diary, unwrapped.**

unboxd turns your Letterboxd diary into a monthly recap you can browse and share. Enter a username to see a month's films, ratings, watch activity and top genre in a box, then download it as an image :D

**Live:** [gounboxd.vercel.app](https://gounboxd.vercel.app)

![unboxd home screen](./resources/homescreen.png)

---

## Features

- **Monthly recaps.** Each month gets its own box with films logged, films rated, rewatches and average rating.
- **Month shelf.** Browse the last 12 months from a row of boxes. The current month unlocks on the 7th, so early-month recaps aren't nearly empty.
- **Four favourites.** The month's highest-rated films, with posters.
- **Watch activity.** A calendar heatmap of the days you watched films.
- **Top genre.** The most common genre among the month's films.
- **Shareable image.** Download the box as a 1080×1080 PNG (rendered at 2× for sharp screens), ready for stories and posts.
- **Full history from your export.** Upload your Letterboxd data export to see months beyond the latest 50 diary entries. The file is read in your browser and never uploaded.

![stats screen](./resources/statsscreen.png)

---

## How it works

| Source | What it provides | Limits |
|---|---|---|
| **Public RSS feed** (`letterboxd.com/<user>/rss/`) | Your most recent diary entries, with ratings, rewatches and posters | About 50 entries |
| **Letterboxd data export** (optional upload) | Your complete diary | Read in your browser, never sent to a server |
| **Letterboxd film pages** | Genres, plus posters for films from the export | Looked up only for the selected month |

No login or API key is required. Usernames must belong to public accounts.

To get your export: **Letterboxd → Settings → Data → Export your data**, then upload the `.zip` (or the `diary.csv` inside it).

---

## Tech stack

- [Next.js](https://nextjs.org/) (App Router) and React
- [Tailwind CSS](https://tailwindcss.com/) for base styles
- [Cheerio](https://cheerio.js.org/) to parse RSS and HTML
- [html-to-image](https://github.com/bubkoo/html-to-image) to render the downloadable image
- [fflate](https://github.com/101arrowz/fflate) to read the export zip in the browser
- Deployed on [Vercel](https://vercel.com/)

---

## Project structure

```
app/
  page.tsx               Home page and dashboard
  api/scrape/            Reads a user's RSS feed
  api/genres/            Genres and posters from Letterboxd film pages
  api/poster/            Same-origin poster proxy for image export
components/              Box, month shelf, heatmap, film cards, loader
lib/
  scraper.ts             RSS parsing
  letterboxdExport.ts    Export (.zip / .csv) parsing
  stats.ts, months.ts    Monthly stats and month availability
  exportImage.ts         Square PNG export
```

---

## Running locally

Requires Node.js 18 or later.

```bash
git clone <your-repo-url>
cd unboxd
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

To check a production build:

```bash
npm run build
```

---

## Disclaimer

unboxd is an independent project and is not affiliated with or endorsed by Letterboxd. It uses only public data and data you choose to upload.

Made by [yakisobaa](https://letterboxd.com/yakisobaa).
