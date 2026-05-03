import { AmbientLight, DirectionalLight, Vector3, REVISION } from 'three';

const three = window.THREE
  ? window.THREE // Prefer consumption from global THREE, if exists
  : { AmbientLight, DirectionalLight, Vector3, REVISION };

import { DragControls as ThreeDragControls } from 'three/examples/jsm/controls/DragControls.js';

import ThreeForceGraph from 'three-forcegraph';
import ThreeRenderObjects from 'three-render-objects';

import accessorFn from 'accessor-fn';
import Kapsule from 'kapsule';

import linkKapsule from './kapsule-link.js';

//

const CAMERA_DISTANCE2NODES_FACTOR = 170;

//

// Helper: Get node ID, handling both node objects and raw IDs
function getNodeId(value, nodeIdFn) {
  if (value && typeof value === 'object') {
    return nodeIdFn(value);
  }
  return value;
}

// Utility: Get neighbors at specified depth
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

  // Build node map for quick lookup
  const nodeIdMap = new Map();
  graphData.nodes.forEach(n => {
    const id = nodeIdFn(n);
    if (id !== undefined) {
      nodeIdMap.set(id, n);
    }
  });

  // Build adjacency list for faster neighbor lookup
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

  // BFS to find neighbors at specified depth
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

  // Convert IDs back to node objects, excluding the start node (it will be added later)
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

// Utility: Get links that connect the given nodes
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

// Utility: Calculate type distribution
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

//
// Expose config from forceGraph
const bindFG = linkKapsule('forceGraph', ThreeForceGraph);
const linkedFGProps = Object.assign(...[
  'jsonUrl',
  'graphData',
  'numDimensions',
  'dagMode',
  'dagLevelDistance',
  'dagNodeFilter',
  'onDagError',
  'nodeRelSize',
  'nodeId',
  'nodeVal',
  'nodeResolution',
  'nodeColor',
  'nodeAutoColorBy',
  'nodeOpacity',
  'nodeVisibility',
  'nodeThreeObject',
  'nodeThreeObjectExtend',
  'nodePositionUpdate',
  'linkSource',
  'linkTarget',
  'linkVisibility',
  'linkColor',
  'linkAutoColorBy',
  'linkOpacity',
  'linkWidth',
  'linkResolution',
  'linkCurvature',
  'linkCurveRotation',
  'linkMaterial',
  'linkThreeObject',
  'linkThreeObjectExtend',
  'linkPositionUpdate',
  'linkDirectionalArrowLength',
  'linkDirectionalArrowColor',
  'linkDirectionalArrowRelPos',
  'linkDirectionalArrowResolution',
  'linkDirectionalParticles',
  'linkDirectionalParticleSpeed',
  'linkDirectionalParticleOffset',
  'linkDirectionalParticleWidth',
  'linkDirectionalParticleColor',
  'linkDirectionalParticleResolution',
  'linkDirectionalParticleThreeObject',
  'forceEngine',
  'd3AlphaDecay',
  'd3VelocityDecay',
  'd3AlphaMin',
  'ngraphPhysics',
  'warmupTicks',
  'cooldownTicks',
  'cooldownTime',
  'onEngineTick',
  'onEngineStop'
].map(p => ({ [p]: bindFG.linkProp(p)})));
const linkedFGMethods = Object.assign(...[
  'refresh',
  'getGraphBbox',
  'd3Force',
  'd3ReheatSimulation',
  'emitParticle'
].map(p => ({ [p]: bindFG.linkMethod(p)})));

// Expose config from renderObjs
const bindRenderObjs = linkKapsule('renderObjs', ThreeRenderObjects);
const linkedRenderObjsProps = Object.assign(...[
  'width',
  'height',
  'backgroundColor',
  'showNavInfo',
  'enablePointerInteraction'
].map(p => ({ [p]: bindRenderObjs.linkProp(p)})));
const linkedRenderObjsMethods = Object.assign(
  ...[
    'lights',
    'cameraPosition',
    'postProcessingComposer'
  ].map(p => ({ [p]: bindRenderObjs.linkMethod(p)})),
  {
    graph2ScreenCoords: bindRenderObjs.linkMethod('getScreenCoords'),
    screen2GraphCoords: bindRenderObjs.linkMethod('getSceneCoords')
  }
);

//

export default Kapsule({

  props: {
    nodeLabel: { default: 'name', triggerUpdate: false },
    linkLabel: { default: 'name', triggerUpdate: false },
    linkHoverPrecision: { default: 1, onChange: (p, state) => state.renderObjs.lineHoverPrecision(p), triggerUpdate: false },
    enableNavigationControls: {
      default: true,
      onChange(enable, state) {
        const controls = state.renderObjs.controls();
        if (controls) {
          controls.enabled = enable;
          // trigger mouseup on re-enable to prevent sticky controls
          enable && controls.domElement && controls.domElement.dispatchEvent(new PointerEvent('pointerup'));
        }
      },
      triggerUpdate: false
    },
    enableNodeDrag: { default: true, triggerUpdate: false },
    onNodeDrag: { default: () => {}, triggerUpdate: false },
    onNodeDragEnd: { default: () => {}, triggerUpdate: false },
    onNodeClick: { triggerUpdate: false },
    onNodeRightClick: { triggerUpdate: false },
    onNodeHover: { triggerUpdate: false },
    onLinkClick: { triggerUpdate: false },
    onLinkRightClick: { triggerUpdate: false },
    onLinkHover: { triggerUpdate: false },
    onBackgroundClick: { triggerUpdate: false },
    onBackgroundRightClick: { triggerUpdate: false },
    showPointerCursor: { default: true, triggerUpdate: false },
    // Focus analysis props
    focusNode: { default: null, triggerUpdate: false },
    focusDepth: { default: 1, triggerUpdate: false },
    nodeFocusColor: { default: '#ff4444', triggerUpdate: false },
    nodeRelatedColor: { default: '#ffaa00', triggerUpdate: false },
    nodeUnrelatedOpacity: { default: 0.1, triggerUpdate: false },
    linkFocusWidth: { default: 4, triggerUpdate: false },
    linkUnrelatedOpacity: { default: 0.05, triggerUpdate: false },
    onFocus: { default: () => {}, triggerUpdate: false },
    onBlur: { default: () => {}, triggerUpdate: false },
    ...linkedFGProps,
    ...linkedRenderObjsProps
  },

  methods: {
    zoomToFit: function(state, transitionDuration, padding, ...bboxArgs) {
      state.renderObjs.fitToBbox(
        state.forceGraph.getGraphBbox(...bboxArgs),
        transitionDuration,
        padding
      );
      return this;
    },
    pauseAnimation: function(state) {
      if (state.animationFrameRequestId !== null) {
        cancelAnimationFrame(state.animationFrameRequestId);
        state.animationFrameRequestId = null;
      }
      return this;
    },

    resumeAnimation: function(state) {
      if (state.animationFrameRequestId === null) {
        this._animationCycle();
      }
      return this;
    },
    // Focus analysis methods
    focusOnNode: function(state, node, depth = 1) {
      if (!node || !state.graphData) return this;

      const nodeId = accessorFn(state.nodeId);
      const focusNodeId = nodeId(node);
      if (focusNodeId === undefined) return this;

      const prevFocusNode = state._focusNode;
      const prevDepth = state._focusDepth;
      
      if (prevFocusNode === node && prevDepth === depth) return this;
      
      if (prevFocusNode && prevFocusNode !== node) {
        if (state._originalStyles) {
          this.nodeColor(state._originalStyles.nodeColor);
          this.nodeOpacity(state._originalStyles.nodeOpacity);
          this.linkColor(state._originalStyles.linkColor);
          this.linkOpacity(state._originalStyles.linkOpacity);
          this.linkWidth(state._originalStyles.linkWidth);
        }
      } else if (!prevFocusNode) {
        state._originalStyles = {
          nodeColor: state.nodeColor,
          nodeOpacity: state.nodeOpacity,
          linkColor: state.linkColor,
          linkOpacity: state.linkOpacity,
          linkWidth: state.linkWidth
        };
      }

      state._focusNode = node;
      state._focusDepth = depth;

      const relatedNodes = getNeighbors(
        node, 
        depth, 
        state.graphData, 
        state.nodeId, 
        state.linkSource, 
        state.linkTarget
      );
      relatedNodes.add(node);
      state._focusRelatedNodes = relatedNodes;

      const relatedLinks = getRelatedLinks(
        relatedNodes, 
        state.graphData, 
        state.nodeId, 
        state.linkSource, 
        state.linkTarget
      );
      state._focusRelatedLinks = relatedLinks;

      const focusColor = state.nodeFocusColor || '#ff4444';
      const relatedColor = state.nodeRelatedColor || '#ffaa00';
      const unrelatedOpacity = state.nodeUnrelatedOpacity !== undefined ? state.nodeUnrelatedOpacity : 0.1;
      const focusLinkWidth = state.linkFocusWidth !== undefined ? state.linkFocusWidth : 4;
      const unrelatedLinkOpacity = state.linkUnrelatedOpacity !== undefined ? state.linkUnrelatedOpacity : 0.05;

      const originalNodeColor = state._originalStyles.nodeColor;
      const originalNodeOpacity = state._originalStyles.nodeOpacity;
      const originalLinkWidth = state._originalStyles.linkWidth;
      const originalLinkOpacity = state._originalStyles.linkOpacity;

      const relatedLinksSet = new Set(relatedLinks);

      this.nodeColor(n => {
        if (n === node) {
          return focusColor;
        } else if (relatedNodes.has(n)) {
          return relatedColor;
        } else {
          return originalNodeColor ? accessorFn(originalNodeColor)(n) : undefined;
        }
      });

      this.nodeOpacity(n => {
        if (relatedNodes.has(n)) {
          return originalNodeOpacity ? accessorFn(originalNodeOpacity)(n) : 0.75;
        } else {
          return unrelatedOpacity;
        }
      });

      this.linkWidth(link => {
        if (relatedLinksSet.has(link)) {
          return focusLinkWidth;
        } else {
          return originalLinkWidth ? accessorFn(originalLinkWidth)(link) : 1;
        }
      });

      this.linkOpacity(link => {
        if (relatedLinksSet.has(link)) {
          return originalLinkOpacity ? accessorFn(originalLinkOpacity)(link) : 0.75;
        } else {
          return unrelatedLinkOpacity;
        }
      });

      state.onFocus && state.onFocus({
        focusNode: node,
        depth: depth,
        relatedNodes: [...relatedNodes],
        relatedLinks: relatedLinks,
        nodeCount: relatedNodes.size,
        linkCount: relatedLinks.length
      });

      return this;
    },
    clearFocus: function(state) {
      if (!state._originalStyles) {
        return this;
      }

      const prevFocusNode = state._focusNode;

      state._focusNode = null;
      state._focusRelatedNodes = null;
      state._focusRelatedLinks = null;

      this.nodeColor(state._originalStyles.nodeColor);
      this.nodeOpacity(state._originalStyles.nodeOpacity);
      this.linkColor(state._originalStyles.linkColor);
      this.linkOpacity(state._originalStyles.linkOpacity);
      this.linkWidth(state._originalStyles.linkWidth);

      state._originalStyles = null;

      state.onBlur && state.onBlur(prevFocusNode);

      return this;
    },
    getFocusSubgraph: function(state) {
      if (!state._focusNode) {
        return {
          isFocused: false,
          focusNode: null,
          depth: 0,
          nodes: state.graphData.nodes,
          links: state.graphData.links,
          nodeCount: state.graphData.nodes.length,
          linkCount: state.graphData.links.length,
          typeDistribution: null
        };
      }
      const nodeIdKey = state.nodeId;
      const sourceKey = state.linkSource;
      const targetKey = state.linkTarget;
      const autoColorBy = state.nodeAutoColorBy;
      return {
        isFocused: true,
        focusNode: state._focusNode,
        depth: state._focusDepth,
        nodes: [...state._focusRelatedNodes],
        links: [...state._focusRelatedLinks],
        nodeCount: state._focusRelatedNodes.size,
        linkCount: state._focusRelatedLinks.length,
        typeDistribution: calculateTypeDistribution(
          [...state._focusRelatedNodes], 
          autoColorBy
        )
      };
    },
    searchNode: function(state, searchText, searchKey = null) {
      if (!searchText || !searchText.trim()) {
        return null;
      }
      const searchLower = searchText.trim().toLowerCase();
      const searchAccessor = searchKey 
        ? accessorFn(searchKey) 
        : accessorFn(state.nodeLabel);
      
      for (const node of state.graphData.nodes) {
        const value = searchAccessor(node);
        if (value && value.toString().toLowerCase().includes(searchLower)) {
          return node;
        }
      }
      return null;
    },
    _animationCycle(state) {
      if (state.enablePointerInteraction) {
        // reset canvas cursor (override dragControls cursor)
        this.renderer().domElement.style.cursor = null;
      }

      // Frame cycle
      state.forceGraph.tickFrame();
      state.renderObjs.tick();
      state.animationFrameRequestId = requestAnimationFrame(this._animationCycle);
    },
    scene: state => state.renderObjs.scene(), // Expose scene
    camera: state => state.renderObjs.camera(), // Expose camera
    renderer: state => state.renderObjs.renderer(), // Expose renderer
    controls: state => state.renderObjs.controls(), // Expose controls
    _destructor: function(state) {
      this.pauseAnimation();
      this.graphData({ nodes: [], links: []});
      state.forceGraph._destructor?.();
      state.renderObjs._destructor();
    },
    ...linkedFGMethods,
    ...linkedRenderObjsMethods
  },

  stateInit: ({ controlType, rendererConfig, extraRenderers }) => {
    const forceGraph = new ThreeForceGraph();
    return {
      forceGraph,
      renderObjs: ThreeRenderObjects({ controlType, rendererConfig, extraRenderers })
        .objects([forceGraph]) // Populate scene
        .lights([
          new three.AmbientLight(0xcccccc, Math.PI),
          new three.DirectionalLight(0xffffff, 0.6 * Math.PI)
        ])
    }
  },

  init: function(domNode, state) {
    // Wipe DOM
    domNode.innerHTML = '';

    // Add relative container
    domNode.appendChild(state.container = document.createElement('div'));
    state.container.style.position = 'relative';

    // Add renderObjs
    const roDomNode = document.createElement('div');
    state.container.appendChild(roDomNode);
    state.renderObjs(roDomNode);
    const camera = state.renderObjs.camera();
    const renderer = state.renderObjs.renderer();
    const controls = state.renderObjs.controls();
    controls.enabled = !!state.enableNavigationControls;
    state.lastSetCameraZ = camera.position.z;

    // Add info space
    let infoElem;
    state.container.appendChild(infoElem = document.createElement('div'));
    infoElem.className = 'graph-info-msg';
    infoElem.textContent = '';

    // config forcegraph
    state.forceGraph
      .onLoading(() => { infoElem.textContent = 'Loading...' })
      .onFinishLoading(() => { infoElem.textContent = '' })
      .onUpdate(() => {
        // sync graph data structures
        state.graphData = state.forceGraph.graphData();

        // re-aim camera, if still in default position (not user modified)
        if (camera.position.x === 0 && camera.position.y === 0 && camera.position.z === state.lastSetCameraZ && state.graphData.nodes.length) {
          camera.lookAt(state.forceGraph.position);
          state.lastSetCameraZ = camera.position.z = Math.cbrt(state.graphData.nodes.length) * CAMERA_DISTANCE2NODES_FACTOR;
        }
      })
      .onFinishUpdate(() => {
        // Setup node drag interaction
        if (state._dragControls) {
          const curNodeDrag = state.graphData.nodes.find(node => node.__initialFixedPos && !node.__disposeControlsAfterDrag); // detect if there's a node being dragged using the existing drag controls
          if (curNodeDrag) {
            curNodeDrag.__disposeControlsAfterDrag = true; // postpone previous controls disposal until drag ends
          } else {
            state._dragControls.dispose(); // cancel previous drag controls
          }

          state._dragControls = undefined;
        }

        if (state.enableNodeDrag && state.enablePointerInteraction && state.forceEngine === 'd3') { // Can't access node positions programmatically in ngraph
          const dragControls = state._dragControls = new ThreeDragControls(
            state.graphData.nodes.map(node => node.__threeObj).filter(obj => obj),
            camera,
            renderer.domElement
          );

          dragControls.addEventListener('dragstart', function (event) {
            const nodeObj = getGraphObj(event.object);
            if (!nodeObj) return;

            controls.enabled = false; // Disable controls while dragging

            // track drag object movement
            event.object.__initialPos = event.object.position.clone();
            event.object.__prevPos = event.object.position.clone();

            const node = nodeObj.__data;
            !node.__initialFixedPos && (node.__initialFixedPos = {fx: node.fx, fy: node.fy, fz: node.fz});
            !node.__initialPos && (node.__initialPos = {x: node.x, y: node.y, z: node.z});

            // lock node
            ['x', 'y', 'z'].forEach(c => node[`f${c}`] = node[c]);

            // drag cursor
            renderer.domElement.classList.add('grabbable');
          });

          dragControls.addEventListener('drag', function (event) {
            const nodeObj = getGraphObj(event.object);
            if (!nodeObj) return;

            if (!event.object.hasOwnProperty('__graphObjType')) {
              // If dragging a child of the node, update the node object instead
              const initPos = event.object.__initialPos;
              const prevPos = event.object.__prevPos;
              const newPos = event.object.position;

              nodeObj.position.add(newPos.clone().sub(prevPos)); // translate node object by the motion delta
              prevPos.copy(newPos);
              newPos.copy(initPos); // reset child back to its initial position
            }

            const node = nodeObj.__data;
            const newPos = nodeObj.position;
            const translate = {x: newPos.x - node.x, y: newPos.y - node.y, z: newPos.z - node.z};
            // Move fx/fy/fz (and x/y/z) of nodes based on object new position
            ['x', 'y', 'z'].forEach(c => node[`f${c}`] = node[c] = newPos[c]);

            state.forceGraph
              .d3AlphaTarget(0.3) // keep engine running at low intensity throughout drag
              .resetCountdown();  // prevent freeze while dragging

            node.__dragged = true;
            state.onNodeDrag(node, translate);
          });

          dragControls.addEventListener('dragend', function (event) {
            const nodeObj = getGraphObj(event.object);
            if (!nodeObj) return;

            delete(event.object.__initialPos); // remove tracking attributes
            delete(event.object.__prevPos);

            const node = nodeObj.__data;

            // dispose previous controls if needed
            if (node.__disposeControlsAfterDrag) {
              dragControls.dispose();
              delete(node.__disposeControlsAfterDrag);
            }

            const initFixedPos = node.__initialFixedPos;
            const initPos = node.__initialPos;
            const translate = {x: initPos.x - node.x, y: initPos.y - node.y, z: initPos.z - node.z};
            if (initFixedPos) {
              ['x', 'y', 'z'].forEach(c => {
                const fc = `f${c}`;
                if (initFixedPos[fc] === undefined) {
                  delete(node[fc])
                }
              });
              delete(node.__initialFixedPos);
              delete(node.__initialPos);
              if (node.__dragged) {
                delete(node.__dragged);
                state.onNodeDragEnd(node, translate);
              }
            }

            state.forceGraph
              .d3AlphaTarget(0)   // release engine low intensity
              .resetCountdown();  // let the engine readjust after releasing fixed nodes

            if (state.enableNavigationControls) {
              controls.enabled = true; // Re-enable controls

              controls._status && controls._onPointerCancel?.(); // cancel pressed status on fly controls

              controls.domElement && controls.domElement.ownerDocument && controls.domElement.ownerDocument.dispatchEvent(
                // simulate mouseup to ensure the controls don't take over after dragend
                new PointerEvent('pointerup', { pointerType: 'touch' })
              );
            }

            // clear cursor
            renderer.domElement.classList.remove('grabbable');
          });
        }
      });

    // config renderObjs
    three.REVISION < 155 && (state.renderObjs.renderer().useLegacyLights = false); // force behavior for three < 155
    state.renderObjs
      .hoverOrderComparator((a, b) => {
        // Prioritize graph objects
        const aObj = getGraphObj(a);
        if (!aObj) return 1;
        const bObj = getGraphObj(b);
        if (!bObj) return -1;

        // Prioritize nodes over links
        const isNode = o => o.__graphObjType === 'node';
        return isNode(bObj) - isNode(aObj);
      })
      .tooltipContent(obj => {
        const graphObj = getGraphObj(obj);
        return graphObj ? accessorFn(state[`${graphObj.__graphObjType}Label`])(graphObj.__data) || '' : '';
      })
      .hoverDuringDrag(false)
      .onHover(obj => {
        // Update tooltip and trigger onHover events
        const hoverObj = getGraphObj(obj);

        if (hoverObj !== state.hoverObj) {
          const prevObjType = state.hoverObj ? state.hoverObj.__graphObjType : null;
          const prevObjData = state.hoverObj ? state.hoverObj.__data : null;
          const objType = hoverObj ? hoverObj.__graphObjType : null;
          const objData = hoverObj ? hoverObj.__data : null;
          if (prevObjType && prevObjType !== objType) {
            // Hover out
            const fn = state[`on${prevObjType === 'node' ? 'Node' : 'Link'}Hover`];
            fn && fn(null, prevObjData);
          }
          if (objType) {
            // Hover in
            const fn = state[`on${objType === 'node' ? 'Node' : 'Link'}Hover`];
            fn && fn(objData, prevObjType === objType ? prevObjData : null);
          }

          // set pointer if hovered object is clickable
          renderer.domElement.classList[
            ((hoverObj && state[`on${objType === 'node' ? 'Node' : 'Link'}Click`]) || (!hoverObj && state.onBackgroundClick)) &&
            accessorFn(state.showPointerCursor)(objData) ? 'add' : 'remove'
          ]('clickable');

          state.hoverObj = hoverObj;
        }
      })
      .clickAfterDrag(false)
      .onClick((obj, ev) => {
        const graphObj = getGraphObj(obj);
        if (graphObj) {
          const fn = state[`on${graphObj.__graphObjType === 'node' ? 'Node' : 'Link'}Click`];
          fn && fn(graphObj.__data, ev);
        } else {
          state.onBackgroundClick && state.onBackgroundClick(ev);
        }
      })
      .onRightClick((obj, ev) => {
        // Handle right-click events
        const graphObj = getGraphObj(obj);
        if (graphObj) {
          const fn = state[`on${graphObj.__graphObjType === 'node' ? 'Node' : 'Link'}RightClick`];
          fn && fn(graphObj.__data, ev);
        } else {
          state.onBackgroundRightClick && state.onBackgroundRightClick(ev);
        }
      });

    //

    // Kick-off renderer
    this._animationCycle();
  }
});

//

function getGraphObj(object) {
  let obj = object;
  // recurse up object chain until finding the graph object
  while (obj && !obj.hasOwnProperty('__graphObjType')) {
    obj = obj.parent;
  }
  return obj;
}


