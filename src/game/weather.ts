import * as THREE from 'three';

export type WeatherKind = 'clear' | 'wind' | 'rain' | 'sandstorm';

export interface WeatherSystem {
  /** Advance weather; returns current kind + intensity 0..1. */
  update: (dt: number, focusX: number, focusZ: number, scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) => { kind: WeatherKind; intensity: number; changed: WeatherKind | null };
  setWetRoads: (wet: number) => void;
  dispose: () => void;
}

const CYCLE: WeatherKind[] = ['clear', 'wind', 'rain', 'clear', 'sandstorm', 'wind', 'clear', 'rain'];

/**
 * Dynamic weather: مطر / هوا / عاصفة رملية with smooth transitions.
 * Rain = falling streak points around the player; sandstorm = fast
 * horizontal dust points + orange fog; wind = light dust streaks.
 * Wet roads: road materials get low roughness (shiny reflections).
 */
export function createWeatherSystem(scene: THREE.Scene, roadMats: THREE.MeshStandardMaterial[]): WeatherSystem {
  const COUNT = 1400;
  const positions = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 90;
    positions[i * 3 + 1] = Math.random() * 42;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    speeds[i] = 0.7 + Math.random() * 0.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#cfe6ff', size: 0.32, transparent: true, opacity: 0, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  let kind: WeatherKind = 'clear';
  let cycleIdx = 0;
  let timer = 55; // first change after ~55s so Le sees it happen
  let intensity = 0;
  let wet = 0;
  const fogSand = new THREE.Color('#d9a05b');
  const fogRain = new THREE.Color('#8fa5b8');
  const tmpColor = new THREE.Color();

  const setWetRoads = (w: number) => {
    for (const m of roadMats) {
      m.roughness = THREE.MathUtils.lerp(0.88, 0.28, w);
      m.metalness = THREE.MathUtils.lerp(0.05, 0.35, w);
    }
  };

  const update: WeatherSystem['update'] = (dt, focusX, focusZ, sc, sun, hemi) => {
    timer -= dt;
    let changed: WeatherKind | null = null;
    if (timer <= 0) {
      cycleIdx = (cycleIdx + 1) % CYCLE.length;
      kind = CYCLE[cycleIdx];
      timer = kind === 'clear' ? 70 + Math.random() * 40 : 55 + Math.random() * 35;
      changed = kind;
    }
    const target = kind === 'clear' ? 0 : kind === 'wind' ? 0.45 : 1;
    intensity = THREE.MathUtils.lerp(intensity, target, Math.min(1, dt * 0.25));
    wet = THREE.MathUtils.lerp(wet, kind === 'rain' ? intensity : 0, Math.min(1, dt * 0.12));
    setWetRoads(wet);

    // Particles follow the player
    points.position.set(focusX, 0, focusZ);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const isRain = kind === 'rain';
    const fall = isRain ? 34 : 2.5;
    const blow = kind === 'sandstorm' ? 30 : kind === 'wind' ? 13 : isRain ? 5 : 0;
    for (let i = 0; i < COUNT; i++) {
      let y = arr[i * 3 + 1] - fall * speeds[i] * dt * Math.max(intensity, 0.001);
      let x = arr[i * 3] + blow * speeds[i] * dt;
      if (y < 0) y = 40 + Math.random() * 4;
      if (x > 46) x = -46;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
    }
    pos.needsUpdate = true;
    mat.opacity = intensity * (isRain ? 0.75 : 0.55);
    mat.color.set(isRain ? '#cfe6ff' : '#e8c188');
    mat.size = isRain ? 0.3 : 0.42;
    points.visible = intensity > 0.02;

    // Atmosphere: fog + dimmed sun, smooth
    if (sc.fog instanceof THREE.FogExp2) {
      const baseDensity = sc.fog.density;
      const extra = kind === 'sandstorm' ? 0.0042 : kind === 'rain' ? 0.0016 : kind === 'wind' ? 0.0007 : 0;
      sc.fog.density = baseDensity + extra * intensity;
      if (intensity > 0.02 && kind !== 'clear') {
        tmpColor.copy(kind === 'sandstorm' ? fogSand : fogRain);
        sc.fog.color.lerp(tmpColor, intensity * 0.55);
        if (sc.background instanceof THREE.Color) sc.background.lerp(tmpColor, intensity * 0.4);
      }
    }
    const dim = 1 - intensity * (kind === 'sandstorm' ? 0.45 : kind === 'rain' ? 0.35 : 0.12);
    sun.intensity *= dim;
    hemi.intensity *= 1 - intensity * 0.15;

    return { kind, intensity, changed };
  };

  return {
    update,
    setWetRoads,
    dispose: () => {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}

export const WEATHER_LABELS: Record<WeatherKind, string> = {
  clear: 'الجو صافي ☀️',
  wind: 'هوا قوي 💨',
  rain: 'مطر 🌧️',
  sandstorm: 'عاصفة رملية 🌪️',
};
