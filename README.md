# artifacts

A collection of small, self-contained browser tools. Each artifact has its own
folder, README, tests, and demo page, published at
`https://kejriwalrahul.github.io/artifacts/<name>/`.

## Artifacts

| Artifact | Description | Demo |
| --- | --- | --- |
| [Su-Sankey](su-sankey/) | Render and explore Mermaid Sankey diagrams with collapsible branches. | [Open](https://kejriwalrahul.github.io/artifacts/su-sankey/) |

## Repository layout

```text
.
├── <name>/                  One folder per artifact
│   ├── README.md            Usage, API, and development notes
│   ├── package.json         npm workspace named <name>
│   ├── index.html           Demo page entry point
│   └── ...                  Source, demo, and test files
├── site/index.html          Landing page at /artifacts/
├── scripts/build.js         Builds all artifacts into dist/
└── .github/workflows/       Shared GitHub Pages deployment
```

The root `package.json` lists each artifact folder as an npm workspace, so one
`npm ci` installs everything and one lockfile pins dependencies for the whole
repository.

## Development

Use Node.js 24.

```sh
npm ci                                # Install dependencies for all artifacts
npm test                              # Run every artifact's tests
npm run build                         # Build all demos into dist/
npm run dev --workspace <name>        # Develop one artifact
```

## Shared policies

These apply to every artifact unless its README documents an exception.

- **Self-contained folders.** Keep an artifact's code, demo, tests, and docs
  inside its folder. Artifacts don't import from one another.
- **One URL per artifact.** The folder name is the URL slug: lowercase words
  joined by hyphens. Each `build` script writes to `../dist/<name>/` with
  relative asset paths (`--base=./`).
- **Static and client-side.** Demos run entirely in the browser on GitHub
  Pages, with no backend and no secrets in the repository.
- **Privacy.** Don't send user content to third parties except through an
  explicit user action, such as importing a link or creating a share link.
  Document each such service in the artifact's README and in the UI.
- **Browser storage.** Prefix `localStorage` keys with `artifacts:<name>:` so
  artifacts on the shared origin don't collide.
- **Demo pages.** Include a GitHub corner badge linking to the artifact's
  folder (`https://github.com/kejriwalrahul/artifacts/tree/main/<name>`).
  Support light and dark themes, following the device setting until the user
  chooses one. Layouts must work on desktop and mobile and be usable with a
  keyboard.
- **Dependencies.** Pin exact versions. Add dependencies to the artifact's own
  `package.json`, not the root.
- **Tests.** Each artifact provides an `npm test` script. Deployment runs every
  artifact's tests and stops if any fail.

## Adding an artifact

1. Create `<name>/` with a `package.json` named `<name>` that defines `build`
   and `test` scripts. The `build` script must write to `../dist/<name>/`.
2. Add `<name>` to `workspaces` in the root `package.json` and run `npm install`
   to update the lockfile.
3. Add a `README.md` in the folder and a row in the table above.
4. Link the demo from `site/index.html`.

## Deployment

In **Settings → Pages**, set **Build and deployment → Source** to
**GitHub Actions**. The **Deploy artifacts** workflow runs on pushes to `main`
and can be run manually from the **Actions** tab. It installs dependencies, runs
`npm test` and `npm run build`, and publishes `dist/` to
`https://kejriwalrahul.github.io/artifacts/`.
