# artifacts

## Su-Sankey

Su-Sankey is a browser library for rendering and exploring Mermaid Sankey
diagrams with collapsible branches.

Run the demo with Node.js 24:

```sh
npm ci
npm run dev
```

Use the **Editor** tab to paste Mermaid source, adjust **Collapse settings**,
or **Clear** the draft. Select **Render diagram**, open a local `.mmd`,
`.mermaid`, or `.txt` file, or select **Import from link** to open the result
in the **Diagram** tab. Link imports need a public raw file URL that permits
cross-origin requests. Local files are read in the browser, not uploaded.
Switch tabs without losing your place in the diagram.
An outlined circle means the source or settings have not been rendered; a
filled circle means they match the diagram. Select **i** in the header for help.

The header's theme toggle remembers your choice in this browser. Until you
choose a theme, it follows your device's light or dark setting. The diagram
updates immediately to match without resetting its scale or selected branches.
Its transparent background shows the workspace color in either theme.

The demo saves the editor contents and both auto-collapse settings in this
browser and restores them on refresh. **Auto-collapse above** defaults to 8:
branches with nine or more distinct direct children start collapsed.
**Min flow to expand (%)** collapses branches whose outgoing flow is strictly
below the given percentage of the total flow leaving all root nodes. Either
check can collapse a branch; use **-1** to disable either check independently.
The flow check is off by default and is skipped if total root outflow is zero.
Select **Render diagram** to apply changes.

To share a snapshot, open **Save & share**, select **Create share link**, and
copy the result. Su-Sankey compresses the Mermaid source into the URL and sends
that URL to [da.gd](https://da.gd/) to shorten it. Fresh short links may show a
confirmation page; use **Copy direct link** to skip it. The direct link is also
available if shortening fails or the URL is too long. Opening either link renders
the diagram without replacing the recipient's saved draft. Only the source is
shared, not the editor settings. Compression is not privacy: don't share secrets
or private information.

Both tabs fill the remaining viewport, with scrolling inside the source,
settings, and diagram instead of at page level. The diagram
fills the preview and redraws when the window is resized or the device
rotates, keeping the same part of the diagram in view. The tallest stack sets
the minimum diagram height at 144 pixels per node at 100% scale. Diagrams also
keep a minimum width per column on narrow screens; scroll inside the preview
to see the rest rather than shrinking the nodes and labels.

Use the **0.5×–1.5×** slider above the diagram. On desktop, it changes only
the height and keeps the labels at their original proportions. On touch
devices, the slider and pinch gesture zoom both dimensions. Set the slider
to **1.00×** for the original size. The scale is kept when the diagram redraws
and resets when you render a new source.

Hover over, tap, or tab to a flow ribbon to see its source, destination, and
magnitude. Short ribbons still show the original endpoints.
Hover over or tab to a node to see its name, total incoming and outgoing
flow, and available action. Node totals include flows hidden by collapse or focus.

Click a node with outgoing links (or focus it with Tab and press Enter or
Space) to replace its outgoing links with short ribbons and hide downstream
nodes that no other open branch reaches. Activate a collapsed node to expand it
without resetting nested collapse states. A dashed outline marks collapsed
nodes. The diagram redraws to fit the visible branches and tries alternate
node orders to reduce flow-line crossings, so nodes can move as you toggle them.

Press and hold a node, or use Shift+Enter, to isolate its downstream flow and
one upstream hop into any node in that subflow. Short ribbons stand in for
deeper ancestors and unrelated outflows. A high-contrast outline marks the
focused node. Select the **×** centered just below that node to restore the
previous view and its collapsed branches.

### Library API

The demo uses the same browser ES module exported by this project. The
package is not published to npm.

```js
import { createSankeyDiagram, renderSankey } from 'su-sankey';

const source = `sankey-beta
Incoming,Completed,12
Incoming,Review,3`;
const svg = await renderSankey(source); // Static rendering.

const diagram = await createSankeyDiagram(source);
const view = diagram.view(new Set(['Incoming']));
// view.svg contains a new layout of the visible flows.
```

Pass plain Mermaid source beginning with the Sankey header on its own line.
Both functions reject invalid input. `view()` takes a set of collapsed node
names. Omit it to use the default collapsed branches, or pass `new Set()` to
show the full diagram. In `createSankeyDiagram()` options, `collapseThreshold`
is a non-negative safe integer (default 8) and `minFlowToExpand` is a percentage
from 0 to 100. Either accepts `-1` to disable its check.
Use `diagram.initialCollapsed()` to get a fresh, mutable copy of the default
set for interactive toggles. Each entry in `view.controls` contains the node's
`id`, `collapsed` state, and `bounds` as fractions of the SVG view box.
Controls that can focus but not toggle a branch have `focusOnly`
set. The demo uses `view.width`, `view.aspectRatio`, and those bounds
to size the image and position native controls over the nodes.
`view.flows` exposes each ribbon's original endpoints and magnitude, along
with its path and stroke width in `view.viewBox` coordinates.
To keep diagrams readable, pass `{ minRowHeight: 144, minColumnWidth: 160, nodePadding: 56 }` as
the second argument to `createSankeyDiagram()`, as the demo does. These set a
minimum layout height per visible row in the most densely stacked column, and
a minimum width per visible column. `nodePadding` sets the spacing between
stacked nodes.
Use `diagram.focus(nodeId)` to render a focused view independently of collapse state.
Both `view()` and `focus()` accept an optional last argument, `{ width, height }`
in CSS pixels, to lay the diagram out for a container of that size; the
minimums above still apply, so the result can be larger and need scrolling.

### GitHub Pages

In the repository's **Settings → Pages**, set **Build and deployment → Source**
to **GitHub Actions**. The account plan must support GitHub Pages for private
repositories. A private repository does not by itself make its Pages site private.

The Pages workflow deploys on pushes to `main` and can also be run manually
from **Actions → Deploy Su-Sankey demo**. After deployment, the demo is available
at `https://kejriwalrahul.github.io/artifacts/su-sankey/`; the site root
redirects there. `npm run build` writes the demo to `dist/su-sankey/` with
relative asset paths and copies `site/index.html` to `dist/` as the redirect.