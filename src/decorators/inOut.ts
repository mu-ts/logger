import { Logger, LoggerConfig, LoggerService, LogLevelString } from '../index';

/**
 * Describes a value by its type only, so that call tracing never writes the
 * value itself (which may be a password, token, or other secret) to the log.
 *
 * @param value to describe.
 */
function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'Array';
  if (typeof value === 'object') {
    try {
      const name: unknown = Object.getPrototypeOf(value)?.constructor?.name;
      return typeof name === 'string' && name ? name : 'object';
    } catch {
      return 'object';
    }
  }
  return typeof value;
}

/**
 * Adds input and output statements for a function when it is executed, at 'trace' unless
 * another level is configured. Only the number and types of the arguments, and the type
 * of the return value, are logged; the values themselves are never written.
 *
 * Statements are written to a logger named `${ClassName}.inOut`.
 *
 * @param config of this inOut logging statement.
 */
export function inOut(config?: { atLevel?: LogLevelString }) {
  return (target: any, propertyKey: string | symbol, descriptor: PropertyDescriptor) => {
    const parent: string = target.constructor.name;
    const atLevel: LogLevelString = (config ? config.atLevel : undefined) || 'trace';
    const logConfig: LoggerConfig = { name: `${parent}.inOut` };
    const decoratorLogger: Logger = LoggerService.named(logConfig);
    const method = descriptor.value;

    descriptor.value = function (...args: any[]) {
      decoratorLogger.log(atLevel, {
        func: `${String(propertyKey)}()`,
        clazz: parent,
        msg: 'inOut -->',
        argCount: args.length,
        argTypes: args.map(describeType),
      });

      const result: unknown = method.apply(this, args);

      if ((typeof result === 'function' || typeof result === 'object') && typeof (result as Promise<unknown>).then === 'function') {
        decoratorLogger.log(atLevel, {
          func: `${String(propertyKey)}()`,
          clazz: parent,
          msg: 'inOut -- promisified function',
          resultType: describeType(result),
        });

        const newPromise: Promise<any> = new Promise((resolve, reject) => {
          (result as Promise<unknown>).then((resolvedValue: any) => {
              decoratorLogger.log(atLevel, {
                func: `${String(propertyKey)}()`,
                clazz: parent,
                msg: 'inOut <--',
                resultType: describeType(resolvedValue),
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
        resultType: describeType(result),
      });
      return result;
    };

    return descriptor;
  };
}
