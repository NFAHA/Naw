import * as THREE from 'three';

export interface SkySystem {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  update: (hour: number, targetX: number, targetZ: number) => number; // returns nightFactor 0..1
  dispose: () => void;
}

const _cTopDay = new THREE.Color('#1c6cb8');
const _cHorDay = new THREE.Color('#9fc3e4');
const _cTopSet = new THREE.Color('#1b2e73');
const _cHorSet = new THREE.Color('#d97aa0');
const _cTopNight = new THREE.Color('#0b1e63');
const _cHorNight = new THREE.Color('#2d4b96');

const _topCur = new THREE.Color();
const _horCur = new THREE.Color();
const _fogCur = new THREE.Color();
const _sunColorDay = new THREE.Color('#fff2d6');
const _sunColorSet = new THREE.Color('#ff9a62');
const _sunColorNight = new THREE.Color('#8cb2ff');

export function createSkySystem(scene: THREE.Scene, isSoftwareGl: boolean): SkySystem {
  const group = new THREE.Group();

  // Gradient sky dome shader (fast, zero-texture, looks gorgeous at day/sunset/night!)
  const skyGeo = new THREE.SphereGeometry(1450, 28, 18);
  const skyUniforms = {
    topColor: { value: _cTopDay.clone() },
    horizonColor: { value: _cHorDay.clone() },
    sunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() },
    sunColor: { value: new THREE.Color('#fff6db') },
    sunGlow: { value: 1.0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunGlow;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = pow(max(dir.y, 0.0), 0.55);
        vec3 col = mix(horizonColor, topColor, h);
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 36.0) * 0.28 * sunGlow;
        col += sunColor * smoothstep(0.996, 0.999, sunAmt) * 1.1 * sunGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Night stars (Instanced points)
  const starCount = 450;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 1320;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6f0ff,
    size: 4.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  scene.add(group);

  // Balanced 3-point outdoor lighting rig
  const hemiLight = new THREE.HemisphereLight('#a8d0f5', '#9e7c52', 0.6);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff2d6', 1.9);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 420;
    const d = 95;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Cool sky rim light so shaded silhouettes stay sculpted
  const rimLight = new THREE.DirectionalLight('#8ab4f8', 0.3);
  rimLight.position.set(-80, 70, -110);
  scene.add(rimLight);

  scene.fog = new THREE.FogExp2('#9fc3e4', 0.00085);

  const update = (hour: number, targetX: number, targetZ: number): number => {
    const h = ((hour % 24) + 24) % 24;
    // Keep dome centered around player so horizon never clips
    group.position.set(targetX, 0, targetZ);

    // Sun angle (6 = sunrise, 12 = noon, 18 = sunset)
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sx = Math.cos(sunAngle) * 140;
    const sy = Math.sin(sunAngle) * 135;
    const sz = 75;

    // Determine blend weights for day / sunset / night
    let sunsetFactor = 0;
    let nightFactor = 0;
    if (h >= 7.5 && h <= 16.5) {
      nightFactor = 0;
      sunsetFactor = 0;
    } else if (h > 16.5 && h < 19.5) {
      const t = (h - 16.5) / 3.0;
      sunsetFactor = Math.sin(t * Math.PI);
      nightFactor = THREE.MathUtils.smoothstep(t, 0.35, 1.0);
    } else if (h >= 4.5 && h < 7.5) {
      const t = (h - 4.5) / 3.0;
      sunsetFactor = Math.sin(t * Math.PI);
      nightFactor = 1 - THREE.MathUtils.smoothstep(t, 0.0, 0.65);
    } else {
      nightFactor = 1;
      sunsetFactor = 0;
    }

    // Sky colors
    _topCur.copy(_cTopDay).lerp(_cTopNight, nightFactor).lerp(_cTopSet, sunsetFactor * 0.8);
    _horCur.copy(_cHorDay).lerp(_cHorNight, nightFactor).lerp(_cHorSet, sunsetFactor * 0.92);
    _fogCur.copy(_horCur);

    skyUniforms.topColor.value.copy(_topCur);
    skyUniforms.horizonColor.value.copy(_horCur);
    skyUniforms.sunDir.value.set(sx, Math.max(-20, sy), sz).normalize();
    skyUniforms.sunColor.value.copy(_sunColorDay).lerp(_sunColorSet, sunsetFactor);
    skyUniforms.sunGlow.value = Math.max(0.08, 1 - nightFactor * 0.92);

    starMat.opacity = THREE.MathUtils.clamp((nightFactor - 0.25) * 1.4, 0, 0.92);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_fogCur);
      scene.fog.density = 0.0008 + nightFactor * 0.0003;
    }
    scene.background = _fogCur;

    // Key light follows player for crisp local shadows
    if (sy > 4) {
      sunLight.position.set(targetX + sx, sy + 20, targetZ + sz);
      sunLight.color.copy(_sunColorDay).lerp(_sunColorSet, sunsetFactor);
      sunLight.intensity = THREE.MathUtils.lerp(1.55, 0.38, nightFactor) + sunsetFactor * 0.15;
    } else {
      sunLight.position.set(targetX - 75, 115, targetZ + 65);
      sunLight.color.copy(_sunColorNight);
      sunLight.intensity = 0.42; // moonlight, not daylight
    }
    sunLight.target.position.set(targetX, 0, targetZ);

    // Hemisphere ambient fill
    hemiLight.intensity = THREE.MathUtils.lerp(0.5, 0.26, nightFactor);
    hemiLight.color.set(nightFactor > 0.5 ? '#5582e8' : sunsetFactor > 0.4 ? '#ffbe9a' : '#a8d0f5');
    hemiLight.groundColor.set(nightFactor > 0.5 ? '#3b2c40' : '#a07e52');

    rimLight.intensity = THREE.MathUtils.lerp(0.18, 0.2, nightFactor);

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
