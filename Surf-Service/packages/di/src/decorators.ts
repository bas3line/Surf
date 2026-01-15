/**
 * DI Decorators
 * TypeScript decorators for dependency injection
 *
 * Note: These decorators require "experimentalDecorators": true in tsconfig.json
 * and the reflect-metadata package to be installed and imported.
 * They are provided as convenience but the container can be used without them.
 *
 * To use decorators, add to your entry file:
 * import "reflect-metadata";
 */

import type { ServiceIdentifier } from "./types";
import { ServiceScope } from "./types";
import { getContainer } from "./container";

/**
 * Metadata storage for injection (fallback when reflect-metadata is not available)
 */
const injectionMetadataMap = new WeakMap<object, InjectionMetadata[]>();
const injectableConfigMap = new WeakMap<object, InjectableConfig>();

/**
 * Injectable configuration
 */
interface InjectableConfig {
  token?: ServiceIdentifier;
  scope?: ServiceScope;
}

/**
 * Dependency injection metadata
 */
interface InjectionMetadata {
  token: ServiceIdentifier;
  parameterIndex: number;
}

/**
 * Mark a class as injectable (can be registered in the container)
 *
 * @example
 * ```typescript
 * @Injectable({ scope: ServiceScope.SINGLETON })
 * class MyService {
 *   constructor(
 *     @Inject(TOKENS.Database) private db: Database,
 *     @Inject(TOKENS.Logger) private logger: Logger
 *   ) {}
 * }
 * ```
 */
export function Injectable(config: InjectableConfig = {}) {
  return function <T extends new (...args: unknown[]) => unknown>(
    target: T
  ): T {
    injectableConfigMap.set(target, config);
    return target;
  };
}

/**
 * Mark a constructor parameter for injection
 *
 * @example
 * ```typescript
 * class MyService {
 *   constructor(@Inject(TOKENS.Database) private db: Database) {}
 * }
 * ```
 */
export function Inject(token: ServiceIdentifier) {
  return function (
    target: object,
    _propertyKey: string | symbol | undefined,
    parameterIndex: number
  ): void {
    const existingInjections = injectionMetadataMap.get(target) || [];
    existingInjections.push({ token, parameterIndex });
    injectionMetadataMap.set(target, existingInjections);
  };
}

/**
 * Mark a class as a singleton (shorthand for @Injectable with singleton scope)
 *
 * @example
 * ```typescript
 * @Singleton()
 * class MyService {}
 * ```
 */
export function Singleton() {
  return Injectable({ scope: ServiceScope.SINGLETON });
}

/**
 * Mark a class as transient (new instance each time)
 *
 * @example
 * ```typescript
 * @Transient()
 * class MyService {}
 * ```
 */
export function Transient() {
  return Injectable({ scope: ServiceScope.TRANSIENT });
}

/**
 * Mark a class as scoped (one instance per scope)
 *
 * @example
 * ```typescript
 * @Scoped()
 * class MyService {}
 * ```
 */
export function Scoped() {
  return Injectable({ scope: ServiceScope.SCOPED });
}

/**
 * Auto-register a class in the container
 * This decorator registers the class immediately when it's loaded
 *
 * @example
 * ```typescript
 * @AutoRegister(TOKENS.MyService)
 * class MyService {}
 * ```
 */
export function AutoRegister(
  token: ServiceIdentifier,
  scope: ServiceScope = ServiceScope.SINGLETON
) {
  return function <T extends new (...args: unknown[]) => unknown>(
    target: T
  ): T {
    const container = getContainer();
    container.registerClass(token, target, scope);
    return target;
  };
}

/**
 * Get injection metadata for a class
 */
export function getInjectionMetadata(
  target: object
): InjectionMetadata[] | undefined {
  return injectionMetadataMap.get(target);
}

/**
 * Get injectable configuration for a class
 */
export function getInjectableConfig(
  target: object
): InjectableConfig | undefined {
  return injectableConfigMap.get(target);
}

/**
 * Create an instance of a class with dependency injection
 * This resolves all @Inject decorated parameters from the container
 *
 * @example
 * ```typescript
 * const service = createInstance(MyService);
 * ```
 */
export function createInstance<T>(
  target: new (...args: unknown[]) => T
): T {
  const container = getContainer();
  const injections = getInjectionMetadata(target) || [];

  // Sort by parameter index
  const sortedInjections = [...injections].sort(
    (a, b) => a.parameterIndex - b.parameterIndex
  );

  // Resolve dependencies
  const args = sortedInjections.map((injection) =>
    container.resolve(injection.token)
  );

  return new target(...args);
}
