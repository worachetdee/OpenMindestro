export function consumeMapTap(event: TouchEvent) {
  if (event.cancelable && !event.touches.length) event.preventDefault();
}
