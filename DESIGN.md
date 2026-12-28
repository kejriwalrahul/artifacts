# Automatic Sankey branch collapse

Su-Sankey chooses an initial set of collapsed branches to make a diagram easier
to scan without hiding important flows. The choice is made once when a diagram
is created; users can still expand or collapse any branch, and each view is
computed from the requested collapsed set.

## Terms and flow measures

- A **root** is a node with no incoming links.
- **Total root flow** is the sum of the outgoing link flows of all roots.
- A branch's **share** is its total outgoing flow divided by total root flow.
  Roots and branches with a share of at least 10% are protected and are never
  collapsed by the default-selection algorithm.
- A node's **flow value** is the larger of its total inflow and total outflow.
  A node is a **crumb** when its flow value is strictly less than 1% of total
  root flow.
- A **hidden node** is reachable in the current view but not reachable after
  collapsing the candidate branch.

If total root flow is zero, the algorithm selects no default collapses.

## Selection

Starting with no collapsed branches, the algorithm repeatedly considers each
currently visible, non-root node that has outgoing links and is not already
collapsed. It skips protected branches and branches whose collapse would hide
no nodes. For each remaining candidate it computes one of two gains:

1. **Crumb-fan gain:** if at least three nodes would be hidden and every one is
   a crumb, the gain is the number of hidden nodes.
2. **Crowding gain:** otherwise, the gain is the reduction in column overflow.

Column overflow is the sum, across columns, of the squared excess over the
target number of nodes:

```text
overflow = sum(max(0, nodesInColumn - target)^2)
```

For either gain, the candidate score is `gain / branchShare`; a zero-share
branch with positive gain has an infinite score. Crumb-fan candidates always
take priority over crowding candidates. Within the same category, the candidate
with the highest score is selected. The algorithm adds that branch to the
collapsed set and repeats. It stops when no candidate has a positive gain.
Ties retain the first candidate in the model's node order.

The default target is 12 nodes per column and can be changed with
`autoCollapseTarget`.

## Column model

The overflow calculation mirrors the Sankey renderer's justify alignment:
nodes are assigned to the longest-path depth from any root, while terminal
nodes are placed in the final column. For a collapsed branch, its short stub
ribbons remain in the visible model and are counted as nodes in the appropriate
columns. This makes the objective measure the clutter that remains on screen,
not just the underlying uncollapsed graph.

## Visibility and termination

Roots seed a graph traversal. Traversal follows outgoing links except from
collapsed nodes, and each reachable node is processed once. A node remains
visible whenever any open path reaches it, so collapsing one branch does not
hide a descendant still reached from another branch. Outgoing links cut by a
collapse are represented as short stubs.

Every accepted candidate adds one previously uncollapsed branch to the set;
there are finitely many branches, so selection terminates. Crumb fans are
selected ahead of crowding improvements because they remove several tiny,
hard-to-read labels even when doing so is not the best reduction in column
overflow.
