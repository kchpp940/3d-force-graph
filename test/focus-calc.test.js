// Test for focus analysis core calculation functions
// These are pure functions that don't require browser/ThreeJS environment

import accessorFn from 'accessor-fn';

// ============================================
// Copy of core functions from 3d-force-graph.js
// ============================================

function getNodeId(value, nodeIdFn) {
  if (value && typeof value === 'object') {
    return nodeIdFn(value);
  }
  return value;
}

function getNeighbors(node, depth, graphData, nodeIdKey = 'id', sourceKey = 'source', targetKey = 'target') {
  if (!node || !graphData || !graphData.nodes || !graphData.links) {
    return new Set();
  }

  const nodeIdFn = accessorFn(nodeIdKey);
  const sourceFn = accessorFn(sourceKey);
  const targetFn = accessorFn(targetKey);

  const startNodeId = nodeIdFn(node);
  if (startNodeId === undefined) {
    return new Set();
  }

  const nodeIdMap = new Map();
  graphData.nodes.forEach(n => {
    const id = nodeIdFn(n);
    if (id !== undefined) {
      nodeIdMap.set(id, n);
    }
  });

  const adjacency = new Map();
  graphData.nodes.forEach(n => {
    const id = nodeIdFn(n);
    if (id !== undefined) {
      adjacency.set(id, new Set());
    }
  });

  graphData.links.forEach(link => {
    const sourceVal = sourceFn(link);
    const targetVal = targetFn(link);
    
    const sId = getNodeId(sourceVal, nodeIdFn);
    const tId = getNodeId(targetVal, nodeIdFn);

    if (sId !== undefined && adjacency.has(sId)) {
      adjacency.get(sId).add(tId);
    }
    if (tId !== undefined && adjacency.has(tId)) {
      adjacency.get(tId).add(sId);
    }
  });

  const visitedIds = new Set([startNodeId]);
  let currentLevelIds = new Set([startNodeId]);

  for (let d = 0; d < depth; d++) {
    const nextLevelIds = new Set();
    currentLevelIds.forEach(id => {
      const neighbors = adjacency.get(id);
      if (neighbors) {
        neighbors.forEach(neighborId => {
          if (!visitedIds.has(neighborId)) {
            visitedIds.add(neighborId);
            nextLevelIds.add(neighborId);
          }
        });
      }
    });
    currentLevelIds = nextLevelIds;
    if (currentLevelIds.size === 0) {
      break;
    }
  }

  const resultNodes = new Set();
  visitedIds.forEach(id => {
    if (id !== startNodeId) {
      const n = nodeIdMap.get(id);
      if (n) {
        resultNodes.add(n);
      }
    }
  });

  return resultNodes;
}

function getRelatedLinks(nodes, graphData, nodeIdKey = 'id', sourceKey = 'source', targetKey = 'target') {
  if (!nodes || !graphData || !graphData.links) {
    return [];
  }

  const nodeIdFn = accessorFn(nodeIdKey);
  const sourceFn = accessorFn(sourceKey);
  const targetFn = accessorFn(targetKey);

  const nodeIdSet = new Set();
  nodes.forEach(n => {
    const id = nodeIdFn(n);
    if (id !== undefined) {
      nodeIdSet.add(id);
    }
  });

  return graphData.links.filter(link => {
    const sourceVal = sourceFn(link);
    const targetVal = targetFn(link);
    
    const sId = getNodeId(sourceVal, nodeIdFn);
    const tId = getNodeId(targetVal, nodeIdFn);

    return sId !== undefined && tId !== undefined && 
           nodeIdSet.has(sId) && nodeIdSet.has(tId);
  });
}

function calculateTypeDistribution(nodes, typeKey) {
  if (!typeKey) return null;
  const typeAccessor = accessorFn(typeKey);
  const distribution = {};
  nodes.forEach(node => {
    const type = typeAccessor(node);
    if (type !== undefined && type !== null) {
      distribution[type] = (distribution[type] || 0) + 1;
    }
  });
  return distribution;
}

// ============================================
// Test helper functions
// ============================================

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assertEqual(actual, expected, description) {
  totalTests++;
  const passed = JSON.stringify(actual) === JSON.stringify(expected);
  if (passed) {
    passedTests++;
    console.log(`  ✓ ${description}`);
  } else {
    failedTests++;
    console.log(`  ✗ ${description}`);
    console.log(`    Expected: ${JSON.stringify(expected)}`);
    console.log(`    Actual:   ${JSON.stringify(actual)}`);
  }
  return passed;
}

function assertTrue(condition, description) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${description}`);
  } else {
    failedTests++;
    console.log(`  ✗ ${description}`);
  }
  return condition;
}

function assertFalse(condition, description) {
  totalTests++;
  if (!condition) {
    passedTests++;
    console.log(`  ✓ ${description}`);
  } else {
    failedTests++;
    console.log(`  ✗ ${description}`);
  }
  return !condition;
}

// ============================================
// Test data
// ============================================

const testGraph = {
  nodes: [
    { id: 'A', name: 'Node A', group: 'G1' },
    { id: 'B', name: 'Node B', group: 'G1' },
    { id: 'C', name: 'Node C', group: 'G2' },
    { id: 'D', name: 'Node D', group: 'G2' },
    { id: 'E', name: 'Node E', group: 'G3' },
    { id: 'F', name: 'Node F', group: 'G3' }, // Isolated
    { id: 'G', name: 'Node G', group: 'G1' }
  ],
  links: [
    { source: 'A', target: 'B' }, // A-B
    { source: 'A', target: 'C' }, // A-C
    { source: 'B', target: 'D' }, // B-D (2-hop from A via B)
    { source: 'C', target: 'E' }, // C-E (2-hop from A via C)
    { source: 'D', target: 'G' }  // D-G (3-hop from A)
  ]
};

// Graph with object references (like ThreeForceGraph does after processing)
const testGraphWithObjectRefs = {
  nodes: testGraph.nodes.slice(),
  links: [
    { source: testGraph.nodes[0], target: testGraph.nodes[1] }, // A-B
    { source: testGraph.nodes[0], target: testGraph.nodes[2] }, // A-C
    { source: testGraph.nodes[1], target: testGraph.nodes[3] }, // B-D
    { source: testGraph.nodes[2], target: testGraph.nodes[4] }, // C-E
    { source: testGraph.nodes[3], target: testGraph.nodes[6] }  // D-G
  ]
};

// Large graph for performance testing
const createLargeGraph = (size) => {
  const nodes = [];
  const links = [];
  for (let i = 0; i < size; i++) {
    nodes.push({ id: `n${i}`, name: `Node ${i}`, group: `G${i % 5}` });
    if (i > 0) {
      links.push({ source: `n${i-1}`, target: `n${i}` });
    }
  }
  return { nodes, links };
};

// ============================================
// Run tests
// ============================================

console.log('\n============================================');
console.log('Focus Analysis Core Calculation Tests');
console.log('============================================');

console.log('\n1. getNeighbors() - 1-hop neighbors');
const nodeA = testGraph.nodes[0];
const nodeF = testGraph.nodes[5]; // Isolated

const neighbors1 = getNeighbors(nodeA, 1, testGraph);
// 1-hop from A: B, C
assertEqual(neighbors1.size, 2, '1-hop from A has 2 neighbors');
assertTrue(neighbors1.has(testGraph.nodes[1]), '1-hop includes B');
assertTrue(neighbors1.has(testGraph.nodes[2]), '1-hop includes C');
assertFalse(neighbors1.has(testGraph.nodes[3]), '1-hop does NOT include D');

console.log('\n2. getNeighbors() - 2-hop neighbors');
const neighbors2 = getNeighbors(nodeA, 2, testGraph);
// 2-hop from A: B, C, D, E
assertEqual(neighbors2.size, 4, '2-hop from A has 4 neighbors');
assertTrue(neighbors2.has(testGraph.nodes[3]), '2-hop includes D');
assertTrue(neighbors2.has(testGraph.nodes[4]), '2-hop includes E');
assertFalse(neighbors2.has(testGraph.nodes[6]), '2-hop does NOT include G (3-hop)');

console.log('\n3. getNeighbors() - Isolated node');
const isolatedNeighbors = getNeighbors(nodeF, 2, testGraph);
assertEqual(isolatedNeighbors.size, 0, 'Isolated node has 0 neighbors');

console.log('\n4. getNeighbors() - Graph with object references');
const neighborsObj1 = getNeighbors(testGraphWithObjectRefs.nodes[0], 1, testGraphWithObjectRefs);
assertEqual(neighborsObj1.size, 2, '1-hop from A (object refs) has 2 neighbors');

const neighborsObj2 = getNeighbors(testGraphWithObjectRefs.nodes[0], 2, testGraphWithObjectRefs);
assertEqual(neighborsObj2.size, 4, '2-hop from A (object refs) has 4 neighbors');

console.log('\n5. getRelatedLinks()');
// Get all nodes in 2-hop subgraph from A, plus A itself
const relatedNodes2 = new Set([nodeA, ...neighbors2]);
const relatedLinks = getRelatedLinks(relatedNodes2, testGraph);
// Links in subgraph: A-B, A-C, B-D, C-E
assertEqual(relatedLinks.length, 4, 'Related links count is 4');

console.log('\n6. calculateTypeDistribution()');
const dist1 = calculateTypeDistribution([nodeA, testGraph.nodes[1], testGraph.nodes[2]], 'group');
// A: G1, B: G1, C: G2
assertEqual(dist1['G1'], 2, 'G1 count is 2');
assertEqual(dist1['G2'], 1, 'G2 count is 1');
assertTrue(dist1['G3'] === undefined, 'G3 is not present');

const dist2 = calculateTypeDistribution([], 'group');
assertEqual(Object.keys(dist2).length, 0, 'Empty nodes returns empty distribution');

const distNull = calculateTypeDistribution([nodeA], null);
assertEqual(distNull, null, 'Null typeKey returns null');

console.log('\n7. Edge cases');
const emptyNeighbors1 = getNeighbors(null, 1, testGraph);
assertEqual(emptyNeighbors1.size, 0, 'Null node returns empty Set');

const emptyNeighbors2 = getNeighbors(nodeA, 1, null);
assertEqual(emptyNeighbors2.size, 0, 'Null graphData returns empty Set');

const emptyLinks = getRelatedLinks(new Set(), testGraph);
assertEqual(emptyLinks.length, 0, 'Empty nodes returns empty links');

console.log('\n8. Large graph performance (10,000 nodes)');
const largeGraph = createLargeGraph(10000);
const startTime = performance.now();
const middleNode = largeGraph.nodes[5000];
const largeNeighbors = getNeighbors(middleNode, 3, largeGraph);
const endTime = performance.now();

assertTrue(largeNeighbors.size > 0, 'Large graph has neighbors');
console.log(`  ✓ 3-hop neighbors in ${(endTime - startTime).toFixed(2)}ms`);

// ============================================
// Summary
// ============================================

console.log('\n============================================');
console.log('TEST SUMMARY');
console.log('============================================');
console.log(`Total:  ${totalTests} tests`);
console.log(`Passed: ${passedTests}`);
console.log(`Failed: ${failedTests}`);

if (failedTests === 0) {
  console.log('\n✅ ALL TESTS PASSED!');
  process.exit(0);
} else {
  console.log('\n❌ SOME TESTS FAILED!');
  process.exit(1);
}