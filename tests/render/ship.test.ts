import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShip, type Packed } from '../../src/render/ship/build.ts';
import {
  DETAILS,
  SLACK,
  chooseDetail,
  reach,
} from '../../src/render/ship/detail.ts';
import { buildHull } from '../../src/render/ship/form/hull.ts';
import { Acc } from '../../src/render/ship/kit.ts';
import { FOOT } from '../../src/render/ship/form/gun-shape.ts';
import { GUN_DRAWN, GUN_MOUNT, toWorld } from '../../src/render/ship/mount.ts';
import { GUN } from '../../src/sim/tuning.ts';
import { buildRig } from '../../src/render/ship/form/rig.ts';
import { buildSails } from '../../src/render/ship/form/sails.ts';
import {
  R,
  add,
  dot,
  frameAt,
  length,
  normalize,
  type Vec3,
} from '../../src/math/sphere.ts';

const BUDGET = [40000, 12000, 3000, 300];
const ships = DETAILS.map((_, k) => buildShip(k));
const parts = (k: number): [string, Packed][] => [
  ['body', ships[k].body],
  ['cloth', ships[k].cloth],
  ['ropes', ships[k].ropes],
];

test('the galleon builds the same at every level, every time', () => {
  for (const D of DETAILS) {
    const once = () => {
      const body = new Acc(),
        ropes = new Acc(),
        cloth = new Acc();
      buildHull(body, D);
      buildRig(body, ropes, D);
      buildSails(cloth, D);
      return [body, ropes, cloth].map((a) => [a.p, a.n, a.uv, a.a, a.i]);
    };
    assert.deepEqual(once(), once());
  }
});

const FIELDS = [
  'bytesPerVertex',
  'index',
  'normal',
  'part',
  'position',
  'triangles',
  'uv',
  'vertices',
] as const;

function shipBits(): string {
  let h = 0x811c9dc5;
  const word = (n: number) => {
    for (let k = 0; k < 4; k++)
      h = Math.imul(h ^ ((n >>> (8 * k)) & 255), 0x01000193) >>> 0;
  };
  const f64 = new Float64Array(1),
    u32 = new Uint32Array(f64.buffer);
  const num = (x: number) => {
    f64[0] = x;
    word(u32[0]);
    word(u32[1]);
  };
  const bytes = (a: ArrayBufferView) => {
    if (a.byteOffset % 4 === 0 && a.byteLength % 4 === 0) {
      const w = new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4);
      for (const x of w) h = Math.imul(h ^ x, 0x01000193) >>> 0;
    } else {
      const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0;
    }
    word(a.byteLength);
  };
  ships.forEach((ship, k) => {
    for (const [, p] of parts(k))
      for (const key of FIELDS) {
        for (let i = 0; i < key.length; i++) word(key.charCodeAt(i));
        word(key.length);
        const v = p[key];
        if (ArrayBuffer.isView(v)) bytes(v);
        else if (typeof v === 'number') num(v);
      }
    num(ship.triangles);
  });
  return h.toString(16).padStart(8, '0');
}

test('every level of the galleon packs the same bytes into its body, cloth and rope buffers', () => {
  assert.equal(shipBits(), '7e6c9168');
});

test('each level keeps to its triangle budget, and each is lighter than the one before', () => {
  ships.forEach((s, k) => {
    assert.ok(
      s.triangles <= BUDGET[k],
      `L${k}: ${s.triangles} triangles, budget ${BUDGET[k]}`
    );
    if (k > 0)
      assert.ok(
        s.triangles < ships[k - 1].triangles / 2.5,
        `L${k} not much lighter than L${k - 1}`
      );
  });
});

test('the packed meshes are whole: finite positions, unit normals, indices in range', () => {
  for (let k = 0; k < ships.length; k++)
    for (const [name, p] of parts(k)) {
      assert.equal(p.position.length, p.vertices * 3);
      for (const v of p.position)
        assert.ok(Number.isFinite(v), `L${k} ${name}: a position is ${v}`);
      for (let i = 0; i < p.vertices; i++) {
        const n =
          Math.hypot(
            p.normal[i * 4],
            p.normal[i * 4 + 1],
            p.normal[i * 4 + 2]
          ) / 127;
        assert.ok(
          n > 0.9 && n < 1.1,
          `L${k} ${name}: normal ${i} has length ${n}`
        );
      }
      assert.equal(p.index.length, p.triangles * 3);
      for (const i of p.index)
        assert.ok(
          i < p.vertices,
          `L${k} ${name}: index ${i} past ${p.vertices}`
        );
    }
});

test('it is a galleon at 0.6×: about 26 m from beak to taffrail, the mainmast 21 m up, 2 m of draft', () => {
  for (const s of ships) {
    const { min, max } = s.bounds;
    const length = max[2] - min[2],
      height = max[1],
      draft = -min[1];
    assert.ok(length > 24 && length < 28, `length ${length}`);
    assert.ok(height > 19.5 && height < 23, `height ${height}`);
    assert.ok(draft > 1.6 && draft < 2.6, `draft ${draft}`);
    assert.ok(
      max[0] < 6 && min[0] > -6,
      `breadth with the yards ${min[0]}…${max[0]}`
    );
  }
});

test('every sail and pennant is a whole grid of the cloth, in order, the whole of it, its grid marked on each vertex', () => {
  ships.forEach((s, k) => {
    let next = 0;
    s.sails.forEach((g, n) => {
      assert.equal(g.first, next, `L${k} ${g.name}`);
      next += (g.columns + 1) * (g.rows + 1);
      for (let i = g.first; i < next; i++)
        assert.equal(
          s.cloth.normal[i * 4 + 3],
          n,
          `L${k} ${g.name}: vertex ${i}'s grid`
        );
    });
    assert.equal(next, s.cloth.vertices);
    assert.deepEqual(
      s.sails.map((g) => g.name).slice(0, 5),
      ships[0].sails.map((g) => g.name).slice(0, 5)
    );
    assert.equal(s.sails.length, k < 3 ? 8 : 5);
  });
  const course = ships[0].sails.find((g) => g.name === 'main course')!;
  assert.deepEqual([course.columns, course.rows], [14, 9]);
});

test('a ship changes level at its reach, and near a boundary stays where it was', () => {
  const px = 0.0026;
  assert.equal(chooseDetail(-1, 10, px), 0);
  assert.equal(chooseDetail(-1, 1e4, px), DETAILS.length - 1);
  for (let k = 1; k < DETAILS.length; k++) {
    const edge = reach(k, px);
    assert.equal(chooseDetail(-1, edge * 0.99, px), k - 1);
    assert.equal(chooseDetail(-1, edge * 1.01, px), k);
    assert.equal(chooseDetail(k - 1, edge * 1.05, px), k - 1);
    assert.equal(chooseDetail(k, edge * 0.95, px), k);
    assert.equal(chooseDetail(k - 1, edge * SLACK * 1.01, px), k);
    assert.equal(chooseDetail(k, (edge / SLACK) * 0.99, px), k - 1);
  }
});

test('the gun mount stands on its waist, carried with its pose', () => {
  assert.equal(GUN_MOUNT[0], 0);
  assert.ok(
    GUN_MOUNT[1] > 1.5 && GUN_MOUNT[1] < 3,
    `mount ${GUN_MOUNT[1]} m up`
  );
  assert.ok(
    Math.abs(GUN_MOUNT[2]) < 4,
    `mount ${GUN_MOUNT[2]} m from amidships`
  );
  const up = normalize([0.3, 0.9, -0.2]),
    { east } = frameAt(up);
  const pose = {
    position: [up[0] * R, up[1] * R, up[2] * R] as Vec3,
    forward: east,
    up,
  };
  const m = toWorld(pose, GUN_MOUNT);
  assert.ok(
    Math.abs(length(add(m, pose.position, -1)) - Math.hypot(...GUN_MOUNT)) <
      1e-9
  );
  assert.ok(Math.abs(dot(m, up) - (R + GUN_MOUNT[1])) < 1e-9);
  assert.ok(
    Math.abs(
      dot(toWorld(pose, [0, 0, 5]), east) - dot(pose.position, east) - 5
    ) < 1e-9
  );
});

test('the muzzle stands on the drawn plinth: as far ahead, and its bore a little above the top', () => {
  assert.ok(
    Math.abs(GUN.ahead - GUN_MOUNT[2]) < 0.05,
    `${GUN.ahead} m ahead, the plinth ${GUN_MOUNT[2]}`
  );
  assert.equal(GUN_MOUNT[0], 0);
  const bore = GUN.up - GUN_MOUNT[1];
  assert.ok(
    bore > 0.3 && bore < 1,
    `bore ${bore.toFixed(2)} m above the plinth`
  );
  assert.ok(
    Math.abs(GUN_MOUNT[1] + GUN_DRAWN.lift - GUN.up) < 0.05,
    `trunnions ${(GUN_MOUNT[1] + GUN_DRAWN.lift).toFixed(2)} m up`
  );
  assert.ok(GUN_DRAWN.lift < FOOT * GUN_DRAWN.scale);
});
