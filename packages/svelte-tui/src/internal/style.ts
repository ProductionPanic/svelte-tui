import { flag, type TElement } from './nodes';

export type Style = {
	fg?: string;
	bg?: string;
	bold?: boolean;
	dim?: boolean;
	italic?: boolean;
	underline?: boolean;
	inverse?: boolean;
	strikethrough?: boolean;
};

const NAMED: Record<string, number> = {
	black: 0, red: 1, green: 2, yellow: 3, blue: 4, magenta: 5, cyan: 6, white: 7,
	gray: 60, grey: 60,
	brightRed: 61, brightGreen: 62, brightYellow: 63, brightBlue: 64,
	brightMagenta: 65, brightCyan: 66, brightWhite: 67
};

function color(value: string, bg: boolean): string {
	if (value.startsWith('#')) {
		let hex = value.slice(1);
		if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
		const n = parseInt(hex, 16);
		return `${bg ? 48 : 38};2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}`;
	}
	const code = NAMED[value];
	if (code === undefined) return '';
	return String((bg ? 40 : 30) + code);
}

/** SGR parameters for a style; also used as the cell's comparison key when diffing. */
export function sgr(style: Style): string {
	const parts: string[] = [];
	if (style.bold) parts.push('1');
	if (style.dim) parts.push('2');
	if (style.italic) parts.push('3');
	if (style.underline) parts.push('4');
	if (style.inverse) parts.push('7');
	if (style.strikethrough) parts.push('9');
	if (style.fg) parts.push(color(style.fg, false));
	if (style.bg) parts.push(color(style.bg, true));
	return parts.filter(Boolean).join(';');
}

/** Style an element contributes, layered on top of what it inherits. */
export function elementStyle(el: TElement, inherited: Style): Style {
	const s: Style = { ...inherited };
	const fg = el.attrs.get('color');
	const bg = el.attrs.get('bg');
	if (typeof fg === 'string') s.fg = fg;
	if (typeof bg === 'string') s.bg = bg;
	for (const key of ['bold', 'dim', 'italic', 'underline', 'inverse', 'strikethrough'] as const) {
		if (el.attrs.has(key)) s[key] = flag(el, key);
	}
	return s;
}
