import * as fs from 'fs';
import * as path from 'path';
import { NestJSScanner } from './scanner';
import { GraphAnalyzer } from './graph-analyzer';
import { APIGraph, GraphNode } from './types';

async function main() {
  try {
    console.log('🔍 Starting NestJS API Scanner...');
    
    // Get source directory from command line argument or default
    const sourceDir = process.argv[2] || './src';
    const outputDir = process.argv[3] || './dist/web';
    
    if (!fs.existsSync(sourceDir)) {
      console.error(`❌ Source directory "${sourceDir}" does not exist.`);
      console.log('Usage: npm run scan [source-directory] [output-directory]');
      console.log('Example: npm run scan ./my-nestjs-app/src ./output');
      process.exit(1);
    }

    console.log(`📁 Scanning directory: ${path.resolve(sourceDir)}`);
    console.log(`📤 Output directory: ${path.resolve(outputDir)}`);
    
    // Initialize and run the scanner
    const scanner = new NestJSScanner(sourceDir);
    const { controllers, services } = await scanner.scan();
    
    console.log(`✅ Found ${controllers.length} controllers and ${services.length} services`);
    
    // Analyze and build the graph
    const analyzer = new GraphAnalyzer(controllers, services);
    const apiGraph = analyzer.buildAPIGraph();
    
    console.log(`📊 Generated graph with ${apiGraph.nodes.length} nodes and ${apiGraph.edges.length} edges`);
    console.log(`🛣️  Found ${apiGraph.executionPaths.length} execution paths`);
    
    // Print a summary of the paths found
    console.log('\n🔗 API Execution Paths:');
    const pathSummary = analyzer.getPathSummary();
    pathSummary.forEach((path, index) => {
      console.log(`${index + 1}. ${path}`);
    });
    
    // Create output directory if it doesn't exist
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    // Save the graph data
    const graphDataPath = path.join(outputDir, 'api-graph.json');
    fs.writeFileSync(graphDataPath, JSON.stringify(apiGraph, null, 2));
    console.log(`💾 Graph data saved to: ${graphDataPath}`);
    
    // Generate the HTML visualization
    await generateVisualization(apiGraph, outputDir);
    
    console.log('✨ Scan completed successfully!');
    console.log(`🌐 Open ${path.join(outputDir, 'index.html')} in your browser to view the graph`);
    
  } catch (error) {
    console.error('❌ Error during scanning:', error);
    process.exit(1);
  }
}

async function generateVisualization(apiGraph: APIGraph, outputDir: string) {
  // Simple deduplication: keep the first occurrence of each ID
  const uniqueNodesMap = new Map();
  const seenIds = new Set();
  
  apiGraph.nodes.forEach(node => {
    if (!seenIds.has(node.id)) {
      uniqueNodesMap.set(node.id, node);
      seenIds.add(node.id);
    } else {
      // If there's a duplicate, create a unique ID
      let counter = 2;
      let newId = `${node.id}-${counter}`;
      while (seenIds.has(newId)) {
        counter++;
        newId = `${node.id}-${counter}`;
      }
      uniqueNodesMap.set(newId, { ...node, id: newId });
      seenIds.add(newId);
    }
  });
  
  const deduplicatedNodes = Array.from(uniqueNodesMap.values());
  
  // Only keep edges where both nodes exist
  const validEdges = apiGraph.edges.filter(edge => 
    uniqueNodesMap.has(edge.from) && uniqueNodesMap.has(edge.to)
  );

  // Filter connected nodes only - keep nodes that are reachable from endpoints
  // But integrate controller names into endpoint nodes and service names into service method nodes
  const connectedNodeIds = new Set();
  const enhancedNodes: GraphNode[] = [];
  const serviceMethodsAdded = new Set(); // Track service methods to avoid duplicates
  
  // Start from endpoints and enhance them with controller info
  const endpointNodes = deduplicatedNodes.filter(node => node.type === 'endpoint');
  endpointNodes.forEach(endpoint => {
    // Find the controller method this endpoint connects to
    const controllerMethodEdge = validEdges.find(edge => edge.from === endpoint.id);
    if (controllerMethodEdge) {
      const methodNode = deduplicatedNodes.find(n => n.id === controllerMethodEdge.to);
      if (methodNode && methodNode.className) {
        // Enhance endpoint with controller name
        enhancedNodes.push({
          ...endpoint,
          label: `${methodNode.className}\n${endpoint.httpMethod} ${endpoint.path}`,
          className: methodNode.className,
          methodName: methodNode.methodName
        });
        connectedNodeIds.add(endpoint.id);
      }
    }
  });
  
  // Follow edges from endpoints (BFS traversal) but skip controller class nodes and deduplicate service methods
  const queue = [...endpointNodes.map(node => node.id)];
  
  while (queue.length > 0) {
    const currentNodeId = queue.shift();
    
    validEdges.forEach(edge => {
      if (edge.from === currentNodeId && !connectedNodeIds.has(edge.to)) {
        const targetNode = deduplicatedNodes.find(n => n.id === edge.to);
        if (targetNode) {
          // Skip standalone controller class nodes - info is now in endpoints
          if (targetNode.type === 'controller') {
            return;
          }
          
          // For service method nodes, enhance with service name and deduplicate
          if (targetNode.type === 'method' && targetNode.className && 
              deduplicatedNodes.some(n => n.type === 'service' && n.name === targetNode.className)) {
            
            const serviceMethodKey = `${targetNode.className}-${targetNode.methodName}`;
            if (!serviceMethodsAdded.has(serviceMethodKey)) {
              enhancedNodes.push({
                ...targetNode,
                label: `${targetNode.className}\n${targetNode.methodName}()`
              });
              serviceMethodsAdded.add(serviceMethodKey);
            }
          } else {
            enhancedNodes.push(targetNode);
          }
          
          connectedNodeIds.add(edge.to);
          queue.push(edge.to);
        }
      }
    });
  }
  
  // Filter edges to only include those between enhanced nodes
  const enhancedNodeIds = new Set(enhancedNodes.map(n => n.id));
  const filteredEdges = validEdges.filter(edge => 
    enhancedNodeIds.has(edge.from) && enhancedNodeIds.has(edge.to)
  );

  // Create clean API graph with enhanced nodes only
  const cleanApiGraph = {
    ...apiGraph,
    nodes: enhancedNodes,
    edges: filteredEdges
  };

  console.log(`🧹 Filtered ${apiGraph.nodes.length} → ${deduplicatedNodes.length} → ${enhancedNodes.length} nodes (integrated labels)`);
  
  // Create the HTML content with properly escaped template literals
  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>NestJS API Graph Visualization</title>
    <script src="https://unpkg.com/vis-network/standalone/umd/vis-network.min.js"></script>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #f5f5f5;
        }
        h1 {
            color: #333;
            text-align: center;
            margin-bottom: 30px;
        }
        .legend {
            display: flex;
            justify-content: center;
            margin-bottom: 20px;
            gap: 20px;
            flex-wrap: wrap;
        }
        .legend-item {
            display: flex;
            align-items: center;
            gap: 8px;
            background: white;
            padding: 8px 12px;
            border-radius: 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .legend-color {
            width: 16px;
            height: 16px;
            border-radius: 50%;
        }
        #controls {
            margin-bottom: 20px;
            text-align: center;
        }
        #graph {
            height: 800px;
            border: 2px solid #ddd;
            background-color: white;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            max-width: 1400px;
            margin: 0 auto;
        }
        #info {
            margin-top: 20px;
            padding: 20px;
            background-color: white;
            border: 1px solid #ddd;
            border-radius: 8px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .control-group {
            margin: 10px;
            display: inline-block;
            background: white;
            padding: 10px;
            border-radius: 8px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        select, button {
            margin: 5px;
            padding: 8px 12px;
            border: 1px solid #ddd;
            border-radius: 4px;
            cursor: pointer;
        }
        button:hover {
            background-color: #f0f0f0;
        }
        .path-list {
            max-height: 300px;
            overflow-y: auto;
            background-color: #f9f9f9;
            padding: 15px;
            border-radius: 8px;
            margin-top: 15px;
        }
        .path-item {
            padding: 8px 0;
            border-bottom: 1px solid #eee;
            font-family: monospace;
            font-size: 14px;
        }
        .path-item:last-child {
            border-bottom: none;
        }
        .stats {
            display: flex;
            justify-content: space-around;
            margin-bottom: 20px;
        }
        .stat-item {
            text-align: center;
            padding: 15px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            border-radius: 8px;
            min-width: 120px;
        }
        .stat-value {
            font-size: 24px;
            font-weight: bold;
            display: block;
        }
        .stat-label {
            font-size: 12px;
            opacity: 0.9;
        }
    </style>
</head>
<body>
    <h1>🚀 NestJS API Graph Visualization</h1>
    
    <div class="legend">
        <div class="legend-item">
            <div class="legend-color" style="background-color: #ff6b6b;"></div>
            <span>Endpoints</span>
        </div>
        <div class="legend-item">
            <div class="legend-color" style="background-color: #4ecdc4;"></div>
            <span>Controllers</span>
        </div>
        <div class="legend-item">
            <div class="legend-color" style="background-color: #45b7d1;"></div>
            <span>Services</span>
        </div>
        <div class="legend-item">
            <div class="legend-color" style="background-color: #96ceb4;"></div>
            <span>Methods</span>
        </div>
    </div>
    
    <div id="controls">
        <div class="control-group">
            <button onclick="resetView()">🔄 Reset View</button>
            <select id="layoutSelect" onchange="changeLayout()">
                <option value="hierarchical">📊 Hierarchical</option>
                <option value="force">🌐 Force-directed</option>
                <option value="circular">⭕ Circular</option>
            </select>
        </div>
        <div class="control-group">
            <label><strong>Filter by type:</strong></label><br/>
            <input type="checkbox" id="showEndpoints" checked onchange="updateFilter()"> Endpoints
            <input type="checkbox" id="showControllers" checked onchange="updateFilter()"> Controllers
            <input type="checkbox" id="showServices" checked onchange="updateFilter()"> Services
            <input type="checkbox" id="showMethods" checked onchange="updateFilter()"> Methods
        </div>
    </div>
    
    <div id="graph"></div>
    
    <div id="info">
        <div class="stats">
            <div class="stat-item">
                <span class="stat-value" id="nodeCount">${enhancedNodes.length}</span>
                <span class="stat-label">Connected Nodes</span>
            </div>
            <div class="stat-item">
                <span class="stat-value" id="edgeCount">${filteredEdges.length}</span>
                <span class="stat-label">Connections</span>
            </div>
            <div class="stat-item">
                <span class="stat-value" id="pathCount">${cleanApiGraph.executionPaths.length}</span>
                <span class="stat-label">API Paths</span>
            </div>
        </div>
        
        <h4>🛣️ API Execution Paths:</h4>
        <div class="path-list" id="pathList">
            ${cleanApiGraph.executionPaths.map((path, index) => 
              `<div class="path-item">${index + 1}. ${path.httpMethod} ${path.endpoint} → ${path.controllerMethod}</div>`
            ).join('')}
        </div>
        
        <div id="selectedNode" style="margin-top: 20px;"></div>
    </div>

    <script>
        // Load the clean graph data
        const graphData = ${JSON.stringify(cleanApiGraph, null, 2)};
        
        let nodes, edges, network;
        
        function initializeGraph() {
            nodes = new vis.DataSet(graphData.nodes.map(node => ({
                ...node,
                color: getNodeColor(node.type),
                shape: getNodeShape(node.type),
                font: { 
                    size: 12, 
                    color: '#333',
                    multi: true,
                    align: 'center',
                    vadjust: 0
                },
                title: getNodeTooltip(node),
                margin: 8
            })));
            
            edges = new vis.DataSet(graphData.edges.map(edge => ({
                ...edge,
                arrows: { to: { enabled: true, scaleFactor: 1.2 } },
                color: { color: '#848484', highlight: '#2196F3' },
                width: 2
            })));

            const container = document.getElementById('graph');
            const data = { nodes: nodes, edges: edges };
            
            const options = {
                layout: {
                    hierarchical: {
                        direction: 'UD',
                        sortMethod: 'directed',
                        nodeSpacing: 100,
                        levelSeparation: 150,
                        blockShifting: false,
                        edgeMinimization: true,
                        parentCentralization: false,
                        treeSpacing: 180,
                        shakeTowards: 'roots'
                    }
                },
                physics: {
                    enabled: false,
                    stabilization: { 
                        enabled: false
                    }
                },
                interaction: {
                    dragNodes: true,
                    dragView: true,
                    zoomView: true,
                    hover: true,
                    zoomSpeed: 1,
                    minZoom: 0.3,
                    maxZoom: 3
                },
                nodes: {
                    borderWidth: 2,
                    shadow: {
                        enabled: true,
                        color: 'rgba(0,0,0,0.2)',
                        size: 10,
                        x: 2,
                        y: 2
                    },
                    chosen: {
                        node: function(values, id, selected, hovering) {
                            values.color = '#FFD700';
                            values.borderWidth = 3;
                        }
                    }
                },
                edges: {
                    shadow: {
                        enabled: true,
                        color: 'rgba(0,0,0,0.1)',
                        size: 5,
                        x: 1,
                        y: 1
                    },
                    smooth: {
                        type: 'continuous',
                        roundness: 0.5
                    }
                }
            };

            network = new vis.Network(container, data, options);
            
            // Simple fit after stabilization
            network.once('stabilized', function() {
                network.fit({
                    animation: { duration: 1000, easingFunction: 'easeInOutQuad' }
                });
            });
            
            // Event listeners for node clicks
            network.on('click', function(params) {
                if (params.nodes.length > 0) {
                    const nodeId = params.nodes[0];
                    const node = nodes.get(nodeId);
                    showNodeInfo(node);
                }
            });
        }

        function getNodeColor(type) {
            switch(type) {
                case 'endpoint': return '#ff6b6b';
                case 'controller': return '#4ecdc4';
                case 'service': return '#45b7d1';
                case 'method': return '#96ceb4';
                default: return '#feca57';
            }
        }

        function getNodeShape(type) {
            switch(type) {
                case 'endpoint': return 'diamond';
                case 'controller': return 'box';
                case 'service': return 'ellipse';
                case 'method': return 'dot';
                default: return 'box';
            }
        }

        function getNodeTooltip(node) {
            let tooltip = \`Type: \${node.type}\`;
            if (node.className) tooltip += \`\\nClass: \${node.className}\`;
            if (node.methodName) tooltip += \`\\nMethod: \${node.methodName}\`;
            if (node.httpMethod) tooltip += \`\\nHTTP: \${node.httpMethod}\`;
            if (node.path !== undefined) tooltip += \`\\nPath: \${node.path}\`;
            if (node.filePath) tooltip += \`\\nFile: \${node.filePath}\`;
            return tooltip;
        }

        function showNodeInfo(node) {
            const info = document.getElementById('selectedNode');
            let html = \`<h4>🎯 Selected Node: \${node.label}</h4>\`;
            html += \`<p><strong>Type:</strong> \${node.type}</p>\`;
            if (node.className) html += \`<p><strong>Class:</strong> \${node.className}</p>\`;
            if (node.methodName) html += \`<p><strong>Method:</strong> \${node.methodName}</p>\`;
            if (node.httpMethod) html += \`<p><strong>HTTP Method:</strong> \${node.httpMethod}</p>\`;
            if (node.path !== undefined) html += \`<p><strong>Path:</strong> \${node.path}</p>\`;
            if (node.filePath) html += \`<p><strong>File:</strong> <code>\${node.filePath}</code></p>\`;
            info.innerHTML = html;
        }

        function resetView() {
            if (network) {
                network.fit({
                    animation: {
                        duration: 1000,
                        easingFunction: 'easeInOutQuad'
                    }
                });
            }
        }

        function changeLayout() {
            if (!network) return;
            
            const layout = document.getElementById('layoutSelect').value;
            let layoutOptions = {};
            
            if (layout === 'hierarchical') {
                layoutOptions = {
                    hierarchical: {
                        direction: 'UD',
                        sortMethod: 'directed',
                        nodeSpacing: 100,
                        levelSeparation: 150,
                        blockShifting: false,
                        edgeMinimization: true,
                        parentCentralization: false,
                        treeSpacing: 180,
                        shakeTowards: 'roots'
                    }
                };
            } else if (layout === 'force') {
                layoutOptions = { 
                    randomSeed: 2,
                    improvedLayout: true 
                };
            } else if (layout === 'circular') {
                layoutOptions = { 
                    randomSeed: 3,
                    improvedLayout: true 
                };
            }
            
            network.setOptions({ layout: layoutOptions });
        }

        function updateFilter() {
            if (!network) return;
            
            const showEndpoints = document.getElementById('showEndpoints').checked;
            const showControllers = document.getElementById('showControllers').checked;
            const showServices = document.getElementById('showServices').checked;
            const showMethods = document.getElementById('showMethods').checked;
            
            const filteredNodes = graphData.nodes.filter(node => {
                switch(node.type) {
                    case 'endpoint': return showEndpoints;
                    case 'controller': return showControllers;
                    case 'service': return showServices;
                    case 'method': return showMethods;
                    default: return true;
                }
            });
            
            nodes.clear();
            nodes.add(filteredNodes.map(node => ({
                ...node,
                color: getNodeColor(node.type),
                shape: getNodeShape(node.type),
                font: { 
                    size: 12, 
                    color: '#333',
                    multi: true,
                    align: 'center',
                    vadjust: 0
                },
                title: getNodeTooltip(node),
                margin: 8
            })));
            
            document.getElementById('nodeCount').textContent = filteredNodes.length;
        }

        // Initialize the graph when page loads
        document.addEventListener('DOMContentLoaded', function() {
            initializeGraph();
            console.log('Graph initialized with', graphData.nodes.length, 'nodes and', graphData.edges.length, 'edges');
        });
    </script>
</body>
</html>`;

  const htmlPath = path.join(outputDir, 'index.html');
  fs.writeFileSync(htmlPath, htmlContent);
  console.log(`🌐 HTML visualization generated: ${htmlPath}`);
}

if (require.main === module) {
  main();
}