// The GLB bike, rendered once from behind into a transparent sprite, then drawn on the overlay.
import { AmbientLight, Box3, CapsuleGeometry, DirectionalLight, Group, Mesh, MeshLambertMaterial, OrthographicCamera, Quaternion, Scene, SphereGeometry, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SIZE = 640;
const SPAN = 2.4; // metres across the sprite
const PITCH = (16 * Math.PI) / 180; // same as the game camera

// Our own rider, in the bike's metres: the front of the bike is -z, the seat about 0.8 m up.
function rider() {
  const group = new Group();
  const paint = (color) => new MeshLambertMaterial({ color });
  const jacket = paint(0xe8731c);
  const jeans = paint(0x27324d);
  const black = paint(0x17181b);
  const limb = (a, b, radius, material) => {
    const from = new Vector3(...a);
    const dir = new Vector3(...b).sub(from);
    const mesh = new Mesh(new CapsuleGeometry(radius, dir.length(), 4, 12), material);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
    group.add(mesh);
  };
  limb([0, 0.93, 0.22], [0, 1.33, 0.02], 0.15, jacket); // torso, leaning forward a little
  for (const s of [-1, 1]) {
    limb([s * 0.17, 1.33, 0.02], [s * 0.3, 1.14, -0.2], 0.055, jacket); // upper arm
    limb([s * 0.3, 1.14, -0.2], [s * 0.31, 1.03, -0.46], 0.045, jacket); // forearm
    limb([s * 0.31, 1.03, -0.46], [s * 0.32, 1.02, -0.5], 0.05, black); // glove
    limb([s * 0.11, 0.9, 0.2], [s * 0.23, 0.82, -0.2], 0.085, jeans); // thigh
    limb([s * 0.23, 0.82, -0.2], [s * 0.24, 0.42, -0.14], 0.065, jeans); // shin
    limb([s * 0.24, 0.39, -0.12], [s * 0.24, 0.38, -0.26], 0.055, black); // boot
  }
  const helmet = new Mesh(new SphereGeometry(0.15, 24, 16), paint(0xe8dcc0));
  helmet.position.set(0, 1.56, -0.06);
  const stripe = new Mesh(new SphereGeometry(0.152, 24, 16, Math.PI * 0.43, Math.PI * 0.14), paint(0x1f4d46));
  stripe.position.copy(helmet.position);
  group.add(helmet, stripe);
  return group;
}

export async function renderBike(url, yawDeg) {
  const model = (await new GLTFLoader().loadAsync(url)).scene;
  const turned = new Group().add(model);
  turned.rotation.y = (yawDeg * Math.PI) / 180;
  let box = new Box3().setFromObject(turned);
  const size = box.getSize(new Vector3());
  turned.scale.setScalar(2.1 / Math.max(size.x, size.z)); // 2.1 m long
  box = new Box3().setFromObject(turned);
  const c = box.getCenter(new Vector3());
  turned.position.set(-c.x, -box.min.y, -c.z);
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 4, 3);
  const man = rider();
  man.rotation.y = ((yawDeg - 180) * Math.PI) / 180;
  const scene = new Scene().add(turned, man, new AmbientLight(0xffffff, 1.6), sun);
  const cam = new OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0.1, 30);
  cam.position.set(0, 0.7 + 8 * Math.sin(PITCH), 8 * Math.cos(PITCH));
  cam.lookAt(0, 0.7, 0);
  cam.updateMatrixWorld();
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(SIZE, SIZE);
  renderer.render(scene, cam);
  const image = document.createElement('canvas');
  image.width = image.height = SIZE;
  image.getContext('2d').drawImage(renderer.domElement, 0, 0);
  renderer.dispose();
  renderer.forceContextLoss();
  const foot = new Vector3(0, 0, 0).project(cam);
  return { image, footX: ((foot.x + 1) / 2) * SIZE, footY: ((1 - foot.y) / 2) * SIZE, pxPerM: SIZE / SPAN };
}

export function drawSprite(ctx, sprite, { x, y, pxPerM, lean = 0, lift = 0, squash = 1 }) {
  const k = pxPerM / sprite.pxPerM;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = `rgba(0,0,0,${0.4 / (1 + lift)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.35 * pxPerM, 0.14 * pxPerM, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.translate(0, -lift * pxPerM);
  ctx.rotate(lean);
  ctx.scale(k / Math.sqrt(squash), k * squash);
  ctx.drawImage(sprite.image, -sprite.footX, -sprite.footY);
  ctx.restore();
}
