import { createHash } from 'node:crypto';
import {
  declarations,
  expand,
  motions,
  parseSheet,
  seconds,
  substitute,
  transitions,
  type Decl,
  type Rule,
} from './css.ts';

const VOID = new Set(['input', 'br', 'img', 'meta', 'link', 'hr', 'source']);
const SVG_NS = 'http://www.w3.org/2000/svg';
const HTML_NS = 'http://www.w3.org/1999/xhtml';

const kebab = (s: string) =>
  s.startsWith('--') ? s : s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const camel = (s: string) =>
  s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) =>
    e[0] === '#'
      ? String.fromCodePoint(
          e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)
        )
      : (ENTITIES[e] ?? all)
  );
const escText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const INLINE = new WeakMap<object, Map<string, string>>();
const OWNER = new WeakMap<object, Element>();

export class Style {
  constructor(owner: Element) {
    INLINE.set(this, new Map());
    OWNER.set(this, owner);
    const proxy = new Proxy(this, {
      get(target, key) {
        if (typeof key !== 'string' || key in target)
          return Reflect.get(target, key, target);
        return target.getPropertyValue(kebab(key));
      },
      set(target, key, value) {
        if (typeof key !== 'string' || key in target)
          return Reflect.set(target, key, value, target);
        target.setProperty(kebab(key), String(value ?? ''));
        return true;
      },
    });
    INLINE.set(proxy, INLINE.get(this)!);
    OWNER.set(proxy, owner);
    return proxy;
  }
  get props(): Map<string, string> {
    return INLINE.get(this)!;
  }
  getPropertyValue(name: string): string {
    return this.props.get(name) ?? '';
  }
  setProperty(name: string, value: string | null): void {
    const v = value === null ? '' : String(value).trim();
    if (v === '') this.props.delete(name);
    else this.props.set(name, v);
    OWNER.get(this)?.mutated();
  }
  removeProperty(name: string): string {
    const was = this.getPropertyValue(name);
    this.props.delete(name);
    OWNER.get(this)?.mutated();
    return was;
  }
  get cssText(): string {
    return [...this.props].map(([k, v]) => `${k}: ${v};`).join(' ');
  }
  set cssText(text: string) {
    this.props.clear();
    for (const d of declarations(String(text)))
      this.props.set(
        d.prop.startsWith('--') ? d.prop : kebab(camel(d.prop)),
        d.value
      );
    OWNER.get(this)?.mutated();
  }
  get length(): number {
    return this.props.size;
  }
}

type Listener = {
  type: string;
  fn: EventListenerOrEventListenerObject;
  capture: boolean;
  once: boolean;
};

export class FakeEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  target: unknown = null;
  currentTarget: unknown = null;
  defaultPrevented = false;
  timeStamp: number;
  stopped = false;
  stoppedNow = false;
  constructor(
    type: string,
    o: { bubbles?: boolean; cancelable?: boolean; timeStamp?: number } = {}
  ) {
    this.type = type;
    this.bubbles = o.bubbles ?? false;
    this.cancelable = o.cancelable ?? false;
    this.timeStamp = o.timeStamp ?? current?.time ?? 0;
  }
  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation() {
    this.stopped = true;
  }
  stopImmediatePropagation() {
    this.stopped = this.stoppedNow = true;
  }
}

export type PointerInit = {
  pointerId?: number;
  clientX?: number;
  clientY?: number;
  button?: number;
  buttons?: number;
  pointerType?: string;
  isPrimary?: boolean;
  timeStamp?: number;
  bubbles?: boolean;
};

export class FakePointerEvent extends FakeEvent {
  pointerId: number;
  clientX: number;
  clientY: number;
  button: number;
  buttons: number;
  pointerType: string;
  isPrimary: boolean;
  constructor(type: string, o: PointerInit = {}) {
    super(type, {
      bubbles: o.bubbles ?? true,
      cancelable: true,
      ...(o.timeStamp !== undefined && { timeStamp: o.timeStamp }),
    });
    this.pointerId = o.pointerId ?? 1;
    this.clientX = o.clientX ?? 0;
    this.clientY = o.clientY ?? 0;
    this.button = o.button ?? 0;
    this.buttons = o.buttons ?? (type === 'pointerup' ? 0 : 1);
    this.pointerType = o.pointerType ?? 'touch';
    this.isPrimary = o.isPrimary ?? true;
  }
  getCoalescedEvents() {
    return [this];
  }
}

export class FakeKeyboardEvent extends FakeEvent {
  key: string;
  code: string;
  repeat: boolean;
  constructor(
    type: string,
    o: { key?: string; code?: string; repeat?: boolean; bubbles?: boolean } = {}
  ) {
    super(type, { bubbles: o.bubbles ?? true, cancelable: true });
    this.key = o.key ?? '';
    this.code = o.code ?? '';
    this.repeat = o.repeat ?? false;
  }
}

export class FakeWheelEvent extends FakePointerEvent {
  deltaX: number;
  deltaY: number;
  deltaMode = 0;
  constructor(
    type: string,
    o: PointerInit & { deltaX?: number; deltaY?: number } = {}
  ) {
    super(type, o);
    this.deltaX = o.deltaX ?? 0;
    this.deltaY = o.deltaY ?? 0;
  }
}

export class FakeAnimationEvent extends FakeEvent {
  animationName: string;
  elapsedTime: number;
  constructor(
    type: string,
    o: { animationName?: string; elapsedTime?: number } = {}
  ) {
    super(type, { bubbles: true });
    this.animationName = o.animationName ?? '';
    this.elapsedTime = o.elapsedTime ?? 0;
  }
}

export class FakeTransitionEvent extends FakeEvent {
  propertyName: string;
  elapsedTime: number;
  constructor(
    type: string,
    o: { propertyName?: string; elapsedTime?: number } = {}
  ) {
    super(type, { bubbles: true });
    this.propertyName = o.propertyName ?? '';
    this.elapsedTime = o.elapsedTime ?? 0;
  }
}

export class Target {
  listeners: Listener[] = [];
  addEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    o?: boolean | AddEventListenerOptions
  ) {
    if (!fn) return;
    const capture = typeof o === 'boolean' ? o : (o?.capture ?? false),
      once = typeof o === 'object' ? (o.once ?? false) : false,
      signal = typeof o === 'object' ? o.signal : undefined;
    if (signal?.aborted) return;
    if (
      this.listeners.some(
        (l) => l.type === type && l.fn === fn && l.capture === capture
      )
    )
      return;
    const l: Listener = { type, fn, capture, once };
    this.listeners.push(l);
    signal?.addEventListener('abort', () => this.drop(l));
  }
  removeEventListener(
    type: string,
    fn: EventListenerOrEventListenerObject | null,
    o?: boolean | EventListenerOptions
  ) {
    const capture = typeof o === 'boolean' ? o : (o?.capture ?? false);
    this.listeners = this.listeners.filter(
      (l) => !(l.type === type && l.fn === fn && l.capture === capture)
    );
  }
  drop(l: Listener) {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  listening(type?: string): number {
    return this.listeners.filter((l) => type === undefined || l.type === type)
      .length;
  }
  heard(e: FakeEvent, capture: boolean | null) {
    for (const l of [...this.listeners]) {
      if (l.type !== e.type || (capture !== null && l.capture !== capture))
        continue;
      if (!this.listeners.includes(l)) continue;
      if (l.once) this.drop(l);
      e.currentTarget = this;
      if (typeof l.fn === 'function') l.fn.call(this, e as unknown as Event);
      else l.fn.handleEvent(e as unknown as Event);
      if (e.stoppedNow) return;
    }
  }
  parentTarget(): Target | null {
    return null;
  }
  dispatchEvent(event: Event | FakeEvent): boolean {
    const e = event as FakeEvent;
    e.target = this;
    const path: Target[] = [];
    for (let at = this.parentTarget(); at; at = at.parentTarget())
      path.push(at);
    for (const t of [...path].reverse()) {
      t.heard(e, true);
      if (e.stopped) return !e.defaultPrevented;
    }
    this.heard(e, null);
    if (e.bubbles)
      for (const t of path) {
        if (e.stopped) break;
        t.heard(e, false);
      }
    return !e.defaultPrevented;
  }
}

export class FakeNode extends Target {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  get ownerDocument(): FakeDocument {
    return doc();
  }
  override parentTarget(): Target | null {
    return this.parentNode;
  }
  get parentElement(): Element | null {
    return this.parentNode instanceof Element ? this.parentNode : null;
  }
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(s: string) {
    for (const c of this.childNodes) {
      c.parentNode = null;
      current?.touch(c);
    }
    this.childNodes = s === '' || s === null ? [] : [new TextNode(String(s))];
    for (const c of this.childNodes) c.parentNode = this;
    this.mutated();
  }
  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): FakeNode | null {
    return this.childNodes.at(-1) ?? null;
  }
  get isConnected(): boolean {
    let at: FakeNode | null = this;
    while (at && !(at instanceof FakeDocument)) at = at.parentNode;
    return at !== null;
  }
  contains(other: unknown): boolean {
    for (let at = other as FakeNode | null; at; at = at.parentNode)
      if (at === this) return true;
    return false;
  }
  mutated() {
    current?.touch(this);
  }
  remove() {
    const p = this.parentNode;
    if (!p) return;
    p.childNodes = p.childNodes.filter((c) => c !== this);
    this.parentNode = null;
    this.mutated();
  }
  adopt(kids: (FakeNode | string)[]): FakeNode[] {
    return kids.flatMap((k) => {
      const n = typeof k === 'string' ? new TextNode(k) : k;
      const list = n instanceof Fragment ? n.childNodes.splice(0) : [n];
      for (const c of list) {
        c.remove();
        c.parentNode = this;
      }
      return list;
    });
  }
  append(...kids: (FakeNode | string)[]) {
    const made = this.adopt(kids);
    this.childNodes.push(...made);
    this.mutated();
  }
  prepend(...kids: (FakeNode | string)[]) {
    const made = this.adopt(kids);
    this.childNodes.unshift(...made);
    this.mutated();
  }
  appendChild<T extends FakeNode>(kid: T): T {
    this.append(kid);
    return kid;
  }
  removeChild<T extends FakeNode>(kid: T): T {
    kid.remove();
    return kid;
  }
  insertBefore<T extends FakeNode>(kid: T, before: FakeNode | null): T {
    if (!before) return this.appendChild(kid);
    const made = this.adopt([kid]);
    this.childNodes.splice(this.childNodes.indexOf(before), 0, ...made);
    this.mutated();
    return kid;
  }
  replaceChildren(...kids: (FakeNode | string)[]) {
    for (const c of this.childNodes) {
      c.parentNode = null;
      current?.touch(c);
    }
    this.childNodes = [];
    this.append(...kids);
  }
  cloneNode(deep = false): FakeNode {
    return clone(this, deep);
  }
}

export class TextNode extends FakeNode {
  data: string;
  constructor(data: string) {
    super();
    this.data = data;
  }
  override get textContent(): string {
    return this.data;
  }
  override set textContent(s: string) {
    this.data = String(s);
    this.mutated();
  }
  get nodeValue(): string {
    return this.data;
  }
}

export class Fragment extends FakeNode {}

class ClassList {
  el: Element;
  constructor(el: Element) {
    this.el = el;
  }
  all(): string[] {
    return (this.el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
  }
  set(list: string[]) {
    this.el.setAttribute('class', list.join(' '));
  }
  contains(c: string) {
    return this.all().includes(c);
  }
  add(...cs: string[]) {
    const list = this.all();
    const more = cs.filter((c) => !list.includes(c));
    if (more.length > 0 || !this.el.hasAttribute('class'))
      this.set([...list, ...more]);
  }
  remove(...cs: string[]) {
    const list = this.all();
    if (!cs.some((c) => list.includes(c))) return;
    this.set(list.filter((c) => !cs.includes(c)));
  }
  toggle(c: string, on?: boolean): boolean {
    const want = on ?? !this.contains(c);
    if (want) this.add(c);
    else this.remove(c);
    return want;
  }
  replace(a: string, b: string): boolean {
    if (!this.contains(a)) return false;
    this.set(this.all().map((c) => (c === a ? b : c)));
    return true;
  }
  get length() {
    return this.all().length;
  }
  get value() {
    return this.all().join(' ');
  }
  forEach(fn: (c: string) => void) {
    this.all().forEach(fn);
  }
  [Symbol.iterator]() {
    return this.all()[Symbol.iterator]();
  }
}

export type Rect = { x: number; y: number; width: number; height: number };

type Motionful = {
  css: Map<string, CssAnimation>;
  moving: Map<string, CssTransition>;
  last: Map<string, string> | null;
};

export class Element extends FakeNode {
  readonly localName: string;
  readonly namespaceURI: string;
  attributes = new Map<string, string>();
  readonly style: Style;
  readonly classList: ClassList;
  readonly dataset: Record<string, string | undefined>;
  captured = new Set<number>();
  rect: Rect | null = null;
  motion: Motionful = { css: new Map(), moving: new Map(), last: null };
  scrollTop = 0;
  scrollLeft = 0;
  tabIndex = -1;
  constructor(name: string, ns: string) {
    super();
    this.localName = ns === SVG_NS ? name : name.toLowerCase();
    this.namespaceURI = ns;
    this.style = new Style(this);
    this.classList = new ClassList(this);
    const key = (k: string) => `data-${kebab(k)}`;
    this.dataset = new Proxy(
      {},
      {
        get: (_, k) =>
          typeof k === 'string'
            ? (this.getAttribute(key(k)) ?? undefined)
            : undefined,
        set: (_, k, v) => {
          if (typeof k === 'string') this.setAttribute(key(k), String(v));
          return true;
        },
        deleteProperty: (_, k) => {
          if (typeof k === 'string') this.removeAttribute(key(k));
          return true;
        },
        has: (_, k) => typeof k === 'string' && this.hasAttribute(key(k)),
        ownKeys: () =>
          [...this.attributes.keys()]
            .filter((a) => a.startsWith('data-'))
            .map((a) => camel(a.slice(5))),
        getOwnPropertyDescriptor: (_, k) =>
          typeof k === 'string' && this.hasAttribute(key(k))
            ? {
                enumerable: true,
                configurable: true,
                value: this.getAttribute(key(k)),
              }
            : undefined,
      }
    );
  }
  get tagName(): string {
    return this.namespaceURI === SVG_NS
      ? this.localName
      : this.localName.toUpperCase();
  }
  get nodeName(): string {
    return this.tagName;
  }
  get nodeType(): number {
    return 1;
  }
  getAttribute(name: string): string | null {
    if (name === 'style')
      return this.style.length > 0
        ? this.style.cssText
        : this.attributes.has('style')
          ? ''
          : null;
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    if (name === 'style') {
      this.attributes.set('style', '');
      this.style.cssText = String(value);
      return;
    }
    this.attributes.set(name, String(value));
    this.mutated();
  }
  removeAttribute(name: string) {
    if (name === 'style') this.style.cssText = '';
    if (this.attributes.delete(name)) this.mutated();
  }
  hasAttribute(name: string): boolean {
    if (name === 'style')
      return this.style.length > 0 || this.attributes.has('style');
    return this.attributes.has(name);
  }
  toggleAttribute(name: string, on?: boolean): boolean {
    const want = on ?? !this.hasAttribute(name);
    if (want) {
      if (!this.hasAttribute(name)) this.setAttribute(name, '');
    } else this.removeAttribute(name);
    return want;
  }
  getAttributeNames(): string[] {
    return [...this.attributes.keys()];
  }
  get id(): string {
    return this.getAttribute('id') ?? '';
  }
  set id(v: string) {
    this.setAttribute('id', v);
  }
  get className(): string {
    return this.getAttribute('class') ?? '';
  }
  set className(v: string) {
    this.setAttribute('class', v);
  }
  get hidden(): boolean {
    return this.hasAttribute('hidden');
  }
  set hidden(on: boolean) {
    this.toggleAttribute('hidden', !!on);
  }
  get inert(): boolean {
    return this.hasAttribute('inert');
  }
  set inert(on: boolean) {
    this.toggleAttribute('inert', !!on);
  }
  get children(): Element[] {
    return this.childNodes.filter((c): c is Element => c instanceof Element);
  }
  get childElementCount(): number {
    return this.children.length;
  }
  get firstElementChild(): Element | null {
    return this.children[0] ?? null;
  }
  get lastElementChild(): Element | null {
    return this.children.at(-1) ?? null;
  }
  get nextElementSibling(): Element | null {
    const sibs = this.parentElement?.children ?? [];
    return sibs[sibs.indexOf(this) + 1] ?? null;
  }
  get previousElementSibling(): Element | null {
    const sibs = this.parentElement?.children ?? [];
    const at = sibs.indexOf(this);
    return at > 0 ? sibs[at - 1] : null;
  }
  get innerHTML(): string {
    return this.childNodes.map(serialise).join('');
  }
  set innerHTML(html: string) {
    this.replaceChildren(...parse(String(html), this.inSvg()));
  }
  inSvg(): boolean {
    return this.namespaceURI === SVG_NS && this.localName !== 'foreignObject';
  }
  get outerHTML(): string {
    return serialise(this);
  }
  insertAdjacentHTML(where: InsertPosition, html: string) {
    const inside = where === 'beforeend' || where === 'afterbegin';
    const made = parse(
      html,
      inside ? this.inSvg() : (this.parentElement?.inSvg() ?? false)
    );
    if (where === 'beforeend') this.append(...made);
    else if (where === 'afterbegin') this.prepend(...made);
    else if (where === 'beforebegin') this.before(...made);
    else this.after(...made);
  }
  before(...kids: (FakeNode | string)[]) {
    const p = this.parentNode;
    if (!p) return;
    const made = p.adopt(kids);
    p.childNodes.splice(p.childNodes.indexOf(this), 0, ...made);
    this.mutated();
  }
  after(...kids: (FakeNode | string)[]) {
    const p = this.parentNode;
    if (!p) return;
    const made = p.adopt(kids);
    p.childNodes.splice(p.childNodes.indexOf(this) + 1, 0, ...made);
    this.mutated();
  }
  replaceWith(...kids: (FakeNode | string)[]) {
    if (!this.parentNode) return;
    this.before(...kids);
    this.remove();
  }
  querySelectorAll(selector: string): Element[] {
    const rule = compile(selector),
      out: Element[] = [];
    const walk = (n: FakeNode) => {
      for (const c of n.childNodes)
        if (c instanceof Element) {
          if (rule(c, this)) out.push(c);
          walk(c);
        }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): Element | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  matches(selector: string): boolean {
    return compile(selector)(this, null);
  }
  closest(selector: string): Element | null {
    const rule = compile(selector);
    for (let at: Element | null = this; at; at = at.parentElement)
      if (rule(at, null)) return at;
    return null;
  }
  getElementsByTagName(name: string): Element[] {
    return this.querySelectorAll(name);
  }
  getBoundingClientRect(): DOMRect {
    if (current) current.flush();
    const r = this.rect ?? doc().layout(this);
    return {
      x: r.x,
      y: r.y,
      left: r.x,
      top: r.y,
      width: r.width,
      height: r.height,
      right: r.x + r.width,
      bottom: r.y + r.height,
      toJSON: () => r,
    };
  }
  get offsetWidth() {
    return this.getBoundingClientRect().width;
  }
  get offsetHeight() {
    return this.getBoundingClientRect().height;
  }
  get clientWidth() {
    return this.getBoundingClientRect().width;
  }
  get clientHeight() {
    return this.getBoundingClientRect().height;
  }
  get scrollHeight() {
    return this.getBoundingClientRect().height;
  }
  get scrollWidth() {
    return this.getBoundingClientRect().width;
  }
  scrollTo(x?: number | ScrollToOptions, y?: number) {
    if (typeof x === 'object') {
      this.scrollTop = x.top ?? this.scrollTop;
      this.scrollLeft = x.left ?? this.scrollLeft;
    } else if (typeof x === 'number') {
      this.scrollLeft = x;
      this.scrollTop = y ?? this.scrollTop;
    }
  }
  scrollIntoView() {}
  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  releasePointerCapture(id: number) {
    if (!this.captured.delete(id)) return;
    this.dispatchEvent(
      new FakePointerEvent('lostpointercapture', { pointerId: id })
    );
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  focus() {
    doc().activeElement = this;
  }
  blur() {
    if (doc().activeElement === this) doc().activeElement = doc().body;
  }
  click() {
    this.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  }
  animate(
    frames: Keyframe[] | PropertyIndexedKeyframes | null,
    o?: number | KeyframeAnimationOptions
  ) {
    const options = typeof o === 'number' ? { duration: o } : (o ?? {});
    const a = new FakeAnimation(this, frames ?? [], options);
    doc().track(a);
    return a as unknown as Animation;
  }
  getAnimations(o?: { subtree?: boolean }): Animation[] {
    doc().flush();
    return doc()
      .relevant()
      .filter((a) =>
        o?.subtree ? this.contains(a.effect.target) : a.effect.target === this
      ) as unknown as Animation[];
  }
}

export class HTMLElementish extends Element {
  constructor(name: string) {
    super(name, HTML_NS);
  }
}
export class InputElement extends HTMLElementish {
  value = '';
  selectionStart = 0;
  selectionEnd = 0;
  get type(): string {
    return this.getAttribute('type') ?? 'text';
  }
  set type(v: string) {
    this.setAttribute('type', v);
  }
  get maxLength(): number {
    return Number(this.getAttribute('maxlength') ?? -1);
  }
  set maxLength(v: number) {
    this.setAttribute('maxlength', String(v));
  }
  get name(): string {
    return this.getAttribute('name') ?? '';
  }
  set name(v: string) {
    this.setAttribute('name', v);
  }
  get spellcheck(): boolean {
    return this.getAttribute('spellcheck') !== 'false';
  }
  set spellcheck(v: boolean) {
    this.setAttribute('spellcheck', String(v));
  }
  get autocomplete(): string {
    return this.getAttribute('autocomplete') ?? '';
  }
  set autocomplete(v: string) {
    this.setAttribute('autocomplete', v);
  }
  get enterKeyHint(): string {
    return this.getAttribute('enterkeyhint') ?? '';
  }
  set enterKeyHint(v: string) {
    this.setAttribute('enterkeyhint', v);
  }
  select() {
    this.selectionStart = 0;
    this.selectionEnd = this.value.length;
  }
  setSelectionRange(a: number, b: number) {
    this.selectionStart = a;
    this.selectionEnd = b;
  }
}
export class TextAreaElement extends InputElement {}
export class ButtonElement extends HTMLElementish {}
export class DivElement extends HTMLElementish {}
export class CanvasElement extends HTMLElementish {
  ctx: Recorder | null = null;
  get width(): number {
    return +(this.getAttribute('width') ?? 300);
  }
  set width(v: number) {
    this.setAttribute('width', String(v));
    this.ctx?.calls.push(['reset', 'width', v]);
  }
  get height(): number {
    return +(this.getAttribute('height') ?? 150);
  }
  set height(v: number) {
    this.setAttribute('height', String(v));
    this.ctx?.calls.push(['reset', 'height', v]);
  }
  getContext(kind: string): unknown {
    if (kind !== '2d') return null;
    this.ctx ??= recorder(this);
    return this.ctx;
  }
  toDataURL() {
    return `data:image/png;base64,${fingerprint(JSON.stringify(this.ctx?.calls ?? []))}`;
  }
}
export class SvgElement extends Element {
  constructor(name: string) {
    super(name, SVG_NS);
  }
  getBBox() {
    const r = this.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }
}

const HTML_KINDS: Record<string, new (name: string) => HTMLElementish> = {
  input: InputElement,
  textarea: TextAreaElement,
  button: ButtonElement,
  div: DivElement,
  canvas: CanvasElement,
};

function make(name: string, svg: boolean): Element {
  if (svg) return new SvgElement(name);
  const Kind = HTML_KINDS[name.toLowerCase()] ?? HTMLElementish;
  return new Kind(name);
}

function clone(n: FakeNode, deep: boolean): FakeNode {
  if (n instanceof TextNode) return new TextNode(n.data);
  if (!(n instanceof Element)) {
    const f = new Fragment();
    if (deep) f.append(...n.childNodes.map((k) => clone(k, true)));
    return f;
  }
  const c = make(n.localName, n.namespaceURI === SVG_NS);
  for (const [k, v] of n.attributes) if (k !== 'style') c.attributes.set(k, v);
  if (n.hasAttribute('style')) c.setAttribute('style', n.style.cssText);
  if (deep) c.append(...n.childNodes.map((k) => clone(k, true)));
  return c;
}

export function parse(html: string, svg: boolean): FakeNode[] {
  const root = new Fragment();
  const stack: { node: FakeNode; svg: boolean }[] = [{ node: root, svg }];
  const top = () => stack[stack.length - 1];
  const tag =
    /<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|<!--[\s\S]*?-->|<!\w[^>]*>/g;
  const text = (s: string) => {
    const t = new TextNode(decode(s));
    t.parentNode = top().node;
    top().node.childNodes.push(t);
  };
  let at = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    if (m.index > at) text(html.slice(at, m.index));
    at = tag.lastIndex;
    if (!m[2]) continue;
    const [, closing, name, rest, self] = m;
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        const open = stack[i].node;
        if (
          open instanceof Element &&
          open.localName.toLowerCase() === name.toLowerCase()
        ) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const inSvg = top().svg || name === 'svg';
    const el = make(name, inSvg);
    const attr = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (let a = attr.exec(rest); a; a = attr.exec(rest))
      el.setAttribute(a[1], decode(a[2] ?? a[3] ?? a[4] ?? ''));
    el.parentNode = top().node;
    top().node.childNodes.push(el);
    if (!self && (inSvg || !VOID.has(name.toLowerCase())))
      stack.push({ node: el, svg: inSvg && name !== 'foreignObject' });
  }
  if (at < html.length) text(html.slice(at));
  const out = root.childNodes;
  root.childNodes = [];
  for (const n of out) n.parentNode = null;
  return out;
}

export function serialise(n: FakeNode): string {
  if (n instanceof TextNode) return escText(n.data);
  if (!(n instanceof Element)) return n.childNodes.map(serialise).join('');
  const attrs = [...n.attributes.keys()]
    .map((k) => [k, n.getAttribute(k)] as const)
    .filter((kv): kv is readonly [string, string] => kv[1] !== null)
    .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
    .join('');
  const name = n.localName;
  if (n.namespaceURI !== SVG_NS && VOID.has(name)) return `<${name}${attrs}>`;
  return `<${name}${attrs}>${n.childNodes.map(serialise).join('')}</${name}>`;
}

type Simple = (el: Element) => boolean;
type Matcher = (el: Element, scope: Element | null) => boolean;

function simple(sel: string): Simple {
  const parts: Simple[] = [];
  const token =
    /([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([*^$~|]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*)))?\s*\]|:not\(((?:[^()]|\([^()]*\))*)\)|(\*)|:(first-child|last-child|scope)/g;
  let consumed = 0;
  for (let m = token.exec(sel); m; m = token.exec(sel)) {
    if (m.index !== consumed)
      throw new Error(`selector not understood: ${sel}`);
    consumed = token.lastIndex;
    const [, tag, id, cls, attr, op, v1, v2, v3, not, , pseudo] = m;
    const value = v1 ?? v2 ?? v3 ?? '';
    if (tag)
      parts.push((el) => el.localName.toLowerCase() === tag.toLowerCase());
    else if (id) parts.push((el) => el.id === id);
    else if (cls) parts.push((el) => el.classList.contains(cls));
    else if (attr)
      parts.push((el) => {
        const v = el.getAttribute(attr);
        if (v === null) return false;
        if (!op) return true;
        if (op === '=') return v === value;
        if (op === '*=') return v.includes(value);
        if (op === '^=') return v.startsWith(value);
        if (op === '$=') return v.endsWith(value);
        if (op === '|=') return v === value || v.startsWith(`${value}-`);
        return v.split(/\s+/).includes(value);
      });
    else if (not !== undefined) {
      const inner = compile(not);
      parts.push((el) => !inner(el, null));
    } else if (pseudo === 'first-child')
      parts.push((el) => el.parentElement?.firstElementChild === el);
    else if (pseudo === 'last-child')
      parts.push((el) => el.parentElement?.lastElementChild === el);
  }
  if (consumed !== sel.length)
    throw new Error(`selector not understood: ${sel}`);
  return (el) => parts.every((p) => p(el));
}

const COMPILED = new Map<string, Matcher>();

export function compile(selector: string): Matcher {
  const known = COMPILED.get(selector);
  if (known) return known;
  const alternatives = selector.split(/,(?![^(]*\))/).map((s) => s.trim());
  const rules = alternatives.map((alt): Matcher => {
    const pieces = alt
      .replace(/\s*>\s*/g, ' > ')
      .split(/\s+(?![^(]*\))/)
      .filter(Boolean);
    const steps: { test: Simple; child: boolean }[] = [];
    let child = false;
    for (const p of pieces) {
      if (p === '>') {
        child = true;
        continue;
      }
      steps.push({ test: simple(p), child });
      child = false;
    }
    const fits = (el: Element, i: number, scope: Element | null): boolean => {
      if (!steps[i].test(el)) return false;
      if (i === 0) return true;
      for (
        let up = el.parentElement;
        up && up !== scope;
        up = up.parentElement
      ) {
        if (fits(up, i - 1, scope)) return true;
        if (steps[i].child) return false;
      }
      return false;
    };
    return (el, scope) => fits(el, steps.length - 1, scope);
  });
  const rule: Matcher = (el, scope) => rules.some((r) => r(el, scope));
  COMPILED.set(selector, rule);
  return rule;
}

export type Drawn = readonly [string, ...unknown[]];
export type Recorder = { calls: Drawn[]; canvas: CanvasElement } & Record<
  string,
  unknown
>;

function plain(v: unknown): unknown {
  if (typeof v === 'number') return Math.round(v * 1e6) / 1e6;
  if (v instanceof FakePath)
    return `path:${fingerprint(JSON.stringify(v.calls))}`;
  if (v instanceof Uint8ClampedArray)
    return `bytes:${createHash('sha256').update(v).digest('hex').slice(0, 16)}`;
  if (v instanceof CanvasElement) return 'canvas';
  if (
    v &&
    typeof v === 'object' &&
    'data' in v &&
    v.data instanceof Uint8ClampedArray
  )
    return plain(v.data);
  if (Array.isArray(v)) return v.map(plain);
  return v;
}

function recorder(canvas: CanvasElement): Recorder {
  const calls: Drawn[] = [];
  const state: Record<string, unknown> = {
    font: '10px sans-serif',
    globalAlpha: 1,
    lineWidth: 1,
  };
  const base = { calls, canvas };
  const gradient = (kind: string, args: unknown[]) => {
    const g = { kind, args: args.map(plain), stops: [] as unknown[] };
    return Object.assign(g, {
      addColorStop: (at: number, colour: string) =>
        g.stops.push([plain(at), colour]),
    });
  };
  return new Proxy(base as Recorder, {
    get(target, key) {
      if (typeof key !== 'string') return undefined;
      if (key in target) return Reflect.get(target, key);
      if (key === 'measureText')
        return (s: string) => {
          const size = Number(
            /(\d+(?:\.\d+)?)px/.exec(String(state.font))?.[1] ?? 10
          );
          return { width: s.length * size * 0.52 };
        };
      if (key === 'createLinearGradient' || key === 'createRadialGradient')
        return (...args: unknown[]) => gradient(key, args);
      if (key === 'createPattern') return () => ({ pattern: true });
      if (key === 'createImageData')
        return (w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        });
      if (key === 'getImageData')
        return (_x: number, _y: number, w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        });
      if (key === 'getLineDash') return () => state.lineDash ?? [];
      if (key === 'getTransform') return () => new FakeMatrix();
      if (key in state) return state[key];
      return (...args: unknown[]) => {
        if (key === 'setLineDash') state.lineDash = args[0];
        calls.push([key, ...args.map(plain)]);
      };
    },
    set(_, key, value) {
      if (typeof key !== 'string') return false;
      state[key] = value;
      calls.push([`${key}=`, plain(value)]);
      return true;
    },
  });
}

export class FakePath {
  calls: Drawn[] = [];
  constructor(d?: string | FakePath) {
    if (typeof d === 'string') this.calls.push(['d', d]);
    else if (d) this.calls.push(...d.calls);
    return new Proxy(this, {
      get(target, key) {
        if (typeof key !== 'string' || key in target)
          return Reflect.get(target, key);
        return (...args: unknown[]) =>
          target.calls.push([key, ...args.map(plain)]);
      },
    });
  }
}

export class FakeMatrix {
  steps: unknown[] = [];
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;
  then(step: unknown[]) {
    const m = new FakeMatrix();
    m.steps = [...this.steps, step];
    return m;
  }
  translate(x: number, y: number) {
    return this.then(['translate', plain(x), plain(y)]);
  }
  rotate(a: number) {
    return this.then(['rotate', plain(a)]);
  }
  scale(k: number, l?: number) {
    return this.then(['scale', plain(k), plain(l)]);
  }
  multiply(m: FakeMatrix) {
    return this.then(['multiply', m.steps]);
  }
}

export class FakeEffect {
  target: Element;
  frames: Keyframe[] | PropertyIndexedKeyframes;
  timing: {
    delay: number;
    duration: number;
    iterations: number;
    endDelay: number;
  };
  constructor(
    target: Element,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    timing: {
      delay: number;
      duration: number;
      iterations: number;
      endDelay: number;
    }
  ) {
    this.target = target;
    this.frames = frames;
    this.timing = timing;
  }
  getComputedTiming() {
    const { delay, duration, iterations, endDelay } = this.timing;
    const active = iterations === Infinity ? Infinity : duration * iterations;
    return {
      delay,
      duration,
      iterations,
      endDelay,
      activeDuration: active,
      endTime: Math.max(0, delay + active + endDelay),
    };
  }
  getKeyframes() {
    return Array.isArray(this.frames) ? this.frames : [this.frames];
  }
  getTiming() {
    return this.timing;
  }
}

const timingOf = (o: KeyframeAnimationOptions) => ({
  delay: o.delay ?? 0,
  duration: typeof o.duration === 'number' ? o.duration : 0,
  iterations: o.iterations ?? 1,
  endDelay: o.endDelay ?? 0,
});

export class FakeAnimation extends Target {
  effect: FakeEffect;
  playState: AnimationPlayState = 'running';
  startTime: number;
  playbackRate = 1;
  id: string;
  began = false;
  onfinish: ((e: unknown) => void) | null = null;
  oncancel: ((e: unknown) => void) | null = null;
  finished: Promise<FakeAnimation>;
  done: (a: FakeAnimation) => void = () => undefined;
  fail: (e: unknown) => void = () => undefined;
  constructor(
    el: Element,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    o: KeyframeAnimationOptions
  ) {
    super();
    this.effect = new FakeEffect(el, frames, timingOf(o));
    this.id = o.id ?? '';
    this.startTime = current?.time ?? 0;
    this.finished = this.promise();
  }
  promise(): Promise<FakeAnimation> {
    const p = new Promise<FakeAnimation>((done, fail) => {
      this.done = done;
      this.fail = fail;
    });
    p.catch(() => undefined);
    return p;
  }
  get currentTime(): number | null {
    if (this.playState === 'idle') return null;
    if (this.playState === 'finished')
      return this.effect.getComputedTiming().endTime;
    return (current?.time ?? 0) - this.startTime;
  }
  get pending(): boolean {
    return false;
  }
  get endless(): boolean {
    return this.effect.getComputedTiming().endTime === Infinity;
  }
  get endsAt(): number {
    return this.startTime + this.effect.getComputedTiming().endTime;
  }
  get beginsAt(): number {
    return this.startTime + this.effect.timing.delay;
  }
  live(): boolean {
    return this.playState === 'running' || this.playState === 'paused';
  }
  started(): void {}
  ended(): void {
    const e = new FakeEvent('finish');
    this.onfinish?.(e);
    this.dispatchEvent(e);
  }
  finish() {
    if (this.endless)
      throw new Error('an endless animation cannot be finished');
    if (this.playState === 'finished') return;
    if (!this.began) {
      this.began = true;
      this.started();
    }
    this.playState = 'finished';
    this.done(this);
    this.ended();
  }
  cancel() {
    if (this.playState === 'idle') return;
    this.playState = 'idle';
    this.fail(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    this.finished = this.promise();
    const e = new FakeEvent('cancel');
    this.oncancel?.(e);
    this.dispatchEvent(e);
  }
  pause() {
    if (this.playState === 'running') this.playState = 'paused';
  }
  play() {
    if (this.playState === 'paused') this.playState = 'running';
  }
  persist() {}
  commitStyles() {}
  reverse() {}
  updatePlaybackRate(r: number) {
    this.playbackRate = r;
  }
}

export class CssAnimation extends FakeAnimation {
  animationName: string;
  constructor(el: Element, name: string, timing: KeyframeAnimationOptions) {
    super(el, [], timing);
    this.animationName = name;
  }
  override started() {
    this.effect.target.dispatchEvent(
      new FakeAnimationEvent('animationstart', {
        animationName: this.animationName,
      })
    );
  }
  override ended() {
    this.effect.target.dispatchEvent(
      new FakeAnimationEvent('animationend', {
        animationName: this.animationName,
        elapsedTime: this.effect.getComputedTiming().activeDuration / 1000,
      })
    );
  }
  override cancel() {
    const was = this.playState;
    super.cancel();
    if (was === 'running' || was === 'paused')
      this.effect.target.dispatchEvent(
        new FakeAnimationEvent('animationcancel', {
          animationName: this.animationName,
        })
      );
  }
}

export class CssTransition extends FakeAnimation {
  transitionProperty: string;
  to: string;
  constructor(
    el: Element,
    property: string,
    to: string,
    timing: KeyframeAnimationOptions
  ) {
    super(el, [], timing);
    this.transitionProperty = property;
    this.to = to;
  }
  override started() {
    this.effect.target.dispatchEvent(
      new FakeTransitionEvent('transitionstart', {
        propertyName: this.transitionProperty,
      })
    );
  }
  override ended() {
    this.effect.target.dispatchEvent(
      new FakeTransitionEvent('transitionend', {
        propertyName: this.transitionProperty,
        elapsedTime: this.effect.timing.duration / 1000,
      })
    );
  }
}

const TRANSITIONED = [
  'opacity',
  'transform',
  'filter',
  'fill',
  'translate',
  'scale',
  'rotate',
  'stroke-width',
];
const INITIAL: Record<string, string> = {
  opacity: '1',
  transform: 'none',
  filter: 'none',
  fill: 'black',
  translate: 'none',
  scale: 'none',
  rotate: 'none',
  'stroke-width': '1',
  display: 'inline',
  overflow: 'visible',
  'touch-action': 'auto',
  'animation-name': 'none',
  'animation-duration': '0s',
  'animation-delay': '0s',
  'animation-iteration-count': '1',
  'transition-property': 'all',
  'transition-duration': '0s',
  'transition-delay': '0s',
  'pointer-events': 'auto',
  visibility: 'visible',
};
const INHERITED = new Set([
  'pointer-events',
  'visibility',
  'fill',
  'touch-action',
]);

type Computed = { custom: Map<string, string>; props: Map<string, string> };

const UA = parseSheet(
  '[hidden] { display: none } head, style, script, defs { display: none }',
  -100000
);

export class FakeDocument extends FakeNode {
  documentElement: Element;
  head: Element;
  body: Element;
  activeElement: Element | null = null;
  animations: FakeAnimation[] = [];
  touched = new Set<FakeNode>();
  whole = true;
  time = 0;
  hiddenNow = false;
  layout: (el: Element) => Rect = (el) => this.placed(el);
  pointAt: (x: number, y: number) => Element | null = () => null;
  copied: string[] = [];
  sheetText = '';
  rules = new Map<string, Rule[]>();
  keyframes = new Set<string>();
  cache = new Map<Element, Computed>();
  timeline = {
    get currentTime(): number {
      return current?.time ?? 0;
    },
  };
  constructor() {
    super();
    this.documentElement = new HTMLElementish('html');
    this.head = new HTMLElementish('head');
    this.body = new HTMLElementish('body');
    this.childNodes = [this.documentElement];
    this.documentElement.parentNode = this;
    this.documentElement.childNodes = [this.head, this.body];
    this.head.parentNode = this.body.parentNode = this.documentElement;
    this.activeElement = this.body;
  }
  override parentTarget(): Target | null {
    return win;
  }
  get hidden(): boolean {
    return this.hiddenNow;
  }
  get visibilityState(): DocumentVisibilityState {
    return this.hiddenNow ? 'hidden' : 'visible';
  }
  createElement(name: string): Element {
    return make(name, false);
  }
  createElementNS(ns: string, name: string): Element {
    return make(name, ns === SVG_NS);
  }
  createTextNode(s: string): TextNode {
    return new TextNode(s);
  }
  createDocumentFragment(): Fragment {
    return new Fragment();
  }
  getElementById(id: string): Element | null {
    return this.documentElement.querySelector(`#${id}`);
  }
  querySelector(s: string): Element | null {
    return this.documentElement.matches(s)
      ? this.documentElement
      : this.documentElement.querySelector(s);
  }
  querySelectorAll(s: string): Element[] {
    return [
      ...(this.documentElement.matches(s) ? [this.documentElement] : []),
      ...this.documentElement.querySelectorAll(s),
    ];
  }
  elementFromPoint(x: number, y: number): Element | null {
    return this.pointAt(x, y);
  }
  execCommand(name: string): boolean {
    if (name === 'copy') {
      const el = this.activeElement;
      if (el instanceof InputElement) this.copied.push(el.value);
    }
    return true;
  }
  track(a: FakeAnimation) {
    this.animations.push(a);
  }
  relevant(): FakeAnimation[] {
    return this.animations.filter(
      (a) =>
        a.effect.target.isConnected &&
        (a.live() || (a instanceof CssAnimation && a.playState === 'finished'))
    );
  }
  getAnimations(): Animation[] {
    this.flush();
    return this.relevant() as unknown as Animation[];
  }

  touch(n: FakeNode) {
    this.touched.add(n);
    if (
      n === this.head ||
      (n instanceof Element && n.localName === 'style') ||
      n.parentElement?.localName === 'style'
    )
      this.whole = true;
  }

  get dirty(): boolean {
    return this.whole || this.touched.size > 0;
  }

  sheets() {
    const text = this.querySelectorAll('style')
      .map((s) => s.textContent)
      .join('\n');
    if (text === this.sheetText && this.rules.size > 0) return;
    this.sheetText = text;
    const sheet = parseSheet(text);
    this.keyframes = sheet.keyframes;
    this.rules = new Map();
    for (const r of [...UA.rules, ...sheet.rules]) {
      const list = this.rules.get(r.key) ?? [];
      list.push(r);
      this.rules.set(r.key, list);
    }
  }

  computed(el: Element): Computed {
    const known = this.cache.get(el);
    if (known) return known;
    const parent = el.parentElement ? this.computed(el.parentElement) : null;
    const keys = [
      '*',
      el.localName.toLowerCase(),
      ...(el.id ? [`#${el.id}`] : []),
      ...el.classList.all().map((c) => `.${c}`),
    ];
    const found = new Set<Rule>();
    for (const k of keys)
      for (const r of this.rules.get(k) ?? [])
        if (compile(r.selector)(el, null)) found.add(r);
    type Ranked = Decl & { rank: number; order: number };
    const ranked: Ranked[] = [];
    for (const r of found)
      for (const d of r.decls)
        ranked.push({ ...d, rank: r.specificity, order: r.order });
    let order = 1e9;
    for (const [prop, value] of el.style.props)
      ranked.push({ prop, value, important: false, rank: 1e7, order: order++ });
    ranked.sort(
      (a, b) =>
        Number(a.important) - Number(b.important) ||
        a.rank - b.rank ||
        a.order - b.order
    );
    const custom = new Map(parent?.custom ?? []);
    for (const d of ranked)
      if (d.prop.startsWith('--')) custom.set(d.prop, d.value);
    const look = (name: string) => custom.get(name);
    const props = new Map<string, string>();
    for (const p of INHERITED) {
      const v = parent?.props.get(p);
      if (v !== undefined) props.set(p, v);
    }
    for (const d of ranked) {
      if (d.prop.startsWith('--')) continue;
      for (const x of expand({ ...d, value: substitute(d.value, look) }))
        props.set(x.prop, x.value);
    }
    const out = { custom, props };
    this.cache.set(el, out);
    return out;
  }

  styleOf(el: Element): (prop: string) => string {
    const c = this.computed(el);
    return (prop) =>
      c.props.get(prop) ?? c.custom.get(prop) ?? INITIAL[prop] ?? '';
  }

  forget(el: Element) {
    this.cache.delete(el);
    for (const k of el.children) this.forget(k);
  }

  placed(el: Element): Rect {
    if (!el.isConnected || !this.shown(el))
      return { x: 0, y: 0, width: 0, height: 0 };
    const p = el.parentElement;
    const box =
      p && p !== this.documentElement && p !== this.body
        ? (p.rect ?? this.placed(p))
        : { x: 0, y: 0, width: VIEW.w, height: VIEW.h };
    const style = this.styleOf(el);
    const length = (prop: string, whole: number, fallback: number) => {
      const v = style(prop) || el.getAttribute(prop) || '';
      const n = parseFloat(v);
      if (!Number.isFinite(n)) return fallback;
      return v.trim().endsWith('%') ? (n / 100) * whole : n;
    };
    const width = length('width', box.width, box.width),
      height = length('height', box.height, box.height);
    return {
      x: box.x + length('left', box.width, 0),
      y: box.y + length('top', box.height, 0),
      width,
      height,
    };
  }

  shown(el: Element | null): boolean {
    for (let at = el; at; at = at.parentElement)
      if (this.styleOf(at)('display') === 'none') return false;
    return true;
  }

  flush() {
    if (!this.dirty) return;
    const whole = this.whole,
      touched = [...this.touched];
    this.whole = false;
    this.touched = new Set();
    if (whole) {
      this.sheets();
      this.cache.clear();
    }
    const els = new Set<Element>();
    for (const n of whole ? [this.documentElement] : touched) {
      const el = n instanceof Element ? n : n.parentElement;
      if (el) els.add(el);
    }
    const roots = [...els].filter((el) => {
      for (let up = el.parentElement; up; up = up.parentElement)
        if (els.has(up)) return false;
      return true;
    });
    for (const el of roots) this.forget(el);
    const walk = (el: Element, shown: boolean) => {
      const style = this.styleOf(el);
      const rendered = shown && style('display') !== 'none';
      this.settle(el, rendered, style);
      for (const k of el.children) walk(k, rendered);
    };
    const gone = (el: Element) => {
      this.settle(el, false, () => '');
      for (const k of el.children) gone(k);
    };
    for (const el of roots)
      if (el.isConnected) walk(el, this.shown(el.parentElement));
      else gone(el);
    this.animations = this.animations.filter(
      (a) =>
        a.live() ||
        (a instanceof CssAnimation &&
          a.playState === 'finished' &&
          a.effect.target.isConnected)
    );
  }

  settle(el: Element, rendered: boolean, style: (prop: string) => string) {
    const m = el.motion;
    const wanted = rendered
      ? motions(style).filter((x) => this.keyframes.has(x.name))
      : [];
    const names = new Set(wanted.map((x) => x.name));
    for (const [name, a] of m.css)
      if (!names.has(name) || a.playState === 'idle') {
        a.cancel();
        m.css.delete(name);
      }
    for (const x of wanted)
      if (!m.css.has(x.name)) {
        const a = new CssAnimation(el, x.name, {
          duration: x.duration,
          delay: x.delay,
          iterations: x.iterations,
        });
        m.css.set(x.name, a);
        this.track(a);
      }
    if (!rendered) {
      for (const [p, t] of m.moving) {
        t.cancel();
        m.moving.delete(p);
      }
      m.last = null;
      return;
    }
    const now = new Map(TRANSITIONED.map((p) => [p, style(p)]));
    const specs = transitions(style);
    if (m.last)
      for (const p of TRANSITIONED) {
        const before = m.last.get(p),
          after = now.get(p)!;
        if (before === after) continue;
        const spec =
          specs.find((s) => s.property === p) ??
          specs.find((s) => s.property === 'all');
        const running = m.moving.get(p);
        if (running && running.to === after && running.live()) continue;
        running?.cancel();
        m.moving.delete(p);
        if (!spec || spec.duration + spec.delay <= 0) continue;
        const t = new CssTransition(el, p, after, {
          duration: spec.duration,
          delay: spec.delay,
        });
        m.moving.set(p, t);
        this.track(t);
      }
    m.last = now;
  }

  advance(t: number) {
    this.time = Math.max(this.time, t);
    this.flush();
    const due = (a: FakeAnimation) =>
      a.playState === 'running' && !a.endless && a.endsAt <= this.time;
    for (const a of [...this.animations]) {
      if (a.playState !== 'running' || a.began) continue;
      if (a.beginsAt <= this.time) {
        a.began = true;
        a.started();
      }
    }
    const ending = this.animations
      .filter(due)
      .sort((a, b) => a.endsAt - b.endsAt);
    for (const a of ending) if (due(a)) a.finish();
  }

  pendingUntil(): number {
    return Math.min(
      ...this.animations
        .filter((a) => a.playState === 'running' && !a.endless)
        .map((a) => a.endsAt),
      Infinity
    );
  }
}

class Window extends Target {}
let win = new Window();
let current: FakeDocument | null = null;
const doc = (): FakeDocument => {
  if (!current) throw new Error('no stand-in document installed');
  return current;
};

export function computedStyle(el: Element) {
  const d = doc();
  d.flush();
  const style = d.styleOf(el);
  const read = (prop: string) => {
    const v = style(prop);
    if (
      prop === 'animation-duration' ||
      prop === 'animation-delay' ||
      prop === 'transition-duration'
    )
      return v
        .split(',')
        .map((x) => seconds(x.trim()))
        .join(', ');
    return v;
  };
  return new Proxy(
    { getPropertyValue: read },
    {
      get(target, key) {
        if (key === 'getPropertyValue') return target.getPropertyValue;
        if (typeof key !== 'string') return undefined;
        return read(kebab(key));
      },
    }
  );
}

type Frame = (t: number) => void;

export type Page = {
  document: FakeDocument;
  window: Target;
  storage: Map<string, string>;
  frames: Map<number, Frame>;
  size(w: number, h: number, dpr?: number): void;
  hide(on: boolean): void;
  frame(t: number): void;
};

const VIEW = { w: 1180, h: 820, dpr: 1 };

export function installDom(
  o: { w?: number; h?: number; dpr?: number; search?: string } = {}
): Page {
  current = new FakeDocument();
  win = new Window();
  VIEW.w = o.w ?? 1180;
  VIEW.h = o.h ?? 820;
  VIEW.dpr = o.dpr ?? 1;
  const storage = new Map<string, string>();
  const frames = new Map<number, Frame>();
  let asked = 0;
  const g = globalThis as unknown as Record<string, unknown>;
  Object.assign(g, {
    document: current,
    window: globalThis,
    self: globalThis,
    Node: FakeNode,
    Text: TextNode,
    Element,
    HTMLElement: HTMLElementish,
    HTMLDivElement: DivElement,
    HTMLInputElement: InputElement,
    HTMLTextAreaElement: TextAreaElement,
    HTMLButtonElement: ButtonElement,
    HTMLCanvasElement: CanvasElement,
    SVGElement: SvgElement,
    SVGSVGElement: SvgElement,
    SVGGElement: SvgElement,
    DocumentFragment: Fragment,
    UIEvent: FakeEvent,
    PointerEvent: FakePointerEvent,
    MouseEvent: FakePointerEvent,
    WheelEvent: FakeWheelEvent,
    KeyboardEvent: FakeKeyboardEvent,
    AnimationEvent: FakeAnimationEvent,
    TransitionEvent: FakeTransitionEvent,
    Animation: FakeAnimation,
    CSSAnimation: CssAnimation,
    CSSTransition: CssTransition,
    KeyframeEffect: FakeEffect,
    Path2D: FakePath,
    DOMMatrix: FakeMatrix,
    getComputedStyle: computedStyle,
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
    dispatchEvent: win.dispatchEvent.bind(win),
    requestAnimationFrame: (fn: Frame) => {
      frames.set(++asked, fn);
      return asked;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    scrollTo: () => undefined,
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, String(v)),
      removeItem: (k: string) => storage.delete(k),
      clear: () => storage.clear(),
      get length() {
        return storage.size;
      },
      key: (i: number) => [...storage.keys()][i] ?? null,
    },
    location: {
      search: o.search ?? '',
      pathname: '/',
      href: `http://localhost/${o.search ?? ''}`,
      replace: () => undefined,
      reload: () => undefined,
    },
  });
  for (const [k, read] of [
    ['innerWidth', () => VIEW.w],
    ['innerHeight', () => VIEW.h],
    ['devicePixelRatio', () => VIEW.dpr],
  ] as const)
    Object.defineProperty(g, k, { configurable: true, get: read });
  return {
    document: current,
    window: win,
    storage,
    frames,
    size(w, h, dpr = VIEW.dpr) {
      VIEW.w = w;
      VIEW.h = h;
      VIEW.dpr = dpr;
      win.dispatchEvent(new FakeEvent('resize'));
    },
    hide(on) {
      doc().hiddenNow = on;
      doc().dispatchEvent(new FakeEvent('visibilitychange'));
    },
    frame(t) {
      doc().advance(t);
      const due = [...frames];
      frames.clear();
      for (const [, fn] of due) fn(t);
      doc().flush();
    },
  };
}

export const fingerprint = (s: string): string =>
  createHash('sha256').update(s).digest('hex').slice(0, 16);

export const tree = (el: unknown): string => serialise(el as FakeNode);

export function animating(root?: unknown): FakeAnimation[] {
  doc().flush();
  return doc().animations.filter(
    (a) =>
      a.playState === 'running' &&
      !a.endless &&
      (root === undefined || (root as FakeNode).contains(a.effect.target))
  );
}

export function finishAll(): number {
  const d = doc();
  d.flush();
  let n = 0;
  for (const a of [...d.animations])
    if (a.playState === 'running' && !a.endless) {
      a.finish();
      n++;
    }
  return n;
}

export function pointer(
  el: unknown,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  o: PointerInit = {}
): FakePointerEvent {
  const e = new FakePointerEvent(type, o);
  (el as Element).dispatchEvent(e);
  return e;
}

export function canvasCalls(el: unknown): Drawn[] {
  return (el as CanvasElement).ctx?.calls ?? [];
}

export function byTap(name: string, root?: unknown): Element | null {
  const r = (root as Element | undefined) ?? doc().documentElement;
  return r.querySelector(`[data-tap="${name}"]`);
}
