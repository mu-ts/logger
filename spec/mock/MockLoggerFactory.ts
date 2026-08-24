import { MockLogger } from './MockLogger';
import { Logger, LoggerConfig, LoggerFactory } from '../../src';

export class MockLoggerFactory implements LoggerFactory {
  private logger: Logger;

  public newLogger(options: LoggerConfig): Logger {
    if (!this.logger) this.logger = new MockLogger(options, this);
    return this.logger;
  }

  getLogger(): Logger {
    return this.logger;
  }
}
