// Turns the element tree into a Yoga tree, computes flexbox layout and paints
// the result into a cell grid. The Yoga tree is rebuilt every frame: simple,
// and fast enough for a prototype; caching it per element is the obvious
// optimisation later.

import Yoga, {
	Align,
	Direction,
	Edge,
	FlexDirection,
	Gutter,
	Justify,
	MeasureMode,
	Overflow,
	PositionType,
	Wrap,
	type Node as YogaNode
} from 'yoga-layout';
import { TElement, flag, type TNode } from './nodes';
import { elementStyle, sgr, type Style } from './style';
import { lineCol } from './edit';
import { glyphs, lineWidth, wrap, type Glyph, type Run, type WrapMode } from './text';

// ---------------------------------------------------------------- grid

export type Cell = { ch: string; width: number; key: string };

export type Rect = { x: number; y: number; width: number; height: number };

export class Grid {
	cells: Cell[][];
	/** Drawing outside this rectangle is ignored; boxes with `overflow` narrow it for their children. */
	clip: Rect;
	constructor(public width: number, public height: number) {
		this.cells = Array.from({ length: height }, () =>
			Array.from({ length: width }, () => ({ ch: ' ', width: 1, key: '' }))
		);
		this.clip = { x: 0, y: 0, width, height };
	}
	set(x: number, y: number, ch: string, width: number, style: Style) {
		const c = this.clip;
		if (y < c.y || y >= c.y + c.height || x < c.x || x + width > c.x + c.width) return;
		const row = this.cells[y]!;
		row[x] = { ch, width, key: sgr(style) };
		// A wide glyph owns the next cell too; mark it as a continuation.
		for (let i = 1; i < width; i++) row[x + i] = { ch: '', width: 0, key: row[x]!.key };
	}
	fill(x: number, y: number, w: number, h: number, style: Style) {
		for (let row = y; row < y + h; row++) {
			for (let col = x; col < x + w; col++) this.set(col, row, ' ', 1, style);
		}
	}
}

// ---------------------------------------------------------------- layout items

type BoxItem = {
	kind: 'box';
	el: TElement;
	yoga: YogaNode;
	/** Where the children live: `yoga` itself, or for clipping boxes an absolutely positioned inner node. */
	content: YogaNode;
	style: Style;
	children: Item[];
};
type TextItem = { kind: 'text'; yoga: YogaNode; glyphs: Glyph[]; mode: WrapMode; align: 'left' | 'center' | 'right' };
type TextboxItem = { kind: 'textbox'; el: TElement; yoga: YogaNode; style: Style };
type TextareaItem = { kind: 'textarea'; el: TElement; yoga: YogaNode; style: Style };
type Item = BoxItem | TextItem | TextboxItem | TextareaItem;

const config = Yoga.Config.create();
config.setPointScaleFactor(1); // whole cells only

function num(v: unknown): number | `${number}%` | undefined {
	if (typeof v === 'number') return v;
	if (typeof v === 'string') {
		if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
		if (/^\d+(\.\d+)?%$/.test(v)) return v as `${number}%`;
	}
	return undefined;
}

const JUSTIFY: Record<string, Justify> = {
	start: Justify.FlexStart, center: Justify.Center, end: Justify.FlexEnd,
	between: Justify.SpaceBetween, around: Justify.SpaceAround, evenly: Justify.SpaceEvenly
};
const ALIGN: Record<string, Align> = {
	start: Align.FlexStart, center: Align.Center, end: Align.FlexEnd, stretch: Align.Stretch
};
const DIRECTION: Record<string, FlexDirection> = {
	row: FlexDirection.Row, column: FlexDirection.Column,
	'row-reverse': FlexDirection.RowReverse, 'column-reverse': FlexDirection.ColumnReverse
};

/** Resolve `padding` / `paddingX` / `paddingTop`… (most specific wins) into four numbers. */
function edges(el: TElement, prefix: 'padding' | 'margin') {
	const get = (name: string) => {
		const v = num(el.attrs.get(prefix + name));
		return typeof v === 'number' ? v : undefined;
	};
	const all = get('') ?? 0;
	const x = get('X') ?? all;
	const y = get('Y') ?? all;
	return {
		top: get('Top') ?? y,
		bottom: get('Bottom') ?? y,
		left: get('Left') ?? x,
		right: get('Right') ?? x
	};
}

/** Size, spacing and flex-item props shared by boxes, text and text boxes. */
function applyCommon(el: TElement, y: YogaNode) {
	const a = el.attrs;
	const size = (name: string, set: (v: any) => void) => {
		const v = num(a.get(name));
		if (v !== undefined) set(v);
	};
	size('width', (v) => y.setWidth(v));
	size('height', (v) => y.setHeight(v));
	size('minWidth', (v) => y.setMinWidth(v));
	size('minHeight', (v) => y.setMinHeight(v));
	size('maxWidth', (v) => y.setMaxWidth(v));
	size('maxHeight', (v) => y.setMaxHeight(v));
	size('grow', (v) => y.setFlexGrow(v));
	size('shrink', (v) => y.setFlexShrink(v));
	size('basis', (v) => y.setFlexBasis(v));

	const pad = edges(el, 'padding');
	const mar = edges(el, 'margin');
	for (const [edge, side] of [[Edge.Top, 'top'], [Edge.Right, 'right'], [Edge.Bottom, 'bottom'], [Edge.Left, 'left']] as const) {
		y.setPadding(edge, pad[side]);
		y.setMargin(edge, mar[side]);
	}

	const self = a.get('alignSelf');
	if (typeof self === 'string' && ALIGN[self] !== undefined) y.setAlignSelf(ALIGN[self]);
}

function buildBox(el: TElement, inherited: Style): BoxItem {
	const yoga = Yoga.Node.create(config);
	const style = elementStyle(el, inherited);
	const a = el.attrs;

	yoga.setFlexShrink(1);
	applyCommon(el, yoga);
	if (a.has('border')) yoga.setBorder(Edge.All, 1);

	// A clipping box puts its children in an absolutely positioned inner node, so their size
	// doesn't push the box itself bigger: it takes the space flexbox gives it, and the inner
	// node's height is the content height to scroll through.
	const overflow = a.get('overflow');
	const clips = overflow === 'hidden' || overflow === 'scroll';
	let content = yoga;
	if (clips) {
		yoga.setOverflow(overflow === 'scroll' ? Overflow.Scroll : Overflow.Hidden);
		content = Yoga.Node.create(config);
		content.setPositionType(PositionType.Absolute);
		const pad = edges(el, 'padding');
		content.setPosition(Edge.Left, pad.left);
		content.setPosition(Edge.Right, pad.right);
		content.setPosition(Edge.Top, pad.top);
		yoga.insertChild(content, 0);
	}

	content.setFlexDirection(DIRECTION[String(a.get('direction'))] ?? FlexDirection.Column);
	const justify = JUSTIFY[String(a.get('justify'))];
	if (justify !== undefined) content.setJustifyContent(justify);
	const align = ALIGN[String(a.get('align'))];
	if (align !== undefined) content.setAlignItems(align);
	const gap = num(a.get('gap'));
	if (typeof gap === 'number') content.setGap(Gutter.All, gap);
	if (a.get('wrap') === 'wrap') content.setFlexWrap(Wrap.Wrap);

	// Text may only shrink along a row (where narrower means wrapping onto more lines).
	// In a column, shrinking would squash lines on top of each other.
	const dir = String(a.get('direction') ?? 'column');
	const inRow = dir.startsWith('row');

	const children: Item[] = [];
	let loose: Run[] = []; // bare text directly inside a box becomes an anonymous text node
	const flushLoose = () => {
		if (loose.some((r) => r.text.trim())) children.push(makeText(null, loose, 'wrap', inRow));
		loose = [];
	};

	for (const child of el.children) {
		if (child.kind === 'text') {
			loose.push({ text: child.data, style });
			continue;
		}
		flushLoose();
		if (child.kind !== 'element') continue;
		if (child.name === 'tuitext') {
			const s = elementStyle(child, style);
			const wrapAttr = child.attrs.get('wrap');
			const mode: WrapMode = wrapAttr === 'none' || wrapAttr === 'clip' ? wrapAttr : 'wrap';
			children.push(makeText(child, collectRuns(child.children, s), mode, inRow));
		} else if (child.name === 'tuitextbox') {
			children.push(makeTextbox(child, style));
		} else if (child.name === 'tuitextarea') {
			children.push(makeTextarea(child, style));
		} else {
			children.push(buildBox(child, style));
		}
	}
	flushLoose();

	children.forEach((c, i) => content.insertChild(c.yoga, i));
	return { kind: 'box', el, yoga, content, style, children };
}

/** Text content of a <Text>, including nested <Text> spans with their own styles. */
function collectRuns(nodes: TNode[], style: Style): Run[] {
	const runs: Run[] = [];
	for (const n of nodes) {
		if (n.kind === 'text') runs.push({ text: n.data, style });
		else if (n.kind === 'element') runs.push(...collectRuns(n.children, elementStyle(n, style)));
	}
	return runs;
}

function makeText(el: TElement | null, runs: Run[], mode: WrapMode, inRow: boolean): TextItem {
	const yoga = Yoga.Node.create(config);
	const g = glyphs(runs);
	yoga.setFlexShrink(inRow ? 1 : 0);
	if (el) applyCommon(el, yoga);
	yoga.setMeasureFunc((width, widthMode) => {
		const max = widthMode === MeasureMode.Undefined ? Infinity : Math.floor(width);
		const lines = wrap(g, max, mode);
		return { width: Math.max(0, ...lines.map(lineWidth)), height: lines.length };
	});
	const a = el?.attrs.get('textAlign');
	return { kind: 'text', yoga, glyphs: g, mode, align: a === 'center' || a === 'right' ? a : 'left' };
}

// A one-line text field. Svelte state (content, cursor) lives in TextInput.svelte;
// the element only knows how to draw itself, scrolled so the cursor stays visible.
function makeTextbox(el: TElement, inherited: Style): TextboxItem {
	const yoga = Yoga.Node.create(config);
	const style = elementStyle(el, inherited);
	yoga.setFlexShrink(1);
	yoga.setMinHeight(1);
	applyCommon(el, yoga);
	yoga.setMeasureFunc((width, widthMode) => {
		// Sized by the placeholder, not the content: a field shouldn't resize while you
		// type (long content scrolls instead). Set `width` or `grow` to make it bigger.
		const placeholder = lineWidth(glyphs([{ text: String(el.attrs.get('placeholder') ?? ''), style }]));
		const natural = Math.max(placeholder, 10) + 1; // room for the cursor at the end
		if (widthMode === MeasureMode.Exactly) return { width, height: 1 };
		if (widthMode === MeasureMode.AtMost) return { width: Math.min(natural, Math.floor(width)), height: 1 };
		return { width: natural, height: 1 };
	});
	return { kind: 'textbox', el, yoga, style };
}

// A multi-line text field. Grows with its content unless `height`/`maxHeight`/`grow`
// constrain it; then it scrolls to keep the cursor in view.
function makeTextarea(el: TElement, inherited: Style): TextareaItem {
	const yoga = Yoga.Node.create(config);
	const style = elementStyle(el, inherited);
	yoga.setFlexShrink(1);
	yoga.setMinHeight(1);
	applyCommon(el, yoga);
	yoga.setMeasureFunc((width, widthMode) => {
		const placeholder = lineWidth(glyphs([{ text: String(el.attrs.get('placeholder') ?? ''), style }]));
		const natural = Math.max(placeholder, 20) + 1;
		const lines = String(el.attrs.get('content') ?? '').split('\n').length;
		const w = widthMode === MeasureMode.Exactly ? width : widthMode === MeasureMode.AtMost ? Math.min(natural, Math.floor(width)) : natural;
		return { width: w, height: lines };
	});
	return { kind: 'textarea', el, yoga, style };
}

const areaScroll = new WeakMap<TElement, { x: number; y: number }>();

function paintTextarea(item: TextareaItem, grid: Grid, x: number, y: number, w: number, h: number) {
	const { el, style } = item;
	const focused = flag(el, 'focused');
	const content = String(el.attrs.get('content') ?? '');
	const lines = content.split('\n').map((l) => glyphs([{ text: l, style }]));
	const gutter = flag(el, 'lineNumbers') ? String(lines.length).length + 1 : 0;
	const tw = Math.max(1, w - gutter); // text width
	const cursor = Number(el.attrs.get('cursor') ?? 0);
	const { line, col } = lineCol(content, cursor);

	if (style.bg) grid.fill(x, y, w, h, style);

	const cur = lines[line] ?? [];
	let cursorX = 0;
	for (let i = 0; i < Math.min(col, cur.length); i++) cursorX += cur[i]!.width;
	const cursorW = cur[col]?.width ?? 1;

	// Keep the cursor in view, moving as little as possible.
	const sc = areaScroll.get(el) ?? { x: 0, y: 0 };
	if (line < sc.y) sc.y = line;
	if (line >= sc.y + h) sc.y = line - h + 1;
	sc.y = Math.max(0, Math.min(sc.y, Math.max(0, lines.length - h)));
	if (cursorX < sc.x) sc.x = cursorX;
	if (cursorX + cursorW > sc.x + tw) sc.x = cursorX + cursorW - tw;
	areaScroll.set(el, sc);

	const empty = content === '';
	const placeholder = glyphs([{ text: String(el.attrs.get('placeholder') ?? ''), style: { ...style, dim: true } }]);

	for (let row = 0; row < h; row++) {
		const i = sc.y + row;
		const ln = lines[i];
		if (!ln) break;
		if (gutter) {
			const num = String(i + 1).padStart(gutter - 1) + ' ';
			const numStyle: Style = { ...style, dim: i !== line, fg: i === line && focused ? 'cyan' : style.fg };
			[...num].forEach((ch, j) => grid.set(x + j, y + row, ch, 1, numStyle));
		}
		const draw = empty && i === 0 ? placeholder : ln;
		let cx = 0;
		for (const g of draw) {
			const sx = cx - (empty ? 0 : sc.x);
			if (sx >= 0 && sx + g.width <= tw) grid.set(x + gutter + sx, y + row, g.ch, g.width, g.style);
			cx += g.width;
		}
	}

	if (focused && line >= sc.y && line < sc.y + h) {
		const under = empty ? placeholder[0] : cur[col];
		grid.set(x + gutter + cursorX - sc.x, y + line - sc.y, under?.ch ?? ' ', cursorW, { ...(under?.style ?? style), inverse: true });
	}
}

/** Horizontal scroll per textbox, kept between frames so the view doesn't jump around. */
const scrollOffsets = new WeakMap<TElement, number>();

function paintTextbox(item: TextboxItem, grid: Grid, x: number, y: number, w: number) {
	const { el, style } = item;
	const focused = flag(el, 'focused');
	const content = String(el.attrs.get('content') ?? '').replace(/\n/g, ' ');
	const mask = el.attrs.get('mask');
	let g = glyphs([{ text: content, style }]);
	if (typeof mask === 'string' && mask) g = g.map(() => ({ ch: mask, width: 1, style }));

	if (style.bg) grid.fill(x, y, w, 1, style);

	if (g.length === 0) {
		const placeholder = glyphs([{ text: String(el.attrs.get('placeholder') ?? ''), style: { ...style, dim: true } }]);
		let col = 0;
		for (const p of placeholder) {
			if (col + p.width > w) break;
			grid.set(x + col, y, p.ch, p.width, p.style);
			col += p.width;
		}
		// The cursor sits on the placeholder's first character instead of hiding it.
		const first = placeholder[0];
		if (focused && first) grid.set(x, y, first.ch, first.width, { ...first.style, inverse: true });
		if (first) return;
	}

	const cursor = Math.max(0, Math.min(Number(el.attrs.get('cursor') ?? g.length), g.length));
	let cursorCol = 0;
	for (let i = 0; i < cursor; i++) cursorCol += g[i]!.width;
	const cursorWidth = g[cursor]?.width ?? 1;

	// Keep the cursor inside the field, moving the view as little as possible.
	let scroll = scrollOffsets.get(el) ?? 0;
	if (lineWidth(g) + 1 <= w) scroll = 0;
	if (cursorCol < scroll) scroll = cursorCol;
	if (cursorCol + cursorWidth > scroll + w) scroll = cursorCol + cursorWidth - w;
	scrollOffsets.set(el, scroll);

	let col = 0;
	for (const c of g) {
		const sx = col - scroll;
		if (sx >= 0 && sx + c.width <= w) grid.set(x + sx, y, c.ch, c.width, c.style);
		col += c.width;
	}

	if (focused) {
		const ch = g[cursor]?.ch ?? ' ';
		grid.set(x + cursorCol - scroll, y, ch, cursorWidth, { ...style, inverse: true });
	}
}

// ---------------------------------------------------------------- paint

const BORDERS: Record<string, string> = {
	// top-left, top-right, bottom-left, bottom-right, horizontal, vertical
	single: '┌┐└┘─│',
	round: '╭╮╰╯─│',
	double: '╔╗╚╝═║',
	bold: '┏┓┗┛━┃'
};

/** Size and position of a box after layout, sent to its `onlayout` handler. */
export type LayoutInfo = {
	x: number;
	y: number;
	width: number;
	height: number;
	/** Size of the area inside border and padding: what's visible of the content. */
	innerWidth: number;
	innerHeight: number;
	/** Size of everything inside, which can be larger than inner* when it overflows. */
	contentWidth: number;
	contentHeight: number;
};

export type LayoutReport = { el: TElement; info: LayoutInfo };

function intersect(a: Rect, b: Rect): Rect {
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	return {
		x,
		y,
		width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
		height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y)
	};
}

function paint(item: Item, grid: Grid, ox: number, oy: number, reports: LayoutReport[]) {
	const l = item.yoga.getComputedLayout();
	const x = ox + l.left;
	const y = oy + l.top;
	const { width: w, height: h } = l;

	if (item.kind === 'text') {
		const lines = wrap(item.glyphs, w, item.mode);
		lines.slice(0, h).forEach((line, row) => {
			const free = Math.max(0, w - lineWidth(line));
			let col = item.align === 'right' ? free : item.align === 'center' ? Math.floor(free / 2) : 0;
			for (const g of line) {
				grid.set(x + col, y + row, g.ch, g.width, g.style);
				col += g.width;
			}
		});
		return;
	}

	if (item.kind === 'textbox') return paintTextbox(item, grid, x, y, w);
	if (item.kind === 'textarea') return paintTextarea(item, grid, x, y, w, h);

	const { el, style } = item;
	if (style.bg) grid.fill(x, y, w, h, style);

	if (el.attrs.has('border') && w >= 2 && h >= 2) {
		const chars = [...(BORDERS[String(el.attrs.get('border'))] ?? BORDERS.single!)];
		const [tl, tr, bl, br, hz, vt] = chars as [string, string, string, string, string, string];
		const bc = el.attrs.get('borderColor');
		const bs: Style = { fg: typeof bc === 'string' ? bc : style.fg, bg: style.bg };
		for (let i = 1; i < w - 1; i++) {
			grid.set(x + i, y, hz, 1, bs);
			grid.set(x + i, y + h - 1, hz, 1, bs);
		}
		for (let j = 1; j < h - 1; j++) {
			grid.set(x, y + j, vt, 1, bs);
			grid.set(x + w - 1, y + j, vt, 1, bs);
		}
		grid.set(x, y, tl, 1, bs);
		grid.set(x + w - 1, y, tr, 1, bs);
		grid.set(x, y + h - 1, bl, 1, bs);
		grid.set(x + w - 1, y + h - 1, br, 1, bs);

		const title = el.attrs.get('title');
		if (title != null && title !== '') {
			let col = x + 2;
			for (const g of glyphs([{ text: ` ${title} `, style: { ...bs, bold: true } }])) {
				if (col + g.width > x + w - 2) break;
				grid.set(col, y, g.ch, g.width, g.style);
				col += g.width;
			}
		}
	}

	// The content box: inside border and padding.
	const yg = item.yoga;
	const left = yg.getComputedBorder(Edge.Left) + yg.getComputedPadding(Edge.Left);
	const top = yg.getComputedBorder(Edge.Top) + yg.getComputedPadding(Edge.Top);
	const inner: Rect = {
		x: x + left,
		y: y + top,
		width: Math.max(0, w - left - yg.getComputedBorder(Edge.Right) - yg.getComputedPadding(Edge.Right)),
		height: Math.max(0, h - top - yg.getComputedBorder(Edge.Bottom) - yg.getComputedPadding(Edge.Bottom))
	};

	// Children are positioned relative to the content node (the box itself unless it clips).
	const cl = item.content === yg ? { left: 0, top: 0, width: 0, height: 0 } : item.content.getComputedLayout();

	if (el.listeners.has('layout')) {
		let right = cl.left + cl.width;
		let bottom = cl.top + cl.height;
		if (item.content === yg) {
			for (const c of item.children) {
				const l = c.yoga.getComputedLayout();
				right = Math.max(right, l.left + l.width + c.yoga.getComputedMargin(Edge.Right));
				bottom = Math.max(bottom, l.top + l.height + c.yoga.getComputedMargin(Edge.Bottom));
			}
		}
		reports.push({
			el,
			info: {
				x, y, width: w, height: h,
				innerWidth: inner.width,
				innerHeight: inner.height,
				contentWidth: Math.max(0, right - left),
				contentHeight: Math.max(0, bottom - top)
			}
		});
	}

	const overflow = el.attrs.get('overflow');
	const clips = overflow === 'hidden' || overflow === 'scroll';
	const scrollX = overflow === 'scroll' ? Number(el.attrs.get('scrollLeft') ?? 0) || 0 : 0;
	const scrollY = overflow === 'scroll' ? Number(el.attrs.get('scrollTop') ?? 0) || 0 : 0;

	const saved = grid.clip;
	if (clips) grid.clip = intersect(saved, inner);
	for (const child of item.children) paint(child, grid, x + cl.left - scrollX, y + cl.top - scrollY, reports);
	grid.clip = saved;
}

/** Tell components their size, only when it changed since the last call with this cache. Returns whether any handler ran. */
export function emitLayout(reports: LayoutReport[], cache: WeakMap<TElement, string>): boolean {
	let changed = false;
	for (const { el, info } of reports) {
		const key = JSON.stringify(info);
		if (cache.get(el) === key) continue;
		cache.set(el, key);
		changed = true;
		for (const h of el.listeners.get('layout') ?? []) h(info);
	}
	return changed;
}

/** The grid as plain text, one line per row, trailing spaces trimmed. */
export function gridToString(grid: Grid): string {
	return grid.cells.map((row) => row.map((c) => c.ch).join('').trimEnd()).join('\n');
}

/** Lay out `root` to fill a width×height screen and paint it into a new grid. */
export function renderTree(root: TElement, width: number, height: number): { grid: Grid; reports: LayoutReport[] } {
	const tree = buildBox(root, {});
	tree.yoga.setWidth(width);
	tree.yoga.setHeight(height);
	// The app's top-level boxes fill the screen unless they set their own size.
	for (const item of tree.children) {
		if (item.kind === 'box' && !item.el.attrs.has('grow') && !item.el.attrs.has('height')) item.yoga.setFlexGrow(1);
	}
	tree.yoga.calculateLayout(width, height, Direction.LTR);

	const grid = new Grid(width, height);
	const reports: LayoutReport[] = [];
	paint(tree, grid, 0, 0, reports);
	tree.yoga.freeRecursive();
	return { grid, reports };
}
