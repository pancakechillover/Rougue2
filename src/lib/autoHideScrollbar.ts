const HIDE_DELAY_MS = 800;
const ACTIVE_CLASS = 'scrollbar-active';

const timers = new WeakMap<Element, number>();

function handleScroll(e: Event) {
  const target = e.target;
  if (!(target instanceof Element)) return;
  if (!target.matches('.custom-scrollbar, .show-scrollbar')) return;

  target.classList.add(ACTIVE_CLASS);

  const prev = timers.get(target);
  if (prev !== undefined) window.clearTimeout(prev);

  const timer = window.setTimeout(() => {
    target.classList.remove(ACTIVE_CLASS);
    timers.delete(target);
  }, HIDE_DELAY_MS);
  timers.set(target, timer);
}

let installed = false;

export function installAutoHideScrollbar() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
}
