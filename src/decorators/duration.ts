import { Logger, LoggerConfig, LoggerService } from '../index';
import { warnDeprecatedOnce } from './deprecation';

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null
    && value !== undefined
    && (typeof value === 'object' || typeof value === 'function')
    && typeof (value as PromiseLike<unknown>).then === 'function'
  );
}

/**
 * Prints out the amount of time a function takes to execute.
 *
 * In the case a function is async, or returns a Promise, the promise chain is
 * augmented to print out a logging statement, as the value is returned.
 *
 * For logging statements, this decorator will look for a 'logger' object
 * on the containing class of the function this decorator is associated to. If
 * one is found, it is used, otherwise a logger is created under the name
 * of the parent.
 *
 * @deprecated Removed from the recommended surface in 4.0. Planned removal in 5.0.
 * Use `MUTS.metrics()` for timing instead of per-method `console.time`.
 */
export function duration() {
  warnDeprecatedOnce(
    'duration',
    '@mu-ts/logger: @duration is deprecated in 4.0 and planned for removal in 5.0. Use MUTS.metrics() for timing instead.',
  );
  return (target: object, propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    const parent: string = target.constructor.name;
    const logConfig: LoggerConfig = { name: `${parent}.duration` };
    const decoratorLogger: Logger = LoggerService.named(logConfig);
    const method = descriptor.value as (...args: unknown[]) => unknown;

    descriptor.value = function (...args: unknown[]) {
      /* eslint-disable sonarjs/deprecation -- @duration is itself deprecated and wraps start/stop until 5.0 */
      decoratorLogger.start(`${String(propertyKey)}`);
      let result: unknown = method.apply(this, args);

      /**
       * Duck typing to check if the response is a promise. In the case a promise is returned we want
       * to know when the promise value is resolved.
       */
      if (isThenable(result)) {
        result = Promise.resolve(result).then((resolvedValue: unknown) => {
          decoratorLogger.stop(`${String(propertyKey)}`);
          return resolvedValue;
        });
      } else {
        decoratorLogger.stop(`${String(propertyKey)}`);
      }
      /* eslint-enable sonarjs/deprecation */

      return result;
    };
    return descriptor;
  };
}
