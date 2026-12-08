import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './Button';
import { animateElement, motion } from '../styles/motion';
import { useAndroidBack } from '../native/back';

export function Modal({ title, onClose, children, className = '', headerAction, canClose, dirty = false, closeText, layout = 'sheet', hideHeader = false, onAndroidBack }: {
  title: string; onClose: () => void; children: ReactNode | ((requestClose: () => void) => ReactNode); className?: string; headerAction?: ReactNode; canClose?: () => boolean; dirty?: boolean;
  closeText?: string; layout?: 'sheet' | 'confirm'; hideHeader?: boolean; onAndroidBack?: () => boolean;
}) {
  const [confirmClose, setConfirmClose] = useState(false);
  const warning = useRef<HTMLDivElement>(null);
  const beforeWarning = useRef<HTMLElement | null>(null);
  useEffect(() => { if (confirmClose) warning.current?.focus(); }, [confirmClose]);
  const backdrop = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const activeAnimations = useRef<Animation[]>([]);
  const mounted = useRef(true);
  const closing = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const canCloseRef = useRef(canClose);
  canCloseRef.current = canClose;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const runCloseAnimation = useCallback(async () => {
    if (closing.current || canCloseRef.current?.() === false) return;
    closing.current = true;
    const panelEl = panel.current;
    const backdropEl = backdrop.current;
    const panelStyle = panelEl ? getComputedStyle(panelEl) : null;
    const backdropStyle = backdropEl ? getComputedStyle(backdropEl) : null;
    const startPanelOpacity = panelStyle ? Number(panelStyle.opacity) : 1;
    const startPanelTransform = panelStyle && panelStyle.transform !== 'none' ? panelStyle.transform : 'translate3d(0, 0, 0)';
    const startBackdropOpacity = backdropStyle ? Number(backdropStyle.opacity) : 1;

    activeAnimations.current.forEach(anim => anim.cancel());
    activeAnimations.current = [];

    const endTransform = layout === 'sheet' ? 'translate3d(0, 24px, 0)' : 'translate3d(0, 8px, 0)';
    const panelAnim = animateElement(
      panelEl,
      [{ opacity: startPanelOpacity, transform: startPanelTransform }, { opacity: 0, transform: endTransform }],
      motion.modalExit,
      motion.exitEasing,
      'forwards',
    );
    const backdropAnim = animateElement(
      backdropEl,
      [{ opacity: startBackdropOpacity }, { opacity: 0 }],
      motion.modalExit,
      motion.exitEasing,
      'forwards',
    );
    const running = [panelAnim, backdropAnim].filter((a): a is Animation => Boolean(a));
    activeAnimations.current = running;
    if (running.length) await Promise.all(running.map(a => a.finished.catch(() => {})));
    if (!mounted.current) return;
    if (canCloseRef.current?.() === false) {
      running.forEach(a => a.cancel());
      activeAnimations.current = [];
      closing.current = false;
      return;
    }
    closeRef.current();
  }, [layout]);

  const close = useCallback(async () => {
    if (closing.current || canCloseRef.current?.() === false) return;
    if (dirtyRef.current) {
      if (!warning.current) beforeWarning.current = document.activeElement as HTMLElement | null;
      setConfirmClose(true);
      return;
    }
    await runCloseAnimation();
  }, [runCloseAnimation]);

  useAndroidBack('overlay', true, () => {
    if (closing.current || canCloseRef.current?.() === false) return;
    if (confirmClose) {
      setConfirmClose(false);
      panel.current?.focus({ preventScroll: true });
      return;
    }
    if (!onAndroidBack?.()) void close();
  });

  useEffect(() => {
    mounted.current = true;
    const previous = document.activeElement as HTMLElement | null;
    const element = panel.current!;
    const panelFrames = layout === 'sheet'
      ? [{ opacity: 0, transform: 'translate3d(0, 28px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }]
      : [{ opacity: 0, transform: 'translate3d(0, 8px, 0)' }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }];
    const openAnims = [
      animateElement(backdrop.current, [{ opacity: 0 }, { opacity: 1 }], motion.modal, motion.easing),
      animateElement(element, panelFrames, motion.modal, motion.easing),
    ].filter((a): a is Animation => Boolean(a));
    activeAnimations.current = openAnims;
    element.focus({ preventScroll: true });
    const timer = window.setTimeout(() => {
      if (!mounted.current || document.activeElement !== element) return;
      const input = element.querySelector<HTMLElement>('[data-autofocus]');
      (input ?? element.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    }, motion.modal);
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); void close(); }
      if (event.key !== 'Tab') return;
      const items = Array.from(element.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), summary:first-of-type, [tabindex="0"]')).filter(item => item.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      if (!items.includes(document.activeElement as HTMLElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', handleKeys);
    return () => {
      mounted.current = false;
      activeAnimations.current.forEach(a => a.cancel());
      activeAnimations.current = [];
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeys);
      previous?.focus({ preventScroll: true });
    };
  }, [close, layout]);

  const portalTarget = typeof document !== 'undefined' ? (document.querySelector('.phone') ?? document.body) : null;
  const content = <div ref={backdrop} className={`modal-backdrop modal-backdrop--${layout}`} onClick={event => { if (event.target === event.currentTarget) void close(); }}>
    <section ref={panel} tabIndex={-1} className={`modal modal--${layout} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
      {!hideHeader && <header className="modal-header"><h2>{title}</h2>{headerAction}<button type="button" className="icon-button" aria-label={closeText ?? '关闭弹窗'} onClick={() => void close()}>{closeText ?? <X size={18}/>}</button></header>}
      {confirmClose && <div ref={warning} tabIndex={-1} className="unsaved-warning" role="alert"><p>还有未保存的修改，是否放弃？</p><div className="confirm-actions"><Button variant="soft" onClick={() => {
        setConfirmClose(false);
        const previous = beforeWarning.current;
        (previous && panel.current?.contains(previous) ? previous : panel.current)?.focus();
      }}>继续编辑</Button><Button variant="danger" onClick={() => { void runCloseAnimation(); }}>放弃修改</Button></div></div>}
      {typeof children === 'function' ? children(() => void close()) : children}
    </section>
  </div>;

  return portalTarget ? createPortal(content, portalTarget) : content;
}
