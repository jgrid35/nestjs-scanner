export interface ControllerMethod {
  name: string;
  httpMethod: string;
  path: string;
  parameters: Parameter[];
  returnType: string;
  calls: MethodCall[];
}

export interface Parameter {
  name: string;
  type: string;
  decorator?: string;
}

export interface MethodCall {
  serviceName: string;
  methodName: string;
  className: string;
  filePath: string;
  lineNumber: number;
}

export interface Controller {
  name: string;
  path: string;
  filePath: string;
  methods: ControllerMethod[];
}

export interface Service {
  name: string;
  filePath: string;
  methods: ServiceMethod[];
  dependencies: string[];
}

export interface ServiceMethod {
  name: string;
  parameters: Parameter[];
  returnType: string;
  calls: MethodCall[];
}

export interface ExecutionPath {
  endpoint: string;
  httpMethod: string;
  controllerMethod: string;
  steps: ExecutionStep[];
}

export interface ExecutionStep {
  type: 'controller' | 'service' | 'repository' | 'external';
  className: string;
  methodName: string;
  filePath: string;
  lineNumber: number;
  calls: ExecutionStep[];
}

export interface GraphNode {
  id: string;
  label: string;
  type: 'controller' | 'service' | 'method' | 'endpoint';
  className?: string;
  methodName?: string;
  filePath?: string;
  httpMethod?: string;
  path?: string;
  controllerName?: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  label?: string;
}

export interface APIGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  executionPaths: ExecutionPath[];
}