#!/usr/bin/env bun
// svelte-tui dev <entry>                Run an app from source
// svelte-tui build <entry> [options]    Bundle it, or compile a single executable

import { parseArgs } from 'node:util';
import { build } from './plugin';

const USAGE = `Usage:
  svelte-tui dev <entry> [-- app args]   Run an app from source
  svelte-tui build <entry> [options]     Bundle an app

Build options:
  --compile          Make a standalone executable
  --outfile <path>   Executable path (with --compile). Default: dist/<entry name>
  --outdir <dir>     Bundle directory (without --compile). Default: dist
  --target <target>  Cross-compile, e.g. bun-linux-x64, bun-windows-x64, bun-darwin-arm64
  --minify           Minify (default with --compile)`;

const [command, ...rest] = process.argv.slice(2);

if (command === 'dev') {
	const [entry, ...appArgs] = rest.filter((a) => a !== '--');
	if (!entry) fail('Missing entry file.');
	const preload = new URL('./preload.ts', import.meta.url).pathname;
	const proc = Bun.spawn([process.execPath, '--conditions=browser', '--preload', preload, entry, ...appArgs], {
		stdio: ['inherit', 'inherit', 'inherit']
	});
	process.exit(await proc.exited);
} else if (command === 'build') {
	const { values, positionals } = parseArgs({
		args: rest,
		allowPositionals: true,
		options: {
			compile: { type: 'boolean' },
			outfile: { type: 'string' },
			outdir: { type: 'string' },
			target: { type: 'string' },
			minify: { type: 'boolean' }
		}
	});
	const entry = positionals[0];
	if (!entry) fail('Missing entry file.');
	try {
		for (const file of await build({ entry, ...values })) console.log(`built ${file}`);
	} catch (err) {
		fail((err as Error).message);
	}
} else {
	console.log(USAGE);
	process.exit(command && command !== 'help' && command !== '--help' ? 1 : 0);
}

function fail(message: string): never {
	console.error(`${message}\n\n${USAGE}`);
	process.exit(1);
}
