import { t } from './i18n.mjs';

const MIN = { left: 220, right: 280 };
const STORAGE_KEY = 'ph-sidebar-widths:v1';

// One shared pixel budget; dragging an edge never pushes the opposite sidebar.
export function sidebarLayout(width, preferred = {}, activeSide = null, showRight = true, compact = width <= 800) {
  if (!Number.isFinite(width) || width <= 0 || compact) return { desktop: false, left: 0, right: 0 };
  const budget = Math.floor(width * .75), minRight = showRight ? MIN.right : 0;
  const defaults = width <= 1200 ? { left: 240, right: 280 } : { left: 280, right: 320 };
  const clamp = (side, min, max) => Math.max(min, Math.min(max, Math.round(Number.isFinite(preferred?.[side]) ? preferred[side] : defaults[side])));
  let left = clamp('left', MIN.left, budget - minRight);
  let right = showRight ? clamp('right', MIN.right, budget - MIN.left) : 0;
  if (left + right > budget) {
    if (activeSide === 'left') left = budget - right;
    else if (activeSide === 'right') right = budget - left;
    else {
      // Window shrink / returning to work: share space above readable minimums.
      const extra = budget - MIN.left - minRight;
      left = MIN.left + Math.floor(extra * (left - MIN.left) / (left + right - MIN.left - minRight));
      right = budget - left;
    }
  }
  return { desktop: true, left, right, minLeft: MIN.left, minRight, maxLeft: budget - right, maxRight: showRight ? budget - left : 0, budget };
}

export function initSidebarResize(shell) {
  const handles = { left: shell.querySelector('#resize-left'), right: shell.querySelector('#resize-right') };
  let preferred = {}, layout, drag = null;
  try { preferred = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}; } catch { /* Defaults remain usable. */ }
  const persist = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferred)); } catch { /* Resize still works without storage. */ } };
  const apply = (candidate = preferred, side = null) => {
    // CSS breakpoints use the viewport, but the 75% budget excludes its scrollbar.
    layout = sidebarLayout(shell.getBoundingClientRect().width, candidate, side, shell.dataset.layout === 'work', window.matchMedia('(max-width: 800px)').matches);
    for (const [key, handle] of Object.entries(handles)) {
      handle.hidden = !layout.desktop || (key === 'right' && shell.dataset.layout !== 'work');
      if (handle.hidden) continue;
      shell.style.setProperty(key === 'left' ? '--rail-width' : '--inspector-width', `${layout[key]}px`);
      const suffix = key === 'left' ? 'Left' : 'Right';
      handle.setAttribute('aria-valuemin', layout[`min${suffix}`]);
      handle.setAttribute('aria-valuemax', layout[`max${suffix}`]);
      handle.setAttribute('aria-valuenow', layout[key]);
      handle.setAttribute('aria-valuetext', t('{0} pixels · {1}% of the workspace', layout[key], Math.round(layout[key] / shell.getBoundingClientRect().width * 100)));
    }
    return layout;
  };
  const remember = () => { preferred = { ...preferred, left: layout.left, ...(shell.dataset.layout === 'work' ? { right: layout.right } : {}) }; };
  const finish = (commit) => {
    if (!drag) return;
    const previous = drag; drag = null;
    if (commit) persist(); else { preferred = previous.before; apply(); }
    delete shell.dataset.resizing;
    if (previous.handle.hasPointerCapture(previous.pointerId)) previous.handle.releasePointerCapture(previous.pointerId);
  };
  for (const [side, handle] of Object.entries(handles)) {
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag || !layout.desktop) return;
      event.preventDefault(); handle.focus({ preventScroll: true });
      drag = { side, handle, pointerId: event.pointerId, x: event.clientX, initial: { ...layout }, before: preferred };
      shell.dataset.resizing = side; handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      const delta = (event.clientX - drag.x) * (side === 'left' ? 1 : -1);
      apply({ ...drag.initial, [side]: drag.initial[side] + delta }, side); remember();
    });
    handle.addEventListener('pointerup', event => { if (drag?.pointerId === event.pointerId) finish(true); });
    handle.addEventListener('pointercancel', () => finish(false));
    handle.addEventListener('lostpointercapture', () => finish(false));
    handle.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drag) { event.preventDefault(); finish(false); return; }
      if (drag || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const suffix = side === 'left' ? 'Left' : 'Right', step = event.shiftKey ? 40 : 10;
      const next = event.key === 'Home' ? layout[`min${suffix}`] : event.key === 'End' ? layout[`max${suffix}`] : layout[side] + (event.key === 'ArrowRight' ? step : -step) * (side === 'left' ? 1 : -1);
      apply({ ...layout, [side]: next }, side); remember(); persist();
    });
    handle.addEventListener('dblclick', () => { apply({ ...layout, [side]: undefined }, side); remember(); persist(); });
  }
  const update = () => { finish(false); apply(); };
  let observedWidth = shell.getBoundingClientRect().width;
  new ResizeObserver(() => {
    const width = shell.getBoundingClientRect().width;
    if (width !== observedWidth) { observedWidth = width; update(); }
  }).observe(shell);
  window.addEventListener('resize', update);
  window.addEventListener('blur', () => finish(false));
  apply();
  return { update };
}
