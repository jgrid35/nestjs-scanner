# NestJS API Scanner 🔍

A dynamic TypeScript application that scans NestJS API source code using the TypeScript Compiler API and provides a real-time interactive web visualization showing execution paths through controllers and services.

## 🚀 Features

- **🔄 Real-Time Server**: Express.js server with WebSocket support for live updates
- **📁 File Watching**: Automatic project rescanning when files change  
- **🎯 AST Analysis**: Uses TypeScript Compiler API to parse NestJS source files
- **🎮 Interactive Graph**: Dynamic web visualization with zoom, pan, and filtering
- **📊 Multi-Node Types**: Controllers, services, methods, and API endpoints
- **🔗 Execution Paths**: Complete API call chain tracing from endpoints to services
- **⚙️ Configuration**: JSON-based configuration for flexible project scanning

## 📦 Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd nestjs-scanner

# Install dependencies  
npm install

# Build the project
npm run build
```

## 🏃‍♂️ Quick Start

### 1. Configure the Scanner

Edit `config.json` to point to your NestJS project:

```json
{
  "server": {
    "port": 3001,
    "host": "localhost"
  },
  "scanner": {
    "projectPath": "/path/to/your/nestjs-project/src",
    "excludePatterns": ["**/*.spec.ts", "**/*.test.ts", "**/node_modules/**"],
    "autoScan": true,
    "watchForChanges": true
  }
}
```

### 2. Start the Scanner Server

```bash
# Start the development server with file watching
npm run dev

# Or start the production server
npm start
```

### 3. View the Interactive Graph

Open your browser and navigate to:
```
http://localhost:3001
```

## 🌐 Web Interface

The web interface provides:

### 🎛️ Controls
- **🔄 Scan Project**: Trigger manual project rescan
- **📊 Refresh Graph**: Reload graph data
- **🎯 Fit to Screen**: Auto-fit the graph view
- **🔍+ / 🔍-**: Manual zoom controls

### 📊 Graph Visualization

#### Node Types & Shapes
- 🔶 **Endpoints** (Diamond) - API routes like `GET /users`
- 📦 **Controllers** (Rectangle) - NestJS controller classes  
- ⚙️ **Services** (Ellipse) - Injectable service classes
- 🔘 **Methods** (Dot) - Individual class methods

#### Color Coding
- 🔴 **Red** - HTTP Endpoints
- 🟢 **Teal** - Controllers
- 🔵 **Blue** - Services  
- 🟢 **Light Green** - Methods
- 🟡 **Yellow** - External Services

#### Interactive Features
- **Real-time updates** via WebSocket when files change
- **Click nodes** to view detailed information
- **Hover tooltips** with class and method names
- **Zoom & Pan** with mouse wheel and drag
- **Auto-layout** with hierarchical positioning

## 🔧 API Endpoints

The server exposes several REST endpoints:

```bash
GET  /api/status        # Server status and statistics
POST /api/scan          # Trigger new project scan
GET  /api/graph-data    # Get current graph data
GET  /api/config        # Get current configuration
POST /api/config/reload # Reload configuration from file
```

## 📁 Project Structure

```
nestjs-scanner/
├── src/
│   ├── app.ts            # Main application entry point
│   ├── server.ts         # Express server with WebSocket
│   ├── config.ts         # Configuration loader
│   ├── scanner.ts        # TypeScript AST scanner  
│   ├── graph-analyzer.ts # Graph analysis and path building
│   └── types.ts          # TypeScript interfaces
├── public/
│   └── index.html        # Interactive web client
├── config.json           # Server and scanner configuration
└── dist/                 # Compiled JavaScript output
```

## 🎯 Supported NestJS Patterns

### Controllers
```typescript
@Controller('users')
export class UserController {
  constructor(private userService: UserService) {}
  
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.userService.findById(+id);
  }
}
```

### Services  
```typescript
@Injectable()
export class UserService {
  constructor(private dbService: DatabaseService) {}
  
  async findById(id: number) {
    return this.dbService.findUser(id);
  }
}
```

### Generated Execution Path
```
GET /users/:id → UserController.findOne() → UserService.findById() → DatabaseService.findUser()
```

## ⚙️ Configuration Options

### Scanner Configuration
- `projectPath`: Root path of the NestJS project to scan
- `excludePatterns`: Glob patterns for files to ignore
- `autoScan`: Automatically scan on server start
- `watchForChanges`: Enable file watching for real-time updates

### Server Configuration  
- `port`: HTTP server port (default: 3001)
- `host`: Server host address (default: localhost)

## 🔄 Real-Time Features

### File Watching
The scanner automatically detects changes to `.ts` files and:
1. **Rescans** the project structure
2. **Rebuilds** the execution graph  
3. **Broadcasts** updates via WebSocket
4. **Refreshes** the web visualization

### WebSocket Events
- **Connection**: Client connects for real-time updates
- **Graph Updates**: New graph data pushed to all connected clients  
- **Status Changes**: Scanner state notifications

## 🐛 Troubleshooting

### Common Issues

**Server won't start**
- Check if port 3001 is available
- Verify `config.json` syntax is valid
- Ensure project path in config exists

**Empty or missing graph**
- Verify `projectPath` points to NestJS source directory
- Check that files use NestJS decorators (`@Controller`, `@Injectable`)
- Look for scanner errors in server console output

**WebSocket connection issues**  
- Ensure server is running and accessible
- Check browser console for connection errors
- Verify no firewall blocking WebSocket connections

### Debug Mode
```bash
# Enable verbose logging
DEBUG=* npm run dev

# Check server status
curl http://localhost:3001/api/status

# Inspect graph data
curl http://localhost:3001/api/graph-data | jq '.'
```

## 🔮 Future Enhancements

- **🛡️ Guards & Interceptors**: Detect and visualize middleware layers
- **📦 Module Analysis**: Show module boundaries and imports  
- **🗄️ Database Integration**: Track repository patterns and queries
- **📈 Performance Metrics**: Analyze execution complexity
- **📤 Export Formats**: Support for PlantUML, Mermaid, GraphML
- **🎨 Theming**: Customizable color schemes and layouts
- **🔍 Search & Filtering**: Advanced node and path filtering

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 🏗️ Development

```bash
# Development with file watching
npm run dev

# Build TypeScript
npm run build  

# Production start
npm start

# Clean build artifacts
npm run clean
```

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [TypeScript Compiler API](https://github.com/Microsoft/TypeScript/wiki/Using-the-Compiler-API) - AST parsing capabilities
- [Vis.js Network](https://visjs.github.io/vis-network/) - Interactive graph visualization
- [NestJS Framework](https://nestjs.com/) - The framework this tool analyzes
- [Express.js](https://expressjs.com/) - Web server framework
- [WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket) - Real-time communication

---

**Happy API Mapping! 🗺️✨**

*Transform your NestJS codebase into beautiful, interactive visualizations with real-time updates!*