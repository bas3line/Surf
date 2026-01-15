/**
 * DI Container Types
 * Type definitions for the dependency injection system
 */

/**
 * Service identifier - can be a symbol or string
 */
export type ServiceIdentifier<T = unknown> = symbol | string;

/**
 * Service factory function
 */
export type ServiceFactory<T> = (container: IContainer) => T;

/**
 * Service scope
 */
export enum ServiceScope {
  /** Single instance shared across all requests */
  SINGLETON = "singleton",
  /** New instance for each resolution */
  TRANSIENT = "transient",
  /** Single instance per request/scope */
  SCOPED = "scoped",
}

/**
 * Service registration options
 */
export interface ServiceRegistration<T = unknown> {
  /** The factory function to create the service */
  factory: ServiceFactory<T>;
  /** Service scope */
  scope: ServiceScope;
  /** Cached instance (for singletons) */
  instance?: T;
  /** Whether this service has been resolved (for circular dependency detection) */
  resolving?: boolean;
}

/**
 * Container interface
 */
export interface IContainer {
  /**
   * Register a service factory
   */
  register<T>(
    token: ServiceIdentifier<T>,
    factory: ServiceFactory<T>,
    scope?: ServiceScope
  ): void;

  /**
   * Register a singleton instance
   */
  registerInstance<T>(token: ServiceIdentifier<T>, instance: T): void;

  /**
   * Register a class (auto-injects dependencies)
   */
  registerClass<T>(
    token: ServiceIdentifier<T>,
    constructor: new (...args: unknown[]) => T,
    scope?: ServiceScope
  ): void;

  /**
   * Resolve a service
   */
  resolve<T>(token: ServiceIdentifier<T>): T;

  /**
   * Try to resolve a service (returns undefined if not found)
   */
  tryResolve<T>(token: ServiceIdentifier<T>): T | undefined;

  /**
   * Check if a service is registered
   */
  has(token: ServiceIdentifier): boolean;

  /**
   * Create a child scope
   */
  createScope(): IContainer;

  /**
   * Dispose of all services (call dispose methods if they exist)
   */
  dispose(): Promise<void>;
}

/**
 * Disposable interface for services that need cleanup
 */
export interface Disposable {
  dispose(): void | Promise<void>;
}

/**
 * Check if an object is disposable
 */
export function isDisposable(obj: unknown): obj is Disposable {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "dispose" in obj &&
    typeof (obj as Disposable).dispose === "function"
  );
}
