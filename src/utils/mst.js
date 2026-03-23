import { getHaversineDistance } from './distance';

/**
 * Calculates the Minimum Spanning Tree (MST) from the OLT to all NAPs
 * using Prim's algorithm, tracking downstream NAP counts to assign fiber capacities.
 */
export function calculateFiberTopology(olt, naps) {
  if (!olt || naps.length === 0) return [];

  const nodes = [
    { id: 'olt', lat: olt.lat, lng: olt.lng, isOlt: true },
    ...naps.map(n => ({ id: `nap-${n.id}`, lat: n.lat, lng: n.lng, isOlt: false, originalId: n.id }))
  ];

  const inTree = new Set(['olt']);
  const edges = [];
  
  // Prim's MST
  while (inTree.size < nodes.length) {
    let minDist = Infinity;
    let bestEdge = null;
    let bestNode = null;

    for (const treeNodeId of inTree) {
      const treeNode = nodes.find(n => n.id === treeNodeId);
      for (const node of nodes) {
        if (!inTree.has(node.id)) {
          const dist = getHaversineDistance(treeNode.lat, treeNode.lng, node.lat, node.lng);
          if (dist < minDist) {
            minDist = dist;
            bestEdge = { from: treeNode, to: node, distance: dist };
            bestNode = node.id;
          }
        }
      }
    }

    if (bestEdge) {
      edges.push(bestEdge);
      inTree.add(bestNode);
    } else {
      break; 
    }
  }

  // Create adjacency list to count downstream NAPs
  const treeAdj = {};
  nodes.forEach(n => { treeAdj[n.id] = []; });
  
  // Edges were added from parent -> child.
  edges.forEach(e => {
    treeAdj[e.from.id].push(e.to.id);
  });

  // Calculate downstream NAPs (sub-tree sizes)
  function dfsCount(nodeId) {
    let count = 0;
    const children = treeAdj[nodeId];
    
    for (const childId of children) {
      const childDownstreamCount = dfsCount(childId);
      count += childDownstreamCount; // Accumulate downstream from child
      
      const edgeToChild = edges.find(e => e.from.id === nodeId && e.to.id === childId);
      if (edgeToChild) {
        edgeToChild.downstreamNaps = childDownstreamCount;
        // If downstream requires > 8 NAPs, we need a 24F backbone, else 8F dropping.
        edgeToChild.type = childDownstreamCount > 8 ? '24F' : '8F'; 
      }
    }
    
    // The current node itself counts as 1 NAP (unless it's the OLT)
    return nodeId === 'olt' ? count : count + 1;
  }

  dfsCount('olt');

  return edges;
}
