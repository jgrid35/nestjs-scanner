import express from 'express';
import cors from 'cors';
import * as path from 'path';
import * as http from 'http';
import * as WebSocket from 'ws';
import * as chokidar from 'chokidar';
import { ConfigLoader } from './config';
import { NestJSScanner } from './scanner';
import { GraphAnalyzer } from './graph-analyzer';
import { APIGraph, GraphNode } from './types';

export class APIServer {
  private app: express.Application;
  private server: http.Server;
  private wss: WebSocket.Server;
  private config: ConfigLoader;
  private currentGraph: APIGraph | null = null;
  private fileWatcher: chokidar.FSWatcher | null = null;

  constructor() {
    this.config = ConfigLoader.getInstance();
    this.app = express();
    this.server = http.createServer(this.app);
    this.wss = new WebSocket.Server({ server: this.server });
    this.setupMiddleware();
    this.setupRoutes();
    this.setupWebSocket();
  }

  private setupMiddleware(): void {
    // Enable CORS for all routes
    this.app.use(cors());
    
    // Parse JSON bodies
    this.app.use(express.json());
    
    // Serve static files from the public directory
    this.app.use(express.static(path.join(__dirname, '../public')));
    
    // Logging middleware
    this.app.use((req, res, next) => {
      if (this.config.getOutputConfig().enableLogs) {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
      }
      next();
    });
  }

  private setupRoutes(): void {
    // Serve the main visualization page
    this.app.get('/', (req, res) => {
      res.sendFile(path.join(__dirname, '../public/index.html'));
    });

    // API Routes
    this.app.get('/api/status', (req, res) => {
      res.json({
        status: 'running',
        config: this.config.getConfig(),
        lastScan: this.currentGraph ? new Date().toISOString() : null,
        nodeCount: this.currentGraph?.nodes.length || 0,
        edgeCount: this.currentGraph?.edges.length || 0,
        watchingFiles: !!this.fileWatcher
      });
    });

    this.app.post('/api/scan', async (req, res) => {
      try {
        console.log('🔍 Starting API scan...');
        await this.performScan();
        
        // Notify WebSocket clients of the update
        this.broadcastGraphUpdate();
        
        res.json({
          success: true,
          message: 'Scan completed successfully',
          data: {
            nodeCount: this.currentGraph?.nodes.length || 0,
            edgeCount: this.currentGraph?.edges.length || 0,
            executionPaths: this.currentGraph?.executionPaths.length || 0
          }
        });
      } catch (error) {
        console.error('❌ Scan failed:', error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        res.status(500).json({
          success: false,
          error: 'Scan failed',
          message: errorMessage
        });
      }
    });

    this.app.get('/api/graph-data', (req, res) => {
      if (!this.currentGraph) {
        return res.status(404).json({
          success: false,
          error: 'No graph data available',
          message: 'Please run a scan first'
        });
      }

      res.json({
        success: true,
        data: this.currentGraph
      });
    });

    // Config management
    this.app.get('/api/config', (req, res) => {
      res.json(this.config.getConfig());
    });

    this.app.post('/api/config/reload', (req, res) => {
      try {
        this.config.reloadConfig();
        res.json({
          success: true,
          message: 'Configuration reloaded successfully'
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        res.status(500).json({
          success: false,
          error: 'Failed to reload configuration',
          message: errorMessage
        });
      }
    });
  }

  private setupWebSocket(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('🔌 New WebSocket client connected');
      
      // Send current graph data if available
      if (this.currentGraph) {
        ws.send(JSON.stringify({
          type: 'graph-update',
          data: this.currentGraph
        }));
      }

      ws.on('close', () => {
        console.log('🔌 WebSocket client disconnected');
      });

      ws.on('error', (error) => {
        console.error('🔌 WebSocket error:', error);
      });
    });
  }

  private broadcastGraphUpdate(): void {
    if (!this.currentGraph) return;

    const message = JSON.stringify({
      type: 'graph-update',
      data: this.currentGraph,
      timestamp: new Date().toISOString()
    });

    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });

    console.log(`📡 Broadcasted graph update to ${this.wss.clients.size} clients`);
  }

  private setupFileWatcher(): void {
    const scannerConfig = this.config.getScannerConfig();
    
    if (!scannerConfig.watchForChanges) return;

    this.fileWatcher = chokidar.watch(scannerConfig.projectPath, {
      ignored: scannerConfig.excludePatterns,
      persistent: true,
      ignoreInitial: true
    });

    this.fileWatcher.on('change', async (filePath) => {
      if (filePath.endsWith('.ts') && !filePath.includes('.spec.') && !filePath.includes('.test.')) {
        console.log(`📝 File changed: ${filePath}`);
        console.log('🔄 Auto-scanning project...');
        
        try {
          await this.performScan();
          this.broadcastGraphUpdate();
          console.log('✅ Auto-scan completed');
        } catch (error) {
          console.error('❌ Auto-scan failed:', error);
        }
      }
    });

    console.log(`👀 Watching for file changes in: ${scannerConfig.projectPath}`);
  }

  private async performScan(): Promise<void> {
    const scannerConfig = this.config.getScannerConfig();
    
    console.log('📁 Scanning directory:', scannerConfig.projectPath);
    
    // Create scanner instance with the configured path
    const scanner = new NestJSScanner(scannerConfig.projectPath);
    
    // Run the scanner
    const scanResults = await scanner.scan();
    
    console.log('✅ Found', scanResults.controllers.length, 'controllers and', scanResults.services.length, 'services');
    
    // Create graph analyzer and build the graph
    const graphAnalyzer = new GraphAnalyzer(scanResults.controllers, scanResults.services);
    const rawGraph = graphAnalyzer.buildAPIGraph();
    
    // Apply deduplication logic to avoid ID conflicts
    this.currentGraph = this.deduplicateGraph(rawGraph);
    
    console.log('📊 Generated graph with', this.currentGraph.nodes.length, 'nodes and', this.currentGraph.edges.length, 'edges');
    console.log('🛣️  Found', this.currentGraph.executionPaths.length, 'execution paths');
  }

  private deduplicateGraph(apiGraph: APIGraph): APIGraph {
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
    
    // Only keep edges where both nodes exist
    const validEdges = apiGraph.edges.filter(edge => 
      uniqueNodesMap.has(edge.from) && uniqueNodesMap.has(edge.to)
    );

    // Filter to keep only nodes connected to endpoints (BFS from endpoints)
    const connectedNodeIds = new Set();
    const endpointNodes = Array.from(uniqueNodesMap.values()).filter(node => node.type === 'endpoint');
    
    // Start BFS from all endpoints
    const queue = [...endpointNodes.map(node => node.id)];
    endpointNodes.forEach(node => connectedNodeIds.add(node.id));
    
    while (queue.length > 0) {
      const currentNodeId = queue.shift();
      
      validEdges.forEach(edge => {
        if (edge.from === currentNodeId && !connectedNodeIds.has(edge.to)) {
          connectedNodeIds.add(edge.to);
          queue.push(edge.to);
        }
        if (edge.to === currentNodeId && !connectedNodeIds.has(edge.from)) {
          connectedNodeIds.add(edge.from);
          queue.push(edge.from);
        }
      });
    }

    // Filter nodes to only include connected ones
    const filteredNodes = Array.from(uniqueNodesMap.values()).filter(node => 
      connectedNodeIds.has(node.id)
    );

    // Filter edges to only include those between connected nodes
    const filteredEdges = validEdges.filter(edge => 
      connectedNodeIds.has(edge.from) && connectedNodeIds.has(edge.to)
    );

    return {
      nodes: filteredNodes,
      edges: filteredEdges,
      executionPaths: apiGraph.executionPaths
    };
  }

  public async start(): Promise<void> {
    const serverConfig = this.config.getServerConfig();
    
    // Perform initial scan if configured
    if (this.config.getScannerConfig().autoScan) {
      try {
        await this.performScan();
        console.log('✅ Initial scan completed');
      } catch (error) {
        console.warn('⚠️  Initial scan failed:', error instanceof Error ? error.message : String(error));
      }
    }

    // Setup file watching if enabled
    this.setupFileWatcher();

    return new Promise((resolve) => {
      this.server.listen(serverConfig.port, serverConfig.host, () => {
        console.log('🚀 NestJS Scanner Server started');
        console.log(`📡 Server running at http://${serverConfig.host}:${serverConfig.port}`);
        console.log(`🔌 WebSocket server ready for real-time updates`);
        console.log('🔗 API endpoints:');
        console.log('   GET  /api/status        - Server status and stats');
        console.log('   POST /api/scan          - Trigger new scan');
        console.log('   GET  /api/graph-data    - Get current graph data');
        console.log('   GET  /api/config        - Get current configuration');
        console.log('   POST /api/config/reload - Reload configuration');
        resolve();
      });
    });
  }
}