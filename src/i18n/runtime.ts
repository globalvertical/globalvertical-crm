'use client';

import type { Locale } from './config';
import { translateString } from './dictionary';

/**
 * Runtime copy deck.
 *
 * All UI strings were authored in Chinese. When the user switches to English we
 * translate the rendered DOM in place (text nodes + placeholders/aria labels),
 * keeping React's node identities untouched so state updates keep working. The
 * original Chinese is remembered so switching back restores it instantly.
 */

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'svg', 'SVG', 'PATH']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

interface State {
  locale: Locale;
  observer: MutationObserver | null;
  applying: boolean;
  scheduled: boolean;
  nodes: Array<{ node: Text; original: string }>;
  attrs: Array<{ element: Element; name: string; original: string }>;
  elements: Array<{ element: Element; original: string }>;
}

const state: State = {
  locale: 'zh',
  observer: null,
  applying: false,
  scheduled: false,
  nodes: [],
  attrs: [],
  elements: []
};

function rememberNode(node: Text, original: string) {
  if (state.nodes.length > 20000) return;
  if (!state.nodes.some((entry) => entry.node === node)) state.nodes.push({ node, original });
}

function preserveWhitespace(source: string, translated: string): string {
  const leading = /^\s*/.exec(source)?.[0] ?? '';
  const trailing = /\s*$/.exec(source)?.[0] ?? '';
  return `${leading}${translated}${trailing}`;
}

function translateTextValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const translated = translateString(trimmed);
  if (!translated || translated === trimmed) return null;
  return preserveWhitespace(value, translated);
}

function translateNode(node: Text) {
  const value = node.nodeValue ?? '';
  const translated = translateTextValue(value);
  if (!translated) return;
  rememberNode(node, value);
  node.nodeValue = translated;
}

function translateElement(el: Element) {
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return;
  if (el.closest('[data-no-i18n]')) return;

  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (!value) continue;
    const translated = translateTextValue(value);
    if (!translated) continue;
    if (!state.attrs.some((entry) => entry.element === el && entry.name === name)) {
      state.attrs.push({ element: el, name, original: value });
    }
    el.setAttribute(name, translated.trim());
  }

  const elementChildren = el.children.length;
  if (elementChildren === 0) {
    const full = el.textContent ?? '';
    const trimmed = full.trim();
    if (!trimmed) return;
    const translated = translateString(trimmed);
    if (!translated) {
      for (const child of Array.from(el.childNodes)) if (child.nodeType === Node.TEXT_NODE) translateNode(child as Text);
      return;
    }
    const textNodes = Array.from(el.childNodes).filter((child) => child.nodeType === Node.TEXT_NODE) as Text[];
    if (textNodes.length === 1) {
      const source = textNodes[0].nodeValue ?? '';
      const next = preserveWhitespace(source, translated);
      if (next !== source) {
        rememberNode(textNodes[0], source);
        textNodes[0].nodeValue = next;
      }
      return;
    }
    if (textNodes.length > 1) {
      const first = textNodes[0];
      const source = first.nodeValue ?? '';
      const next = preserveWhitespace(source, translated);
      rememberNode(first, source);
      first.nodeValue = next;
      for (const node of textNodes.slice(1)) {
        const rest = node.nodeValue ?? '';
        if (!rest) continue;
        rememberNode(node, rest);
        node.nodeValue = '';
      }
      if (!state.elements.some((entry) => entry.element === el)) state.elements.push({ element: el, original: trimmed });
      return;
    }
  }

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) translateNode(child as Text);
    else if (child.nodeType === Node.ELEMENT_NODE) translateElement(child as Element);
  }
}

function translateDocumentTitle(locale: Locale) {
  const title = document.title;
  if (locale === 'en') {
    const parts = title.split(' · ');
    const mapped = parts.map((part) => translateString(part) ?? part);
    const translated = mapped.join(' · ');
    if (translated !== title) {
      document.title = translated;
      document.documentElement.dataset.i18nTitle = title;
    }
  } else if (document.documentElement.dataset.i18nTitle) {
    document.title = document.documentElement.dataset.i18nTitle;
    delete document.documentElement.dataset.i18nTitle;
  }
}

function applyEnglish() {
  translateDocumentTitle('en');
  if (!document.body) return;
  for (const child of Array.from(document.body.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) translateNode(child as Text);
    else if (child.nodeType === Node.ELEMENT_NODE) translateElement(child as Element);
  }
}

function restoreChinese() {
  for (const entry of state.nodes) {
    try {
      if (entry.node.isConnected) entry.node.nodeValue = entry.original;
    } catch {
      /* node detached */
    }
  }
  for (const entry of state.attrs) {
    try {
      entry.element.setAttribute(entry.name, entry.original);
    } catch {
      /* element detached */
    }
  }
  state.nodes = [];
  state.attrs = [];
  state.elements = [];
  translateDocumentTitle('zh');
}

function run() {
  if (!document.body) return;
  state.applying = true;
  try {
    if (state.locale === 'en') applyEnglish();
    else restoreChinese();
  } finally {
    state.applying = false;
    document.documentElement.dataset.i18nReady = '1';
  }
}

function schedule() {
  if (state.scheduled) return;
  state.scheduled = true;
  window.setTimeout(() => {
    state.scheduled = false;
    run();
  }, 25);
}

let sweeper: number | null = null;

function startSweeper() {
  if (sweeper !== null) return;
  sweeper = window.setInterval(() => {
    if (state.locale === 'en' && !state.applying) run();
  }, 2000);
}

function stopSweeper() {
  if (sweeper !== null) {
    window.clearInterval(sweeper);
    sweeper = null;
  }
}

export function installI18n(locale: Locale): void {
  state.locale = locale;
  document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  document.documentElement.dataset.locale = locale;

  if (!state.observer && document.body) {
    state.observer = new MutationObserver(() => {
      if (state.locale !== 'en') return;
      // reschedule even while a translation pass is running so a React commit
      // that lands mid-pass is not missed
      schedule();
    });
    state.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  // wait a tick so React has committed the first paint
  window.setTimeout(() => {
    if (state.locale === 'en') {
      state.nodes = [];
      state.attrs = [];
      startSweeper();
    }
    run();
  }, 40);
}

export function switchI18n(locale: Locale): void {
  if (locale === 'zh') restoreChinese();
  state.locale = locale;
  document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  document.documentElement.dataset.locale = locale;
  if (locale === 'en') startSweeper();
  else stopSweeper();
  schedule();
}

export function currentI18nLocale(): Locale {
  return state.locale;
}
