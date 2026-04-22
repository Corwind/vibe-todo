package domain

// HasCycle reports whether the directed dependency graph contains a cycle.
//
// The graph is expressed as adjacency lists: graph[a] = []{b, c} means
// "a depends on b and c" (edges a -> b, a -> c).  A self-loop (a -> a)
// counts as a cycle.  Unknown node references (edges pointing to nodes
// absent from the graph keys) do NOT cause a cycle; callers should
// validate referenced-node existence separately.
//
// Complexity: O(V + E).  Iterative DFS with three-color marking avoids
// both stack overflow on deep graphs and repeated work.
func HasCycle(graph map[string][]string) bool {
	const (
		white = 0 // unvisited
		gray  = 1 // in current DFS path
		black = 2 // fully explored
	)

	color := make(map[string]int, len(graph))

	// Stable iteration is not required for correctness; the presence of
	// a cycle is a property of the graph, not the traversal order.
	for start := range graph {
		if color[start] != white {
			continue
		}
		// Iterative DFS.  Each stack frame tracks the node and the index
		// of the next outgoing edge to explore.
		type frame struct {
			node string
			i    int
		}
		stack := []frame{{node: start, i: 0}}
		color[start] = gray

		for len(stack) > 0 {
			top := &stack[len(stack)-1]
			neighbors := graph[top.node]
			if top.i >= len(neighbors) {
				// Done with this node: pop and mark black.
				color[top.node] = black
				stack = stack[:len(stack)-1]
				continue
			}
			next := neighbors[top.i]
			top.i++

			switch color[next] {
			case gray:
				// Back-edge into the current DFS path → cycle.
				return true
			case black:
				// Already fully explored; skip.
				continue
			default:
				color[next] = gray
				stack = append(stack, frame{node: next, i: 0})
			}
		}
	}
	return false
}
