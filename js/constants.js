import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(0.48, 0.155, -0.86).normalize();

export const WORLD = {
  oceanX: 0, roadHalf: 5,
  collinsX: -38, collinsHalf: 5,
  crossZ: [-140, -84, -28, 28, 84, 140], crossHalf: 4.5,
  blocks: [-112, -56, 0, 56, 112],
  bounds: { minX: -75.0, maxX: 23.0, minZ: -170.5, maxZ: 170.5 },
  start: {
    car: { x: 3.15, z: 65, yaw: Math.PI },
    player: { x: 0.75, z: 67.6, yaw: Math.PI },
  },
  destination: { x: 2.7, z: 8.4 },
  hideout: { x: -61.5, z: 140 },
  pier: { x: 44.5, z: -140 },
  waterEdge: 24,
};

export const LANDMARKS = [
  { x: 44.5, z: -140, label: 'VICE CITY PIER', icon: 'pier' },
  { x: -18, z: 67.5, label: 'FLAMINGO HOTEL', icon: 'hotel' },
  { x: -38, z: 0, label: 'COLLINS AVE', icon: 'road' },
  { x: 16, z: 0, label: 'VICE BEACH', icon: 'beach' },
];

// Hotel specifications — oceanfront row
export const OCEAN_HOTELS = [
  { z: 67.5, name: 'FLAMINGO', body: '#8fe0cf', trim: '#d9fff5', accent: '#ff4fa3', neon: '#ff2e93', neon2: '#2ff3ff', h: 20.5, floorColor: '#ff9a5c', vertical: 'HOTEL' },
  { z: 44.5, name: 'STARLITE', body: '#bca9ef', trim: '#efe7ff', accent: '#2ff3ff', neon: '#2ff3ff', neon2: '#ff4fa3', h: 16.2, floorColor: '#ffb95e', vertical: 'VICE' },
  { z: 11.5, name: 'CORAL', body: '#f28d77', trim: '#ffd0bd', accent: '#ffd166', neon: '#ffd166', neon2: '#2ff3ff', h: 17.4, floorColor: '#ff7f8f', vertical: 'CORAL' },
  { z: -11.5, name: 'THE TIDES', body: '#f4dba6', trim: '#fff3d1', accent: '#ff4fa3', neon: '#ff4fa3', neon2: '#2ff3ff', h: 19.2, floorColor: '#ff8c7a', vertical: 'TIDES' },
  { z: -44.5, name: 'RIVIERA', body: '#f39ab8', trim: '#ffe0eb', accent: '#2ff3ff', neon: '#2ff3ff', neon2: '#ffd166', h: 16.6, floorColor: '#ff9a6b', vertical: 'RIVIERA' },
  { z: -67.5, name: 'TROPIC', body: '#95e2d2', trim: '#dcfff8', accent: '#ffd166', neon: '#ffd166', neon2: '#ff4fa3', h: 21.0, floorColor: '#ff8a78', vertical: 'TROPIC' },
  { z: -100.5, name: 'SUNSET', body: '#f6b56e', trim: '#ffe1b5', accent: '#ff4fa3', neon: '#ff4fa3', neon2: '#2ff3ff', h: 15.5, floorColor: '#ff936b', vertical: 'SUNSET' },
  { z: -123.5, name: 'AURORA', body: '#a9b4f4', trim: '#e3e9ff', accent: '#2ff3ff', neon: '#2ff3ff', neon2: '#ff4fa3', h: 18.4, floorColor: '#ff8f86', vertical: 'AURORA' },
  { z: 100.5, name: 'LAGOON', body: '#8fd7e8', trim: '#d6f7ff', accent: '#ff4fa3', neon: '#ff2e93', neon2: '#ffd166', h: 18.0, floorColor: '#ff9372', vertical: 'LAGOON' },
  { z: 123.5, name: 'CARIB', body: '#f6c66e', trim: '#ffedc2', accent: '#2ff3ff', neon: '#2ff3ff', neon2: '#ff4fa3', h: 15.6, floorColor: '#ff9a7e', vertical: 'CARIB' },
  { z: 163.0, name: 'PARADISE', body: '#f3a0ba', trim: '#ffdfea', accent: '#ffd166', neon: '#ff2e93', neon2: '#2ff3ff', h: 17.2, floorColor: '#ff9c7a', vertical: 'PARADISE', outer: true },
  { z: -163.0, name: 'NEON', body: '#9be3d5', trim: '#dbfff8', accent: '#ff4fa3', neon: '#2ff3ff', neon2: '#ff2e93', h: 16.8, floorColor: '#ff947a', vertical: 'NEON', outer: true },
];

// Collins Avenue towers
export const COLLINS_HOTELS = [
  { z: 67.5, name: 'VICE', body: '#5d4a8c', trim: '#b7a6ec', neon: '#ff2e93', neon2: '#2ff3ff', h: 37, floorColor: '#ff9e86' },
  { z: 44.5, name: 'SUNSET', body: '#a85576', trim: '#ffc0d4', neon: '#ffd166', neon2: '#ff2e93', h: 30, floorColor: '#ffad7c' },
  { z: 11.5, name: 'TROPIC', body: '#2f7284', trim: '#9be6ee', neon: '#2ff3ff', neon2: '#ffd166', h: 35, floorColor: '#ffb38a' },
  { z: -11.5, name: 'AURORA', body: '#433b82', trim: '#b3b4ff', neon: '#ff4fa3', neon2: '#2ff3ff', h: 43, floorColor: '#ff9ab0', billboard: true },
  { z: -44.5, name: 'CARIB', body: '#9a5e51', trim: '#ffc9b6', neon: '#ffd166', neon2: '#ff7a59', h: 29, floorColor: '#ffc28c' },
  { z: -67.5, name: 'LAGOON', body: '#346a78', trim: '#9fe1ea', neon: '#2ff3ff', neon2: '#ff4fa3', h: 38, floorColor: '#ffb28c' },
  { z: -100.5, name: 'NEON', body: '#5a3a74', trim: '#e2b6ff', neon: '#ff2e93', neon2: '#2ff3ff', h: 32, floorColor: '#ff9bcf' },
  { z: -123.5, name: 'RIVIERA', body: '#8e4d6e', trim: '#ffc4dc', neon: '#ffd166', neon2: '#ff4fa3', h: 40, floorColor: '#ffb292' },
  { z: 100.5, name: 'CORAL', body: '#a15661', trim: '#ffc5c9', neon: '#2ff3ff', neon2: '#ffd166', h: 33, floorColor: '#ffb097' },
  { z: 123.5, name: 'PARADISE', body: '#3e5888', trim: '#b6caff', neon: '#ff2e93', neon2: '#ffd166', h: 39, floorColor: '#ffa8ba' },
  { z: 163.0, name: 'SAVOY', body: '#5c4b88', trim: '#c3b4f2', neon: '#ff2e93', neon2: '#2ff3ff', h: 35, floorColor: '#ff9e86', outer: true },
  { z: -163.0, name: 'MARLIN', body: '#2e6b7d', trim: '#9de5ee', neon: '#2ff3ff', neon2: '#ffd166', h: 36, floorColor: '#ffb38a', outer: true },
];

export const RADIO_STATIONS = [
  { freq: '98.6', name: 'FLAMINGO FM', track: 'Midnight Drive — Neon Arcadia' },
  { freq: '103.2', name: 'WAVE FM', track: 'Coral Coast — Palmetto Heat' },
  { freq: '88.8', name: 'NIGHTDRIVE', track: 'Afterglow — Vice City Allstars' },
];

export const COLLECTIBLE_POS = [
  { x: 6.7, z: 38.5 },
  { x: 20.2, z: 57.0 },
  { x: -15.0, z: 28.0 },
  { x: -38.0, z: 9.0 },
  { x: -63.0, z: 28.0 },
  { x: -61.0, z: -84.0 },
  { x: -38.0, z: -118.0 },
  { x: 19.6, z: -105.0 },
  { x: 6.9, z: -129.0 },
  { x: 2.8, z: 152.0 },
];

export const M2_CHECKPOINTS = [
  { x: -7.0, z: 28.0, label: 'TURN WEST' },
  { x: -38.0, z: 28.0, label: 'COLLINS AVE' },
  { x: -38.0, z: -28.0, label: 'DOWNTOWN' },
  { x: -38.0, z: -84.0, label: 'PIER EXIT' },
  { x: -8.0, z: -84.0, label: 'TURN NORTH' },
];

export const M2_FINISH = { x: 2.7, z: -127.5, label: 'PIER DISTRICT' };

export const STUNTS = { ramp: { x: 10.9, z: 100, w: 6.5, l: 7.5 } };
