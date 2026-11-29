export function createRegions() {
  const drawn = new WeakMap<Element, string>();
  return {
    draw(host: Element, key: string, draw: () => void): boolean {
      if (drawn.get(host) === key) return false;
      drawn.set(host, key);
      draw();
      return true;
    },
    redrawNext: (host: Element) => drawn.delete(host),
  };
}
