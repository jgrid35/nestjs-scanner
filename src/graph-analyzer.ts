import {
  Controller,
  Service,
  ControllerMethod,
  ExecutionPath,
  ExecutionStep,
  APIGraph,
  GraphNode,
  GraphEdge,
  MethodCall
} from './types';

export class GraphAnalyzer {
  private controllers: Controller[];
  private services: Service[];

  constructor(controllers: Controller[], services: Service[]) {
    this.controllers = controllers;
    this.services = services;
  }

  buildAPIGraph(): APIGraph {
    const nodes: GraphNode[] = [];
    const edges: GraphEdge[] = [];
    const executionPaths: ExecutionPath[] = [];

    // Create nodes for controllers, services, and endpoints
    this.createControllerNodes(nodes);
    this.createServiceNodes(nodes);
    this.createEndpointNodes(nodes);

    // Create edges between nodes
    this.createEdges(edges);

    // Build execution paths
    this.buildExecutionPaths(executionPaths);

    return {
      nodes,
      edges,
      executionPaths
    };
  }

  private createControllerNodes(nodes: GraphNode[]) {
    this.controllers.forEach(controller => {
      // Controller class node
      nodes.push({
        id: `controller-${controller.name}`,
        label: controller.name,
        type: 'controller',
        className: controller.name,
        filePath: controller.filePath
      });

      // Method nodes for each controller method
      controller.methods.forEach(method => {
        nodes.push({
          id: `method-${controller.name}-${method.name}`,
          label: `${controller.name}\n${method.name}()`,
          type: 'method',
          className: controller.name,
          methodName: method.name,
          filePath: controller.filePath,
          httpMethod: method.httpMethod,
          path: method.path
        });
      });
    });
  }

  private createServiceNodes(nodes: GraphNode[]) {
    this.services.forEach(service => {
      // Service class node
      nodes.push({
        id: `service-${service.name}`,
        label: service.name,
        type: 'service',
        className: service.name,
        filePath: service.filePath
      });

      // Method nodes for each service method
      service.methods.forEach(method => {
        nodes.push({
          id: `method-${service.name}-${method.name}`,
          label: `${service.name}\n${method.name}()`,
          type: 'method',
          className: service.name,
          methodName: method.name,
          filePath: service.filePath
        });
      });
    });
  }

  private createEndpointNodes(nodes: GraphNode[]) {
    this.controllers.forEach(controller => {
      controller.methods.forEach(method => {
        const endpoint = this.buildEndpointPath(controller.path, method.path);
        const sanitizedPath = endpoint.replace(/[^a-zA-Z0-9]/g, '-') || 'root';
        const endpointId = `endpoint-${method.httpMethod}-${sanitizedPath}-${controller.name}-${method.name}`;
        
        nodes.push({
          id: endpointId,
          label: `${method.httpMethod} ${endpoint}\n(${controller.name})`,
          type: 'endpoint',
          httpMethod: method.httpMethod,
          path: endpoint,
          controllerName: controller.name
        });
      });
    });
  }

  private createEdges(edges: GraphEdge[]) {
    // Connect endpoints to controller methods
    this.controllers.forEach(controller => {
      controller.methods.forEach(method => {
        const endpoint = this.buildEndpointPath(controller.path, method.path);
        const sanitizedPath = endpoint.replace(/[^a-zA-Z0-9]/g, '-') || 'root';
        const endpointId = `endpoint-${method.httpMethod}-${sanitizedPath}-${controller.name}-${method.name}`;
        const methodId = `method-${controller.name}-${method.name}`;
        
        edges.push({
          from: endpointId,
          to: methodId,
          label: 'calls'
        });

        // Connect controller methods to service method calls
        method.calls.forEach(call => {
          const serviceMethodId = `method-${call.className}-${call.methodName}`;
          edges.push({
            from: methodId,
            to: serviceMethodId,
            label: 'calls'
          });
        });
      });
    });

    // Connect service methods to other service method calls
    this.services.forEach(service => {
      service.methods.forEach(method => {
        const methodId = `method-${service.name}-${method.name}`;
        
        method.calls.forEach(call => {
          const targetMethodId = `method-${call.className}-${call.methodName}`;
          edges.push({
            from: methodId,
            to: targetMethodId,
            label: 'calls'
          });
        });
      });
    });
  }

  private buildExecutionPaths(executionPaths: ExecutionPath[]) {
    this.controllers.forEach(controller => {
      controller.methods.forEach(method => {
        const endpoint = this.buildEndpointPath(controller.path, method.path);
        const executionPath: ExecutionPath = {
          endpoint,
          httpMethod: method.httpMethod,
          controllerMethod: method.name,
          steps: this.buildExecutionSteps(method.calls, controller.name, method.name)
        };
        
        executionPaths.push(executionPath);
      });
    });
  }

  private buildExecutionSteps(calls: MethodCall[], className: string, methodName: string): ExecutionStep[] {
    const steps: ExecutionStep[] = [];

    // Add the initial controller step
    steps.push({
      type: 'controller',
      className,
      methodName,
      filePath: this.findClassFilePath(className),
      lineNumber: 1, // Would need more detailed analysis for exact line
      calls: []
    });

    // Process each method call recursively
    calls.forEach(call => {
      const step = this.buildExecutionStep(call);
      if (step) {
        steps.push(step);
      }
    });

    return steps;
  }

  private buildExecutionStep(call: MethodCall): ExecutionStep | null {
    const service = this.services.find(s => s.name === call.className);
    if (!service) return null;

    const serviceMethod = service.methods.find(m => m.name === call.methodName);
    if (!serviceMethod) return null;

    const nestedCalls = serviceMethod.calls.map(nestedCall => 
      this.buildExecutionStep(nestedCall)
    ).filter(step => step !== null) as ExecutionStep[];

    return {
      type: 'service',
      className: call.className,
      methodName: call.methodName,
      filePath: call.filePath,
      lineNumber: call.lineNumber,
      calls: nestedCalls
    };
  }

  private buildEndpointPath(controllerPath: string, methodPath: string): string {
    const basePath = controllerPath ? `/${controllerPath}` : '';
    const fullPath = methodPath ? `${basePath}/${methodPath}` : basePath;
    return fullPath.replace(/\/+/g, '/') || '/';
  }

  private findClassFilePath(className: string): string {
    const controller = this.controllers.find(c => c.name === className);
    if (controller) return controller.filePath;

    const service = this.services.find(s => s.name === className);
    if (service) return service.filePath;

    return '';
  }

  // Method to get a simplified view for debugging
  getPathSummary(): string[] {
    const summary: string[] = [];
    
    this.controllers.forEach(controller => {
      controller.methods.forEach(method => {
        const endpoint = this.buildEndpointPath(controller.path, method.path);
        let path = `${method.httpMethod} ${endpoint} → ${controller.name}.${method.name}()`;
        
        if (method.calls.length > 0) {
          const callChain = method.calls.map(call => 
            `${call.className}.${call.methodName}()`
          ).join(' → ');
          path += ` → ${callChain}`;
        }
        
        summary.push(path);
      });
    });

    return summary;
  }
}