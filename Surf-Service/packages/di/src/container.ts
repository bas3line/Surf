/**
 * DI Container Implementation
 * A simple yet powerful IoC container for dependency injection
 */

import {
  type IContainer,
  type ServiceIdentifier,
  type ServiceFactory,
  type ServiceRegistration,
  ServiceScope,
  isDisposable,
} from "./types";

/**
 * Container implementation
 */
export class Container implements IContainer {
  private static instance: Container | null = null;
  private services = new Map<ServiceIdentifier, ServiceRegistration>();
  private scopedInstances = new Map<ServiceIdentifier, unknown>();
  private parent: Container | null = null;
  private children: Set<Container> = new Set();
  private disposed = false;

  /**
   * Private constructor for singleton pattern
   */
  private constructor(parent?: Container) {
    this.parent = parent || null;
    if (parent) {
      parent.children.add(this);
    }
  }

  /**
   * Get the singleton container instance
   */
  static getInstance(): Container {
    if (!Container.instance) {
      Container.instance = new Container();
    }
    return Container.instance;
  }

  /**
   * Reset the container (useful for testing)
   */
  static reset(): void {
    if (Container.instance) {
      Container.instance.dispose().catch(() => {
        // Ignore disposal errors during reset
      });
    }
    Container.instance = null;
  }

  /**
   * Register a service factory
   */
  register<T>(
    token: ServiceIdentifier<T>,
    factory: ServiceFactory<T>,
    scope: ServiceScope = ServiceScope.SINGLETON
  ): void {
    this.ensureNotDisposed();

    if (this.services.has(token)) {
      // Allow re-registration (override)
      const existing = this.services.get(token);
      if (existing?.instance && isDisposable(existing.instance)) {
        // Dispose old instance if it's disposable
        Promise.resolve(existing.instance.dispose()).catch(() => {
          // Ignore disposal errors
        });
      }
    }

    this.services.set(token, {
      factory,
      scope,
      instance: undefined,
      resolving: false,
    });
  }

  /**
   * Register a singleton instance directly
   */
  registerInstance<T>(token: ServiceIdentifier<T>, instance: T): void {
    this.ensureNotDisposed();

    this.services.set(token, {
      factory: () => instance,
      scope: ServiceScope.SINGLETON,
      instance,
      resolving: false,
    });
  }

  /**
   * Register a class constructor
   * Note: For classes with dependencies, prefer using a factory function
   */
  registerClass<T>(
    token: ServiceIdentifier<T>,
    constructor: new (...args: unknown[]) => T,
    scope: ServiceScope = ServiceScope.SINGLETON
  ): void {
    this.ensureNotDisposed();

    this.register(
      token,
      () => new constructor(),
      scope
    );
  }

  /**
   * Resolve a service
   */
  resolve<T>(token: ServiceIdentifier<T>): T {
    this.ensureNotDisposed();

    const registration = this.getRegistration<T>(token);

    if (!registration) {
      throw new Error(
        `Service not registered: ${String(token)}. ` +
        `Make sure to register the service before resolving it.`
      );
    }

    return this.resolveRegistration(token, registration);
  }

  /**
   * Try to resolve a service (returns undefined if not found)
   */
  tryResolve<T>(token: ServiceIdentifier<T>): T | undefined {
    this.ensureNotDisposed();

    try {
      const registration = this.getRegistration<T>(token);
      if (!registration) {
        return undefined;
      }
      return this.resolveRegistration(token, registration);
    } catch {
      return undefined;
    }
  }

  /**
   * Check if a service is registered
   */
  has(token: ServiceIdentifier): boolean {
    return this.getRegistration(token) !== undefined;
  }

  /**
   * Create a child scope
   */
  createScope(): Container {
    this.ensureNotDisposed();
    return new Container(this);
  }

  /**
   * Dispose of all services
   */
  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }

    this.disposed = true;

    // Dispose children first
    for (const child of this.children) {
      await child.dispose();
    }
    this.children.clear();

    // Dispose scoped instances
    for (const instance of this.scopedInstances.values()) {
      if (isDisposable(instance)) {
        await Promise.resolve(instance.dispose());
      }
    }
    this.scopedInstances.clear();

    // Dispose singleton instances (only for root container)
    if (!this.parent) {
      for (const registration of this.services.values()) {
        if (registration.instance && isDisposable(registration.instance)) {
          await Promise.resolve(registration.instance.dispose());
        }
      }
      this.services.clear();
    }

    // Remove from parent
    if (this.parent) {
      this.parent.children.delete(this);
      this.parent = null;
    }
  }

  /**
   * Get registration from this container or parent
   */
  private getRegistration<T>(
    token: ServiceIdentifier<T>
  ): ServiceRegistration<T> | undefined {
    const registration = this.services.get(token) as ServiceRegistration<T> | undefined;

    if (registration) {
      return registration;
    }

    // Check parent container
    if (this.parent) {
      return this.parent.getRegistration(token);
    }

    return undefined;
  }

  /**
   * Resolve a registration based on its scope
   */
  private resolveRegistration<T>(
    token: ServiceIdentifier<T>,
    registration: ServiceRegistration<T>
  ): T {
    // Check for circular dependency
    if (registration.resolving) {
      throw new Error(
        `Circular dependency detected while resolving: ${String(token)}`
      );
    }

    switch (registration.scope) {
      case ServiceScope.SINGLETON:
        return this.resolveSingleton(token, registration);

      case ServiceScope.SCOPED:
        return this.resolveScoped(token, registration);

      case ServiceScope.TRANSIENT:
        return this.resolveTransient(registration);

      default:
        throw new Error(`Unknown scope: ${registration.scope}`);
    }
  }

  /**
   * Resolve a singleton (shared across all scopes)
   */
  private resolveSingleton<T>(
    token: ServiceIdentifier<T>,
    registration: ServiceRegistration<T>
  ): T {
    // Return cached instance if available
    if (registration.instance !== undefined) {
      return registration.instance;
    }

    // If we're a child container, delegate to root
    if (this.parent) {
      return this.parent.resolve(token);
    }

    // Create new instance
    registration.resolving = true;
    try {
      const instance = registration.factory(this);
      registration.instance = instance;
      return instance;
    } finally {
      registration.resolving = false;
    }
  }

  /**
   * Resolve a scoped instance (one per scope)
   */
  private resolveScoped<T>(
    token: ServiceIdentifier<T>,
    registration: ServiceRegistration<T>
  ): T {
    // Check if already resolved in this scope
    if (this.scopedInstances.has(token)) {
      return this.scopedInstances.get(token) as T;
    }

    // Create new instance for this scope
    registration.resolving = true;
    try {
      const instance = registration.factory(this);
      this.scopedInstances.set(token, instance);
      return instance;
    } finally {
      registration.resolving = false;
    }
  }

  /**
   * Resolve a transient instance (new each time)
   */
  private resolveTransient<T>(registration: ServiceRegistration<T>): T {
    registration.resolving = true;
    try {
      return registration.factory(this);
    } finally {
      registration.resolving = false;
    }
  }

  /**
   * Ensure container is not disposed
   */
  private ensureNotDisposed(): void {
    if (this.disposed) {
      throw new Error("Cannot use a disposed container");
    }
  }
}

/**
 * Get the global container instance
 */
export function getContainer(): Container {
  return Container.getInstance();
}

/**
 * Reset the global container (for testing)
 */
export function resetContainer(): void {
  Container.reset();
}
