import type { KeyEvent, KeyHint } from './internal/input';
export type { KeyHint };
import type { LayoutInfo } from './internal/layout';

type NamedColor =
	| 'black' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white'
	| 'gray' | 'grey'
	| 'brightRed' | 'brightGreen' | 'brightYellow' | 'brightBlue'
	| 'brightMagenta' | 'brightCyan' | 'brightWhite';

/** A named terminal colour or a hex colour like `#ff8800`. */
export type Color = NamedColor | `#${string}`;

/** Cells, or a percentage of the parent like `"50%"`. */
export type Size = number | `${number}%`;

export type Align = 'start' | 'center' | 'end' | 'stretch';

export type LayoutProps = {
	width?: Size;
	height?: Size;
	minWidth?: Size;
	minHeight?: Size;
	maxWidth?: Size;
	maxHeight?: Size;
	grow?: number;
	shrink?: number;
	basis?: Size;
	alignSelf?: Align;

	padding?: number;
	paddingX?: number;
	paddingY?: number;
	paddingTop?: number;
	paddingBottom?: number;
	paddingLeft?: number;
	paddingRight?: number;

	margin?: number;
	marginX?: number;
	marginY?: number;
	marginTop?: number;
	marginBottom?: number;
	marginLeft?: number;
	marginRight?: number;
};

/** Text styling. On a Box these are inherited by everything inside it. */
export type StyleProps = {
	color?: Color;
	bg?: Color;
	bold?: boolean;
	dim?: boolean;
	italic?: boolean;
	underline?: boolean;
	inverse?: boolean;
	strikethrough?: boolean;
};

export type FocusProps = {
	/** Takes part in Tab / Shift+Tab focus order. */
	focusable?: boolean;
	/** Takes focus when it appears, e.g. for a prompt. When it goes away, focus returns. */
	autofocus?: boolean;
	/** Fires on the focused element and bubbles up through its ancestors. */
	onkeydown?: (e: KeyEvent) => void;
	onfocus?: () => void;
	onblur?: () => void;
	/** Shortcuts shown by <KeyHelp> while this element (or something inside it) has focus. */
	help?: KeyHint[];
};

export type BoxProps = LayoutProps &
	StyleProps &
	FocusProps & {
		/** Main axis. Default `column`. */
		direction?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
		justify?: 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
		align?: Align;
		gap?: number;
		wrap?: 'wrap' | 'nowrap';
		border?: 'single' | 'round' | 'double' | 'bold';
		borderColor?: Color;
		/** Shown in the top border. Needs `border`. */
		title?: string;
		/** `hidden` clips content to the box; `scroll` also shifts it by `scrollTop` / `scrollLeft`. */
		overflow?: 'visible' | 'hidden' | 'scroll';
		scrollTop?: number;
		scrollLeft?: number;
		/** Called after layout whenever the box's size, position or content size changes. */
		onlayout?: (info: LayoutInfo) => void;
	};

export type TextProps = LayoutProps &
	StyleProps & {
		/** `wrap` (default) word-wraps; `none` cuts long lines with `…`; `clip` cuts without `…`. */
		wrap?: 'wrap' | 'none' | 'clip';
		textAlign?: 'left' | 'center' | 'right';
	};
