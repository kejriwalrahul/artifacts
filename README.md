# artifacts

## Sankey++

Sankey++ is a browser library for rendering and exploring Mermaid Sankey
diagrams with collapsible branches.

Run the demo with Node.js 24:

```sh
npm ci
npm run dev
```

Paste a diagram and select **Render diagram**, or choose a local `.mmd`,
`.mermaid`, or `.txt` file to render it immediately. Files are read in the
browser and are not uploaded to a server.

Use a node's **Collapse** button below the preview to hide outgoing links and
downstream nodes that can't be reached through another open branch. **Expand**
restores that branch without resetting its nested collapse states. Nodes keep
their original positions and flow sizes so the diagram doesn't jump.

### Library API

The demo uses the same browser ES module exported by this project. The
package is not published to npm.

```js
import { createSankeyDiagram, renderSankey } from 'sankey-plus';

const source = `sankey-beta
Incoming,Completed,12
Incoming,Review,3`;
const svg = await renderSankey(source); // Static rendering.

const diagram = await createSankeyDiagram(source);
const view = diagram.view(new Set(['Incoming']));
// view.svg contains the filtered SVG; view.controls lists visible branches.
```

Pass plain Mermaid source beginning with the Sankey header on its own line.
Both functions reject invalid input. `view()` takes a set of collapsed node
names (omitting it shows the full diagram). Each entry in `view.controls`
contains the node's `id` and `collapsed` state. The demo displays the SVG as an
image instead of inserting pasted content into the page DOM.

### GitHub Pages

In the repository's **Settings → Pages**, set **Build and deployment → Source**
to **GitHub Actions**. The account plan must support GitHub Pages for private
repositories. A private repository does not by itself make its Pages site private.

The Pages workflow deploys on pushes to `main` and can also be run manually
from **Actions → Deploy Sankey++ demo**. After deployment, the demo is available
at `https://kejriwalrahul.github.io/artifacts/`. `npm run build` writes the
site to `dist/` with relative asset paths.