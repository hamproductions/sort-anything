/**
 * For places where a swipe belongs to the app and nothing scrolls. Otherwise Chrome on Android goes on playing a quick
 * swipe for about a second after the finger left, and swallows every tap in that time, wherever it lands. Given as a `ref`.
 */
const slop = 8;

const listen = (element: HTMLElement | null, owns: () => boolean) => {
  if (!element) return;
  let from: Touch | undefined;
  const start = ({ touches }: TouchEvent) => {
    from = touches[0];
  };
  const move = (event: TouchEvent) => {
    const [touch] = event.touches;
    if (!event.cancelable || !from || event.touches.length > 1) return;
    if (Math.hypot(touch.clientX - from.clientX, touch.clientY - from.clientY) <= slop) return;
    if (owns()) event.preventDefault();
  };
  element.addEventListener('touchstart', start, { passive: true });
  element.addEventListener('touchmove', move, { passive: false });
  return () => {
    element.removeEventListener('touchstart', start);
    element.removeEventListener('touchmove', move);
  };
};

const pageFits = () => document.documentElement.scrollHeight <= window.innerHeight;

export const ownSwipes = (element: HTMLElement | null) => listen(element, () => true);

/** With large text or a small window the page has to scroll, and then the swipe is the browser's. */
export const ownSwipesIfPageFits = (element: HTMLElement | null) => listen(element, pageFits);
