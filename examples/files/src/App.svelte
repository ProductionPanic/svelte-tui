<script lang="ts">
	import { readdir, rename, rm, rmdir, stat } from 'node:fs/promises';
	import { homedir } from 'node:os';
	import path from 'node:path';
	import { Box, KeyHelp, List, Text, TextInput, Viewport, exec, exit, useKeys, type KeyEvent } from 'svelte-tui';

	type Entry = { name: string; dir: boolean };
	type Prompt = { kind: 'rename'; entry: Entry } | { kind: 'delete'; entry: Entry };

	let cwd = $state(process.cwd());
	let entries = $state<Entry[]>([]);
	let selected = $state(0);
	let showHidden = $state(false);
	let prompt = $state<Prompt | null>(null);
	let message = $state('');
	let listFocused = $state(false);
	let previewFocused = $state(false);
	let previewTop = $state(0);
	let version = $state(0); // bumped to re-read the preview after edits

	let shown = $derived(entries.filter((e) => showHidden || e.name === '..' || !e.name.startsWith('.')));
	let current = $derived(shown[selected]);
	let currentPath = $derived(current ? path.join(cwd, current.name) : null);
	let prettyCwd = $derived(cwd.startsWith(homedir()) ? '~' + cwd.slice(homedir().length) : cwd);

	async function load(dir: string, select?: string) {
		try {
			const dirents = await readdir(dir, { withFileTypes: true });
			const list = await Promise.all(
				dirents.map(async (d) => ({
					name: d.name,
					// Follow symlinks so linked folders can be opened too.
					dir: d.isDirectory() || (d.isSymbolicLink() && (await stat(path.join(dir, d.name)).catch(() => null))?.isDirectory() === true)
				}))
			);
			list.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
			if (dir !== path.parse(dir).root) list.unshift({ name: '..', dir: true });

			cwd = dir;
			entries = list;
			const visible = list.filter((e) => showHidden || e.name === '..' || !e.name.startsWith('.'));
			selected = Math.max(0, visible.findIndex((e) => e.name === select));
			message = '';
		} catch (err) {
			message = (err as Error).message;
		}
	}
	load(process.cwd());

	// ---------------------------------------------------------------- preview

	type Preview = { lines: string[]; note: string };
	let preview = $state<Preview>({ lines: [], note: '' });

	$effect(() => {
		const p = currentPath;
		const entry = current;
		version;
		previewTop = 0;
		if (!p || !entry) return void (preview = { lines: [], note: '' });

		let cancelled = false;
		read(p, entry).then((r) => !cancelled && (preview = r));
		return () => (cancelled = true);
	});

	async function read(p: string, entry: Entry): Promise<Preview> {
		try {
			if (entry.dir) {
				const names = (await readdir(p, { withFileTypes: true }))
					.map((d) => (d.isDirectory() ? d.name + '/' : d.name))
					.sort((a, b) => a.localeCompare(b));
				return { lines: names, note: `${names.length} items` };
			}
			const file = Bun.file(p);
			const bytes = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
			if (bytes.includes(0)) return { lines: [], note: `binary · ${size(file.size)}` };
			const lines = new TextDecoder().decode(bytes).replaceAll('\r', '').split('\n').slice(0, 2000);
			return { lines, note: size(file.size) };
		} catch (err) {
			return { lines: [], note: (err as Error).message };
		}
	}

	function size(n: number) {
		const units = ['B', 'KB', 'MB', 'GB'];
		let i = 0;
		while (n >= 1024 && i < units.length - 1) (n /= 1024), i++;
		return `${i ? n.toFixed(1) : n} ${units[i]}`;
	}

	// ---------------------------------------------------------------- actions

	function open(entry: Entry) {
		if (entry.name === '..') return up();
		if (entry.dir) return load(path.join(cwd, entry.name));
		edit(entry);
	}

	function up() {
		const parent = path.dirname(cwd);
		if (parent !== cwd) load(parent, path.basename(cwd));
	}

	async function edit(entry: Entry) {
		const editor = (process.env.EDITOR || 'vi').split(' ');
		const code = await exec([...editor, path.join(cwd, entry.name)], { cwd });
		message = code === 0 ? '' : `${editor[0]} exited with ${code}`;
		version++;
		await load(cwd, entry.name);
	}

	async function doRename(entry: Entry, to: string) {
		prompt = null;
		to = to.trim();
		if (!to || to === entry.name) return;
		try {
			await rename(path.join(cwd, entry.name), path.join(cwd, to));
			await load(cwd, to);
			message = `Renamed to ${to}`;
		} catch (err) {
			message = (err as Error).message;
		}
	}

	async function doDelete(entry: Entry) {
		prompt = null;
		try {
			// Folders only when empty: a demo shouldn't be able to wipe a tree with one key.
			if (entry.dir) await rmdir(path.join(cwd, entry.name));
			else await rm(path.join(cwd, entry.name));
			const next = shown[selected + 1] ?? shown[selected - 1];
			await load(cwd, next?.name);
			message = `Deleted ${entry.name}`;
		} catch (err) {
			message = (err as Error & { code?: string }).code === 'ENOTEMPTY' ? 'Only empty folders can be deleted' : (err as Error).message;
		}
	}

	function listKeys(e: KeyEvent) {
		const entry = current;
		switch (e.key) {
			case 'ArrowRight': case 'l': if (entry?.dir) open(entry); break;
			case 'ArrowLeft': case 'h': case 'Backspace': up(); break;
			case 'e': if (entry && !entry.dir) edit(entry); break;
			case 'r': if (entry && entry.name !== '..') prompt = { kind: 'rename', entry }; break;
			case 'd': if (entry && entry.name !== '..') prompt = { kind: 'delete', entry }; break;
			case '.':
				showHidden = !showHidden;
				load(cwd, entry?.name);
				break;
			default: return;
		}
		e.stopPropagation();
	}

	function confirmKeys(e: KeyEvent, entry: Entry) {
		e.stopPropagation();
		if (e.key === 'y') doDelete(entry);
		else prompt = null;
	}

	useKeys(
		(e) => {
			if (e.key === 'q') exit();
		},
		{ help: [{ key: 'tab', label: 'switch panel' }, { key: 'q', label: 'quit' }] }
	);
</script>

<Box paddingX={1}>
	<Box direction="row" justify="between" gap={2}>
		<Text bold color="magenta" wrap="none">{prettyCwd}</Text>
		<Text dim wrap="none">{message}</Text>
	</Box>

	<Box direction="row" grow={1} gap={1}>
		<List
			width="40%"
			border="round"
			borderColor={listFocused ? 'cyan' : 'gray'}
			title="Files"
			items={shown}
			bind:selected
			label={(e) => e.name}
			onselect={open}
			onkeydown={listKeys}
			help={[
				{ key: 'enter', label: 'open' },
				{ key: '←', label: 'up' },
				{ key: 'e', label: 'edit' },
				{ key: 'r', label: 'rename' },
				{ key: 'd', label: 'delete' },
				{ key: '.', label: showHidden ? 'hide dotfiles' : 'show dotfiles' }
			]}
			onfocus={() => (listFocused = true)}
			onblur={() => (listFocused = false)}
		>
			{#snippet row(entry, { active, focused })}
				<Text wrap="none" bold={active} color={active && focused ? 'cyan' : entry.dir ? 'blue' : undefined}>
					{active ? '›' : ' '} {entry.dir ? '▸' : ' '} {entry.name}{entry.dir && entry.name !== '..' ? '/' : ''}
				</Text>
			{/snippet}
		</List>

		<Viewport
			grow={1}
			border="round"
			borderColor={previewFocused ? 'cyan' : 'gray'}
			title={current ? `${current.name} · ${preview.note}` : 'Preview'}
			paddingX={1}
			bind:scrollTop={previewTop}
			onfocus={() => (previewFocused = true)}
			onblur={() => (previewFocused = false)}
		>
			{#each preview.lines as line}
				<Text color={current?.dir ? 'blue' : undefined}>{line}</Text>
			{/each}
		</Viewport>
	</Box>

	{#if prompt?.kind === 'rename'}
		{@const entry = prompt.entry}
		<Box
			direction="row"
			border="round"
			borderColor="yellow"
			paddingX={1}
			help={[{ key: 'esc', label: 'cancel' }]}
			onkeydown={(e) => e.key === 'Escape' && (prompt = null)}
		>
			<Text color="yellow" marginRight={1}>Rename to</Text>
			<TextInput
				autofocus
				grow={1}
				value={entry.name}
				onsubmit={(to) => doRename(entry, to)}
				help={[{ key: 'enter', label: 'rename' }]}
			/>
		</Box>
	{:else if prompt?.kind === 'delete'}
		{@const entry = prompt.entry}
		<Box
			focusable
			autofocus
			direction="row"
			border="round"
			borderColor="red"
			paddingX={1}
			help={[{ key: 'y', label: 'delete' }, { key: 'n', label: 'cancel' }]}
			onkeydown={(e) => confirmKeys(e, entry)}
		>
			<Text>Delete <Text bold>{entry.name}</Text>? <Text dim>y / n</Text></Text>
		</Box>
	{/if}

	<KeyHelp />
</Box>
