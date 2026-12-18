type SaveHandler = () => void;

const handlers: SaveHandler[] = [];

export function registerSaveShortcut(handler: SaveHandler) {
  handlers.push(handler);
  return () => {
    const index = handlers.lastIndexOf(handler);
    if (index >= 0) handlers.splice(index, 1);
  };
}

const SAVE_LABEL_RE = /^(save\b.*|confirm & save|finish & save|confirm add|add record|add interval|apply & recalculate.*|confirm & recalculate.*)$/i;
const SAVE_HINT_RE = /\bsave\b/i;

function isUsable(el: HTMLElement) {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findSaveButton(): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"]'));
  for (let i = candidates.length - 1; i >= 0; i--) {
    const el = candidates[i];
    if (!isUsable(el)) continue;
    if (el.hasAttribute('data-save-shortcut')) return el;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text && SAVE_LABEL_RE.test(text)) return el;
    const label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
    if (label && SAVE_HINT_RE.test(label)) return el;
  }
  return null;
}

function handleKeyDown(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat) return;
  if (e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  const button = findSaveButton();
  if (button) {
    button.click();
    return;
  }
  const custom = handlers[handlers.length - 1];
  if (custom) custom();
}

let installed = false;

export function installSaveShortcut() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  window.addEventListener('keydown', handleKeyDown);
}
