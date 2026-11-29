export const FIRE_DRAG = { slop: 8 } as const;

type Delta = readonly [number, number];

export const aimed = ([dx, dy]: Delta, sensitivity: number): Delta => [
  dx * sensitivity,
  dy * sensitivity,
];

export interface FireDrag {
  readonly from: Delta | null;
  readonly last: Delta;
  readonly moving: boolean;
  readonly moved: Delta | null;
}

export type FireDragEvent =
  | { readonly type: 'Down'; readonly x: number; readonly y: number }
  | { readonly type: 'Move'; readonly x: number; readonly y: number }
  | { readonly type: 'Up' };

export const undragged: FireDrag = {
  from: null,
  last: [0, 0],
  moving: false,
  moved: null,
};

export function dragged(
  d: FireDrag,
  e: FireDragEvent,
  slop: number = FIRE_DRAG.slop
): FireDrag {
  switch (e.type) {
    case 'Down':
      return { from: [e.x, e.y], last: [e.x, e.y], moving: false, moved: null };
    case 'Up':
      return d.from === null && d.moved === null
        ? d
        : { ...d, from: null, moved: null };
    case 'Move': {
      const from = d.from;
      if (!from) return d.moved === null ? d : { ...d, moved: null };
      if (!d.moving && Math.hypot(e.x - from[0], e.y - from[1]) < slop)
        return d.moved === null ? d : { ...d, moved: null };
      return {
        from,
        last: [e.x, e.y],
        moving: true,
        moved: [e.x - d.last[0], e.y - d.last[1]],
      };
    }
  }
}
