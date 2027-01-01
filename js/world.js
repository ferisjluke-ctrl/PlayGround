import * as THREE from 'three';
import { GeoBuilder, makeBillboardCanvas, makeSignTexture } from './utils.js';
import { buildSky, buildOcean, buildGround } from './sky.js';
import { buildArchitecture, makePalmList, buildPalms, makePosterTextures } from './architecture.js';
import { buildStreetLamps, buildBeach, buildStreetFurniture, buildPier, buildBlimp } from './props.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/**
 * Build the whole 3D city. Returns references the game loop needs.
 */
export async function buildWorld(scene, renderer, keyart, onProgress = () => {}) {
  const B = new GeoBuilder(), G = new GeoBuilder();
  const colliders = [], signs = [];
  const billboardTex = makeBillboardCanvas(keyart);
  const billboardMat = new THREE.MeshBasicMaterial({ map: billboardTex, toneMapped: false });
  const posterTextures = makePosterTextures();
  const ctx = { scene, renderer, B, G, signs, colliders, billboardMat, posterTextures };

  onProgress(0.08, 'PAINTING THE SUNSET…');
  const sky = buildSky(scene);
  const ocean = buildOcean(scene);
  await nextFrame();

  onProgress(0.16, 'PAVING OCEAN DRIVE…');
  const palmList = makePalmList();
  const lamps = buildStreetLamps({ B, G, scene });
  const ground = buildGround(scene, palmList, lamps.lamps, renderer);
  await nextFrame();

  onProgress(0.32, 'RAISING THE NEON SKYLINE…');
  buildArchitecture(ctx);
  await nextFrame();

  onProgress(0.5, 'PLANTING PALMS ON VICE BEACH…');
  buildPalms(scene, palmList);
  buildBeach(ctx);
  buildStreetFurniture(ctx);
  await nextFrame();

  onProgress(0.62, 'BUILDING THE PIER…');
  const pier = buildPier(ctx);
  const blimp = buildBlimp(scene);
  await nextFrame();

  // Merge every coloured box in the city into two draw calls.
  const lambertMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const basicMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const solid = new THREE.Mesh(B.build(), lambertMat);
  solid.name = 'citySolid';
  const glow = new THREE.Mesh(G.build(), basicMat);
  glow.name = 'cityGlow';
  scene.add(solid, glow);

  // A glowing ring / beacon texture used for mission waypoints.
  const beaconTex = makeSignTexture('▼', { color: '#ffd166', fill: '#fff7dc', fontSize: 150, pad: 20, plaque: false, border: false }).texture;
  const beaconMat = new THREE.SpriteMaterial({ map: beaconTex, transparent: true, depthWrite: false, opacity: 0.95, toneMapped: false });

  onProgress(0.72, 'LIGHTING THE CITY…');
  await nextFrame();

  return {
    sky, ocean, ground, pier, blimp, lamps, palmList, colliders, signs,
    solid, glow, beaconMat,
    tris: (solid.geometry.index ? solid.geometry.index.count : solid.geometry.attributes.position.count) / 3,
  };
}
