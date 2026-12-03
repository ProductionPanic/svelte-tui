// Run a svelte-tui app straight from source, no build step:
//
//   bun --conditions=browser --preload svelte-tui/preload src/main.ts
//
// (`svelte-tui dev src/main.ts` runs exactly that.)

import { plugin } from 'bun';
import { sveltePlugin } from './plugin';

plugin(sveltePlugin({ dev: false }));
