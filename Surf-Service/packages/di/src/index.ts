/**
 * DI Package Index
 * Exports all DI container components
 */

// Types
export {
  type ServiceIdentifier,
  type ServiceFactory,
  type ServiceRegistration,
  type IContainer,
  type Disposable,
  ServiceScope,
  isDisposable,
} from "./types";

// Container
export {
  Container,
  getContainer,
  resetContainer,
} from "./container";

// Tokens
export { TOKENS, type TokenType } from "./tokens";

// Decorators (require reflect-metadata and experimentalDecorators)
export {
  Injectable,
  Inject,
  Singleton,
  Transient,
  Scoped,
  AutoRegister,
  getInjectionMetadata,
  getInjectableConfig,
  createInstance,
} from "./decorators";
