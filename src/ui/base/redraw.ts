// Draws a part of a screen only when what it shows has changed. `key` names
// everything the drawing and its taps depend on: the same key as last time
// leaves the nodes alone, with their listeners, a finger resting on them, and
// any animation still running. So a screen may be drawn as often as wanted.
const drawn = new WeakMap<Element, string>();

export function region(host: Element, key: string, draw: () => void): boolean {
  if (drawn.get(host) === key) return false;
  drawn.set(host, key);
  draw();
  return true;
}

// The next draw of the host draws it again, whatever its key.
export const redrawNext = (host: Element) => drawn.delete(host);
