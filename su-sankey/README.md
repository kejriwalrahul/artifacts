# Su-Sankey

Su-Sankey is a browser library for rendering and exploring Mermaid Sankey
diagrams with collapsible branches.

Live demo: https://kejriwalrahul.github.io/artifacts/su-sankey/

## Development

From the repository root, with Node.js 24:

```sh
npm ci
npm run dev --workspace su-sankey
npm test --workspace su-sankey
```

## Demo

Use the **Editor** tab to paste Mermaid source or **Clear** the draft. Select **Render diagram**, open a local `.mmd`,
`.mermaid`, or `.txt` file, or select **Import from link** to open the result
in the **Diagram** tab. Link imports need a public raw file URL that permits
cross-origin requests. Local files are read in the browser, not uploaded.
Switch tabs without losing your place in the diagram.
An outlined circle means the source has not been rendered; a filled circle
means it matches the diagram. Select **i** in the header for help.

The header's theme toggle remembers your choice in this browser. Until you
choose a theme, it follows your device's light or dark setting. The diagram
updates immediately to match without resetting its scale or selected branches.
Its transparent background shows the workspace color in either theme.

The demo saves the editor contents in this browser and restores them on
refresh. Select **Render diagram** to apply changes.

### Default collapsed branches

Each diagram opens with branches collapsed automatically so it is easy to scan;
expand or collapse any branch afterward. Root nodes and branches carrying at
least 10% of the total flow leaving all root nodes always start open. Su-Sankey
then repeats these steps until neither applies:

1. Collapse a branch whose hidden nodes are all *crumbs*, carrying less than 1%
   of total root flow, once it would hide at least three of them. Such fans add
   labels without readable ribbons.
2. Otherwise, collapse the branch that most reduces crowding for the least flow
   hidden. Crowding is the squared number of nodes above 12 in each column, as
   the renderer stacks them, counting the short ribbon a collapsed branch keeps.

Shared descendants stay visible while another open branch still reaches them.
Nothing is collapsed if total root flow is zero.

To share a snapshot, open **Save & share**, select **Create share link**, and
copy the result. Su-Sankey compresses the Mermaid source into the URL and sends
that URL to [da.gd](https://da.gd/) to shorten it. Fresh short links may show a
confirmation page; use **Copy direct link** to skip it. The direct link is also
available if shortening fails or the URL is too long. Opening either link renders
the diagram without replacing the recipient's saved draft. Compression is not
privacy: don't share secrets or private information.

Both tabs fill the remaining viewport, with scrolling inside the source,
editor actions, and diagram instead of at page level. The diagram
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

## Library API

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
show the full diagram. The `autoCollapseTarget` option of `createSankeyDiagram()`
sets the nodes per column that default collapsing aims for, as described in
[Default collapsed branches](#default-collapsed-branches). It is a positive
safe integer and defaults to 12.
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

## Deployment

`npm run build --workspace su-sankey` writes the demo to `dist/su-sankey/` with
relative asset paths. The repository's shared Pages workflow publishes it; see
the [root README](../README.md#deployment).
