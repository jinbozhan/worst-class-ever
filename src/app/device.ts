/** 主要靠手指操作的设备 */
export function isTouch(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}
