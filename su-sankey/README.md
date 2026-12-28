# Su-Sankey

Su-Sankey turns Mermaid Sankey source into an explorable flow diagram. It has
two parts: a browser-based demo for creating and sharing diagrams, and a
reusable library that adds interactive views and readability improvements to
Mermaid's Sankey renderer.

## Part 1: Demo site

[Open the live demo](https://kejriwalrahul.github.io/artifacts/su-sankey/).
The demo runs in the browser and uses the same library described below.

### Create and import

Paste Mermaid source in the **Editor** tab and select **Render diagram**, open
a local `.mmd`, `.mermaid`, or `.txt` file, or use **Import from link** with a
public raw HTTP(S) URL that permits cross-origin requests. Local files are read
in the browser, not uploaded. URL imports omit credentials and referrers and
time out after 15 seconds. The editor keeps user edits if an import finishes
after the source has changed.

The editor and diagram have separate tabs, so switching between source and
preview does not lose the diagram's place. An outlined circle beside the source
label means the current source has not been rendered; a filled circle means it
matches the diagram. **Clear** removes the draft and preview. The editor
contents are saved in this browser and restored on refresh. Select **i** in the
header for help.

### Explore without losing context

Small, cluttered branches start collapsed automatically, while major branches
stay open. Select a node with outgoing links to collapse or expand it. Short
ribbons represent hidden outflows; shared descendants remain visible when
another open branch reaches them. Reopening a branch preserves any nested
collapse choices. The [library design](#automatic-default-collapses) explains
how defaults are selected.

Press and hold a node, or use Shift+Enter, to focus on its downstream flow and
the direct feeders into that flow. Short ribbons preserve context for omitted
inflows and outflows. Select the **×** below the focused node to return to the
previous collapsed view. Hover over, tap, or tab to a ribbon to see its original
source, destination, and magnitude. Node tooltips show total inflow, outflow,
and available actions; totals include flows hidden by collapse or focus.

The diagram redraws for the visible branches and attempts to reduce ribbon
crossings. The viewport scrolls rather than making large diagrams unreadably
small. The demo reserves at least 144 pixels per row in the densest column and
160 pixels per column at 100% scale, with 56 units of node padding. Resizing or
rotating the device redraws the diagram while keeping the same area in view.

The **0.5×–1.5×** slider changes diagram height on desktop while preserving
label proportions. On touch devices, the slider and pinch gesture zoom both
dimensions. Zoom is anchored to the viewport center or pinch location, is kept
through redraws, and resets when a new source is rendered.

### Accessibility and appearance

Nodes are native buttons overlaid on the rendered SVG, with keyboard-accessible
expand/collapse and focus actions. Flow hit targets are keyboard-focusable and
expose their endpoints and magnitude. The editor and diagram tabs support arrow
keys, Home, and End. The header's theme toggle remembers the chosen light or
dark theme; until a choice is made, it follows the device setting. Theme
changes do not reset scale or selected branches.

### Share a snapshot

Open **Save & share**, select **Create share link**, and copy the result. The
link is a snapshot of the editor source, not its later edits, theme, zoom, or
branch selections. A recipient can open it without replacing their saved
draft. Fresh short links may show a confirmation page; **Copy direct link**
skips it. If shortening fails or the URL is too long, the direct link remains
available.

The demo gzip-compresses UTF-8 source into a URL-safe, versioned `#su=v1.`
fragment. Sources are limited to 1 MiB, and decoding enforces a decompressed
size limit. Creating a short link explicitly sends the **full URL, including
the fragment**, to [da.gd](https://da.gd/). The shortener request omits
credentials and the referrer, has an eight-second timeout, and accepts only
valid `https://da.gd/` short links. Compression is not encryption: anyone
with the link can read the source, so do not share secrets or private data.

### Run and deploy

From the repository root, with Node.js 24:

```sh
npm ci
npm run dev --workspace su-sankey
npm test --workspace su-sankey
```

`npm run build --workspace su-sankey` writes the demo to `dist/su-sankey/`
with relative asset paths. The shared Pages workflow publishes it; see the
[root README](../README.md#deployment).

## Part 2: Library

The library is a browser ES module, not a published npm package. It builds on
Mermaid's Sankey parser and renderer rather than requiring a separate input
format. In addition to static rendering, it prepares reusable views with
automatic default collapse, explicit collapse and focus, flow metadata,
readability-aware sizing, and reduced crossing attempts.

### API

```js
import { createSankeyDiagram, renderSankey } from 'su-sankey';

const source = `sankey-beta
Incoming,Completed,12
Incoming,Review,3`;
const svg = await renderSankey(source); // Static Mermaid rendering.

const diagram = await createSankeyDiagram(source, {
  minRowHeight: 144,
  minColumnWidth: 160,
  nodePadding: 56,
});
const collapsed = diagram.initialCollapsed(); // A fresh, mutable Set of node names.
collapsed.add('Incoming');
const view = diagram.view(collapsed, { width: 900, height: 500 });
// view.svg contains the resulting SVG; view.controls and view.flows describe its geometry.
const focused = diagram.focus('Completed');
```

Both entry points accept plain Mermaid source beginning with `sankey-beta` or
`sankey` on its own line and reject invalid input. `renderSankey()` returns a
static SVG string. `createSankeyDiagram()` prepares the parsed model and
returns:

- `initialCollapsed()`: a fresh mutable copy of the automatically chosen set.
- `view(collapsed?, size?)`: a view for a set of collapsed node names. Omit
  the set for the defaults, or pass `new Set()` to show the full diagram.
- `focus(id, size?)`: a focused view independent of the collapse set; an
  unknown node is an error.

The optional size is `{ width, height }` in CSS pixels. Both dimensions must be
positive; the library floors them to whole pixels. A result can exceed the
requested size when layout minimums require scrolling.

`createSankeyDiagram()` accepts these options:

| Option | Default | Meaning |
| --- | --- | --- |
| `autoCollapseTarget` | `12` | Positive safe integer: desired maximum nodes per column for initial collapse, not a guaranteed limit. |
| `minRowHeight` | `0` | Non-negative finite minimum height per row in the densest visible column. |
| `minColumnWidth` | `0` | Non-negative finite minimum width per visible column. |
| `nodePadding` | `36` | Optional non-negative finite spacing between stacked nodes. |

Each view contains `svg`, `width`, `aspectRatio`, and `viewBox`. Its `controls`
describe node `id`, `collapsed` state, original `inflow` and `outflow`, and
`bounds` as fractions of the SVG view box. Nodes that can focus but cannot
toggle have `focusOnly` set. Its `flows` expose each ribbon's original
`source`, `target`, and `magnitude`, plus its Bézier `path` and `strokeWidth`
in view-box coordinates. These outputs let an application position its own
interactive controls without parsing SVG artwork.

### Visibility, focus, and short ribbons

For a collapsed view, traversal starts at all roots and follows outgoing links
except from collapsed nodes. A descendant remains visible if *any* open path
reaches it; it is not hidden merely because one parent was collapsed. The
caller owns the collapse set, so a hidden nested selection is preserved and
becomes effective again when its ancestor is reopened.

For a focused view, traversal first collects the selected node and everything
downstream. It then includes the direct incoming sources of each node in that
subflow, along with links between included nodes. This shows immediate feeders
without expanding the entire upstream graph.

Both views preserve context at their boundaries. The library adds synthetic
endpoint nodes and links for omitted inflows or outflows so Mermaid can lay
them out. After layout, those synthetic nodes are removed and their ribbons are
truncated to short, horizontal stubs. The original link is retained for flow
metadata, including parallel links and their individual magnitudes. Node
inflow and outflow are calculated from the original model and do not change
when links are hidden. Zero-valued collapsed nodes receive usable control
bounds even when their rendered height is zero.

### Automatic default collapses

The initial collapsed set is chosen once when a diagram is created. Users may
subsequently override it; the target is a readability goal, not a hard cap or
a globally optimal solution.

Definitions:

- A **root** has no incoming links. **Total root flow** is the sum of all
  outgoing link flows from all roots.
- A branch's **share** is its total outgoing flow divided by total root flow.
  Roots and branches with a share of at least 10% are protected from automatic
  collapse. A protected node may still be hidden behind a collapsed ancestor.
- A node's **flow value** is the larger of its total inflow and total outflow.
  A **crumb** has a value strictly below 1% of total root flow.
- A candidate's **hidden nodes** are currently reachable nodes that would no
  longer be reachable after collapsing it.

If total root flow is zero, nothing is selected. Otherwise, starting with no
collapses, the algorithm repeatedly considers visible, uncollapsed, non-root
branches with outgoing links. Protected branches and candidates that would hide
no nodes are skipped. It calculates one of two gains for each candidate:

1. **Crumb-fan gain:** if at least three hidden nodes are all crumbs, the gain
   is their count. This prioritizes removing multiple tiny, hard-to-read labels,
   even when the column target has already been met.
2. **Crowding gain:** otherwise, the gain is the reduction in column overflow,
   where `overflow = sum(max(0, nodesInColumn - target)^2)`. Squaring makes
   heavily crowded columns more influential.

Only positive gains qualify. A candidate's score is its gain divided by its
branch share; a zero-share branch with positive gain scores infinity. Crumb
fans take priority over crowding candidates, and the highest score within the
same category wins. Ties keep the first candidate in model node order. The
winner is added to the collapsed set, and the algorithm recomputes visibility
and scores until no candidate qualifies. Each iteration adds a previously
uncollapsed branch, so it terminates.

The overflow model mirrors the renderer's justify alignment: nodes use their
longest-path depth from a root, while terminal nodes move to the last column.
It counts synthetic stub endpoints as part of the visible model, so selection
accounts for the layout space retained by collapsed branches.

### Layout and crossing reduction

The library registers a Sankey layout hook with its own Mermaid instance.
Interactive render requests are keyed by render ID, allowing the hook to lay
out a filtered model and return its geometry; ordinary `renderSankey()` calls
use Mermaid's normal layout. The hook's per-request state is removed after
rendering.

Mermaid first lays out the visible model. The library measures the densest
column and number of columns, applies the requested row-height and column-width
minimums, and relayouts as needed. For a requested container size, it also
accounts for label and stroke overhangs when possible; minimums take precedence.
Collapsed and focused views reuse the full view's node colors and sizing
reference for the same container size, and the full layout is cached for the
most recently requested size.

To reduce crossings, the library counts inversions in ribbon endpoint order
for links spanning the same pair of columns. It tries up to four alternating
incoming- and outgoing-neighbor ordering sweeps, relayouts each candidate, and
keeps a candidate only if its measured crossing count improves on the best
one so far. This heuristic preserves the baseline when it finds no improvement;
it does not guarantee a crossing-free or globally optimal layout.

The demo keeps its artwork and overlaid flow and node controls aligned using
the same view box. On desktop it counter-scales labels when stretching diagram
height; on touch devices it scales the complete diagram. During a resize it
restores the viewport's saved center instead of relying on browser scroll
clamping.
