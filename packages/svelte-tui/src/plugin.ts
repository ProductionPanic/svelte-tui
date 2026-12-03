// Bun plugin that compiles Svelte for the terminal: every .svelte file (yours and svelte-tui's own
// components) is compiled against svelte-tui's custom renderer instead of the DOM.
//
//   import { sveltePlugin } from 'svelte-tui/plugin';
//   await Bun.build({ entrypoints: ['src/main.ts'], target: 'bun', conditions: ['browser'], plugins: [sveltePlugin()] });
//
// Or use build() below, or the `svelte-tui build` command, which set the rest up for you.

import type { BunPlugin } from 'bun';
import path from 'node:path';
import { compile, compileModule } from 'svelte/compiler';

export type SveltePluginOptions = {
	/** Svelte dev mode: extra runtime checks and warnings. Default false. */
	dev?: boolean;
};

export function sveltePlugin(options: SveltePluginOptions = {}): BunPlugin {
	return {
		name: 'svelte-tui',
		setup(build) {
			build.onLoad({ filter: /\.svelte$/ }, async ({ path: file }) => {
				const { js, warnings } = compile(await Bun.file(file).text(), {
					filename: file,
					generate: 'client',
					dev: options.dev ?? false,
					experimental: { customRenderer: 'svelte-tui/renderer' }
				});
				for (const w of warnings) console.warn(`${path.relative(process.cwd(), file)}: ${w.message}`);
				return { contents: js.code, loader: 'js' };
			});

			// .svelte.ts / .svelte.js modules can use runes ($state, $derived…), e.g. for shared state.
			build.onLoad({ filter: /\.svelte\.(ts|js)$/ }, async ({ path: file }) => {
				let source = await Bun.file(file).text();
				if (file.endsWith('.ts')) source = new Bun.Transpiler({ loader: 'ts' }).transformSync(source);
				const { js } = compileModule(source, { filename: file, generate: 'client', dev: options.dev ?? false });
				return { contents: js.code, loader: 'js' };
			});
		}
	};
}

export type BuildOptions = {
	/** Entry file, e.g. 'src/main.ts'. */
	entry: string;
	/** Build a standalone executable at `outfile` instead of a JS bundle. */
	compile?: boolean;
	/** Where the executable goes (with `compile`). Default: the entry's name, in `dist/`. */
	outfile?: string;
	/** Where the JS bundle goes (without `compile`). Default 'dist'. */
	outdir?: string;
	/** Cross-compile, e.g. 'bun-linux-x64', 'bun-windows-x64', 'bun-darwin-arm64'. */
	target?: string;
	minify?: boolean;
	dev?: boolean;
};

/** Bundle a svelte-tui app, or compile it to a single executable. */
export async function build(options: BuildOptions) {
	const outfile = options.outfile ?? path.join('dist', path.basename(options.entry).replace(/\.[jt]s$/, ''));
	const result = await Bun.build({
		entrypoints: [options.entry],
		target: 'bun',
		// `browser` selects Svelte's client runtime rather than its server renderer.
		conditions: ['browser', options.dev ? 'development' : 'production'],
		plugins: [sveltePlugin({ dev: options.dev })],
		minify: options.minify ?? options.compile ?? false,
		...(options.compile
			? { compile: { outfile, ...(options.target ? { target: options.target as any } : {}) } }
			: { outdir: options.outdir ?? 'dist' })
	});
	if (!result.success) {
		throw new AggregateError(result.logs, `Build failed:\n${result.logs.map(String).join('\n')}`);
	}
	return result.outputs.map((o) => o.path);
}
