# artifacts

## Sankey++

Sankey++ is a browser library for rendering Mermaid Sankey diagrams. This
starter delegates rendering to Mermaid; it does not add custom layout,
syntax, or styling features yet.

Run the demo with Node.js 24:

```sh
npm ci
npm run dev
```

Paste a diagram and select **Render diagram**, or choose a local `.mmd`,
`.mermaid`, or `.txt` file to render it immediately. Files are read in the
browser and are not uploaded to a server.

### Library API

The demo uses the same browser ES module exported by this project. The
package is not published to npm.

```js
import { renderSankey } from 'sankey-plus';

const svg = await renderSankey(`sankey-beta
Incoming,Completed,12
Incoming,Review,3`);
```

Pass plain Mermaid source beginning with the Sankey header on its own line.
The function returns an SVG string and rejects invalid input. The demo displays
the SVG as an image instead of inserting pasted content into the page DOM.

### GitHub Pages

In the repository's **Settings → Pages**, set **Build and deployment → Source**
to **GitHub Actions**. The account plan must support GitHub Pages for private
repositories. A private repository does not by itself make its Pages site private.

The Pages workflow deploys on pushes to `main` and can also be run manually
from **Actions → Deploy Sankey++ demo**. After deployment, the demo is available
at `https://kejriwalrahul.github.io/artifacts/`. `npm run build` writes the
site to `dist/` with relative asset paths.