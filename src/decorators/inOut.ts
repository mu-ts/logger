import { Logger, LoggerConfig, LoggerService, LogLevelString } from '../index';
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
 * Adds input and output statements for a function when it is executed. Uses
 * either the logger provided, or uses a logger under the name provided.
 *
 * For logging statements, this decorator will look for a 'logger' object
 * on the containing class of the function this decorator is associated to. If
 * one is found, it is used, otherwise a logger is created under the name
 * of the parent.
 *
 * Entry and exit lines carry metadata only (`func`, `clazz`, `msg`, `argCount`).
 * Argument and result values are never logged.
 *
 * @deprecated Removed from the recommended surface in 4.0. Planned removal in 5.0.
 * Use sparse INFO or metrics instead. Entry and exit ceremony is an antipattern
 * on integration paths.
 *
 * @param config of this inOut logging statement.
 */
export function inOut(config?: { atLevel?: LogLevelString }) {
  warnDeprecatedOnce(
    'inOut',
    '@mu-ts/logger: @inOut is deprecated in 4.0 and planned for removal in 5.0. Use sparse INFO or metrics.',
  );
  return (target: object, propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    const parent: string = target.constructor.name;
    const atLevel: LogLevelString = (config ? config.atLevel : undefined) || 'debug';
    const logConfig: LoggerConfig = { name: `${parent}.inOut` };
    const decoratorLogger: Logger = LoggerService.named(logConfig);
    const method = descriptor.value as (...args: unknown[]) => unknown;

    descriptor.value = function (...args: unknown[]) {
      decoratorLogger.log(atLevel, {
        func: `${String(propertyKey)}()`,
        clazz: parent,
        msg: 'inOut -->',
        argCount: args.length,
      });

      const result: unknown = method.apply(this, args);

      if (isThenable(result)) {
        decoratorLogger.log(atLevel, {
          func: `${String(propertyKey)}()`,
          clazz: parent,
          msg: 'inOut -- promisified function',
        });

        const pending: Promise<unknown> = Promise.resolve(result);
        const newPromise: Promise<unknown> = new Promise((resolve, reject) => {
          pending.then((resolvedValue: unknown) => {
            decoratorLogger.log(atLevel, {
              func: `${String(propertyKey)}()`,
              clazz: parent,
              msg: 'inOut <--',
              settled: true,
            });
            resolve(resolvedValue);
          })
            .catch(reject);
        });

        return newPromise;
      }
      decoratorLogger.log(atLevel, {
        func: `${String(propertyKey)}()`,
        clazz: parent,
        msg: 'inOut <--',
        settled: true,
      });
      return result;
    };

    return descriptor;
  };
}
