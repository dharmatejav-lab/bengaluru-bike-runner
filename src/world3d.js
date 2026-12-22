// Everything that stands on the road, as real 3D objects in a transparent layer that shares the map's camera:
// correct perspective and hiding, soft contact shadows, and a sun that follows the time of day.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LANE_M, SIZE, VEHICLES, height } from './game.js';

const RAD = Math.PI / 180;
const LIGHT = { day: [0xffffff, 2.3, 0xdde8ff, 1.5], sunset: [0xffb070, 2.0, 0x8f7aa8, 1.0], night: [0x9db4ff, 0.7, 0x2b3560, 0.8] };

const paint = (color) => new THREE.MeshLambertMaterial({ color });
const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const box = (w, h, d, material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  return mesh;
};
const disc = (rx, rz, material, y = 0.02, sides = 24) => {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, sides), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(rx, rz, 1);
  mesh.position.y = y;
  return mesh;
};
const texture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const shadowMap = texture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 6, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,.6)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
});
const contactShadow = (w, len) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, len * 1.25), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
};
// Kannada-style loops and hooks: shapes only, no readable text.
const sign = (bg, ink) => texture(256, 128, (c) => {
  c.fillStyle = bg;
  c.fillRect(0, 0, 256, 128);
  c.strokeStyle = ink;
  c.lineWidth = 8;
  for (let i = 0; i < 5; i++) {
    const x = 36 + i * 46;
    c.beginPath();
    c.arc(x, 70, 16, 0.6 + (i % 3), 5.4 + (i % 2));
    c.moveTo(x - 12, 40);
    c.quadraticCurveTo(x, 26, x + 18, 42);
    c.stroke();
  }
});

// Front of every model points to -z, the bike's forward.
async function loadModel(name, length) {
  const model = (await new GLTFLoader().loadAsync(`/models/${name}.glb`)).scene;
  model.rotation.y = Math.PI;
  const holder = new THREE.Group().add(model);
  let bounds = new THREE.Box3().setFromObject(holder);
  holder.scale.setScalar(length / bounds.getSize(new THREE.Vector3()).z);
  bounds = new THREE.Box3().setFromObject(holder);
  const c = bounds.getCenter(new THREE.Vector3());
  holder.position.set(-c.x, -bounds.min.y, -c.z);
  return new THREE.Group().add(holder);
}

// Our own rider, in the bike's metres: full-face helmet, riding jacket, backpack, jeans and boots.
function rider() {
  const group = new THREE.Group();
  const jacket = paint(0xd9620f);
  const trim = paint(0x22242a);
  const jeans = paint(0x2b3a5c);
  const black = paint(0x151619);
  const shell = new THREE.MeshPhongMaterial({ color: 0xe9e2cf, shininess: 70 });
  const limb = (a, b, r1, r2, material) => { // tapered, with rounded ends
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, dir.length(), 12), material);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(mesh);
    for (const [p, r] of [[a, r1], [b, r2]]) {
      const joint = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), material);
      joint.position.set(...p);
      group.add(joint);
    }
  };
  const ball = (p, r, material, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), material);
    mesh.position.set(...p);
    mesh.scale.set(sx, sy, sz);
    group.add(mesh);
    return mesh;
  };
  ball([0, 0.92, 0.21], 0.14, jeans, 1.15, 0.75, 1); // hips
  limb([0, 0.95, 0.2], [0, 1.3, 0.03], 0.125, 0.165, jacket); // chest widens to the shoulders
  ball([0, 1.3, 0.03], 0.165, jacket, 1.3, 0.7, 0.9);
  const pack = box(0.24, 0.3, 0.13, trim, 0, 0.98, 0.29);
  pack.rotation.x = -0.45;
  group.add(pack, box(0.25, 0.045, 0.01, paint(0xf2c230), 0, 1.14, 0.335));
  limb([0, 1.36, 0], [0, 1.46, -0.04], 0.055, 0.05, trim); // neck
  for (const s of [-1, 1]) {
    limb([s * 0.2, 1.31, 0.02], [s * 0.31, 1.14, -0.2], 0.07, 0.05, jacket);
    limb([s * 0.31, 1.14, -0.2], [s * 0.31, 1.04, -0.45], 0.05, 0.035, jacket);
    ball([s * 0.32, 1.03, -0.49], 0.05, black);
    limb([s * 0.11, 0.91, 0.2], [s * 0.22, 0.83, -0.2], 0.095, 0.068, jeans);
    limb([s * 0.22, 0.83, -0.2], [s * 0.24, 0.44, -0.14], 0.065, 0.05, jeans);
    limb([s * 0.24, 0.42, -0.11], [s * 0.24, 0.37, -0.25], 0.06, 0.048, black);
  }
  ball([0, 1.57, -0.06], 0.15, shell, 1, 1.02, 1.1); // full-face helmet
  ball([0, 1.565, -0.135], 0.122, new THREE.MeshPhongMaterial({ color: 0x10151c, shininess: 120 }), 1.02, 0.52, 0.85); // visor
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 6, 32, Math.PI), paint(0x1f4d46));
  stripe.position.set(0, 1.57, -0.06);
  stripe.rotation.y = Math.PI / 2;
  stripe.scale.set(1.1, 1.02, 1);
  group.add(stripe);
  return group;
}

function makeItem(type) {
  const g = new THREE.Group();
  if (type === 'coin') {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 20), new THREE.MeshLambertMaterial({ color: 0xffc21a, emissive: 0x5a3c00 }));
    coin.rotation.x = Math.PI / 2;
    coin.position.y = 0.9;
    g.add(coin);
  } else if (type === 'barricade') { // top at SIZE.barricade.top
    for (const x of [-0.7, 0.7]) g.add(box(0.1, 0.4, 0.3, paint(0x2b2d31), x));
    for (let i = 0; i < 6; i++) g.add(box(0.3, 0.25, 0.12, paint(i % 2 ? 0x1b1b1d : 0xffd21a), -0.75 + i * 0.3, 0.3));
    g.add(contactShadow(1.8, 0.6));
  } else if (type === 'boom') {
    for (const x of [-1.1, 1.1]) g.add(box(0.12, 1.65, 0.12, paint(0xe8e8e8), x));
    for (let i = 0; i < 8; i++) g.add(box(0.275, 0.28, 0.12, paint(i % 2 ? 0xf4f4f4 : 0xd7322a), -0.96 + i * 0.275, 1.36));
    g.add(contactShadow(2.3, 0.4));
  } else if (type === 'pothole') {
    g.add(disc(0.72, 0.68, flat(0x5a5048), 0.015, 11), disc(0.55, 0.5, flat(0x0b0b0c), 0.025, 9));
  } else if (type === 'puddle') {
    g.add(disc(1.1, 2, flat(0x4a6470, 0.5), 0.015), disc(0.55, 1.1, flat(0xbfe0f2, 0.45), 0.02));
  } else if (type === 'breaker') {
    for (let i = 0; i < 12; i++) g.add(box(0.6, 0.1, 0.7, paint(i % 2 ? 0xe8c21c : 0x1c1d20), -3.3 + i * 0.6));
  } else if (type === 'boost') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 4), new THREE.MeshLambertMaterial({ color: 0x25e0d0, emissive: 0x0b5c55 }));
    cone.position.y = 1.25;
    g.add(cone, box(0.2, 0.5, 0.2, flat(0x25e0d0), 0, 0.4));
  }
  return g;
}

const pavers = texture(128, 128, (c) => {
  c.fillStyle = '#8f7f72';
  c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
    c.fillStyle = (x + y) % 3 ? '#b59a86' : '#a5705c';
    c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
  }
});
pavers.wrapS = pavers.wrapT = THREE.RepeatWrapping;
pavers.repeat.set(2, 3);

// A string of red and yellow flags across the road.
function bunting() {
  const points = [];
  const colours = [];
  const red = new THREE.Color(0xd93a26);
  const yellow = new THREE.Color(0xf5c518);
  const sag = (x) => 5.9 - 0.45 * (1 - (x / 6) ** 2);
  for (let i = 0; i < 24; i++) {
    const x = -6 + i * 0.5;
    points.push(x, sag(x), 0, x + 0.42, sag(x + 0.42), 0, x + 0.21, sag(x + 0.21) - 0.4, 0);
    const c = i % 2 ? red : yellow;
    for (let k = 0; k < 3; k++) colours.push(c.r, c.g, c.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const g = new THREE.Group().add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  for (const x of [-6, 6]) g.add(box(0.1, 6, 0.1, paint(0x55585d), x));
  return g;
}

function tree(variant) {
  const g = new THREE.Group().add(contactShadow(3, 3));
  if (variant % 3 === 0) { // coconut palm
    g.add(box(0.26, 5.4, 0.26, paint(0x7a6248)));
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Group();
      const blade = box(0.42, 0.05, 2.1, paint(i % 2 ? 0x3f7d35 : 0x4c9040), 0, 0, 1);
      blade.rotation.x = 0.28;
      leaf.add(blade);
      leaf.position.y = 5.4;
      leaf.rotation.y = (i / 7) * Math.PI * 2;
      g.add(leaf);
    }
  } else { // broad street tree, sometimes in flower
    g.add(box(0.3, 2.6, 0.3, paint(0x6b5138)));
    const crown = paint(variant % 3 === 2 ? 0xc9546b : 0x46793a);
    for (const [x, y, z, r] of [[0, 3.6, 0, 1.3], [0.8, 3.2, 0.4, 0.85], [-0.75, 3.3, -0.3, 0.9], [0.1, 4.4, -0.2, 0.8]]) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), crown);
      puff.position.set(x, y, z);
      g.add(puff);
    }
  }
  return g;
}

// Street dressing: all original, all off the three lanes. `variants` are built once and then cloned.
const STREET = {
  path: {
    every: 4, offset: 0, right: -6.5, ahead: 70,
    make: () => new THREE.Group().add(
      box(2.4, 0.05, 4.04, new THREE.MeshLambertMaterial({ map: pavers })),
      box(0.18, 0.14, 2, paint(0xf2c230), 1.28, 0, -1), box(0.18, 0.14, 2.04, paint(0x1c1d20), 1.28, 0, 1)),
  },
  pillar: { every: 32, offset: 6, right: 6.4, make: () => new THREE.Group().add(box(1.1, 6.2, 1.1, paint(0xa8a49b)), box(3, 0.9, 1.6, paint(0xbdb9ae), 0, 6.2), box(1.14, 0.4, 1.14, paint(0xe8701a), 0, 1.1), contactShadow(2.2, 2.2)) },
  stall: {
    every: 95, offset: 40, right: -7.2,
    make: () => {
      const g = new THREE.Group().add(box(1.6, 1.1, 2.2, paint(0x1f6f68)), box(1.4, 1.1, 2, paint(0x3a2a22), 0, 1.1), contactShadow(2.4, 3));
      for (let i = 0; i < 6; i++) g.add(box(2.2, 0.16, 0.43, paint(i % 2 ? 0xf2e6c9 : 0xc8361f), 0.2, 2.2, -1.08 + i * 0.433));
      for (let i = 0; i < 5; i++) g.add(box(0.14, 0.2, 0.14, paint(0xd9b26f), 0.75, 1.1, -0.6 + i * 0.3));
      return g;
    },
  },
  sign: {
    every: 47, offset: 20, right: -6.0, variants: 2,
    make: (i) => {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: i ? sign('#f4c318', '#2a1a10') : sign('#1d5fa8', '#ffffff') }));
      board.position.y = 3.15;
      return new THREE.Group().add(box(0.12, 2.7, 0.12, paint(0x55585d), 0, 0, -0.08), board);
    },
  },
  tree: { every: 17, offset: 12, right: -8.6, variants: 3, make: tree },
  parked: {
    every: 29, offset: 25, right: -6.6,
    make: (i, models) => {
      const g = new THREE.Group();
      for (const z of [-0.7, 0.4]) {
        const bike = models.parked.clone();
        bike.rotation.y = -Math.PI / 2 + z * 0.15; // angled in, nose to the shops
        bike.position.z = z;
        g.add(bike, contactShadow(1.9, 0.8).translateY(-z));
      }
      return g;
    },
  },
  bunting: { every: 88, offset: 55, right: 0, make: bunting },
};

export async function createWorld() {
  const [bike, ...vehicles] = await Promise.all([loadModel('cafe-racer-motorcycle', SIZE.bike.len), ...VEHICLES.map((n) => loadModel(n, SIZE[n].len))]);
  vehicles.forEach((v, i) => v.add(contactShadow(SIZE[VEHICLES[i]].w, SIZE[VEHICLES[i]].len)));
  const parked = await loadModel('low-poly-motorcycle', 1.9);
  const models = Object.fromEntries(VEHICLES.map((n, i) => [n, vehicles[i]]));

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 400);
  camera.rotation.order = 'YXZ';
  const sun = new THREE.DirectionalLight();
  sun.position.set(3, 8, 4);
  const sky = new THREE.AmbientLight();
  scene.add(sun, sky);

  const man = rider();
  const rig = new THREE.Group().add(bike, man); // leans, jumps and squashes together
  const bikeShadow = contactShadow(SIZE.bike.w * 0.8, SIZE.bike.len);
  scene.add(rig, bikeShadow);
  const live = new Map(); // key -> object on screen
  const built = {}; // one of each shape; copies share its geometry, so nothing piles up on long rides
  const copy = (key, make) => (built[key] ??= make()).clone();

  // Now and then the map reports a camera one step ahead of the picture it has drawn. When our bike does not
  // land where the map puts the same point, draw this frame with the previous camera instead.
  let lastCamera = null;
  function render(view, track, game, state, width, heightPx, time) {
    const now = view.getCamera();
    const out = draw(now, view, track, game, state, width, heightPx, time);
    if (lastCamera && mismatch(view, track, game, width, heightPx) > 8) {
      draw(lastCamera, view, track, game, state, width, heightPx, time);
      if (mismatch(view, track, game, width, heightPx) <= 8) return out;
      draw(now, view, track, game, state, width, heightPx, time);
    }
    lastCamera = now;
    return out;
  }

  // Pixels between the bike as our camera draws it and where the map puts the same point.
  function mismatch(view, track, game, width, heightPx) {
    const p = track.at(game.s, game.lane * LANE_M);
    const theirs = view.worldToScreen({ lng: p.lng, lat: p.lat, altitudeM: view.groundHeightAt(p.lng, p.lat) + height(game) });
    const mine = rig.position.clone().project(camera);
    return Math.hypot(((mine.x + 1) / 2) * width - theirs.x, ((1 - mine.y) / 2) * heightPx - theirs.y);
  }

  function draw(cam, view, track, game, state, width, heightPx, time) {
    const origin = cam.position;
    const kx = 111320 * Math.cos(origin.lat * RAD);
    const place = (object, s, right, up = 0) => {
      const p = track.at(s, right);
      object.position.set((p.lng - origin.lng) * kx, view.groundHeightAt(p.lng, p.lat) + up - origin.altitudeM, -(p.lat - origin.lat) * 111320);
      object.rotation.y = -p.heading * RAD;
    };

    const wanted = new Set();
    const show = (key, make) => {
      wanted.add(key);
      let object = live.get(key);
      if (!object) { object = make(); live.set(key, object); scene.add(object); }
      return object;
    };
    for (const it of game.items) {
      if (it.done || it.s - game.s < -14 || it.s - game.s > 110) continue;
      const object = show(it, () => (it.type === 'auto' ? models[it.model ?? VEHICLES[0]].clone() : copy(it.type, () => makeItem(it.type))));
      place(object, it.s, it.type === 'breaker' ? 0 : it.lane * LANE_M);
      if (it.type === 'coin') object.children[0].rotation.z = time * 4 + it.s;
    }
    for (const [kind, spec] of Object.entries(STREET)) {
      for (let i = Math.ceil((game.s - 15 - spec.offset) / spec.every); i * spec.every + spec.offset < game.s + (spec.ahead ?? 120); i++) {
        const s = i * spec.every + spec.offset;
        if (s <= 8) continue;
        const v = Math.abs(i) % (spec.variants ?? 1);
        place(show(`${kind}${i}`, () => copy(`${kind}${v}`, () => spec.make(v, { parked }))), s, spec.right);
      }
    }
    for (const [key, object] of live) if (!wanted.has(key)) { scene.remove(object); live.delete(key); }

    const lift = height(game);
    place(rig, game.s, game.lane * LANE_M, lift);
    place(bikeShadow, game.s, game.lane * LANE_M, 0.03);
    bikeShadow.rotation.set(-Math.PI / 2, 0, rig.rotation.y);
    rig.rotation.z = -Math.max(-0.3, Math.min(0.3, (game.target - game.lane) * 0.32));
    if (state.airborne && game.jumpT === null) state.landedAt = time;
    state.airborne = game.jumpT !== null;
    rig.scale.y = time - state.landedAt < 0.13 ? 0.9 : 1;
    const duck = game.duckLeft > 0;
    man.scale.y = duck ? 0.72 : 1;
    man.position.z = duck ? -0.1 : 0;

    camera.fov = cam.fovDeg ?? 50;
    camera.aspect = width / heightPx;
    camera.rotation.set(cam.pitch * RAD, -cam.heading * RAD, 0);
    camera.updateProjectionMatrix();
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== width || size.y !== heightPx) renderer.setSize(width, heightPx, false);
    renderer.render(scene, camera);
    return renderer.domElement;
  }

  return {
    render,
    canvas: renderer.domElement,
    offsetPx: (view, track, game) => mismatch(view, track, game, innerWidth, innerHeight),
    setTime(name) {
      const [c, i, a, ai] = LIGHT[name] ?? LIGHT.day;
      sun.color.set(c); sun.intensity = i; sky.color.set(a); sky.intensity = ai;
    },
  };
}
