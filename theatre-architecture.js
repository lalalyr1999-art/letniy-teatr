import * as THREE from './vendor/three.module.min.js';

// Архитектурная реконструкция по фотографиям площадки. Все размеры параметрические;
// интерактивные места остаются в seat.js и не зависят от декоративной геометрии.
export function buildTheatreArchitecture({ stage, cvTex, meshBox, mat, flat, rnd }) {
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const setInstance = (mesh, i, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rx, ry, rz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  const addInstances = (mesh, parent = stage, shadows = true) => {
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    parent.add(mesh);
    return mesh;
  };

  const whiteBrickTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#D9DAD6';
    g.fillRect(0, 0, w, h);
    const bh = 24;
    for (let row = 0; row < h / bh; row++) {
      for (let col = -1; col < 9; col++) {
        const tone = 230 + Math.floor(rnd() * 20);
        g.fillStyle = `rgb(${tone},${tone},${Math.max(0, tone - 4)})`;
        g.fillRect(col * 64 + (row % 2) * 32 + 1.5, row * bh + 1.5, 61, bh - 3);
        g.fillStyle = 'rgba(255,255,255,.16)';
        g.fillRect(col * 64 + (row % 2) * 32 + 3, row * bh + 3, 57, 2);
      }
    }
  }, 2.2, 3.2);
  const panelTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#F3F3EF';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const v = 170 + rnd() * 60;
      g.fillStyle = `rgba(${v},${v},${v},${rnd() * .025})`;
      g.fillRect(rnd() * w, rnd() * h, 1, 1);
    }
    g.strokeStyle = 'rgba(93,101,105,.28)';
    g.lineWidth = 1.2;
    for (let row = 0; row <= 4; row++) {
      g.beginPath(); g.moveTo(0, row * h / 4); g.lineTo(w, row * h / 4); g.stroke();
    }
    for (let col = 0; col <= 2; col++) {
      g.beginPath(); g.moveTo(col * w / 2, 0); g.lineTo(col * w / 2, h); g.stroke();
    }
  }, 1.6, 2.6);
  const woodTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#665043'; g.fillRect(0, 0, w, h);
    for (let plank = 0; plank < 16; plank++) {
      const y = plank * h / 16;
      const light = 54 + rnd() * 22;
      g.fillStyle = `hsl(25 24% ${light}%)`;
      g.fillRect(0, y + 1, w, h / 16 - 2);
      for (let grain = 0; grain < 18; grain++) {
        g.strokeStyle = `rgba(35,22,16,${.035 + rnd() * .09})`;
        g.lineWidth = .5 + rnd();
        g.beginPath();
        const gy = y + rnd() * h / 16;
        g.moveTo(0, gy);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, gy + Math.sin(x * .025 + rnd()) * 2.2);
        g.stroke();
      }
    }
  }, 3.5, 2.2);
  const brickTex = cvTex(512, 256, (g, w, h) => {
    g.fillStyle = '#D8C5B3'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 16; row++) for (let col = -1; col < 9; col++) {
      const r = 137 + rnd() * 30, gr = 65 + rnd() * 17, b = 45 + rnd() * 12;
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(col * 64 + (row % 2) * 32 + 2, row * 16 + 2, 60, 12);
      g.fillStyle = 'rgba(255,210,175,.08)';
      g.fillRect(col * 64 + (row % 2) * 32 + 3, row * 16 + 3, 56, 2);
    }
  }, 2.6, 1.3);

  const whitePanel = new THREE.MeshStandardMaterial({ map: panelTex, bumpMap: panelTex, bumpScale: .022, color: '#FAFAF6', roughness: .78, metalness: .03 });
  const whiteBrick = new THREE.MeshStandardMaterial({ map: whiteBrickTex, bumpMap: whiteBrickTex, bumpScale: .045, color: '#FFFFFF', roughness: .91 });
  const whiteEdge = new THREE.MeshStandardMaterial({ color: '#F3F3EE', roughness: .74 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#DBDEDA', roughness: .94 });
  const stageDark = new THREE.MeshStandardMaterial({ color: '#101418', roughness: .96 });
  const stageBlack = new THREE.MeshStandardMaterial({ color: '#171B1F', roughness: .72, metalness: .16 });
  const coralRoof = new THREE.MeshStandardMaterial({ color: '#C83B35', roughness: .52, metalness: .12, side: THREE.DoubleSide });
  const floorMat = new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodTex, bumpScale: .026, color: '#B09A89', roughness: .81 });
  const silver = new THREE.MeshStandardMaterial({ color: '#90999D', roughness: .38, metalness: .72 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#30373B', roughness: .43, metalness: .68 });
  const brick = new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickTex, bumpScale: .04, color: '#E3B39B', roughness: .91 });

  // Глубокий портал и настоящий деревянный настил сцены.
  meshBox(20.2, 7.45, .42, whitePanel, 0, 4.02, -5.75);
  meshBox(15.8, 5.85, .18, stageDark, 0, 3.4, -5.48);
  meshBox(18.8, .46, 8.0, floorMat, 0, .25, -1.52);
  meshBox(13.4, 1.36, .55, whitePanel, 0, 6.84, 2.02);
  meshBox(13.25, .18, 7.4, stageDark, 0, 6.12, -1.52);
  [-1, 1].forEach(side => {
    meshBox(3.25, 7.10, .52, whitePanel, side * 8.31, 4.03, 2.0);
    meshBox(.18, 5.85, 7.6, stageDark, side * 6.67, 3.38, -1.55);
    meshBox(.13, 5.85, .13, silver, side * 6.69, 3.43, 2.32);
  });
  const panelJoints = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#AEB5B4', roughness: .82 }), 16);
  let pj = 0;
  [-1, 1].forEach(side => {
    for (let row = 1; row <= 7; row++) setInstance(panelJoints, pj++, side * 8.31, .53 + row * .94, 2.274, 3.18, .016, .014);
    setInstance(panelJoints, pj++, side * 8.31, 4.03, 2.274, .016, 7.0, .014);
  });
  addInstances(panelJoints, stage, false);

  // Крепёж панелей, складки заднего занавеса и служебные двери видны при приближении.
  const rivets = new THREE.InstancedMesh(new THREE.SphereGeometry(.028, 6, 4), silver, 64);
  let rivetIndex = 0;
  [-1, 1].forEach(side => {
    for (let row = 0; row < 8; row++) for (let column = 0; column < 4; column++) {
      setInstance(rivets, rivetIndex++, side * 8.31 + (column - 1.5) * .96, .53 + row * .94, 2.294);
    }
  });
  addInstances(rivets, stage, false);
  const curtain = new THREE.InstancedMesh(new THREE.BoxGeometry(.45, 5.32, .13), new THREE.MeshStandardMaterial({ color: '#242A2F', roughness: .99 }), 30);
  for (let fold = 0; fold < 30; fold++) {
    setInstance(curtain, fold, -6.53 + fold * .45, 3.38, -5.30 + (fold % 2) * .045);
    curtain.setColorAt(fold, new THREE.Color(fold % 2 ? '#151A1E' : '#252C31'));
  }
  addInstances(curtain, stage, false);
  [-1, 1].forEach(side => {
    meshBox(1.08, 2.16, .08, stageBlack, side * 5.55, 1.56, -5.16);
    meshBox(1.18, .055, .11, darkMetal, side * 5.55, 2.67, -5.11);
    meshBox(.055, 2.20, .11, darkMetal, side * 5.55 - .59, 1.56, -5.11);
    meshBox(.055, 2.20, .11, darkMetal, side * 5.55 + .59, 1.56, -5.11);
    meshBox(.06, .32, .08, silver, side * 5.18, 1.55, -5.06);
  });
  meshBox(18.85, .075, .10, darkMetal, 0, .50, 2.49);

  // Белые кирпичные пилоны: наружная грань наклонена, основание шире вершины.
  [-1, 1].forEach(side => {
    const profile = [[9.75, .46], [11.12, .46], [10.03, 8.12], [9.74, 8.12]];
    const shape = new THREE.Shape();
    profile.forEach(([x, y], index) => {
      const px = x * side;
      if (index === 0) shape.moveTo(px, y); else shape.lineTo(px, y);
    });
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 7.85, bevelEnabled: false });
    const pylon = new THREE.Mesh(geometry, whiteBrick);
    pylon.position.z = -5.55;
    pylon.castShadow = pylon.receiveShadow = true;
    stage.add(pylon);
    meshBox(1.7, .15, 8.03, whiteEdge, side * 10.39, .49, -1.62);
  });

  // Пять широких малоподъёмных ступеней и боковые пандусы.
  for (let step = 0; step < 5; step++) {
    const h = (step + 1) * .092;
    meshBox(20.2 - step * .08, h, .64, concrete, 0, h / 2, 5.02 - step * .57);
  }
  [-1, 1].forEach(side => {
    const ramp = meshBox(1.55, .14, 5.4, concrete, side * 10.45, .25, 4.25);
    ramp.rotation.x = -.075;
    meshBox(1.72, .42, .38, concrete, side * 10.45, .21, 6.92);
  });

  // Параметрическая красная оболочка: изогнутая передняя кромка,
  // сужение к задней стене, толщина, верхняя и нижняя разделка панелей.
  const canopyPoint = (u, v, lift = 0) => {
    const halfWidth = 12.0 - 1.58 * (1 - v);
    return new THREE.Vector3(
      u * halfWidth,
      8.29 + .28 * (1 - u * u) + .11 * v + lift,
      -5.72 + v * (9.76 + .58 * (1 - u * u))
    );
  };
  const canopyPositions = [], canopyIndices = [];
  const U = 32, V = 14;
  for (let layer = 0; layer < 2; layer++) {
    for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
      const p = canopyPoint(u / U * 2 - 1, v / V, layer === 0 ? .22 : -.22);
      canopyPositions.push(p.x, p.y, p.z);
    }
  }
  const layerSize = (U + 1) * (V + 1);
  const quad = (a, b, c, d, flip = false) => {
    if (flip) canopyIndices.push(a, c, b, a, d, c);
    else canopyIndices.push(a, b, c, a, c, d);
  };
  for (let layer = 0; layer < 2; layer++) for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) {
    const a = layer * layerSize + v * (U + 1) + u;
    quad(a, a + U + 1, a + U + 2, a + 1, layer === 1);
  }
  for (let u = 0; u < U; u++) {
    quad(u, u + 1, layerSize + u + 1, layerSize + u);
    const a = V * (U + 1) + u;
    quad(a + 1, a, layerSize + a, layerSize + a + 1);
  }
  for (let v = 0; v < V; v++) {
    const a = v * (U + 1), b = (v + 1) * (U + 1);
    quad(b, a, layerSize + a, layerSize + b);
    quad(a + U, b + U, layerSize + b + U, layerSize + a + U);
  }
  const canopyGeometry = new THREE.BufferGeometry();
  canopyGeometry.setAttribute('position', new THREE.Float32BufferAttribute(canopyPositions, 3));
  canopyGeometry.setIndex(canopyIndices);
  canopyGeometry.computeVertexNormals();
  const canopy = new THREE.Mesh(canopyGeometry, coralRoof);
  canopy.castShadow = canopy.receiveShadow = true;
  stage.add(canopy);

  // Закрытый периметральный карниз соединяет нижнюю оболочку крыши с порталом.
  // Низ карниза на 4 см заходит на белую стену: ни с одного ракурса не остаётся
  // случайной щели, а сама изогнутая форма и свес красной крыши сохраняются.
  const fasciaPositions = [], fasciaIndices = [], fasciaBase = 7.48;
  const addFasciaSegment = (a, b) => {
    const index = fasciaPositions.length / 3;
    fasciaPositions.push(
      a.x, a.y, a.z, b.x, b.y, b.z,
      b.x, fasciaBase, b.z, a.x, fasciaBase, a.z
    );
    fasciaIndices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  };
  for (let u = 0; u < U; u++) {
    const u0 = u / U * 2 - 1, u1 = (u + 1) / U * 2 - 1;
    addFasciaSegment(canopyPoint(u0, 0, -.222), canopyPoint(u1, 0, -.222));
    addFasciaSegment(canopyPoint(u1, 1, -.222), canopyPoint(u0, 1, -.222));
  }
  for (let v = 0; v < V; v++) {
    const v0 = v / V, v1 = (v + 1) / V;
    addFasciaSegment(canopyPoint(-1, v1, -.222), canopyPoint(-1, v0, -.222));
    addFasciaSegment(canopyPoint(1, v0, -.222), canopyPoint(1, v1, -.222));
  }
  const fasciaGeometry = new THREE.BufferGeometry();
  fasciaGeometry.setAttribute('position', new THREE.Float32BufferAttribute(fasciaPositions, 3));
  fasciaGeometry.setIndex(fasciaIndices);
  fasciaGeometry.computeVertexNormals();
  const fascia = new THREE.Mesh(fasciaGeometry, coralRoof);
  fascia.castShadow = fascia.receiveShadow = true;
  stage.add(fascia);

  const seamVertices = [];
  const seamSegment = (a, b) => seamVertices.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let panel = 0; panel <= 12; panel++) {
    const u = panel / 12 * 2 - 1;
    for (let layer = 0; layer < 2; layer++) for (let v = 0; v < V; v++) {
      const lift = layer === 0 ? .228 : -.228;
      seamSegment(canopyPoint(u, v / V, lift), canopyPoint(u, (v + 1) / V, lift));
    }
  }
  for (let panel = 0; panel <= 7; panel++) {
    const v = panel / 7;
    for (let layer = 0; layer < 2; layer++) for (let u = 0; u < U; u++) {
      const lift = layer === 0 ? .228 : -.228;
      seamSegment(canopyPoint(u / U * 2 - 1, v, lift), canopyPoint((u + 1) / U * 2 - 1, v, lift));
    }
  }
  const seamGeometry = new THREE.BufferGeometry();
  seamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(seamVertices, 3));
  const seams = new THREE.LineSegments(seamGeometry, new THREE.LineBasicMaterial({ color: '#8F2828', transparent: true, opacity: .34 }));
  stage.add(seams);

  // Две одноэтажные пристройки стоят ПОЗАДИ передней линии портала.
  // Их наружные стены стыкуются с кирпичным периметром без декоративных разрывов.
  const ANNEX_Z = -3.35, ANNEX_D = 5.90, ANNEX_FRONT = ANNEX_Z + ANNEX_D / 2;
  const glassTex = cvTex(128, 256, (g, w, h) => {
    const gradient = g.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#BFCFD0'); gradient.addColorStop(.42, '#657D7E'); gradient.addColorStop(.72, '#91A5A2'); gradient.addColorStop(1, '#D1D7CF');
    g.fillStyle = gradient; g.fillRect(0, 0, w, h);
    for (let reflection = 0; reflection < 17; reflection++) {
      g.strokeStyle = `rgba(30,55,43,${.045 + rnd() * .10})`; g.lineWidth = 1 + rnd() * 4;
      g.beginPath(); g.moveTo(reflection * w / 16, h); g.lineTo(reflection * w / 16 + 11, h * .18); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(w * .12, 0, w * .055, h);
  });
  const glass = new THREE.MeshStandardMaterial({ map: glassTex, color: '#CFDAD5', roughness: .24, metalness: .28, emissive: '#26322F', emissiveIntensity: .035 });
  const frameGeo = new THREE.BoxGeometry(.10, 1.48, .60);
  const glassGeo = new THREE.BoxGeometry(.115, 1.30, .45);
  const frames = new THREE.InstancedMesh(frameGeo, whiteEdge, 14);
  const panes = new THREE.InstancedMesh(glassGeo, glass, 14);
  const mullions = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, 1.31, .026), silver, 14);
  const roofSeams = new THREE.InstancedMesh(new THREE.BoxGeometry(4.42, .035, .026), silver, 28);
  let wi = 0, ri = 0;
  [-1, 1].forEach(side => {
    meshBox(4.05, 2.86, ANNEX_D, whiteEdge, side * 12.62, 1.63, ANNEX_Z);
    meshBox(4.42, .18, ANNEX_D + .34, whiteEdge, side * 12.62, 3.13, ANNEX_Z);
    meshBox(4.38, .10, ANNEX_D + .28, silver, side * 12.62, 3.25, ANNEX_Z);
    meshBox(4.13, .18, ANNEX_D + .07, concrete, side * 12.62, .22, ANNEX_Z);
    for (let column = 0; column < 7; column++) {
      const z = ANNEX_FRONT - .48 - column * .79;
      const x = side * 14.68;
      setInstance(frames, wi, x, 1.72, z);
      setInstance(panes, wi, x + side * .025, 1.72, z);
      setInstance(mullions, wi++, x + side * .04, 1.72, z);
    }
    for (let seam = 0; seam < 14; seam++) setInstance(roofSeams, ri++, side * 12.62, 3.315, ANNEX_Z - ANNEX_D / 2 + .16 + seam * .43);
    meshBox(.12, .12, ANNEX_D + .30, silver, side * 14.76, 3.13, ANNEX_Z);
    [ANNEX_Z - ANNEX_D / 2 + .18, ANNEX_FRONT - .18].forEach(z => {
      meshBox(.095, 2.62, .095, silver, side * 14.75, 1.66, z);
      meshBox(.15, .12, .15, darkMetal, side * 14.75, .34, z);
    });
    // Вентиляция и кондиционер на боковом фасаде, как на исходных фотографиях.
    meshBox(.16, .48, .62, whiteEdge, side * 14.79, 2.64, ANNEX_FRONT - .72);
    meshBox(.20, .43, .68, concrete, side * 14.83, .94, ANNEX_FRONT - .78);
    meshBox(.215, .31, .54, darkMetal, side * 14.94, .94, ANNEX_FRONT - .78);
  });
  addInstances(frames); addInstances(panes, stage, false); addInstances(mullions, stage, false); addInstances(roofSeams, stage, false);

  // Единый веерный периметр: от пристроек через белые ворота к задней стене.
  // Координата X зависит от Z, поэтому стена не распадается на широкий зал и сцену.
  const perimeterX = z => {
    if (z <= 9) return 14.72 + Math.max(0, Math.min(1, (z + .40) / 9.40)) * 1.28;
    if (z <= 18) return 16 + (z - 9) / 9 * 6;
    if (z <= 28) return 22 + (z - 18) / 10 * 3;
    return 25 + Math.max(0, Math.min(1, (z - 28) / 15)) * 2;
  };
  const wallAngle = (side, z1, z2) => Math.atan2(side * (perimeterX(z2) - perimeterX(z1)), z2 - z1);
  const wallRun = (side, z1, z2) => {
    const x1 = side * perimeterX(z1), x2 = side * perimeterX(z2);
    const length = Math.hypot(x2 - x1, z2 - z1), z = (z1 + z2) / 2, x = (x1 + x2) / 2;
    const h = 1.65 + Math.max(0, z - 9) * .022;
    const angle = wallAngle(side, z1, z2);
    const body = meshBox(.34, h, length + .025, brick, x, .18 + h / 2, z);
    const cap = meshBox(.46, .12, length + .045, whiteEdge, x, .24 + h, z);
    const base = meshBox(.48, .22, length + .04, concrete, x, .11, z);
    body.rotation.y = cap.rotation.y = base.rotation.y = angle;
  };
  const gateZ = 3.70, GATE_W = 3.04;
  [-1, 1].forEach(side => {
    wallRun(side, ANNEX_FRONT, gateZ - GATE_W / 2);
    wallRun(side, gateZ + GATE_W / 2, 9);
    // Каждый прямой участок повторяет излом периметра. Одна длинная диагональ
    // от 9 до 43 срезала угол и проходила сквозь крайние скамейки.
    wallRun(side, 9, 18);
    wallRun(side, 18, 28);
    wallRun(side, 28, 43);
  });
  meshBox(54.35, 2.40, .35, brick, 0, 1.38, 43);
  meshBox(54.48, .12, .48, whiteEdge, 0, 2.64, 43);
  meshBox(54.48, .22, .48, concrete, 0, .11, 43);

  const signTex = cvTex(1400, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#FFFDF5';
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.font = '500 130px "Marck Script", "Segoe Script", cursive';
    g.fillText('летний', 390, 166);
    g.font = '600 142px Oswald, "Arial Narrow", sans-serif';
    g.fillText('ТЕАТР', 1015, 158);
  });
  const ringGeo = new THREE.TorusGeometry(.285, .022, 8, 32);
  const discGeo = new THREE.CircleGeometry(.267, 32);
  const rings = new THREE.InstancedMesh(ringGeo, whiteEdge, 24);
  const discs = new THREE.InstancedMesh(discGeo, new THREE.MeshStandardMaterial({ color: '#F5F5F0', roughness: .48, metalness: .32, side: THREE.DoubleSide }), 24);
  let gi = 0;
  [-1, 1].forEach(side => {
    const angle = wallAngle(side, gateZ - 1, gateZ + 1);
    const point = (along, y, out = 0) => ({
      x: side * perimeterX(gateZ) + along * Math.sin(angle) + out * side * Math.cos(angle), y,
      z: gateZ + along * Math.cos(angle) - out * side * Math.sin(angle)
    });
    const gateBox = (w, h, d, along, y) => {
      const p = point(along, y);
      const item = meshBox(w, h, d, whiteEdge, p.x, p.y, p.z); item.rotation.y = angle;
    };
    [-1, 1].forEach(edge => gateBox(.09, 2.02, .075, edge * 1.48, 1.18));
    for (let row = 0; row <= 3; row++) gateBox(.075, .055, GATE_W, 0, .26 + row * .59);
    for (let col = 0; col <= 4; col++) gateBox(.075, 1.83, .045, -1.44 + col * .72, 1.14);
    for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
      const along = -1.08 + col * .72, y = .56 + row * .59, p = point(along, y, .045);
      setInstance(rings, gi, p.x, p.y, p.z, 1, 1, 1, 0, side * Math.PI / 2 + angle);
      const d = point(along, y, .034);
      setInstance(discs, gi++, d.x, d.y, d.z, 1, 1, 1, 0, side * Math.PI / 2 + angle);
    }
    const signZ = 7.05, signAngle = wallAngle(side, signZ - 1, signZ + 1);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.45, .79), new THREE.MeshStandardMaterial({ map: signTex, transparent: true, roughness: .48, metalness: .18, side: THREE.DoubleSide }));
    sign.position.set(side * (perimeterX(signZ) + .183), 1.15, signZ);
    sign.rotation.y = side * Math.PI / 2 + signAngle;
    stage.add(sign);
  });
  addInstances(rings); addInstances(discs, stage, false);

  // Металлические фермы собраны в два instanced-семейства, а не в сотни mesh.
  const rodSets = { silver: [], dark: [] };
  const addRod = (a, b, radius = .025, family = 'dark') => rodSets[family].push({ a, b, radius });
  const addTruss = (z, y, width, family = 'dark') => {
    const half = width / 2, section = .30;
    for (const dy of [-section / 2, section / 2]) for (const dz of [-section / 2, section / 2]) {
      addRod([-half, y + dy, z + dz], [half, y + dy, z + dz], .028, family);
    }
    const segments = Math.round(width / .85);
    for (let i = 0; i <= segments; i++) {
      const x = -half + width * i / segments;
      for (const dz of [-section / 2, section / 2]) addRod([x, y - section / 2, z + dz], [x, y + section / 2, z + dz], .018, family);
      if (i < segments) {
        const nx = -half + width * (i + 1) / segments;
        for (const dz of [-section / 2, section / 2]) {
          addRod([x, y + (i % 2 ? section / 2 : -section / 2), z + dz], [nx, y + (i % 2 ? -section / 2 : section / 2), z + dz], .017, family);
        }
        addRod([x, y + section / 2, z - section / 2], [nx, y + section / 2, z + section / 2], .016, family);
      }
    }
  };
  addTruss(1.47, 5.89, 13.15, 'silver');
  [0, -1.42, -2.84, -4.26].forEach((z, i) => addTruss(z, 5.92 - i * .06, 12.7 - i * .16));
  Object.entries(rodSets).forEach(([family, rods]) => {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), family === 'silver' ? silver : darkMetal, rods.length);
    const direction = new THREE.Vector3(), midpoint = new THREE.Vector3();
    rods.forEach(({ a, b, radius }, index) => {
      const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
      direction.copy(end).sub(start);
      midpoint.copy(start).add(end).multiplyScalar(.5);
      dummy.position.copy(midpoint);
      dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
      dummy.scale.set(radius, direction.length(), radius);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    addInstances(mesh);
  });

  // Светильники, подвесные линейные массивы, мониторы и камеры.
  const fixtureCount = 5 * 9 + 3;
  const housings = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .18, .33, 10), stageBlack, fixtureCount);
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(.115, 12), flat('#FFE4AF'), fixtureCount);
  let li = 0;
  [1.47, 0, -1.42, -2.84, -4.26].forEach((z, row) => {
    for (let column = 0; column < 9; column++) {
      const x = -5.2 + column * 1.3, y = 5.54 - row * .055;
      setInstance(housings, li, x, y, z);
      setInstance(lenses, li++, x, y - .172, z, 1, 1, 1, -Math.PI / 2);
    }
  });
  [-5.6, 0, 5.6].forEach(x => {
    meshBox(.075, .64, .075, darkMetal, x, 8.12, 2.95);
    meshBox(.48, .24, .40, stageBlack, x, 7.80, 2.95);
    setInstance(housings, li, x, 7.65, 2.95, 1.35, 1.25, 1.35);
    setInstance(lenses, li++, x, 7.43, 2.95, 1.35, 1.35, 1.35, -Math.PI / 2);
  });
  addInstances(housings); addInstances(lenses, stage, false);
  const speakerModules = new THREE.InstancedMesh(new THREE.BoxGeometry(.62, .31, .55), stageBlack, 18);
  let si = 0;
  [-1, 1].forEach(side => {
    for (let module = 0; module < 9; module++) {
      setInstance(speakerModules, si++, side * 6.86, 5.50 - module * .325, 2.29 + module * .012, 1, 1, 1, 0, 0, side * -.025);
    }
    meshBox(1.25, .88, .85, stageBlack, side * 6.14, .91, 1.20);
    for (let monitor = 0; monitor < 2; monitor++) {
      const item = meshBox(.78, .30, .52, stageBlack, side * (2.0 + monitor * 1.65), .62, 1.20);
      item.rotation.x = -.24;
    }
    meshBox(.24, .19, .36, whiteEdge, side * 9.13, 4.05, 2.62);
    meshBox(.12, .09, .02, stageBlack, side * 9.13, 4.05, 2.815);
  });
  addInstances(speakerModules);
  for (let panel = 0; panel < 6; panel++) meshBox(.36, .36, .035, mat('#3C444B'), -5.25 + panel * 2.1, 3.60, -5.35).castShadow = false;

  // Поручни пандусов — тем же параметрическим семейством цилиндров.
  [-1, 1].forEach(side => {
    for (let post = 0; post < 6; post++) {
      const z = 2.15 + post * .85, y = .66 + (5 - post) * .055;
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .88, 7), silver);
      rail.position.set(side * 11.12, y, z); stage.add(rail);
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, 4.35, 8), silver);
    rail.position.set(side * 11.12, 1.07, 4.28);
    rail.rotation.x = Math.PI / 2 - .065;
    stage.add(rail);
  });

  // Концертный состав: барабаны и клавиши стоят на настиле, микрофоны обращены к музыкантам.
  const drumRed = new THREE.MeshStandardMaterial({ color: '#823B36', roughness: .42, metalness: .24 });
  const drumSkin = new THREE.MeshStandardMaterial({ color: '#E5E1D5', roughness: .58 });
  const cymbalGold = new THREE.MeshStandardMaterial({ color: '#C9A657', roughness: .31, metalness: .78 });
  const keyWhite = new THREE.MeshStandardMaterial({ color: '#EEEDE5', roughness: .45 });
  const tube = (a, b, radius = .018, material = silver) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
    const item = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
    item.position.copy(start).add(end).multiplyScalar(.5);
    item.quaternion.setFromUnitVectors(up, direction.normalize());
    item.castShadow = true;
    stage.add(item);
    return item;
  };
  const drum = (x, y, z, radius, depth, vertical = true) => {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 24), drumRed);
    shell.position.set(x, y, z);
    if (!vertical) shell.rotation.x = Math.PI / 2;
    shell.castShadow = true;
    stage.add(shell);
    const head = new THREE.Mesh(new THREE.CircleGeometry(radius * .94, 24), drumSkin);
    if (vertical) {
      head.rotation.x = -Math.PI / 2;
      head.position.set(x, y + depth / 2 + .003, z);
    } else {
      head.position.set(x, y, z + depth / 2 + .003);
    }
    stage.add(head);
    return shell;
  };
  const drumStart = stage.children.length;
  const rug = meshBox(3.15, .018, 2.65, mat('#353B40'), 0, .491, -2.50);
  rug.castShadow = false;
  drum(0, 1.03, -2.02, .55, .48, false);
  drum(-.34, 1.62, -2.25, .27, .24);
  drum(.34, 1.62, -2.25, .27, .24);
  drum(-.82, 1.18, -2.58, .28, .18);
  [[-.34, -2.25], [.34, -2.25], [-.82, -2.58]].forEach(([x, z]) => tube([x, .50, z], [x, x === -.82 ? 1.10 : 1.50, z], .018));
  [[-1.02, -2.56, 1.76], [1.03, -2.62, 1.87]].forEach(([x, z, y]) => {
    tube([x, .50, z], [x, y, z], .017);
    const cymbal = new THREE.Mesh(new THREE.CylinderGeometry(.07, .40, .035, 28), cymbalGold);
    cymbal.position.set(x, y, z); cymbal.rotation.z = x * .035; cymbal.castShadow = true; stage.add(cymbal);
  });
  stage.children.slice(drumStart).forEach(item => { item.position.x += 1.20; });

  meshBox(2.12, .13, .57, stageBlack, -4.25, 1.23, -1.76);
  for (let key = 0; key < 16; key++) {
    const x = -5.22 + key * .13;
    meshBox(.118, .022, .38, keyWhite, x, 1.307, -1.68).castShadow = false;
    if (![2, 6, 9, 13].includes(key)) meshBox(.067, .034, .22, stageBlack, x + .061, 1.332, -1.84).castShadow = false;
  }
  [[-5.02, -4.70], [-3.48, -3.80]].forEach(([a, b]) => {
    tube([a, .50, -1.95], [b, 1.17, -1.68], .025, darkMetal);
    tube([b, .50, -1.95], [a, 1.17, -1.68], .025, darkMetal);
  });
  [[0, .90], [-2.65, .45], [2.65, .45]].forEach(([x, z]) => {
    const baseZ = z + .58;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.15, .18, .035, 16), stageBlack);
    base.position.set(x, .515, baseZ); stage.add(base);
    tube([x, .52, baseZ], [x, 1.89, baseZ], .016, darkMetal);
    tube([x, 1.89, baseZ], [x, 1.96, z + .08], .013, darkMetal);
    const microphone = new THREE.Mesh(new THREE.CapsuleGeometry(.033, .10, 3, 8), stageBlack);
    microphone.position.set(x, 1.96, z + .045); microphone.rotation.x = Math.PI / 2; stage.add(microphone);
  });

  const stageGlow = new THREE.PointLight('#FFD5A0', 0, 25, 1.7);
  stageGlow.position.set(0, 4.7, .15);
  stage.add(stageGlow);
  const beams = [], beamColors = ['#FFD79A', '#FF8975', '#8DC9E8', '#FFD79A', '#8DC9E8', '#FF8975'];
  for (let i = 0; i < 6; i++) {
    const geometry = new THREE.ConeGeometry(.68, 4.3, 20, 1, true);
    geometry.translate(0, -2.15, 0);
    const beam = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: beamColors[i], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(-4.5 + i * 1.8, 5.4, 1.4);
    beam.userData.phase = i * .8;
    stage.add(beam);
    beams.push(beam);
  }
  return { stageGlow, beams, perimeterX };
}
