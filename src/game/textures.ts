import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAniso = 8,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  roadNS: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  najdiBump: THREE.CanvasTexture;
  tileBump: THREE.CanvasTexture;
  roadHighway: THREE.CanvasTexture;
  asphaltPlain: THREE.CanvasTexture;
  curbStripe: THREE.CanvasTexture;
  laneArrow: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  desertSand: THREE.CanvasTexture;
  skyscraperDay: THREE.CanvasTexture;
  skyscraperEmissive: THREE.CanvasTexture;
  najdiWall: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  tileFloor: THREE.CanvasTexture;
  shawarmaMenu: THREE.CanvasTexture;
  shawarmaMarquee: THREE.CanvasTexture;
  pharmacySign: THREE.CanvasTexture;
  boulevardSign: THREE.CanvasTexture;
  saudiFlag: THREE.CanvasTexture;
  riyadhPlate: THREE.CanvasTexture;
  crownBack: THREE.CanvasTexture;
  highwayGantryKafd: THREE.CanvasTexture;
  highwayGantryKingFahd: THREE.CanvasTexture;
  billboard1: THREE.CanvasTexture;
  billboard2: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAniso: number): TextureBundle {
  const disposables: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    disposables.push(t);
    return t;
  };

  // 1. Standard multi-lane city road (asphalt runs along V)
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#252931';
  rctx.fillRect(0, 0, 512, 512);
  // Asphalt aggregate speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 28);
    rctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Repaired asphalt patches + cracks so the surface is not flat
  for (let i = 0; i < 14; i++) {
    rctx.fillStyle = `rgba(${18 + Math.random() * 22},${20 + Math.random() * 22},${26 + Math.random() * 22},0.35)`;
    rctx.beginPath();
    rctx.ellipse(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 90, 18 + Math.random() * 50, Math.random() * 3, 0, Math.PI * 2);
    rctx.fill();
  }
  rctx.strokeStyle = 'rgba(10,11,14,0.5)';
  rctx.lineWidth = 1.6;
  for (let i = 0; i < 10; i++) {
    let x = Math.random() * 512; let y = Math.random() * 512;
    rctx.beginPath(); rctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 70; y += Math.random() * 55; rctx.lineTo(x, y); }
    rctx.stroke();
  }
  // Subtle tire wear tracks
  rctx.fillStyle = 'rgba(12,14,18,0.22)';
  rctx.fillRect(85, 0, 48, 512);
  rctx.fillRect(150, 0, 48, 512);
  rctx.fillRect(310, 0, 48, 512);
  rctx.fillRect(375, 0, 48, 512);
  // Edge lines
  rctx.fillStyle = '#f8fafc';
  rctx.fillRect(14, 0, 9, 512);
  rctx.fillRect(489, 0, 9, 512);
  // Double center amber line
  rctx.fillStyle = '#f5b921';
  rctx.fillRect(245, 0, 7, 512);
  rctx.fillRect(260, 0, 7, 512);
  // Dashed lane lines
  rctx.fillStyle = '#f1f5f9';
  for (let y = 0; y < 512; y += 64) {
    rctx.fillRect(129, y + 8, 8, 40);
    rctx.fillRect(375, y + 8, 8, 40);
  }
  // Reflective road studs
  rctx.fillStyle = '#fde68a';
  for (let y = 32; y < 512; y += 64) { rctx.beginPath(); rctx.arc(256, y, 4, 0, Math.PI * 2); rctx.fill(); }
  // Worn paint + oil stains over the markings so lanes look driven-on
  for (let i = 0; i < 900; i++) {
    rctx.fillStyle = `rgba(30,33,39,${0.12 + Math.random() * 0.3})`;
    rctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 5, 2 + Math.random() * 9);
  }
  for (let i = 0; i < 7; i++) {
    const ox = 90 + Math.random() * 330; const oy = Math.random() * 512;
    const og = rctx.createRadialGradient(ox, oy, 2, ox, oy, 22 + Math.random() * 30);
    og.addColorStop(0, 'rgba(8,9,12,0.5)'); og.addColorStop(1, 'rgba(8,9,12,0)');
    rctx.fillStyle = og; rctx.beginPath(); rctx.arc(ox, oy, 55, 0, Math.PI * 2); rctx.fill();
  }
  const roadNS = track(finalizeTexture(rc, 1, 16, maxAniso));
  const roadBump = track(finalizeTexture(rc, 1, 16, maxAniso, false));

  // 2. Wide Highway (King Fahd Road)
  const [hc, hctx] = makeCanvas(512, 512);
  hctx.fillStyle = '#20242c';
  hctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 26);
    hctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    hctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 12; i++) {
    hctx.fillStyle = `rgba(${16 + Math.random() * 20},${18 + Math.random() * 20},${24 + Math.random() * 20},0.35)`;
    hctx.beginPath();
    hctx.ellipse(Math.random() * 512, Math.random() * 512, 40 + Math.random() * 90, 20 + Math.random() * 46, Math.random() * 3, 0, Math.PI * 2);
    hctx.fill();
  }
  // Shoulders
  hctx.fillStyle = '#f5b921';
  hctx.fillRect(18, 0, 6, 512);
  hctx.fillRect(488, 0, 6, 512);
  // Center divider strip
  hctx.fillStyle = '#404550';
  hctx.fillRect(236, 0, 40, 512);
  hctx.fillStyle = '#e5b85c';
  hctx.fillRect(230, 0, 6, 512);
  hctx.fillRect(276, 0, 6, 512);
  // 3-lane dashed dividers each side
  hctx.fillStyle = '#f8fafc';
  for (let y = 0; y < 512; y += 64) {
    hctx.fillRect(87, y + 7, 7, 38);
    hctx.fillRect(159, y + 7, 7, 38);
    hctx.fillRect(347, y + 7, 7, 38);
    hctx.fillRect(419, y + 7, 7, 38);
  }
  hctx.fillStyle = '#fde68a';
  for (let y = 32; y < 512; y += 64) {
    hctx.beginPath(); hctx.arc(233, y, 4, 0, Math.PI * 2); hctx.fill();
    hctx.beginPath(); hctx.arc(279, y, 4, 0, Math.PI * 2); hctx.fill();
  }
  const roadHighway = track(finalizeTexture(hc, 1, 18, maxAniso));

  // 2b. Plain asphalt (intersections / roundabouts) with aggregate noise
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#262a31';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 26 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  for (let i = 0; i < 8; i++) {
    actx.fillStyle = 'rgba(14,16,20,0.28)';
    actx.beginPath();
    actx.ellipse(Math.random() * 256, Math.random() * 256, 22 + Math.random() * 55, 12 + Math.random() * 30, Math.random() * 3, 0, Math.PI * 2);
    actx.fill();
  }
  const asphaltPlain = track(finalizeTexture(ac, 3, 3, maxAniso));

  // 2c. Saudi black/yellow painted curb stripes (repeats along length)
  const [cc, cctx] = makeCanvas(128, 32);
  cctx.fillStyle = '#f5b921';
  cctx.fillRect(0, 0, 128, 32);
  cctx.fillStyle = '#17191d';
  cctx.fillRect(0, 0, 64, 32);
  cctx.fillStyle = 'rgba(255,255,255,0.14)';
  cctx.fillRect(0, 0, 128, 5);
  const curbStripe = track(finalizeTexture(cc, 1, 1, maxAniso));

  // 2d. White lane direction arrow decal (transparent)
  const [arc, arctx] = makeCanvas(128, 256);
  arctx.clearRect(0, 0, 128, 256);
  arctx.fillStyle = 'rgba(248,250,252,0.92)';
  arctx.beginPath();
  arctx.moveTo(64, 8);
  arctx.lineTo(116, 92);
  arctx.lineTo(84, 92);
  arctx.lineTo(84, 248);
  arctx.lineTo(44, 248);
  arctx.lineTo(44, 92);
  arctx.lineTo(12, 92);
  arctx.closePath();
  arctx.fill();
  const laneArrow = track(finalizeTexture(arc, 1, 1, maxAniso));
  laneArrow.wrapS = THREE.ClampToEdgeWrapping;
  laneArrow.wrapT = THREE.ClampToEdgeWrapping;

  // 3. Limestone Riyadh Sidewalk pavers
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#7d6f57';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = Math.floor(Math.random() * 14) - 7;
      sctx.fillStyle = `rgb(${148 + shade},${134 + shade},${110 + shade})`;
      sctx.fillRect(x + 1, y + 1, 30, 30);
      sctx.fillStyle = 'rgba(255,246,225,0.20)';
      sctx.fillRect(x + 1, y + 1, 30, 2); sctx.fillRect(x + 1, y + 1, 2, 30);
      sctx.fillStyle = 'rgba(40,32,20,0.28)';
      sctx.fillRect(x + 1, y + 29, 30, 2); sctx.fillRect(x + 29, y + 1, 2, 30);
    }
  }
  sctx.strokeStyle = 'rgba(52,44,32,0.75)';
  sctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    sctx.beginPath();
    sctx.moveTo(i, 0);
    sctx.lineTo(i, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, i);
    sctx.lineTo(256, i);
    sctx.stroke();
  }
  for (let i = 0; i < 2600; i++) {
    sctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,210,0.13)' : 'rgba(60,48,30,0.15)';
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  for (let i = 0; i < 6; i++) {
    sctx.fillStyle = 'rgba(70,58,40,0.16)';
    sctx.beginPath();
    sctx.ellipse(Math.random() * 256, Math.random() * 256, 18 + Math.random() * 40, 10 + Math.random() * 22, Math.random() * 3, 0, Math.PI * 2);
    sctx.fill();
  }
  const sidewalk = track(finalizeTexture(sc, 16, 16, maxAniso));
  const sidewalkBump = track(finalizeTexture(sc, 16, 16, maxAniso, false));

  // 4. Desert Sand Ground
  const [dc, dctx] = makeCanvas(512, 512);
  dctx.fillStyle = '#b98f5c';
  dctx.fillRect(0, 0, 512, 512);
  // Subtle wind ripples
  for (let y = 0; y < 512; y += 8) {
    const a = 0.04 + Math.sin(y * 0.14) * 0.03;
    dctx.fillStyle = y % 16 === 0 ? `rgba(245,222,188,${a})` : `rgba(155,112,68,${a})`;
    dctx.fillRect(0, y, 512, 6);
  }
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    dctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,215,0.16)' : 'rgba(130,90,50,0.16)';
    dctx.fillRect(x, y, 3, 2);
  }
  const desertSand = track(finalizeTexture(dc, 28, 28, maxAniso));
  const sandBump = track(finalizeTexture(dc, 28, 28, maxAniso, false));

  // 5. Skyscraper curtain-wall (day & emissive night with electric blue/gold edge strips!)
  const [bc, bctx] = makeCanvas(512, 512);
  const [bec, bectx] = makeCanvas(512, 512);
  bctx.fillStyle = '#253c59';
  bctx.fillRect(0, 0, 512, 512);
  bectx.fillStyle = '#040914';
  bectx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 16;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = c * cw + 4;
      const gy = r * rh + 4;
      const gw = cw - 8;
      const gh = rh - 8;
      const tint = Math.random();
      const glassGrad = bctx.createLinearGradient(gx, gy, gx + gw * 0.4, gy + gh);
      if (tint < 0.35) { glassGrad.addColorStop(0, '#5b84ad'); glassGrad.addColorStop(0.55, '#33597e'); glassGrad.addColorStop(1, '#223e5c'); }
      else if (tint < 0.7) { glassGrad.addColorStop(0, '#476f96'); glassGrad.addColorStop(0.55, '#2a4a6c'); glassGrad.addColorStop(1, '#1b3350'); }
      else { glassGrad.addColorStop(0, '#7ba3c4'); glassGrad.addColorStop(0.5, '#4e7aa6'); glassGrad.addColorStop(1, '#2c4f73'); }
      bctx.fillStyle = glassGrad;
      bctx.fillRect(gx, gy, gw, gh);
      // Diagonal sky sheen across the pane
      bctx.fillStyle = 'rgba(220,238,255,0.13)';
      bctx.beginPath();
      bctx.moveTo(gx + gw * 0.15, gy + gh); bctx.lineTo(gx + gw * 0.55, gy);
      bctx.lineTo(gx + gw * 0.8, gy); bctx.lineTo(gx + gw * 0.4, gy + gh);
      bctx.closePath(); bctx.fill();
      bctx.fillStyle = 'rgba(255,255,255,0.16)';
      bctx.fillRect(gx, gy, gw, 3);
      bctx.fillStyle = 'rgba(6,12,22,0.35)';
      bctx.fillRect(gx, gy + gh - 3, gw, 3);

      // Night window lighting (rich amber + cool sky blue mix)
      const lit = Math.random();
      if (lit > 0.34) {
        const warm = Math.random();
        if (warm < 0.44) bectx.fillStyle = '#ffda8f';
        else if (warm < 0.72) bectx.fillStyle = '#fff2d6';
        else bectx.fillStyle = '#6ec2ff';
        bectx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      } else if (lit > 0.2) {
        bectx.fillStyle = '#243a59';
        bectx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      }
    }
  }
  // Vertical neon sapphire architectural accent edges
  bectx.fillStyle = '#3b82f6';
  bectx.fillRect(0, 0, 10, 512);
  bectx.fillRect(502, 0, 10, 512);
  // Vertical mullions between window columns
  bctx.fillStyle = '#141f30';
  for (let c = 0; c <= cols; c++) bctx.fillRect(c * cw - 2, 0, 5, 512);
  // Spandrel bands
  bctx.fillStyle = '#182436';
  for (let r = 0; r <= rows; r++) {
    bctx.fillRect(0, r * rh - 2, 512, 5);
  }
  const skyscraperDay = track(finalizeTexture(bc, 2, 4, maxAniso));
  const facadeBump = track(finalizeTexture(bc, 2, 4, maxAniso, false));
  const skyscraperEmissive = track(finalizeTexture(bec, 2, 4, maxAniso));

  // 6. Traditional Najdi mudbrick/sandstone wall
  const [nc, nctx] = makeCanvas(512, 512);
  nctx.fillStyle = '#d3b289';
  nctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    nctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,235,205,0.15)' : 'rgba(130,90,50,0.18)';
    nctx.fillRect(x, y, 4, 3);
  }
  nctx.strokeStyle = 'rgba(120,84,48,0.18)';
  nctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    nctx.beginPath();
    nctx.moveTo(0, y);
    nctx.lineTo(512, y);
    nctx.stroke();
  }
  nctx.fillStyle = '#5c4129';
  for (let x = 64; x < 512; x += 128) {
    for (const rowY of [160, 320]) {
      nctx.beginPath();
      nctx.moveTo(x - 16, rowY + 18);
      nctx.lineTo(x + 16, rowY + 18);
      nctx.lineTo(x, rowY - 10);
      nctx.closePath();
      nctx.fill();
    }
  }
  const najdiWall = track(finalizeTexture(nc, 2, 2, maxAniso));
  const najdiBump = track(finalizeTexture(nc, 2, 2, maxAniso, false));

  // 7. Real grass: thousands of individual blades over soil patches
  const [gc, gctx] = makeCanvas(512, 512);
  gctx.fillStyle = '#2e5d33';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { // soil / dry patches
    gctx.fillStyle = ['#356b3a', '#2a5430', '#417a3d', '#4a7a35'][i % 4];
    gctx.beginPath();
    gctx.ellipse(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 46, 12 + Math.random() * 30, Math.random() * 3, 0, 7);
    gctx.fill();
  }
  const bladeGreens = ['#57a64b', '#3f8f42', '#6fbf57', '#2f7a38', '#86cc68', '#4c9a4a'];
  gctx.lineCap = 'round';
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 8 + Math.random() * 14;
    const lean = (Math.random() - 0.5) * 8;
    gctx.strokeStyle = bladeGreens[(Math.random() * bladeGreens.length) | 0];
    gctx.lineWidth = 1.9 + Math.random() * 1.6;
    gctx.beginPath();
    gctx.moveTo(x, y);
    gctx.quadraticCurveTo(x + lean * 0.4, y - h * 0.6, x + lean, y - h);
    gctx.stroke();
  }
  const grass = track(finalizeTexture(gc, 14, 14, maxAniso));
  const grassBump = track(finalizeTexture(gc, 14, 14, maxAniso, false));

  // 8. Soft radial contact shadow
  const [csc, csctx] = makeCanvas(128, 128);
  const grad = csctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = grad;
  csctx.fillRect(0, 0, 128, 128);
  const contactShadow = track(finalizeTexture(csc, 1, 1, maxAniso, true));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Interior floor tile
  const [tc, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#b8a88e';
  tctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      tctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#c9b99c' : '#a08a6c';
      tctx.fillRect(x + 1, y + 1, 62, 62);
      tctx.strokeStyle = 'rgba(120,100,74,0.35)';
      tctx.lineWidth = 1;
      for (let v = 0; v < 3; v++) {
        tctx.beginPath();
        let vx = x + 6 + Math.random() * 50; let vy = y + 4;
        tctx.moveTo(vx, vy);
        for (let k = 0; k < 4; k++) { vx += (Math.random() - 0.5) * 22; vy += 14; tctx.lineTo(vx, vy); }
        tctx.stroke();
      }
      tctx.fillStyle = 'rgba(255,250,235,0.16)';
      tctx.fillRect(x + 1, y + 1, 62, 2);
    }
  }
  const tileFloor = track(finalizeTexture(tc, 4, 4, maxAniso));
  const tileBump = track(finalizeTexture(tc, 4, 4, maxAniso, false));

  // 10. Page Shawarma House interior menu board
  const [mc, mctx] = makeCanvas(512, 256);
  mctx.fillStyle = '#24120d';
  mctx.fillRect(0, 0, 512, 256);
  mctx.strokeStyle = '#f5b041';
  mctx.lineWidth = 6;
  mctx.strokeRect(8, 8, 496, 240);
  mctx.fillStyle = '#f5b041';
  mctx.font = 'bold 34px sans-serif';
  mctx.textAlign = 'center';
  mctx.fillText('بيت شاورما بيج', 256, 56);
  mctx.fillStyle = '#f8ebe0';
  mctx.font = '22px monospace';
  const items = [
    ['شاورما دجاج كلاسيك', '١٤ ريال'],
    ['راب لحم على الفحم', '١٩ ريال'],
    ['بوكس عربي', '٢٨ ريال'],
    ['Fresh Garlic & Saj Fries', '12 SAR'],
    ['كرك بالنعناع', '٧ ريال'],
  ];
  items.forEach(([label, price], idx) => {
    const yy = 104 + idx * 30;
    mctx.fillStyle = '#f8ebe0';
    mctx.textAlign = 'left';
    mctx.fillText(label, 38, yy);
    mctx.fillStyle = '#f5b041';
    mctx.textAlign = 'right';
    mctx.fillText(price, 472, yy);
  });
  const shawarmaMenu = track(finalizeTexture(mc, 1, 1, maxAniso));
  shawarmaMenu.wrapS = THREE.ClampToEdgeWrapping;
  shawarmaMenu.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Sleek Charcoal & Gold "Page Shawarma House" marquee WITH shawarma wrap illustration!
  const [smC, smX] = makeCanvas(640, 220);
  const darkGrad = smX.createLinearGradient(0, 0, 640, 220);
  darkGrad.addColorStop(0, '#10141c');
  darkGrad.addColorStop(0.6, '#171c26');
  darkGrad.addColorStop(1, '#0b0e14');
  smX.fillStyle = darkGrad;
  smX.fillRect(0, 0, 640, 220);
  smX.fillStyle = '#eab308';
  smX.fillRect(0, 206, 640, 14);
  smX.fillStyle = '#facc15';
  smX.fillRect(0, 0, 640, 6);

  // Big bold "Page" title
  smX.fillStyle = '#ffffff';
  smX.font = 'bold 88px sans-serif';
  smX.textAlign = 'left';
  smX.textBaseline = 'middle';
  smX.shadowColor = 'rgba(0,0,0,0.45)';
  smX.shadowBlur = 10;
  smX.fillText('بيت', 36, 78);
  // Warm gold "Shawarma House"
  smX.fillStyle = '#facc15';
  smX.font = 'bold 46px sans-serif';
  smX.fillText('شاورما بيج', 36, 152);
  smX.shadowBlur = 0;

  // Crisp illustrated Shawarma Wrap on right side!
  smX.save();
  smX.translate(532, 114);
  smX.rotate(0.24);
  // Paper sleeve wrap
  smX.fillStyle = '#f5ecd7';
  smX.strokeStyle = '#3b1c0e';
  smX.lineWidth = 4;
  smX.beginPath();
  smX.moveTo(-36, -34);
  smX.lineTo(36, -34);
  smX.lineTo(24, 72);
  smX.lineTo(-24, 72);
  smX.closePath();
  smX.fill();
  smX.stroke();
  // Toasted bread rim
  smX.fillStyle = '#d49a52';
  smX.beginPath();
  smX.ellipse(0, -34, 38, 22, 0, 0, Math.PI * 2);
  smX.fill();
  smX.stroke();
  // Lettuce, chicken, tomato & garlic sauce inside
  smX.fillStyle = '#4ade80';
  smX.beginPath();
  smX.ellipse(-10, -38, 16, 10, -0.3, 0, Math.PI * 2);
  smX.fill();
  smX.fillStyle = '#b45309';
  smX.beginPath();
  smX.ellipse(6, -35, 16, 10, 0.2, 0, Math.PI * 2);
  smX.fill();
  smX.fillStyle = '#ef4444';
  smX.beginPath();
  smX.arc(14, -44, 7, 0, Math.PI * 2);
  smX.fill();
  smX.fillStyle = '#fef9c3';
  smX.beginPath();
  smX.ellipse(-4, -30, 14, 5, 0.1, 0, Math.PI * 2);
  smX.fill();
  smX.restore();

  const shawarmaMarquee = track(finalizeTexture(smC, 1, 1, maxAniso));
  shawarmaMarquee.wrapS = THREE.ClampToEdgeWrapping;
  shawarmaMarquee.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Glowing Pharmacy Sign (Emerald Cross + bold white Pharmacy text)
  const [phC, phX] = makeCanvas(512, 160);
  phX.fillStyle = '#0d2b24';
  phX.fillRect(0, 0, 512, 160);
  phX.strokeStyle = '#10b981';
  phX.lineWidth = 6;
  phX.strokeRect(4, 4, 504, 152);
  // Glowing green medical cross
  phX.fillStyle = '#34d399';
  phX.fillRect(62, 34, 34, 92);
  phX.fillRect(34, 62, 90, 34);
  phX.fillStyle = '#ffffff';
  phX.font = 'bold 58px sans-serif';
  phX.textAlign = 'left';
  phX.textBaseline = 'middle';
  phX.fillText('صيدلية', 152, 82);
  const pharmacySign = track(finalizeTexture(phC, 1, 1, maxAniso));
  pharmacySign.wrapS = THREE.ClampToEdgeWrapping;
  pharmacySign.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Riyadh Boulevard sleek palm emblem sign
  const [blC, blX] = makeCanvas(512, 220);
  blX.fillStyle = '#172338';
  blX.fillRect(0, 0, 512, 220);
  blX.fillStyle = '#d4a64a';
  blX.fillRect(0, 208, 512, 12);
  // Stylized emerald palm emblem
  blX.fillStyle = '#10b981';
  blX.fillRect(102, 74, 10, 44);
  for (let a = -2; a <= 2; a++) {
    blX.beginPath();
    blX.ellipse(107 + a * 12, 68 + Math.abs(a) * 5, 16, 6, a * 0.45, 0, Math.PI * 2);
    blX.fill();
  }
  blX.fillStyle = '#ffffff';
  blX.font = 'bold 44px sans-serif';
  blX.textAlign = 'left';
  blX.fillText('بوليفارد الرياض', 156, 98);
  blX.fillStyle = '#e5f0ff';
  blX.font = '600 32px sans-serif';
  blX.textAlign = 'center';
  blX.fillText('بوليفارد الرياض', 256, 164);
  const boulevardSign = track(finalizeTexture(blC, 1, 1, maxAniso));
  boulevardSign.wrapS = THREE.ClampToEdgeWrapping;
  boulevardSign.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Waving Saudi Arabian Flag Texture (Emerald green + crisp white calligraphy motif + sword)
  const [flC, flX] = makeCanvas(512, 340);
  flX.fillStyle = '#006c35';
  flX.fillRect(0, 0, 512, 340);
  // White Shahada stylized calligraphy
  flX.fillStyle = '#ffffff';
  flX.font = 'bold 62px serif';
  flX.textAlign = 'center';
  flX.textBaseline = 'middle';
  flX.fillText('لا إله إلا الله محمد رسول الله', 256, 134, 420);
  // Crisp ceremonial sword underneath
  flX.fillRect(110, 204, 275, 11);
  // Sword tip (left-pointing)
  flX.beginPath();
  flX.moveTo(86, 209);
  flX.lineTo(116, 198);
  flX.lineTo(116, 220);
  flX.closePath();
  flX.fill();
  // Hilt (right side)
  flX.fillRect(360, 188, 12, 42);
  flX.fillRect(374, 200, 34, 18);
  flX.beginPath();
  flX.arc(410, 209, 9, 0, Math.PI * 2);
  flX.fill();
  const saudiFlag = track(finalizeTexture(flC, 1, 1, maxAniso));
  saudiFlag.wrapS = THREE.ClampToEdgeWrapping;
  saudiFlag.wrapT = THREE.ClampToEdgeWrapping;

  // 15. White RIYADH License Plate
  const [plC, plX] = makeCanvas(256, 72);
  plX.fillStyle = '#f8fafc';
  plX.fillRect(0, 0, 256, 72);
  plX.strokeStyle = '#111827';
  plX.lineWidth = 5;
  plX.strokeRect(2, 2, 252, 68);
  plX.fillStyle = '#006c35';
  plX.fillRect(8, 8, 28, 56);
  plX.fillStyle = '#ffffff';
  plX.font = 'bold 16px sans-serif';
  plX.textAlign = 'center';
  plX.fillText('السعودية', 22, 42);
  plX.fillStyle = '#111827';
  plX.font = 'bold 38px sans-serif';
  plX.fillText('الرياض', 142, 48);
  const riyadhPlate = track(finalizeTexture(plC, 1, 1, maxAniso));
  riyadhPlate.wrapS = THREE.ClampToEdgeWrapping;
  riyadhPlate.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Player Crewneck Back Texture (jet black + gleaming GOLD crown emblem!)
  const [crC, crX] = makeCanvas(256, 256);
  crX.fillStyle = '#0d1016';
  crX.fillRect(0, 0, 256, 256);
  const crownGrad = crX.createLinearGradient(66, 76, 190, 174);
  crownGrad.addColorStop(0, '#fef08a');
  crownGrad.addColorStop(0.5, '#facc15');
  crownGrad.addColorStop(1, '#b45309');
  crX.fillStyle = crownGrad;
  crX.strokeStyle = '#78350f';
  crX.lineWidth = 3;
  // Stylized gold crown emblem
  crX.beginPath();
  crX.moveTo(76, 152);
  crX.lineTo(66, 98);
  crX.lineTo(106, 120);
  crX.lineTo(128, 78);
  crX.lineTo(150, 120);
  crX.lineTo(190, 98);
  crX.lineTo(180, 152);
  crX.closePath();
  crX.fill();
  crX.stroke();
  // Crown base band
  crX.fillRect(78, 159, 100, 15);
  crX.strokeRect(78, 159, 100, 15);
  // Crown peak tips
  for (const [cx, cy] of [[66, 95], [128, 75], [190, 95]]) {
    crX.beginPath();
    crX.arc(cx, cy, 6.5, 0, Math.PI * 2);
    crX.fillStyle = '#fef08a';
    crX.fill();
  }
  const crownBack = track(finalizeTexture(crC, 1, 1, maxAniso));
  crownBack.wrapS = THREE.ClampToEdgeWrapping;
  crownBack.wrapT = THREE.ClampToEdgeWrapping;

  // 16b. Overhead Emerald-Green Saudi Highway Gantry Signs
  const highwayGantryKafd = track(
    createHighwayGantryTexture('مركز الملك عبدالله المالي', 'كافد', '↙  ↓', maxAniso)
  );
  const highwayGantryKingFahd = track(
    createHighwayGantryTexture('طريق الملك فهد', 'الرياض', '↓  ↘', maxAniso)
  );

  // 17. Boulevard LED Billboards
  const billboard1 = track(createBillboardTexture('موسم الرياض', 'ليالي البوليفارد · حفلات مباشرة', '#0e172a', '#d4a64a', '#38bdf8', maxAniso));
  const billboard2 = track(createBillboardTexture('أبيكس موتورز', 'معرض الرياض الرئيسي', '#180c0a', '#f5b041', '#f97316', maxAniso));

  return {
    roadNS,
    roadBump,
    sidewalkBump,
    sandBump,
    grassBump,
    facadeBump,
    najdiBump,
    tileBump,
    roadHighway,
    asphaltPlain,
    curbStripe,
    laneArrow,
    sidewalk,
    desertSand,
    skyscraperDay,
    skyscraperEmissive,
    najdiWall,
    grass,
    contactShadow,
    tileFloor,
    shawarmaMenu,
    shawarmaMarquee,
    pharmacySign,
    boulevardSign,
    saudiFlag,
    riyadhPlate,
    crownBack,
    highwayGantryKafd,
    highwayGantryKingFahd,
    billboard1,
    billboard2,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  maxAniso = 4
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  // Subtle decorative diamond accents
  ctx.fillStyle = accentColor;
  ctx.fillRect(28, 36, 10, 88);
  ctx.fillRect(474, 36, 10, 88);

  ctx.fillStyle = '#fff9ee';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), 256, 68, 420);

  ctx.fillStyle = accentColor;
  ctx.font = '600 22px sans-serif';
  ctx.fillText(subtitle, 256, 114, 410);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createBillboardTexture(
  title: string,
  subtitle: string,
  bg: string,
  accent1: string,
  accent2: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, bg);
  g.addColorStop(1, '#1a2744');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accent1;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = accent2;
  ctx.beginPath();
  ctx.moveTo(0, 200);
  ctx.lineTo(180, 150);
  ctx.lineTo(512, 220);
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 118);

  ctx.fillStyle = accent1;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(subtitle, 256, 168);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createHighwayGantryTexture(
  arabicText: string,
  englishText: string,
  arrows: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(640, 220);
  ctx.fillStyle = '#006c35';
  ctx.fillRect(0, 0, 640, 220);
  // Subtle green highway gradient sheen
  const g = ctx.createLinearGradient(0, 0, 0, 220);
  g.addColorStop(0, '#047840');
  g.addColorStop(1, '#00562a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 220);

  // Crisp double white reflective border
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 620, 200);

  // Arabic top line
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(arabicText, 320, 68, 570);

  // English bottom line
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(englishText, 320, 128, 570);

  // Lane directional arrows
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(arrows, 320, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

