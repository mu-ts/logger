import { Logger, LoggerConfig, LoggerService, LogLevelString } from '../index';
import { warnDeprecatedOnce } from './deprecation';

/**
 * Adds input and output 'debug' statements for a function when it is executed. Uses
 * either the logger provided, or uses a logger under the name provided.
 *
 * For logging statements, this decorator will look for a 'logger' object
 * on the containing class of the function this decorator is associated to. If
 * one is found, it is used, otherwise a logger is created under the name
 * of the parent.
 *
 * @deprecated Removed from the recommended surface in 4.0. Use sparse INFO or metrics
 * instead. Logging method arguments and results is a PCI risk.
 *
 * @param config of this inOut logging statement.
 */
export function inOut(config?: { atLevel?: LogLevelString }) {
  warnDeprecatedOnce(
    'inOut',
    '@mu-ts/logger: @inOut is deprecated in 4.0. Use sparse INFO or metrics. Logging args and results is a PCI risk.',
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
        args,
      });

      const result: unknown = method.apply(this, args);

      if ((typeof result === 'function' || typeof result === 'object') && typeof (result as Promise<unknown>).then === 'function') {
        decoratorLogger.log(atLevel, {
          func: `${String(propertyKey)}()`,
          clazz: parent,
          msg: 'inOut -- promisified function',
          result,
        });

        const newPromise: Promise<unknown> = new Promise((resolve, reject) => {
          (result as Promise<unknown>).then((resolvedValue: unknown) => {
            decoratorLogger.log(atLevel, {
              func: `${String(propertyKey)}()`,
              clazz: parent,
              msg: 'inOut <--',
              result: resolvedValue,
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
        result,
      });
      return result;
    };

    return descriptor;
  };
}
