export const motion = {
  press: 110,
  micro: 180,
  checkbox: 220,
  view: 240,
  modal: 260,
  modalExit: 190,
  list: 240,
  undo: 5000,
  swipe: 300,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  springEasing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  pressEasing: 'cubic-bezier(0.2, 0, 0, 1)',
  exitEasing: 'cubic-bezier(0.4, 0, 1, 1)',
};

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animateElement(
  element: Element | null,
  frames: Keyframe[],
  duration = motion.list,
  easing = motion.easing,
  fill: FillMode = 'none',
) {
  if (!element || reducedMotion() || !element.animate) return null;
  return element.animate(frames, { duration, easing, fill });
}

const flipAnimations = new WeakMap<Element, Animation>();

export function captureRects(elements: Iterable<Element>, limit = 24): Map<Element, DOMRect> {
  const rects = new Map<Element, DOMRect>();
  if (reducedMotion()) return rects;
  const viewH = window.innerHeight;
  let count = 0;
  for (const el of elements) {
    if (count >= limit) break;
    const rect = el.getBoundingClientRect();
    // Prioritize elements near or within the viewport so scrolled lists animate smoothly.
    if (rect.bottom < -120 || rect.top > viewH + 120) continue;
    rects.set(el, rect);
    count++;
  }
  return rects;
}

export function playFlip(before: Map<Element, DOMRect>, duration = motion.view) {
  if (reducedMotion() || before.size === 0) return;
  for (const [el] of before) {
    const prevAnim = flipAnimations.get(el);
    if (prevAnim) {
      prevAnim.cancel();
      flipAnimations.delete(el);
    }
  }
  for (const [el, prev] of before) {
    if (!el.isConnected) continue;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    const anim = animateElement(
      el,
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ],
      duration,
      motion.easing,
    );
    if (anim) {
      flipAnimations.set(el, anim);
      void anim.finished.catch(() => {}).finally(() => {
        if (flipAnimations.get(el) === anim) flipAnimations.delete(el);
      });
    }
  }
}
