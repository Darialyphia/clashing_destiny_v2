import { consoleLogger } from '../src/utils/logger';

// The engine logs every input and init step, which buries the test results.
// Errors stay: they are the only trace of an engine crash, which the game catches.
consoleLogger.log = () => {};
consoleLogger.warn = () => {};
consoleLogger.debug = () => {};
