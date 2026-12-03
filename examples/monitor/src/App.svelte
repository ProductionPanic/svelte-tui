<script lang="ts">
	import { $ as sh } from 'bun';
	import { freemem, totalmem } from 'node:os';
	import path from 'node:path';
	import {
		Box,
		KeyHelp,
		ProgressBar,
		Spinner,
		Table,
		Text,
		TextArea,
		exit,
		useKeys,
		type Column,
		type KeyEvent
	} from 'svelte-tui';

	type Proc = { pid: number; cpu: number; mem: number; name: string };

	let procs = $state<Proc[]>([]);
	let selected = $state(0);
	let sortBy = $state<'cpu' | 'mem'>('cpu');
	let memUsed = $state(0);
	let disk = $state({ used: 0, label: '' });
	let notes = $state('');
	let message = $state('');
	let refreshing = $state(false);

	let sorted = $derived([...procs].sort((a, b) => b[sortBy] - a[sortBy]));

	async function refresh() {
		refreshing = true;
		try {
			const out = await sh`ps -Ao pid=,pcpu=,pmem=,comm=`.quiet().text();
			procs = out
				.split('\n')
				.map((line) => line.trim().match(/^(\d+)\s+([\d.]+)\s+([\d.]+)\s+(.*)$/))
				.filter((m) => m !== null)
				.map(([, pid, cpu, mem, comm]) => ({ pid: +pid!, cpu: +cpu!, mem: +mem!, name: path.basename(comm!) }));

			memUsed = 1 - freemem() / totalmem();

			// df -k: 1K-blocks, used, available on the second line.
			const df = (await sh`df -k /`.quiet().text()).split('\n')[1]?.trim().split(/\s+/) ?? [];
			const [used, avail] = [Number(df[2]), Number(df[3])];
			if (used + avail > 0) disk = { used: used / (used + avail), label: `${gb(used * 1024)} of ${gb((used + avail) * 1024)}` };
		} catch (err) {
			message = (err as Error).message;
		} finally {
			refreshing = false;
		}
	}

	const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

	$effect(() => {
		refresh();
		const t = setInterval(refresh, 2000);
		return () => clearInterval(t);
	});

	const heat = (v: number) => (v >= 50 ? 'red' : v >= 10 ? 'yellow' : undefined);

	const columns: Column<Proc>[] = [
		{ title: 'PID', value: (p) => p.pid, align: 'right' },
		{ title: 'CPU %', value: (p) => p.cpu.toFixed(1), align: 'right', color: (p) => heat(p.cpu) },
		{ title: 'MEM %', value: (p) => p.mem.toFixed(1), align: 'right', color: (p) => heat(p.mem * 5) },
		{ title: 'NAME', value: (p) => p.name, grow: 1, maxWidth: 30 }
	];

	function tableKeys(e: KeyEvent) {
		if (e.key === 's') {
			sortBy = sortBy === 'cpu' ? 'mem' : 'cpu';
			selected = 0;
			e.stopPropagation();
		}
	}

	useKeys(
		(e) => {
			if (e.key === 'q') exit();
		},
		{ help: [{ key: 'tab', label: 'next panel' }, { key: 'q', label: 'quit' }] }
	);
</script>

<Box paddingX={1}>
	<Box direction="row" justify="between">
		<Text bold color="magenta">system monitor</Text>
		<Box direction="row" gap={2}>
			<Text dim>{message}</Text>
			{#if refreshing}
				<Spinner label="refreshing" dim />
			{:else}
				<Text dim>{procs.length} processes · every 2s</Text>
			{/if}
		</Box>
	</Box>

	<Box direction="row" grow={1} gap={1}>
		<Table
			grow={2}
			basis={0}
			border="round"
			title="Processes · sorted by {sortBy === 'cpu' ? 'CPU' : 'memory'}"
			{columns}
			rows={sorted}
			bind:selected
			onkeydown={tableKeys}
			help={[{ key: 's', label: `sort by ${sortBy === 'cpu' ? 'memory' : 'CPU'}` }]}
		/>

		<Box grow={1} basis={0} gap={1}>
			<Box border="round" title="Resources" paddingX={1}>
				<Text>Memory</Text>
				<ProgressBar value={memUsed} color={memUsed > 0.85 ? 'red' : 'green'} />
				<Text>Disk <Text dim>{disk.label}</Text></Text>
				<ProgressBar value={disk.used} color={disk.used > 0.9 ? 'red' : 'cyan'} />
			</Box>

			<Box border="round" title="Notes" grow={1} paddingX={1}>
				<TextArea
					grow={1}
					lineNumbers
					bind:value={notes}
					placeholder="Type anything…"
					onsubmit={(v) => (message = `Saved ${v.split('\n').length} lines (not really)`)}
				/>
			</Box>
		</Box>
	</Box>

	<KeyHelp />
</Box>
