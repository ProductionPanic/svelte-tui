<script lang="ts">
	import { Box, Text, exit, useKeys } from 'svelte-tui';
	import Counter from './Counter.svelte';
	import TodoList from './TodoList.svelte';

	let time = $state(new Date());
	$effect(() => {
		const t = setInterval(() => (time = new Date()), 1000);
		return () => clearInterval(t);
	});

	useKeys((e) => {
		if (e.key === 'q') exit();
	});
</script>

<Box paddingX={2} paddingY={1} gap={1}>
	<Box direction="row" justify="between">
		<Text bold color="magenta">svelte-tui ✨</Text>
		<Text dim>{time.toLocaleTimeString()}</Text>
	</Box>

	<Box direction="row" gap={2} grow={1}>
		<Counter />
		<TodoList />
	</Box>

	<Text dim>Tab next field · ↑/↓ move · space toggle · ⌫ delete · enter add · q quit</Text>
</Box>
