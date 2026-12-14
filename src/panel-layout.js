// Keep the preferred gaps independent of temporary viewport constraints.
export function panelAnchor(x, y, width, height, viewportWidth, viewportHeight) {
  const right = viewportWidth - width - x;
  const bottom = viewportHeight - height - y;
  return {
    ...(x <= right ? {left: x} : {right}),
    ...(y <= bottom ? {top: y} : {bottom})
  };
}

export function panelPosition(anchor, width, height, viewportWidth, viewportHeight) {
  const x = anchor.left ?? viewportWidth - width - anchor.right;
  const y = anchor.top ?? viewportHeight - height - anchor.bottom;
  return {
    x: Math.max(8, Math.min(x, viewportWidth - width - 8)),
    y: Math.max(64, Math.min(y, viewportHeight - height - 8))
  };
}
