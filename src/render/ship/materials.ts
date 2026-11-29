import {
  DoubleSide,
  MeshBasicNodeMaterial,
  type StorageBufferNode,
} from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  faceDirection,
  int,
  luminance,
  select,
  sign,
  sin,
  smoothstep,
  storage,
  texture,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import { read } from './instance.ts';
import type { Light } from '../sky/light.ts';
import {
  BELLY_UNIT,
  PENNANT_LENGTH,
  PIVOT_Z,
  RADIUS_UNIT,
  UV_RANGE,
  SNORM8,
} from './build.ts';
import {
  braced,
  bracedAbout,
  breath,
  type Cloth,
  LUFF_PHASE,
} from './cloth.ts';
import { CLOTH } from './kit.ts';
import { DYE_GLOW, TAR } from '../palette.ts';
import { SAIL_MARKS } from '../snapshot.ts';
import { DEVICE_BOX, MARKS } from '../../livery/livery.ts';
import { ATLAS, ATLAS_ROWS, emblemAtlas } from './emblems.ts';
import { YARDS, type Yard } from './form/sails.ts';
import { createWood, shaded } from './wood.ts';
import { line, type FloatNode, type Vec3Node, NARROWEST } from '../tsl.ts';
import {
  CLOTHS,
  UNSEEN,
  BLEED,
  ABACK,
  FLAP,
  WAVES,
  RIPPLES,
  ROPE_PIXELS,
} from './tuning.ts';
import { UNORM8 } from '../../math/scalar.ts';

const FOOT_INSET = 0.7;
const PIVOTED = 1.5;
const CLEW_FROM = 0.7;
const CLEW_EDGE = 0.25;
const LATEEN_FOOT = 0.75;
const RIPPLE_DEPTH = 0.045;
const RIPPLE_SLANT = 0.8;
const RIPPLE_PACE = 9;
const RIPPLE_LEAST_PACE = 4;
const LUFF_SLANT = 1.3;
const LUFF_PACE = 13;
const LUFF_LEAST_PACE = 5;
const LUFF_SHAKE = 0.22;
const SECOND_WAVE = 0.45;
const FIRST_TILT = 0.8;
const PENNANT_DROOP = 0.15;
const PENNANT_STRENGTH = 1.4;
const PENNANT_SAG = 1.2;
const OFF_AXIS = 1e-4;
const PENNANT_LEAST = 0.4;
const PENNANT_WAVE = 0.12;
const LEAST_LEAN = 0.05;
const CLOTH_LINES = 0.12;
const SIDE_EDGE = 0.02;
const FOOT_EDGE = 0.03;
const EDGE_SHADE = 0.25;
const BAND_SOFT = 0.01;
const STRIPED = 1.5;
const NARROWEST_FIELD = 1e-3;
const DARKEST_DYE = 0.05;
const ROPE_FACING = 0.6;

export const THROUGH = 0.55;
const { device: DEVICE } = SAIL_MARKS,
  PAINTED = 0.35;
const { stripes: STRIPES, fringe: FRINGE, band: BAND } = SAIL_MARKS;
const widthOf = (yard: Yard) =>
  (yard.len - FOOT_INSET + yard.sail.foot) / 2 / yard.sail.drop;

interface ShipMaterials {
  body: MeshBasicNodeMaterial;
  cloth: MeshBasicNodeMaterial;
  ropes: MeshBasicNodeMaterial;
}

export function createShipMaterials(
  light: Light,
  pixel: FloatNode,
  canvas: Cloth
): ShipMaterials {
  const wood = createWood(light);
  const atlas = emblemAtlas();
  const particles = storage(
    canvas.positions,
    'vec4',
    canvas.positions.count
  ).toReadOnly();
  const particleNormals = storage(
    canvas.normals,
    'vec4',
    canvas.normals.count
  ).toReadOnly();

  const ship = read();
  const port = cross(ship.up, ship.forward);
  const turn = (v: Vec3Node): Vec3Node =>
    port.mul(v.x).add(ship.up.mul(v.y)).add(ship.forward.mul(v.z));
  const wind = ship.wind;

  const local = attribute('position', 'vec3');
  const nrm = attribute('nrm', 'vec4');
  const part = attribute('part', 'vec4');
  const kind = part.x.mul(UNORM8).round();
  const pivot = part.y.mul(UNORM8).round();
  const angle = ship.brace
    .mul(part.z)
    .mul(select(pivot.greaterThan(0.5), float(1), float(0)));
  const pivotZ = select(
    pivot.greaterThan(PIVOTED),
    float(PIVOT_Z[2]),
    float(PIVOT_Z[1])
  );
  const point = (v: Vec3Node): Vec3Node => bracedAbout(v, angle, pivotZ);
  const direction = (v: Vec3Node): Vec3Node => braced(v, angle);

  const body = new MeshBasicNodeMaterial();
  body.positionNode = ship.position.add(turn(point(local)));
  const bodyNormal = varying(turn(direction(nrm.xyz)));
  const height = varying(local.y);
  const bodyKind = varying(kind);
  body.colorNode = Fn(() =>
    wood(
      bodyKind,
      attribute('uv', 'vec2').mul(UV_RANGE),
      height,
      normalize(bodyNormal),
      nrm.w,
      ship.paint
    )
  )();

  const clothMaterial = new MeshBasicNodeMaterial({ side: DoubleSide });
  const isPennant = kind.greaterThan(CLOTH.pennant - 0.5);
  const isLateen = kind.greaterThan(CLOTH.lateen - 0.5).and(isPennant.not());
  const uvCloth = attribute('uv', 'vec2').mul(UV_RANGE);
  const phase = ship.phase;
  const out = select(isLateen, vec3(1, 0, 0), vec3(0, 0, 1));
  const square = wind.x.mul(sin(ship.brace)).add(wind.y.mul(cos(ship.brace)));
  const strength = max(abs(wind.x), abs(wind.y)).mul(
    breath(canvas.clock, phase)
  );
  const through = select(isLateen, wind.x, square).mul(
    breath(canvas.clock, phase)
  );
  const fill = select(
    isLateen,
    clamp(through, -1, 1),
    clamp(through, -ABACK, 1)
  );
  const belly = part.w.mul(BELLY_UNIT);
  const a = select(isLateen, local.z, local.x),
    b = local.y;
  const lee = select(isLateen, sign(wind.y).negate(), sign(wind.x).negate());
  const clew = smoothstep(CLEW_FROM, 1, uvCloth.y).mul(
    smoothstep(CLEW_EDGE, 0, min(uvCloth.x, float(1).sub(uvCloth.x)))
  );
  const free = smoothstep(0, 0.5, uvCloth.y).mul(
    select(isLateen, smoothstep(1, LATEEN_FOOT, uvCloth.y), float(1).sub(clew))
  );
  const luff = strength.sub(abs(fill)).max(0).mul(free);
  const ripple = belly.mul(abs(fill)).mul(RIPPLE_DEPTH);
  const [k1, k2] = RIPPLES.map((l) => (2 * Math.PI) / l);
  const w1 = a
    .mul(lee)
    .mul(k1)
    .add(b.mul(RIPPLE_SLANT))
    .sub(canvas.clock.mul(strength.mul(RIPPLE_PACE).add(RIPPLE_LEAST_PACE)))
    .add(phase);
  const w2 = a
    .mul(lee)
    .mul(k2)
    .sub(b.mul(LUFF_SLANT))
    .sub(canvas.clock.mul(strength.mul(LUFF_PACE).add(LUFF_LEAST_PACE)))
    .add(phase.mul(LUFF_PHASE));
  const shake = luff.mul(LUFF_SHAKE).add(ripple);
  const lift = sin(w1).mul(shake).add(sin(w2).mul(shake).mul(SECOND_WAVE));
  const liftA = cos(w1)
    .mul(k1)
    .add(cos(w2).mul(k2 * SECOND_WAVE))
    .mul(shake)
    .mul(lee);
  const liftB = cos(w1)
    .mul(FIRST_TILT)
    .sub(cos(w2).mul(LUFF_SLANT * SECOND_WAVE))
    .mul(shake);
  const sail = local.add(out.mul(belly.mul(fill.sub(1)).add(lift)));
  const along = uvCloth.x.mul(PENNANT_LENGTH);
  const blow = normalize(
    vec3(
      wind.x,
      float(-PENNANT_DROOP).sub(
        float(1).sub(strength.mul(PENNANT_STRENGTH)).max(0).mul(PENNANT_SAG)
      ),
      wind.y
    )
  );
  const across = normalize(
    cross(vec3(0, 1, 0), blow).add(vec3(OFF_AXIS, 0, 0))
  );
  const flap = sin(
    canvas.clock
      .mul(FLAP * 2 * Math.PI)
      .mul(strength.add(PENNANT_LEAST))
      .sub(uvCloth.x.mul(WAVES * 2 * Math.PI))
      .add(phase)
  )
    .mul(uvCloth.x)
    .mul(PENNANT_WAVE * PENNANT_LENGTH);
  const pennant = local
    .add(vec3(0, 0, along))
    .add(blow.mul(along))
    .add(across.mul(flap));
  const n0 = nrm.xyz,
    lean = dot(n0, out);
  const plane = select(isLateen, vec3(0, 0, 1), vec3(1, 0, 0));
  const filled = n0
    .sub(out.mul(lean))
    .mul(fill)
    .add(out.mul(sign(lean).mul(max(abs(lean), LEAST_LEAN))))
    .sub(
      plane
        .mul(liftA)
        .add(vec3(0, 1, 0).mul(liftB))
        .mul(sign(lean))
    );
  const share = ship.share;
  const g = canvas.grids.element(int(nrm.w.mul(SNORM8).round()));
  const fu = clamp(uvCloth.x, 0, 1).mul(g.y),
    fv = clamp(uvCloth.y, 0, 1).mul(g.z);
  const i0 = min(fu.floor(), g.y.sub(1)),
    j0 = min(fv.floor(), g.z.sub(1));
  const fx = fu.sub(i0),
    fy = fv.sub(j0);
  const row = int(g.y.add(1));
  const first = int(
    ship.place
      .mul(canvas.count)
      .add(g.x)
      .add(i0)
      .add(j0.mul(g.y.add(1)))
  );
  const bilinear = (B: StorageBufferNode<'vec4'>): Vec3Node =>
    mix(
      mix(B.element(first).xyz, B.element(first.add(1)).xyz, fx),
      mix(
        B.element(first.add(row)).xyz,
        B.element(first.add(row).add(1)).xyz,
        fx
      ),
      fy
    );
  const simulated = bilinear(particles),
    simulatedNormal = bilinear(particleNormals);
  const shaped = mix(select(isPennant, pennant, sail), simulated, share);
  clothMaterial.positionNode = ship.position.add(turn(point(shaped)));
  const drawn = select(isPennant, across, filled),
    drawnNormal = normalize(drawn);
  const clothNormal = varying(
    turn(direction(mix(drawnNormal, simulatedNormal, share)))
  );
  const clothKind = varying(kind);
  const sheet = varying(nrm.w.mul(SNORM8).round()),
    device = varying(ship.emblem),
    inked = varying(ship.ink);
  clothMaterial.colorNode = Fn(() => {
    const uvs = attribute('uv', 'vec2').mul(UV_RANGE);
    const seams = select(
      clothKind.lessThan(CLOTH.lateen + 0.5),
      line(uvs.x, CLOTHS).mul(CLOTH_LINES),
      float(0)
    );
    const edge = max(
      smoothstep(SIDE_EDGE, 0, min(uvs.x, float(1).sub(uvs.x))),
      smoothstep(FOOT_EDGE, 0, min(uvs.y, float(1).sub(uvs.y)))
    ).mul(EDGE_SHADE);
    const banded = select(
      abs(ship.pattern.sub(1)).lessThan(0.5),
      float(1),
      float(0)
    );
    const band = banded
      .mul(smoothstep(BAND[0], BAND[0] + BAND_SOFT, uvs.y))
      .mul(smoothstep(BAND[1], BAND[1] - BAND_SOFT, uvs.y));
    const s = uvs.x.sub(0.5).mul(STRIPES),
      wave = abs(fract(s.mul(0.5).add(0.5)).sub(0.5)).mul(2),
      ws = max(fwidth(s), NARROWEST);
    const square = clothKind.lessThan(CLOTH.lateen - 0.5);
    const stripe = select(
      ship.pattern.greaterThan(STRIPED).and(square),
      smoothstep(ws.negate(), ws, float(0.5).sub(wave)),
      float(0)
    );
    const wide = YARDS.reduce<FloatNode>(
      (w, yard, i) => select(sheet.lessThan(i + 0.5), w, float(widthOf(yard))),
      float(widthOf(YARDS[0]))
    );
    const c = uvs
      .sub(0.5)
      .mul(2 / DEVICE)
      .mul(vec2(wide, 1));
    const p = c.mul(DEVICE_BOX.half).add(vec2(DEVICE_BOX.x, DEVICE_BOX.y));
    const e = 0.5 / ATLAS.tile;
    const tile = device.round().max(0);
    const at = vec2(
      tile.mod(ATLAS.columns).add(clamp(p.x.div(DEVICE_BOX.size), e, 1 - e)),
      tile
        .div(ATLAS.columns)
        .floor()
        .add(clamp(p.y.div(DEVICE_BOX.size), e, 1 - e))
    ).div(vec2(ATLAS.columns, ATLAS_ROWS));
    const field = select(
      square.and(device.greaterThan(-0.5)),
      float(0.5)
        .sub(texture(atlas, at).r)
        .mul(2 * ATLAS.spread),
      float(ATLAS.spread)
    ).sub(inked.sub(1).mul(BLEED));
    const aa = max(fwidth(field), NARROWEST_FIELD);
    const inside = (grow: number) =>
      float(1).sub(smoothstep(aa.negate(), aa, field.sub(grow)));
    const mark = inside(0).mul(inked);
    const marked = max(
      band.mul(float(1).sub(mark)).add(mark.mul(float(1).sub(band))),
      stripe.mul(float(1).sub(inside(FRINGE * DEVICE_BOX.half)))
    );
    const ink = select(
      abs(luminance(ship.paint).sub(luminance(ship.sail))).lessThan(UNSEEN),
      select(
        luminance(ship.sail).greaterThan(MARKS.turn),
        vec3(...MARKS.dark),
        vec3(...MARKS.light)
      ),
      ship.paint
    );
    let albedo = mix(ship.sail, ink, marked);
    albedo = select(
      clothKind.greaterThan(CLOTH.pennant - 0.5),
      ship.paint,
      albedo.mul(float(1).sub(seams).sub(edge))
    );
    const n = normalize(clothNormal).mul(faceDirection);
    const side = light.sides(positionWorld, n);
    const dyed = albedo.mul(albedo).div(max(luminance(albedo), DARKEST_DYE));
    const glow = mix(albedo, dyed, DYE_GLOW.deepen).mul(
      mix(float(DYE_GLOW.gain), float(DYE_GLOW.gain * PAINTED), marked)
    );
    return mix(mix(shaded(albedo), glow, side.back), albedo, side.front).mul(
      light.level(positionWorld)
    );
  })();
  const ropes = new MeshBasicNodeMaterial({ transparent: true });
  const ropeNormal = turn(direction(nrm.xyz));
  const ropeAt = ship.position.add(turn(point(local)));
  const radius = nrm.w.mul(RADIUS_UNIT);
  const wide = max(
    cameraPosition.distance(ropeAt).mul(pixel).mul(ROPE_PIXELS),
    radius
  );
  ropes.positionNode = ropeAt.add(ropeNormal.mul(wide.sub(radius)));
  const ropeN = varying(ropeNormal),
    cover = varying(radius.div(wide));
  ropes.colorNode = Fn(() =>
    light.toon(
      positionWorld,
      normalize(ropeN),
      vec3(...TAR.lit),
      vec3(...TAR.shadow)
    )
  )();
  const facing = abs(
    dot(normalize(ropeN), normalize(cameraPosition.sub(positionWorld)))
  );
  ropes.opacityNode = cover.mul(smoothstep(0, ROPE_FACING, facing));

  return { body, cloth: clothMaterial, ropes };
}
