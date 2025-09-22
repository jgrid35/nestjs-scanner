import * as fs from 'fs';
import * as path from 'path';

export interface ServerConfig {
  port: number;
  host: string;
}

export interface ScannerConfig {
  projectPath: string;
  excludePatterns: string[];
  autoScan: boolean;
  watchForChanges: boolean;
}

export interface OutputConfig {
  enableLogs: boolean;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export interface VisualizationConfig {
  theme: string;
  layout: {
    hierarchical: boolean;
    direction: 'UD' | 'DU' | 'LR' | 'RL';
  };
}

export interface AppConfig {
  server: ServerConfig;
  scanner: ScannerConfig;
  output: OutputConfig;
  visualization: VisualizationConfig;
}

export class ConfigLoader {
  private static instance: ConfigLoader;
  private config!: AppConfig;

  private constructor() {
    this.loadConfig();
  }

  public static getInstance(): ConfigLoader {
    if (!ConfigLoader.instance) {
      ConfigLoader.instance = new ConfigLoader();
    }
    return ConfigLoader.instance;
  }

  private loadConfig(): void {
    const configPath = path.join(process.cwd(), 'config.json');
    
    if (!fs.existsSync(configPath)) {
      throw new Error(`Configuration file not found at ${configPath}`);
    }

    try {
      const configData = fs.readFileSync(configPath, 'utf-8');
      this.config = JSON.parse(configData);
      this.validateConfig();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to load configuration: ${errorMessage}`);
    }
  }

  private validateConfig(): void {
    if (!this.config.server?.port || !this.config.scanner?.projectPath) {
      throw new Error('Invalid configuration: server.port and scanner.projectPath are required');
    }

    // Resolve relative paths
    if (!path.isAbsolute(this.config.scanner.projectPath)) {
      this.config.scanner.projectPath = path.resolve(process.cwd(), this.config.scanner.projectPath);
    }

    // Check if project path exists
    if (!fs.existsSync(this.config.scanner.projectPath)) {
      throw new Error(`Project path does not exist: ${this.config.scanner.projectPath}`);
    }
  }

  public getConfig(): AppConfig {
    return this.config;
  }

  public getServerConfig(): ServerConfig {
    return this.config.server;
  }

  public getScannerConfig(): ScannerConfig {
    return this.config.scanner;
  }

  public getOutputConfig(): OutputConfig {
    return this.config.output;
  }

  public getVisualizationConfig(): VisualizationConfig {
    return this.config.visualization;
  }

  public reloadConfig(): void {
    this.loadConfig();
  }
}