import { COLORS } from '../constants.js';

/**
 * Renders a single HNSW layer onto an SVG <g> element.
 * Draws all edges and nodes for the given layer index.
 */
export default function LayerView({
  graph,
  layerIdx,
  highlightEdges,
  highlightNodes,
  searchTarget,
  activeLayer,
}) {
  const isActive = activeLayer === layerIdx;
  const layerColor = COLORS.layers[layerIdx];
  const nodeIds = graph.layers[layerIdx];
  const edges = graph.edges[layerIdx];
  const opacity = activeLayer === null || isActive ? 1 : 0.18;

  const renderedEdges = [];
  const visited = new Set();

  edges.forEach((neighbors, nodeId) => {
    neighbors.forEach((nId) => {
      const key = `${Math.min(nodeId, nId)}-${Math.max(nodeId, nId)}`;
      if (visited.has(key)) return;
      visited.add(key);
      const a = graph.nodes[nodeId];
      const b = graph.nodes[nId];
      if (!a || !b) return;

      const isHighlighted =
        highlightEdges &&
        highlightEdges.some(
          (e) =>
            (e.from === nodeId && e.to === nId) ||
            (e.from === nId && e.to === nodeId)
        );

      renderedEdges.push(
        <line
          key={key}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={isHighlighted ? COLORS.yellow : layerColor}
          strokeWidth={isHighlighted ? 2.5 : 1}
          strokeOpacity={isHighlighted ? 0.95 : 0.25}
        />
      );
    });
  });

  return (
    <g opacity={opacity} style={{ transition: 'opacity 0.3s' }}>
      {renderedEdges}
      {nodeIds.map((nId) => {
        const node = graph.nodes[nId];
        if (!node) return null;
        const isHL = highlightNodes && highlightNodes.includes(nId);
        const isEntry = graph.entryPoint === nId;

        return (
          <g key={nId}>
            {isHL && (
              <circle
                cx={node.x}
                cy={node.y}
                r={11}
                fill={COLORS.yellow}
                opacity={0.22}
              />
            )}
            <circle
              cx={node.x}
              cy={node.y}
              r={isEntry ? 6 : 4.5}
              fill={isHL ? COLORS.yellow : layerColor}
              stroke={isEntry ? '#fff' : 'none'}
              strokeWidth={isEntry ? 1.5 : 0}
              opacity={0.92}
            />
            <text
              x={node.x}
              y={node.y - 9}
              textAnchor="middle"
              style={{ fill: 'var(--color-text-dim)' }}
              fontSize="9"
              fontFamily="'JetBrains Mono', monospace"
            >
              {nId}
            </text>
          </g>
        );
      })}

      {searchTarget && (
        <g>
          <circle
            cx={searchTarget.x}
            cy={searchTarget.y}
            r={9}
            fill="none"
            stroke={COLORS.search}
            strokeWidth={2}
            strokeDasharray="3 2"
          />
          <circle
            cx={searchTarget.x}
            cy={searchTarget.y}
            r={3}
            fill={COLORS.search}
          />
          <text
            x={searchTarget.x}
            y={searchTarget.y - 13}
            textAnchor="middle"
            fill={COLORS.search}
            fontSize="9"
            fontWeight="bold"
            fontFamily="'JetBrains Mono', monospace"
          >
            Q
          </text>
        </g>
      )}
    </g>
  );
}
