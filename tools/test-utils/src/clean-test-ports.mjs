#!/usr/bin/env node
/**
 * Clean up lingering processes on test ports
 *
 * When test servers don't shut down cleanly, they can leave processes listening on ports.
 * This script kills any processes listening on the test server ports before running tests.
 */

import {execSync} from 'child_process';
import {readFileSync} from 'fs';

// Ports used by test servers
const {ports} = JSON.parse(
  readFileSync(new URL('../../../companion.config.json', import.meta.url), 'utf8')
);
const TEST_PORTS = [ports.app];

console.log('Cleaning up test ports...');

for (const port of TEST_PORTS) {
  try {
    // Use lsof to find the process listening on the port
    const output = execSync(`lsof -ti :${port} 2>/dev/null`, {encoding: 'utf8'}).trim();

    if (output) {
      for (const pid of output.split('\n')) {
        console.log(`  Killing process ${pid} on port ${port}`);
        execSync(`kill -9 ${pid} 2>/dev/null`, {stdio: 'ignore'});
      }
    }
  } catch (error) {
    // Port is likely not in use, which is fine
  }
}

// Give processes time to die
await new Promise(resolve => setTimeout(resolve, 500));

console.log('Test ports cleaned up');
