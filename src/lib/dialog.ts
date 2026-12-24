/**
 * Pure keyboard focus-trap and Escape-close logic for AccessibleModal.
 * Extracted so keyboard Tab, Shift+Tab wrap, and Escape handling are directly unit-tested.
 */
export function shouldCloseDialogOnKey(key: string): boolean {
  return key === 'Escape' || key === 'Esc';
}

/**
 * Given `count` focusable elements inside an open dialog, the `currentIndex` (-1 if focus drifted outside),
 * and `shiftKey`, returns the target index to focus when `Tab` should be intercepted & wrapped,
 * or `null` if native Tab advancement within the dialog can proceed normally.
 */
export function computeFocusWrapIndex(
  count: number,
  currentIndex: number,
  shiftKey: boolean
): number | null {
  if (count <= 0) return null;
  if (count === 1) return 0;

  if (currentIndex === -1) {
    return shiftKey ? count - 1 : 0;
  }

  if (shiftKey && currentIndex === 0) {
    return count - 1;
  }

  if (!shiftKey && currentIndex === count - 1) {
    return 0;
  }

  return null;
}
