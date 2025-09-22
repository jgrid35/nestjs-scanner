# NestJS API Scanner

A TypeScript application that scans NestJS API source code using the TypeScript Compiler API and builds interactive visual graphs showing execution paths through controllers and services.

## 🚀 Features

- **AST Analysis**: Uses TypeScript Compiler API to parse NestJS source files
- **Controller Detection**: Automatically identifies `@Controller` decorated classes
- **Service Discovery**: Finds `@Injectable` decorated services and their dependencies  
- **Execution Path Mapping**: Traces method calls from API endpoints through services
- **Interactive Visualization**: Web-based graph visualization with filtering and layout options
- **Dependency Tracking**: Shows relationships between controllers, services, and methods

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

### 1. Scan a NestJS Project

```bash
# Scan the source directory and generate visualization
npm run scan [source-directory] [output-directory]

# Example: Scan a NestJS app
npm run scan ./my-nestjs-app/src ./output

# Use defaults (./src and ./dist/web)
npm run scan
```

### 2. View the Results

```bash
# Start HTTP server and open visualization
npm run serve

# Or manually open the generated HTML file
open dist/web/index.html
```

## 📊 Graph Visualization

The generated visualization includes:

### Node Types
- 🔶 **Endpoints** (Diamond) - API routes like `GET /users`
- 📦 **Controllers** (Rectangle) - NestJS controller classes  
- ⚙️ **Services** (Ellipse) - Injectable service classes
- 🔘 **Methods** (Dot) - Individual class methods

### Interactive Features
- **Click nodes** to view detailed information
- **Filter by type** using checkboxes
- **Change layouts**: Hierarchical, Force-directed, Circular
- **Toggle physics** for dynamic positioning
- **Reset view** to fit all nodes

## 🔧 Usage Examples

### Basic Usage
```bash
# Scan current project
npm run dev ./src

# Scan external NestJS project  
npm run scan /path/to/nestjs-app/src ./graphs
```

### Programmatic Usage
```typescript
import { NestJSScanner } from './src/scanner';
import { GraphAnalyzer } from './src/graph-analyzer';

async function scanProject() {
  const scanner = new NestJSScanner('./src');
  const { controllers, services } = await scanner.scan();
  
  const analyzer = new GraphAnalyzer(controllers, services);
  const apiGraph = analyzer.buildAPIGraph();
  
  console.log(`Found ${apiGraph.executionPaths.length} execution paths`);
}
```

## 📁 Project Structure

```
nestjs-scanner/
├── src/
│   ├── index.ts          # Main application entry point
│   ├── scanner.ts        # TypeScript AST scanner  
│   ├── graph-analyzer.ts # Graph analysis and path building
│   └── types.ts          # TypeScript interfaces
├── dist/
│   └── web/              # Generated visualization files
│       ├── index.html    # Interactive graph viewer
│       └── api-graph.json # Raw graph data
└── sample-nestjs-app/    # Example NestJS application
```

## 🎯 Supported NestJS Patterns

### Controllers
- `@Controller()` decorator detection
- HTTP method decorators (`@Get`, `@Post`, etc.)
- Route parameters (`@Param`, `@Body`, etc.)
- Method call tracking

### Services  
- `@Injectable()` decorator detection
- Constructor dependency injection
- Method call chains
- Cross-service dependencies

### Example Detected Patterns
```typescript
// Controller
@Controller('users')
export class UserController {
  constructor(private userService: UserService) {}
  
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.userService.findById(+id);
  }
}

// Service
@Injectable()
export class UserService {
  constructor(private dbService: DatabaseService) {}
  
  async findById(id: number) {
    return this.dbService.findUser(id);
  }
}
```

This would generate the path: `GET /users/:id → UserController.findOne() → UserService.findById() → DatabaseService.findUser()`

## 📋 Output Files

### api-graph.json
Raw JSON data containing:
- **nodes**: All controllers, services, methods, and endpoints
- **edges**: Relationships between nodes
- **executionPaths**: Complete API call chains

### index.html
Interactive visualization featuring:
- Vis.js network graph
- Node filtering controls  
- Layout selection
- Detailed node information
- Execution path summary

## ⚙️ Configuration

### TypeScript Compiler Options
The scanner respects your project's `tsconfig.json` for:
- Module resolution
- Path mapping
- Compilation options
- File inclusion/exclusion

### Customization
Modify the scanner behavior by editing:
- `scanner.ts` - AST analysis logic
- `graph-analyzer.ts` - Graph building rules  
- `index.html` - Visualization appearance

## 🐛 Troubleshooting

### Common Issues

**"Cannot find module" errors**
- Ensure your NestJS project has proper `tsconfig.json`
- Check that all imports are resolvable
- The scanner analyzes code structure, not runtime behavior

**Empty graph generated**
- Verify source directory contains `.ts` files
- Check that files use NestJS decorators (`@Controller`, `@Injectable`)
- Ensure TypeScript compilation succeeds

**Missing execution paths**
- Complex method calls may not be detected
- Dynamic imports and indirect calls need manual analysis
- Cross-module dependencies require proper import paths

### Debug Tips
```bash
# Enable verbose logging
DEBUG=* npm run scan

# Check generated graph data
cat dist/web/api-graph.json | jq '.executionPaths'

# Validate TypeScript compilation
npx tsc --noEmit --project /path/to/nestjs-app
```

## 🔮 Future Enhancements

- **Guards & Interceptors**: Detect and visualize middleware
- **Module Analysis**: Show module boundaries and imports  
- **Database Queries**: Track repository patterns and queries
- **Performance Metrics**: Estimate execution complexity
- **Export Formats**: Support for PlantUML, Mermaid, GraphML

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [TypeScript Compiler API](https://github.com/Microsoft/TypeScript/wiki/Using-the-Compiler-API)
- [Vis.js Network](https://visjs.github.io/vis-network/)
- [NestJS Framework](https://nestjs.com/)

---

**Happy API Mapping! 🗺️✨**