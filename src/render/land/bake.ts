import { DataUtils } from 'three/webgpu';
import { bakeFaces, planetOf, type Land } from '../../planet/land/land.ts';
import { CUBE_FACES } from '../../math/sphere.ts';
import { RGBA } from '../../math/scalar.ts';

self.onmessage = (e: MessageEvent<{ seed: number; land: Land; n: number }>) => {
  const { seed, land, n } = e.data;
  const t = performance.now();
  const faces = bakeFaces(planetOf(seed, land), n);
  const height = new Uint16Array(CUBE_FACES * n * n),
    cover = new Uint8Array(CUBE_FACES * n * n * RGBA);
  faces.height.forEach((h, f) => {
    for (let k = 0; k < h.length; k++)
      height[f * n * n + k] = DataUtils.toHalfFloat(h[k]);
  });
  faces.cover.forEach((c, f) => cover.set(c, f * n * n * RGBA));
  const ms = performance.now() - t;
  self.postMessage(
    { height, cover, ms },
    { transfer: [height.buffer, cover.buffer] }
  );
};
