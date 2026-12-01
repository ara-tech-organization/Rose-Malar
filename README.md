# Rose Malar website + admin dashboard

React + Vite site with a WordPress-style admin dashboard backed by MongoDB.

## Run it locally

You need Node 20+ and the `.env` file in the project root (copy `.env.example` and fill it in).

```bash
npm install
npm run server     # terminal 1: API on http://localhost:4000
npm run dev        # terminal 2: site on http://localhost:5173/Rose-Malar-New/
```

- Website: http://localhost:5173/Rose-Malar-New/
- **Admin dashboard: http://localhost:5173/Rose-Malar-New/admin**

On the first start the server creates the admin user from `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `.env`.
After that the password lives (hashed) in MongoDB; change it under **Settings** in the dashboard.

## What the dashboard controls

| Section | What it does |
| --- | --- |
| Visual editor | The live site inside the dashboard. Click any text, link, photo or video, change it, press **Save changes**. |
| Text, links & images | Every change made in the editor, to edit again or restore the original. |
| Media library | Upload photos/videos (max 15 MB) to use anywhere. |
| Photo gallery | Add, reorder and delete gallery photos and categories. |
| Board & advisors | Add, edit and reorder the people on the Governance and Home pages. |
| Press & news | Announcements listed on the Media Room page. |
| Form entries | Membership form submissions, with status (new / contacted / closed), delete and CSV export. |

You can also visit any page of the site while signed in and use the **Edit this page** button.

## How it works

- `server/index.js`: Express API. Everything is stored in **one MongoDB collection**
  (`rosemalar_cms` in database `rosemalar`), with documents told apart by `kind`
  (`admin`, `site`, `media`, `submission`).
- `src/cms/`: loads the saved content and applies it to the rendered pages
  (`dom.js`), plus the in-page editor. Text is matched by its original wording, so the same
  sentence shown in two places is changed in both unless you tick “Change on this page only”.
- `src/admin/`: the dashboard.
- If the API is unreachable the public site simply shows its built-in content.

## Deploying

The public site is static (GitHub Pages) but the dashboard needs the API running somewhere that supports Node
(Render, Railway, a VPS, ...):

1. Deploy the repo's `server/` with the variables from `.env.example`
   (`CORS_ORIGINS` must include the site's origin, e.g. `https://<user>.github.io`).
2. Build the site with `VITE_API_URL=https://your-api-host` (add it as a repository variable and pass it to the
   build step in `.github/workflows/deploy.yml`).
3. In MongoDB Atlas, allow the API host's IP under Network Access.

Never commit `.env`; it is git-ignored.
