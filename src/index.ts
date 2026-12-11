// eslint-disable-next-line sonarjs/deprecation -- still exported for 4.0 migration
import { duration } from './decorators/duration';
// eslint-disable-next-line sonarjs/deprecation -- still exported for 4.0 migration
import { inOut } from './decorators/inOut';
import { CreditCardLoggerFilter } from './filters/CreditCardLoggerFilter';
import { SensitiveNameLoggerFilter } from './filters/SensitiveNameLoggerFilter';
import { SensitiveQueryLoggerFilter } from './filters/SensitiveQueryLoggerFilter';
import { Logger } from './interfaces/Logger';
import { LoggerConfig } from './interfaces/LoggerConfig';
import { LoggerFactory } from './interfaces/LoggerFactory';
import { LoggerFilter, ToRedact } from './interfaces/LoggerFilter';
import { LoggerStatement } from './interfaces/LoggerStatement';
import { LogLevelString } from './interfaces/LogLevelString';
import { LoggerService } from './LoggerService';
import { MUTS } from './MUTS';

export type { LambdaInvokeContext } from './context/lambdaContext';
export type { LogEnvironment, RequestContext, RequestContextInput } from './context/requestContext';
export type { Metrics } from './interfaces/Metrics';
export {
  Logger,
  LoggerConfig,
  LogLevelString,
  LoggerFactory,
  LoggerService,
  MUTS,
  LoggerFilter,
  LoggerStatement,
  ToRedact,
  inOut,
  duration,
  CreditCardLoggerFilter,
  SensitiveNameLoggerFilter,
  SensitiveQueryLoggerFilter,
};
