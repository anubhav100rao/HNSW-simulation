// ── HNSW Core Logic ──────────────────────────────────────────────────────────

export const euclidean = (a, b) =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

export function randomLevel(mL) {
  let level = 0;
  while (Math.random() < mL && level < 4) level++;
  return level;
}

export function createHNSW() {
  return {
    nodes: [],
    layers: [[], [], [], [], []],
    edges: [new Map(), new Map(), new Map(), new Map(), new Map()],
    maxLevel: 0,
    entryPoint: null,
    M: 4,
    mL: 0.35,
  };
}

export function getNeighbors(graph, nodeId, layer) {
  return graph.edges[layer].get(nodeId) || [];
}

export function addEdge(graph, a, b, layer) {
  if (!graph.edges[layer].has(a)) graph.edges[layer].set(a, []);
  if (!graph.edges[layer].has(b)) graph.edges[layer].set(b, []);
  const aN = graph.edges[layer].get(a);
  const bN = graph.edges[layer].get(b);
  if (!aN.includes(b)) aN.push(b);
  if (!bN.includes(a)) bN.push(a);
}

export function pruneEdges(graph, nodeId, layer, M) {
  const neighbors = graph.edges[layer].get(nodeId) || [];
  if (neighbors.length <= M) return;
  const node = graph.nodes[nodeId];
  neighbors.sort(
    (a, b) =>
      euclidean(node, graph.nodes[a]) - euclidean(node, graph.nodes[b])
  );
  const removed = neighbors.splice(M);
  removed.forEach((r) => {
    const rN = graph.edges[layer].get(r);
    if (rN) {
      const idx = rN.indexOf(nodeId);
      if (idx !== -1) rN.splice(idx, 1);
    }
  });
}

export function insertNode(graph, point) {
  const id = graph.nodes.length;
  const level = randomLevel(graph.mL);
  const node = { ...point, id, level };
  graph.nodes.push(node);

  const steps = [];

  for (let l = level; l >= 0; l--) {
    graph.layers[l].push(id);
  }

  if (graph.entryPoint === null) {
    graph.entryPoint = id;
    graph.maxLevel = level;
    steps.push({ type: 'insert_entry', nodeId: id, level });
    return { graph, steps, node };
  }

  let ep = graph.entryPoint;

  // Traverse from top to node's level
  for (let l = graph.maxLevel; l > level; l--) {
    steps.push({ type: 'traverse', layer: l, current: ep, target: id });
    let changed = true;
    while (changed) {
      changed = false;
      const neighbors = getNeighbors(graph, ep, l);
      for (const n of neighbors) {
        if (
          euclidean(graph.nodes[n], node) <
          euclidean(graph.nodes[ep], node)
        ) {
          ep = n;
          changed = true;
          steps.push({ type: 'greedy_move', layer: l, from: ep, to: n, target: id });
        }
      }
    }
  }

  // Insert at each layer from level down to 0
  for (let l = Math.min(level, graph.maxLevel); l >= 0; l--) {
    steps.push({ type: 'search_layer', layer: l, current: ep, target: id });

    const candidates = graph.layers[l].filter((n) => n !== id);
    candidates.sort(
      (a, b) =>
        euclidean(graph.nodes[a], node) - euclidean(graph.nodes[b], node)
    );

    const closest = candidates.slice(0, graph.M);
    for (const c of closest) {
      addEdge(graph, id, c, l);
      steps.push({ type: 'add_edge', layer: l, from: id, to: c });
    }

    for (const c of closest) {
      pruneEdges(graph, c, l, graph.M * 2);
    }

    if (closest.length > 0) ep = closest[0];
  }

  if (level > graph.maxLevel) {
    graph.maxLevel = level;
    graph.entryPoint = id;
  }

  return { graph, steps, node };
}

export function searchNN(graph, query, k = 1) {
  if (!graph.nodes.length) return { results: [], steps: [] };
  const steps = [];
  let ep = graph.entryPoint;

  for (let l = graph.maxLevel; l >= 1; l--) {
    steps.push({ type: 'search_enter_layer', layer: l, current: ep });
    let changed = true;
    while (changed) {
      changed = false;
      const neighbors = getNeighbors(graph, ep, l);
      for (const n of neighbors) {
        if (
          euclidean(graph.nodes[n], query) <
          euclidean(graph.nodes[ep], query)
        ) {
          steps.push({ type: 'search_move', layer: l, from: ep, to: n });
          ep = n;
          changed = true;
        }
      }
    }
  }

  // Layer 0: collect k nearest
  steps.push({ type: 'search_enter_layer', layer: 0, current: ep });
  const visited = new Set([ep]);
  const candidates = [{ id: ep, dist: euclidean(graph.nodes[ep], query) }];
  const results = [...candidates];
  let ptr = 0;

  while (ptr < candidates.length) {
    const curr = candidates[ptr++];
    const neighbors = getNeighbors(graph, curr.id, 0);
    for (const n of neighbors) {
      if (visited.has(n)) continue;
      visited.add(n);
      const dist = euclidean(graph.nodes[n], query);
      steps.push({ type: 'search_visit', layer: 0, nodeId: n, dist });
      candidates.push({ id: n, dist });
      results.push({ id: n, dist });
    }
  }

  results.sort((a, b) => a.dist - b.dist);
  const topK = results.slice(0, k);
  steps.push({ type: 'search_result', results: topK });
  return { results: topK, steps };
}
