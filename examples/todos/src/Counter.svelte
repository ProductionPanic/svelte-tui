<script lang="ts">
	import { Box, Text, type KeyEvent } from 'svelte-tui';

	let count = $state(0);
	let focused = $state(false);
	let doubled = $derived(count * 2);

	function onkeydown(e: KeyEvent) {
		if (e.key === 'ArrowUp' || e.key === '+') count++;
		if (e.key === 'ArrowDown' || e.key === '-') count--;
	}
</script>

<Box
	focusable
	border="round"
	borderColor={focused ? 'cyan' : 'gray'}
	title="Counter"
	paddingX={2}
	paddingY={1}
	width={28}
	{onkeydown}
	onfocus={() => (focused = true)}
	onblur={() => (focused = false)}
>
	<Text>Count: <Text bold color={count < 0 ? 'red' : 'green'}>{count}</Text></Text>
	<Text dim>doubled: {doubled}</Text>
</Box>
