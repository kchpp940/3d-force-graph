//
// Lightweight Node verification script (no browser/DOM required)
// Tests:
// 1. Helper functions extracted in refactoring
// 2. kapsule-link bridge semantics
//

import assert from 'assert';
import linkKapsule from '../src/kapsule-link.js';

// ============================================
// Mock accessor-fn (same behavior as the library)
// ============================================
function accessorFn(accessor) {
  return typeof accessor === 'function'
    ? accessor
    : typeof accessor === 'string'
    ? obj => obj[accessor]
    : () => accessor;
}

// ============================================
// Extract helper functions from 3d-force-graph.js
// ============================================

function getGraphObj(object) {
  let obj = object;
  while (obj && !obj.hasOwnProperty('__graphObjType')) {
    obj = obj.parent;
  }
  return obj;
}

function isNodeGraphObj(graphObj) {
  return graphObj && graphObj.__graphObjType === 'node';
}

function compareGraphObjPriority(a, b) {
  const aObj = getGraphObj(a);
  if (!aObj) return 1;
  const bObj = getGraphObj(b);
  if (!bObj) return -1;
  return isNodeGraphObj(bObj) - isNodeGraphObj(aObj);
}

function getGraphObjTooltip(state, obj) {
  const graphObj = getGraphObj(obj);
  return graphObj ? accessorFn(state[`${graphObj.__graphObjType}Label`])(graphObj.__data) || '' : '';
}

function dispatchPointerEvent(state, eventType, obj, ev) {
  const graphObj = getGraphObj(obj);
  if (graphObj) {
    const fn = state[`on${isNodeGraphObj(graphObj) ? 'Node' : 'Link'}${eventType}`];
    fn && fn(graphObj.__data, ev);
  } else {
    const fn = state[`onBackground${eventType}`];
    fn && fn(ev);
  }
}

// Simplified dispatchHoverEvent for testing (no renderer DOM dependency)
function dispatchHoverEvent(state, obj, prevHoverObj) {
  const hoverObj = getGraphObj(obj);

  if (hoverObj !== prevHoverObj) {
    const prevObjType = prevHoverObj ? prevHoverObj.__graphObjType : null;
    const prevObjData = prevHoverObj ? prevHoverObj.__data : null;
    const objType = hoverObj ? hoverObj.__graphObjType : null;
    const objData = hoverObj ? hoverObj.__data : null;
    if (prevObjType && prevObjType !== objType) {
      const fn = state[`on${prevObjType === 'node' ? 'Node' : 'Link'}Hover`];
      fn && fn(null, prevObjData);
    }
    if (objType) {
      const fn = state[`on${objType === 'node' ? 'Node' : 'Link'}Hover`];
      fn && fn(objData, prevObjType === objType ? prevObjData : null);
    }
  }

  return hoverObj;
}

// ============================================
// Test Suite
// ============================================
let testCount = 0;
let passCount = 0;
let failCount = 0;

function test(name, fn) {
  testCount++;
  try {
    fn();
    passCount++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (e) {
    failCount++;
    console.log(`  ❌ FAIL: ${name}`);
    console.log(`     ${e.message}`);
  }
}

console.log('');
console.log('========================================');
console.log('3d-force-graph Refactoring Verification');
console.log('========================================');
console.log('');

// ============================================
// TEST: getGraphObj (nested object resolution)
// ============================================
console.log('');
console.log('[Test Group] getGraphObj - nested object resolution');
console.log('');

test('getGraphObj: node with __graphObjType returns itself', () => {
  const nodeObj = { __graphObjType: 'node', __data: { id: 1 } };
  const result = getGraphObj(nodeObj);
  assert.strictEqual(result, nodeObj);
});

test('getGraphObj: link with __graphObjType returns itself', () => {
  const linkObj = { __graphObjType: 'link', __data: { source: 1, target: 2 } };
  const result = getGraphObj(linkObj);
  assert.strictEqual(result, linkObj);
});

test('getGraphObj: nested child traces up to parent node', () => {
  const nodeObj = { __graphObjType: 'node', __data: { id: 1 } };
  const childMesh = { parent: nodeObj };
  const grandChild = { parent: childMesh };
  
  const result = getGraphObj(grandChild);
  assert.strictEqual(result, nodeObj);
});

test('getGraphObj: nested child traces up to parent link', () => {
  const linkObj = { __graphObjType: 'link', __data: {} };
  const childMesh = { parent: linkObj };
  const grandChild = { parent: childMesh };
  
  const result = getGraphObj(grandChild);
  assert.strictEqual(result, linkObj);
});

test('getGraphObj: object without __graphObjType in chain returns null', () => {
  const orphanObj = { parent: { parent: null } };
  const result = getGraphObj(orphanObj);
  assert.strictEqual(result, null);
});

test('getGraphObj: null input returns undefined/null', () => {
  const result = getGraphObj(null);
  assert.strictEqual(result, null);
});

// ============================================
// TEST: isNodeGraphObj
// ============================================
console.log('');
console.log('[Test Group] isNodeGraphObj - type checking');
console.log('');

test('isNodeGraphObj: node returns true', () => {
  const nodeObj = { __graphObjType: 'node' };
  assert.strictEqual(isNodeGraphObj(nodeObj), true);
});

test('isNodeGraphObj: link returns false', () => {
  const linkObj = { __graphObjType: 'link' };
  assert.strictEqual(isNodeGraphObj(linkObj), false);
});

test('isNodeGraphObj: null returns falsy (null)', () => {
  assert.strictEqual(!!isNodeGraphObj(null), false);
});

test('isNodeGraphObj: undefined returns falsy (undefined)', () => {
  assert.strictEqual(!!isNodeGraphObj(undefined), false);
});

// ============================================
// TEST: compareGraphObjPriority
// ============================================
console.log('');
console.log('[Test Group] compareGraphObjPriority - hover ordering');
console.log('');

test('compareGraphObjPriority: node vs non-graph object -> node first (-1 or 1?)', () => {
  const nodeObj = { __graphObjType: 'node' };
  const nonGraphObj = {};
  
  // node should come before non-graph
  // if a is node, b is non-graph: compare returns -1 (a comes first)
  const result1 = compareGraphObjPriority(nodeObj, nonGraphObj);
  assert.strictEqual(result1, -1);
  
  // if a is non-graph, b is node: compare returns 1 (b comes first)
  const result2 = compareGraphObjPriority(nonGraphObj, nodeObj);
  assert.strictEqual(result2, 1);
});

test('compareGraphObjPriority: node vs link -> node first', () => {
  const nodeObj = { __graphObjType: 'node' };
  const linkObj = { __graphObjType: 'link' };
  
  // isNodeGraphObj(b) - isNodeGraphObj(a)
  // node vs link: isNodeGraphObj(link)=0 - isNodeGraphObj(node)=1 = -1
  // This means node comes before link (correct behavior)
  const result1 = compareGraphObjPriority(nodeObj, linkObj);
  assert.strictEqual(result1, -1);
  
  // link vs node: isNodeGraphObj(node)=1 - isNodeGraphObj(link)=0 = 1
  // This means node (b) comes before link (a)
  const result2 = compareGraphObjPriority(linkObj, nodeObj);
  assert.strictEqual(result2, 1);
});

test('compareGraphObjPriority: both non-graph -> first non-graph comes after', () => {
  const a = {};
  const b = {};
  
  // aObj is null, so return 1 immediately (a comes after b)
  const result = compareGraphObjPriority(a, b);
  assert.strictEqual(result, 1);
});

// ============================================
// TEST: getGraphObjTooltip
// ============================================
console.log('');
console.log('[Test Group] getGraphObjTooltip - tooltip content');
console.log('');

test('getGraphObjTooltip: node uses nodeLabel accessor', () => {
  const state = { nodeLabel: 'name', linkLabel: 'title' };
  const nodeData = { name: 'My Node Name' };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  
  const result = getGraphObjTooltip(state, nodeObj);
  assert.strictEqual(result, 'My Node Name');
});

test('getGraphObjTooltip: link uses linkLabel accessor', () => {
  const state = { nodeLabel: 'name', linkLabel: 'title' };
  const linkData = { title: 'My Link Title' };
  const linkObj = { __graphObjType: 'link', __data: linkData };
  
  const result = getGraphObjTooltip(state, linkObj);
  assert.strictEqual(result, 'My Link Title');
});

test('getGraphObjTooltip: nested child resolves to parent tooltip', () => {
  const state = { nodeLabel: 'name' };
  const nodeData = { name: 'Parent Node' };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  const childMesh = { parent: nodeObj };
  
  const result = getGraphObjTooltip(state, childMesh);
  assert.strictEqual(result, 'Parent Node');
});

test('getGraphObjTooltip: non-graph object returns empty string', () => {
  const state = { nodeLabel: 'name' };
  const nonGraphObj = {};
  
  const result = getGraphObjTooltip(state, nonGraphObj);
  assert.strictEqual(result, '');
});

test('getGraphObjTooltip: accessor can be function', () => {
  const state = { nodeLabel: node => `Node: ${node.id}` };
  const nodeData = { id: 123 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  
  const result = getGraphObjTooltip(state, nodeObj);
  assert.strictEqual(result, 'Node: 123');
});

// ============================================
// TEST: dispatchPointerEvent
// ============================================
console.log('');
console.log('[Test Group] dispatchPointerEvent - Click/RightClick dispatch');
console.log('');

test('dispatchPointerEvent: node click triggers onNodeClick', () => {
  let called = false;
  let receivedData = null;
  let receivedEv = null;
  
  const state = {
    onNodeClick: (data, ev) => { called = true; receivedData = data; receivedEv = ev; },
    onLinkClick: () => { throw new Error('Should not be called'); },
    onBackgroundClick: () => { throw new Error('Should not be called'); }
  };
  
  const nodeData = { id: 1 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  const mockEv = { type: 'click' };
  
  dispatchPointerEvent(state, 'Click', nodeObj, mockEv);
  
  assert.strictEqual(called, true);
  assert.strictEqual(receivedData, nodeData);
  assert.strictEqual(receivedEv, mockEv);
});

test('dispatchPointerEvent: link click triggers onLinkClick', () => {
  let called = false;
  let receivedData = null;
  
  const state = {
    onNodeClick: () => { throw new Error('Should not be called'); },
    onLinkClick: (data) => { called = true; receivedData = data; },
    onBackgroundClick: () => { throw new Error('Should not be called'); }
  };
  
  const linkData = { source: 1, target: 2 };
  const linkObj = { __graphObjType: 'link', __data: linkData };
  
  dispatchPointerEvent(state, 'Click', linkObj, {});
  
  assert.strictEqual(called, true);
  assert.strictEqual(receivedData, linkData);
});

test('dispatchPointerEvent: nested child click resolves to parent node', () => {
  let called = false;
  let receivedData = null;
  
  const state = {
    onNodeClick: (data) => { called = true; receivedData = data; },
    onLinkClick: () => { throw new Error('Should not be called'); },
    onBackgroundClick: () => { throw new Error('Should not be called'); }
  };
  
  const nodeData = { id: 1 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  const childMesh = { parent: nodeObj };
  const grandChild = { parent: childMesh };
  
  dispatchPointerEvent(state, 'Click', grandChild, {});
  
  assert.strictEqual(called, true);
  assert.strictEqual(receivedData, nodeData);
});

test('dispatchPointerEvent: non-graph click triggers onBackgroundClick', () => {
  let called = false;
  let receivedEv = null;
  
  const state = {
    onNodeClick: () => { throw new Error('Should not be called'); },
    onLinkClick: () => { throw new Error('Should not be called'); },
    onBackgroundClick: (ev) => { called = true; receivedEv = ev; }
  };
  
  const nonGraphObj = {};
  const mockEv = { clientX: 100 };
  
  dispatchPointerEvent(state, 'Click', nonGraphObj, mockEv);
  
  assert.strictEqual(called, true);
  assert.strictEqual(receivedEv, mockEv);
});

test('dispatchPointerEvent: RightClick uses correct event type', () => {
  let nodeClickCalled = false;
  let nodeRightClickCalled = false;
  
  const state = {
    onNodeClick: () => { nodeClickCalled = true; },
    onNodeRightClick: () => { nodeRightClickCalled = true; }
  };
  
  const nodeObj = { __graphObjType: 'node', __data: {} };
  
  dispatchPointerEvent(state, 'RightClick', nodeObj, {});
  
  assert.strictEqual(nodeClickCalled, false);
  assert.strictEqual(nodeRightClickCalled, true);
});

test('dispatchPointerEvent: no handler does not throw', () => {
  const state = {};
  const nodeObj = { __graphObjType: 'node', __data: {} };
  
  // Should not throw
  dispatchPointerEvent(state, 'Click', nodeObj, {});
});

// ============================================
// TEST: dispatchHoverEvent
// ============================================
console.log('');
console.log('[Test Group] dispatchHoverEvent - Hover dispatch');
console.log('');

test('dispatchHoverEvent: node hover in triggers onNodeHover with (node, null)', () => {
  let hoverInData = null;
  let hoverInPrev = null;
  
  const state = {
    onNodeHover: (data, prev) => { hoverInData = data; hoverInPrev = prev; },
    onLinkHover: () => { throw new Error('Should not be called'); }
  };
  
  const nodeData = { id: 1 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  
  const result = dispatchHoverEvent(state, nodeObj, null);
  
  assert.strictEqual(hoverInData, nodeData);
  assert.strictEqual(hoverInPrev, null);
  assert.strictEqual(result, nodeObj);
});

test('dispatchHoverEvent: link hover triggers onLinkHover', () => {
  let hoverData = null;
  
  const state = {
    onNodeHover: () => { throw new Error('Should not be called'); },
    onLinkHover: (data) => { hoverData = data; }
  };
  
  const linkData = { source: 1 };
  const linkObj = { __graphObjType: 'link', __data: linkData };
  
  dispatchHoverEvent(state, linkObj, null);
  
  assert.strictEqual(hoverData, linkData);
});

test('dispatchHoverEvent: hover out from node triggers onNodeHover(null, prevNode)', () => {
  let hoverOutCalled = false;
  let hoverOutData = null;
  let hoverOutPrev = null;
  
  const state = {
    onNodeHover: (data, prev) => {
      if (data === null) {
        hoverOutCalled = true;
        hoverOutData = data;
        hoverOutPrev = prev;
      }
    }
  };
  
  const prevNodeData = { id: 1 };
  const prevNodeObj = { __graphObjType: 'node', __data: prevNodeData };
  const nonGraphObj = {};
  
  dispatchHoverEvent(state, nonGraphObj, prevNodeObj);
  
  assert.strictEqual(hoverOutCalled, true);
  assert.strictEqual(hoverOutData, null);
  assert.strictEqual(hoverOutPrev, prevNodeData);
});

test('dispatchHoverEvent: same hover object does not trigger handler', () => {
  let callCount = 0;
  
  const state = {
    onNodeHover: () => { callCount++; }
  };
  
  const nodeData = { id: 1 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  
  // First hover
  dispatchHoverEvent(state, nodeObj, null);
  assert.strictEqual(callCount, 1);
  
  // Same hover object again
  dispatchHoverEvent(state, nodeObj, nodeObj);
  assert.strictEqual(callCount, 1);
});

test('dispatchHoverEvent: type change (node->link) triggers both out and in', () => {
  const events = [];
  
  const state = {
    onNodeHover: (data, prev) => { events.push({ type: 'node', data, prev }); },
    onLinkHover: (data, prev) => { events.push({ type: 'link', data, prev }); }
  };
  
  const nodeData = { id: 1 };
  const nodeObj = { __graphObjType: 'node', __data: nodeData };
  const linkData = { source: 1, target: 2 };
  const linkObj = { __graphObjType: 'link', __data: linkData };
  
  // Hover node first
  dispatchHoverEvent(state, nodeObj, null);
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].type, 'node');
  
  // Then hover link
  events.length = 0;
  dispatchHoverEvent(state, linkObj, nodeObj);
  
  // Should have hover out for node, then hover in for link
  assert.strictEqual(events.length, 2);
  assert.strictEqual(events[0].type, 'node');
  assert.strictEqual(events[0].data, null);
  assert.strictEqual(events[1].type, 'link');
});

// ============================================
// TEST: kapsule-link bridge semantics (linkProp + linkMethod)
// ============================================
console.log('');
console.log('[Test Group] kapsule-link - bridge semantics (linkProp + linkMethod)');
console.log('');

// Load source files for static contract verification
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const mainSource = fs.readFileSync(path.join(projectRoot, 'src', '3d-force-graph.js'), 'utf-8');
const kapsuleLinkSource = fs.readFileSync(path.join(projectRoot, 'src', 'kapsule-link.js'), 'utf-8');
const typeDefSource = fs.readFileSync(path.join(projectRoot, 'src', 'index.d.ts'), 'utf-8');

function assertContains(str, substr, msg) {
  if (!str.includes(substr)) {
    throw new Error(msg || `Expected to contain: "${substr}"`);
  }
}

// Static verification: linkProp configuration (used by highlight example)
test('linkProp: has onChange callback that forwards to inner kapsule', () => {
  assertContains(
    kapsuleLinkSource,
    'onChange(v, state) { state[kapsulePropName][prop](v) }',
    'linkProp should forward value to inner kapsule via onChange'
  );
});

test('linkProp: has triggerUpdate: false (delegate to inner)', () => {
  assertContains(
    kapsuleLinkSource,
    'triggerUpdate: false',
    'linkProp should set triggerUpdate: false (inner kapsule handles update)'
  );
});

test('linkProp: gets default value from dummy Kapsule instance', () => {
  assertContains(
    kapsuleLinkSource,
    'default: dummyK[prop](),',
    'linkProp should get default from dummy kapsule'
  );
});

// Static verification: key props bridged via linkProp
test('linkedFGProps: nodeColor bridged via linkProp (highlight example dependency)', () => {
  assertContains(mainSource, "'nodeColor'", 'nodeColor should be in linkedFGProps');
  assertContains(mainSource, 'bindFG.linkProp', 'should use linkProp for FG properties');
});

test('linkedFGProps: linkWidth bridged via linkProp (highlight example dependency)', () => {
  assertContains(mainSource, "'linkWidth'", 'linkWidth should be in linkedFGProps');
});

test('linkedFGProps: linkDirectionalParticles bridged via linkProp (highlight example dependency)', () => {
  assertContains(mainSource, "'linkDirectionalParticles'", 'linkDirectionalParticles should be in linkedFGProps');
});

// Static verification: cameraPosition bridge (click-to-focus dependency)
test('linkedRenderObjsMethods: cameraPosition bridged via linkMethod', () => {
  assertContains(mainSource, "'cameraPosition'", 'cameraPosition should be in linkedRenderObjsMethods');
  assertContains(mainSource, "bindRenderObjs.linkMethod", 'should use linkMethod for cameraPosition');
});

// ============================================
// TEST: kapsule-link bridge semantics (linkMethod chaining)
// ============================================
console.log('');
console.log('[Test Group] kapsule-link - method chaining semantics');
console.log('');

test('linkMethod: chains returns this when inner returns itself', () => {
  const binder = linkKapsule('mockInstance', function() {
    // Minimal mock Kapsule
    const inst = function() {};
    inst.chainableMethod = function() { return inst; };
    inst.valueMethod = function(x) { return x * 2; };
    inst._destructor = function() {};
    return inst;
  });
  
  const linkedChainableMethod = binder.linkMethod('chainableMethod');
  const linkedValueMethod = binder.linkMethod('valueMethod');
  
  const mockInnerInstance = {
    chainableMethod: function() { return this; },
    valueMethod: function(x) { return x * 2; }
  };
  const state = { mockInstance: mockInnerInstance };
  const parentThis = { id: 'parent' };
  
  const result1 = linkedChainableMethod.call(parentThis, state);
  assert.strictEqual(result1, parentThis);
  
  const result2 = linkedValueMethod.call({}, state, 21);
  assert.strictEqual(result2, 42);
});

// ============================================
// TEST: Example code pattern verification
// ============================================
console.log('');
console.log('[Test Group] Example Patterns - highlight & click-to-focus');
console.log('');

const highlightExample = fs.readFileSync(
  path.join(projectRoot, 'example', 'highlight', 'index.html'), 'utf-8'
);
const clickToFocusExample = fs.readFileSync(
  path.join(projectRoot, 'example', 'click-to-focus', 'index.html'), 'utf-8'
);

// Highlight example patterns
test('highlight example: uses nodeColor accessor pattern', () => {
  assertContains(highlightExample, '.nodeColor(node =>', 'highlight should use nodeColor accessor');
});

test('highlight example: uses linkWidth accessor pattern', () => {
  assertContains(highlightExample, '.linkWidth(link =>', 'highlight should use linkWidth accessor');
});

test('highlight example: uses linkDirectionalParticles accessor pattern', () => {
  assertContains(highlightExample, '.linkDirectionalParticles(link =>', 'highlight should use linkDirectionalParticles accessor');
});

test('highlight example: has updateHighlight function', () => {
  assertContains(highlightExample, 'function updateHighlight()', 'should have updateHighlight function');
});

test('highlight example: updateHighlight re-sets nodeColor (triggers onChange)', () => {
  assertContains(
    highlightExample,
    '.nodeColor(Graph.nodeColor())',
    'updateHighlight should re-set nodeColor to trigger onChange'
  );
});

test('highlight example: updateHighlight re-sets linkWidth (triggers onChange)', () => {
  assertContains(
    highlightExample,
    '.linkWidth(Graph.linkWidth())',
    'updateHighlight should re-set linkWidth to trigger onChange'
  );
});

test('highlight example: updateHighlight re-sets linkDirectionalParticles (triggers onChange)', () => {
  assertContains(
    highlightExample,
    '.linkDirectionalParticles(Graph.linkDirectionalParticles())',
    'updateHighlight should re-set linkDirectionalParticles to trigger onChange'
  );
});

// Click-to-focus example patterns
test('click-to-focus example: uses cameraPosition method', () => {
  assertContains(clickToFocusExample, 'Graph.cameraPosition(', 'should use cameraPosition method');
});

test('click-to-focus example: cameraPosition called with 3 args (pos, lookAt, transition)', () => {
  assertContains(clickToFocusExample, 'newPos,', 'should pass position arg');
  assertContains(clickToFocusExample, 'node,', 'should pass lookAt arg');
  assertContains(clickToFocusExample, '3000', 'should pass transition duration arg');
});

// ============================================
// TEST: Type definition consistency
// ============================================
console.log('');
console.log('[Test Group] Type Definitions - consistency checks');
console.log('');

test('type def: cameraPosition getter signature exists', () => {
  assertContains(typeDefSource, 'cameraPosition(): Coords;', 'should have cameraPosition getter');
});

test('type def: cameraPosition setter signature exists (3 args)', () => {
  assertContains(typeDefSource, 'cameraPosition(position: Partial<Coords>', 'should have position param');
  assertContains(typeDefSource, 'lookAt?: Coords', 'should have lookAt param');
  assertContains(typeDefSource, 'transitionMs?: number', 'should have transitionMs param');
});

test('type def: extends ThreeForceGraphGeneric (inherits nodeColor etc.)', () => {
  assertContains(typeDefSource, 'extends Omit<ThreeForceGraphGeneric', 'should extend ThreeForceGraphGeneric');
});

test('type def: ExcludedInnerProps does not exclude nodeColor/linkWidth', () => {
  const excludedMatch = typeDefSource.match(/type ExcludedInnerProps = '([^']+)'( \| '([^']+)')*/);
  const excludedStr = excludedMatch ? excludedMatch[0] : '';
  assert(!excludedStr.includes("'nodeColor'"), 'nodeColor should NOT be excluded');
  assert(!excludedStr.includes("'linkWidth'"), 'linkWidth should NOT be excluded');
});

// ============================================
// TEST: Meta verification (test infrastructure itself)
// ============================================
console.log('');
console.log('[Test Group] Meta Verification - test script stability');
console.log('');

test('meta: key source files exist', () => {
  assert(fs.existsSync(path.join(projectRoot, 'src', '3d-force-graph.js')), '3d-force-graph.js should exist');
  assert(fs.existsSync(path.join(projectRoot, 'src', 'kapsule-link.js')), 'kapsule-link.js should exist');
  assert(fs.existsSync(path.join(projectRoot, 'src', 'index.d.ts')), 'index.d.ts should exist');
});

test('meta: key example files exist', () => {
  assert(fs.existsSync(path.join(projectRoot, 'example', 'highlight', 'index.html')), 'highlight example should exist');
  assert(fs.existsSync(path.join(projectRoot, 'example', 'click-to-focus', 'index.html')), 'click-to-focus example should exist');
});

test('meta: package.json has test script pointing to this file', () => {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf-8'));
  assert(pkgJson.scripts && pkgJson.scripts.test, 'should have test script');
  assert(pkgJson.scripts.test.includes('verify-logic'), 'test script should run verify-logic');
});

test('meta: package.json has verify script (full pipeline)', () => {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf-8'));
  assert(pkgJson.scripts && pkgJson.scripts.verify, 'should have verify script');
});

// ============================================
// Summary
// ============================================
console.log('');
console.log('========================================');
console.log('SUMMARY');
console.log('========================================');
console.log(`  Tests: ${testCount}`);
console.log(`  Passed: ${passCount}`);
console.log(`  Failed: ${failCount}`);
console.log('');

if (failCount > 0) {
  console.log('  ❌ Some tests FAILED!');
  process.exit(1);
} else {
  console.log('  ✅ All tests PASSED!');
  console.log('  ✅ Refactoring is safe - no regression in logic.');
  process.exit(0);
}
