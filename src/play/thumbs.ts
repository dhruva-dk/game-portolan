export interface Thumbs {
  stick: { x: number; y: number; center: [number, number] | null } | null;
  look: { x: number; y: number; held: boolean };
  fire: boolean;
  heal: number | null;
  gust: boolean;
}

export const IDLE: Thumbs = {
  stick: null,
  look: { x: 0, y: 0, held: false },
  fire: false,
  heal: null,
  gust: false,
};
