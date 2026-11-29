const drawn = new WeakMap<Element, string>();

export function region(host: Element, key: string, draw: () => void): boolean {
  if (drawn.get(host) === key) return false;
  drawn.set(host, key);
  draw();
  return true;
}

export const redrawNext = (host: Element) => drawn.delete(host);
