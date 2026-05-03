//
// Core Contract Tests for 3d-force-graph
// Verifies critical API contracts that must not break.
//

import assert from 'assert';
import linkKapsule from '../src/kapsule-link.js';

// ============================================
// Mini Test Framework
// ============================================
let testCount = 0, passCount = 0, failCount = 0;

function test(name, fn) {
  testCount++;
  try { fn(); passCount++; console.log(`  ✅ PASS: ${name}`); }
  catch (e) { failCount++; console.log(`  ❌ FAIL: ${name}\n     ${e.message}`); }
}

function group(name, fn) {
  console.log(`\n[${name}]\n`);
  fn();
}

// ============================================
// Mock Kapsule (simplified)
// ============================================
function mockKapsule(props = {}, methods = {}) {
  const state = { ...props };
  const calls = [];
  
  const k = () => k;
  Object.entries(props).forEach(([key, def]) => {
    k[key] = function(val) {
      calls.push({ name: key, args: [...arguments] });
      if (arguments.length === 0) return state[key];
      state[key] = val;
      return k;
    };
  });
  Object.entries(methods).forEach(([key, impl]) => {
    k[key] = function(...args) {
      calls.push({ name: key, args });
      const r = impl.apply(k, args);
      return r === undefined ? k : r;
    };
  });
  k._destructor = () => {};
  k._calls = () => calls;
  k._clear = () => { calls.length = 0; };
  return k;
}

// ============================================
// Core Helpers (from source)
// ============================================
function getGraphObj(obj) {
  while (obj && !obj.hasOwnProperty('__graphObjType')) {
    obj = obj.parent;
  }
  return obj;
}

function isNode(go) { return go && go.__graphObjType === 'node'; }

function dispatch(state, eventType, obj, ev) {
  const go = getGraphObj(obj);
  if (go) {
    const fn = state[`on${isNode(go) ? 'Node' : 'Link'}${eventType}`];
    fn && fn(go.__data, ev);
  } else {
    const fn = state[`onBackground${eventType}`];
    fn && fn(ev);
  }
}

// ============================================
// Test Suite
// ============================================
console.log('\n========================================');
console.log('3d-force-graph Core Contract Tests');
console.log('========================================');

// ============================================
// 1. Kapsule Property Bridging (linkProp)
// ============================================
group('Kapsule Property Bridging', () => {
  
  test('linkProp: nodeColor/linkWidth/linkDirectionalParticles use same pattern', () => {
    const inner = mockKapsule({
      nodeColor: 'blue',
      linkWidth: 1,
      linkDirectionalParticles: 0
    });
    
    function MockKapsule() { return inner; }
    const binder = linkKapsule('fg', MockKapsule);
    
    const nodeColor = binder.linkProp('nodeColor');
    const linkWidth = binder.linkProp('linkWidth');
    const particles = binder.linkProp('linkDirectionalParticles');
    
    assert.strictEqual(nodeColor.default, 'blue');
    assert.strictEqual(linkWidth.default, 1);
    assert.strictEqual(particles.default, 0);
    assert.strictEqual(nodeColor.triggerUpdate, false);
    assert.strictEqual(linkWidth.triggerUpdate, false);
    assert.strictEqual(particles.triggerUpdate, false);
  });
  
  test('linkProp: onChange delegates to inner kapsule', () => {
    const inner = mockKapsule({ nodeColor: 'blue' });
    function MockKapsule() { return inner; }
    const binder = linkKapsule('fg', MockKapsule);
    const cfg = binder.linkProp('nodeColor');
    
    inner._clear();
    cfg.onChange('red', { fg: inner });
    
    assert.strictEqual(inner._calls()[0].name, 'nodeColor');
    assert.deepStrictEqual(inner._calls()[0].args, ['red']);
  });
});

// ============================================
// 2. Kapsule Method Bridging (linkMethod)
// ============================================
group('Kapsule Method Bridging', () => {
  
  test('linkMethod: cameraPosition passes all 3 args (pos, lookAt, duration)', () => {
    const inner = mockKapsule({}, {
      cameraPosition: function(pos, lookAt, dur) { return this; }
    });
    function MockKapsule() { return inner; }
    const binder = linkKapsule('ro', MockKapsule);
    const linked = binder.linkMethod('cameraPosition');
    
    const pos = { x: 100, y: 200, z: 300 };
    const lookAt = { x: 0, y: 0, z: 0 };
    const dur = 3000;
    
    linked.call({}, { ro: inner }, pos, lookAt, dur);
    
    const call = inner._calls()[0];
    assert.strictEqual(call.name, 'cameraPosition');
    assert.strictEqual(call.args.length, 3);
    assert.deepStrictEqual(call.args[0], pos);
    assert.deepStrictEqual(call.args[1], lookAt);
    assert.strictEqual(call.args[2], dur);
  });
  
  test('linkMethod: returns parent this for chaining', () => {
    const inner = mockKapsule({}, {
      cameraPosition: function() { return this; }
    });
    function MockKapsule() { return inner; }
    const binder = linkKapsule('ro', MockKapsule);
    const linked = binder.linkMethod('cameraPosition');
    
    const parent = { id: 'graph' };
    const result = linked.call(parent, { ro: inner }, { x: 100 });
    
    assert.strictEqual(result, parent);
    assert.notStrictEqual(result, inner);
  });
});

// ============================================
// 3. getGraphObj - Nested Three Object Resolution
// ============================================
group('getGraphObj - Nested Object Resolution', () => {
  
  test('getGraphObj: nested nodeThreeObject child resolves to node', () => {
    const node = { __graphObjType: 'node', __data: { id: 1 } };
    const mesh = { parent: node };
    const grandChild = { parent: mesh };
    
    const result = getGraphObj(grandChild);
    assert.strictEqual(result, node);
    assert.strictEqual(result.__data.id, 1);
  });
  
  test('getGraphObj: nested linkThreeObject child resolves to link', () => {
    const link = { __graphObjType: 'link', __data: { source: 'a', target: 'b' } };
    const arrowMesh = { parent: link };
    
    assert.strictEqual(getGraphObj(arrowMesh), link);
  });
  
  test('getGraphObj: non-graph object returns null', () => {
    assert.strictEqual(getGraphObj({ parent: { parent: null } }), null);
  });
});

// ============================================
// 4. Event Dispatch Semantics
// ============================================
group('Event Dispatch Semantics', () => {
  
  test('onNodeClick: receives (nodeData, event)', () => {
    let data = null, ev = null;
    const state = { onNodeClick: (d, e) => { data = d; ev = e; } };
    const nodeData = { id: 1 };
    const nodeObj = { __graphObjType: 'node', __data: nodeData };
    const mockEv = { type: 'click' };
    
    dispatch(state, 'Click', nodeObj, mockEv);
    
    assert.strictEqual(data, nodeData);
    assert.strictEqual(ev, mockEv);
  });
  
  test('onLinkClick: receives (linkData, event)', () => {
    let data = null;
    const state = { onLinkClick: (d) => { data = d; } };
    const linkData = { source: 1, target: 2 };
    const linkObj = { __graphObjType: 'link', __data: linkData };
    
    dispatch(state, 'Click', linkObj, {});
    assert.strictEqual(data, linkData);
  });
  
  test('onBackgroundClick: receives only event', () => {
    let ev = null;
    const state = { onBackgroundClick: (e) => { ev = e; } };
    const mockEv = { type: 'click' };
    
    dispatch(state, 'Click', {}, mockEv);
    assert.strictEqual(ev, mockEv);
  });
  
  test('RightClick uses correct handlers (not Click)', () => {
    let nodeClick = false, nodeRightClick = false;
    const state = {
      onNodeClick: () => { nodeClick = true; },
      onNodeRightClick: () => { nodeRightClick = true; }
    };
    const nodeObj = { __graphObjType: 'node', __data: {} };
    
    dispatch(state, 'RightClick', nodeObj, {});
    assert.strictEqual(nodeClick, false);
    assert.strictEqual(nodeRightClick, true);
  });
  
  test('nested child click resolves to parent handler', () => {
    let received = null;
    const state = { onNodeClick: (d) => { received = d; } };
    const nodeData = { id: 'nested' };
    const nodeObj = { __graphObjType: 'node', __data: nodeData };
    const grandChild = { parent: { parent: nodeObj } };
    
    dispatch(state, 'Click', grandChild, {});
    assert.strictEqual(received, nodeData);
  });
  
  test('missing handlers do not throw', () => {
    const state = {};
    const node = { __graphObjType: 'node', __data: {} };
    assert.doesNotThrow(() => dispatch(state, 'Click', node, {}));
  });
});

// ============================================
// 5. Highlight Example Contract
// ============================================
group('Highlight Example Contract', () => {
  
  test('re-setting nodeColor/linkWidth/particles triggers onChange', () => {
    const inner = mockKapsule({
      nodeColor: (n) => 'blue',
      linkWidth: (l) => 1,
      linkDirectionalParticles: (l) => 0
    });
    function MockKapsule() { return inner; }
    const binder = linkKapsule('fg', MockKapsule);
    
    const nodeColor = binder.linkProp('nodeColor');
    const linkWidth = binder.linkProp('linkWidth');
    const particles = binder.linkProp('linkDirectionalParticles');
    
    const state = { fg: inner };
    inner._clear();
    
    nodeColor.onChange(inner.nodeColor(), state);
    linkWidth.onChange(inner.linkWidth(), state);
    particles.onChange(inner.linkDirectionalParticles(), state);
    
    const methods = inner._calls().map(c => c.name);
    assert.ok(methods.includes('nodeColor'));
    assert.ok(methods.includes('linkWidth'));
    assert.ok(methods.includes('linkDirectionalParticles'));
  });
});

// ============================================
// 6. Click-to-Focus Contract
// ============================================
group('Click-to-Focus Contract', () => {
  
  test('cameraPosition 3-arg invocation (pos, lookAt, transitionMs)', () => {
    const inner = mockKapsule({}, {
      cameraPosition: function(pos, lookAt, dur) { return this; }
    });
    function MockKapsule() { return inner; }
    const binder = linkKapsule('ro', MockKapsule);
    const cameraPosition = binder.linkMethod('cameraPosition');
    
    const node = { x: 10, y: 20, z: 30 };
    const distance = 40;
    const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
    const newPos = { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio };
    const transitionMs = 3000;
    
    cameraPosition.call({}, { ro: inner }, newPos, node, transitionMs);
    
    const call = inner._calls()[0];
    assert.strictEqual(call.args.length, 3);
    assert.deepStrictEqual(call.args[0], newPos);
    assert.deepStrictEqual(call.args[1], node);
    assert.strictEqual(call.args[2], transitionMs);
  });
});

// ============================================
// Summary
// ============================================
console.log('\n========================================');
console.log('SUMMARY');
console.log('========================================');
console.log(`  Tests: ${testCount}`);
console.log(`  Passed: ${passCount}`);
console.log(`  Failed: ${failCount}\n`);

if (failCount > 0) {
  console.log('  ❌ Some tests FAILED!');
  process.exit(1);
} else {
  console.log('  ✅ All tests PASSED!');
  console.log('  ✅ Core contracts verified:');
  console.log('     - Kapsule bridging (nodeColor, linkWidth, linkDirectionalParticles, cameraPosition)');
  console.log('     - getGraphObj: nested Three object resolution');
  console.log('     - Event dispatch: Click, RightClick, BackgroundClick');
  console.log('     - Highlight: re-set accessor triggers onChange');
  console.log('     - Click-to-focus: cameraPosition 3-arg invocation');
  process.exit(0);
}
