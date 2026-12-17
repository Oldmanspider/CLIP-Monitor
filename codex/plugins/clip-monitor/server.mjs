import { createMonitor } from './monitor.mjs';
import { serve } from './mcp.mjs';

await serve({ createMonitor, env: process.env, input: process.stdin, output: process.stdout });
