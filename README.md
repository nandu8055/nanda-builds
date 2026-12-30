# Nanda Builds

Interactive 3D miniature world portfolio of Nanda Kishore, backend developer.

Live: https://nanda-builds-a95.pages.dev

## Structure (reusable template)

```
index.html      page markup only
css/style.css   all styles (mobile = compact scrollable bottom sheet)
js/data.js      EDIT CONTENT HERE — districts, projects, services, links
js/main.js      3D world engine (Three.js via CDN)
```

To reuse: edit `js/data.js`, swap the name/links in `index.html`, deploy the folder to any static host. No build step.

## Deploy

Push to `main` → GitHub Actions (`.github/workflows/deploy.yml`) deploys to Cloudflare Pages.
