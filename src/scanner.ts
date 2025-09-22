import * as ts from 'typescript';
import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import { 
  Controller, 
  Service, 
  ControllerMethod, 
  ServiceMethod, 
  Parameter, 
  MethodCall 
} from './types';

export class NestJSScanner {
  private program!: ts.Program;
  private checker!: ts.TypeChecker;
  private controllers: Controller[] = [];
  private services: Service[] = [];

  constructor(private sourceDir: string) {
    this.initializeTypeScript();
  }

  private initializeTypeScript() {
    const tsConfigPath = path.join(this.sourceDir, '../tsconfig.json');
    const configFile = ts.readConfigFile(tsConfigPath, ts.sys.readFile);
    const parsedConfig = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      path.dirname(tsConfigPath)
    );

    this.program = ts.createProgram(parsedConfig.fileNames, parsedConfig.options);
    this.checker = this.program.getTypeChecker();
  }

  async scan(): Promise<{ controllers: Controller[], services: Service[] }> {
    const tsFiles = await glob('**/*.ts', { 
      cwd: this.sourceDir,
      absolute: true,
      ignore: ['**/*.spec.ts', '**/*.test.ts', '**/node_modules/**']
    });

    for (const filePath of tsFiles) {
      const sourceFile = this.program.getSourceFile(filePath);
      if (sourceFile) {
        this.analyzeSourceFile(sourceFile);
      }
    }

    return {
      controllers: this.controllers,
      services: this.services
    };
  }

  private analyzeSourceFile(sourceFile: ts.SourceFile) {
    const visit = (node: ts.Node) => {
      if (ts.isClassDeclaration(node)) {
        this.analyzeClass(node, sourceFile);
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
  }

  private analyzeClass(classNode: ts.ClassDeclaration, sourceFile: ts.SourceFile) {
    if (!classNode.name) return;

    const className = classNode.name.getText();
    const decorators = this.getDecorators(classNode);
    const filePath = sourceFile.fileName;

    if (this.isController(decorators)) {
      const controller = this.analyzeController(classNode, sourceFile, decorators);
      this.controllers.push(controller);
    } else if (this.isService(decorators)) {
      const service = this.analyzeService(classNode, sourceFile);
      this.services.push(service);
    }
  }

  private isController(decorators: string[]): boolean {
    return decorators.includes('Controller');
  }

  private isService(decorators: string[]): boolean {
    return decorators.includes('Injectable') || decorators.includes('Service');
  }

  private analyzeController(
    classNode: ts.ClassDeclaration, 
    sourceFile: ts.SourceFile,
    decorators: string[]
  ): Controller {
    const className = classNode.name!.getText();
    const controllerPath = this.extractControllerPath(classNode);
    const methods: ControllerMethod[] = [];

    classNode.members.forEach(member => {
      if (ts.isMethodDeclaration(member) && member.name) {
        const method = this.analyzeControllerMethod(member, sourceFile);
        if (method) {
          methods.push(method);
        }
      }
    });

    return {
      name: className,
      path: controllerPath,
      filePath: sourceFile.fileName,
      methods
    };
  }

  private analyzeService(classNode: ts.ClassDeclaration, sourceFile: ts.SourceFile): Service {
    const className = classNode.name!.getText();
    const methods: ServiceMethod[] = [];
    const dependencies = this.extractDependencies(classNode);

    classNode.members.forEach(member => {
      if (ts.isMethodDeclaration(member) && member.name) {
        const method = this.analyzeServiceMethod(member, sourceFile);
        if (method) {
          methods.push(method);
        }
      }
    });

    return {
      name: className,
      filePath: sourceFile.fileName,
      methods,
      dependencies
    };
  }

  private analyzeControllerMethod(
    method: ts.MethodDeclaration, 
    sourceFile: ts.SourceFile
  ): ControllerMethod | null {
    const methodName = method.name?.getText();
    if (!methodName) return null;

    const decorators = this.getDecorators(method);
    const httpMethod = this.extractHttpMethod(decorators);
    const routePath = this.extractRoutePath(decorators);
    
    if (!httpMethod) return null; // Not an endpoint method

    const parameters = this.extractParameters(method);
    const returnType = this.extractReturnType(method);
    const calls = this.extractMethodCalls(method, sourceFile);

    return {
      name: methodName,
      httpMethod,
      path: routePath,
      parameters,
      returnType,
      calls
    };
  }

  private analyzeServiceMethod(
    method: ts.MethodDeclaration, 
    sourceFile: ts.SourceFile
  ): ServiceMethod | null {
    const methodName = method.name?.getText();
    if (!methodName) return null;

    const parameters = this.extractParameters(method);
    const returnType = this.extractReturnType(method);
    const calls = this.extractMethodCalls(method, sourceFile);

    return {
      name: methodName,
      parameters,
      returnType,
      calls
    };
  }

  private getDecorators(node: ts.ClassDeclaration | ts.MethodDeclaration): string[] {
    const decorators: string[] = [];
    
    if (node.modifiers) {
      node.modifiers.forEach(modifier => {
        if (ts.isDecorator(modifier) && ts.isCallExpression(modifier.expression)) {
          const decoratorName = modifier.expression.expression.getText();
          decorators.push(decoratorName);
        }
      });
    }

    return decorators;
  }

  private extractControllerPath(classNode: ts.ClassDeclaration): string {
    if (!classNode.modifiers) return '';

    for (const modifier of classNode.modifiers) {
      if (ts.isDecorator(modifier) && ts.isCallExpression(modifier.expression)) {
        const decoratorName = modifier.expression.expression.getText();
        if (decoratorName === 'Controller' && modifier.expression.arguments.length > 0) {
          const arg = modifier.expression.arguments[0];
          if (ts.isStringLiteral(arg)) {
            return arg.text;
          }
        }
      }
    }
    return '';
  }

  private extractHttpMethod(decorators: string[]): string | null {
    const httpMethods = ['Get', 'Post', 'Put', 'Delete', 'Patch', 'Options', 'Head'];
    return httpMethods.find(method => decorators.includes(method))?.toUpperCase() || null;
  }

  private extractRoutePath(decorators: string[]): string {
    // This is a simplified implementation - you'd need to parse decorator arguments
    return '';
  }

  private extractParameters(method: ts.MethodDeclaration): Parameter[] {
    const parameters: Parameter[] = [];

    method.parameters.forEach(param => {
      const name = param.name.getText();
      const type = param.type?.getText() || 'any';
      const decorator = this.getParameterDecorator(param);

      parameters.push({ name, type, decorator });
    });

    return parameters;
  }

  private getParameterDecorator(param: ts.ParameterDeclaration): string | undefined {
    if (param.modifiers) {
      for (const modifier of param.modifiers) {
        if (ts.isDecorator(modifier) && ts.isCallExpression(modifier.expression)) {
          return modifier.expression.expression.getText();
        }
      }
    }
    return undefined;
  }

  private extractReturnType(method: ts.MethodDeclaration): string {
    return method.type?.getText() || 'any';
  }

  private extractMethodCalls(method: ts.MethodDeclaration, sourceFile: ts.SourceFile): MethodCall[] {
    const calls: MethodCall[] = [];

    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node)) {
        const call = this.analyzeCallExpression(node, sourceFile);
        if (call) {
          calls.push(call);
        }
      }
      ts.forEachChild(node, visit);
    };

    if (method.body) {
      visit(method.body);
    }

    return calls;
  }

  private analyzeCallExpression(node: ts.CallExpression, sourceFile: ts.SourceFile): MethodCall | null {
    if (ts.isPropertyAccessExpression(node.expression)) {
      const object = node.expression.expression.getText();
      const methodName = node.expression.name.getText();
      const lineNumber = sourceFile.getLineAndCharacterOfPosition(node.getStart()).line + 1;

      // Try to resolve the actual service class name from common patterns
      let className = this.resolveServiceClassName(object);

      return {
        serviceName: object,
        methodName,
        className,
        filePath: sourceFile.fileName,
        lineNumber
      };
    }
    return null;
  }

  private resolveServiceClassName(objectName: string): string {
    // Handle common dependency injection patterns
    if (objectName.startsWith('this.')) {
      const fieldName = objectName.substring(5); // Remove 'this.'
      
      // Convert field names to likely service class names
      if (fieldName === 'service') return 'AppService';
      if (fieldName === 'userService') return 'UserService';
      if (fieldName === 'postService') return 'PostService';
      if (fieldName === 'authService') return 'AuthService';
      if (fieldName === 'logger') return 'LoggerService';
      if (fieldName === 'mailService') return 'SendgridService';
      if (fieldName === 'jwtService') return 'JwtService';
      if (fieldName === 'reflector') return 'Reflector';
      
      // Generic pattern: convert camelCase service field to PascalCase class name
      if (fieldName.endsWith('Service')) {
        return fieldName.charAt(0).toUpperCase() + fieldName.slice(1);
      }
      
      // Other common patterns
      return fieldName.charAt(0).toUpperCase() + fieldName.slice(1) + 'Service';
    }
    
    return objectName;
  }

  private extractDependencies(classNode: ts.ClassDeclaration): string[] {
    const dependencies: string[] = [];

    // Look for constructor parameters (dependency injection)
    const constructor = classNode.members.find(member => 
      ts.isConstructorDeclaration(member)
    ) as ts.ConstructorDeclaration | undefined;

    if (constructor) {
      constructor.parameters.forEach(param => {
        if (param.type) {
          const typeName = param.type.getText();
          dependencies.push(typeName);
        }
      });
    }

    return dependencies;
  }
}