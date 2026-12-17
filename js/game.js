/*
 * 社區踏查地圖：畫面與互動程式（精簡版）
 * 內容（路線、站點、每站要說的話）在 data/tour.js；注音在 js/zhuyin.js。
 * 只有一種用法：老師在大屏上操作。出發前看路線和約定，回到教室再走一次、看照片、討論。
 */
(function () {
  "use strict";
  var TOUR = window.TOUR;
  var ALL = TOUR.stations; // 地圖上畫出來的所有地點
  // 出發設定：老師選的踏查日期與走過的地點順序（獨立存放，沒設定就用 data/tour.js 的預設）
  var PLAN_KEY = "syups.community-walk.plan";
  var plan = { date: "", ids: null };
  try {
    var sp0 = JSON.parse(localStorage.getItem(PLAN_KEY) || "null");
    if (sp0) {
      if (typeof sp0.date === "string") plan.date = sp0.date;
      if (Array.isArray(sp0.ids)) plan.ids = sp0.ids;
    }
  } catch (e) {}
  function planStops(ids) { // 把編號清單換成地點；不認得的、重複的丟掉
    var seen = {}, out = [];
    (ids || []).forEach(function (id) {
      var s = ALL.filter(function (z) { return z.id === id; })[0];
      if (s && !seen[id]) { seen[id] = 1; out.push(s); }
    });
    return out;
  }
  var ST = planStops(plan.ids); // ST = 這次實際停留的地點（依順序），所有走路、影片、分享圖都用它
  if (ST.length < 2) { ST = ALL.slice(); plan.ids = null; }
  var KEY = "community-walk-v3";
  // 畫面風格數值（黏土玩具感）：亮度、三盞燈強度、材質霧面程度
  var LOOK = {
    exposure: 0.65, hemi: 0.55, sun: 0.95, fill: 0.22, rough: 0.78, fogNear: 110, fogFar: 230,
    // 色票：大面積的地面、草地、道路、溪水（色調映射會讓顏色變淡，所以這裡比較飽和）
    ground: 0x96d46e, lawn: 0x7cc75a, road: 0xf6cf8a, water: 0x4db6ea
  };

  /* ---------- 進度（只存在這台裝置的瀏覽器裡）：走過哪些站、人物停在哪一站 ---------- */
  var state = { visited: {}, at: 0, zhuyin: true };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) state = Object.assign(state, saved);
  } catch (e) {}
  if (!(state.at >= 0 && state.at < ST.length)) state.at = 0;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  /* ---------- 小工具 ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function uniq(arr) { return arr.filter(function (v, k) { return arr.indexOf(v) === k; }); }
  var seed = 11;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var ZH = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  function zhNum(n) {
    if (n <= 10) return ZH[n];
    if (n < 20) return "十" + ZH[n - 10];
    return ZH[Math.floor(n / 10)] + "十" + (n % 10 ? ZH[n % 10] : "");
  }
  function zhDate() {
    var d = new Date();
    return zhNum(d.getMonth() + 1) + "月" + zhNum(d.getDate()) + "日";
  }


  var ART = window.ART;
  // 站的小圖示做成圖片，畫到 3D 站牌上
  function svgImg(svgText) {
    var img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText.replace("<svg ", '<svg width="128" height="128" '));
    return img;
  }


  /* ---------- 注音 ---------- */
  var Z = window.ZHUYIN;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // 注音做法照 class-games：注音字型 CW Bpmf（js/bpmf-font.js），國字和注音是同一個字形。
  // 破音字在字後面加異體字選擇子：第 n 個讀音（從 0 起算）加 U+E01E0+n，讀音順序見 BPMF_ORDER。
  var ORDER = window.BPMF_ORDER || {};
  function zyStr(text) {
    var reads = Z.read(text), out = "";
    for (var i = 0; i < text.length; i++) {
      var c = text[i], list = ORDER[c], n = list && reads[i] ? list.indexOf(reads[i]) : -1;
      out += c + (n > 0 ? String.fromCodePoint(0xE01E0 + n) : "");
    }
    return out;
  }
  function zy(text) {
    text = String(text);
    if (!state.zhuyin) return esc(text);
    return '<span class="zyt">' + esc(zyStr(text)) + "</span>";
  }
  // 在畫布上畫有注音的文字（站牌、集點卡用）
  function zyFont(size) { return state.zhuyin ? size + "px " + ZFONT : "bold " + size + "px " + FONT; }
  function zyMeasure(ctx, text, size) {
    ctx.font = zyFont(size);
    return ctx.measureText(state.zhuyin ? zyStr(text) : text).width;
  }
  function zyDraw(ctx, text, x, y, size, color) {
    ctx.fillStyle = color || "#3b2f2a";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = zyFont(size);
    ctx.fillText(state.zhuyin ? zyStr(text) : text, x, y);
  }
  var FONT = "'PingFang TC','Microsoft JhengHei','Noto Sans TC',sans-serif";
  var ZFONT = "'CW Bpmf'," + FONT;

  /* ---------- 照片（老師設定，存在這台裝置的 IndexedDB） ---------- */
  var photos = {}; // id -> [dataURL, ...]（一站最多三張）
  var DB = null;
  function dbOpen(cb) {
    try {
      var rq = indexedDB.open("community-walk-photos", 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore("photos"); };
      rq.onsuccess = function () { DB = rq.result; cb(); };
      rq.onerror = function () { cb(); };
    } catch (e) { cb(); }
  }
  function dbAll(cb) {
    if (!DB) return cb();
    try {
      var tx = DB.transaction("photos", "readonly"), store = tx.objectStore("photos");
      var rq = store.openCursor();
      rq.onsuccess = function () {
        var cur = rq.result;
        if (cur) { var v = cur.value; photos[cur.key] = Array.isArray(v) ? v : v ? [v] : []; cur.continue(); } else cb();
      };
      rq.onerror = function () { cb(); };
    } catch (e) { cb(); }
  }
  function dbPut(id, val) {
    if (!DB) return;
    try {
      var tx = DB.transaction("photos", "readwrite");
      if (val) tx.objectStore("photos").put(val, id); else tx.objectStore("photos").delete(id);
    } catch (e) {}
  }
  // 縮成最長邊 1200 的 JPEG；讀不到（例如 iPhone 的 HEIC 轉檔失敗）就回傳 null，由呼叫端提示
  function resizeImage(file, cb) {
    var done = false;
    function finish(src, w, h) {
      if (done) return; done = true;
      if (!src || !w || !h) return cb(null);
      var s = Math.min(1, 1200 / Math.max(w, h)), cv = document.createElement("canvas");
      cv.width = Math.round(w * s); cv.height = Math.round(h * s);
      try { cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); cb(cv.toDataURL("image/jpeg", 0.8)); }
      catch (e) { cb(null); }
    }
    function viaImage() {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { finish(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); };
      img.onerror = function () { URL.revokeObjectURL(url); done = true; cb(null); };
      img.src = url;
    }
    if (window.createImageBitmap) {
      createImageBitmap(file, { imageOrientation: "from-image" }).then(function (bm) {
        finish(bm, bm.width, bm.height);
      }, viaImage);
    } else viaImage();
  }

  /* ---------- 3D 場景 ---------- */
  var canvas = $("scene");
  var renderer;
  // 黏土感：顏色用 sRGB 色彩管理，再經 ACES 色調映射，亮部不會過曝
  THREE.ColorManagement.legacyMode = false;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  } catch (e) {
    $("err").style.display = "grid";
    window.__ok = true; // 已經用中文說明原因
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd6ecfb);
  scene.fog = new THREE.Fog(0xd6ecfb, LOOK.fogNear, LOOK.fogFar);
  var camera = new THREE.PerspectiveCamera(45, 1, 0.5, 400);
  // 三盞燈：半球光（天空／地面反光）＋暖色主光（投影）＋冷色補光（讓背光面不死黑）
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0xb2c08f, LOOK.hemi));
  var fill = new THREE.DirectionalLight(0xbcd4ff, LOOK.fill);
  fill.position.set(40, 30, -35);
  scene.add(fill);
  var sun = new THREE.DirectionalLight(0xfff0d8, LOOK.sun);
  sun.position.set(-30, 60, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 4;
  scene.add(sun);

  // 站牌、照片等平面標籤：保持原本顏色，不經色調映射
  function uiSprite(tex) {
    tex.encoding = THREE.sRGBEncoding;
    return new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false });
  }
  var matCache = {};
  function mat(color) {
    if (!matCache[color]) matCache[color] = new THREE.MeshStandardMaterial({ color: color, roughness: LOOK.rough, metalness: 0 });
    return matCache[color];
  }
  // 圓角方塊：讓建築看起來圓潤（太薄的板子維持一般方塊）
  var geoCache = {};
  function roundedBoxGeo(w, h, d) {
    var key = [w, h, d].map(function (v) { return v.toFixed(2); }).join(",");
    if (geoCache[key]) return geoCache[key];
    var r = Math.min(0.28, Math.min(w, h, d) * 0.18);
    var sw = w / 2 - r, sd = d / 2 - r, cr = r * 0.9;
    var shape = new THREE.Shape();
    shape.moveTo(-sw + cr, -sd);
    shape.lineTo(sw - cr, -sd); shape.quadraticCurveTo(sw, -sd, sw, -sd + cr);
    shape.lineTo(sw, sd - cr); shape.quadraticCurveTo(sw, sd, sw - cr, sd);
    shape.lineTo(-sw + cr, sd); shape.quadraticCurveTo(-sw, sd, -sw, sd - cr);
    shape.lineTo(-sw, -sd + cr); shape.quadraticCurveTo(-sw, -sd, -sw + cr, -sd);
    var g = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 3 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, r - h / 2, 0);
    g.computeVertexNormals();
    geoCache[key] = g;
    return g;
  }
  function box(w, h, d, color, x, y, z, parent) {
    var round = Math.min(w, h, d) >= 0.6;
    var m = new THREE.Mesh(round ? roundedBoxGeo(w, h, d) : new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    (parent || scene).add(m);
    return m;
  }
  function cyl(rt, rb, h, color, x, y, z, parent, seg) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), mat(color));
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    (parent || scene).add(m);
    return m;
  }
  function ball(r, color, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(color));
    m.position.set(x || 0, y || 0, z || 0);
    (parent || scene).add(m);
    return m;
  }
  function gable(r, len, color, y, parent, x, z) {
    var g = new THREE.CylinderGeometry(r, r, len, 3);
    g.rotateZ(Math.PI / 2);
    g.rotateX(-Math.PI / 2); // 沿 x 方向延伸、三角形尖端朝上
    var m = new THREE.Mesh(g, mat(color));
    m.position.set(x || 0, y + r / 2, z || 0);
    (parent || scene).add(m);
    return m;
  }
  function pyramid(r, h, color, y, parent, x, z) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), mat(color));
    m.rotation.y = Math.PI / 4;
    m.position.set(x || 0, y + h / 2, z || 0);
    (parent || scene).add(m);
    return m;
  }

  var ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat(LOOK.ground));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 公園草地的範圍寫在 data/tour.js 的 park；沒有公園就不畫
  var PARK = TOUR.park || null;
  if (PARK) {
    var parkLawn = new THREE.Mesh(new THREE.PlaneGeometry(PARK.w, PARK.d), mat(LOOK.lawn));
    parkLawn.rotation.x = -Math.PI / 2;
    parkLawn.position.set(PARK.x, 0.02, PARK.z);
    scene.add(parkLawn);
  }

  /* ---------- 路線 ---------- */
  var pts = TOUR.route.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); });
  var cum = [0];
  var i;
  for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  var total = cum[cum.length - 1];
  function pointAt(s) {
    s = Math.max(0, Math.min(total, s));
    for (var i = 1; i < pts.length; i++) {
      if (s <= cum[i]) {
        var t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
        return { p: pts[i - 1].clone().lerp(pts[i], t), d: pts[i].clone().sub(pts[i - 1]).normalize() };
      }
    }
    return { p: pts[pts.length - 1].clone(), d: new THREE.Vector3(1, 0, 0) };
  }
  // 路線沒有走、但要畫出來的路（data/tour.js 的 roads）
  var extraRoads = (TOUR.roads || []).map(function (line) { return line.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); }); });
  function distToLine(line, P) {
    var best = 1e9;
    for (var i = 1; i < line.length; i++) {
      var a = line[i - 1], b = line[i], ab = b.clone().sub(a);
      var t = Math.max(0, Math.min(1, P.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
      best = Math.min(best, a.clone().add(ab.multiplyScalar(t)).distanceTo(P));
    }
    return best;
  }
  function distToRoute(x, z) {
    var P = new THREE.Vector3(x, 0, z), best = distToLine(pts, P);
    extraRoads.forEach(function (line) { best = Math.min(best, distToLine(line, P)); });
    var RB = TOUR.roundabout;
    if (RB) best = Math.min(best, Math.max(0, Math.hypot(x - RB.x, z - RB.z) - 2.3));
    return best;
  }
  // 是否在路線圍起來的中間區域
  function insideLoop(x, z) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i].x, zi = pts[i].z, xj = pts[j].x, zj = pts[j].z;
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  var roadMat = mat(LOOK.road);
  for (i = 1; i < pts.length; i++) {
    var a = pts[i - 1], b = pts[i];
    var seg = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b), 0.08, 2.6), roadMat);
    seg.position.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
    seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    scene.add(seg);
  }
  // 額外的路：和路線一樣寬，沒有白色虛線
  extraRoads.forEach(function (line) {
    for (var j = 1; j < line.length; j++) {
      var a = line[j - 1], b = line[j];
      var seg = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b) + 1.3, 0.08, 2.6), roadMat);
      seg.position.set((a.x + b.x) / 2, 0.05, (a.z + b.z) / 2);
      seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      scene.add(seg);
    }
  });
  // 圓環：路面圓盤、中間的草地島、矮樹叢、紅白相間的路緣
  if (TOUR.roundabout) {
    var RB = TOUR.roundabout;
    var ringRoad = new THREE.Mesh(new THREE.CylinderGeometry(RB.r + 2.1, RB.r + 2.1, 0.08, 40), roadMat);
    ringRoad.position.set(RB.x, 0.05, RB.z);
    scene.add(ringRoad);
    cyl(RB.r + 0.12, RB.r + 0.12, 0.2, 0xe9e6df, RB.x, 0.04, RB.z, scene, 32);
    cyl(RB.r, RB.r, 0.24, LOOK.lawn, RB.x, 0.04, RB.z, scene, 32);
    for (var bq = 0; bq < 6; bq++) {
      var ba = bq * Math.PI / 3;
      var bush = ball(0.38, bq % 2 ? 0x4f9a55 : 0x5aa35f, RB.x + Math.cos(ba) * RB.r * 0.6, 0.4, RB.z + Math.sin(ba) * RB.r * 0.6);
      bush.scale.y = 0.7;
    }
    var rbFlower = ball(0.3, 0xd86a8a, RB.x, 0.4, RB.z); rbFlower.scale.y = 0.6;
  }
  for (i = 0; i < pts.length; i++) {
    var jn = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 18), roadMat);
    jn.position.set(pts[i].x, 0.05, pts[i].z);
    scene.add(jn);
  }
  for (var s = 0; s < total; s += 1.6) {
    var q = pointAt(s);
    var dash = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.18), mat(0xffffff));
    dash.position.set(q.p.x, 0.1, q.p.z);
    dash.rotation.y = -Math.atan2(q.d.z, q.d.x);
    scene.add(dash);
  }

  /* ---------- 地標建築 ---------- */
  var pickables = [];
  var leafCache = {};
  function leafMat(color) {
    if (!leafCache[color]) leafCache[color] = new THREE.MeshStandardMaterial({ color: color, flatShading: true, roughness: LOOK.rough, metalness: 0 });
    return leafCache[color];
  }
  function tree(x, z, sc, parent) {
    sc = sc || 1;
    var g = new THREE.Group();
    cyl(0.18 * sc, 0.25 * sc, 1.2 * sc, 0x8a6142, 0, 0, 0, g, 6);
    // 低多邊形的樹冠（像政策島那種切面感）
    var greens = [0x6cb565, 0x5aa35f, 0x7dbf6a];
    var c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), leafMat(greens[Math.floor(rnd() * 3)]));
    c.scale.set(sc * (0.95 + rnd() * 0.2), sc * (1.1 + rnd() * 0.3), sc * (0.95 + rnd() * 0.2));
    c.rotation.y = rnd() * 3;
    c.position.y = 1.9 * sc;
    g.add(c);
    g.position.set(x, 0, z);
    (parent || scene).add(g);
    return g;
  }

  function facadeTexture() {
    var cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 512;
    var c = cv.getContext("2d");
    c.fillStyle = "#8a2f2f"; c.fillRect(0, 0, 1024, 512);
    for (var f = 0; f < 4; f++) {
      var y = 40 + f * 112;
      c.fillStyle = "#f1ece4"; c.fillRect(0, y + 84, 1024, 12); // 白色樓板線
      for (var w = 0; w < 10; w++) {
        if (f === 0 && (w === 4 || w === 5)) continue;
        var x = 30 + w * 98;
        c.fillStyle = "#f1ece4"; c.fillRect(x, y, 82, 70);
        c.fillStyle = "#6f8fa8"; c.fillRect(x + 6, y + 6, 32, 58); c.fillRect(x + 44, y + 6, 32, 58);
      }
    }
    // 校名與大門
    c.fillStyle = "#f6f1e8"; c.font = "bold 64px " + FONT; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(ALL[0].name.split("").join(" "), 512, 120);
    c.fillStyle = "#c9c4bb"; c.fillRect(420, 380, 184, 132);
    c.fillStyle = "#4a3b33"; c.fillRect(440, 400, 144, 112);
    var t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  // 四坡屋頂（廟的屋頂）：底部在 y，寬 w、深 d、高 h
  function hipRoof(w, d, h, color, y, parent, x, z) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), mat(color));
    m.rotation.y = Math.PI / 4;
    var geo = m.geometry.clone(); geo.rotateY(Math.PI / 4); m.geometry = geo; m.rotation.y = 0;
    m.scale.set(w / Math.SQRT2, h, d / Math.SQRT2);
    m.position.set(x || 0, y + h / 2, z || 0);
    (parent || scene).add(m);
    return m;
  }
  // 招牌、匾額：用 canvas 寫字做成貼圖（不加注音，照真實招牌的樣子）
  function signMesh(text, w, h, o) {
    var cv = document.createElement("canvas"), S = 128;
    cv.width = Math.round(w * S); cv.height = Math.round(h * S);
    var c = cv.getContext("2d");
    c.fillStyle = o.bg; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = o.fg; c.textAlign = "center"; c.textBaseline = "middle";
    if (o.vertical) {
      var fs = Math.min(cv.width * 0.75, cv.height / (text.length + 0.6));
      c.font = "bold " + fs + "px " + FONT;
      for (var i = 0; i < text.length; i++) c.fillText(text[i], cv.width / 2, (i + 0.8) * cv.height / (text.length + 0.6));
    } else {
      c.font = "bold " + Math.min(cv.height * 0.7, cv.width / (text.length + 0.4)) + "px " + FONT;
      c.fillText(text.split("").join(" "), cv.width / 2, cv.height / 2);
    }
    var t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: LOOK.rough, metalness: 0 }));
  }

  // canvas 畫成貼圖（facade、招牌、徽章共用）
  function canvasTex(w, h, draw) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    draw(cv.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function texMat(t) { return new THREE.MeshStandardMaterial({ map: t, roughness: LOOK.rough, metalness: 0 }); }
  // 有貼圖正面的方塊：面的順序是 右、左、上、下、前、後
  function faceBox(w, h, d, faces, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), faces);
    m.position.set(x || 0, (y || 0) + h / 2, z || 0);
    parent.add(m);
    return m;
  }
  // 行道樹（榕樹）：粗樹幹、扁扁的大樹冠。不用亂數，才不會讓地圖上其他樹換位置
  function banyan(x, z, sc, parent) {
    var g = new THREE.Group();
    cyl(0.24 * sc, 0.36 * sc, 1.7 * sc, 0x7a6a58, 0, 0, 0, g, 7);
    [[0, 2.5, 0, 1.25, 0x4f8f4a], [0.95, 2.15, 0.25, 0.95, 0x5c9c55], [-0.85, 2.25, -0.2, 0.95, 0x5aa35f], [0.15, 2.2, 0.85, 0.85, 0x6cb565]].forEach(function (c) {
      var m = new THREE.Mesh(new THREE.IcosahedronGeometry(c[3] * sc, 0), leafMat(c[4]));
      m.scale.y = 0.75;
      m.rotation.y = c[0] * 2 + c[2];
      m.position.set(c[0] * sc, c[1] * sc, c[2] * sc);
      g.add(m);
    });
    g.position.set(x, 0, z);
    parent.add(g);
    return g;
  }
  function wheel(r, x, y, z, parent) {
    var w = cyl(r, r, 0.16, 0x2b2b2b, 0, 0, 0, parent, 14);
    w.position.set(x, y, z);
    w.rotation.x = Math.PI / 2;
    return w;
  }
  // 機車：車身沿著 z 方向（車頭朝 +z）
  function scooter(color, x, z, rot, parent) {
    var g = new THREE.Group();
    box(0.3, 0.3, 1.0, color, 0, 0.18, 0, g);
    box(0.32, 0.12, 0.5, 0x2b2b2b, 0, 0.48, -0.2, g); // 座墊
    box(0.3, 0.55, 0.14, color, 0, 0.18, 0.42, g); // 前擋
    box(0.6, 0.05, 0.05, 0x444444, 0, 0.78, 0.45, g); // 把手
    [-0.38, 0.4].forEach(function (wz) { var w = wheel(0.17, 0, 0.17, wz, g); w.rotation.set(0, 0, Math.PI / 2); });
    g.position.set(x, 0, z); g.rotation.y = rot || 0;
    parent.add(g);
    return g;
  }
  // 警車：白色車身、深藍色腰線、車頂紅藍警示燈（車身沿著 x 方向）
  function patrolCar(x, z, rot, parent) {
    var g = new THREE.Group();
    box(2.0, 0.5, 0.95, 0xf4f6f8, 0, 0.18, 0, g);
    box(2.02, 0.16, 0.97, 0x23407a, 0, 0.3, 0, g); // 深藍腰線
    box(0.55, 0.06, 0.9, 0x23407a, 0.72, 0.66, 0, g); // 引擎蓋上的藍色
    box(1.15, 0.42, 0.85, 0x3f4f5e, -0.15, 0.66, 0, g); // 車窗
    box(1.1, 0.06, 0.82, 0xf4f6f8, -0.15, 1.08, 0, g); // 車頂
    box(0.22, 0.12, 0.3, 0xe2382b, -0.15, 1.14, -0.17, g); // 警示燈
    box(0.22, 0.12, 0.3, 0x2f6fe0, -0.15, 1.14, 0.17, g);
    [[-0.65, -0.45], [-0.65, 0.45], [0.65, -0.45], [0.65, 0.45]].forEach(function (p) { wheel(0.2, p[0], 0.2, p[1], g); });
    g.position.set(x, 0, z); g.rotation.y = rot || 0;
    parent.add(g);
    return g;
  }
  // 郵筒：長方形筒身、圓弧頂、投信口（臺灣的郵筒：綠色寄平信、紅色寄限時和航空）
  function mailbox(color, x, z, parent) {
    box(0.46, 0.22, 0.4, 0x5a5f63, x, 0, z, parent);
    box(0.62, 0.8, 0.5, color, x, 0.22, z, parent);
    var top = cyl(0.25, 0.25, 0.62, color, x, 0.77, z, parent, 16);
    top.rotation.z = Math.PI / 2;
    box(0.36, 0.05, 0.03, 0x1e1e1e, x, 0.84, z + 0.26, parent); // 投信口
    box(0.36, 0.2, 0.02, 0xffffff, x, 0.5, z + 0.26, parent); // 白色標示
  }
  // 中華郵政的招牌：綠底、左邊紅色郵徽、白字「郵局 POST」、右邊紅白藍斜條
  function postSignTex() {
    return canvasTex(1024, 112, function (c, W, H) {
      c.fillStyle = "#13a04b"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(70, 56, 40, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#d8262b"; c.beginPath(); c.arc(70, 56, 34, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ffffff";
      c.fillRect(48, 36, 44, 7); c.fillRect(48, 52, 44, 7); c.fillRect(48, 68, 44, 7); c.fillRect(66, 28, 8, 56);
      c.textBaseline = "middle"; c.textAlign = "left";
      c.font = "bold 76px " + FONT; c.fillText("郵 局", 130, 60);
      c.font = "bold 70px " + FONT; c.fillText("POST", 470, 60);
      [["#d8262b", 0], ["#ffffff", 26], ["#2b2f6b", 52]].forEach(function (b) {
        c.fillStyle = b[0]; c.beginPath();
        c.moveTo(860 + b[1], H); c.lineTo(930 + b[1], 0); c.lineTo(952 + b[1], 0); c.lineTo(882 + b[1], H); c.fill();
      });
    });
  }
  // 郵局樓上的立面：米色磁磚、每層三扇窗、白色鐵窗
  function postFacadeTex() {
    return canvasTex(640, 330, function (c, W, H) {
      c.fillStyle = "#d9cbb0"; c.fillRect(0, 0, W, H);
      for (var f = 0; f < 3; f++) {
        var y = 74 + f * 86;
        c.fillStyle = "#c2b293"; c.fillRect(0, y + 74, W, 8);
        [30, 240, 450].forEach(function (x) {
          c.fillStyle = "#6b6f72"; c.fillRect(x, y + 8, 160, 58);
          c.fillStyle = "#86a0ae"; c.fillRect(x + 5, y + 13, 150, 48);
          c.fillStyle = "#eeeeea";
          for (var b = x + 5; b < x + 160; b += 15) c.fillRect(b, y + 8, 3, 58);
          c.fillRect(x, y + 34, 160, 3);
        });
      }
    });
  }
  // 派出所的立面：淺灰色格子框、紅色牆板、白框深色窗、窗下的冷氣
  function policeFacadeTex(cols, cross) {
    var CW = 130, RH = 90;
    return canvasTex(cols * CW, 4 * RH, function (c, W, H) {
      c.fillStyle = "#d2cfc9"; c.fillRect(0, 0, W, H);
      for (var r = 0; r < 4; r++) for (var k = 0; k < cols; k++) {
        var x = k * CW + 9, y = r * RH + 8, w = CW - 18, h = RH - 16;
        c.fillStyle = "#b4473c"; c.fillRect(x, y, w, h);
        if (cross && r >= 2 && k === 1) {
          // 二樓、三樓同一欄的木頭 X 裝飾
          c.fillStyle = "#e4d4b6"; c.fillRect(x, y, w, h);
          c.strokeStyle = "#8a5a3c"; c.lineWidth = 12;
          c.strokeRect(x + 6, y + 6, w - 12, h - 12);
          c.beginPath(); c.moveTo(x + 8, y + 8); c.lineTo(x + w - 8, y + h - 8); c.moveTo(x + w - 8, y + 8); c.lineTo(x + 8, y + h - 8); c.stroke();
          continue;
        }
        c.fillStyle = "#f2f2ee"; c.fillRect(x + 14, y + 6, w - 28, h - 30);
        c.fillStyle = "#566573"; c.fillRect(x + 19, y + 11, w - 38, h - 40);
        c.fillStyle = "#f2f2ee"; c.fillRect(x + w / 2 - 2, y + 11, 4, h - 40);
        c.fillStyle = "#e9e9e4"; c.fillRect(x + w - 48, y + h - 21, 34, 18); // 冷氣
        c.fillStyle = "#b9b9b3"; c.fillRect(x + w - 44, y + h - 17, 26, 3);
      }
    });
  }
  // 派出所的圓形徽章招牌
  function policeBadgeTex() {
    return canvasTex(256, 256, function (c) {
      [["#263f7d", 124], ["#ffffff", 104], ["#c8372d", 90], ["#263f7d", 58]].forEach(function (r) {
        c.fillStyle = r[0]; c.beginPath(); c.arc(128, 128, r[1], 0, Math.PI * 2); c.fill();
      });
      c.fillStyle = "#f2c14e";
      for (var i = 0; i < 5; i++) {
        var a = i * Math.PI * 2 / 5 - Math.PI / 2;
        c.beginPath(); c.arc(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 24, 17, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(128, 128, 12, 0, Math.PI * 2); c.fill();
    });
  }

  // 消防車：紅色車身、白色腰線、車頂的梯子和警示燈（車頭朝 +z）
  function fireTruck(x, z, parent) {
    var g = new THREE.Group();
    box(1.0, 0.85, 1.4, 0xd8262b, 0, 0.22, -0.35, g); // 後面的車廂
    box(1.0, 0.95, 0.75, 0xe2382b, 0, 0.22, 0.75, g); // 車頭
    box(0.86, 0.38, 0.04, 0x3f4f5e, 0, 0.7, 1.13, g); // 擋風玻璃
    box(1.02, 0.08, 2.17, 0xf4f4f0, 0, 0.42, 0.02, g); // 白色腰線
    box(0.5, 0.1, 0.25, 0xe2382b, -0.2, 1.17, 0.7, g); // 警示燈
    box(0.5, 0.1, 0.25, 0x2f6fe0, 0.2, 1.17, 0.7, g);
    [-0.32, 0.32].forEach(function (lx) { box(0.06, 0.08, 1.4, 0xc9ccd0, lx, 1.07, -0.35, g); }); // 梯子
    for (var r = 0; r < 5; r++) box(0.64, 0.05, 0.05, 0xc9ccd0, 0, 1.08, -0.95 + r * 0.3, g);
    [[-0.45, -0.7], [0.45, -0.7], [-0.45, 0.75], [0.45, 0.75]].forEach(function (p) { var w = wheel(0.22, p[0], 0.22, p[1], g); w.rotation.set(0, 0, Math.PI / 2); });
    g.position.set(x, 0, z);
    parent.add(g);
    return g;
  }
  // 圖書館的立面：白牆、凹進去的窗戶、窗下的黃色牆板、最上層的綠色遮雨棚
  function libraryFacadeTex() {
    return canvasTex(780, 360, function (c, W, H) {
      c.fillStyle = "#f1eee6"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#5fae6a"; c.fillRect(0, 0, W, 16); // 綠色遮雨棚
      for (var i = 0; i < W; i += 26) { c.fillStyle = "#4b9558"; c.fillRect(i, 0, 3, 16); }
      for (var f = 0; f < 4; f++) {
        var y = 22 + f * 84;
        for (var b = 0; b < 5; b++) {
          var x = 12 + b * 154;
          c.fillStyle = "#d9d5cb"; c.fillRect(x, y, 140, 76); // 凹進去的窗框
          c.fillStyle = "#8fb2c4"; c.fillRect(x + 6, y + 6, 128, 40);
          c.fillStyle = "#f1eee6"; for (var m = x + 32; m < x + 134; m += 32) c.fillRect(m, y + 6, 3, 40);
          c.fillStyle = f === 0 ? "#f1eee6" : "#e3b34c"; c.fillRect(x, y + 50, 140, 26); // 黃色牆板
        }
      }
    });
  }
  // 圖書館塔樓底下的壁畫：綠色的樹幹，樹上是一本打開的書
  function libraryMuralTex() {
    return canvasTex(160, 300, function (c) {
      c.fillStyle = "#e9e5dc"; c.fillRect(0, 0, 160, 300);
      c.strokeStyle = "#5c9c55"; c.lineWidth = 14; c.lineCap = "round";
      c.beginPath(); c.moveTo(80, 300); c.lineTo(80, 170); c.lineTo(40, 110); c.moveTo(80, 170); c.lineTo(122, 120); c.stroke();
      c.fillStyle = "#ffffff"; c.strokeStyle = "#c0553f"; c.lineWidth = 4;
      c.beginPath(); c.moveTo(18, 70); c.lineTo(78, 82); c.lineTo(78, 122); c.lineTo(18, 110); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(142, 70); c.lineTo(82, 82); c.lineTo(82, 122); c.lineTo(142, 110); c.closePath(); c.fill(); c.stroke();
    });
  }
  // 臺北市立圖書館的招牌：淡藍白底、灰字
  function librarySignTex() {
    return canvasTex(512, 200, function (c) {
      c.fillStyle = "#dfeef0"; c.fillRect(0, 0, 512, 200);
      c.strokeStyle = "#4f6670"; c.lineWidth = 7;
      for (var a = 0; a < 4; a++) { var t = a * Math.PI / 4; c.beginPath(); c.moveTo(48 - Math.cos(t) * 26, 84 - Math.sin(t) * 26); c.lineTo(48 + Math.cos(t) * 26, 84 + Math.sin(t) * 26); c.stroke(); }
      c.fillStyle = "#4f6670"; c.textBaseline = "middle"; c.textAlign = "left";
      c.font = "bold 36px " + FONT; c.fillText("臺北市立圖書館天母分館", 92, 84);
      c.font = "22px " + FONT; c.fillText("Taipei Public Library Tianmu Branch", 92, 132);
    });
  }

  var BUILD = {
    // 三玉國小：依空拍圖配置（南邊是校門，往北依序是前棟、長廊棟、中庭、操場）
    school: function (g) {
      // 前棟（紅磚色、四層樓，正面用畫的窗戶與校名）
      var face = facadeTexture();
      var side = mat(0x7a2e2e);
      var front = new THREE.Mesh(new THREE.BoxGeometry(11, 5.4, 3), [side, side, mat(0xe9e4dc), side, new THREE.MeshStandardMaterial({ map: face, roughness: LOOK.rough, metalness: 0 }), side]);
      front.position.set(0, 2.7, 7.5);
      g.add(front);
      box(11.4, 0.3, 3.4, 0xe9e4dc, 0, 5.4, 7.5, g);
      // 左前方的白色高樓
      box(3.4, 7, 4, 0xe6e8ea, -7.4, 0, 7, g);
      for (var f = 1; f < 7; f += 1.5) box(3.45, 0.5, 4.05, 0xc9ced3, -7.4, f, 7, g);
      // 校門：紅色伸縮門、兩側磚牆和花台
      box(3, 1.1, 0.4, 0xd8392b, 0, 0, 10.6, g);
      box(3.4, 1.3, 0.8, 0x7b4a35, -3.4, 0, 10.4, g);
      box(3.4, 1.3, 0.8, 0x7b4a35, 3.4, 0, 10.4, g);
      ball(0.9, 0x4f9a55, -2.2, 1.5, 9.8, g);
      ball(0.9, 0x4f9a55, 2.2, 1.5, 9.8, g);
      box(0.5, 1.6, 0.5, 0x8a8f96, 0, 0, 9.3, g);
      // 中間的長廊棟
      box(13, 3, 2.4, 0xefe7d8, 0, 0, 2, g);
      box(13.3, 0.25, 2.7, 0xffffff, 0, 3, 2, g);
      // 中庭棟（中間是藍綠色球場）
      box(8, 2.8, 1.4, 0xefe7d8, 0, 0, -1.6, g);
      box(8, 2.8, 1.4, 0xefe7d8, 0, 0, -7.4, g);
      box(1.4, 2.8, 4.4, 0xefe7d8, -3.3, 0, -4.5, g);
      box(1.4, 2.8, 4.4, 0xefe7d8, 3.3, 0, -4.5, g);
      var court = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.4), mat(0x3f9c9a));
      court.rotation.x = -Math.PI / 2; court.position.set(0, 0.08, -4.5); g.add(court);
      // 操場：紅色跑道、綠色足球場
      var trackM = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat(0xb5543f));
      trackM.rotation.x = -Math.PI / 2; trackM.scale.set(3.6, 6.2, 1); trackM.position.set(-3.3, 0.07, -15); g.add(trackM);
      var field = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 8.4), mat(0x58a85a));
      field.rotation.x = -Math.PI / 2; field.position.set(-3.3, 0.09, -15); g.add(field);
      // 操場右邊的白色屋頂
      for (var r = 0; r < 3; r++) {
        box(5, 1.6, 2.6, 0xf2f2f0, 4.2, 0, -19 + r * 2.9, g);
        gable(1.5, 5.2, 0xffffff, 1.6, g, 4.2, -19 + r * 2.9).scale.set(1, 0.4, 1);
      }
      for (var tz = -10; tz <= 4; tz += 3.5) { tree(-7.8, tz, 0.8, g); tree(7.8, tz, 0.8, g); }
    },
    // 三玉宮：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：橘紅瓦屋頂＋屋脊上彩色的龍和剪黏、左右兩座多層的鐘鼓樓、紅柱、黑底金字的「三玉宮」匾、
    // 金色香爐、前面灰藍色的石欄杆、黃色旗子
    temple: function (g) {
      var RED = 0xc23a2e, TILE = 0xd8643c, GOLD = 0xe8b83a, GREEN = 0x2f9a7a, BLUE = 0x3a86c8, STONE = 0x9aa5b1;
      box(7.4, 0.4, 5.8, 0xcfc8bc, 0, 0, -0.2, g); // 石台
      // 正殿
      box(4.6, 2.1, 2.8, RED, 0, 0.4, -0.8, g);
      box(4.4, 1.5, 0.1, 0x7a2a22, 0, 0.5, 0.62, g); // 門
      // 正殿屋頂：橘紅瓦的四坡屋頂，四個角往上翹
      hipRoof(5.6, 3.8, 1.2, TILE, 2.5, g, 0, -0.8);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (c) {
        var tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.8, 6), mat(TILE));
        tip.position.set(c[0] * 2.75, 2.75, -0.8 + c[1] * 1.8);
        tip.rotation.z = c[0] * -0.75; tip.rotation.x = c[1] * 0.75;
        g.add(tip);
      });
      // 屋脊：金色脊＋彩色剪黏＋兩條龍（彎彎的綠色身體）＋中間的寶塔
      box(3.4, 0.2, 0.3, GOLD, 0, 3.45, -0.8, g);
      for (var i = -3; i <= 3; i++) ball(0.16, [GREEN, BLUE, GOLD, 0xe2553a][(i + 8) % 4], i * 0.5, 3.8, -0.8, g);
      [-1, 1].forEach(function (sx) {
        var dragon = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.13, 8, 16, Math.PI * 1.2), mat(GREEN));
        dragon.position.set(sx * 1.25, 3.85, -0.8); dragon.rotation.z = sx > 0 ? 0.3 : Math.PI - 1.2 + 0.3; g.add(dragon);
        ball(0.2, GOLD, sx * 1.85, 4.0, -0.8, g); // 龍頭
      });
      cyl(0.08, 0.3, 0.7, GOLD, 0, 3.6, -0.8, g, 8);
      ball(0.18, 0xe2553a, 0, 4.4, -0.8, g);
      // 前殿（三川門）：紅柱、小屋頂、黑底金字匾額
      [-1.7, -0.6, 0.6, 1.7].forEach(function (x) { cyl(0.16, 0.16, 2.0, Math.abs(x) < 1 ? 0x6e7680 : RED, x, 0.4, 1.3, g, 10); }); // 中間兩根是石雕龍柱
      hipRoof(4.8, 2.0, 0.6, TILE, 2.4, g, 0, 1.2);
      box(2.6, 0.16, 0.16, GOLD, 0, 2.86, 1.2, g);
      var plaque = signMesh("三玉宮", 1.9, 0.5, { bg: "#1e1a18", fg: "#f2c14e" });
      plaque.position.set(0, 2.05, 1.95); g.add(plaque);
      ball(0.22, 0xe2382b, -1.15, 2.0, 1.9, g); // 紅燈籠
      ball(0.22, 0xe2382b, 1.15, 2.0, 1.9, g);
      // 左右鐘鼓樓：灰色塔身＋三層綠金色屋頂
      [-1, 1].forEach(function (sx) {
        var x = sx * 3.0;
        box(1.4, 3.0, 1.4, 0xb7b0a6, x, 0.4, -0.6, g);
        box(1.0, 0.5, 0.1, RED, x, 1.4, 0.12, g);
        for (var t = 0; t < 3; t++) {
          var y = 3.4 + t * 0.85, r = 1.25 - t * 0.25;
          pyramid(r, 0.55, t % 2 ? GOLD : GREEN, y, g, x, -0.6);
          box(r * 1.15, 0.3, r * 1.15, RED, x, y - 0.3, -0.6, g);
        }
        ball(0.2, GOLD, x, 6.15, -0.6, g);
      });
      // 金色香爐
      cyl(0.45, 0.35, 0.55, GOLD, 0, 0.4, 2.0, g, 10);
      cyl(0.12, 0.25, 0.5, GOLD, 0, 0.95, 2.0, g, 8);
      // 灰藍色石欄杆（中間留出入口）＋黃色旗子
      [-1, 1].forEach(function (sx) {
        box(2.5, 0.65, 0.22, STONE, sx * 2.35, 0.4, 2.65, g);
        for (var q = 0; q < 4; q++) box(0.26, 0.85, 0.26, 0xb9c1ca, sx * (1.2 + q * 0.75), 0.4, 2.65, g);
        cyl(0.04, 0.04, 2.0, 0x8a6142, sx * 1.4, 0.4, 2.9, g, 6);
        box(0.05, 0.75, 0.5, 0xf2c94c, sx * 1.4, 1.6, 3.15, g);
      });
    },
    // 臺灣銀行天母分行：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：粉紅色石材的四層大樓、深色橫向窗帶、右後方較高的塔樓（上面有圓形行徽）、
    // 轉角的直立招牌（白底紅字「臺灣銀行」）、門口低矮的雨遮、綠色樹籬
    bank: function (g) {
      var PINK = 0xe2bfb2, PINK2 = 0xd3aa9c, WIN = 0x4a3c36;
      box(6.6, 0.3, 4.8, 0xc9b8ae, 0, 0, 0, g); // 人行道與台階
      box(6.0, 4.4, 3.6, PINK, 0, 0.3, -0.3, g); // 主樓
      for (var f = 0; f < 3; f++) {
        var y = 1.75 + f * 0.95;
        box(5.6, 0.5, 0.1, WIN, 0, y, 1.52, g); // 正面窗帶
        box(0.1, 0.5, 3.0, WIN, 3.02, y, -0.3, g); // 側面窗帶
        box(0.1, 0.5, 3.0, WIN, -3.02, y, -0.3, g);
      }
      box(6.2, 0.25, 3.8, PINK2, 0, 4.7, -0.3, g); // 屋頂邊
      // 右後方的塔樓＋圓形行徽
      box(1.7, 6.0, 1.7, PINK, 2.0, 0.3, -1.0, g);
      for (var r = 0; r < 2; r++) for (var c = 0; c < 3; c++) box(0.3, 0.32, 0.06, WIN, 1.5 + c * 0.5, 5.2 + r * 0.5, -0.12, g);
      cyl(0.42, 0.42, 0.08, 0xb98a7c, 2.0, 0, 0, g, 20).position.set(2.0, 4.3, -0.13);
      g.children[g.children.length - 1].rotation.x = Math.PI / 2;
      // 一樓：門口雨遮、深色大門、刻字
      box(3.4, 0.35, 1.2, PINK2, -0.6, 1.5, 1.9, g);
      box(0.3, 1.2, 0.3, PINK2, -2.1, 0.3, 2.3, g);
      box(0.3, 1.2, 0.3, PINK2, 0.9, 0.3, 2.3, g);
      box(2.6, 1.1, 0.1, WIN, -0.6, 0.3, 1.52, g);
      var carved = signMesh("臺灣銀行", 1.8, 0.28, { bg: "#d3aa9c", fg: "#8a5a4c" });
      carved.position.set(-0.6, 1.68, 2.51); g.add(carved);
      // 轉角的直立招牌：白底紅字
      box(0.2, 2.6, 0.2, 0xdedede, -3.0, 0.3, 2.1, g);
      var vsign = signMesh("臺灣銀行", 0.62, 2.1, { bg: "#ffffff", fg: "#c0392b", vertical: true });
      vsign.position.set(-3.0, 2.0, 2.22); g.add(vsign);
      // 提款機（「找找看」要找的東西）
      box(0.8, 1.4, 0.5, 0x8c9aa6, 2.3, 0.3, 1.75, g);
      box(0.55, 0.38, 0.05, 0x9fd3ef, 2.3, 1.15, 2.02, g);
      // 綠色樹籬和小樹
      box(1.6, 0.5, 0.6, 0x4f9a55, 1.2, 0.3, 2.9, g);
      box(1.4, 0.5, 0.6, 0x4f9a55, -1.9, 0.3, 2.9, g);
      tree(3.0, 2.4, 0.6, g);
    },
    // 天母郵局（中山北路七段 130 號）：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：米色老公寓的一樓、綠色「郵局 POST」長招牌（左邊紅色郵徽、右邊紅白藍斜條）、
    // 深褐色磁磚的騎樓柱子、玻璃門和提款機、門口一綠一紅兩個郵筒、樓上的白色鐵窗和冷氣、行道樹和機車
    post: function (g) {
      var BEIGE = 0xd9cbb0, PILLAR = 0x6e3b33;
      box(7.6, 0.2, 5.4, 0xc9c6bf, 0, 0, 0.2, g); // 騎樓和人行道
      // 一樓店面（往內縮，前面是騎樓）
      box(6.2, 1.3, 2.4, 0xe9e6df, 0, 0.2, -1.2, g);
      box(3.4, 1.05, 0.06, 0x9fc6de, 0.6, 0.2, 0.02, g); // 玻璃門窗
      box(0.06, 1.05, 0.08, 0xd9d9d9, 0.6, 0.2, 0.06, g);
      box(0.75, 1.1, 0.25, 0xd9dcdf, -1.75, 0.2, 0.1, g); // 提款機
      box(0.75, 0.18, 0.27, 0x13a04b, -1.75, 1.12, 0.1, g);
      box(0.45, 0.3, 0.04, 0x2f4858, -1.75, 0.72, 0.24, g);
      // 樓上（伸出來蓋住騎樓）
      var side = mat(BEIGE);
      faceBox(6.4, 3.3, 3.4, [side, side, mat(0xcfc3aa), mat(0xe4ddd0), texMat(postFacadeTex()), side], 0, 1.5, -0.6, g);
      box(6.5, 0.22, 3.5, 0xc2b293, 0, 4.8, -0.6, g); // 女兒牆
      box(1.3, 0.6, 1.0, 0xcfc3aa, -1.8, 5.0, -1.2, g); // 樓梯間
      cyl(0.32, 0.32, 0.5, 0x8fa3b0, 1.6, 5.0, -1.4, g, 12); // 水塔
      [[-2.2, 2.35], [1.0, 3.2], [2.3, 4.05]].forEach(function (p) { box(0.5, 0.3, 0.25, 0xeeeeea, p[0], p[1], 1.25, g); });
      // 騎樓柱子
      [-2.95, 0, 2.95].forEach(function (x) { box(0.42, 1.5, 0.42, PILLAR, x, 0.2, 0.85, g); });
      // 綠色長招牌
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.7), texMat(postSignTex()));
      sign.position.set(0, 2.05, 1.12); g.add(sign);
      box(6.4, 0.06, 0.12, 0xf2f2ee, 0, 2.4, 1.08, g);
      // 門口的郵筒（「找找看」要找的東西）
      mailbox(0x2e9a4f, 0.55, 2.4, g);
      mailbox(0xd8392b, 1.4, 2.4, g);
      // 機車和行道樹
      scooter(0x3b4a6b, -2.3, 2.2, 0, g);
      scooter(0xe9e6df, -1.4, 2.2, 0.1, g);
      banyan(-3.7, 2.5, 0.85, g);
      banyan(4.1, 2.5, 0.85, g);
    },
    // 天母派出所（中山北路七段，路口轉角）：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：五層樓、淺灰色格子框配紅色牆板、二樓和三樓同一欄的木頭 X 裝飾、門口上方的紅色招牌、圓形警察徽章招牌、
    // 門口上方的金色老鷹警徽、藍框玻璃門和台階、門口停著警車和警用機車、灰色矮牆、旁邊的大榕樹
    police: function (g) {
      var Z = -0.9; // 房子往後退一點，前面才停得下警車
      // 一樓：灰色石材
      box(5.0, 1.4, 3.8, 0xb9b6b0, 0, 0, Z, g);
      box(1.5, 1.0, 0.06, 0x3a4650, 0.7, 0.2, Z + 1.92, g); // 玻璃門
      box(0.18, 1.3, 0.12, 0x2f5fa8, -0.15, 0, Z + 1.94, g); // 藍色門框
      box(0.18, 1.3, 0.12, 0x2f5fa8, 1.55, 0, Z + 1.94, g);
      box(1.9, 0.18, 0.35, 0x4a3a32, 0.7, 1.22, Z + 2.0, g); // 門上的深色雨遮
      var psign = signMesh("天母派出所", 1.7, 0.26, { bg: "#c8372d", fg: "#ffffff" }); // 門口上方的紅色招牌
      psign.position.set(0.7, 1.12, Z + 2.18); g.add(psign);
      box(2.0, 0.1, 0.5, 0xc9c6bf, 0.7, 0, Z + 2.15, g); // 台階
      box(2.0, 0.1, 0.3, 0xc9c6bf, 0.7, 0.1, Z + 2.05, g);
      box(1.2, 0.8, 0.06, 0x8a97a3, -1.6, 0.4, Z + 1.92, g); // 左邊窗戶
      // 二樓到五樓：灰框紅牆
      var front = texMat(policeFacadeTex(4, true)), sideT = texMat(policeFacadeTex(3, false));
      faceBox(5.2, 3.6, 4.0, [sideT, sideT, mat(0xc9c6c0), mat(0xc9c6c0), front, sideT], 0, 1.4, Z, g);
      box(5.3, 0.2, 4.1, 0xc9c6c0, 0, 5.0, Z, g); // 女兒牆
      box(1.4, 0.7, 1.2, 0xd2cfc9, -1.2, 5.2, Z - 0.6, g); // 樓梯間
      cyl(0.03, 0.03, 1.4, 0x777777, 1.6, 5.2, Z - 0.8, g, 5); // 天線
      box(0.7, 0.04, 0.04, 0x777777, 1.6, 6.2, Z - 0.8, g);
      // 金色老鷹警徽
      ball(0.16, 0xe8b83a, 0.7, 1.62, Z + 2.04, g);
      [-1, 1].forEach(function (sx) {
        var wing = box(0.42, 0.14, 0.05, 0xe8b83a, 0.7 + sx * 0.28, 1.58, Z + 2.03, g);
        wing.rotation.z = sx * 0.35;
      });
      // 圓形徽章招牌（掛在右邊轉角）
      var badge = new THREE.Mesh(new THREE.CircleGeometry(0.45, 28), texMat(policeBadgeTex()));
      badge.position.set(2.1, 2.0, Z + 2.12); g.add(badge);
      box(0.1, 0.5, 0.08, 0x666666, 2.1, 2.0, Z + 2.04, g);
      // 灰色矮牆、警車、警用機車、大榕樹
      box(2.0, 0.55, 0.18, 0xa9a8a3, -1.6, 0, Z + 2.35, g);
      patrolCar(-1.4, 2.0, 0, g);
      scooter(0xf4f6f8, 2.0, 1.6, 0, g);
      banyan(3.7, -1.6, 1.15, g);
    },
    // 消防局天母分隊（中山北路七段 194 號，在派出所隔壁）：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：三層樓、一樓是停消防車的大車庫（中間一根柱子）、二樓紅磚牆配白框和陽台欄杆、
    // 三樓白色橫條小窗、屋頂上的鐵皮棚架、左邊的戶外鐵梯和小門、門口停著紅色消防車、右邊的消防栓和榕樹
    fire: function (g) {
      var Z = -0.8, WHITE = 0xf1efe9, BRICK = 0xc0553f;
      box(7.0, 0.15, 5.6, 0xc9c6bf, 0, 0, 0.1, g); // 門口的空地
      // 一樓：左邊辦公室，右邊是車庫
      box(6.0, 1.6, 3.8, WHITE, 0, 0, Z, g);
      box(4.2, 1.35, 0.1, 0x45474a, 0.8, 0.1, Z + 1.92, g); // 車庫開口（裡面暗暗的）
      box(0.3, 1.5, 0.3, WHITE, 0.8, 0, Z + 1.9, g); // 中間的柱子
      box(0.7, 1.0, 0.06, 0x8fb2c4, -2.4, 0.1, Z + 1.92, g); // 辦公室的玻璃門
      ball(0.14, 0xe8b83a, -2.4, 1.38, Z + 1.98, g); // 門上的金色徽章
      fireTruck(-0.3, 0.3, g); // 停在車庫裡和門口的消防車
      fireTruck(1.9, 1.4, g);
      // 二樓：白色樓板、紅磚牆、中間的窗戶、陽台欄杆
      box(6.3, 0.3, 4.3, WHITE, 0, 1.6, Z + 0.15, g);
      box(5.6, 1.1, 3.6, BRICK, 0, 1.9, Z - 0.1, g);
      box(1.5, 0.75, 0.06, 0x9fbf9f, 0, 2.05, Z + 1.72, g);
      box(1.6, 0.12, 0.1, 0x5fae6a, 0, 2.85, Z + 1.8, g); // 窗上的小遮雨棚
      box(6.1, 0.06, 0.06, 0x6a6a6a, 0, 2.45, Z + 2.25, g); // 欄杆扶手
      for (var p = -3; p <= 3; p += 0.5) box(0.04, 0.5, 0.04, 0x6a6a6a, p, 1.95, Z + 2.25, g);
      box(0.6, 0.38, 0.25, 0xeeeeea, 1.8, 1.95, Z + 1.85, g); // 冷氣
      // 三樓：白色橫條、小窗
      box(6.1, 0.95, 3.9, WHITE, 0, 3.0, Z, g);
      for (var w = -2.4; w <= 2.4; w += 1.2) box(0.8, 0.2, 0.06, 0x5a6670, w, 3.55, Z + 1.96, g);
      // 屋頂的鐵皮棚架
      [-2.8, 2.8].forEach(function (x) { [-1.6, 1.4].forEach(function (zz) { box(0.08, 0.6, 0.08, 0x8c949c, x, 3.95, Z + zz, g); }); });
      var roof = box(6.2, 0.08, 3.6, 0x9aa3ab, 0, 4.55, Z - 0.1, g);
      roof.rotation.x = -0.08;
      // 左邊的戶外鐵梯
      var stair = box(0.5, 0.08, 2.8, 0x8c949c, -3.3, 0, Z + 0.3, g);
      stair.position.y = 0.85; stair.rotation.x = 0.6;
      box(0.04, 0.5, 2.8, 0x6a6a6a, -3.55, 0.95, Z + 0.3, g).rotation.x = 0.6;
      // 右邊：矮牆、紅色消防栓、交通錐、大榕樹
      box(1.4, 0.6, 0.15, 0xa9a8a3, 3.6, 0, Z + 1.9, g);
      cyl(0.13, 0.13, 0.45, 0xd8262b, 3.3, 0, 1.6, g, 10);
      ball(0.13, 0xd8262b, 3.3, 0.47, 1.6, g);
      cyl(0.02, 0.14, 0.4, 0xf08a24, 3.8, 0, 1.8, g, 8);
      banyan(4.3, -0.4, 1.1, g);
    },
    // 臺北市立圖書館天母分館（中山北路七段 154 巷）：照實景照片（2026-11 使用者提供）。
    // 認得出來的特徵：長長的四層白色大樓、窗戶下面的黃色牆板、最上層的綠色遮雨棚、
    // 左邊高高的切角塔樓（直寫灰色大字「天母愛閱讀」，底下畫著樹和書的壁畫）、底下灰色石頭砌的擋土牆和藍色鐵捲門、
    // 樹籬前面淡藍白色的館名招牌、門口的小樹
    library: function (g) {
      var Z = -0.6, WHITE = 0xf1eee6;
      box(8.6, 0.15, 5.4, 0xc9c6bf, 0.2, 0, 0.2, g); // 人行道
      // 石頭擋土牆（底座）
      box(8.0, 0.8, 3.8, 0x7d8082, 0.3, 0, Z, g);
      box(1.1, 0.65, 0.06, 0x3f78b5, 2.8, 0.05, Z + 1.92, g); // 藍色鐵捲門
      for (var r = 0; r < 7; r++) box(1.0, 0.03, 0.03, 0x335f8f, 2.8, 0.12 + r * 0.09, Z + 1.96, g);
      // 大樓：四層，正面貼圖
      var side = mat(WHITE);
      faceBox(7.0, 3.6, 3.4, [side, side, mat(0xdedad0), side, texMat(libraryFacadeTex()), side], 0.8, 0.8, Z - 0.1, g);
      box(7.1, 0.12, 0.5, 0x5fae6a, 0.8, 4.25, Z + 1.75, g); // 綠色遮雨棚
      [[-0.8, 2.6], [2.6, 1.75]].forEach(function (p) { box(0.5, 0.32, 0.22, 0xeeeeea, p[0], p[1], Z + 1.75, g); }); // 冷氣
      // 左邊的切角塔樓＋壁畫
      var tower = cyl(1.0, 1.0, 5.8, 0xe4e0d6, -3.3, 0.8, Z + 0.4, g, 8);
      tower.rotation.y = Math.PI / 8; tower.scale.x = 1.15;
      box(2.1, 0.15, 1.9, 0xd2cdc2, -3.3, 6.6, Z + 0.4, g);
      var mural = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.6), texMat(libraryMuralTex()));
      mural.position.set(-3.3, 1.8, Z + 0.4 + 0.935); g.add(mural);
      var towerText = signMesh("天母愛閱讀", 0.8, 3.4, { bg: "#e4e0d6", fg: "#6c6a64", vertical: true }); // 塔樓上的灰色大字
      towerText.position.set(-3.3, 4.75, Z + 0.4 + 0.95); towerText.material.polygonOffset = true; towerText.material.polygonOffsetFactor = -2; towerText.material.polygonOffsetUnits = -2; // 貼在塔樓平面上，避免和牆面搶深度被吃掉
      g.add(towerText);
      // 樹籬、館名招牌、門口的小樹
      [[-1.6, 1.3], [0.2, 1.5], [1.9, 1.3]].forEach(function (p) { box(p[1] + 0.3, 0.7, 0.8, 0x4f9a55, p[0], 0.15, 1.75, g); });
      var lsign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.9), texMat(librarySignTex()));
      lsign.position.set(0.1, 1.05, 2.2); g.add(lsign);
      box(2.4, 1.0, 0.06, 0xb9c6c9, 0.1, 0.55, 2.16, g);
      box(8.0, 0.4, 0.25, 0x9a9c9c, 0.3, 0.15, 2.5, g); // 人行道邊的矮牆
      banyan(-4.6, 2.2, 0.6, g);
    },
    river: function (g) {
      // 溪邊的木頭觀景台
      box(3, 0.3, 2.2, 0xa9784f, 0, 0.3, 0, g);
      for (var a = -1; a <= 1; a += 2) for (var b = -1; b <= 1; b += 2) cyl(0.1, 0.1, 0.6, 0x8a6142, a * 1.3, 0, b * 0.9, g, 6);
      box(3, 0.6, 0.1, 0x8a6142, 0, 0.6, -1.05, g);
      ball(0.45, 0x9a9a92, 1.9, 0.2, 0.8, g);
      ball(0.35, 0xa8a69c, -1.9, 0.15, 1.0, g);
    },
    // 東和公園（湯姆森林冒險遊戲場；原本放在天和公園的遊樂場，2026-12-16 搬到東和）：
    // 認得出來的特徵：木屑鋪的遊戲場、深色木頭的高架平台（八角形涼亭屋頂、紅色牆板、爬梯）、
    // 從平台上溜下來的不鏽鋼螺旋管溜滑梯（黃色接頭）、灰色拱架吊著的紅色攀爬網、藍色鞦韆、木樁跳樁、
    // 紅褐色欄杆的小木橋、石頭柱子的長涼亭和木頭長椅、大樹
    park: function (g) {
      var WOOD = 0x6b4a32, STEEL = 0xc9ced3;
      // 木屑地面和水泥路緣
      var chips = cyl(3.6, 3.6, 0.08, 0xa0704a, 0, 0.02, 0, g, 36);
      chips.scale.z = 0.8;
      var curb = cyl(3.75, 3.75, 0.06, 0xd9d5cb, 0, 0.0, 0, g, 36);
      curb.scale.z = 0.8;
      // 遊戲塔：四根木柱、平台、木板牆、斜屋頂、紅色牆板、爬梯
      var TX = 0.3, TZ = -0.4;
      [[-0.55, -0.55], [-0.55, 0.55], [0.55, -0.55], [0.55, 0.55]].forEach(function (c) { box(0.14, 2.7, 0.14, WOOD, TX + c[0], 0, TZ + c[1], g); });
      box(1.2, 0.12, 1.2, WOOD, TX, 1.15, TZ, g);
      box(1.2, 0.75, 0.08, 0x7a5638, TX, 1.3, TZ - 0.58, g);
      box(0.08, 0.75, 1.2, 0x7a5638, TX - 0.58, 1.3, TZ, g);
      for (var sl = -0.45; sl <= 0.45; sl += 0.18) box(0.06, 0.7, 0.04, 0x7a5638, TX + sl, 1.3, TZ + 0.58, g); // 前面的欄杆
      var troof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 8), mat(0x55595d)); // 八角涼亭的屋頂
      troof.position.set(TX, 3.1, TZ); g.add(troof);
      box(0.9, 0.55, 0.06, 0xd8392b, TX - 0.2, 1.95, TZ - 0.62, g); // 紅色牆板
      for (var st = 0; st < 4; st++) box(0.7, 0.06, 0.25, WOOD, TX - 0.1, 0.25 + st * 0.28, TZ + 0.75 + (3 - st) * 0.2, g); // 爬梯
      // 不鏽鋼滑梯：從塔上往右前方溜下來，上段是管子
      function along(mesh, S, E) {
        var dx = E[0] - S[0], dy = E[1] - S[1], dz = E[2] - S[2], h = Math.hypot(dx, dz);
        mesh.position.set((S[0] + E[0]) / 2, (S[1] + E[1]) / 2, (S[2] + E[2]) / 2);
        mesh.rotation.order = "YXZ";
        mesh.rotation.y = Math.atan2(dx, dz);
        mesh.rotation.x = Math.atan2(-dy, h);
        g.add(mesh);
        return Math.hypot(h, dy);
      }
      var S = [TX + 0.6, 1.75, TZ + 0.2], M = [TX + 1.3, 1.2, TZ + 0.9], E = [TX + 2.6, 0.25, TZ + 2.4];
      var tubeGeo = new THREE.CylinderGeometry(0.3, 0.3, 1, 14, 1, true); tubeGeo.rotateX(Math.PI / 2);
      var tube = new THREE.Mesh(tubeGeo, new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide }));
      tube.scale.z = along(tube, S, M);
      var chute = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 1), new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.35, metalness: 0.4 }));
      chute.scale.z = along(chute, M, E);
      [-0.3, 0.3].forEach(function (off) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 1), mat(STEEL));
        var c = Math.cos(chute.rotation.y), sn = Math.sin(chute.rotation.y);
        rail.scale.z = along(rail, [M[0] + off * c, M[1] + 0.1, M[2] - off * sn], [E[0] + off * c, E[1] + 0.1, E[2] - off * sn]);
      });
      var endPad = box(0.6, 0.05, 0.6, STEEL, E[0] + 0.25, 0.22, E[2] + 0.3, g);
      endPad.rotation.y = chute.rotation.y;
      box(0.6, 0.06, 0.06, 0xd8392b, E[0] + 0.35, 0.2, E[2] + 0.55, g).rotation.y = chute.rotation.y; // 滑梯尾端的紅線
      // 攀爬網：灰色拱架＋紅色繩網
      var arch = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 8, 24, Math.PI), mat(0xa0a6ad));
      arch.position.set(-2.0, 0, -0.2); arch.rotation.y = 0.5; g.add(arch);
      var net = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb0484a, wireframe: true }));
      net.position.set(-2.0, 0.05, -0.2); net.scale.y = 0.85; g.add(net);
      // 長涼亭：深色平屋頂、淺色屋簷、石頭柱子、木頭長椅
      var PX = 1.0, PZ = -3.3;
      [-2.2, 0, 2.2].forEach(function (x) {
        [-0.6, 0.6].forEach(function (z) {
          box(0.32, 1.7, 0.32, 0x9b9690, PX + x, 0, PZ + z, g);
          for (var k = 0; k < 4; k++) box(0.34, 0.04, 0.34, 0x7d7873, PX + x, 0.3 + k * 0.4, PZ + z, g);
        });
      });
      box(5.4, 0.1, 1.9, 0xe9e4da, PX, 1.7, PZ, g);
      box(5.6, 0.14, 2.1, 0x5a4636, PX, 1.8, PZ, g);
      box(0.25, 0.35, 0.04, 0xc0392b, PX + 2.2, 1.0, PZ + 0.78, g); // 柱子上的小紅牌
      [-1.1, 1.1].forEach(function (x) {
        box(1.2, 0.08, 0.4, 0x5a3e2a, PX + x, 0.4, PZ - 0.1, g);
        box(1.2, 0.4, 0.06, 0x5a3e2a, PX + x, 0.48, PZ - 0.3, g);
        box(0.06, 0.4, 0.35, 0x333333, PX + x - 0.5, 0, PZ - 0.1, g);
        box(0.06, 0.4, 0.35, 0x333333, PX + x + 0.5, 0, PZ - 0.1, g);
      });
      // 矮樹叢和大樹
      box(2.0, 0.55, 0.6, 0x4f9a55, -2.4, 0, 2.1, g);
      banyan(-3.9, -2.6, 1.0, g);
      banyan(4.4, 1.6, 0.9, g);
      // 滑梯管子上的黃色接頭
      [0.35, 0.8].forEach(function (t) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.05, 6, 14), mat(0xf2c230));
        ring.position.set(S[0] + (M[0] - S[0]) * t, S[1] + (M[1] - S[1]) * t, S[2] + (M[2] - S[2]) * t);
        ring.rotation.y = Math.atan2(M[0] - S[0], M[2] - S[2]);
        g.add(ring);
      });
      // 藍色鞦韆（兩個座位）
      var SW = new THREE.Group(); SW.position.set(4.3, 0, -0.9); SW.rotation.y = Math.PI / 2; g.add(SW);
      [-0.9, 0.9].forEach(function (x) { box(0.1, 1.9, 0.1, 0x7a8087, x, 0, 0, SW); });
      box(2.0, 0.1, 0.1, 0x7a8087, 0, 1.85, 0, SW);
      [-0.4, 0.4].forEach(function (x) { box(0.03, 1.4, 0.03, 0x555a60, x, 0.45, 0, SW); box(0.4, 0.06, 0.22, 0x3a86c8, x, 0.4, 0, SW); });
      // 木樁跳樁
      [[-1.2, 1.7, 0.3], [-0.75, 2.1, 0.45], [-0.2, 2.4, 0.35], [0.4, 2.7, 0.5]].forEach(function (c) { cyl(0.2, 0.22, c[2], 0x8a6142, c[0], 0, c[1], g, 8); });
      // 紅褐色欄杆的小木橋
      box(1.8, 0.1, 0.8, 0x8a6142, -3.4, 0.25, 2.7, g);
      [-0.4, 0.4].forEach(function (z) { box(1.8, 0.3, 0.05, 0xa0452f, -3.4, 0.35, 2.7 + z, g); });
    },
    // 天和公園：池塘、紅色涼亭、古蹟「番井沸泉」（石砌的泉井和石碑）、大樹、樹上的臺灣藍鵲
    pond: function (g) {
      // 池塘：石頭圍邊、藍色水面
      var rim = cyl(3.1, 3.1, 0.14, 0xb9b3a8, 0, 0, 0.2, g, 32); rim.scale.z = 0.78;
      var water = cyl(2.85, 2.85, 0.12, 0x6fb7dc, 0, 0.04, 0.2, g, 32); water.scale.z = 0.78;
      ball(0.25, 0x9a9a92, 1.6, 0.1, 1.3, g); ball(0.18, 0xa8a69c, -1.8, 0.1, 0.9, g);
      // 紅色涼亭：四根紅柱、深色瓦的四坡屋頂、石頭地台
      var PX = -0.6, PZ = -3.0;
      box(3.0, 0.2, 3.0, 0xcfc8bc, PX, 0, PZ, g);
      [-1.2, 1.2].forEach(function (x) { [-1.2, 1.2].forEach(function (z) { box(0.22, 2.0, 0.22, 0xc23a2e, PX + x, 0.2, PZ + z, g); }); });
      box(3.0, 0.14, 3.0, 0xa83226, PX, 2.1, PZ, g);
      hipRoof(3.8, 3.8, 1.0, 0x4a4f55, 2.25, g, PX, PZ);
      cyl(0.04, 0.04, 0.5, 0xe8b83a, PX, 3.25, PZ, g, 6);
      box(1.4, 0.08, 0.4, 0x5a3e2a, PX, 0.5, PZ - 0.9, g); // 涼亭裡的長椅
      // 古蹟「番井沸泉」：石砌的圓形泉井、旁邊的石碑
      var wx = 3.0, wz = -1.6;
      cyl(0.75, 0.85, 0.55, 0x9b9690, wx, 0, wz, g, 14);
      cyl(0.55, 0.55, 0.06, 0x6fb7dc, wx, 0.52, wz, g, 14);
      for (var k = 0; k < 5; k++) box(0.34, 0.06, 0.2, 0x7d7873, wx + Math.cos(k * 1.26) * 0.8, 0.28, wz + Math.sin(k * 1.26) * 0.8, g).rotation.y = -k * 1.26;
      box(0.9, 1.1, 0.14, 0x7d7873, wx - 1.5, 0, wz - 0.2, g); // 石碑
      box(0.6, 0.5, 0.03, 0xe9e4da, wx - 1.5, 0.35, wz - 0.1, g); // 碑上的說明牌
      // 大樹，樹上停著一隻臺灣藍鵲（藍身體、黑頭、白肚子、長長的尾巴）
      banyan(-3.8, 1.2, 1.15, g);
      var tree2 = banyan(4.0, 2.6, 1.0, g);
      var bird = new THREE.Group(); bird.position.set(-3.1, 3.15, 1.2); g.add(bird);
      ball(0.2, 0x2f6fd0, 0, 0, 0, bird); ball(0.13, 0x1b1b1f, 0.17, 0.1, 0, bird); ball(0.1, 0xf4f1ea, 0.04, -0.12, 0, bird);
      box(0.7, 0.04, 0.12, 0x3a86e8, -0.55, 0.0, 0, bird).position.y = -0.02;
      box(0.1, 0.04, 0.04, 0xd8392b, 0.32, 0.08, 0, bird);
      box(1.8, 0.5, 0.6, 0x4f9a55, -2.6, 0, 3.4, g);
    }
  };

  /* ---------- 站牌 ---------- */
  var signs = [];
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function drawSign(k) { paintSign(signs[k], ST[k].name, stationStatus(k)); }
  function paintSign(sg, name, st) {
    var c = sg.ctx, H = 220;
    // 名字長的站牌加寬（最寬 1200），字就不用縮小
    var need = Math.round(60 * 1.3 + zyMeasure(c, name, 60) + 90), Wn = Math.max(640, Math.min(1200, need));
    if (c.canvas.width !== Wn) {
      c.canvas.width = Wn;
      sg.tex.dispose(); // 換尺寸要換新的貼圖
      sg.tex = new THREE.CanvasTexture(c.canvas); sg.tex.encoding = THREE.sRGBEncoding;
      sg.sprite.material.map = sg.tex; sg.sprite.material.needsUpdate = true;
    }
    var W = c.canvas.width;
    c.clearRect(0, 0, W, H);
    var bg = { locked: "#ece6dc", next: "#ffe58a", here: "#ffd2b8", done: "#cfeeda" }[st];
    var bd = { locked: "#b6ab9c", next: "#e8a33a", here: "#e8704a", done: "#3f9b5f" }[st];
    roundRect(c, 8, 8, W - 16, 168, 36);
    c.fillStyle = bg; c.fill();
    c.lineWidth = 10; c.strokeStyle = bd; c.stroke();
    c.beginPath(); c.moveTo(W / 2 - 22, 174); c.lineTo(W / 2, 210); c.lineTo(W / 2 + 22, 174); c.closePath();
    c.fillStyle = bd; c.fill();
    var fs = 60;
    while (fs > 26 && fs * 1.3 + zyMeasure(c, name, fs) > W - 70) fs -= 3;
    var wName = zyMeasure(c, name, fs), wAll = fs * 1.3 + wName, x0 = (W - wAll) / 2;
    var img = st === "done" ? checkImg : sg.icon;
    if (img && img.complete && img.naturalWidth) c.drawImage(img, x0, 94 - fs * 0.6, fs * 1.15, fs * 1.15);
    zyDraw(c, name, x0 + fs * 1.3, 94, fs);
    sg.tex.needsUpdate = true;
  }

  var buildings = []; // 對應 ST（這次要停的站）
  var allB = [];      // 對應 ALL（地圖上所有地點的建築）
  var extraSigns = []; // 沒被選進這次踏查的地點：只在全圖看得到的灰色站牌
  var checkImg = svgImg(ART.check());
  checkImg.onload = function () { signs.forEach(function (_, k) { drawSign(k); }); };
  // 所有地點都照原本順序蓋（場景裝飾用固定亂數，順序不能變），只有在 ST 裡的才能點、才會停
  ALL.forEach(function (stn, j) {
    var k = ST.indexOf(stn), chosen = k >= 0;
    var g = new THREE.Group();
    g.position.set(stn.pos[0], 0, stn.pos[1]);
    var near = pts[stn.at];
    g.rotation.y = stn.rot != null ? stn.rot : Math.atan2(near.x - stn.pos[0], near.z - stn.pos[1]);
    if (!stn.noBuilding && BUILD[stn.kind]) { BUILD[stn.kind](g); if (stn.kind !== "school") g.scale.setScalar(stn.scale || 1.15); }
    scene.add(g);
    allB[j] = g;
    if (chosen) { buildings[k] = g; g.traverse(function (o) { if (o.isMesh) { o.userData.station = k; pickables.push(o); } }); }

    var cv = document.createElement("canvas");
    cv.width = 640; cv.height = 220;
    var tex = new THREE.CanvasTexture(cv);
    var sp = new THREE.Sprite(uiSprite(tex));
    sp.renderOrder = 10;
    var high = stn.noBuilding ? 4.6 : stn.kind === "river" ? 4.6 : 9;
    sp.position.set(stn.pos[0], high, stn.pos[1]);
    sp.userData.baseY = high;
    scene.add(sp);
    var sgo = { sprite: sp, ctx: cv.getContext("2d"), tex: tex, photo: null, icon: svgImg(ART.iconFor(stn)) };
    if (chosen) {
      sp.userData.station = k;
      pickables.push(sp);
      signs[k] = sgo;
      sgo.icon.onload = function () { drawSign(k); };
    } else {
      sgo.name = stn.name;
      extraSigns.push(sgo);
      sgo.icon.onload = function () { paintSign(sgo, stn.name, "locked"); };
    }
  });

  // 照片立牌：老師匯入照片後，掛在地標上方
  function photoSprite(k) {
    var sg = signs[k];
    if (sg.photo) { scene.remove(sg.photo); sg.photo = null; }
    var url = (photos[ST[k].id] || [])[0];
    sg.sprite.userData.baseY = (ST[k].noBuilding || ST[k].kind === "river") ? 4.6 : 9;
    if (!url || ST[k].noBuilding) return;
    var img = new Image();
    img.onload = function () {
      var W = 512, H = Math.round(512 * img.height / img.width);
      H = Math.max(260, Math.min(H, 560));
      var cv = document.createElement("canvas");
      cv.width = W + 40; cv.height = H + 40;
      var c = cv.getContext("2d");
      c.fillStyle = "#fffaf0"; roundRect(c, 0, 0, cv.width, cv.height, 26); c.fill();
      c.save(); roundRect(c, 20, 20, W, H, 14); c.clip();
      var s = Math.max(W / img.width, H / img.height);
      c.drawImage(img, 20 + (W - img.width * s) / 2, 20 + (H - img.height * s) / 2, img.width * s, img.height * s);
      c.restore();
      var sp = new THREE.Sprite(uiSprite(new THREE.CanvasTexture(cv)));
      var h = 4.2, w = h * cv.width / cv.height;
      sp.scale.set(w, h, 1);
      sp.position.set(ST[k].pos[0], 7.4, ST[k].pos[1]);
      sp.renderOrder = 9;
      sp.userData.station = k;
      scene.add(sp);
      pickables.push(sp);
      sg.photo = sp;
      sg.sprite.userData.baseY = 7.4 + h / 2 + 1.6;
    };
    img.src = url;
  }

  var ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32), new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  scene.add(ring);

  /* ---------- 玉潮坑溪 ---------- */
  var rpts = (TOUR.river || []).map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); });
  var waterMat = new THREE.MeshStandardMaterial({ color: LOOK.water, roughness: 0.5, metalness: 0 });
  for (i = 1; i < rpts.length; i++) {
    var ra = rpts[i - 1], rb = rpts[i];
    var rs = new THREE.Mesh(new THREE.BoxGeometry(ra.distanceTo(rb) + 0.6, 0.06, 1.7), waterMat);
    rs.position.set((ra.x + rb.x) / 2, 0.03, (ra.z + rb.z) / 2);
    rs.rotation.y = -Math.atan2(rb.z - ra.z, rb.x - ra.x);
    scene.add(rs);
  }
  // 過馬路的小木橋
  (function () {
    if (rpts.length < 2) return;
    var bridge = new THREE.Group();
    box(2.8, 0.12, 3.4, 0xb98756, 0, 0.12, 0, bridge);
    box(0.12, 0.5, 3.4, 0x8a6142, -1.35, 0.24, 0, bridge);
    box(0.12, 0.5, 3.4, 0x8a6142, 1.35, 0.24, 0, bridge);
    bridge.position.set(11.2, 0, 25.45);
    bridge.rotation.y = 0.35;
    scene.add(bridge);
  })();
  function distToRiver(x, z) {
    var best = 1e9, P = new THREE.Vector3(x, 0, z);
    for (var i = 1; i < rpts.length; i++) {
      var a = rpts[i - 1], b = rpts[i], ab = b.clone().sub(a);
      var t = Math.max(0, Math.min(1, P.clone().sub(a).dot(ab) / ab.lengthSq()));
      best = Math.min(best, a.clone().add(ab.multiplyScalar(t)).distanceTo(P));
    }
    return best;
  }

  /* ---------- 中間：老地名「三角埔」 ---------- */
  var CENTER = { x: -6, z: 13 };
  var centerPick = [];
  if (TOUR.center) {
    var post = new THREE.Group();
    cyl(0.18, 0.2, 3.2, 0x8a6142, -1.6, 0, 0, post, 8);
    cyl(0.18, 0.2, 3.2, 0x8a6142, 1.6, 0, 0, post, 8);
    box(4.2, 1.4, 0.25, 0xd9b27c, 0, 1.8, 0, post);
    post.position.set(CENTER.x, 0, CENTER.z);
    scene.add(post);
    // 小小的田地，表示「埔」是一片平地
    [[-3.5, -3], [0, -3.4], [3.4, -3], [-2, 3], [2, 3.2]].forEach(function (p) {
      var f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), mat(0xb7d98a));
      f.rotation.x = -Math.PI / 2;
      f.position.set(CENTER.x + p[0], 0.05, CENTER.z + p[1]);
      scene.add(f);
    });
    var ccv = document.createElement("canvas");
    ccv.width = 640; ccv.height = 300;
    var ctex = new THREE.CanvasTexture(ccv);
    var csp = new THREE.Sprite(uiSprite(ctex));
    csp.renderOrder = 8;
    csp.position.set(CENTER.x, 6.2, CENTER.z);
    scene.add(csp);
    post.traverse(function (o) { if (o.isMesh) { o.userData.center = true; pickables.push(o); } });
    csp.userData.center = true;
    pickables.push(csp);
    centerPick.push(csp);
  }
  function drawCenter() {
    if (!TOUR.center) return;
    var csp = centerPick[0], c = csp.material.map.image.getContext("2d"), W = 640;
    c.clearRect(0, 0, W, 300);
    c.fillStyle = "#fff4dc"; roundRect(c, 10, 10, W - 20, 250, 40); c.fill();
    c.lineWidth = 12; c.strokeStyle = "#a9784f"; c.stroke();
    var nm = TOUR.center.name, fs = 96, w = zyMeasure(c, nm, fs);
    zyDraw(c, nm, (W - w) / 2, 112, fs, "#5a3d28");
    var nt = TOUR.center.note, w2 = zyMeasure(c, nt, 40);
    zyDraw(c, nt, (W - w2) / 2, 210, 40, "#a9784f");
    csp.material.map.needsUpdate = true;
  }

  /* ---------- 公園的樹、外圍的房子（刻意放少、顏色放淡） ---------- */
  var parkIdx = ALL.filter(function (s) { return s.kind === "park" || s.kind === "pond"; }); // 公園裡的站（東和、天和）旁邊不種樹
  for (i = 0; PARK && parkIdx.length && i < 24; i++) {
    var tx = PARK.x - PARK.w / 2 + 0.8 + rnd() * (PARK.w - 1.6);
    var tz = PARK.z - PARK.d / 2 + 0.8 + rnd() * (PARK.d - 1.6);
    if (parkIdx.some(function (ps) { return Math.hypot(tx - ps.pos[0], tz - ps.pos[1]) < 5.5; })) continue;
    if (distToRoute(tx, tz) < 2.2 || distToRiver(tx, tz) < 1.6) continue;
    tree(tx, tz, 0.8 + rnd() * 0.4);
  }
  var wallColors = [0xf4eee3, 0xece6db, 0xf1e6d6];
  var roofColors = [0xd9a89c, 0xb7c4d3, 0xc8bba9];
  function nearStation(x, z, r) {
    for (var k = 0; k < ALL.length; k++) if (Math.hypot(x - ALL[k].pos[0], z - ALL[k].pos[1]) < r) return true;
    return false;
  }
  for (var hx = -40; hx <= 40; hx += 6) {
    for (var hz = -38; hz <= 40; hz += 6) {
      var x = hx + (rnd() - 0.5) * 2, z = hz + (rnd() - 0.5) * 2;
      if (rnd() < 0.4) continue;
      if (distToRoute(x, z) < 5.5 || nearStation(x, z, 7.5) || insideLoop(x, z) || distToRiver(x, z) < 3) continue;
      if (x > 14.5 && x < 33.5 && z > -14 && z < 25) continue; // 學校校地
      if (PARK && Math.abs(x - PARK.x) < PARK.w / 2 + 2 && Math.abs(z - PARK.z) < PARK.d / 2 + 2) continue;
      if (rnd() < 0.35) { tree(x, z, 0.9); continue; }
      var hg = new THREE.Group();
      var hh = 1.4 + rnd() * 1.6, w = 2.6 + rnd() * 1.2, d = 2.6 + rnd();
      box(w, hh, d, wallColors[Math.floor(rnd() * wallColors.length)], 0, 0, 0, hg);
      gable(d / 1.6, w + 0.2, roofColors[Math.floor(rnd() * roofColors.length)], hh, hg);
      hg.position.set(x, 0, z);
      hg.rotation.y = Math.floor(rnd() * 4) * Math.PI / 2;
      scene.add(hg);
    }
  }
  // 中間空地：只放幾棵樹點綴
  [[-12, 4], [-15, 22], [0.5, 23], [-1, 1]].forEach(function (p) { if (insideLoop(p[0], p[1]) && distToRoute(p[0], p[1]) > 2) tree(p[0], p[1], 0.9); });
  for (i = 0; i < 50; i++) {
    var ang = rnd() * Math.PI * 2, rr = 50 + rnd() * 25;
    tree(Math.cos(ang) * rr, Math.sin(ang) * rr, 1 + rnd() * 0.6);
  }

  /* ---------- 人物 ---------- */
  function person(shirt, hat) {
    var g = new THREE.Group();
    cyl(0.32, 0.38, 0.9, shirt, 0, 0.35, 0, g);
    cyl(0.12, 0.12, 0.4, 0x3b4a6b, -0.15, 0, 0, g, 6);
    cyl(0.12, 0.12, 0.4, 0x3b4a6b, 0.15, 0, 0, g, 6);
    ball(0.36, 0xf5d3b3, 0, 1.6, 0, g);
    // 臉：眼睛、腮紅、笑臉
    ball(0.055, 0x1b2836, -0.12, 1.66, 0.31, g);
    ball(0.055, 0x1b2836, 0.12, 1.66, 0.31, g);
    var mouth = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 6, 12, Math.PI), mat(0x1b2836));
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 1.53, 0.33);
    g.add(mouth);
    var bl = new THREE.MeshBasicMaterial({ color: 0xf9a8a8 });
    [-0.2, 0.2].forEach(function (bx) { var b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), bl); b.scale.set(1, 0.6, 0.4); b.position.set(bx, 1.55, 0.3); g.add(b); });
    if (!hat) {
      var hair = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(0x3b2a20));
      hair.position.y = 1.62; hair.rotation.x = -0.25;
      g.add(hair);
    }
    if (hat) {
      cyl(0.48, 0.48, 0.06, hat, 0, 1.78, 0, g, 16);
      var top = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(hat));
      top.position.y = 1.8;
      g.add(top);
    }
    scene.add(g);
    return g;
  }
  // 背影小隊：老師走在最前面，後面跟著戴小黃帽、背書包的小朋友（照片只拍背影，地圖上也用背影）
  // kid 是隊伍的位置（鏡頭跟著它），其他人沿著路線排在前後
  var kid = person(0x4a7fc1, 0xf6c445);
  box(0.5, 0.6, 0.25, 0xe8704a, 0, 0.55, -0.38, kid);
  var squad = [];
  function teacherPerson() {
    var t = person(0x2f8a6d, null);
    t.scale.setScalar(1.3);
    box(0.08, 0.5, 0.35, 0xf2c94c, 0.42, 0.5, 0, t); // 手上的小旗子桿
    box(0.04, 0.35, 0.5, 0xe8704a, 0.42, 1.05, 0.25, t);
    return t;
  }
  [[1.9, 0, "teacher"], [-0.8, 0.7, 0xd8473a, 0x4a7fc1], [-0.8, -0.7, 0xf0a030, 0x3f9b5f], [-2.1, 0.7, 0x9a6fc1, 0xe8704a], [-2.1, -0.7, 0x3f9b5f, 0xd8473a]]
    .forEach(function (m) {
      var p;
      if (m[2] === "teacher") p = teacherPerson();
      else { p = person(m[2], 0xf6c445); box(0.5, 0.6, 0.25, m[3], 0, 0.55, -0.38, p); }
      squad.push({ obj: p, back: m[0], side: m[1], ph: Math.random() * 6 });
    });
  var squadDir = 1;
  var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.11;
  scene.add(shadow);

  var walkers = [];
  [[0xd8473a, null, [-30, 6], [-30, 18]], [0x3f9b5f, 0x8a6142, [12.5, -8], [12.5, 10]], [0x9a6fc1, null, [16, 31], [2, 31]], [0xf0a030, null, [-16, -32], [-16, -22]]]
    .forEach(function (w) {
      var p = person(w[0], w[1]);
      walkers.push({ obj: p, a: new THREE.Vector3(w[2][0], 0, w[2][1]), b: new THREE.Vector3(w[3][0], 0, w[3][1]), t: rnd() });
    });

  /* ---------- 進度判斷 ---------- */
  var walking = false;
  function nextIndex() { return state.at + 1 < ST.length ? state.at + 1 : -1; }
  function stationStatus(k) {
    if (k === state.at && !walking) return "here";
    if (state.visited[ST[k].id]) return "done";
    return "next";
  }

  /* ---------- 走路 ---------- */
  var walkS = cum[ST[state.at].at];
  var walkTarget = walkS;
  var arriveCb = null;
  function walkTo(k, cb) {
    closeMenu();
    walkTarget = cum[ST[k].at];
    walking = true;
    camWalk = { from: yawView, to: angTo(yawView, BASE_YAW), s0: walkS };
    state.at = k;
    arriveCb = cb;
    camMode = "follow";
    $("viewBtn").classList.remove("on");
    refresh();
  }

  /* ---------- 鏡頭 ---------- */
  var camMode = "follow";
  var yaw = 0.5, pitch = 0.53, dist = 12.8; // 預設像空拍機從約 6.5 公尺高往下拍（sin(0.53)×12.8），停站時再往後退；照使用者提供的學校畫面調
  var yawView = yaw;
  var CAM_TURN = 0.6;  // 鏡頭每秒最多轉幾弧度（0.6 ≈ 每秒 35 度）
  var BASE_YAW = 0.5;  // 鏡頭平常的方向（北邊在上面，像看地圖），走路時固定這個方向
  var FACE_MAX = 0.79; // 到站時為了看到建築正面，最多偏離平常方向幾弧度（0.79 ≈ 45 度）
  var camWalk = { from: yaw, to: yaw, s0: 0 }; // 這一段路鏡頭從哪個角度轉到哪個角度 // 畫面上真正用的角度：慢慢追上 yaw，鏡頭才會繞著轉，不會一下子跳過去
  function angTo(a, b) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)); } // b 換成離 a 最近的同一個角度
  var camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
  function cardOpen() { return $("card").classList.contains("show"); }
  function desiredCam() {
    var tgt, d = dist, py = pitch, hgt = Math.sin(pitch) * dist; // hgt：鏡頭離地的高度（走路時約 3 公尺），停在站上時往後退但高度不變
    if (camMode === "overview") {
      py = 1.0; hgt = 0;
      // 全圖：畫面越窄（iPad 4:3、直式）鏡頭拉越遠，整張地圖才放得下，北邊的站牌不會跑到徽章底下
      tgt = new THREE.Vector3(-1, 0, -1); d = 98 * Math.max(1, Math.min(1.7, 1.75 / camera.aspect));
    }
    else if (cardOpen() && !walking) {
      // 打開卡片時，鏡頭拉近到這一站的建築（照片在右邊，3D 在左邊，方便對照）
      var s = ST[peek >= 0 ? peek : state.at];
      tgt = peek >= 0 ? new THREE.Vector3(s.pos[0], 2, s.pos[1])
        : new THREE.Vector3((s.pos[0] + kid.position.x) / 2, 2, (s.pos[1] + kid.position.z) / 2);
      d = dist * 1.8;
    } else if (!walking && !ST[state.at].noBuilding) {
      // 停在站上：對準小隊和建築的中間，建築上方的站牌才不會跑到畫面最上面被徽章擋住
      var s2 = ST[state.at];
      tgt = new THREE.Vector3((s2.pos[0] + kid.position.x) / 2, 2, (s2.pos[1] + kid.position.z) / 2);
      d = dist * 1.8;
    } else tgt = kid.position.clone();
    return {
      tgt: tgt,
      pos: new THREE.Vector3(tgt.x + Math.sin(yawView) * Math.cos(py) * d, hgt || Math.sin(py) * d, tgt.z + Math.cos(yawView) * Math.cos(py) * d)
    };
  }
  var pointers = {}, dragMoved = 0, pinchStart = 0, distStart = 0;
  canvas.addEventListener("pointerdown", function (e) {
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    dragMoved = 0;
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      var p1 = pointers[ids[0]], p2 = pointers[ids[1]];
      pinchStart = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      distStart = dist;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = pointers[e.pointerId];
    if (!p) return;
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    var ids = Object.keys(pointers);
    if (ids.length === 2) {
      var p1 = pointers[ids[0]], p2 = pointers[ids[1]];
      var now = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      if (pinchStart > 0) { dist = Math.max(7, Math.min(55, distStart * pinchStart / now)); camMode = "follow"; }
      dragMoved += 20;
      return;
    }
    dragMoved += Math.abs(dx) + Math.abs(dy);
    yaw -= dx * 0.008;
    yawView -= dx * 0.008; // 手拖的時候馬上跟著轉
    camWalk.from -= dx * 0.008; camWalk.to -= dx * 0.008; // 走路中拖動：整段的轉向一起偏過去，放手後不會彈回
    pitch = Math.max(0.12, Math.min(1.35, pitch + dy * 0.005));
  });
  canvas.addEventListener("pointerup", function (e) {
    var wasTap = pointers[e.pointerId] && Object.keys(pointers).length === 1 && dragMoved < 8;
    delete pointers[e.pointerId];
    if (wasTap) tap(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointercancel", function (e) { delete pointers[e.pointerId]; });
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    camMode = "follow";
    dist = Math.max(7, Math.min(55, dist * (e.deltaY > 0 ? 1.1 : 0.9)));
  }, { passive: false });

  var ray = new THREE.Raycaster();
  function tap(x, y) {
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
    var hit = ray.intersectObjects(pickables, false).filter(function (h) { return h.object.visible; })[0];
    if (!hit) { if (cardOpen() && !tour.on) closeCard(); return; } // 點空白處關掉卡片
    if (hit.object.userData.center) { toast(ART.map(), TOUR.center.tip); return; }
    var k = hit.object.userData.station;
    if (k === 0 && state.at >= ST.length - 2) k = ST.length - 1;
    chooseStation(k);
  }
  // 點站牌、徽章或建築：下一站就走過去；其他站只是「看一下」——鏡頭飛過去、打開卡片，小隊留在原地，
  // 關掉卡片鏡頭飛回小隊，「下一站」照原本的路線繼續（老師隨意點也不會打亂腳本）
  var peek = -1;
  function chooseStation(k) {
    if (tour.on) stopTour();
    if (walking) return;
    if (k === state.at) { peek = -1; openStation(k); return; }
    if (k === nextIndex() && (!cardOpen() || peek < 0)) { if (cardOpen()) closeCard(); walkTo(k, function () { openStation(k); }); return; }
    peek = k;
    openStation(k);
  }
  var poofT = 0;
  function poof() { if (!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) poofT = 0.45; }
  function teleport(k, cb) {
    closeMenu();
    if (cardOpen()) closeCard();
    state.at = k;
    walkS = walkTarget = cum[ST[k].at];
    camMode = "follow";
    $("viewBtn").classList.remove("on");
    refresh();
    poof();
    setTimeout(cb, 380);
  }

  /* ---------- 介面 ---------- */
  var stampBox = $("stamps");
  ST.forEach(function (stn, k) {
    var s = el("button", "stamp", ART.iconFor(stn));
    s.title = stn.name;
    s.setAttribute("aria-label", stn.name);
    s.onclick = function () { chooseStation(k); };
    stampBox.appendChild(s);
  });
  $("titleText").innerHTML = zy(TOUR.title);
  $("subText").textContent = TOUR.subtitle || "";

  function refresh() {
    ST.forEach(function (stn, k) {
      stampBox.children[k].classList.toggle("done", !!state.visited[stn.id]);
      stampBox.children[k].classList.toggle("here", k === state.at && !walking);
      drawSign(k);
    });
    drawCenter();
    var go = $("goBtn"), n = nextIndex();
    go.disabled = walking;
    var label;
    if (walking) label = "走路中…";
    else if (!state.visited[ST[state.at].id]) label = "看看這一站：" + ST[state.at].name;
    else if (n === -1) label = "走完了！做家長分享圖";
    else label = "▶ 走到下一站：" + ST[n].name;
    go.innerHTML = zy(label);
    var ns = n === -1 ? null : ST[n];
    ring.visible = !!ns && !walking;
    if (ns) ring.position.set(pts[ns.at].x, 0.12, pts[ns.at].z);
    $("zyBtn").textContent = state.zhuyin ? "ㄅ 注音：開（按一下關閉）" : "ㄅ 注音：關（按一下打開）";
    save();
  }
  $("goBtn").onclick = function () {
    if (tour.on) stopTour();
    if (walking) return;
    var n = nextIndex();
    if (!state.visited[ST[state.at].id]) openStation(state.at);
    else if (n === -1) openShare();
    else chooseStation(n);
  };
  $("viewBtn").onclick = function () {
    if (cardOpen()) closeCard();
    camMode = camMode === "overview" ? "follow" : "overview";
    if (camMode === "overview") yaw = angTo(yawView, BASE_YAW); // 全圖固定北邊在上面，不管剛剛面對哪一站
    $("viewBtn").classList.toggle("on", camMode === "overview");
  };
  $("menuBtn").onclick = function () { $("menu").classList.toggle("show"); };
  function closeMenu() { $("menu").classList.remove("show"); }
  $("zyBtn").onclick = function () { state.zhuyin = !state.zhuyin; refresh(); if (cardOpen()) openStation(peek >= 0 ? peek : state.at); };
  $("planMenuBtn").onclick = function () { openPlan(); };
  $("shareMenuBtn").onclick = function () { closeMenu(); openShare(); };
  var resetArm = 0;
  $("resetBtn").onclick = function () {
    if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $("resetBtn").textContent = "再按一次就清除（照片會留著）"; return; }
    state.visited = {};
    resetArm = 0;
    $("resetBtn").textContent = "🔄 從頭開始（清除走過的紀錄）";
    closeMenu();
    teleport(0, function () {});
  };
  var toastTimer = 0;
  function toast(icon, text) {
    var t = $("toast");
    t.innerHTML = '<span class="big">' + icon + "</span><div>" + zy(text) + "</div>";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  /* ---------- 照片：在卡片上直接放 ---------- */
  var MAXP = 3;
  function addPhotos(k, files) {
    var id = ST[k].id, list = (photos[id] || []).slice(), todo = Array.prototype.slice.call(files, 0, MAXP - list.length);
    if (!todo.length) { toast(ART.think(), "一站最多放三張照片。"); return; }
    var left = todo.length, failed = 0;
    toast(ART.check(), "收到 " + todo.length + " 張照片，處理中…");
    todo.forEach(function (f) {
      resizeImage(f, function (url) {
        if (url) list.push(url); else failed++;
        if (--left === 0) {
          if (!failed) toast(ART.check(), "照片放好了！");
          if (failed) toast(ART.think(), failed + " 張照片讀不到，請換一張，或先把照片轉成 JPG 再試。");
          if (list.length === (photos[id] || []).length) return;
          photos[id] = list; dbPut(id, list); photoSprite(k);
          if (cardOpen() && (peek >= 0 ? peek : state.at) === k) openStation(k);
        }
      });
    });
  }
  function removePhoto(k, i) {
    var id = ST[k].id, list = (photos[id] || []).slice();
    list.splice(i, 1);
    photos[id] = list; dbPut(id, list.length ? list : null); photoSprite(k);
    openStation(k);
  }
  function pickFiles(k) {
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*"; inp.multiple = true;
    // iOS：沒放進頁面的 input 選完照片後可能被回收，onchange 不會觸發
    inp.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(inp);
    inp.onchange = function () {
      var fs = inp.files ? Array.prototype.slice.call(inp.files) : [];
      if (fs.length) addPhotos(k, fs);
      setTimeout(function () { inp.remove(); }, 60000);
    };
    inp.click();
  }

  /* ---------- 自繪小圖示（手冊：給大人看的頁面不用 emoji） ---------- */
  function ic(body) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#1B2836" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + body + "</svg>"; }
  var ICON = {
    camera: ic('<rect x="3" y="7" width="18" height="13" rx="3" fill="#FEF3C7"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13.5" r="3.5" fill="#fff"/>'),
    look: ic('<circle cx="10.5" cy="10.5" r="6" fill="#fff"/><path d="M15 15l5 5"/>'),
    talk: ic('<path d="M4 5h16v11H10l-4 4v-4H4z" fill="#fff"/>'),
    star: ic('<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z" fill="#FACC15"/>'),
    gear: ic('<circle cx="12" cy="12" r="3.2" fill="#fff"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>')
  };
  $("menuBtn").innerHTML = ICON.gear;
  $("viewBtn").innerHTML = ART.map();

  /* ---------- 地點卡：照片在右邊，3D 在左邊 ---------- */
  var card = $("card"), sheet = $("sheet"), showIdx = 0;
  // 到站時鏡頭轉到建築正面（建築照真實位置朝向馬路，有些背對預設鏡頭）
  // 到站時鏡頭的方向：平常方向往建築正面偏一點，最多 FACE_MAX；沒有建築就用平常方向
  function frontYaw(k) {
    // 三玉國小在馬路南側、校門朝北：平常的鏡頭（從南邊往北看）會被校舍擋住，所以學校（和回到學校）直接從校門這一側看
    if (ST[k].kind === "school") {
      var si = ALL.findIndex(function (z) { return z.kind === "school" && !z.noBuilding; });
      if (si >= 0 && allB[si]) return allB[si].rotation.y + 0.45;
    }
    if (ST[k].noBuilding || !buildings[k]) return BASE_YAW;
    var f = buildings[k].rotation.y + 0.45, d = Math.atan2(Math.sin(f - BASE_YAW), Math.cos(f - BASE_YAW));
    var fm = ST[k].faceMax || FACE_MAX;
    return BASE_YAW + Math.max(-fm, Math.min(fm, d));
  }
  function faceStation(k) {
    var f = frontYaw(k);
    if (f != null) yaw = angTo(yawView, f); // 取最接近現在的角度，不要轉一大圈；yawView 會慢慢繞過去
  }
  function openStation(k) {
    closeMenu();
    if (k !== peek) { peek = -1; state.at = k; state.visited[ST[k].id] = true; }
    camMode = "follow";
    $("viewBtn").classList.remove("on");
    faceStation(k);
    var stn = ST[k], list = photos[stn.id] || [], say = [stn.name];
    if (showIdx >= list.length) showIdx = 0;
    sheet.innerHTML = "";
    var head = el("div", "head", '<span class="hi">' + ART.iconFor(stn) + "</span><h2>" + zy(stn.name) + "</h2>");
    var x = el("button", "x", "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = function () { if (tour.on) stopTour(); else closeCard(); };
    head.appendChild(x);
    sheet.appendChild(head);

    // 照片
    var ph = el("div", "photos");
    if (tour.on && !list.length) { /* 導覽中：沒有照片就不顯示放照片的框 */ }
    else if (list.length) {
      var big = el("div", "bigPhoto");
      big.style.backgroundImage = "url(" + list[showIdx] + ")";
      ph.appendChild(big);
      var row = el("div", "thumbs");
      list.forEach(function (url, i) {
        var th = el("button", "th" + (i === showIdx ? " on" : ""));
        th.style.backgroundImage = "url(" + url + ")";
        th.onclick = function () { showIdx = i; openStation(k); };
        var rm = el("span", "rm", "✕"); rm.title = "拿掉這張";
        rm.onclick = function (e) { e.stopPropagation(); if (confirm("要拿掉這張照片嗎？")) removePhoto(k, i); };
        th.appendChild(rm);
        row.appendChild(th);
      });
      if (list.length < MAXP) { var add = el("button", "th add", "＋"); add.title = "再放一張"; add.onclick = function () { pickFiles(k); }; row.appendChild(add); }
      ph.appendChild(row);
    } else {
      var empty = el("button", "emptyPhoto", '<span class="ei">' + ICON.camera + "</span><span>" + zy("放照片") + "</span><small>點這裡，從相簿選照片（最多三張）</small>");
      empty.onclick = function () { pickFiles(k); };
      ph.appendChild(empty);
    }
    // 手機、平板：提醒照片只存在這台裝置（大屏用的電腦看不到）
    if (window.matchMedia && matchMedia("(pointer: coarse)").matches) {
      ph.appendChild(el("div", "devNote", zy("提醒：照片只存在這台裝置。要在教室大屏播，請用教室電腦放照片最保險。")));
    }
    sheet.appendChild(ph);

    // 行前約定（第一站）
    if (k === 0 && TOUR.rules) {
      var rb = el("div", "block rules", '<div class="lb">' + zy("出發前，我們約好：") + "</div>");
      var ol = el("ol");
      TOUR.rules.forEach(function (r) { ol.appendChild(el("li", "", zy(r))); say.push(r); });
      rb.appendChild(ol);
      sheet.appendChild(rb);
    }
    if (stn.lookFor) { sheet.appendChild(el("div", "block look", '<div class="lb">' + ICON.look + zy("找找看") + "</div><div>" + zy(stn.lookFor) + "</div>")); say.push(stn.lookFor); }
    if (stn.talk) { sheet.appendChild(el("div", "block talk", '<div class="lb">' + ICON.talk + zy("說說看") + "</div><div>" + zy(stn.talk) + "</div>")); say.push(stn.talk); }
    if (stn.learn) {
      var lr = el("button", "block learn", '<div class="lb">' + ICON.star + zy("我們學到") + '<small>（點一下打開）</small></div><div class="ans">' + zy(stn.learn) + "</div>");
      lr.onclick = function () { lr.classList.add("open"); };
      if (tour.on) lr.classList.add("open");
      sheet.appendChild(lr);
    }

    var foot = el("div", "foot");
    var n = k + 1 < ST.length ? k + 1 : -1;
    if (tour.on) foot.style.display = "none";
    var nx;
    if (k === peek) {
      // 只是看一下：按鈕帶大家回到小隊，下一站照原本的路線
      nx = el("button", "btn", zy("↩ 回到小隊"));
      nx.onclick = function () { closeCard(); };
    } else {
      nx = el("button", "btn", zy(n === -1 ? "做家長分享圖" : "▶ 下一站：" + ST[n].name));
      nx.onclick = function () { closeCard(); if (n === -1) openShare(); else chooseStation(n); };
    }
    foot.appendChild(nx);
    sheet.appendChild(foot);

    card.classList.add("show");
    document.body.classList.add("carded");
    onResize();
    refresh();
  }
  function closeCard() {
    if (peek >= 0 && buildings[state.at]) faceStation(state.at); // 飛回小隊時，轉回這一站的正面
    peek = -1;
    card.classList.remove("show");
    document.body.classList.remove("carded");
    onResize();
  }

  /* ---------- 再走一次：自動導覽（參考 HEART 政策島的導覽做法，程式自己寫） ----------
   * 人物自己從學校走完全程，每到一站打開卡片、輪播照片，停 TOUR_SEC 秒再走下一站。
   * 空白鍵暫停、Esc 離開、H 隱藏按鈕（錄影用）。 */
  var TOUR_SEC = 9;
  var tour = { on: false, paused: false, k: 0, left: 0, phase: "", last: 0 };
  function tourBar() {
    $("tourBar").hidden = !tour.on;
    $("tourPause").textContent = tour.paused ? "▶ 繼續" : "❚❚ 暫停";
    $("tourCount").textContent = (tour.k + 1) + " / " + ST.length + "　" + ST[tour.k].name;
    document.body.classList.toggle("touring", tour.on);
  }
  function startTour() {
    closeMenu(); closeIntro();
    if ($("share").classList.contains("show")) closeShare();
    tour.on = true; tour.paused = false; tour.k = 0;
    document.body.classList.remove("capture");
    camMode = "follow"; $("viewBtn").classList.remove("on");
    teleport(0, function () { tourArrive(); });
    tourBar();
  }
  function tourArrive() {
    if (!tour.on) return;
    showIdx = 0;
    openStation(tour.k);
    tour.phase = "dwell"; tour.left = TOUR_SEC; tour.photoT = 0;
    tourBar();
  }
  function tourNext() {
    if (tour.k + 1 >= ST.length) { tour.phase = "end"; finishTour(); return; }
    closeCard();
    tour.phase = "walk";
    tour.k++;
    tourBar();
    walkTo(tour.k, function () { tourArrive(); });
  }
  function finishTour() {
    stopTour();
    toast(ART.kid("cheer"), "我們走完一圈了！");
  }
  function stopTour() {
    if (!tour.on) return;
    tour.on = false; tour.phase = "";
    document.body.classList.remove("capture");
    tourBar();
    if (cardOpen()) openStation(state.at); // 換回一般的卡片
  }
  // 每一幀呼叫：倒數停留時間、輪播照片
  function tourTick(dt) {
    if (!tour.on || tour.paused || tour.phase !== "dwell") return;
    tour.left -= dt;
    var list = photos[ST[tour.k].id] || [];
    if (list.length > 1) {
      tour.photoT += dt;
      if (tour.photoT > TOUR_SEC / list.length) { tour.photoT = 0; showIdx = (showIdx + 1) % list.length; openStation(tour.k); }
    }
    if (tour.left <= 0) tourNext();
  }
  $("tourBtn").onclick = startTour;
  $("tourMenuBtn").onclick = startTour;
  $("tourPause").onclick = function () { tour.paused = !tour.paused; tourBar(); };
  $("tourReplay").onclick = startTour;
  $("tourStop").onclick = function () { stopTour(); closeCard(); };

  /* ---------- 第一次打開：三張說明卡（參考兩座政策島的引導；看過就不再跳，按「?」可以重看） ---------- */
  var INTRO = [
    ["這是我們走過的社區", "地圖照真實的路線做成。按下方的大按鈕，人物會一站一站走過去，每一站有「找找看」「說說看」「我們學到」。"],
    ["每一站都能放照片", "點站牌或上方的地點打開卡片，按「放照片」從相簿選照片，一站最多三張。請只拍孩子的背影。照片只存在放照片的那一台裝置，要在大屏上播，請直接用教室電腦放照片最保險。"],
    ["走完可以再走一次", "按「再走一次」，人物會自己走完全程、輪播每一站的照片，適合課堂回顧或錄影給家長。最後在設定裡「做家長分享圖」，傳到班級 LINE 群組。"]
  ];
  var introK = 0, seenIntro = false;
  function showIntro(k) {
    introK = k || 0;
    var it = INTRO[introK], box = $("introBox");
    box.innerHTML = "";
    var x = el("button", "x", "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = closeIntro;
    box.appendChild(x);
    box.appendChild(el("div", "introCount", "使用說明 " + (introK + 1) + " / " + INTRO.length));
    box.appendChild(el("h3", "", it[0]));
    box.appendChild(el("p", "note", it[1]));
    var row = el("div", "row");
    var skip = el("button", "btn gray", "略過");
    skip.onclick = closeIntro;
    var nx = el("button", "btn", introK < INTRO.length - 1 ? "下一步 →" : "開始使用");
    nx.onclick = function () { if (introK < INTRO.length - 1) showIntro(introK + 1); else closeIntro(); };
    row.appendChild(skip); row.appendChild(nx);
    box.appendChild(row);
    $("intro").classList.add("show");
    nx.focus();
  }
  function closeIntro() {
    if (!$("intro").classList.contains("show")) return;
    $("intro").classList.remove("show");
    try { localStorage.setItem("community-walk-intro", "1"); } catch (e) {}
  }
  $("intro").addEventListener("click", function (e) { if (e.target === $("intro")) closeIntro(); });
  $("helpBtn").onclick = function () { closeMenu(); showIntro(0); };

  /* ---------- 照片備份（換電腦時搬照片） ---------- */
  $("backupBtn").onclick = function () {
    closeMenu();
    try {
      var blob = new Blob([JSON.stringify({ app: "community-walk", version: 3, title: TOUR.title, photos: photos })], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "community-walk-photos.json";
      document.body.appendChild(a); a.click(); a.remove();
      toast(ART.check(), "照片已經打包下載。換電腦時，用「匯入照片」放回來。");
    } catch (e) { toast(ART.think(), "這個瀏覽器不能下載檔案。"); }
  };
  $("restoreBtn").onclick = function () {
    closeMenu();
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = "application/json,.json";
    inp.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      setTimeout(function () { inp.remove(); }, 60000);
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var data = JSON.parse(rd.result);
          if (data.app !== "community-walk") throw 0;
          Object.keys(data.photos || {}).forEach(function (id) {
            var v = data.photos[id], list = Array.isArray(v) ? v : v ? [v] : [];
            photos[id] = list; dbPut(id, list.length ? list : null);
          });
          ST.forEach(function (_, k) { photoSprite(k); });
          toast(ART.check(), "照片放回來了！");
        } catch (e) { toast(ART.think(), "這個檔案讀不到，請用本網頁打包下載的檔案。"); }
      };
      rd.readAsText(f);
    };
    inp.click();
  };

  /* ---------- 家長分享圖：一張長圖，直接傳到班級 LINE 群組 ---------- */
  function loadImg(url) {
    return new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = url; });
  }
  function wrapText(c, text, maxW) {
    var lines = [], line = "";
    for (var i = 0; i < text.length; i++) {
      var t = line + text[i];
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = text[i]; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  function coverDraw(c, im, x, y, w, h, r) {
    c.save(); roundRect(c, x, y, w, h, r); c.clip();
    var s = Math.max(w / im.width, h / im.height);
    c.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s);
    c.restore();
  }
  // 拍一張全圖（不經過鏡頭動畫，馬上畫好再讀出來）
  function snapMap() {
    var old = { pos: camera.position.clone(), aspect: camera.aspect, w: renderer.domElement.width, h: renderer.domElement.height };
    var W = 1000, H = 720;
    renderer.setSize(W, H, false);
    camera.clearViewOffset();
    camera.aspect = W / H; camera.fov = 45; camera.updateProjectionMatrix();
    var t = new THREE.Vector3(-2, 0, 0), d = 78;
    camera.position.set(t.x + Math.sin(0.5) * Math.cos(1.05) * d, Math.sin(1.05) * d, t.z + Math.cos(0.5) * Math.cos(1.05) * d);
    camera.lookAt(t);
    renderer.render(scene, camera);
    var cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    cv.getContext("2d").drawImage(renderer.domElement, 0, 0, W, H);
    camera.position.copy(old.pos);
    onResize();
    return cv;
  }
  // 踏查日期：老師在分享視窗選（沒選就用今天），分享圖、影片開場、檔名都用這個
  
  function walkDate() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(plan.date), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
  }
  function walkDateText() { var w = walkDate(); return w.y + "年" + w.m + "月" + w.d + "日"; }
  function makePoster() {
    var W = 1080, P = 48, INK = "#3b2f2a", F = "'PingFang TC','Microsoft JhengHei','Noto Sans TC',sans-serif";
    var list = ST.filter(function (s) { return s.learn; });
    var jobs = list.map(function (s) { var p = photos[s.id] || []; return p.length ? loadImg(p[0]) : Promise.resolve(null); });
    var map = snapMap();
    return Promise.all(jobs).then(function (imgs) {
      var tmp = document.createElement("canvas").getContext("2d");
      tmp.font = "32px " + F;
      var rows = list.map(function (s, i) {
        var lines = wrapText(tmp, s.learn, imgs[i] ? W - P * 2 - 470 : W - P * 2 - 150);
        var h = Math.max(imgs[i] ? 330 : 170, 120 + lines.length * 48);
        return { s: s, img: imgs[i], lines: lines, h: h };
      });
      var mapH = Math.round((W - P * 2) * map.height / map.width);
      var H = 250 + mapH + 60 + rows.reduce(function (a, r) { return a + r.h + 24; }, 0) + 150;
      var cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      var c = cv.getContext("2d");
      c.fillStyle = "#fffaf0"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#e8704a"; c.fillRect(0, 0, W, 16);
      c.fillStyle = INK; c.textBaseline = "alphabetic"; c.textAlign = "left";
      c.font = "bold 64px " + F; c.fillText(TOUR.title, P, 110);
      c.font = "34px " + F; c.fillStyle = "#7a6656";
      c.fillText((TOUR.subtitle || "") + "　" + walkDateText(), P, 165);
      c.font = "30px " + F;
      c.fillText("我們走過的路，變成了一張地圖！", P, 215);
      var y = 250;
      c.save(); roundRect(c, P, y, W - P * 2, mapH, 28); c.clip();
      c.drawImage(map, P, y, W - P * 2, mapH); c.restore();
      c.lineWidth = 6; c.strokeStyle = INK; roundRect(c, P, y, W - P * 2, mapH, 28); c.stroke();
      y += mapH + 60;
      rows.forEach(function (r, i) {
        c.fillStyle = "#fff"; roundRect(c, P, y, W - P * 2, r.h, 26); c.fill();
        c.lineWidth = 4; c.strokeStyle = "#eadfce"; c.stroke();
        var tx = P + 30;
        if (r.img) { coverDraw(c, r.img, P + 24, y + 24, 400, r.h - 48, 18); tx = P + 450; }
        c.fillStyle = "#e8704a"; c.beginPath(); c.arc(tx + 26, y + 56, 26, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fff"; c.font = "bold 30px " + F; c.textAlign = "center"; c.fillText(String(i + 1), tx + 26, y + 67);
        c.textAlign = "left"; c.fillStyle = INK; c.font = "bold 40px " + F; c.fillText(r.s.name, tx + 66, y + 70);
        c.font = "32px " + F; c.fillStyle = "#5a4a3e";
        r.lines.forEach(function (ln, j) { c.fillText(ln, tx, y + 130 + j * 48); });
        y += r.h + 24;
      });
      c.fillStyle = "#7a6656"; c.font = "26px " + F; c.textAlign = "center";
      c.fillText("照片只拍孩子的背影。這張圖只分享在班級群組，請不要轉貼到公開的地方。", W / 2, H - 70);
      return cv;
    });
  }
  /* ---------- 出發設定：踏查日期＋走過哪些地點（順序） ----------
   * 地圖上畫出所有地點；小隊只在「踏查地圖」清單裡的地點停下，順序照清單。
   * 存在 localStorage 的獨立 key（PLAN_KEY）。順序有改就從第一站重新開始（走過的紀錄清掉、照片留著）。 */
  function todayText() { var t = new Date(); return t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2); }
  function defaultIds() { return ALL.map(function (z) { return z.id; }); }
  var draft = null;
  function closePlan() { $("plan").classList.remove("show"); draft = null; }
  function openPlan() {
    closeMenu();
    if (cardOpen()) closeCard();
    draft = { date: plan.date || todayText(), ids: ST.map(function (z) { return z.id; }) };
    renderPlan();
    $("plan").classList.add("show");
  }
  function stopById(id) { return ALL.filter(function (z) { return z.id === id; })[0]; }
  function renderPlan() {
    var box = $("planBox"), same = draft.ids.join() === ST.map(function (z) { return z.id; }).join();
    box.innerHTML = "";
    var x = el("button", "x", "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = closePlan;
    box.appendChild(x);
    box.appendChild(el("h3", "", "出發設定"));
    var dayRow = el("label", "dayPick", '<span class="lb">踏查日期</span> <input type="date" id="walkDay">');
    box.appendChild(dayRow);
    var dayIn = dayRow.querySelector("input");
    dayIn.value = draft.date;
    dayIn.onchange = function () { draft.date = dayIn.value || todayText(); };
    box.appendChild(el("h4", "", "踏查地圖　<small>小隊會照順序停在這些地點</small>"));
    var list = el("div", "planList");
    draft.ids.forEach(function (id, i) {
      var z = stopById(id), t = el("div", "ptile");
      t.dataset.id = id;
      t.innerHTML = '<span class="pn">' + (i + 1) + '</span><span class="pi">' + ART.iconFor(z) + '</span><span class="pt">' + zy(z.name) + '</span>';
      var rm = el("button", "prm", "✕"); rm.setAttribute("aria-label", "移除" + z.name); rm.title = "移除";
      rm.onclick = function () { draft.ids.splice(i, 1); renderPlan(); };
      var mv = el("span", "pmv");
      var lf = el("button", "", "◀"), rt = el("button", "", "▶");
      lf.setAttribute("aria-label", "往前移"); rt.setAttribute("aria-label", "往後移");
      lf.disabled = i === 0; rt.disabled = i === draft.ids.length - 1;
      lf.onclick = function () { var a = draft.ids; a.splice(i - 1, 0, a.splice(i, 1)[0]); renderPlan(); };
      rt.onclick = function () { var a = draft.ids; a.splice(i + 1, 0, a.splice(i, 1)[0]); renderPlan(); };
      mv.appendChild(lf); mv.appendChild(rt);
      t.appendChild(rm); t.appendChild(mv);
      list.appendChild(t);
    });
    box.appendChild(list);
    var left = ALL.filter(function (z) { return draft.ids.indexOf(z.id) < 0; });
    box.appendChild(el("h4", "", "預備地點　<small>點一下就加到最後面</small>"));
    var pool = el("div", "planPool");
    left.forEach(function (z) {
      var b = el("button", "pchip", '<span class="pi">' + ART.iconFor(z) + "</span>＋ " + zy(z.name));
      b.onclick = function () { draft.ids.push(z.id); renderPlan(); };
      pool.appendChild(b);
    });
    if (!left.length) pool.appendChild(el("span", "note", "所有地點都已經在踏查地圖上了。"));
    box.appendChild(pool);
    var warn = draft.ids.length < 2;
    box.appendChild(el("p", "note" + (warn ? " warn" : ""), warn ? "至少要選 2 個地點。" : same ? "" : "⚠ 順序或地點有改，套用後會從第一站重新出發（走過的紀錄會清掉，照片會留著）。"));
    var row = el("div", "planBtns");
    var rs = el("button", "btn gray", "恢復預設"); rs.onclick = function () { draft.ids = defaultIds(); renderPlan(); };
    var ok = el("button", "btn", same ? "儲存日期" : "套用並重新出發"); ok.disabled = warn;
    ok.onclick = function () { applyPlan(); };
    var cn = el("button", "btn gray", "取消"); cn.onclick = closePlan;
    row.appendChild(rs); row.appendChild(cn); row.appendChild(ok);
    box.appendChild(row);
    enableDrag(list);
  }
  // 拖曳換順序：按住方塊（不是按鈕）拖到別的方塊上，放開就換位置
  function enableDrag(list) {
    var drag = null;
    list.addEventListener("pointerdown", function (e) {
      var t = e.target.closest(".ptile");
      if (!t || e.target.closest("button")) return;
      drag = { t: t, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
      try { list.setPointerCapture(e.pointerId); } catch (err) {}
    });
    list.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return; drag.on = true; drag.t.classList.add("dragging"); }
      var kids = Array.prototype.slice.call(list.children).filter(function (c) { return c !== drag.t; }), hit = null;
      kids.forEach(function (c) {
        var r = c.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hit = c;
      });
      if (hit) {
        var after = Array.prototype.indexOf.call(list.children, hit) > Array.prototype.indexOf.call(list.children, drag.t);
        list.insertBefore(drag.t, after ? hit.nextSibling : hit);
        Array.prototype.forEach.call(list.children, function (c, i) { c.querySelector(".pn").textContent = i + 1; });
      }
    });
    function end() {
      if (!drag) return;
      var was = drag.on; drag = null;
      if (was) { draft.ids = Array.prototype.map.call(list.children, function (c) { return c.dataset.id; }); renderPlan(); }
    }
    list.addEventListener("pointerup", end);
    list.addEventListener("pointercancel", end);
  }
  function applyPlan() {
    if (!draft || draft.ids.length < 2) return;
    var ids = draft.ids.slice(), changed = ids.join() !== ST.map(function (z) { return z.id; }).join();
    plan.date = draft.date;
    plan.ids = ids.join() === defaultIds().join() ? null : ids;
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch (e) {}
    closePlan();
    if (changed) {
      state.visited = {}; state.at = 0; save(); // 地點變了：從第一站重新出發
      location.reload();
    } else toast("✅", "已儲存踏查日期");
  }
  function openShare() {
    closeMenu();
    if (cardOpen()) closeCard();
    var box = $("shareBox"), have = ST.filter(function (s) { return (photos[s.id] || []).length; }).length;
    box.innerHTML = "";
    var sx = el("button", "x", "✕"); sx.setAttribute("aria-label", "關閉"); sx.onclick = closeShare;
    box.appendChild(sx);
    box.appendChild(el("h3", "", "家長分享圖／影片"));
    box.appendChild(el("p", "note", "分享圖：把地圖、每一站的照片和學到的事，做成一張長圖。分享影片：小隊在 3D 地圖上走一圈，路線一段一段畫出來，到站時照片彈出來。都可以直接傳到班級 LINE 群組。" +
      (have ? "目前有 " + have + " 站放了照片。" : "<b>還沒有放照片</b>：在每一站的卡片上點「放照片」。")));
    var lb = el("label", "check", '<input type="checkbox" id="shareOk"> 我確認照片只拍到背影，沒有拍到臉、名牌、書包或水壺上的名字');
    box.appendChild(lb);
    // 踏查日期：在「出發設定」選（沒選就用今天），這裡只顯示
    var dayRow = el("div", "dayPick", '<span class="lb">踏查日期</span> <span>' + walkDateText() + '</span> <button class="btn gray" id="dayEdit">修改</button>');
    box.appendChild(dayRow);
    dayRow.querySelector("button").onclick = function () { closeShare(); openPlan(); };
    // 背景音樂：內建合成音樂（沒有版權問題）／老師自己選的音樂檔（版權由老師確認）／不要音樂
    var mus = el("div", "musicPick");
    mus.innerHTML = '<div class="lb">影片背景音樂</div>' +
      '<label><input type="radio" name="mus" value="builtin"> 內建輕快音樂（沒有版權問題）</label>' +
      '<label><input type="radio" name="mus" value="file"> 我的音樂檔（mp3、m4a、wav）<span id="musName"></span></label>' +
      '<label><input type="radio" name="mus" value="none"> 不要音樂</label>' +
      '<input type="file" id="musFile" accept="audio/*,.mp3,.m4a,.wav,.ogg" hidden>' +
      '<div class="note small" id="musNote"></div>';
    box.appendChild(mus);
    Array.prototype.forEach.call(mus.querySelectorAll("input[name=mus]"), function (r) {
      r.checked = r.value === filmMusic.mode;
      r.onchange = function () {
        filmMusic.mode = r.value;
        if (r.value === "file" && !filmMusic.buf) $("musFile").click();
        musRefresh();
      };
    });
    $("musFile").onchange = function () {
      var f = this.files && this.files[0];
      if (!f) { if (!filmMusic.buf) { filmMusic.mode = "builtin"; mus.querySelector("input[value=builtin]").checked = true; } musRefresh(); return; }
      f.arrayBuffer().then(function (ab) { filmMusic.buf = ab; filmMusic.name = f.name; filmMusic.mode = "file"; musRefresh(); });
    };
    function musRefresh() {
      mus.querySelector("input[value=" + filmMusic.mode + "]").checked = true;
      $("musName").textContent = filmMusic.buf ? "：" + filmMusic.name : "";
      $("musNote").textContent = filmMusic.mode === "file"
        ? "請確認這首音樂可以在班級群組分享（自己錄的、授權免費的音樂比較安心）。音樂會自動剪成影片長度，結尾淡出。" + (filmMusic.buf ? "" : "還沒選檔案，按上面的選項再選一次。")
        : filmMusic.mode === "none" ? "影片沒有聲音。" : "";
      if (filmMusic.mode === "file" && !filmMusic.buf) $("musNote").textContent = "請選一個音樂檔。";
    }
    musRefresh();
    var row = el("div", "row");
    var mk = el("button", "btn", "做分享圖");
    var mv = el("button", "btn", "做分享影片（約 " + filmLength() + " 秒）");
    var cl = el("button", "btn gray", "關閉");
    cl.onclick = closeShare;
    mv.onclick = function () {
      if (!$("shareOk").checked) { toast(ART.think(), "請先勾選確認：照片只拍到背影。"); return; }
      closeShare(); startFilm();
    };
    row.style.flexWrap = "wrap";
    row.appendChild(mk); row.appendChild(mv); row.appendChild(cl);
    box.appendChild(row);
    var out = el("div", "out");
    box.appendChild(out);
    mk.onclick = function () {
      if (!$("shareOk").checked) { toast(ART.think(), "請先勾選確認：照片只拍到背影。"); return; }
      mk.disabled = true; mk.textContent = "做圖中…"; making = true;
      makePoster().then(function (cv) {
        making = false;
        mk.disabled = false; mk.textContent = "重新做一次";
        out.innerHTML = "";
        var url = cv.toDataURL("image/jpeg", 0.88);
        var im = el("img"); im.src = url; im.alt = "家長分享圖";
        out.appendChild(im);
        cv.toBlob(function (b) { cv._blob = b; }, "image/jpeg", 0.88);
        var give = el("button", "btn", "傳到 LINE（分享）／下載");
        give.onclick = function () { givePoster(cv); };
        out.insertBefore(give, im);
      });
    };
    $("share").classList.add("show");
  }
  var making = false;
  function closeShare() { if (!making) $("share").classList.remove("show"); }
  // 彈跳視窗：× 、Esc、點外面都能關（做圖中暫時不能關）
  $("share").addEventListener("click", function (e) { if (e.target === $("share")) closeShare(); });
  $("plan").addEventListener("click", function (e) { if (e.target === $("plan")) closePlan(); });
  document.addEventListener("keydown", function (e) {
    var tag = document.activeElement && document.activeElement.tagName;
    if (tour.on && e.code === "Space" && tag !== "INPUT" && tag !== "BUTTON") { e.preventDefault(); $("tourPause").click(); return; }
    if (tour.on && (e.key === "h" || e.key === "H")) { document.body.classList.toggle("capture"); return; }
    if (e.key !== "Escape") return;
    if ($("film").classList.contains("show")) { if (!film.on) closeFilm(); }
    else if ($("intro").classList.contains("show")) closeIntro();
    else if (tour.on) { stopTour(); closeCard(); }
    else if ($("plan").classList.contains("show")) closePlan();
    else if ($("share").classList.contains("show")) closeShare();
    else if (cardOpen()) closeCard();
    else closeMenu();
  });
  function givePoster(cv) {
    if (cv._blob) giveFile(cv._blob, "jpg", "圖片"); else cv.toBlob(function (b) { giveFile(b, "jpg", "圖片"); }, "image/jpeg", 0.88);
  }
  // 分享到 LINE（手機、iPad 的分享選單），不能分享就下載
  function giveFile(blob, ext, what) {
    var d = walkDate(), fname = "community-walk-" + d.y + "-" + d.m + "-" + d.d + "." + ext;
    function download(blob) {
      try {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        toast(ART.check(), "已經存成" + what + "，可以傳到班級群組了。");
      } catch (e) { toast(ART.think(), "這台裝置不能存檔，可以長按上面的" + what + "儲存。"); }
    }
    if (!blob) { toast(ART.think(), "這台裝置不能存檔，可以長按上面的" + what + "儲存。"); return; }
    var file = null;
    try { file = new File([blob], fname, { type: blob.type }); } catch (e) {}
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(function (err) { if (!err || err.name !== "AbortError") download(blob); });
    } else download(blob);
  }

  /* ---------- 家長分享影片（像 Relive 那樣的 3D 飛行影片） ----------
   * 直接錄這張 3D 地圖：先看全圖和標題 → 小隊一站一站走，路線一段一段畫出來 → 到站時照片彈出來 →
   * 最後回到全圖「我們走過 N 個地方」。在老師的電腦上做好，下載或傳到 LINE，照片不會上傳到網路。
   * 時間長短：FILM_SPEED（走路速度，站上寫 filmSlow 可再放慢）、FILM.intro／hold／photo／empty／recall／outro（秒）。 */
  var FILM_W = 1080, FILM_H = 1080, FILM_SPEED = 16;
  var RECALL_SC = 2.0; // 回顧時名稱泡泡的放大倍數（鏡頭距離會自動配合，讓全部都在畫面內）
  var RECALL_MOVE = 5; // 回顧：鏡頭移動的秒數，後面是定格
  var FILM = { intro: 3.5, hold: 1.5, photo: 2.4, empty: 1.5, recall: 8, outro: 7 }; // hold：小隊停好後幾秒才出現照片；recall：回到學校後鏡頭飛到學校和三玉宮中間，各地點上方出現名稱泡泡
  var FONT = "'PingFang TC','Microsoft JhengHei','Noto Sans TC',sans-serif";
  var film = { on: false };
  // 路線的彩帶：沿著路線鋪一條橘色的帶子，影片裡一段一段畫出來
  var ribbon = (function () {
    var STEP = 0.4, n = Math.ceil(total / STEP), pos = [];
    for (var j = 0; j < n; j++) {
      var a = pointAt(j * STEP), b = pointAt(Math.min(total, (j + 1) * STEP));
      var nx = -a.d.z * 0.45, nz = a.d.x * 0.45, y = 0.16;
      var A = [a.p.x + nx, y, a.p.z + nz], B = [a.p.x - nx, y, a.p.z - nz], C = [b.p.x + nx, y, b.p.z + nz], D = [b.p.x - nx, y, b.p.z - nz];
      pos.push.apply(pos, A.concat(B, C, B, D, C));
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe8704a, side: THREE.DoubleSide, toneMapped: false }));
    m.userData.step = STEP;
    m.visible = false;
    m.renderOrder = 2;
    scene.add(m);
    return m;
  })();
  function showRibbon(s) { ribbon.geometry.setDrawRange(0, Math.max(0, Math.floor(s / ribbon.userData.step)) * 6); }

  function filmLength() {
    var t = FILM.intro + FILM.recall + FILM.outro;
    ST.forEach(function (stn, k) {
      if (k > 0) t += Math.abs(cum[stn.at] - cum[ST[k - 1].at]) / (FILM_SPEED * (stn.filmSlow || 1)) + 0.25;
      var n = (photos[stn.id] || []).length;
      t += FILM.hold + (n ? n * FILM.photo : FILM.empty);
    });
    return Math.round(t);
  }
  function pickMime() {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    var list = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    for (var j = 0; j < list.length; j++) { try { if (MediaRecorder.isTypeSupported(list[j])) return list[j]; } catch (e) {} }
    return null;
  }

  var WC_CONFIG = { codec: "avc1.640028", width: FILM_W, height: FILM_H, bitrate: 6000000, framerate: 30 };
  /* ---------- 影片的背景音樂 ----------
   * 內建音樂：用 Web Audio 當場合成（C 大調五聲音階的小旋律、和弦、低音），沒有用任何現成音樂，所以沒有版權問題。
   * 老師的音樂檔：解碼後循環、剪成影片長度。兩種都先用 OfflineAudioContext 算好整段，再用 AudioEncoder 轉成 AAC 放進 MP4。 */
  var filmMusic = { mode: "builtin", buf: null, name: "" };
  var AUDIO_RATE = 44100;
  // 優先 AAC（所有播放器、iPhone、LINE 都能播）；這台電腦的瀏覽器不能編 AAC 時退而用 Opus（Chrome、新版 Safari 能播，舊播放器可能沒聲音）
  var AUDIO_CFGS = [
    { name: "aac", cfg: { codec: "mp4a.40.2", sampleRate: AUDIO_RATE, numberOfChannels: 2, bitrate: 128000 } },
    { name: "opus", cfg: { codec: "opus", sampleRate: AUDIO_RATE, numberOfChannels: 2, bitrate: 128000 } }
  ];
  var audioPick = null; // 這次錄影選到的 { name, cfg }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function synthMusic(ctx, dur) {
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, 0);
    master.gain.linearRampToValueAtTime(0.9, 1.2);
    master.gain.setValueAtTime(0.9, Math.max(1.3, dur - 3));
    master.gain.linearRampToValueAtTime(0.0001, dur);
    var comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    function note(t, midi, len, type, vol) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = mtof(midi);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + len + 0.05);
    }
    var beat = 60 / 104, bars = [
      { root: 48, tri: [60, 64, 67], mel: [76, 79, 81, 79, 76, 74, 72, 74] },   // C
      { root: 45, tri: [57, 60, 64], mel: [81, 79, 76, 79, 81, 84, 81, 79] },   // Am
      { root: 41, tri: [57, 60, 65], mel: [77, 81, 84, 81, 77, 76, 74, 72] },   // F
      { root: 43, tri: [59, 62, 67], mel: [79, 83, 79, 74, 79, 83, 86, 83] }    // G
    ];
    var barLen = beat * 4, n = Math.ceil(dur / barLen);
    for (var b = 0; b < n; b++) {
      var bar = bars[b % 4], t0 = b * barLen;
      bar.tri.forEach(function (m) { note(t0, m, barLen * 0.95, "triangle", 0.05); });          // 柔和的和弦墊底
      [0, 1, 2, 3].forEach(function (i) { note(t0 + i * beat, i % 2 ? bar.root + 7 : bar.root, beat * 0.8, "sine", 0.2); }); // 低音
      bar.mel.forEach(function (m, i) { note(t0 + i * beat / 2, m, beat * 0.45, "triangle", 0.13); }); // 旋律（像music box）
    }
  }
  function renderMusic(dur) {
    var frames = Math.ceil(dur * AUDIO_RATE);
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new Off(2, frames, AUDIO_RATE);
    if (filmMusic.mode === "file" && filmMusic.buf) {
      var AC = window.AudioContext || window.webkitAudioContext, dec = new AC();
      return new Promise(function (ok, no) { dec.decodeAudioData(filmMusic.buf.slice(0), ok, no); }).then(function (ab) {
        try { dec.close(); } catch (e) {}
        var src = ctx.createBufferSource(); src.buffer = ab; src.loop = true;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, 0);
        g.gain.linearRampToValueAtTime(0.85, 1);
        g.gain.setValueAtTime(0.85, Math.max(1.1, dur - 3));
        g.gain.linearRampToValueAtTime(0.0001, dur);
        src.connect(g); g.connect(ctx.destination); src.start(0);
        return ctx.startRendering();
      });
    }
    synthMusic(ctx, dur);
    return ctx.startRendering();
  }
  // 把算好的聲音切成小段，交給 AudioEncoder，再放進 MP4
  function encodeMusic(abuf, muxer) {
    return new Promise(function (ok, no) {
      var err = null;
      var enc = new AudioEncoder({
        output: function (chunk, meta) { try { muxer.addAudioChunk(chunk, meta); } catch (e) { err = e; } },
        error: function (e) { err = e; }
      });
      enc.configure(audioPick.cfg);
      var ch0 = abuf.getChannelData(0), ch1 = abuf.numberOfChannels > 1 ? abuf.getChannelData(1) : ch0, N = abuf.length, BLK = 4096;
      for (var i = 0; i < N; i += BLK) {
        var n = Math.min(BLK, N - i), data = new Float32Array(n * 2);
        data.set(ch0.subarray(i, i + n), 0); data.set(ch1.subarray(i, i + n), n);
        var ad = new AudioData({ format: "f32-planar", sampleRate: AUDIO_RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / AUDIO_RATE * 1e6), data: data });
        enc.encode(ad); ad.close();
      }
      enc.flush().then(function () { enc.close(); err ? no(err) : ok(); }, no);
    });
  }

  function startFilm() {
    var wcCfg = null;
    var pre = (window.VideoEncoder && window.VideoFrame && window.Mp4Muxer) ? VideoEncoder.isConfigSupported(WC_CONFIG).then(function (r) { return r && r.supported ? r.config : null; }).catch(function () { return null; }) : Promise.resolve(null);
    pre.then(function (cfg) {
      wcCfg = cfg;
      if (!cfg || filmMusic.mode === "none" || !window.AudioEncoder || !window.AudioData || !(window.OfflineAudioContext || window.webkitOfflineAudioContext)) { startFilm2(cfg, false); return; }
      audioPick = null;
      AudioEncoder.isConfigSupported(AUDIO_CFGS[0].cfg).then(function (r) {
        if (r && r.supported) { audioPick = AUDIO_CFGS[0]; return; }
        return AudioEncoder.isConfigSupported(AUDIO_CFGS[1].cfg).then(function (r2) { if (r2 && r2.supported) audioPick = AUDIO_CFGS[1]; });
      }).catch(function () {}).then(function () { startFilm2(cfg, !!audioPick); });
    });
  }
  function startFilm2(wcCfg, withAudio) {
    var mime = wcCfg ? "video/mp4" : pickMime();
    if (!mime) { filmError("這台電腦的瀏覽器不能錄影片。請用電腦上的 Chrome，或 iPad 的 Safari 再試一次。"); return; }
    making = true;
    var urls = [];
    ST.forEach(function (stn, k) { (photos[stn.id] || []).forEach(function (u, j) { urls.push([k, j, u]); }); });
    Promise.all(urls.map(function (x) { return loadImg(x[2]).then(function (im) { return [x[0], x[1], im]; }); })).then(function (got) {
      var imgs = ST.map(function () { return []; });
      got.forEach(function (x) { if (x[2]) imgs[x[0]][x[1]] = x[2]; });
      imgs = imgs.map(function (l) { return l.filter(Boolean); });
      if (tour.on) stopTour();
      if (cardOpen()) closeCard();
      closeMenu();
      var cv = document.createElement("canvas");
      cv.width = FILM_W; cv.height = FILM_H;
      film = {
        on: true, speed: 1, cv: cv, c: cv.getContext("2d"), imgs: imgs, plan: filmPlan(), boxes: filmBoxes(), k: 0, phase: "intro", t: 0, T: 0, len: filmLength(),
        keep: { s: walkS, yaw: yaw, yawView: yawView, camMode: camMode }, chunks: [], mime: mime, cancelled: false, wc: wcCfg
      };
      filmBox("making");
      camMode = "follow";
      offNow = 0;
      renderer.setSize(FILM_W, FILM_H, false);
      camera.clearViewOffset();
      camera.aspect = FILM_W / FILM_H; camera.fov = 45; camera.updateProjectionMatrix();
      walkS = walkTarget = cum[ST[0].at]; walking = false; arriveCb = null;
      ribbon.visible = true; showRibbon(0);
      first = true; // 鏡頭直接跳到全圖，不從現在的位置飛過去
      // 優先用 WebCodecs + mp4-muxer：做出來的 MP4 有完整的時間索引，播放器可以拉進度條。
      // MediaRecorder 做的檔沒有索引（片段式 MP4／WebM 沒有長度），下載後拉不了進度條，只當備用。
      if (film.wc) {
        try {
          var muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: "avc", width: FILM_W, height: FILM_H }, audio: withAudio ? { codec: audioPick.name, numberOfChannels: 2, sampleRate: AUDIO_RATE } : undefined, fastStart: "in-memory" });
          var enc = new VideoEncoder({
            output: function (chunk, meta) { try { muxer.addVideoChunk(chunk, meta); } catch (e) { film.encErr = film.encErr || e; } },
            error: function (e) { film.encErr = e; }
          });
          enc.configure(film.wc);
          film.muxer = muxer; film.enc = enc; film.nFrame = 0;
          var musicFailed = false;
          film.rec = {
            stop: function () {
              var f = film;
              if (f.cancelled) { try { enc.close(); } catch (e) {} return; }
              var dur = (f.lastTs || f.T) / 1e6 + 0.1;
              enc.flush().then(function () {
                if (!withAudio) return;
                return renderMusic(dur).then(function (abuf) { return encodeMusic(abuf, muxer); }).catch(function (e) {
                  // 音樂出錯就放棄音樂，影片還是要能存
                  console.warn("music failed", e);
                  musicFailed = true;
                  throw e;
                });
              }).then(function () {
                muxer.finalize();
                filmBox("done", new Blob([muxer.target.buffer], { type: "video/mp4" }), withAudio && audioPick.name === "opus" ? "這台電腦的瀏覽器不能做 AAC 聲音，背景音樂用了 Opus 格式：電腦的 Chrome 和新版 iPhone 能播，有些舊播放器可能沒有聲音。要傳給家長，建議用 Windows／Mac 版 Chrome 或 iPad 的 Safari 做。" : "");
              }).catch(function (e) {
                if (musicFailed) { filmError("背景音樂做不出來（" + (e && e.message || e) + "）。請在設定選「不要音樂」，或換一個音樂檔再試一次。"); }
                else filmError("影片存檔時出錯：" + (e && e.message || e));
              });
            }
          };
          return;
        } catch (e) { film.wc = null; film.muxer = null; film.enc = null; }
      }
      var stream = cv.captureStream(30);
      var rec;
      try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 }); }
      catch (e) { endFilm(); filmError("這台電腦不能錄影片（" + e.message + "）。請用電腦上的 Chrome 再試一次。"); return; }
      film.rec = rec;
      rec.ondataavailable = function (e) { if (e.data && e.data.size) film.chunks.push(e.data); };
      rec.onstop = function () {
        var f = film;
        if (f.cancelled) return;
        var blob = new Blob(f.chunks, { type: f.mime.split(";")[0] });
        filmBox("done", blob);
      };
      rec.start(1000);
    });
  }
  // 把這一幀交給編碼器；時間戳用影片自己的時間（不是現實時間），電腦慢也不會讓影片變卡
  function filmEncode() {
    var f = film;
    if (!f.enc) return;
    if (f.encErr) { f.cancelled = true; var m = f.encErr.message; f.encErr = null; endFilm(); closeFilm(); filmError("影片編碼出錯：" + m); return; }
    if (f.enc.encodeQueueSize > 6) return; // 編碼來不及就略過這一幀
    if (f.T0 == null) f.T0 = f.T; // MP4 的第一幀時間一定要是 0
    var fr = new VideoFrame(f.cv, { timestamp: Math.round((f.T - f.T0) * 1e6), duration: 33333 });
    f.lastTs = Math.round((f.T - f.T0) * 1e6);
    f.enc.encode(fr, { keyFrame: f.nFrame % 60 === 0 });
    fr.close();
    f.nFrame++;
  }
  function endFilm() {
    var k = film.keep;
    film.on = false;
    making = false;
    ribbon.visible = false;
    walking = false; arriveCb = null;
    if (k) { walkS = walkTarget = k.s; yaw = k.yaw; yawView = k.yawView; camMode = k.camMode; }
    first = true;
    onResize();
    refresh();
  }
  function cancelFilm() {
    if (!film.on) return;
    film.cancelled = true;
    try { film.rec.stop(); } catch (e) {}
    endFilm();
    closeFilm();
  }

  // 每一幀：照時間表推進（開場 → 走路 → 到站看照片 → … → 結尾）
  function filmTick(dt) {
    var f = film;
    f.t += dt; f.T += dt; f.dt = dt;
    if (f.phase === "intro" && f.t > FILM.intro) { f.phase = "arrive"; f.t = 0; }
    else if (f.phase === "arrive") {
      var n = f.imgs[f.k].length, stay = FILM.hold + (n ? n * FILM.photo : FILM.empty);
      if (f.t > stay) {
        if (f.k + 1 >= ST.length) { f.phase = "recall"; f.t = 0; }
        else {
          f.k++; f.phase = "walk"; f.t = 0; f.speed = ST[f.k].filmSlow || 1;
          walkTarget = cum[ST[f.k].at]; walking = true;
          arriveCb = function () { if (film.on) { film.phase = "arrive"; film.t = 0; } };
        }
      }
    } else if (f.phase === "recall" && f.t > FILM.recall) {
      f.phase = "outro"; f.t = 0;
    } else if (f.phase === "outro" && f.t > FILM.outro) {
      f.phase = "end";
      try { f.rec.stop(); } catch (e) {}
      endFilm();
      return;
    }
    showRibbon(walkS);
    var bar = $("filmBar");
    if (bar) bar.style.width = Math.min(100, f.T / f.len * 100) + "%";
  }
  /* 影片鏡頭（空拍機）。原則：要看得到「建築正面」和「小隊」。
   * 到站：鏡頭在小隊背後（和建築相反的那一側），從高處往下看：小隊在前面、建築正面在後面。
   *       建築在馬路右邊，鏡頭就在小隊左邊。
   * 走路：和上一站在同一側（角度差小於 FILM_SAME）就不轉，空拍機水平移動；
   *       換邊時走到一半才慢慢繞到下一站的位置，繞得多就先拉高、從小隊頭頂繞過去；
   *       站上寫了 filmChase 的（data/tour.js），走路時先跟在小隊後面，快到站才轉過去。
   * 鏡頭被別的建築擋住時自動升高（filmPitch，用 filmBoxes 檢查）。 */
  var FILM_SAME = 0.5;  // 兩站的視角差小於這個弧度（約 29 度）就視為同一側，鏡頭不轉
  var FILM_TURN = 1.0;  // 鏡頭每秒最多轉幾弧度
  function filmPlan() {
    var prev = null;
    return ST.map(function (stn, k) {
      // 學校（含「回到學校」）看的是校舍本身
      var fb = ALL.indexOf(stn); // fb 是 ALL 的編號（影片的遮擋檢查用所有建築）
      if (stn.kind === "school" && (stn.noBuilding || !allB[fb])) fb = ALL.findIndex(function (z, j) { return z.kind === "school" && !z.noBuilding && allB[j]; });
      var A = pts[stn.at], B = fb >= 0 && allB[fb] ? allB[fb].position : new THREE.Vector3(stn.pos[0], 0, stn.pos[1]);
      var yw = Math.atan2(A.x - B.x, A.z - B.z);
      if (stn.filmView && stn.filmView.yaw != null) yw = prev != null ? angTo(prev, stn.filmView.yaw) : stn.filmView.yaw; // 站上指定視角
      else if (prev != null) yw = Math.abs(angTo(prev, yw) - prev) < FILM_SAME ? prev : angTo(prev, yw);
      prev = yw;
      return { yaw: yw, A: A, B: B, fb: fb };
    });
  }
  function filmBoxes() {
    return allB.map(function (g) { g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g); });
  }
  var filmRay = new THREE.Ray(), filmHit = new THREE.Vector3();
  function blockedBy(boxes, skip, from, to) {
    var len = from.distanceTo(to);
    filmRay.origin.copy(from); filmRay.direction.copy(to).sub(from).normalize();
    for (var j = 0; j < boxes.length; j++) {
      if (j === skip || boxes[j].containsPoint(from)) continue; // 起點已經在框裡的（例如公園的大框）不算擋住
      var h = filmRay.intersectBox(boxes[j], filmHit);
      if (h && h.distanceTo(from) < len) return true;
    }
    return false;
  }
  function camAt(tgt, yw, py, d) {
    return new THREE.Vector3(tgt.x + Math.sin(yw) * Math.cos(py) * d, tgt.y + Math.sin(py) * d, tgt.z + Math.cos(yw) * Math.cos(py) * d);
  }
  // 從想要的仰角開始往上試，直到鏡頭到小隊、鏡頭到建築中間沒有別的建築擋住
  function filmPitch(tgt, yw, py, d, pl, seeBuilding) {
    var sq = new THREE.Vector3(kid.position.x, 1.5, kid.position.z), bd = new THREE.Vector3(pl.B.x, 2.5, pl.B.z);
    // 先連「建築有沒有被別的擋住」一起檢查，最多只升 0.3 弧度（屋外的樹、車也算在框裡，不然會一直升到幾乎俯視）；
    // 還是不行，就只檢查鏡頭到小隊有沒有被擋
    for (var pass = seeBuilding ? 0 : 1; pass < 2; pass++) {
      for (var q = py, lim = pass ? 1.3 : py + 0.3; q < lim; q += 0.08) {
        var cp = camAt(tgt, yw, q, d);
        // 鏡頭到小隊：連這一站的建築也要算（不能鑽進自己要看的建築）
        if (!blockedBy(film.boxes, -1, sq, cp) && !(pass === 0 && blockedBy(film.boxes, pl.fb, cp, bd))) return q;
      }
    }
    return 1.3;
  }
  // 到站時，小隊和建築都要放進畫面（下方留給站名橫幅）：放不進去就把鏡頭往後退
  var fitCam = new THREE.PerspectiveCamera(45, 1, 0.1, 600), fitV = new THREE.Vector3();
  function filmFit(tgt, yw, py, d0, pl) {
    var bx = film.boxes[pl.fb];
    if (!bx || ALL[pl.fb].kind === "school") return d0; // 校舍太大，不用特別退後
    var c = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), top = bx.max.y, pts4 = [[pl.A.x, 0, pl.A.z], [pl.A.x, 2.2, pl.A.z], [c.x, 0.5, c.z]];
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { pts4.push([c.x + a * sz.x * 0.3, top, c.z + b * sz.z * 0.3]); }); });
    for (var d = d0; d < d0 * 1.25; d += 1) {
      fitCam.position.copy(camAt(tgt, yw, py, d)); fitCam.lookAt(tgt); fitCam.updateMatrixWorld(true);
      var ok = pts4.every(function (q) { fitV.set(q[0], q[1], q[2]).project(fitCam); return Math.abs(fitV.x) < 0.88 && fitV.y > -0.7 && fitV.y < 0.9; });
      if (ok) return d;
    }
    return d0 * 1.25;
  }
  // 回顧路線的鏡頭：從學校慢慢移到「走過的地點圍出的範圍」的底邊中央上空，斜俯（從南邊往北看），
  // 距離自動算到「所有名稱泡泡和建築都在畫面內」。順序、地點不同都適用（只看走過的地點的位置）。
  var RECALL_PY = 0.85;
  function recallView() {
    var lo = new THREE.Vector3(1e9, 0, 1e9), hi = new THREE.Vector3(-1e9, 0, -1e9);
    ST.forEach(function (z) { lo.x = Math.min(lo.x, z.pos[0]); hi.x = Math.max(hi.x, z.pos[0]); lo.z = Math.min(lo.z, z.pos[1]); hi.z = Math.max(hi.z, z.pos[1]); });
    var tgt = new THREE.Vector3((lo.x + hi.x) / 2, 2, (lo.z + hi.z) / 2 + 1);
    var pts5 = [];
    ST.forEach(function (z, k) {
      var hw = 3.3 * RECALL_SC * signs[k].ctx.canvas.width / 640; // 名稱泡泡半寬（跟畫面上放大的倍數一致）
      var hy = z.noBuilding ? 4.6 : z.kind === "river" ? 4.6 : 9;
      [-1, 1].forEach(function (a) { pts5.push([z.pos[0] + a * hw, hy + 2.2, z.pos[1]], [z.pos[0] + a * hw, hy - 1.2, z.pos[1]]); });
      pts5.push([z.pos[0], 0, z.pos[1]]);
    });
    var d = 40;
    for (; d < 260; d += 2) {
      fitCam.aspect = 1; fitCam.updateProjectionMatrix();
      fitCam.position.copy(camAt(tgt, 0, RECALL_PY, d)); fitCam.lookAt(tgt); fitCam.updateMatrixWorld(true);
      var ok = pts5.every(function (q) { fitV.set(q[0], q[1], q[2]).project(fitCam); return Math.abs(fitV.x) < 0.88 && fitV.y > -0.8 && fitV.y < 0.8; });
      if (ok) break;
    }
    return { tgt: tgt, d: d, py: RECALL_PY, pos: camAt(tgt, 0, RECALL_PY, d) };
  }
  function filmCam() {
    var f = film, tgt, d, py, yw = BASE_YAW, dt = f.dt || 0.033, lift = 0;
    if (f.phase === "recall") {
      // 回顧路線：鏡頭從最後一站（學校）出發，約 5 秒慢慢移到三角形底邊中央上空，之後定格；名稱泡泡一個一個浮現
      var rc = f.recall;
      if (!rc) { rc = f.recall = recallView(); rc.fromT = camTarget.clone(); rc.fromP = camPos.clone(); }
      var u = Math.max(0, Math.min(1, f.t / RECALL_MOVE)); u = u * u * (3 - 2 * u);
      f.dV = null; f.pyV = rc.py; f.yawV = 0;
      return { tgt: rc.fromT.clone().lerp(rc.tgt, u), pos: rc.fromP.clone().lerp(rc.pos, u) };
    } else if (f.phase === "intro" || f.phase === "outro" || f.phase === "end") {
      // 開場、結尾：看全圖（高處）；結尾飛到路線三角形的正中間俯拍
      tgt = f.phase === "intro" ? new THREE.Vector3(-2, 0, -6) : new THREE.Vector3(-2, 0, 2); d = f.phase === "intro" ? 108 : 100; py = f.phase === "intro" ? 1.05 : 1.3;
      f.pyV = py;
      // 開場後半在高處先轉到第一站的方向，再俯衝下去，才不會從校舍側面切進去
      if (f.phase === "intro" && f.t > 1) yw = f.plan[0].yaw;
    } else {
      var pl = f.plan[f.k], prev = f.k > 0 ? f.plan[f.k - 1] : null, st = ST[f.k];
      var s0 = f.k > 0 ? cum[ST[f.k - 1].at] : 0, s1 = cum[st.at];
      var p = f.phase === "walk" ? Math.max(0, Math.min(1, (walkS - s0) / ((s1 - s0) || 1))) : 1;
      var w = ease((p - 0.35) / 0.65); // 目標點、距離從「跟著小隊」慢慢變成「小隊和建築中間」
      var vw = st.filmView || {}, fr = vw.focus != null ? vw.focus : 0.25;
      var focus = new THREE.Vector3(pl.A.x + (pl.B.x - pl.A.x) * fr, 2, pl.A.z + (pl.B.z - pl.A.z) * fr);
      tgt = new THREE.Vector3(kid.position.x, 1.3, kid.position.z).lerp(focus, w);
      // 小隊離建築越遠，鏡頭拉越遠，兩個才同時放得進畫面
      var dA = vw.d || 17 + Math.max(0, pl.A.distanceTo(pl.B) - 8) * 0.7, pA = vw.pitch || 0.52;
      if (!vw.d && w > 0.5) dA = filmFit(focus, pl.yaw, pA, dA, pl);
      d = 13 + (dA - 13) * w; py = 0.45 + (pA - 0.45) * w;
      if (f.phase === "walk" && prev) {
        // 走路時的方向：先維持上一站的方向，走到一定程度才轉到這一站的方向
        var seg = Math.abs(s1 - s0) / (FILM_SPEED * (st.filmSlow || 1)), rot = Math.abs(angTo(prev.yaw, pl.yaw) - prev.yaw);
        var p0 = Math.max(0, Math.min(0.7, 1 - rot / FILM_TURN / (seg || 1) * 0.8));
        if (st.filmChase) {
          // 空拍機先跟在小隊後面走，走到 60% 才轉過去
          if (p < 0.6) { /* 往回走時「後面」是路線的前方 */ var dd = pointAt(walkS).d, sg1 = s1 < s0 ? -1 : 1; yw = Math.atan2(-dd.x * sg1, -dd.z * sg1); } else yw = pl.yaw;
        } else if (st.filmLead) {
          // 空拍機在小隊前面、面對小隊走，走到 60% 才轉向建築
          if (p < 0.6) { var dl = pointAt(walkS).d, sg2 = s1 < s0 ? -1 : 1; yw = Math.atan2(dl.x * sg2, dl.z * sg2); } else yw = pl.yaw;
        } else yw = p >= p0 ? pl.yaw : prev.yaw;
      } else yw = pl.yaw;
    }
    // 方向用限速慢慢轉（不是直接搬鏡頭位置），不然轉 180 度時鏡頭會直接穿過小隊，看起來像瞬轉
    if (f.yawV == null) f.yawV = yw;
    if (f.tyaw == null || Math.abs(angTo(f.tyaw, yw) - f.tyaw) > 1e-4) {
      f.tyaw = yw; f.rotFrom = f.yawV; f.rotTot = Math.abs(angTo(f.yawV, yw) - f.yawV);
    }
    var dy = angTo(f.yawV, yw) - f.yawV, big = f.phase === "intro" || f.phase === "outro" || f.phase === "end" || f.phase === "recall";
    var cap = (f.phase === "outro" || f.phase === "end" || f.phase === "recall" ? 0.6 : big ? 1.2 : FILM_TURN) * dt;
    f.yawV += Math.max(-cap, Math.min(cap, dy * (1 - Math.pow(0.02, dt))));
    // 轉得多的時候先拉高，從小隊頭頂繞過去（轉到一半最高）
    if (!big && f.rotTot > 0.05) {
      var u = Math.max(0, Math.min(1, 1 - Math.abs(angTo(f.yawV, f.tyaw) - f.yawV) / f.rotTot));
      lift = 0.75 * Math.max(0, Math.min(1, (f.rotTot - 1.2) / 1.2)) * Math.sin(Math.PI * u); // 轉超過約 70 度才開始拉高
    }
    if (!big) {
      var want = filmPitch(tgt, f.yawV, py + lift, d, f.plan[f.k], f.phase === "arrive"); // 被擋住就再升高（到站才檢查建築有沒有被別的擋住）
      if (f.pyV == null) f.pyV = want;
      f.pyV += Math.max(-0.7 * dt, Math.min(2.5 * dt, want - f.pyV)); // 升得快、降得慢
      py = f.pyV;
    }
    if (!big) { if (f.dV == null) f.dV = d; f.dV += Math.max(-6 * dt, Math.min(6 * dt, d - f.dV)); d = f.dV; } else f.dV = null; // 退後、拉近都慢慢來（從全圖俯衝下來時不限速）
    return { tgt: tgt, pos: camAt(tgt, f.yawV, py, d) };
  }
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  function pill(c, x, y, w, h, fill, line) {
    roundRect(c, x, y, w, h, h / 2); c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = 5; c.strokeStyle = line; c.stroke(); }
  }
  // 每一幀：把 3D 畫面和文字、照片畫到影片的畫布上
  function filmFrame() {
    var f = film, c = f.c, W = FILM_W, H = FILM_H, INK = "#3b2f2a";
    c.drawImage(renderer.domElement, 0, 0, W, H);
    c.textBaseline = "middle"; c.textAlign = "left";
    // 左上角：標題
    if (f.phase !== "intro") {
      c.font = "bold 34px " + FONT;
      var tw = c.measureText(TOUR.title).width;
      pill(c, 28, 28, tw + 56, 66, "rgba(255,250,240,.92)", INK);
      c.fillStyle = INK; c.fillText(TOUR.title, 56, 62);
    }
    if (f.phase === "intro" || f.phase === "outro" || f.phase === "end") {
      var a = f.phase === "intro" ? ease(f.t / 0.6) * (1 - ease((f.t - FILM.intro + 0.5) / 0.5)) : ease((f.t - 1.2) / 1.5); // 結尾：鏡頭慢慢拉高，徽章卡片同時淡入
      c.save(); c.globalAlpha = a;
      var bw = 860, bh = f.phase === "intro" ? 300 : 480, bx = (W - bw) / 2, by = (H - bh) / 2 - 40;
      roundRect(c, bx, by, bw, bh, 36); c.fillStyle = "rgba(255,250,240,.95)"; c.fill();
      c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
      c.textAlign = "center"; c.fillStyle = INK;
      if (f.phase === "intro") {
        c.font = "bold 76px " + FONT; c.fillText(TOUR.title, W / 2, by + 105);
        c.font = "38px " + FONT; c.fillStyle = "#7a6656";
        c.fillText((TOUR.subtitle || "") + "　" + walkDateText(), W / 2, by + 185);
        c.fillStyle = "#e8704a"; c.font = "bold 40px " + FONT; c.fillText("出發！", W / 2, by + 245);
      } else {
        c.font = "bold 64px " + FONT; c.fillText("我們走過 " + ST.length + " 個地方！", W / 2, by + 85);
        var per = Math.min(ST.length, 6), sz = 104, gap = 24, rows = Math.ceil(ST.length / per);
        ST.forEach(function (stn, k) {
          var r = Math.floor(k / per), inRow = Math.min(per, ST.length - r * per), col = k - r * per;
          var x0 = W / 2 - (inRow * sz + (inRow - 1) * gap) / 2 + col * (sz + gap), y0 = by + 140 + r * (sz + 20);
          var pop = ease((f.t - 2.4 - k * 0.2) / 0.3);
          if (pop <= 0) return;
          c.save(); c.translate(x0 + sz / 2, y0 + sz / 2); c.scale(pop, pop);
          c.beginPath(); c.arc(0, 0, sz / 2, 0, Math.PI * 2); c.fillStyle = "#cfeeda"; c.fill();
          c.lineWidth = 5; c.strokeStyle = "#3f9b5f"; c.stroke();
          var ic = signs[k] && signs[k].icon;
          if (ic && ic.complete && ic.naturalWidth) c.drawImage(ic, -sz * 0.32, -sz * 0.32, sz * 0.64, sz * 0.64);
          c.restore();
        });
        c.font = "26px " + FONT; c.fillStyle = "#7a6656";
        c.fillText("照片只拍孩子的背影。請只分享在班級群組，不要轉貼到公開的地方。", W / 2, by + bh - 40);
      }
      c.restore();
      return;
    }
    if (f.phase === "recall") return; // 只有左上角標題，名稱泡泡是 3D 畫面裡的站牌
    var stn = ST[f.k];
    if (f.phase === "walk") {
      // 下方：要去哪裡
      c.font = "bold 40px " + FONT;
      var lb = "前往第 " + (f.k + 1) + " 站：" + stn.name, lw = c.measureText(lb).width;
      pill(c, (W - lw) / 2 - 40, H - 120, lw + 80, 76, "rgba(255,250,240,.92)", INK);
      c.fillStyle = INK; c.textAlign = "center"; c.fillText(lb, W / 2, H - 82);
      return;
    }
    // 到站：下方站名橫幅、上方照片一張一張彈出來
    var inA = ease(f.t / 0.5);
    c.save(); c.globalAlpha = inA;
    c.font = "bold 58px " + FONT;
    var nw = c.measureText(stn.name).width, bw2 = nw + 220, bx2 = (W - bw2) / 2, by2 = H - 150 + (1 - inA) * 40;
    pill(c, bx2, by2, bw2, 104, "#ffd2b8", "#e8704a");
    c.beginPath(); c.arc(bx2 + 62, by2 + 52, 36, 0, Math.PI * 2); c.fillStyle = "#e8704a"; c.fill();
    c.fillStyle = "#fff"; c.font = "bold 38px " + FONT; c.textAlign = "center"; c.fillText(String(f.k + 1), bx2 + 62, by2 + 54);
    var ic2 = signs[f.k] && signs[f.k].icon;
    if (ic2 && ic2.complete && ic2.naturalWidth) c.drawImage(ic2, bx2 + 108, by2 + 22, 60, 60);
    c.fillStyle = INK; c.font = "bold 58px " + FONT; c.textAlign = "left"; c.fillText(stn.name, bx2 + 180, by2 + 55);
    c.restore();
    var list = f.imgs[f.k];
    if (!list.length) return;
    var pt = f.t - FILM.hold, j = Math.min(list.length - 1, Math.floor(pt / FILM.photo));
    if (pt < 0) return;
    var lt = pt - j * FILM.photo, im = list[j];
    var pw = 760, ph = Math.round(Math.max(380, Math.min(560, pw * im.height / im.width)));
    var sc2 = 0.6 + 0.4 * ease(lt / 0.35), tilt = (j % 2 ? 1 : -1) * 0.03;
    var out = j < list.length - 1 ? ease((lt - FILM.photo + 0.3) / 0.3) : 0;
    c.save();
    c.globalAlpha = Math.min(1, lt / 0.2) * (1 - out);
    c.translate(W / 2, 130 + ph / 2 + 20); c.rotate(tilt); c.scale(sc2, sc2);
    c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 30; c.shadowOffsetY = 10;
    roundRect(c, -pw / 2 - 18, -ph / 2 - 18, pw + 36, ph + 36, 24); c.fillStyle = "#fffaf0"; c.fill();
    c.shadowColor = "transparent";
    coverDraw(c, im, -pw / 2, -ph / 2, pw, ph, 14);
    c.restore();
  }

  // 影片的視窗：做的時候看預覽和進度（只能按「取消」）；做好後播放、傳到 LINE 或下載
  function filmBox(mode, blob, warn) {
    var box = $("filmBox");
    box.innerHTML = "";
    if (mode === "making") {
      box.appendChild(el("h3", "", "正在做家長分享影片…"));
      box.appendChild(el("p", "note", "大約 " + film.len + " 秒。做的時候<b>不要切換視窗或關掉網頁</b>，影片才不會中斷。"));
      film.cv.className = "filmPrev";
      box.appendChild(film.cv);
      var pb = el("div", "filmProg", '<div id="filmBar"></div>');
      box.appendChild(pb);
      var row = el("div", "row");
      var cc = el("button", "btn gray", "取消");
      cc.onclick = cancelFilm;
      row.appendChild(cc);
      box.appendChild(row);
    } else {
      var x = el("button", "x", "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = closeFilm;
      box.appendChild(x);
      box.appendChild(el("h3", "", "家長分享影片做好了"));
      var v = document.createElement("video");
      v.controls = true; v.playsInline = true; v.src = URL.createObjectURL(blob); v.className = "filmPrev";
      box.appendChild(v);
      if (warn) box.appendChild(el("p", "note", warn));
      var webm = /webm/.test(blob.type);
      if (webm) box.appendChild(el("p", "note", "這台電腦做出來的是 WebM 格式，iPhone 可能播不了。要給家長看，建議改用 iPad 的 Safari 或新版 Chrome 做（會是 MP4）。"));
      var row2 = el("div", "row");
      var g = el("button", "btn", "傳到 LINE（分享）／下載");
      g.onclick = function () { giveFile(blob, webm ? "webm" : "mp4", "影片"); };
      var cl = el("button", "btn gray", "關閉");
      cl.onclick = closeFilm;
      row2.appendChild(g); row2.appendChild(cl);
      box.appendChild(row2);
    }
    $("film").classList.add("show");
  }
  function closeFilm() {
    if (film.on) return; // 做影片中只能按「取消」
    var v = $("filmBox").querySelector("video");
    if (v) { v.pause(); }
    $("film").classList.remove("show");
  }
  function filmError(msg) {
    var box = $("filmBox");
    box.innerHTML = "";
    var x = el("button", "x", "✕"); x.setAttribute("aria-label", "關閉"); x.onclick = closeFilm;
    box.appendChild(x);
    box.appendChild(el("h3", "", "沒辦法做影片"));
    box.appendChild(el("p", "note", msg));
    $("film").classList.add("show");
  }
  $("film").addEventListener("click", function (e) { if (e.target === $("film")) closeFilm(); });
  // 影片不能在背景錄：切到別的分頁時提醒
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && film.on) toast(ART.think(), "做影片時請留在這個畫面，不然影片會停住。");
  });

  /* ---------- 畫面大小 ---------- */
  function onResize() {
    if (film.on) return; // 做影片時畫面固定 1080×1080
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 58 : 45;
    // 打開地點卡時，把 3D 畫面往左（直式往上）推，讓建築露在卡片旁邊
    applyOffset();
  }
  var offNow = 0; // 0：沒有卡片，1：卡片打開（畫面推到旁邊）；主迴圈裡慢慢變過去
  function applyOffset() {
    var W = innerWidth, H = innerHeight;
    if (offNow > 0.001) {
      if (W >= H) camera.setViewOffset(W, H, W * 0.22 * offNow, 0, W, H);
      else camera.setViewOffset(W, H, 0, H * 0.24 * offNow, W, H);
    } else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", onResize);
  onResize();
  faceStation(state.at); yawView = yaw; // 一打開就面對小隊所在那一站的正面
  // 站牌跑到上面的標題、徽章底下時變淡，不會被擋住看不清楚、也不會擋住按鈕
  var topRects = [];
  function measureTop() {
    topRects = ["title", "stamps"].map(function (id) { var r = $(id) && $(id).getBoundingClientRect(); return r; }).filter(Boolean);
  }
  addEventListener("resize", measureTop);
  measureTop();
  var projV = new THREE.Vector3();
  function fadeUnderTop(sp) {
    projV.copy(sp.position).project(camera);
    var x = (projV.x + 1) / 2 * innerWidth, y = (1 - projV.y) / 2 * innerHeight, hit = false;
    topRects.forEach(function (r) { if (x > r.left - 60 && x < r.right + 60 && y < r.bottom + 30) hit = true; });
    sp.material.opacity += ((hit ? 0.18 : 1) - sp.material.opacity) * 0.2;
  }

  /* ---------- 主迴圈 ---------- */
  var clock = new THREE.Clock();
  var first = true;
  function loop() {
    var dt = Math.min(clock.getDelta(), 0.05);
    var time = clock.elapsedTime;
    tourTick(dt);
    if (film.on) filmTick(dt);
    if (walking && !(tour.on && tour.paused)) {
      var step = (film.on ? FILM_SPEED * (film.speed || 1) : 9) * dt;
      if (Math.abs(walkTarget - walkS) <= step) {
        walkS = walkTarget;
        walking = false;
        refresh();
        var cb = arriveCb; arriveCb = null;
        if (cb) setTimeout(cb, 250);
      } else walkS += Math.sign(walkTarget - walkS) * step;
    }
    kid.scale.setScalar(poofT > 0 ? 1 + Math.sin((1 - poofT / 0.45) * Math.PI) * 0.35 : 1);
    poofT = Math.max(0, poofT - dt);
    var w = pointAt(walkS);
    kid.position.set(w.p.x, walking ? Math.abs(Math.sin(time * 12)) * 0.25 : 0, w.p.z);
    var dir = walkTarget >= walkS ? w.d : w.d.clone().negate();
    if (walking) kid.rotation.y = Math.atan2(dir.x, dir.z);
    shadow.position.set(w.p.x, 0.11, w.p.z);
    if (walking) squadDir = walkTarget >= walkS ? 1 : -1;
    squad.forEach(function (m) {
      var q = pointAt(walkS + m.back * squadDir), d = squadDir > 0 ? q.d : q.d.clone().negate();
      m.obj.position.set(q.p.x - d.z * m.side, walking ? Math.abs(Math.sin(time * 12 + m.ph)) * 0.22 : 0, q.p.z + d.x * m.side);
      m.obj.rotation.y = Math.atan2(d.x, d.z);
      m.obj.visible = poofT <= 0;
    });
    walkers.forEach(function (wk) {
      wk.t += dt * 0.06;
      var f = (Math.sin(wk.t * Math.PI * 2) + 1) / 2;
      var p = wk.a.clone().lerp(wk.b, f);
      var d = Math.cos(wk.t * Math.PI * 2) > 0 ? wk.b.clone().sub(wk.a) : wk.a.clone().sub(wk.b);
      wk.obj.position.set(p.x, Math.abs(Math.sin(time * 8 + wk.t)) * 0.12, p.z);
      wk.obj.rotation.y = Math.atan2(d.x, d.z);
    });
    var n = nextIndex();
    // 全圖時站牌放大（畫面越窄鏡頭拉越遠，站牌也跟著放大），名字才看得清楚
    var recalling = film.on && film.phase === "recall" && film.t > 0.8; // 名稱泡泡：鏡頭移動時一個一個浮現，定格時全部都在畫面裡
    var sc = recalling ? RECALL_SC : camMode === "overview" ? 1.6 * Math.max(1, Math.min(1.7, 1.75 / camera.aspect)) : 0.9;
    signs.forEach(function (sg, k) {
      var bounce = (k === n && !walking) ? Math.abs(Math.sin(time * 3)) * 0.6 : 0;
      sg.sprite.position.y = sg.sprite.userData.baseY + bounce;
      sg.sprite.scale.set(6.6 * sc * sg.ctx.canvas.width / 640, 2.27 * sc, 1);
      var show = film.on ? recalling : (camMode === "overview" || (k === state.at && !walking && !cardOpen()));
      sg.sprite.visible = show;
      if (show && !film.on) fadeUnderTop(sg.sprite);
      if (film.on && show) sg.sprite.material.opacity = Math.max(0, Math.min(1, (film.t - 0.8 - k * 0.3) / 0.6)); // 依走過的順序淡入
      if (sg.photo) { sg.photo.visible = show && !film.on; if (show && !film.on) fadeUnderTop(sg.photo); }
    });
    extraSigns.forEach(function (sg) { // 沒選進這次踏查的地點，只在全圖時顯示灰色名牌
      var show = camMode === "overview" && !film.on;
      sg.sprite.visible = show;
      if (!show) return;
      sg.sprite.scale.set(6.6 * sc * sg.ctx.canvas.width / 640, 2.27 * sc, 1);
      fadeUnderTop(sg.sprite);
    });
    ring.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    centerPick.forEach(function (cs) { cs.scale.set(6 * 1.6, 2.8 * 1.6, 1); cs.visible = camMode === "overview" && !film.on; });
    if (film.on) ring.visible = false;
    // 跟拍：鏡頭跟著小隊走，方向固定（北邊在上面）。剛出發的前 40% 路程，從上一站的小角度慢慢回正，
    // 之後就不轉；到站時再小小轉一點看建築正面（faceStation，最多 45 度）。路上轉彎不跟著甩（手指按著畫面時不搶）
    if (walking && !film.on && camMode === "follow" && !Object.keys(pointers).length) {
      var span = Math.abs(walkTarget - camWalk.s0), prog = span > 0 ? Math.min(1, Math.abs(walkS - camWalk.s0) / span / 0.4) : 1;
      prog = prog * prog * (3 - 2 * prog);
      yaw = camWalk.from + (camWalk.to - camWalk.from) * prog;
    }
    // 鏡頭轉的速度：先快後慢，而且每秒最多轉 CAM_TURN（弧度），大轉彎才不會頭暈
    var turn = (angTo(yawView, yaw) - yawView) * (1 - Math.pow(0.1, dt));
    var cap = (camMode === "overview" ? 2 : 1) * CAM_TURN * dt; // 切到全圖時鏡頭同時拉遠，轉快一點也不會暈
    yawView += Math.max(-cap, Math.min(cap, turn));
    // 打開卡片時畫面往旁邊推，也慢慢推過去
    var offWant = document.body.classList.contains("carded") ? 1 : 0;
    if (Math.abs(offNow - offWant) > 0.002) { offNow += (offWant - offNow) * (1 - Math.pow(0.03, dt)); applyOffset(); }
    else if (offNow !== offWant) { offNow = offWant; applyOffset(); }
    var c = film.on ? filmCam() : desiredCam();
    var outro = film.on && (film.phase === "outro" || film.phase === "end" || film.phase === "recall");
    var lerp = first ? 1 : 1 - Math.pow(film.on ? (film.phase === "recall" ? 0.02 : outro ? 0.3 : 0.0005) : 0.05, dt); // 結尾拉高要慢
    first = false;
    camTarget.lerp(c.tgt, lerp);
    camPos.lerp(c.pos, lerp);
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    renderer.render(scene, camera);
    if (film.on) { filmFrame(); filmEncode(); }
    requestAnimationFrame(loop);
  }
  // 陰影：建築、樹、人物投影；地面接收
  scene.traverse(function (o) {
    if (!o.isMesh) return;
    var flat = o.geometry && o.geometry.type === "PlaneGeometry";
    o.receiveShadow = true;
    o.castShadow = !flat && o !== shadow && o !== ring;
  });
  shadow.visible = false;
  refresh();
  // 注音字型載入後，重畫站牌（畫布不會自動換字型）
  if (document.fonts && document.fonts.load) document.fonts.load("40px 'CW Bpmf'", "三").then(function () { refresh(); });
  loop();
  dbOpen(function () { dbAll(function () { ST.forEach(function (_, k) { photoSprite(k); }); }); });

  try { seenIntro = localStorage.getItem("community-walk-intro") === "1"; } catch (e) {}
  if (!seenIntro) setTimeout(function () { showIntro(0); }, 600);
  window.__ok = true;
  window.__walk = { state: state, openStation: openStation, chooseStation: chooseStation, openShare: openShare, makePoster: makePoster, startTour: startTour, tour: tour };
})();
