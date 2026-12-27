# Walbox preview clone

Run the local preview with Node.js 20 or later.

```sh
npm ci
npm run dev
```

Open [the Overview dashboard](http://localhost:3000/preview/#overview). The root URL also opens the preview. Use `npm run build` followed by `npm start` to serve the static production output in `dist/`. Set `PORT` to use a different port.

The project vendors the published Walbox preview HTML, React bundles, stylesheet, font, favicon, and images under `site/preview/`. This preserves the preview's original UI and demo workflows, including its hash routes. The checkout contains the compiled browser distribution. A separate editable Walbox template source package would come from the owner.

The local preview serves its application assets from disk. The original demo data and any explicit outbound links are preserved. `npm run build` runs offline after dependency installation.

For a browser comparison, start the local server and run the verifier. The comparison contacts the original preview and writes screenshots under `docs/design-references/`.

```sh
npx playwright install chromium
npm run verify -- http://localhost:3000/preview/#overview
```

See the [page structure](docs/research/PAGE_TOPOLOGY.md) and [browser behavior notes](docs/research/BEHAVIORS.md) for the captured reference details.
