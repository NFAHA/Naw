import * as THREE from 'three';
import { CityId } from './types';

export interface SkySystem {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  update: (hour: number, targetX: number, targetZ: number, city?: CityId) => number; // returns nightFactor 0..1
  dispose: () => void;
}

// Vibrant GTA-6 / crisp sunlit sky palette (no muddy orange/purple soup!)
const CITY_DAY_TOP: Record<CityId, THREE.Color> = {
  riyadh: new THREE.Color('#0a4d9c'),
  jeddah: new THREE.Color('#0284c7'),
  dubai: new THREE.Color('#0ea5e9'),
  kuwait: new THREE.Color('#0369a1'),
};
const CITY_DAY_HOR: Record<CityId, THREE.Color> = {
  riyadh: new THREE.Color('#c4e6f7'),
  jeddah: new THREE.Color('#9be7f5'),
  dubai: new THREE.Color('#b4ecfa'),
  kuwait: new THREE.Color('#a5e1f8'),
};
const _cTopSet = new THREE.Color('#1b3b73');
const _cHorSet = new THREE.Color('#f4a261'); // clean golden-hour peach, zero magenta-purple!
const _cTopNight = new THREE.Color('#06122e');
const _cHorNight = new THREE.Color('#163161');

const _topCur = new THREE.Color();
const _horCur = new THREE.Color();
const _fogCur = new THREE.Color();
const _sunColorDay = new THREE.Color('#fff8e6');
const _sunColorSet = new THREE.Color('#ffb870');
const _sunColorNight = new THREE.Color('#9ac0ff');

export function createSkySystem(scene: THREE.Scene, isSoftwareGl: boolean): SkySystem {
  const group = new THREE.Group();

  // Gradient sky dome shader with crisp procedural drifting clouds!
  const skyGeo = new THREE.SphereGeometry(2300, 32, 20);
  const skyUniforms = {
    topColor: { value: CITY_DAY_TOP.riyadh.clone() },
    horizonColor: { value: CITY_DAY_HOR.riyadh.clone() },
    sunDir: { value: new THREE.Vector3(0.45, 0.78, 0.35).normalize() },
    sunColor: { value: new THREE.Color('#fffbe8') },
    sunGlow: { value: 1.0 },
    time: { value: 0.0 },
    cloudAlpha: { value: 0.85 },
    cloudColor: { value: new THREE.Color('#ffffff') },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunGlow;
      uniform float time;
      uniform float cloudAlpha;
      uniform vec3 cloudColor;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise(p);
          p *= 2.05;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = pow(max(dir.y, 0.0), 0.52);
        vec3 col = mix(horizonColor, topColor, h);

        // Soft volumetric-style drifting clouds above the horizon
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.45;
          uv.x += time * 0.012;
          float n = fbm(uv * 1.15);
          float detail = fbm(uv * 3.1 + 7.3);
          float c = smoothstep(0.47, 0.8, n * 0.78 + detail * 0.34) * smoothstep(0.03, 0.22, dir.y);
          float billow = fbm(uv * 6.5 - time * 0.008);
          vec3 shaded = cloudColor * (0.55 + detail * 0.42 + billow * 0.28);
          col = mix(col, shaded, c * cloudAlpha);
        }

        // Crisp sun disc + clean warm halo
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 42.0) * 0.28 * sunGlow;
        col += sunColor * smoothstep(0.9965, 0.9992, sunAmt) * 1.15 * sunGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Night stars
  const starCount = 520;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.45;
    const r = 2100;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xf0f7ff,
    size: 4.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  scene.add(group);

  // Crisp balanced outdoor lighting rig (GTA-6 vivid sunlight & cool sky bounce!)
  const hemiLight = new THREE.HemisphereLight('#bfe4ff', '#7a5c38', 0.42);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff1d6', 3.6);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 420;
    const d = 135;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 1.2;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Cool coastal rim light so car curves & skyline towers shine
  const rimLight = new THREE.DirectionalLight('#93c5fd', 0.75);
  rimLight.position.set(-90, 80, -110);
  scene.add(rimLight);

  scene.fog = new THREE.FogExp2('#c4e6f7', 0.00019);

  const startMs = performance.now();

  const update = (hour: number, targetX: number, targetZ: number, city: CityId = 'riyadh'): number => {
    const h = ((hour % 24) + 24) % 24;
    group.position.set(targetX, 0, targetZ);
    skyUniforms.time.value = (performance.now() - startMs) * 0.001;

    // Sun arc (6 sunrise, 12 noon, 18 sunset)
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sx = Math.cos(sunAngle) * 145;
    const sy = Math.sin(sunAngle) * 140;
    const sz = 78;

    let sunsetFactor = 0;
    let nightFactor = 0;
    if (h >= 7.2 && h <= 16.8) {
      nightFactor = 0;
      sunsetFactor = 0;
    } else if (h > 16.8 && h < 19.6) {
      const t = (h - 16.8) / 2.8;
      sunsetFactor = Math.sin(t * Math.PI) * 0.85;
      nightFactor = THREE.MathUtils.smoothstep(t, 0.42, 1.0);
    } else if (h >= 4.6 && h < 7.2) {
      const t = (h - 4.6) / 2.6;
      sunsetFactor = Math.sin(t * Math.PI) * 0.78;
      nightFactor = 1 - THREE.MathUtils.smoothstep(t, 0.0, 0.6);
    } else {
      nightFactor = 1;
      sunsetFactor = 0;
    }

    const dayTop = CITY_DAY_TOP[city];
    const dayHor = CITY_DAY_HOR[city];

    _topCur.copy(dayTop).lerp(_cTopNight, nightFactor).lerp(_cTopSet, sunsetFactor * 0.55);
    _horCur.copy(dayHor).lerp(_cHorNight, nightFactor).lerp(_cHorSet, sunsetFactor * 0.65);
    _fogCur.copy(_horCur);

    skyUniforms.topColor.value.copy(_topCur);
    skyUniforms.horizonColor.value.copy(_horCur);
    skyUniforms.sunDir.value.set(sx, Math.max(-18, sy), sz).normalize();
    skyUniforms.sunColor.value.copy(_sunColorDay).lerp(_sunColorSet, sunsetFactor);
    skyUniforms.sunGlow.value = Math.max(0.1, 1 - nightFactor * 0.9);
    skyUniforms.cloudAlpha.value = THREE.MathUtils.lerp(0.88, 0.14, nightFactor);
    skyUniforms.cloudColor.value.set(nightFactor > 0.5 ? '#2c4c80' : sunsetFactor > 0.3 ? '#ffe0bd' : '#ffffff');

    starMat.opacity = THREE.MathUtils.clamp((nightFactor - 0.3) * 1.35, 0, 0.92);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_fogCur);
      // Clean light haze so distant skyline & cars remain razor-sharp!
      scene.fog.density = 0.00019 + nightFactor * 0.00026;
    }
    scene.background = _fogCur;

    if (sy > 4) {
      sunLight.position.set(targetX + sx, sy + 24, targetZ + sz);
      sunLight.color.copy(_sunColorDay).lerp(_sunColorSet, sunsetFactor * 0.7);
      sunLight.intensity = THREE.MathUtils.lerp(3.6, 0.5, nightFactor);
    } else {
      sunLight.position.set(targetX - 75, 120, targetZ + 65);
      sunLight.color.copy(_sunColorNight);
      sunLight.intensity = 0.55;
    }
    sunLight.target.position.set(targetX, 0, targetZ);

    hemiLight.intensity = THREE.MathUtils.lerp(0.42, 0.3, nightFactor);
    hemiLight.color.set(nightFactor > 0.5 ? '#6ea8fe' : sunsetFactor > 0.35 ? '#ffd4a8' : '#cce8ff');
    hemiLight.groundColor.set(nightFactor > 0.5 ? '#22314d' : city === 'dubai' ? '#64748b' : '#b3956e');

    rimLight.intensity = THREE.MathUtils.lerp(0.8, 0.36, nightFactor);

    return nightFactor;
  };

  return {
    group,
    sunLight,
    hemiLight,
    rimLight,
    update,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
    },
  };
}
