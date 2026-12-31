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
