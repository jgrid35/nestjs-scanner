import * as fs from 'fs';
import * as path from 'path';
import { NestJSScanner } from './scanner';
import { GraphAnalyzer } from './graph-analyzer';
import { APIGraph } from './types';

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
        }
        #controls {
            margin-bottom: 20px;
            text-align: center;
        }
        #graph {
            height: 600px;
            border: 2px solid #ddd;
            background-color: white;
        }
        #info {
            margin-top: 20px;
            padding: 15px;
            background-color: white;
            border: 1px solid #ddd;
            border-radius: 5px;
        }
        .control-group {
            margin: 10px;
        }
        select, button {
            margin: 5px;
            padding: 5px 10px;
        }
        .path-list {
            max-height: 200px;
            overflow-y: auto;
            background-color: #f9f9f9;
            padding: 10px;
            border-radius: 5px;
            margin-top: 10px;
        }
        .path-item {
            padding: 5px 0;
            border-bottom: 1px solid #eee;
        }
    </style>
</head>
<body>
    <h1>🚀 NestJS API Graph Visualization</h1>
    
    <div id="controls">
        <div class="control-group">
            <button onclick="resetView()">Reset View</button>
            <button onclick="togglePhysics()">Toggle Physics</button>
            <select id="layoutSelect" onchange="changeLayout()">
                <option value="hierarchical">Hierarchical</option>
                <option value="force">Force-directed</option>
                <option value="circular">Circular</option>
            </select>
        </div>
        <div class="control-group">
            <label>Filter by type: </label>
            <input type="checkbox" id="showEndpoints" checked onchange="updateFilter()"> Endpoints
            <input type="checkbox" id="showControllers" checked onchange="updateFilter()"> Controllers
            <input type="checkbox" id="showServices" checked onchange="updateFilter()"> Services
            <input type="checkbox" id="showMethods" checked onchange="updateFilter()"> Methods
        </div>
    </div>
    
    <div id="graph"></div>
    
    <div id="info">
        <h3>Graph Information</h3>
        <p>Total Nodes: <span id="nodeCount">${apiGraph.nodes.length}</span></p>
        <p>Total Edges: <span id="edgeCount">${apiGraph.edges.length}</span></p>
        <p>Execution Paths: <span id="pathCount">${apiGraph.executionPaths.length}</span></p>
        
        <h4>API Endpoints:</h4>
        <div class="path-list" id="pathList">
            ${apiGraph.executionPaths.map((path, index) => 
              `<div class="path-item">${path.httpMethod} ${path.endpoint} → ${path.controllerMethod}</div>`
            ).join('')}
        </div>
        
        <div id="selectedNode" style="margin-top: 15px;"></div>
    </div>

    <script>
        // Load the graph data
        const graphData = ${JSON.stringify(apiGraph, null, 2)};
        
        let nodes = new vis.DataSet(graphData.nodes.map(node => ({
            ...node,
            color: getNodeColor(node.type),
            shape: getNodeShape(node.type),
            font: { size: 14 },
            title: getNodeTooltip(node)
        })));
        
        let edges = new vis.DataSet(graphData.edges.map(edge => ({
            ...edge,
            arrows: { to: { enabled: true, scaleFactor: 1 } },
            color: { color: '#848484' }
        })));

        const container = document.getElementById('graph');
        const data = { nodes: nodes, edges: edges };
        
        const options = {
            layout: {
                hierarchical: {
                    direction: 'UD',
                    sortMethod: 'directed',
                    nodeSpacing: 100,
                    levelSeparation: 150
                }
            },
            physics: {
                enabled: true,
                stabilization: { iterations: 100 }
            },
            interaction: {
                dragNodes: true,
                dragView: true,
                zoomView: true
            },
            nodes: {
                borderWidth: 2,
                shadow: true
            },
            edges: {
                shadow: true,
                smooth: {
                    type: 'continuous'
                }
            }
        };

        const network = new vis.Network(container, data, options);
        
        // Event listeners
        network.on('click', function(params) {
            if (params.nodes.length > 0) {
                const nodeId = params.nodes[0];
                const node = nodes.get(nodeId);
                showNodeInfo(node);
            }
        });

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
            let tooltip = 'Type: ' + node.type + '\\\\n';
            if (node.className) tooltip += 'Class: ' + node.className + '\\\\n';
            if (node.methodName) tooltip += 'Method: ' + node.methodName + '\\\\n';
            if (node.httpMethod) tooltip += 'HTTP: ' + node.httpMethod + '\\\\n';
            if (node.path) tooltip += 'Path: ' + node.path + '\\\\n';
            if (node.filePath) tooltip += 'File: ' + node.filePath;
            return tooltip;
        }

        function showNodeInfo(node) {
            const info = document.getElementById('selectedNode');
            let html = '<h4>Selected Node: ' + node.label + '</h4>';
            html += '<p><strong>Type:</strong> ' + node.type + '</p>';
            if (node.className) html += '<p><strong>Class:</strong> ' + node.className + '</p>';
            if (node.methodName) html += '<p><strong>Method:</strong> ' + node.methodName + '</p>';
            if (node.httpMethod) html += '<p><strong>HTTP Method:</strong> ' + node.httpMethod + '</p>';
            if (node.path) html += '<p><strong>Path:</strong> ' + node.path + '</p>';
            if (node.filePath) html += '<p><strong>File:</strong> ' + node.filePath + '</p>';
            info.innerHTML = html;
        }

        function resetView() {
            network.fit();
        }

        let physicsEnabled = true;
        function togglePhysics() {
            physicsEnabled = !physicsEnabled;
            network.setOptions({ physics: { enabled: physicsEnabled } });
        }

        function changeLayout() {
            const layout = document.getElementById('layoutSelect').value;
            let layoutOptions = {};
            
            if (layout === 'hierarchical') {
                layoutOptions = {
                    hierarchical: {
                        direction: 'UD',
                        sortMethod: 'directed',
                        nodeSpacing: 100,
                        levelSeparation: 150
                    }
                };
            } else if (layout === 'force') {
                layoutOptions = {
                    randomSeed: 2
                };
            } else if (layout === 'circular') {
                layoutOptions = {
                    randomSeed: 3
                };
            }
            
            network.setOptions({ layout: layoutOptions });
        }

        function updateFilter() {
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
                font: { size: 14 },
                title: getNodeTooltip(node)
            })));
            
            document.getElementById('nodeCount').textContent = filteredNodes.length;
        }

        console.log('Graph data loaded:', graphData);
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