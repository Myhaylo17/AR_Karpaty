(() => {
  "use strict";
  const THREE = AFRAME.THREE, $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
  const scene = $("scene"), anchor = $("anchor"), rig = $("rig"), mover = $("mover"), dio = $("dio"), spin = $("spin"), mdl = $("mdl"), shadowImg = $("shadowImg");
  const DEF = { x: 0, y: -0.3, scale: 1, yaw: 0, tilt: 0.5 };
  const Q0 = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, 0, 0));               // типовий ракурс огляду: трохи зверху
  const S = { ...DEF, auto: true, mode: "move", shown: false, vel: 0, velP: 0, last: 0, dragging: false, intro: -1, tween: null,
    insp: false, kt: 0, k: 0, trans: false, exiting: false, ex: 0, iz: 1, px: 0, py: 0, q: Q0(), focus: -1, tour: null, ready: false };
  const ar = window.__ar = { S, events: [], found: 0, lost: 0, firstFoundMs: null, t0: performance.now(), hikeDone: 0, shots: 0, fps: 0 };
  const log = t => ar.events.push({ type: t, t: Math.round(performance.now() - ar.t0) });
  const ease = { out3: x => 1 - Math.pow(1 - x, 3), io: x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2,
    spring: x => { if (x <= 0) return 0; if (x >= 1) return 1; const c = (2 * Math.PI) / 3; return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c) + 1; } };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
  const sys = () => scene.systems["mindar-image-system"];
  const vib = ms => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (_) {} };
  if (q.get("debug")) $("dbg").style.display = "block";

  // ---------- інтерфейс
  const setState = (cls, text) => { $("state").className = "chip " + cls; $("stateTxt").textContent = text; };
  const show = (id, on) => $(id).classList.toggle("hidden", !on);
  let toastT = 0, infoT = 0, coachT = 0;
  function toast(t, ms = 2200) { $("toastTxt").textContent = t; show("toast", true); clearTimeout(toastT); toastT = setTimeout(() => show("toast", false), ms); }
  function coach(txt, ms = 6500) { clearTimeout(coachT); if (!txt) { show("coach", false); return; } $("coachTxt").textContent = txt; show("coach", true); coachT = setTimeout(() => show("coach", false), ms); }
  const scanUI = on => $("scan").classList.toggle("hide", !on);
  const COACH = { ar: "1 палець – рух · 2 пальці – масштаб і поворот", rot: "Вліво-вправо – обертання · вгору-вниз – нахил", insp: "Крутіть пальцем у всі боки · 2 пальці – масштаб · торкніться точки" };

  // ---------- старт камери
  scene.addEventListener("loaded", () => {
    const s = sys(); if (!s) return;
    s.filterMinCF = +(q.get("minCF") ?? 0.0001); s.filterBeta = +(q.get("beta") ?? 0.1); s.missTolerance = +(q.get("miss") ?? 8);
    if (q.get("warm")) s.warmupTolerance = +q.get("warm");
    scene.renderer.localClippingEnabled = true; setupLights(); s.start();
  });
  scene.addEventListener("arReady", () => { $("boot").classList.add("hide"); log("arReady"); setState("", "Наведіть камеру на зображення"); scanUI(!S.insp); });
  scene.addEventListener("arError", () => { log("arError"); $("boot").classList.remove("hide"); $("boot").querySelector(".spin").style.display = "none"; $("bootTxt").textContent = "Немає доступу до камери. Дозвольте камеру для цього сайту в налаштуваннях браузера й оновіть сторінку."; });
  if (!window.isSecureContext) addEventListener("load", () => { $("boot").classList.remove("hide"); $("boot").querySelector(".spin").style.display = "none"; $("bootTxt").textContent = "Потрібне захищене з’єднання (https). Відкрийте адресу, що починається з https://."; });

  // ---------- освітлення та атмосфери (світло не залежить від видимості мітки)
  let amb, hemi, dirAR, dirCam;
  function setupLights() {
    amb = new THREE.AmbientLight(0xffffff, .95); hemi = new THREE.HemisphereLight(0xdfeaff, 0x2b3a2f, .55); scene.object3D.add(amb, hemi);
    dirAR = new THREE.DirectionalLight(0xfff3da, 2.1); dirAR.position.set(-.6, -.9, 1.4); anchor.object3D.add(dirAR, dirAR.target);
    dirCam = new THREE.DirectionalLight(0xfff3da, 0); dirCam.position.set(-1.2, 1.8, 1.0); dirCam.target.position.set(0, 0, -2.4); scene.camera.add(dirCam, dirCam.target);
  }
  const C = h => new THREE.Color(h);
  const ATM = [
    { id: "day", name: "День", amb: [0xffffff, .95], hemi: [0xdfeaff, 0x2b3a2f, .55], dir: [0xfff3da, 2.1], ap: [-.6, -.9, 1.4], cp: [-1.2, 1.8, 1.0], night: 0, dusk: 0, snow: 0, grade: "#ffffff", ic: "☀" },
    { id: "dusk", name: "Захід", amb: [0xffd2a6, .55], hemi: [0xffa56a, 0x2a2038, .5], dir: [0xff8a3d, 2.9], ap: [1.5, -.35, .6], cp: [1.9, .5, .5], night: 0, dusk: 1, snow: 0, grade: "#ffcf9c" },
    { id: "night", name: "Ніч", amb: [0x7f94ff, .2], hemi: [0x3f55b0, 0x0a0f22, .26], dir: [0xa9bcff, .7], ap: [-1, .8, 1.0], cp: [-1.0, 1.5, 1.2], night: 1, dusk: 0, snow: 0, grade: "#6679c2" },
    { id: "snow", name: "Сніг", amb: [0xe8f0ff, .95], hemi: [0xf2f6ff, 0x8fa0b8, .6], dir: [0xffffff, 1.15], ap: [-.6, -.9, 1.4], cp: [-1.2, 1.8, 1.0], night: 0, dusk: 0, snow: 1, grade: "#dfe9fa" }
  ];
  const E = { night: 0, dusk: 0, snow: 0 }, cur = { amb: C(0xffffff), ai: .95, hemiS: C(0xdfeaff), hemiG: C(0x2b3a2f), hi: .55, dc: C(0xfff3da), di: 2.1, ap: new THREE.Vector3(-.6, -.9, 1.4), cp: new THREE.Vector3(-1.2, 1.8, 1.0) };
  let atmI = +(q.get("atm") ?? 0) || 0;
  function applyAtm(dt, snap) {
    if (!amb) return; const T = ATM[atmI], k = snap ? 1 : 1 - Math.exp(-dt / 380);
    cur.amb.lerp(C(T.amb[0]), k); cur.ai = lerp(cur.ai, T.amb[1], k); cur.hemiS.lerp(C(T.hemi[0]), k); cur.hemiG.lerp(C(T.hemi[1]), k); cur.hi = lerp(cur.hi, T.hemi[2], k);
    cur.dc.lerp(C(T.dir[0]), k); cur.di = lerp(cur.di, T.dir[1], k); cur.ap.lerp(new THREE.Vector3(...T.ap), k); cur.cp.lerp(new THREE.Vector3(...T.cp), k);
    E.night = lerp(E.night, T.night, k); E.dusk = lerp(E.dusk, T.dusk, k); E.snow = lerp(E.snow, T.snow, k);
    amb.color.copy(cur.amb); amb.intensity = cur.ai; hemi.color.copy(cur.hemiS); hemi.groundColor.copy(cur.hemiG); hemi.intensity = cur.hi;
    dirAR.color.copy(cur.dc); dirCam.color.copy(cur.dc); dirAR.position.copy(cur.ap); dirCam.position.copy(cur.cp);
    dirAR.intensity = cur.di * (1 - S.k); dirCam.intensity = cur.di * S.k;
  }
  function setAtm(i, quiet) {
    atmI = (i + ATM.length) % ATM.length; const T = ATM[atmI]; $("atmTxt").textContent = T.name; $("grade").style.background = T.grade;
    $("bAtm").classList.toggle("on", atmI > 0); Snd.mood(T.night, T.snow); log("atm:" + T.id); if (!quiet) { toast("Атмосфера: " + T.name, 1500); vib(8); }
  }

  // ---------- додаткові 3D-елементи: маршрут, мандрівник, хмари, ефекти
  let fx, tube, pin, trail = [], clouds = [], ringS, route, POI = [], solids = [];
  const AMBER = 0xE9B44C;
  async function buildExtras() {
    route = await (await fetch("assets/data/route.json")).json();
    const root = mdl.object3D; fx = FX.create(root, route, { lite: q.get("lite") === "1" }); const ext = fx.ext, curve = fx.curve; solids = fx.solids;
    tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.0017, 6, false), new THREE.MeshBasicMaterial({ color: AMBER }));
    tube.geometry.setDrawRange(0, 0); tube.frustumCulled = false; ext.add(tube);
    pin = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: AMBER, emissive: 0x6b4a10, roughness: .4, metalness: .1 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 20, 14), m); head.position.y = 0.0165;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0042, 0.012, 16), m); tip.rotation.x = Math.PI; tip.position.y = 0.0065;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.002, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); dot.position.set(0, 0.0165, 0.0035);
    pin.add(head, tip, dot); pin.visible = false; ext.add(pin);
    for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.glowTex, color: AMBER, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(.011 - i * .0009); ext.add(s); trail.push(s); }
    ringS = new THREE.Mesh(new THREE.RingGeometry(0.004, 0.0056, 40), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    ringS.rotation.x = -Math.PI / 2; ringS.position.set(route.summit[0], route.summit[1] + 0.0025, route.summit[2]); ext.add(ringS);
    const tex = FX.glowTex;
    [[0, .085, .165, .00018, .085], [2.2, .07, .185, -.00013, .07], [4.1, .095, .150, .00011, .095]].forEach(([a, r, y, sp, w]) => {
      const sp_ = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: .2, depthWrite: false }));
      sp_.scale.set(w, w * .5, 1); sp_.userData = { a, r, y, sp }; ext.add(sp_); clouds.push(sp_);
    });
    const lift = (p, h) => [p[0], p[1] + h, p[2]], tr = route.trail;
    POI = [
      { n: "Старт", p: lift(route.sign, .016), t: "Вказівник «Маршрут № 1 / Вершина»: тут починається стежка." },
      { n: "Стежка", p: lift(tr[48], .01), t: "Жовтий пунктир – траса маршруту від вказівника до вершини. Натисніть «Маршрут», щоб пройти її." },
      { n: "Намет", p: lift(route.tent, .016), t: "Місце привалу поруч зі стежкою. Увечері біля намету горить ліхтар – спробуйте «Захід» і «Ніч»." },
      { n: "Ліс", p: [0.055, 0.1, -0.055], t: "65 ялин різної висоти вкривають схили діорами, а між ними розкидано 12 каменів." },
      { n: "Вершина", p: lift(route.summit, .038), t: "Каїрн із прапором позначає кінець маршруту й найвищу точку діорами." }
    ];
    buildHS(); S.ready = true; ["bHike", "bInsp", "bTour"].forEach(i => $(i).disabled = false); log("extrasReady"); if (q.get("insp")) setTimeout(() => api.enter(), 300);
  }
  mdl.addEventListener("model-loaded", () => buildExtras().catch(e => console.error("extras", e)));

  // ---------- точки інтересу (DOM-мітки, що слідують за 3D-позицією)
  const hsEl = [], vv = new THREE.Vector3(), rc = new THREE.Raycaster(), cw = new THREE.Vector3(), ws = new THREE.Vector3();
  function buildHS() {
    const box = $("hs"), dots = $("cardDots"); box.innerHTML = ""; dots.innerHTML = "";
    POI.forEach((p, i) => { const b = document.createElement("button"); b.className = "hs"; b.innerHTML = `${i + 1}<b>${p.n}</b>`; b.addEventListener("click", e => { e.stopPropagation(); api.focus(i, true); }); box.appendChild(b); hsEl.push(b);
      dots.appendChild(document.createElement("i")); });
  }
  let occT = 0; const occl = [];
  function updateHS(dt) {
    const on = S.insp && S.k > .85 && !S.exiting, W = scene.canvas.clientWidth, H = scene.canvas.clientHeight; occT += dt;
    const camP = scene.camera.getWorldPosition(cw).clone(), doOcc = occT > 180; if (doOcc) occT = 0;
    POI.forEach((p, i) => {
      const el = hsEl[i]; if (!on) { el.classList.remove("show"); return; }
      mdl.object3D.updateWorldMatrix(true, false); vv.set(...p.p); mdl.object3D.localToWorld(vv); const world = vv.clone(); vv.project(scene.camera);
      if (doOcc) { const d = world.distanceTo(camP); rc.set(camP, world.clone().sub(camP).normalize()); rc.far = d; mdl.object3D.getWorldScale(ws);
        const hit = rc.intersectObjects(solids, false)[0]; occl[i] = !!(hit && hit.distance < d - 0.016 * ws.x); }
      const vis = vv.z < 1 && Math.abs(vv.x) < 1.05 && Math.abs(vv.y) < 1.05 && !occl[i];
      el.style.transform = `translate3d(${((vv.x + 1) / 2 * W).toFixed(1)}px,${((1 - vv.y) / 2 * H).toFixed(1)}px,0)`; el.classList.toggle("show", vis); el.classList.toggle("sel", S.focus === i);
    });
  }
  function showCard(i) {
    const p = POI[i]; $("cardNum").textContent = i + 1; $("cardTitle").textContent = p.n; $("cardTxt").textContent = p.t;
    [...$("cardDots").children].forEach((d, j) => d.classList.toggle("on", j === i)); $("card").classList.remove("hidden-card");
  }
  const hideCard = () => $("card").classList.add("hidden-card");

  // ---------- проєкція точки екрана на площину обкладинки (режим AR)
  const rcp = new THREE.Raycaster(), inv = new THREE.Matrix4(), tmpO = new THREE.Vector3(), tmpD = new THREE.Vector3();
  function planePoint(cx, cy) {
    const cam = scene.camera, r = scene.canvas.getBoundingClientRect();
    rcp.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), cam);
    anchor.object3D.updateMatrixWorld(true); inv.copy(anchor.object3D.matrixWorld).invert();
    tmpO.copy(rcp.ray.origin).applyMatrix4(inv); tmpD.copy(rcp.ray.direction).transformDirection(inv);
    if (Math.abs(tmpD.z) < 1e-4) return null; const t = (0.004 - tmpO.z) / tmpD.z; if (t < 0) return null;
    return { x: tmpO.x + tmpD.x * t, y: tmpO.y + tmpD.y * t };
  }
  const tweenHome = () => { S.last = performance.now(); S.tween = { t: 0, f: { x: S.x, y: S.y, scale: S.scale, yaw: S.yaw, tilt: S.tilt }, d: 450 }; S.vel = 0; S.velP = 0; };
  const UNIT = () => { const p = scene.camera.projectionMatrix.elements[5]; return (2 * D / p) / scene.canvas.clientHeight; };     // одиниць сцени на піксель на глибині моделі
  const UW = 1080, D = 2.35 * UW;                                                  // UW – ширина мітки в світових одиницях MindAR (1 од. сцени = ширина обкладинки = 1080 світових)
  const qx = new THREE.Quaternion(), qz = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);

  const interrupt = () => { S.focus = -1; S.tour = null; };
  Gestures.init({ surface: $("touch"), enabled: () => (S.shown || (S.insp && !S.trans)) && !S.exiting,
    onStart: () => { coach(null); S.vel = 0; S.velP = 0; S.dragging = true; S.last = performance.now(); if (S.insp) { if (S.focus >= 0 || S.tour) { interrupt(); hideCard(); } } },
    onEnd: () => { S.dragging = false; S.last = performance.now(); },
    onDrag1: d => {
      S.last = performance.now();
      if (S.insp) {                                                       // огляд: горизонталь – обертання навколо осі моделі, вертикаль – нахил (повний оберт)
        const dy = d.dy * 0.0085; S.yaw += d.dx * 0.0105; qx.setFromAxisAngle(AX, dy); S.q.premultiply(qx).normalize();
        S.vel = clamp(d.dx * 0.0105 / d.dt, -0.004, 0.004); S.velP = clamp(dy / d.dt, -0.004, 0.004); return;
      }
      if (S.mode === "move") {
        const a = planePoint(d.px, d.py), b = planePoint(d.x, d.y); if (!a || !b) return;
        S.x = clamp(S.x + b.x - a.x, -0.38, 0.38); S.y = clamp(S.y + b.y - a.y, -0.589, 0.589);
      } else { S.yaw += d.dx * 0.011; S.tilt = clamp(S.tilt + d.dy * 0.009, -0.45, 1.25); S.vel = clamp(d.dx * 0.011 / d.dt, -0.004, 0.004); }
    },
    onPinch: g => {
      S.last = performance.now();
      if (S.insp) {
        S.iz = clamp(S.iz * g.ratio, 0.45, 4.2); qz.setFromAxisAngle(AZ, g.da); S.q.premultiply(qz).normalize();
        const u = UNIT(); S.px += g.dmx * u; S.py -= g.dmy * u; S.px = clamp(S.px, -1.4 * UW, 1.4 * UW); S.py = clamp(S.py, -2 * UW, 2 * UW); return;
      }
      S.scale = clamp(S.scale * g.ratio, 0.45, 2.4); S.yaw -= g.da;
      const a = planePoint(g.pmx, g.pmy), b = planePoint(g.mx, g.my); if (a && b) { S.x = clamp(S.x + b.x - a.x, -0.38, 0.38); S.y = clamp(S.y + b.y - a.y, -0.589, 0.589); }
    },
    onWheel: r => { if (S.insp) S.iz = clamp(S.iz * r, 0.45, 4.2); else S.scale = clamp(S.scale * r, 0.45, 2.4); S.last = performance.now(); },
    onDoubleTap: () => { if (S.insp) { api.resetView(); toast("Вигляд скинуто", 1300); } else { tweenHome(); toast("Положення скинуто"); } vib(10); }
  });

  // ---------- режим огляду 360°
  const inspRig = new THREE.Group(); inspRig.name = "inspRig";
  let fromPose = null; const PIV = -0.195;                                  // центр моделі (0,0.075,0) × 2.6 – точка, навколо якої обертається об’єкт
  const sBase = () => { const pr = scene.camera.projectionMatrix.elements, visW = 2 * D / pr[0], visH = 2 * D / pr[5]; return 0.80 * Math.min(visW, visH) / (2 * 0.364); };
  const api = window.__ar.api = {
    enter() {
      if (S.insp || S.trans || !S.ready) return; interrupt(); S.insp = true; S.trans = true; S.kt = 0; S.exiting = false; document.body.classList.add("studio", "insp"); S.q = Q0();
      scene.camera.add(inspRig); scene.camera.updateMatrixWorld(true);
      if (S.shown) { anchor.object3D.updateMatrixWorld(true); inspRig.attach(dio.object3D); fromPose = { p: dio.object3D.position.clone(), q: dio.object3D.quaternion.clone(), s: dio.object3D.scale.x }; }
      else { inspRig.add(dio.object3D); fromPose = { p: new THREE.Vector3(0, -.3 * UW, -D), q: S.q.clone(), s: 0.001 }; }
      $("bInsp").classList.add("on"); $("bInspTxt").textContent = "Вийти"; $("bMode").style.display = "none"; show("info", false); scanUI(false); setState("found", "Огляд 360°");
      coach(COACH.insp, 7000); log("inspectEnter"); vib(12); Snd.chime(1);
    },
    exit() {
      if (!S.insp || S.trans) return; interrupt(); hideCard(); S.trans = true; S.exiting = true; S.ex = 0; S.kt = 1; document.body.classList.remove("studio");
      mover.object3D.attach(dio.object3D); fromPose = { p: dio.object3D.position.clone(), q: dio.object3D.quaternion.clone(), s: dio.object3D.scale.x };
      $("bInsp").classList.remove("on"); $("bInspTxt").textContent = "Огляд 360°"; $("bMode").style.display = ""; coach(null); log("inspectExit"); vib(10);
    },
    focus(i, fromTap) {
      if (!S.insp || S.trans) return; S.tour = fromTap ? null : S.tour; S.focus = i; showCard(i); vib(8); log("focus" + i); Snd.chime(0);
    },
    startTour() {
      if (!S.ready) return; const go = () => { S.tour = { i: 0, t: 0 }; api.focus(0); $("bTour").classList.add("on"); log("tourStart"); };
      if (!S.insp) { api.enter(); const w = setInterval(() => { if (!S.trans) { clearInterval(w); go(); } }, 120); } else if (!S.trans) go();
    },
    stopTour() { S.tour = null; $("bTour").classList.remove("on"); },
    resetView() { interrupt(); hideCard(); S.iz = 1; S.px = 0; S.py = 0; S.vel = 0; S.velP = 0; S.q = Q0(); S.yaw = 0; $("bTour").classList.remove("on"); },
    setAtm
  };

  // ---------- цикл анімацій
  const H = { t: -1, dur: +(q.get("hikedur") || 7000), done: false }; let pulse = -1, bob = 0, fpsAcc = 0, fpsN = 0, fpsT = 0, liteChecked = false;
  const tq = new THREE.Quaternion(), ARQ = new THREE.Quaternion(), eul = new THREE.Euler(), tv = new THREE.Vector3(), hp = new THREE.Vector3();
  AFRAME.registerComponent("app-loop", { tick(time, dt0) {
    const dt = Math.min(dt0, 80); applyAtm(dt, false);
    if (fx) fx.update(dt, time, E);
    if (dt0 > 0) { fpsAcc += dt0; fpsN++; if (fpsAcc >= 1000) { ar.fps = Math.round(fpsN * 1000 / fpsAcc); fpsAcc = fpsN = 0; if (S.shown && fx && q.get("lite") !== "0" && !liteChecked && (fpsT += 1) >= 5) { liteChecked = true; if (ar.fps < 22 && !fx.lite) { fx.setLite(true); log("lite"); } } } }
    if (!S.shown && !S.insp && !S.exiting) return;
    // --- стан переходу AR <-> огляд
    if (S.trans) {
      if (S.insp && !S.exiting) { S.kt = Math.min(1, S.kt + dt / 850); if (S.kt >= 1) S.trans = false; }
      else if (S.exiting) { S.ex = Math.min(1, S.ex + dt / 650); S.kt = 1 - S.ex; if (S.ex >= 1) { S.trans = false; S.exiting = false; S.insp = false; scene.camera.remove(inspRig); document.body.classList.remove("insp"); if (S.shown) { scanUI(false); setState("found", "Мітку розпізнано"); } else { scanUI(true); setState("lost", "Мітку втрачено · наведіть камеру на зображення"); } } }
    }
    S.k = ease.io(S.kt); shadowImg.object3D.visible = S.k < .5; if (shadowImg.getObject3D("mesh")) { const m = shadowImg.getObject3D("mesh").material; if (m) m.opacity = 1 - S.k; }
    let introYaw = 0;
    if (S.intro >= 0 && !S.insp) {                                                 // поява: пружинний «виліт» + поворот
      S.intro += dt; const k = Math.min(S.intro / 900, 1), y = Math.min(S.intro / 1600, 1);
      rig.object3D.scale.setScalar(Math.max(ease.spring(k), 0.0001)); introYaw = -(1 - ease.out3(y)) * Math.PI * 1.5;
      if (S.intro > 1600) { S.intro = -1; rig.object3D.scale.setScalar(1); }
    }
    if (S.tween) {
      const T = S.tween; T.t += dt; const k = ease.io(Math.min(T.t / T.d, 1));
      S.x = lerp(T.f.x, DEF.x, k); S.y = lerp(T.f.y, DEF.y, k); S.scale = lerp(T.f.scale, DEF.scale, k); S.yaw = T.f.yaw + wrap(DEF.yaw - T.f.yaw) * k; S.tilt = lerp(T.f.tilt, DEF.tilt, k);
      if (T.t >= T.d) S.tween = null;
    }
    const now = performance.now();
    if (!S.dragging && (Math.abs(S.vel) > 1e-5 || Math.abs(S.velP) > 1e-5)) {            // інерція
      S.yaw += S.vel * dt; S.vel *= Math.exp(-dt / 350);
      if (S.insp) { qx.setFromAxisAngle(AX, S.velP * dt); S.q.premultiply(qx).normalize(); S.velP *= Math.exp(-dt / 350); }
    } else if (S.auto && !S.dragging && now - S.last > 2500 && !S.tween && S.focus < 0 && !S.tour) S.yaw += dt * 0.00035;
    // --- тур по точках
    if (S.tour) { const T = S.tour; T.t += dt0; if (T.t > 4600) { T.i++; T.t = 0; if (T.i >= POI.length) { S.tour = null; interrupt(); hideCard(); $("bTour").classList.remove("on"); toast("Тур завершено", 1800); Snd.chime(2); vib(15); } else { S.focus = T.i; showCard(T.i); Snd.chime(0); } } }
    // --- «дихання» та хмари
    bob += dt; const bobY = 0.0035 * (0.5 + 0.5 * Math.sin(bob / 850));
    for (const c of clouds) { const u = c.userData; u.a += u.sp * dt; c.position.set(Math.cos(u.a) * u.r, u.y + 0.006 * Math.sin(bob / 1300 + u.a), Math.sin(u.a) * u.r); c.material.opacity = (.2 - E.night * .12 + E.snow * .08); }
    const o = dio.object3D;
    if (S.insp) {
      // фокус на точці: плавно повертаємо потрібним боком до глядача й наближаємо
      const sb = sBase(); let tz = S.iz;
      if (S.focus >= 0) {
        const f = POI[S.focus].p, kk = 1 - Math.exp(-dt / 230); S.yaw += wrap(Math.atan2(-f[0], f[2]) - S.yaw) * kk; S.q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.55, 0, 0)), kk); S.iz = lerp(S.iz, 1.7, kk); tz = S.iz;
      }
      const tgtP = tv.set(S.px, S.py, -D), tgtS = sb * tz;
      if (S.trans && !S.exiting) { const k = S.k; o.position.lerpVectors(fromPose.p, tgtP, k); o.quaternion.slerpQuaternions(fromPose.q, S.q, k); o.scale.setScalar(lerp(fromPose.s, tgtS, k)); }
      else if (S.exiting) { const k = ease.io(S.ex); ARQ.setFromEuler(eul.set(Math.PI / 2 + S.tilt, 0, 0)); o.position.lerpVectors(fromPose.p, hp.set(0, 0, .004), k); o.quaternion.slerpQuaternions(fromPose.q, ARQ, k); o.scale.setScalar(lerp(fromPose.s, 1, k)); }
      else { o.position.copy(tgtP); o.quaternion.copy(S.q); o.scale.setScalar(tgtS); }
      if (S.focus >= 0 && !S.trans) {                                          // зсув, щоб точка була в центрі екрана
        mdl.object3D.updateWorldMatrix(true, false); hp.set(...POI[S.focus].p); mdl.object3D.localToWorld(hp); inspRig.worldToLocal(hp);
        const kk = 1 - Math.exp(-dt / 260); S.px += -hp.x * kk; S.py += (0.05 * UW - hp.y) * kk;
      }
      spin.object3D.rotation.y = S.yaw; mdl.object3D.position.y = PIV * S.k;
    } else {
      if (!S.exiting) { o.position.set(0, 0, .004); o.quaternion.setFromEuler(eul.set(Math.PI / 2 + S.tilt, 0, 0)); o.scale.setScalar(1); }
      mover.object3D.position.set(S.x, S.y, 0); mover.object3D.scale.setScalar(S.scale);
      spin.object3D.rotation.y = S.yaw + introYaw; mdl.object3D.position.y = bobY * (1 - S.k) + PIV * S.k;
    }
    if (S.exiting) { mover.object3D.position.set(S.x, S.y, 0); mover.object3D.scale.setScalar(S.scale); spin.object3D.rotation.y = S.yaw; mdl.object3D.position.y = PIV * S.k + bobY * (1 - S.k); }
    // --- світло вершини, «хвилі»
    if (ringS && pulse >= 0) { pulse += dt; const k = (pulse % 1100) / 1100; ringS.scale.setScalar(1 + k * 6); ringS.material.opacity = 0.9 * (1 - k); if (pulse > 3300) { pulse = -1; ringS.material.opacity = 0; } }
    // --- похід маршрутом
    if (H.t >= 0 && fx) {
      H.t += dt; const u = Math.min(H.t / H.dur, 1), e = ease.io(u), p = fx.curve.getPointAt(e);
      pin.position.copy(p); pin.position.y += 0.0015 * Math.sin(H.t / 120); pin.visible = true;
      trail.forEach((s, i) => { const pp = fx.curve.getPointAt(Math.max(0, e - (i + 1) * .012)); s.position.copy(pp); s.position.y += .004; s.material.opacity = u < 1 ? (.75 - i * .08) : 0; });
      const n = tube.geometry.index.count; tube.geometry.setDrawRange(0, Math.floor(e * n / 3) * 3); fx.hikeBoost = .35;
      if (u >= 1) { H.t = -1; H.done = true; ar.hikeDone++; log("hikeDone"); pulse = 0; toast("Вершину досягнуто"); $("bHike").classList.remove("on"); fx.hikeBoost = 0; trail.forEach(s => s.material.opacity = 0); fx.burst(); Snd.chime(2); vib([15, 40, 15]); }
    }
    updateHS(dt);
  } });
  scene.setAttribute("app-loop", "");

  // ---------- події цілі
  anchor.addEventListener("targetFound", () => {
    ar.found++; log("targetFound"); if (ar.firstFoundMs === null) ar.firstFoundMs = Math.round(performance.now() - ar.t0);
    S.shown = true; rig.object3D.visible = true;
    if (S.insp) { rig.object3D.scale.setScalar(1); S.intro = -1; return; }
    S.intro = 0; S.last = performance.now(); scanUI(false); setState("found", "Мітку розпізнано");
    show("info", true); clearTimeout(infoT); infoT = setTimeout(() => show("info", false), 6000); if (ar.found === 1) coach(COACH.ar); vib(15); Snd.chime(1);
    if (fx) { const n = performance.now(); if (!fx.lastScan || n - fx.lastScan > 9000) { fx.scan(); fx.burst(); } fx.lastScan = n; }
    const r = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.5, 72), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide })); r.position.set(0, 0, 0.003); anchor.object3D.add(r); let t = 0;
    const step = () => { t += 16; const k = Math.min(t / 1100, 1); r.scale.setScalar(.3 + 1.3 * ease.out3(k)); r.material.opacity = .9 * (1 - k); if (k < 1) requestAnimationFrame(step); else { anchor.object3D.remove(r); r.geometry.dispose(); r.material.dispose(); } }; step();
  });
  anchor.addEventListener("targetLost", () => {
    ar.lost++; log("targetLost"); S.shown = false; S.dragging = false;
    if (S.insp) return;
    rig.object3D.visible = false; rig.object3D.scale.setScalar(0.0001);
    setState("lost", "Мітку втрачено · наведіть камеру на зображення"); show("info", false); coach(null); scanUI(true);
  });

  // ---------- кнопки
  const on = (id, fn) => $(id).addEventListener("click", e => { e.stopPropagation(); fn(e); });
  on("bHike", () => {
    if (!fx || (!S.shown && !S.insp)) { toast("Спочатку наведіть камеру на зображення"); return; }
    if (H.t >= 0) { H.t = -1; $("bHike").classList.remove("on"); fx.hikeBoost = 0; trail.forEach(s => s.material.opacity = 0); return; }
    tube.geometry.setDrawRange(0, 0); H.t = 0; H.done = false; $("bHike").classList.add("on"); show("info", false); log("hikeStart"); vib(10);
  });
  on("bInsp", () => { if (S.insp) { api.stopTour(); api.exit(); } else api.enter(); });
  on("bTour", () => { if (S.tour) { api.stopTour(); interrupt(); hideCard(); toast("Тур зупинено", 1200); } else api.startTour(); });
  on("bAuto", () => { S.auto = !S.auto; $("bAuto").classList.toggle("on", S.auto); S.last = performance.now(); toast(S.auto ? "Автообертання увімкнено" : "Автообертання вимкнено", 1500); });
  on("bMode", () => { S.mode = S.mode === "move" ? "rotate" : "move"; $("bModeTxt").textContent = S.mode === "move" ? "Рух" : "Поворот"; $("bMode").classList.toggle("on", S.mode === "rotate"); coach(S.mode === "move" ? COACH.ar : COACH.rot, 4500); });
  on("bReset", () => { if (S.insp) { api.stopTour(); api.resetView(); toast("Вигляд скинуто", 1300); } else { tweenHome(); toast("Положення скинуто", 1400); }
    if (fx) { H.t = -1; tube.geometry.setDrawRange(0, 0); pin.visible = false; ringS.material.opacity = 0; pulse = -1; $("bHike").classList.remove("on"); fx.hikeBoost = 0; trail.forEach(s => s.material.opacity = 0); } });
  on("bAtm", () => setAtm(atmI + 1));
  on("bSnd", () => { const v = Snd.toggle(); $("bSnd").classList.toggle("on", v); $("sndW").setAttribute("opacity", v ? 1 : 0); $("sndX").setAttribute("opacity", v ? 0 : 1); Snd.mood(ATM[atmI].night, ATM[atmI].snow); toast(v ? "Звук увімкнено" : "Звук вимкнено", 1300); });
  $("cardX").addEventListener("click", e => { e.stopPropagation(); interrupt(); api.stopTour(); hideCard(); });
  $("cardPrev").addEventListener("click", e => { e.stopPropagation(); S.tour = null; $("bTour").classList.remove("on"); api.focus((Math.max(S.focus, 0) + POI.length - 1) % POI.length, true); });
  $("cardNext").addEventListener("click", e => { e.stopPropagation(); S.tour = null; $("bTour").classList.remove("on"); api.focus((S.focus + 1) % POI.length, true); });
  on("bShot", async () => {
    if (!S.shown && !S.insp) { toast("Спочатку наведіть камеру на зображення"); return; }
    const cv = scene.canvas, v = document.querySelector("video"), W = cv.width, Hh = cv.height, out = document.createElement("canvas"); out.width = W; out.height = Hh; const g = out.getContext("2d");
    if (v && v.videoWidth) { const k = Math.max(W / v.videoWidth, Hh / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k;
      if (S.insp && "filter" in g) g.filter = "blur(" + Math.round(W * .02) + "px) brightness(.55)"; g.drawImage(v, (W - dw) / 2, (Hh - dh) / 2, dw, dh); g.filter = "none"; }
    scene.renderer.render(scene.object3D, scene.camera); g.drawImage(cv, 0, 0);
    g.font = `600 ${Math.round(W * 0.032)}px Inter, system-ui, sans-serif`; g.fillStyle = "rgba(255,255,255,.85)"; g.textAlign = "right"; g.fillText("Карпатський маршрут · AR", W - W * 0.04, Hh - W * 0.04);
    out.toBlob(async b => {
      ar.shots++; ar.lastShotBytes = b.size; const file = new File([b], "karpatsky-ar.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: "Карпатський маршрут · AR" }); return; } catch (e) { if (e.name === "AbortError") return; } }
      const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "karpatsky-ar.png"; document.body.appendChild(a); a.click(); a.remove(); toast("Знімок збережено");
    }, "image/png");
  });

  setAtm(atmI, true);
  if (q.get("debug")) setInterval(() => { const o = anchor.object3D, e = o.matrix.elements, d = Math.hypot(e[12], e[13], e[14]) / (1080 / 14.8);
    $("dbg").textContent = `target: ${o.visible ? "TRACKING" : "—"}\nfound/lost: ${ar.found}/${ar.lost}\nx ${S.x.toFixed(2)} y ${S.y.toFixed(2)} s ${S.scale.toFixed(2)} yaw ${(S.yaw * 57.3).toFixed(0)}°\nfps ${ar.fps}${fx && fx.lite ? " (lite)" : ""} · відстань: ${o.visible ? d.toFixed(1) + " см" : "—"}`; }, 200);
  ar.dist = () => { const o = anchor.object3D, e = o.matrix.elements; return o.visible ? Math.hypot(e[12], e[13], e[14]) / (1080 / 14.8) : null; };
})();
