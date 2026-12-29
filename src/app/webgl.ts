export function supportsWebgl2(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  // 立即释放，避免占用浏览器有限的上下文名额
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
}
