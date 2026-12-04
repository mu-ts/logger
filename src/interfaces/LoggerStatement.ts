import { LogLevelString } from '../index';

export interface LoggerStatement {
  name: string;
  at: Date;
  level: LogLevelString;
  fmt?: string;
  clazz?: string;
  func?: string;
  msg?: string;
  err?: Error;
  errs?: Error[];
  data?: Record<string, unknown>;
  _truncated?: boolean;
  awsRequestId?: string;
  correlationId?: string;
  service?: string;
  environment?: string;
  traceId?: string;
}
