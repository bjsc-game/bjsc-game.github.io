"use strict";
/* =====================================================
   边境守城·复刻版 —— 纯 Web 单文件版
   数据层 / 存档层 / 渲染层 / 战斗逻辑 分离
   ===================================================== */

/* ---------- 数据层：英雄 ---------- */
const ART_TOWER={"book":"@@A0@@","bell":"@@A1@@","rune":"@@A2@@","gate":"@@A3@@","xmas_book":"@@A4@@","xmas_bell":"@@A5@@","xmas_rune":"@@A6@@","xmas_gate":"@@A7@@","cny_book":"@@A8@@","cny_bell":"@@A9@@","cny_rune":"@@A10@@","cny_gate":"@@A11@@","dh_book":"@@A12@@","dh_bell":"@@A13@@","dh_rune":"@@A14@@","dh_gate":"@@A15@@"};
let ART_WALL="@@A16@@";
let ART_BASE="@@A17@@";
const TOWER_RANGE_BASE = {arrow:0.30, cannon:0.26, rune:0.34, hero:0.17};
const TOWER_META={
  arrow:{name:'速射塔', art:'book', desc:'连射·打单个', element:'reason', range:0.30, hp:140},
  cannon:{name:'群攻塔', art:'bell', desc:'爆炸·打一片', element:'emotion', range:0.26, hp:170},
  rune:{name:'减速塔', art:'rune', desc:'减速·拖住敌人', element:'memory', range:0.34, hp:120},
  hero:{name:'阻拦塔', art:'gate', desc:'血厚·拦住敌人', element:'reason', range:0.17, hp:200},
};
/* ---------- 防御塔皮肤：只换外观，不动数值 ---------- */
const TOWER_SKIN_DEFS = [
  {id:'xmas', name:'圣诞雪夜', ic:'🎄', note:'松枝雪顶 · 彩灯铃铛'},
  {id:'cny',  name:'新春灯会', ic:'🏮', note:'红绸灯笼 · 金纹福结'},
  {id:'dh',   name:'梦见敦煌', ic:'🐫', note:'藻井飞天 · 石青金箔'},
];
function towerSkinMap(d){ d = d || D; if(!d.towerSkin || typeof d.towerSkin !== 'object') d.towerSkin = {}; return d.towerSkin; }
function towerSkinOf(type){ if(typeof D === 'undefined' || !D) return ''; return towerSkinMap()[type] || ''; }
/* 皮肤：商城购买解锁，给微量属性加成（塔 +2% 伤害 / 英雄 +2% 攻击） */
const TOWER_SKIN_PRICE = {xmas:800, cny:800, dh:1200};
/* 皮肤三档定价：UR 最贵（配专属动画）｜SSR 稍次｜SR/R 同价、无动画最便宜 */
const HERO_SKIN_PRICE = {
  wan:2300, zhezhi:2300, archimedes:2300, lumiere_dual:2300, luban_star:2300, palasha_death:2300, libai_umbrella:2300,   // UR 档
  dracula_blood:1800,                                          // SSR 档
  ruibao_xmas:800, ruibao_dh:800, ruibao_cny:800              // SR/R 档
};
const TOWER_SKIN_BUFF = 0.02, HERO_SKIN_BUFF = 0.02;
function skinOwnMap(d){
  d = d || D;
  if(!d.skinOwn || typeof d.skinOwn !== 'object') d.skinOwn = {};
  if(!d.skinOwn.tower || typeof d.skinOwn.tower !== 'object') d.skinOwn.tower = {};
  if(!d.skinOwn.hero || typeof d.skinOwn.hero !== 'object') d.skinOwn.hero = {};
  return d.skinOwn;
}
function towerSkinOwned(id){
  if(!id) return true;
  const tm = towerSkinMap();
  if(tm.arrow===id||tm.cannon===id||tm.rune===id||tm.hero===id) return true;   // 老档已在用的当已拥有
  return !!skinOwnMap().tower[id];
}
function heroSkinOwned(skinKey){
  if(!skinKey) return false;
  if(D && D.skins && D.skins[skinKey]) return true;
  return !!skinOwnMap().hero[skinKey];
}
function applyTowerSkinAll(id){
  const m = towerSkinMap();
  ['arrow','cannon','rune','hero'].forEach(k=>{ if(id) m[k]=id; else delete m[k]; });
  writeSaveData(currentSaveId(), D);
  toast(id ? `四座塔都换上了「${(TOWER_SKIN_DEFS.find(x=>x.id===id)||{}).name||id}」` : '四座塔换回默认外观');
}
/* 哪些塔立绘需要水平镜像：只翻"门阶/正门偏左"的那几张，让所有塔统一朝右。
   左右判定按底部门阶位置逐张核对过（book/bell/rune/gate + 三套皮肤），对称的图不翻，
   否则会把房子的受光方向翻反，看着更别扭。 */
const TOWER_MIRROR = new Set([
  'book','xmas_book','xmas_gate','cny_book','cny_rune','cny_gate','dh_book','dh_bell','dh_rune'
]);
function towerMirrorOf(key){ return TOWER_MIRROR.has(key); }
function towerArtKey(type){
  const m = TOWER_META[type]; if(!m) return '';
  const sk = towerSkinOf(type);
  return (sk && ART_TOWER[sk + '_' + m.art]) ? (sk + '_' + m.art) : m.art;
}
/* ================= 行军路线系统：每张地图单独设计，从单路直线到三路蛇形 ================= */
const GEO_ASPECT = 1.55;   // 归一化坐标换算成"设计像素"的纵横比（只用于算路程与法线）
const MAP_ROUTES = {
  desert:    [[[0.95,0.50],[0.10,0.50]]],
  grassland: [[[0.95,0.28],[0.10,0.28]],[[0.95,0.72],[0.10,0.72]]],
  forest:    [[[0.95,0.20],[0.66,0.20],[0.52,0.40],[0.36,0.40],[0.24,0.62],[0.10,0.62]]],
  lake:      [[[0.95,0.24],[0.70,0.24],[0.56,0.44],[0.10,0.44]],[[0.95,0.78],[0.60,0.78],[0.46,0.58],[0.10,0.58]]],
  cave:      [[[0.95,0.16],[0.74,0.16],[0.60,0.38],[0.44,0.38],[0.30,0.60],[0.18,0.60],[0.12,0.84],[0.10,0.84]]],
  deepsea:   [[[0.95,0.60],[0.78,0.60],[0.66,0.80],[0.40,0.80],[0.30,0.92],[0.10,0.92]],[[0.95,0.26],[0.80,0.26],[0.66,0.44],[0.44,0.44],[0.32,0.18],[0.10,0.18]]],
  reason:    [[[0.95,0.18],[0.80,0.30],[0.80,0.56],[0.56,0.72],[0.10,0.72]]],
  cosmos:    [[[0.95,0.50],[0.10,0.50]],[[0.95,0.86],[0.78,0.86],[0.62,0.68],[0.44,0.68],[0.30,0.16],[0.10,0.16]]],
  mars:      [[[0.95,0.14],[0.70,0.14],[0.56,0.34],[0.38,0.34],[0.26,0.14],[0.10,0.14]],
              [[0.95,0.86],[0.72,0.86],[0.58,0.64],[0.38,0.64],[0.26,0.86],[0.10,0.86]]],
  lava:      [[[0.95,0.12],[0.22,0.12],[0.22,0.32],[0.84,0.32],[0.84,0.52],[0.22,0.52],[0.22,0.72],[0.84,0.72],[0.84,0.90],[0.10,0.90]]],
  tundra:    [[[0.95,0.12],[0.32,0.12],[0.32,0.30],[0.92,0.30],[0.92,0.46],[0.18,0.46],[0.18,0.62],[0.10,0.62]],
              [[0.95,0.94],[0.42,0.94],[0.42,0.78],[0.10,0.78]]],
  bridge:    [[[0.95,0.14],[0.10,0.88]],[[0.95,0.88],[0.10,0.14]]],
  stage:     [[[0.95,0.16],[0.10,0.16]],[[0.95,0.50],[0.64,0.50],[0.50,0.70],[0.10,0.70]],[[0.95,0.90],[0.36,0.90],[0.26,0.62],[0.10,0.62]]],
  plateau:   [[[0.95,0.10],[0.58,0.10],[0.46,0.30],[0.10,0.30]],[[0.95,0.46],[0.74,0.46],[0.62,0.62],[0.10,0.62]],[[0.95,0.84],[0.34,0.84],[0.24,0.94],[0.10,0.94]]],
  moon:      [[[0.95,0.18],[0.26,0.18],[0.26,0.42],[0.84,0.42],[0.84,0.60],[0.10,0.60]],[[0.95,0.92],[0.58,0.92],[0.58,0.74],[0.10,0.74]]],
  thundercloud:[[[0.95,0.14],[0.68,0.14],[0.56,0.34],[0.10,0.34]],[[0.95,0.48],[0.46,0.48],[0.36,0.28],[0.10,0.28]],[[0.95,0.86],[0.68,0.86],[0.54,0.66],[0.10,0.66]]],
  wulin:     [[[0.95,0.08],[0.76,0.08],[0.66,0.26],[0.10,0.26]],[[0.95,0.42],[0.58,0.42],[0.48,0.60],[0.10,0.60]],[[0.95,0.78],[0.38,0.78],[0.28,0.92],[0.10,0.92]]],
  heaven:    [[[0.95,0.12],[0.68,0.12],[0.56,0.38],[0.10,0.38]],
              [[0.95,0.90],[0.84,0.90],[0.72,0.62],[0.42,0.62],[0.30,0.90],[0.16,0.90],[0.10,0.74]]],
  backstage: [[[0.95,0.08],[0.30,0.08],[0.30,0.24],[0.92,0.24],[0.92,0.40],[0.10,0.40]],
              [[0.95,0.52],[0.42,0.52],[0.32,0.68],[0.10,0.68]],
              [[0.95,0.80],[0.30,0.80],[0.30,0.94],[0.10,0.94]]],
  abyss:     [[[0.95,0.10],[0.82,0.10],[0.70,0.32],[0.24,0.32],[0.16,0.10],[0.10,0.10]],
              [[0.95,0.90],[0.78,0.90],[0.66,0.62],[0.32,0.62],[0.24,0.90],[0.10,0.90]],
              [[0.95,0.62],[0.60,0.62],[0.50,0.46],[0.10,0.46]]],
};

Object.assign(MAP_ROUTES, {
  sandglass:   [[[0.95,0.30],[0.58,0.30],[0.58,0.66],[0.20,0.66],[0.20,0.26],[0.64,0.26],[0.64,0.86],[0.10,0.86]]],
  frostlake:   [[[0.95,0.20],[0.62,0.20],[0.50,0.40],[0.30,0.40],[0.18,0.62],[0.14,0.62]]],
  lavarift:    [[[0.95,0.18],[0.66,0.18],[0.56,0.40],[0.28,0.40],[0.18,0.62],[0.14,0.62]],
                [[0.95,0.82],[0.70,0.82],[0.58,0.60],[0.30,0.60],[0.20,0.40],[0.14,0.40]]],
  fogcity:     [[[0.95,0.46],[0.74,0.46],[0.62,0.26],[0.40,0.26],[0.30,0.46],[0.14,0.46]],
                [[0.95,0.74],[0.78,0.74],[0.66,0.56],[0.44,0.56],[0.14,0.56]]],
  windplateau: [[[0.95,0.10],[0.52,0.10],[0.40,0.28],[0.16,0.28],[0.16,0.72],[0.44,0.72],[0.56,0.90],[0.14,0.90]]],
  tideharbor:  [[[0.95,0.14],[0.70,0.14],[0.58,0.34],[0.34,0.34],[0.14,0.34]],
                [[0.95,0.50],[0.66,0.50],[0.52,0.66],[0.28,0.66],[0.14,0.66]],
                [[0.95,0.86],[0.72,0.86],[0.60,0.72],[0.38,0.72],[0.14,0.72]]],
  wormhole:    [[[0.95,0.30],[0.72,0.30],[0.52,0.44],[0.30,0.44],[0.14,0.44]],
                [[0.95,0.70],[0.74,0.70],[0.54,0.56],[0.32,0.56],[0.14,0.56]]],
  twinhall:    [[[0.95,0.12],[0.62,0.32],[0.38,0.62],[0.14,0.84]],
                [[0.95,0.88],[0.62,0.68],[0.38,0.38],[0.14,0.16]]],
  nighttheater:[[[0.95,0.50],[0.72,0.50],[0.58,0.28],[0.34,0.28],[0.20,0.50],[0.14,0.50]],
                [[0.95,0.78],[0.76,0.78],[0.62,0.62],[0.40,0.62],[0.14,0.62]]],
  starring:    [[[0.95,0.16],[0.60,0.16],[0.30,0.30],[0.22,0.56],[0.42,0.80],[0.72,0.80],[0.78,0.56],[0.56,0.44],[0.14,0.44]]],
  bramble:     [[[0.95,0.24],[0.68,0.24],[0.68,0.56],[0.40,0.56],[0.40,0.80],[0.18,0.80],[0.14,0.56]]],
  cloudstairs: [[[0.95,0.16],[0.70,0.16],[0.56,0.36],[0.30,0.36],[0.14,0.36]],
                [[0.95,0.62],[0.72,0.62],[0.58,0.46],[0.32,0.46],[0.14,0.46]]],
});
/* ---------- 第 33–50 关路线：起手多路，最后全部并到同一个城门 ---------- */
Object.assign(MAP_ROUTES, {
  meltworks:    [[[0.95,0.16],[0.62,0.16],[0.52,0.34],[0.30,0.34],[0.20,0.56],[0.13,0.56]],
                 [[0.95,0.58],[0.66,0.58],[0.54,0.72],[0.30,0.72],[0.13,0.72]],
                 [[0.95,0.88],[0.72,0.88],[0.60,0.62],[0.36,0.62],[0.13,0.62]]],
  saltflat:     [[[0.95,0.22],[0.60,0.22],[0.46,0.40],[0.24,0.40],[0.13,0.40]],
                 [[0.95,0.74],[0.64,0.74],[0.48,0.58],[0.26,0.58],[0.13,0.58]]],
  snowridge:    [[[0.95,0.12],[0.68,0.12],[0.56,0.30],[0.34,0.30],[0.22,0.52],[0.13,0.52]],
                 [[0.95,0.46],[0.62,0.46],[0.48,0.36],[0.28,0.36],[0.13,0.36]],
                 [[0.95,0.84],[0.70,0.84],[0.58,0.64],[0.36,0.64],[0.13,0.64]]],
  rootcourt:    [[[0.95,0.28],[0.66,0.28],[0.50,0.46],[0.26,0.46],[0.13,0.46]],
                 [[0.95,0.80],[0.72,0.80],[0.56,0.62],[0.32,0.62],[0.13,0.62]]],
  stardust:     [[[0.95,0.18],[0.70,0.18],[0.58,0.38],[0.32,0.38],[0.13,0.38]],
                 [[0.95,0.66],[0.74,0.66],[0.60,0.54],[0.34,0.54],[0.13,0.54]]],
  thundertower: [[[0.95,0.24],[0.64,0.24],[0.52,0.42],[0.28,0.42],[0.13,0.42]],
                 [[0.95,0.52],[0.60,0.52],[0.46,0.62],[0.24,0.62],[0.13,0.62]],
                 [[0.95,0.86],[0.70,0.86],[0.58,0.70],[0.36,0.70],[0.13,0.70]]],
  bloodaltar:   [[[0.95,0.30],[0.68,0.30],[0.54,0.50],[0.30,0.50],[0.13,0.50]],
                 [[0.95,0.78],[0.72,0.78],[0.56,0.60],[0.32,0.60],[0.13,0.60]]],
  gearworks:    [[[0.95,0.14],[0.66,0.14],[0.54,0.32],[0.30,0.32],[0.20,0.50],[0.13,0.50]],
                 [[0.95,0.50],[0.70,0.50],[0.56,0.64],[0.32,0.64],[0.13,0.64]],
                 [[0.95,0.86],[0.74,0.86],[0.60,0.70],[0.36,0.70],[0.13,0.70]]],
  shadowwalk:   [[[0.95,0.20],[0.72,0.20],[0.60,0.40],[0.40,0.40],[0.24,0.56],[0.13,0.56]],
                 [[0.95,0.72],[0.76,0.72],[0.62,0.56],[0.40,0.56],[0.13,0.56]]],
  tidebreak:    [[[0.95,0.26],[0.66,0.26],[0.52,0.44],[0.28,0.44],[0.13,0.44]],
                 [[0.95,0.82],[0.70,0.82],[0.56,0.64],[0.30,0.64],[0.13,0.64]]],
  sandtomb:     [[[0.95,0.34],[0.70,0.34],[0.56,0.52],[0.30,0.52],[0.13,0.52]]],
  crystalcave:  [[[0.95,0.18],[0.68,0.18],[0.52,0.36],[0.26,0.36],[0.13,0.36]],
                 [[0.95,0.56],[0.72,0.56],[0.58,0.44],[0.32,0.44],[0.13,0.44]],
                 [[0.95,0.88],[0.70,0.88],[0.54,0.66],[0.28,0.66],[0.13,0.66]]],
  forgeheart:   [[[0.95,0.22],[0.62,0.22],[0.48,0.40],[0.26,0.40],[0.13,0.40]],
                 [[0.95,0.62],[0.66,0.62],[0.52,0.56],[0.28,0.56],[0.13,0.56]],
                 [[0.95,0.90],[0.72,0.90],[0.56,0.72],[0.32,0.72],[0.13,0.72]]],
  silentsnow:   [[[0.95,0.30],[0.66,0.30],[0.50,0.48],[0.26,0.48],[0.13,0.48]],
                 [[0.95,0.80],[0.72,0.80],[0.54,0.62],[0.30,0.62],[0.13,0.62]]],
  floatingstones:[[[0.95,0.16],[0.70,0.16],[0.56,0.34],[0.32,0.34],[0.22,0.52],[0.13,0.52]],
                 [[0.95,0.54],[0.68,0.54],[0.52,0.62],[0.30,0.62],[0.13,0.62]],
                 [[0.95,0.86],[0.74,0.86],[0.58,0.70],[0.34,0.70],[0.13,0.70]]],
  rustfort:     [[[0.95,0.20],[0.64,0.20],[0.50,0.38],[0.28,0.38],[0.13,0.38]],
                 [[0.95,0.68],[0.68,0.68],[0.52,0.56],[0.30,0.56],[0.13,0.56]]],
  auroraplain:  [[[0.95,0.44],[0.72,0.44],[0.56,0.50],[0.32,0.50],[0.13,0.50]],
                 [[0.95,0.14],[0.60,0.14],[0.44,0.32],[0.22,0.32],[0.13,0.32]],
                 [[0.95,0.86],[0.66,0.86],[0.48,0.68],[0.26,0.68],[0.13,0.68]]],
  finalgate:    [[[0.95,0.12],[0.62,0.12],[0.50,0.30],[0.28,0.30],[0.20,0.50],[0.13,0.50]],
                 [[0.95,0.50],[0.64,0.50],[0.48,0.44],[0.28,0.44],[0.13,0.44]],
                 [[0.95,0.88],[0.62,0.88],[0.50,0.70],[0.28,0.70],[0.13,0.70]]],
});
/* 所有路线最终汇入同一个终点：多起点、单终点 */
const SINGLE_END = [0.10, 0.50];
function mergeLanesToSingleEnd(rs){
  return rs.map(pts=>{
    const arr = pts.map(p=>[p[0], p[1]]);
    let i = arr.length - 1;
    while(i > 0 && arr[i][0] < 0.44) i--;
    const head = arr.slice(0, Math.max(1, i+1));
    const last = head[head.length-1] || [0.95, 0.50];
    // 接驳段：先沿本路原高度横推 → 竖折到 y=0.5 走廊 → 直取唯一终点
    if(last[0] > 0.45) head.push([0.44, last[1]]);
    if(Math.abs(last[1]-0.50) > 0.02) head.push([0.44, 0.50]);
    head.push([SINGLE_END[0], SINGLE_END[1]]);
    const out = [];
    head.forEach(p=>{ const q = out[out.length-1]; if(!q || Math.hypot(p[0]-q[0], p[1]-q[1]) > 1e-4) out.push([p[0], p[1]]); });
    return out;
  });
}
const MAP_ROUTES_ONE = Object.fromEntries(Object.keys(MAP_ROUTES).map(k=>[k, mergeLanesToSingleEnd(MAP_ROUTES[k])]));
let ROUTES = [], ROUTE_GEOM = [];
let CW = 1200, CH = 700;    // 画布逻辑尺寸（每帧刷新，供像素级距离判断用）
function syncCvSize(){
  const cv = document.getElementById('battleCanvas');
  if(cv && cv.clientWidth){ CW = cv.clientWidth; CH = cv.clientHeight; }
}
function pxDist(ax, ay, bx, by){ return Math.hypot((ax-bx)*CW, (ay-by)*CH); }
function buildGeom(rs){
  return rs.map(pts=>{
    const cum=[0]; let L=0;
    for(let i=1;i<pts.length;i++){ L += Math.hypot(pts[i][0]-pts[i-1][0], (pts[i][1]-pts[i-1][1])*GEO_ASPECT); cum.push(L); }
    return {pts, cum, len:Math.max(1e-4, L)};
  });
}
function initRoutes(mapId){
  ROUTES = MAP_ROUTES_ONE[mapId] || MAP_ROUTES_ONE.desert;
  ROUTES = ROUTES.map(r=>r.map(p=>[Math.min(0.945, Math.max(0.105, p[0])), Math.min(0.865, Math.max(0.135, p[1]))]));
  ROUTE_GEOM = buildGeom(ROUTES);
}
function lanePos(lane, p){
  const g = ROUTE_GEOM[Math.min(lane|0, ROUTE_GEOM.length-1)] || ROUTE_GEOM[0];
  if(!g) return {x:0.5, y:0.5, ang:Math.PI};
  const pts = g.pts;
  if(p < 0){
    const a = pts[0], b = pts[1] || pts[0];
    return {x:a[0]+(b[0]-a[0])*p, y:a[1]+(b[1]-a[1])*p, ang:Math.atan2((b[1]-a[1])*GEO_ASPECT, b[0]-a[0])};
  }
  const t = Math.min(1, p) * g.len;
  let i = 1; while(i < g.cum.length-1 && g.cum[i] < t) i++;
  const a = pts[i-1], b = pts[i];
  const seg = (g.cum[i]-g.cum[i-1]) || 1e-6;
  const k = Math.max(0, Math.min(1, (t-g.cum[i-1])/seg));
  return {x:a[0]+(b[0]-a[0])*k, y:a[1]+(b[1]-a[1])*k, ang:Math.atan2((b[1]-a[1])*GEO_ASPECT, b[0]-a[0])};
}
function monsterPos(m){
  if(m.px!=null) return {x:m.px, y:m.py, ang:m.pang||Math.PI};
  return lanePos(m.lane, m.progress);
}
function distToRoute(lane, x, y){
  const g = ROUTE_GEOM[lane]; if(!g) return 9;
  let best = 9;
  for(let i=1;i<g.pts.length;i++){
    const a=g.pts[i-1], b=g.pts[i];
    const vx=b[0]-a[0], vy=b[1]-a[1], L2=vx*vx+vy*vy||1e-6;
    const k=Math.max(0,Math.min(1,((x-a[0])*vx+(y-a[1])*vy)/L2));
    best=Math.min(best, Math.hypot(x-(a[0]+vx*k), y-(a[1]+vy*k)));
  }
  return best;
}
function nearestRoute(x, y){
  let bl=0, bp=0.5, bd=9;
  ROUTE_GEOM.forEach((g,l)=>{
    for(let i=1;i<g.pts.length;i++){
      const a=g.pts[i-1], b=g.pts[i];
      const vx=b[0]-a[0], vy=b[1]-a[1], L2=vx*vx+vy*vy||1e-6;
      const k=Math.max(0,Math.min(1,((x-a[0])*vx+(y-a[1])*vy)/L2));
      const px=a[0]+vx*k, py=a[1]+vy*k;
      const d=Math.hypot(x-px, y-py);
      if(d<bd){ bd=d; bl=l; bp=(g.cum[i-1]+Math.hypot(px-a[0], (py-a[1])*GEO_ASPECT))/g.len; }
    }
  });
  return {lane:bl, p:bp, dist:bd};
}
function routeInfo(id){
  const rs = MAP_ROUTES_ONE[id] || MAP_ROUTES_ONE.desert;
  const g = buildGeom(rs);
  const bends = rs.reduce((a,r)=>a+Math.max(0, r.length-2), 0);
  const len = g.reduce((a,x)=>a+x.len, 0) / g.length;
  return {n:rs.length, bends, len};
}
/* 路旁塔位：沿每条路线均分取点，向两侧法线偏移，避开其它路线与已有槽位 */
function makeSlots(off0, thr0){
  const build = (off, routeThr, slotThr)=>{
    const out = [];
    const perRoute = ROUTE_GEOM.length <= 1 ? 7 : (ROUTE_GEOM.length === 2 ? 6 : 5);
    ROUTE_GEOM.forEach((g, l)=>{
      for(let i=0;i<perRoute;i++){
        const p = 0.11 + (0.78*i)/Math.max(1, perRoute-1);
        const a = lanePos(l, Math.max(0.012, p-0.012)), b = lanePos(l, Math.min(0.988, p+0.012));
        const dx = b.x-a.x, dy = b.y-a.y;
        const L = Math.hypot(dx, dy) || 1e-6;
        let nx = -dy/L, ny = dx/L;
        const mx = Math.max(Math.abs(nx), Math.abs(ny), 0.35);
        const sc = off / mx;
        let placed = null;
        // 左右交替铺，塔才会真的分在路两侧
        [(i%2===0?1:-1), (i%2===0?-1:1)].forEach(sgn=>{
          if(placed) return;
          const x = a.x + nx*sc*sgn, y = a.y + ny*sc*sgn;
          if(x < 0.072 || x > 0.938 || y < 0.072 || y > 0.95) return;
          for(let k=0;k<ROUTE_GEOM.length;k++){ if(k!==l && distToRoute(k, x, y) < routeThr) return; }
          for(const s of out){
            if(Math.hypot(s.x-x, (s.y-y)/0.86) < slotThr) return;   // 椭圆判定：横向放宽、纵向收紧
          }
          if(out.length >= 12) return;
          placed = {x, y};
        });
        if(!placed) continue;
        out.push({key:`s${l}_${i}`, lane:l, x:placed.x, y:placed.y, tower:null, rubble:false, hitAt:0});
      }
    });
    return out;
  };
  let res = build(off0||0.066, thr0||0.056, 0.112);
  if(res.length < 5) res = build(0.058, 0.050, 0.100);
  if(res.length < 4) res = build(0.054, 0.046, 0.092);
  return res;
}
const REBUILD_RATE = 0.6;
const ART_ELEM={emotion:"@@A765@@", reason:"@@A766@@", memory:"@@A767@@"};
const ART_ITEM={ "01":"@@A241@@","02":"@@A242@@","03":"@@A243@@","04":"@@A244@@","05":"@@A245@@","06":"@@A246@@","07":"@@A247@@","08":"@@A248@@","09":"@@A249@@","10":"@@A250@@","11":"@@A251@@","12":"@@A18@@","13":"@@A19@@","14":"@@A20@@","15":"@@A21@@","16":"@@A22@@","17":"@@A23@@" ,"18":"@@A253@@","19":"@@A685@@","20":"@@A686@@","21":"@@A687@@" };
const ITEMS=[
 {id:'01',key:'coin', name:'金币', kind:'货币', desc:'局内货币，用来建造和升级机关。'},
 {id:'02',key:'gem',  name:'点券', kind:'货币', desc:'通用货币，可在商城购买券与材料。'},
 {id:'03',key:'wood', name:'木材', kind:'材料', desc:'强化城墙、突破英雄都要用，一直很缺。'},
 {id:'04',key:'stone',name:'石矿', kind:'材料', desc:'城墙强化的主要材料。'},
 {id:'05',key:'iron', name:'铁矿', kind:'材料', desc:'突破 1~2 阶用。'},
 {id:'06',key:'copper',name:'铜矿',kind:'材料', desc:'突破 3~4 阶用。'},
 {id:'07',key:'mithril',name:'秘银矿',kind:'材料',desc:'突破 5 阶（满阶）用。'},
 {id:'08',key:'scroll',name:'经验卷轴',kind:'材料',desc:'英雄升级用，每升 1 级吃 1 张；主要来自知识点关和推层。'},
 {id:'09',key:'beer', name:'啤酒', kind:'道具', desc:'普通池用：单抽 1 瓶，十连 9 瓶。'},
 {id:'10',key:'wine', name:'红酒', kind:'道具', desc:'限定池用：单抽 1 瓶，十连 9 瓶。'},
 {id:'11',key:'forget',name:'遗忘水',kind:'道具',desc:'把一位英雄的五维能力加点全部清零，已投入的点数回到未分配池（技能等级不变，王城商城 240 点券）。'},
 {id:'12',key:'cryE', name:'情感结晶',kind:'材料',emoji:'💗',desc:'情感阵营英雄突破时用。'},
 {id:'13',key:'cryR', name:'理性结晶',kind:'材料',emoji:'🔷',desc:'理性阵营英雄突破时用。'},
 {id:'14',key:'cryM', name:'记忆结晶',kind:'材料',emoji:'🟣',desc:'记忆阵营英雄突破时用。'},
 {id:'15',key:'sweep',name:'扫荡券',kind:'道具',emoji:'🎫',desc:'素材关一键扫荡：跳过小游戏，直接领奖励。'},
 {id:'16',key:'tea', name:'绿茶', kind:'道具', emoji:'🍵', desc:'喝一杯恢复 30 点体力。新手任务、每日任务、活动任务、将军升级、班级邮件都会送。'},
 {id:'17',key:'rename',name:'改名卡',kind:'道具',emoji:'📝',desc:'在账户信息页改一次昵称。商城可买，任务和班级邮件也会送。'},
 {id:'18',key:'feed',  name:'宠物食粮',kind:'道具',emoji:'🥣',desc:'家园的农田和动物栏产出。喂宠物能加吃饱，也能买动物。'},
 {id:'22',key:'crystal',name:'凝练晶体',kind:'道具',emoji:'🔮',desc:'光锥凝练池专用：单抽 1 枚，十连 9 枚。点券在王城商城购买，每周上限与啤酒相同。'},
 {id:'23',key:'gemstone',name:'万象宝石',kind:'材料',emoji:'💠',desc:'未成年模式的万能养成素材：木材、矿石、结晶都用它替代；推层、家园、错题和商城购买都能拿到。'},
];
const ITEM_BY_KEY=Object.fromEntries(ITEMS.map(i=>[i.key,i]));
const WALL_MAX=10, BREAK_MAX=5;
const SKILL_LV_MAX=10;                 // 技能养成：入场/被动/决战/连携各 Lv1~10
const HERO_LV_MAX=100;                 // 历练等级上限
const LV_BREAK_AT=[20,40,60,80];       // 每 20 级一次突破
const ATTR_MAX=30, ATTR_TOTAL=100;     // 单维上限 30 点，总计 100 点
const ATTR_DEFS=[
  {k:'atk',    name:'攻击', color:'#e2603f', desc:'每点 +0.6% 英雄攻击'},
  {k:'crit',   name:'暴击', color:'#f0a02a', desc:'每点 +0.5% 技能暴击率'},
  {k:'critDmg',name:'暴伤', color:'#c96ad0', desc:'每点 +2% 暴击伤害'},
  {k:'cd',     name:'冷却', color:'#3f8fe0', desc:'每点 -0.4% 技能冷却'},
  {k:'faction',name:'阵营', color:'#4eae76', desc:'每点 +0.8% 对异阵营伤害'},
];
const SKILL_NODES={
  ult:[
    {lv:2, evolve:true, text:'答对一题，技能冷却直接 -1 秒（答得越快，大招越密）'},
    {lv:3, text:'技能威力 +8%'},
    {lv:4, evolve:true, text:'技能持续期间答对，追加一次全额齐射（技能窗口里答题收益翻倍）'},
    {lv:6, evolve:true, text:'连对 ≥3 时放技能，威力 ×1.6 并返还 12 能量（爆发节点）'},
    {lv:8, text:'范围与持续 +20%，命中定身 1.2 秒'},
    {lv:10,text:'威力再 +15%，开局能量 +15'},
  ],
  passive:[
    {lv:2, evolve:true, text:'每答对额外回蓝 +3（技能转得更快）'},
    {lv:3, text:'英雄攻击 +2%'},
    {lv:4, evolve:true, text:'每局 2 次「默契」：答错也不断连对'},
    {lv:6, text:'英雄攻击 +6%'},
    {lv:8, evolve:true, text:'技能冷却再 -15%'},
    {lv:10,text:'英雄攻击再 +4%，被动技能整体更强'},
  ],
  entry:[
    {lv:2, text:'入场技效果 +6%（开局攻击与能量增益同步提升）'},
    {lv:4, evolve:true, text:'质变：开局全队攻击增益额外强化'},
    {lv:6, text:'开局能量回复进一步提升'},
    {lv:8, evolve:true, text:'质变：入场技效果再上一档'},
    {lv:10,text:'入场技效果圆满，开局增益达到满额'},
  ],
  link:[
    {lv:2, text:'连携技效果 +6%（助战伤害同步提升）'},
    {lv:4, evolve:true, text:'质变：助战伤害额外提升'},
    {lv:6, text:'助战回蓝进一步提升'},
    {lv:8, evolve:true, text:'质变：连携技效果再上一档'},
    {lv:10,text:'连携技效果圆满，助战伤害达到满额'},
  ],
};
// 八属性突破结晶归并到三类现有材料（火/梦魇/生命/艺术→情感；逻辑/机械/秩序/空间→理性；水/自然/星辰→记忆）
const CRY_KEY={fire:'cryE',dream:'cryE',life:'cryE',art:'cryE',logic:'cryR',mech:'cryR',order:'cryR',space:'cryR',water:'cryM',nature:'cryM',star:'cryM',emotion:'cryE',reason:'cryR',memory:'cryM'};
const CRY_NAME={cryE:'情感结晶', cryR:'理性结晶', cryM:'记忆结晶'};
// 旧三属性 → 新八属性 兜底映射（敌人/旧存档/塔等尚未重标的数据使用）
const LEGACY_ELEM_MAP={emotion:'dream', reason:'order', memory:'water'};
function normElem(e){ if(!e) return 'order'; if(ELEM_DEFS[e]) return e; return LEGACY_ELEM_MAP[e]||'order'; }
function wallCost(lv){ return {wood:8+lv*6, stone:8+lv*6, iron: lv>=4?Math.floor(lv/2):0}; }
function wallHearts(lv){ return 3 + Math.min(3, Math.floor((lv-1)/3)); }
function breakCost(b){ return {wood:60+b*40, iron:3+b*3, copper:b>=2?b*2:0, mithril:b>=4?1:0}; }   // 阶位突破只吃木材+矿石，不花点券
function shardMap(d){ d = d || D; d.shards = d.shards || {}; return d.shards; }
function shardOf(id, d){ return shardMap(d)[id] || 0; }
function shardAdd(id, n, d){ const m = shardMap(d); m[id] = Math.max(0, (m[id]||0) + n); return m[id]; }
function shardSpend(id, n){ const m = shardMap(); if((m[id]||0) < n) return false; m[id] -= n; return true; }

/* ---------- 技能养成（入场技 / 被动技 / 决战技 / 连携技，各 Lv1~10，只吃英雄碎片） ---------- */
const SKILL_KIND_LABEL = {entry:'入场技', passive:'被动技', ult:'决战技', link:'连携技'};
function skillLvMap(d){ d=d||D; d.skillLv=d.skillLv||{}; return d.skillLv; }
function skillLvOf(id, d){
  const m = skillLvMap(d)[id]||{};
  // 旧档兼容：a→决战技(ult)，p→被动技(passive)；入场/连携默认 1
  const entry  = Math.min(SKILL_LV_MAX, Math.max(1, m.entry??1));
  const passive= Math.min(SKILL_LV_MAX, Math.max(1, m.passive??(m.p??1)));
  let    ult   = Math.min(SKILL_LV_MAX, Math.max(1, m.ult??(m.a??1)));
  const link   = Math.min(SKILL_LV_MAX, Math.max(1, m.link??1));
  // 娱乐模式「共鸣」：本局临时加技能等级，不写存档
  if(typeof rogueSkillBonus === 'function') ult = Math.min(SKILL_LV_MAX, ult + rogueSkillBonus(id));
  return {entry, passive, ult, link};
}
function skillUpCost(kind, lv){ return kind==='ult' ? (3+2*(lv-1)) : (2+2*(lv-1)); }   // 决战技偏贵，其余三类偏便宜
function heroSkillLv(h){ return skillLvOf(h.id).ult; }      // 决战技等级（原主动）
function heroPassiveLv(h){ return skillLvOf(h.id).passive; }    // 被动技等级
function heroEntryLv(h){ return skillLvOf(h.id).entry; }    // 入场技等级
function heroLinkLv(h){ return skillLvOf(h.id).link; }      // 连携技等级
/* ---------- 入场技（开局仅一次）/ 连携技（同属性队友放决战时助战）执行器；具体数值在英雄 entry/link 段，未配置则空跑 ---------- */
/* UR 专属入场/连携默认值；其余英雄按稀有度档位补全 */
const ENTRY_DEFAULTS = {
  libai:{atkPct:8, mana:10}, archimedes:{shield:2, mana:10}, wan:{gold:120, mana:10},
  zhezhi:{atkPct:6, mana:8}, luban:{shield:2, gold:80}, lumiere:{mana:12}, palasha:{shield:1, hearts:1}
};
const LINK_DEFAULTS = {
  libai:{pct:120, mana:6}, archimedes:{pct:110}, wan:{pct:100, mana:6},
  zhezhi:{pct:90}, luban:{cdCut:2, pct:80}, lumiere:{pct:90, mana:6}, palasha:{mana:8}
};
function rarityTier(h){ return h.limited?'UR':(h.star===5?'SSR':h.star===4?'SR':'R'); }
/* 入场技（开局一次）档位：全队攻击 + 开局能量；数值随入场技等级每级 +6% */
const ENTRY_TIER = {
  UR:{atkPct:8, mana:10}, SSR:{atkPct:5, mana:8}, SR:{atkPct:3, mana:6}, R:{atkPct:2, mana:4}
};
/* 连携技（同属性队友放决战时助战）档位：助战伤害 + 回蓝；数值随连携技等级每级 +6% */
const LINK_TIER = {
  UR:{pct:110, mana:6}, SSR:{pct:90, mana:4}, SR:{pct:75, mana:3}, R:{pct:60}
};
function entryDefaultFor(h){ return ENTRY_TIER[rarityTier(h)]; }
function linkDefaultFor(h){ return LINK_TIER[rarityTier(h)]; }
function entryDescOf(h){
  const t = ENTRY_TIER[rarityTier(h)];
  return `战斗开始立即生效：全队攻击 +${t.atkPct}%，开局能量 +${t.mana}（随入场技等级成长）`;
}
function linkDescOf(h){
  const t = LINK_TIER[rarityTier(h)];
  let s = `同属性队友释放决战技时助战：以 ${t.pct}% 攻击力打击最强敌人`;
  if(t.mana) s += `，并回复 ${t.mana} 点能量`;
  return s + '（随连携技等级成长）';
}
function entryMul(h){ return 1 + (heroEntryLv(h)-1)*0.06; }
function linkMul(h){ return 1 + (heroLinkLv(h)-1)*0.06; }
function runEntrySkill(h){
  if(!B || !h) return;
  const p = h.entry || ENTRY_DEFAULTS[h.id] || entryDefaultFor(h); if(!p) return;
  const m = entryMul(h);
  if(p.mana)  B.mana  = Math.min(B.manaMax, B.mana + Math.round(p.mana*m));
  if(p.shield) addShield(Math.round(p.shield*m));
  if(p.gold)  B.gold  = (B.gold||0) + Math.round(p.gold*m);
  if(p.hearts) B.hearts = Math.min(B.heartsCap, B.hearts + Math.round(p.hearts*m));
  if(p.atkPct) B.entryAtkMul = (B.entryAtkMul||1) * (1 + p.atkPct/100);   // 开局全队攻击加成（预留，由 heroAtkOf 读取）
  if(B.floats) B.floats.push({text:`✨ ${h.name} · 入场技`, x:0.5, y:0.26, life:1.2, color:'#7fb06a'});
}
function runLinkSkill(trigger, h){
  if(!B || !h || !trigger) return;
  const p = h.link || LINK_DEFAULTS[h.id] || linkDefaultFor(h); if(!p) return;
  const m = linkMul(h);
  if(p.mana) B.mana = Math.min(B.manaMax, B.mana + Math.round(p.mana*m));
  if(p.cdCut && B.skillCd){ Object.keys(B.skillCd).forEach(k=>{ B.skillCd[k] = Math.max(0, B.skillCd[k] - p.cdCut*m); }); }
  if(p.pct){
    const elem = h.element||'reason', list = aliveList();
    if(list.length){
      const ts = pickTargets(list, 1, p.pick||'strong');
      const atk = heroAtkOf(h);
      ts.forEach(t=>{
        hitEnemy(t, atk*(p.pct/100)*m, elem);
        const MP = monsterPos(t); if(MP) pulse(MP.x, MP.y, '#ffe08a', 0.04);
      });
    }
  }
  if(B.floats) B.floats.push({text:`🤝 ${h.name} · 连携助战`, x:0.5, y:0.34, life:1.1, color:'#8a5fe8'});
}
function skillUp(id, kind){
  const h = HERO_MAP[id]; if(!h) return false;
  const cur = skillLvOf(id)[kind];
  if(cur >= SKILL_LV_MAX){ toast('已经满级了'); return false; }
  const need = skillUpCost(kind, cur);
  if(shardOf(id) < need){ toast(`碎片不够（${shardOf(id)}/${need}）：抽到重复的这个英雄会自动转碎片`); return false; }
  shardSpend(id, need);
  const m = skillLvMap(); m[id] = m[id] || {}; m[id][kind] = cur + 1;
  writeSaveData(currentSaveId(), D);
  toast(`${h.name} ${SKILL_KIND_LABEL[kind]||'技能'} → Lv.${cur+1}`);
  return true;
}
/* ---------- 历练等级（Lv1~100，每级 1 点能力点，每 20 级一次突破） ---------- */
function heroLvMap(d){ d=d||D; d.heroLv=d.heroLv||{}; return d.heroLv; }
function heroLvExpMap(d){ d=d||D; d.heroLvExp=d.heroLvExp||{}; return d.heroLvExp; }
function heroLvBreakMap(d){ d=d||D; d.heroLvBreak=d.heroLvBreak||{}; return d.heroLvBreak; }
function heroLvOf(h){ return Math.min(HERO_LV_MAX, Math.max(1, heroLvMap()[h.id]||1)); }
function heroLvExpOf(h){ return heroLvExpMap()[h.id]||0; }
function heroLvExpNeed(lv){ return 5 + Math.round(lv*0.55); }
function heroLvBreakOf(h){ return Math.min(4, heroLvBreakMap()[h.id]||0); }
function heroLvBreakCost(h){
  const st = heroLvBreakOf(h), cry = CRY_KEY[h.element||'reason'];
  return {wood: 160 + 120*st, [cry]: 6 + 5*st};
}
function heroLvNeedBreak(h){ const lv=heroLvOf(h), st=heroLvBreakOf(h); return st<4 && lv===LV_BREAK_AT[st]; }
function heroLvUp(id){
  const h = HERO_MAP[id]; const lv = heroLvOf(h);
  if(lv >= HERO_LV_MAX){ toast('已经 100 级（满级）'); return false; }
  if(heroLvNeedBreak(h)){ toast(`到 ${LV_BREAK_AT[heroLvBreakOf(h)]} 级了，先做突破才能继续升`); return false; }
  if(matHave('scroll') < 1){ toast('经验卷轴不够：素材关的知识点关、推层胜利、错题整理都会给，商城也能买'); return false; }
  matAdd('scroll', -1);   // 历练升级只吃经验卷轴
  heroLvMap()[id] = lv + 1;
  writeSaveData(currentSaveId(), D);
  return true;
}
function heroLvBreakUp(id){
  const h = HERO_MAP[id];
  if(!heroLvNeedBreak(h)){ toast('还没到突破等级'); return false; }
  const cost = heroLvBreakCost(h);
  if(!matSpend(cost)){ toast(`突破材料不够：${costText(cost)}`); return false; }
  heroLvBreakMap()[id] = heroLvBreakOf(h) + 1;
  writeSaveData(currentSaveId(), D);
  toast(`${h.name} 突破 ${heroLvBreakOf(h)}/4${heroLvBreakOf(h)===4?' · 额外获得 1 点能力点':''}`);
  return true;
}
function heroExpAdd(d, n){ /* 历练改用经验卷轴，旧的"历练经验"不再发放 */ }
/* ---------- 能力加点（五维） ---------- */
function attrMap(d){ d=d||D; d.attrPts=d.attrPts||{}; return d.attrPts; }
function attrOf(h){ const m = attrMap()[h.id]||{}; return {atk:m.atk||0, crit:m.crit||0, critDmg:m.critDmg||0, cd:m.cd||0, faction:m.faction||0}; }
function attrUsed(h){ const a=attrOf(h); return a.atk+a.crit+a.critDmg+a.cd+a.faction; }
function attrPool(h){ return (heroLvOf(h)-1) + (heroLvBreakOf(h)>=4?1:0); }
function attrFree(h){ return Math.max(0, attrPool(h) - attrUsed(h)); }
function attrAdd(id, k){
  const h = HERO_MAP[id]; const cur = attrOf(h);
  if(!(k in cur)) return false;
  if(attrFree(h) <= 0){ toast('没有可用的能力点：升一级就多 1 点'); return false; }
  if(cur[k] >= ATTR_MAX){ toast(`${ATTR_DEFS.find(d=>d.k===k).name}已到单维上限 ${ATTR_MAX} 点`); return false; }
  const m = attrMap(); m[id]=m[id]||{}; m[id][k]=(m[id][k]||0)+1;
  writeSaveData(currentSaveId(), D);
  return true;
}
function critRateOf(h){ return Math.min(0.75, attrOf(h).crit*0.005 + wpnStat(h.id,'crit') + coneStat(h.id,'crit')); }
function critDmgOf(h){ return 1.5 + attrOf(h).critDmg*0.02 + wpnStat(h.id,'critDmg') + coneStat(h.id,'critDmg'); }
function cdCutOf(h){ return Math.min(0.55, attrOf(h).cd*0.004 + (heroPassiveLv(h)>=8?0.15:0) + wpnStat(h.id,'cd') + coneStat(h.id,'cd')); }
function factionMulOf(h){ return 1 + attrOf(h).faction*0.008; }
/* ---------- 同属性回响：队伍里同属性的英雄越多，彼此攻击越高（2 人 +5%、3 人 +10%） ---------- */
const ECHO_CN = {reason:'理性', emotion:'情感', memory:'记忆', fire:'火炎', water:'水冰', nature:'自然', mech:'机械', heaven:'天穹', star:'星辰', dream:'梦魇', order:'秩序'};
function echoTeamArr(){
  if(typeof B !== 'undefined' && B && Array.isArray(B.team) && B.team.length) return B.team;
  if(D && Array.isArray(D.team) && D.team.length) return D.team.map(id=>HERO_MAP[id]).filter(Boolean);
  return [];
}
function echoMulFor(h){
  if(!h || !h.element) return 1;
  const arr = echoTeamArr();
  if(arr.length < 2) return 1;
  const n = arr.filter(x=>x && x.element === h.element).length;
  return n >= 3 ? 1.10 : (n >= 2 ? 1.05 : 1);
}
/* 当前编队实际生效的同属性回响：逐条列出（≥2 名同属性才有加成） */
function echoList(){
  const arr = echoTeamArr(), cnt = {};
  arr.forEach(h=>{ if(h && h.element) cnt[h.element] = (cnt[h.element]||0)+1; });
  return Object.keys(cnt).map(k=>{
    const n = cnt[k], pct = n>=3?10:(n>=2?5:0);
    return {elem:k, n, pct, cn:(ECHO_CN[k]||k), ico:(ELEM_DEFS[k]&&ELEM_DEFS[k].ico)||''};
  }).filter(e=>e.pct>0);
}
function echoBest(){
  const list = echoList();
  let best = {elem:null, n:0, pct:0};
  list.forEach(e=>{ if(e.pct > best.pct) best = {elem:e.elem, n:e.n, pct:e.pct}; });
  return best;
}
function heroAtkOf(h){
  const brk = ((D&&D.breaks)||{})[h.id]||0;
  const p = heroPassiveLv(h);
  const passiveAtk = (p-1)*0.006 + (p>=3?0.02:0) + (p>=6?0.06:0) + (p>=10?0.04:0);
  const attrAtk = attrOf(h).atk*0.006;
  const wpn = (typeof weaponOfHero === 'function') ? weaponOfHero(h.id) : null;
  const cone = (typeof coneOfHero === 'function') ? coneOfHero(h.id) : null;
  const coneAtk = cone ? (cone.atk||0) + (cone.owner===h.id ? 0.06 : 0) : 0;
  const skinB = (D && D.skins && D.skins[h.id]) ? HERO_SKIN_BUFF : 0;   // 皮肤微量加成
  return Math.round((h.baseAtk||0)*(1 + 0.06*brk + passiveAtk + attrAtk + (wpn ? (wpn.atk||0) : 0) + coneAtk + skinB) * echoMulFor(h) * (B && B.entryAtkMul ? B.entryAtkMul : 1));   // 同属性回响 + 入场技开局加成
}
function mats(){ D.mats = D.mats || {}; return D.mats; }
/* 未成年模式：木材/矿石/结晶统一折算为「万象宝石」，成年模式保留原素材分类 */
const UNIFY_MATS=['wood','stone','iron','copper','mithril','cryE','cryR','cryM'];
function unifyMat(k){ if(isMinorMode && isMinorMode() && UNIFY_MATS.includes(k)) return 'gemstone'; return k; }
function matHave(k){ const m=mats(); k=unifyMat(k); if(k==='coins'||k==='gem') return D.gems; return m[k]||0; }
function matAdd(k,n){ const m=mats(); k=unifyMat(k); if(k==='coins'||k==='gem'){ D.gems+=n; return; } m[k]=(m[k]||0)+n; }
function matSpend(cost){ // 返回 true 表示扣除成功
  if(isMinorMode && isMinorMode()){
    const unified={};
    for(const k in cost){ if(cost[k]>0){ const uk=unifyMat(k); unified[uk]=(unified[uk]||0)+cost[k]; } }
    for(const k in unified){ if(matHave(k)<unified[k]) return false; }
    for(const k in unified){ matAdd(k,-unified[k]); }
    return true;
  }
  for(const k in cost){ if(cost[k]>0 && matHave(k)<cost[k]) return false; }
  for(const k in cost){ if(cost[k]>0) matAdd(k,-cost[k]); }
  return true;
}
function costText(cost){
  if(isMinorMode && isMinorMode()){
    const unified={};
    for(const k in cost){ if(cost[k]>0){ const uk=unifyMat(k); unified[uk]=(unified[uk]||0)+cost[k]; } }
    return Object.keys(unified).filter(k=>unified[k]>0).map(k=>{
      const it=(k==='coins'||k==='gem')?{name:'点券',id:'02'}:ITEM_BY_KEY[k];
      return `${it.name} ${unified[k]}`;
    }).join(' · ');
  }
  return Object.keys(cost).filter(k=>cost[k]>0).map(k=>{
    const it = (k==='coins'||k==='gem')?{name:'点券',id:'02'}:ITEM_BY_KEY[k];
    return `${it.name} ${cost[k]}`;
  }).join(' · ');
}
const WEEK_CN=['周日','周一','周二','周三','周四','周五','周六'];
const LIMITED_POOLS=[
  {heroId:'luban',      days:[1], label:'周一'},
  {heroId:'archimedes', days:[2], label:'周二'},
  {heroId:'lumiere',    days:[3], label:'周三'},
  {heroId:'zhezhi',     days:[4], label:'周四'},
  {heroId:'palasha',    days:[5], label:'周五'},
  {heroId:'wan',        days:[6], label:'周六'},
  {heroId:'libai',      days:[0], label:'周日'},
];
function limitedOpen(p){ return p.days.includes(new Date().getDay()); }
function limitedToday(){ const t=new Date().getDay(); return LIMITED_POOLS.filter(p=>p.days.includes(t)); }
function limitedScheduleCard(){
  const today=new Date().getDay();
  const chips=LIMITED_POOLS.map(p=>{
    const on=p.days.includes(today);
    return `<span class="herochip" style="${on?'outline:2px solid #E8A33C;background:#FFF3DA':''}">${p.label} ${heroMini(HERO_MAP[p.heroId])}${HERO_MAP[p.heroId].name}${on?' · 今天':''}</span>`;
  }).join('') + `<span class="herochip" style="${today===0?'outline:2px solid #E8A33C;background:#FFF3DA':''}">周日 今天不开放</span>`;
  const tip = today===0
    ? '今天是<b>周日，限定池今天不开放</b>，6 位限定角色都不开放；想抽的话明天（周一）轮到鲁班。'
    : `今天是<b>${WEEK_CN[today]}</b>，开放：<b>${limitedToday().map(p=>HERO_MAP[p.heroId].name).join('、')}</b>。每位限定角色只有自己那一天，过了要等下周。`;
  return `<div class="recordcard" style="margin-top:10px"><b>限定池本周安排</b>
    <div class="row mt8" style="flex-wrap:wrap;gap:6px">${chips}</div>
    <p class="small mt8" style="color:#8b6b3a">${tip} 每周一重新开始，概率与保底跟着每位角色自己的池子累计，不会因为换天清零。</p></div>`;
}
const ART_TRE={ "01":"@@A232@@","02":"@@A233@@","03":"@@A234@@","04":"@@A235@@","05":"@@A236@@","06":"@@A237@@","07":"@@A238@@","08":"@@A239@@","09":"@@A240@@","10":"@@A220@@","11":"@@A221@@","12":"@@A222@@","13":"@@A223@@","14":"@@A224@@","15":"@@A225@@","16":"@@A226@@","17":"@@A227@@","18":"@@A228@@","19":"@@A229@@","20":"@@A230@@","21":"@@A231@@" };
const TREASURES=[{id:"01",name:"钱包",rarity:"普通",desc:"鼓鼓的旧皮钱包，装过不少人的私房钱。"},{id:"02",name:"货物箱",rarity:"普通",desc:"边贸商队的货箱，木板上还留着封条。"},{id:"03",name:"陶罐",rarity:"普通",desc:"城郊出土的陶罐，罐口有道细裂纹。"},{id:"04",name:"钥匙",rarity:"普通",desc:"一把黄铜钥匙，不知道开哪扇门。"},{id:"05",name:"罗盘",rarity:"普通",desc:"指针总是偏向城墙的方向。"},{id:"06",name:"手表",rarity:"稀有",desc:"停在某个夜晚的旧表，上弦还能走。"},{id:"07",name:"墨镜",rarity:"稀有",desc:"守城军师的必备装束，据说能看穿风向。"},{id:"08",name:"水晶球",rarity:"稀有",desc:"摇一摇，里面会飘起细雪。"},{id:"09",name:"海盗旗",rarity:"稀有",desc:"从沉船桅杆上摘下的旗，还带着咸味。"},{id:"10",name:"玉佩",rarity:"稀有",desc:"温润的和田玉，雕着缠枝纹。"},{id:"11",name:"钻石",rarity:"珍贵",desc:"切面多到数不清，光一晃就发烫。"},{id:"12",name:"戒指",rarity:"珍贵",desc:"镶着一圈碎钻的老式戒，内壁刻着名字。"},{id:"13",name:"项链",rarity:"珍贵",desc:"银链上挂着一枚小小的月牙坠。"},{id:"14",name:"高跟鞋",rarity:"珍贵",desc:"只找到一只，另一只下落不明。"},{id:"15",name:"金元宝",rarity:"珍贵",desc:"沉甸甸的，真金，敲一下有声。"},{id:"16",name:"翡翠白菜",rarity:"珍贵",desc:"菜叶上的虫子都雕出来了，寓意百财。"},{id:"17",name:"王冠",rarity:"传说",desc:"不知道是哪位旧王的，戴着有点沉。"},{id:"18",name:"石像",rarity:"传说",desc:"半人高的石雕，神情严肃得让人不敢多看。"},{id:"19",name:"宝箱",rarity:"传说",desc:"铜锁早锈死了，摇一摇里面有响动。"},{id:"20",name:"夜明珠",rarity:"传说",desc:"关灯后会亮一整夜，照得墙影发蓝。"},{id:"21",name:"传国玉玺",rarity:"传说",desc:"据说碰过它的人，都会做同一个梦。"}];
const SKIN={wan:{owner:"wan",name:"奇迹之夜",art:"skin_wan"},zhezhi:{owner:"zhezhi",name:"一梦敦煌",art:"skin_zhezhi"},archimedes:{owner:"archimedes",name:"天岁当兴",art:"skin_archimedes"},ruibao_xmas:{owner:"ruibao",name:"冬夜暖喵",art:"skin_ruibao_xmas",shop:false},ruibao_dh:{owner:"ruibao",name:"金珞飞喵",art:"skin_ruibao_dh",shop:true},ruibao_cny:{owner:"ruibao",name:"瑞喵贺岁",art:"skin_ruibao_cny",shop:false},dracula_blood:{owner:"dracula",name:"血月公爵",art:"skin_dracula_blood",shop:true},lumiere_dual:{owner:"lumiere",name:"镜碎双色",art:"skin_lumiere_dual",shop:true},luban_star:{owner:"luban",name:"上元星灯",art:"skin_luban_star",shop:true},palasha_death:{owner:"palasha",name:"亡灵芭蕾",art:"skin_palasha_death",shop:true},libai_umbrella:{owner:"libai",name:"烟雨醉剑",art:"skin_libai_umbrella",shop:true}};
function skinItemsOf(owner){return Object.keys(SKIN).filter(k=>SKIN[k].owner===owner).map(k=>({key:k,...SKIN[k]}));}
function wornSkinKey(hid){const w=D&&D.skins&&D.skins[hid];if(!w)return "";if(w===true){const it=skinItemsOf(hid)[0];return it?it.key:"";}return w;}
function wornSkinDef(hid){const k=wornSkinKey(hid);return k?SKIN[k]:null;}
const ART={alchemist:"@@A688@@",archer:"@@A25@@",archimedes:"@@A26@@",bomber:"@@A27@@",cowboy:"@@A28@@",detective:"@@A29@@",diangong:"@@A30@@",dracula:"@@A31@@",dragon:"@@A32@@",fairy:"@@A33@@",falconer:"@@A34@@",fengine:"@@A35@@",genie:"@@A36@@",guanxing:"@@A37@@",heiran:"@@A38@@",inquisitor:"@@A39@@",king:"@@A40@@",magician:"@@A41@@",mecha:"@@A42@@",mermaid:"@@A43@@",meteor:"@@A44@@",missionary:"@@A45@@",mystic:"@@A46@@",navigator:"@@A47@@",poseidon:"@@A48@@",qin:"@@A49@@",raphael:"@@A50@@",scorching:"@@A51@@",shenghen:"@@A52@@",shiyiren:"@@A53@@",shopkeeper:"@@A54@@",suiren:"@@A55@@",swordsman:"@@A56@@",unicorn:"@@A57@@",wan:"@@A58@@",windwhisperer:"@@A59@@",xuenv:"@@A60@@",zhezhi:"@@A61@@",zhupaoshi:"@@A62@@",bell:"@@A63@@",ecko:"@@A64@@",bulwark:"@@A65@@",ranger:"@@A66@@",ash:"@@A67@@",pile:"@@A68@@",bellona:"@@A69@@",relic:"@@A70@@",liangtian:"@@A71@@",bamboo:"@@A72@@",skin_wan:"@@A73@@",skin_zhezhi:"@@A74@@",skin_archimedes:"@@A75@@",luban:"@@A763@@",lumiere:"@@A367@@",palasha:"@@A368@@",michael:"@@A369@@",hypatia:"@@A370@@",nightwake:"@@A371@@",hengji:"@@A372@@",dagululu:"@@A373@@",xingdou:"@@A374@@",qingdeng:"@@A375@@",feixian:"@@A376@@",baihe:"@@A377@@",zuchongzhi:"@@A378@@",shuangsheng:"@@A379@@",jiepai:"@@A380@@",layi:"@@A381@@",tiexiu:"@@A382@@",caomengshi:"@@A383@@",icarus:"@@A384@@",pascal:"@@A385@@",turing:"@@A386@@",tuoyinjia:"@@A387@@",yaolishi:"@@A388@@",galileo:"@@A389@@",zhushike:"@@A390@@",mo:"@@A391@@",muheng:"@@A392@@",chuipaoren:"@@A393@@",jianyingren:"@@A394@@",kezishi:"@@A395@@",moyaoshi:"@@A396@@",penjingshi:"@@A397@@",tingzhuzhe:"@@A398@@",xiaocaifeng:"@@A399@@",xiubujiang:"@@A400@@",huoqishi:"@@A401@@",zhongbiaojiang:"@@A402@@",lingpaoyuan:"@@A403@@",zhushenjiang:"@@A404@@",dengyuzhe:"@@A405@@",biluzhe:"@@A406@@",medusa:"@@A768@@",libai:"@@A770@@",huayin:"@@A772@@",starknight:"@@A774@@",magicalgirl:"@@A775@@",satan:"@@A776@@",skin_dracula_blood:"@@A777@@",qinglong:"@@A778@@",cybergirl:"@@A779@@",haiwang:"@@A780@@",chixiao:"@@A781@@",alice:"@@A782@@",kyogenshi:"@@A783@@",binder:"@@A784@@",ruibao:"@@A785@@",longjun:"@@A798@@",jiutail:"@@A799@@",leiming:"@@A800@@",canglong:"@@A804@@",weixiu:"@@A806@@",cuifeng:"@@A807@@",zhiyu:"@@A808@@",skin_ruibao_xmas:"@@A880@@",skin_ruibao_dh:"@@A881@@",skin_ruibao_cny:"@@A882@@",skin_lumiere_dual:"@@A886@@",skin_luban_star:"@@A888@@",skin_palasha_death:"@@A890@@",skin_libai_umbrella:"@@A898@@"};
const ART_THUMB={  alchemist:'@@A745@@', archer:'@@A490@@', archimedes:'@@A491@@', ash:'@@A492@@', baihe:'@@A493@@', bamboo:'@@A494@@', bell:'@@A495@@', bellona:'@@A496@@', biluzhe:'@@A497@@', bomber:'@@A498@@', bulwark:'@@A499@@', caomengshi:'@@A500@@', chuipaoren:'@@A501@@', cowboy:'@@A502@@', dagululu:'@@A503@@', dengyuzhe:'@@A504@@', detective:'@@A505@@', diangong:'@@A506@@', dracula:'@@A507@@', dragon:'@@A508@@', ecko:'@@A509@@', fairy:'@@A510@@', falconer:'@@A511@@', feixian:'@@A512@@', fengine:'@@A513@@', galileo:'@@A514@@', genie:'@@A515@@', guanxing:'@@A516@@', heiran:'@@A517@@', hengji:'@@A518@@', huoqishi:'@@A519@@', hypatia:'@@A520@@', icarus:'@@A521@@', inquisitor:'@@A522@@', jianyingren:'@@A523@@', jiepai:'@@A524@@', kezishi:'@@A525@@', king:'@@A526@@', layi:'@@A527@@', liangtian:'@@A528@@', lingpaoyuan:'@@A529@@', luban:'@@A530@@', lumiere:'@@A531@@', magician:'@@A532@@', mecha:'@@A533@@', mermaid:'@@A534@@', meteor:'@@A535@@', michael:'@@A536@@', missionary:'@@A537@@', mo:'@@A538@@', moyaoshi:'@@A539@@', muheng:'@@A540@@', mystic:'@@A541@@', navigator:'@@A542@@', nightwake:'@@A543@@', palasha:'@@A544@@', pascal:'@@A545@@', penjingshi:'@@A546@@', pile:'@@A547@@', poseidon:'@@A548@@', qin:'@@A549@@', qingdeng:'@@A550@@', ranger:'@@A551@@', raphael:'@@A552@@', relic:'@@A553@@', scorching:'@@A554@@', shenghen:'@@A555@@', shiyiren:'@@A556@@', shopkeeper:'@@A557@@', shuangsheng:'@@A558@@', skin_archimedes:'@@A559@@', skin_wan:'@@A560@@', skin_zhezhi:'@@A561@@', suiren:'@@A562@@', swordsman:'@@A563@@', tiexiu:'@@A564@@', tingzhuzhe:'@@A565@@', tuoyinjia:'@@A566@@', turing:'@@A567@@', unicorn:'@@A568@@', wan:'@@A569@@', windwhisperer:'@@A570@@', xiaocaifeng:'@@A571@@', xingdou:'@@A572@@', xiubujiang:'@@A573@@', xuenv:'@@A574@@', yaolishi:'@@A575@@', zhezhi:'@@A576@@', zhongbiaojiang:'@@A577@@', zhupaoshi:'@@A578@@', zhushenjiang:'@@A579@@', zhushike:'@@A580@@', zuchongzhi:'@@A581@@', medusa:'@@A769@@', libai:'@@A771@@', huayin:'@@A773@@',starknight:'@@A786@@',magicalgirl:'@@A787@@',satan:'@@A788@@',skin_dracula_blood:'@@A789@@',qinglong:'@@A790@@',cybergirl:'@@A791@@',haiwang:'@@A792@@',chixiao:'@@A793@@',alice:'@@A794@@',kyogenshi:'@@A795@@',binder:'@@A796@@',ruibao:'@@A797@@',longjun:'@@A801@@',jiutail:'@@A802@@',leiming:'@@A803@@',canglong:'@@A805@@',weixiu:'@@A809@@',cuifeng:'@@A810@@',zhiyu:'@@A811@@',skin_ruibao_xmas:'@@A883@@',skin_ruibao_dh:'@@A884@@',skin_ruibao_cny:'@@A885@@',skin_lumiere_dual:'@@A887@@',skin_luban_star:'@@A889@@',skin_palasha_death:'@@A891@@',skin_libai_umbrella:'@@A899@@'  }
function heroThumbSrc(h){
  const sk = wornSkinDef(h.id);
  if(sk && ART_THUMB[sk.art]) return ART_THUMB[sk.art];
  return ART_THUMB[h.id] || ART[h.id] || '';
}
;
/* ---------- 立绘素材（内嵌，离线可用） ---------- */
function heroArtSrc(h){
  const sk = wornSkinDef(h.id);
  if(sk && ART[sk.art]) return ART[sk.art];
  return ART[h.id] || '';
}
/* 通用无图徽章：名称首字，替代 emoji 图标 */
function artBadge(name, cls){
  const ch = String(name||'?').slice(0,1);
  return `<span class="artbadge ${cls||''}">${ch}</span>`;
}
function artIcon(map, key, name, cls){
  const src = map && map[key];
  if(src) return `<img class="${cls||''}" src="${src}" alt="${name||''}">`;
  return artBadge(name, cls);
}
(function(){var st=document.createElement('style');st.textContent='.artbadge{display:inline-flex;align-items:center;justify-content:center;font-weight:900;border-radius:9px;background:rgba(120,90,40,.12);color:#6b4f26;line-height:1}.artbadge.fgi{font-size:20px}';document.head.appendChild(st);})();
function heroFace(h, cls){
  const src = (typeof heroThumbSrc==='function' ? heroThumbSrc(h) : '') || heroArtSrc(h);
  if(!src) return heroMini(h);
  return `<img class="face ${cls||''}" src="${src}" alt="${h.name}" data-fb="${(h.name||'?').slice(0,1)}"
    onerror="this.replaceWith(document.createTextNode(this.getAttribute('data-fb')||this.alt))">`;
}
/* 英雄小头像：一律用立绘缩略图，没有图就用名字首字徽章 —— 不再用 emoji 代替英雄 */
(function(){
  var st=document.createElement('style');
  st.textContent=''
    +'.hmini{width:1.45em;height:1.45em;border-radius:50%;object-fit:cover;object-position:center 18%;vertical-align:-.36em;margin-right:.3em;background:#fff;border:1px solid rgba(120,90,50,.28);box-shadow:0 1px 2px rgba(0,0,0,.08);flex:0 0 auto}'
    +'.hmini.fa{display:inline-flex;align-items:center;justify-content:center;font-size:.86em;font-weight:900;color:#7a5a2e;background:linear-gradient(180deg,#FFEEC6,#F3D399);border:1px solid rgba(150,110,50,.36);font-family:inherit;line-height:1}'
    +'.eico-ch{font-size:21px;font-weight:900;line-height:1;color:#F4EAD6}'
    +'.eico.el-emotion .eico-ch{color:#FFB3A0}'
    +'.eico.el-reason .eico-ch{color:#A9D2F2}'
    +'.eico.el-memory .eico-ch{color:#D3BDFA}'
    +'.hart-fb{display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:16px;font-size:30px;font-weight:900;color:#7a5a2e;background:linear-gradient(180deg,#FFEEC6,#F3D399);border:1px solid #E8C98A}';
  document.head.appendChild(st);
  document.addEventListener('error', function(e){
    var t=e.target;
    if(t && t.tagName==='IMG' && t.classList && t.classList.contains('hmini')){
      var sp=document.createElement('span');
      sp.className='hmini fa';
      sp.textContent=String(t.alt||'?').slice(0,1);
      try{ t.replaceWith(sp); }catch(e2){}
    }
  }, true);
  // 通用图片兜底：任何图片加载失败都换首字徽章，避免浏览器破图图标
  document.addEventListener('error', function(e){
    var t=e.target;
    if(!t || t.tagName!=='IMG' || t.dataset.fbBound) return;
    t.dataset.fbBound='1';
    var ch=String(t.alt||'?').slice(0,1);
    var big=t.closest('.hd-art, .g-front, .hcard, .wrow, .fgplot, .seal-ic, .hs-item');
    var sp=document.createElement('span');
    sp.className=big?'hart-fb':'hmini fa';
    sp.textContent=ch;
    try{ t.replaceWith(sp); }catch(e2){}
  }, true);
})();
function heroMini(h, extra){
  if(!h) return '';
  var ch = String(h.name||'?').slice(0,1);
  var src = '';
  try{ src = (typeof heroThumbSrc==='function' ? heroThumbSrc(h) : '') || ''; }catch(e){}
  var cls = 'hmini' + (extra ? (' ' + extra) : '');
  if(src) return '<img class="' + cls + '" src="' + src + '" alt="' + h.name + '">';
  return '<span class="' + cls + ' fa">' + ch + '</span>';
}
function heroArtTag(h, style){
  const src = heroArtSrc(h);
  if(!src) return heroMini(h);
  return `<img src="${src}" alt="${h.name}" style="${style||''}" data-fb="${(h.name||'?').slice(0,1)}"
    onerror="this.replaceWith(document.createTextNode(this.getAttribute('data-fb')||this.alt))">`;
}

const ART_MAP={"desert":"@@A76@@","grassland":"@@A77@@","forest":"@@A78@@","lake":"@@A79@@","deepsea":"@@A80@@","cave":"@@A81@@","reason":"@@A82@@","cosmos":"@@A83@@","mars":"@@A84@@","abyss":"@@A85@@","lava":"@@A86@@","tundra":"@@A87@@","bridge":"@@A88@@","stage":"@@A89@@","plateau":"@@A90@@","moon":"@@A91@@","thundercloud":"@@A92@@","wulin":"@@A93@@","heaven":"@@A94@@","backstage":"@@A95@@","sandglass":"@@A96@@","frostlake":"@@A97@@","lavarift":"@@A98@@","fogcity":"@@A99@@","windplateau":"@@A100@@","tideharbor":"@@A101@@","wormhole":"@@A102@@","twinhall":"@@A103@@","nighttheater":"@@A104@@","starring":"@@A105@@","bramble":"@@A106@@","cloudstairs":"@@A107@@"};
/* ---------- 第 33–50 关：18 张新地图地面贴图 ---------- */
Object.assign(ART_MAP, {meltworks:"@@A108@@",saltflat:"@@A109@@",snowridge:"@@A110@@",rootcourt:"@@A111@@",stardust:"@@A112@@",thundertower:"@@A113@@",bloodaltar:"@@A114@@",gearworks:"@@A115@@",shadowwalk:"@@A116@@",tidebreak:"@@A117@@",sandtomb:"@@A118@@",crystalcave:"@@A119@@",forgeheart:"@@A120@@",silentsnow:"@@A121@@",floatingstones:"@@A122@@",rustfort:"@@A123@@",auroraplain:"@@A124@@",finalgate:"@@A125@@"});

const ART_UI={"recruitWide": "@@A126@@","home": "@@A127@@", "title": "@@A128@@", "recruit":"@@A129@@", "gold": "@@A130@@", "gem": "@@A131@@", "exp": "@@A132@@"};
ART_UI.heroWide={xuenv:"@@A752@@",bell:"@@A134@@",ecko:"@@A135@@",shenghen:"@@A136@@",swordsman:"@@A137@@",wan:"@@A138@@",dracula:"@@A139@@",zhezhi:"@@A140@@",raphael:"@@A141@@",poseidon:"@@A142@@",suiren:"@@A143@@",qin:"@@A144@@",mermaid:"@@A145@@",cowboy:"@@A146@@",dragon:"@@A147@@",archimedes:"@@A148@@",meteor:"@@A149@@",windwhisperer:"@@A150@@",bamboo:"@@A151@@",luban:"@@A761@@",lumiere:"@@A683@@",palasha:"@@A684@@",michael:"@@A753@@",hypatia:"@@A754@@",nightwake:"@@A755@@",hengji:"@@A757@@",dagululu:"@@A756@@",xingdou:"@@A758@@",qingdeng:"@@A762@@",feixian:"@@A759@@",baihe:"@@A760@@",longjun:"@@A877@@",canglong:"@@A878@@",libai:"@@A879@@"};


/* 戏命师·妄 限定池专属横幅（2:1，去字版，文字由 UI 渲染） */
const ART_PET={"yuyuan":"@@A152@@","ruibao":"@@A153@@"};

hydrateArt();   // 现在不转 Blob：统一用内嵌 data URI，兼容扫码页/微信/本地双击
const IMG_TOWER = {}, IMG_TOWER_WALL = {};
function towerImage(key){
  if(!ART_TOWER[key]) return null;
  if(!IMG_TOWER[key]){ const im=new Image(); im.src=ART_TOWER[key]; IMG_TOWER[key]=im; }
  return IMG_TOWER[key];
}
function wallImage(){
  if(!IMG_TOWER_WALL.im){ const im=new Image(); im.src=ART_WALL; IMG_TOWER_WALL.im=im; }
  return IMG_TOWER_WALL.im;
}
const IMG_BASE={};
function baseImage(){
  if(!IMG_BASE.im){ const im=new Image(); im.src=ART_BASE; IMG_BASE.im=im; }
  return IMG_BASE.im;
}
const IMG_MAP = {};
function mapImage(id){
  if(!ART_MAP[id]) return null;
  if(!IMG_MAP[id]){ const im=new Image(); im.src=ART_MAP[id]; IMG_MAP[id]=im; }
  return IMG_MAP[id];
}
/* ---------- 立绘：图片缓存与技能切入 ---------- */
/* 素材水化：base64 dataURL 只在启动时转一次 Blob URL，随后释放原字符串，
   避免"字符串副本 + 解码位图"两份同时普通（英雄越多越明显） */
function dataURLtoBlob(u){
  const i = u.indexOf(',');
  const meta = u.slice(5, i).split(';')[0] || 'image/webp';
  const bin = atob(u.slice(i+1));
  const buf = new Uint8Array(bin.length);
  for(let k=0;k<bin.length;k++) buf[k] = bin.charCodeAt(k);
  return new Blob([buf], {type:meta});
}
function hydrateArt(){
  /* 旧实现把内嵌 base64 转成 blob: URL 以省内存，但在这些场景会被拦成破碎图：
     file:// 双击打开、微信/QQ 内置浏览器、手机自带浏览器、部分沙箱 iframe（扫码页）。
     整包 html 才 3MB，直接保留 data URI 最稳，所有<手机都能显示。 */
  return 0;
}
/* 保留（备用）：需要时再把 dataURI 转 Blob */
function dataURLtoBlobKeep(u){ return dataURLtoBlob(u); }
const IMG_CACHE = {};
const IMG_ORDER = [];
const IMG_CAP = 12;                      // 同时最多解码 12 张立绘（约 5MB 位图）
function artImage(id, src){
  const u = src || ART[id];
  if(!u) return null;
  if(!IMG_CACHE[u]){
    const im=new Image(); im.src=u;
    IMG_CACHE[u]=im; IMG_ORDER.push(u);
    while(IMG_ORDER.length > IMG_CAP){
      const old = IMG_ORDER.shift();
      const oi = IMG_CACHE[old];
      if(oi && old!==u){ try{ oi.src=''; }catch(e){} delete IMG_CACHE[old]; }
    }
  } else {
    const k = IMG_ORDER.indexOf(u); if(k>=0){ IMG_ORDER.splice(k,1); IMG_ORDER.push(u); }
  }
  return IMG_CACHE[u];
}
function cutIn(hero, label){
  const src = heroArtSrc(hero);
  if(!src) return;
  const d=document.createElement('div');
  d.className='cutin';
  d.innerHTML=`<img src="${src}" alt=""><div class="cutin-name">${label||hero.skillName}</div>`;
  document.body.appendChild(d);
  setTimeout(()=>d.remove(), 1150);
}
/* ---------- 技能切入演出：UR 全屏 / SSR 中幅 / SR·R 小窗 ---------- */
const SKILL_TIER = h => h.limited ? 2 : (h.star===5 ? 1 : 0);
function shakeBattle(amp, ms){ B.shake = {amp, until:(B.time||0)+ms}; }
function skxParticles(root, ec, dur, burstAt){
  const cv=root.querySelector('.skx-cv'); if(!cv) return;
  const ctx=cv.getContext('2d'); const dpr=Math.min(2,window.devicePixelRatio||1);
  const W=cv.width=Math.floor(innerWidth*dpr), H=cv.height=Math.floor(innerHeight*dpr);
  const cx=W*0.32, cy=H*0.58, base=Math.min(W,H);
  const ps=[];
  for(let i=0;i<110;i++) ps.push({a:Math.random()*6.283, r:base*(0.3+Math.random()*0.7),
    r1:base*(0.8+Math.random()*0.5), sp:0.55+Math.random()*1.5, sz:(0.8+Math.random()*2.1)*dpr,
    o:0.3+Math.random()*0.6, hue:Math.random()<0.62?ec:'#ffe9b0'});
  const t0=performance.now();
  (function step(now){
    const t=(now-t0)/1000; ctx.clearRect(0,0,W,H);
    if(t*1000>dur){ ctx.clearRect(0,0,W,H); return; }
    const burst=t>burstAt;
    for(const p of ps){
      if(!burst){ p.r-=p.sp*dpr*1.7; p.a+=0.006; if(p.r<6*dpr){ p.r=p.r1; p.a=Math.random()*6.283; } }
      else { p.r+=(4+p.sp*9)*dpr*(t-burstAt+0.1); }
      const x=cx+Math.cos(p.a)*p.r, y=cy+Math.sin(p.a)*p.r*0.6;
      ctx.globalAlpha=burst?Math.max(0,1-(t-burstAt)*1.25):p.o;
      ctx.fillStyle=p.hue; ctx.beginPath(); ctx.arc(x,y,p.sz,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1; requestAnimationFrame(step);
  })(performance.now());
}
function summonDust(root, ec, dur){
  const cv=root.querySelector('.sum-cv'); if(!cv) return;
  const ctx=cv.getContext('2d'); const dpr=Math.min(2,window.devicePixelRatio||1);
  const W=cv.width=Math.floor(innerWidth*dpr), H=cv.height=Math.floor(innerHeight*dpr);
  const ps=[]; const N=Math.floor(80+Math.min(70, innerWidth/18));
  for(let i=0;i<N;i++) ps.push({x:Math.random()*W, y:H*(0.35+Math.random()*0.75), r:(0.7+Math.random()*1.7)*dpr,
    vy:-(0.25+Math.random()*0.75)*dpr, vx:(Math.random()-0.5)*0.18*dpr, o:0.18+Math.random()*0.7,
    ph:Math.random()*6.283, hue:Math.random()<0.72?ec:'#ffe9b0'});
  const t0=performance.now();
  (function step(now){
    const t=(now-t0)/1000; ctx.clearRect(0,0,W,H);
    if(t*1000>dur){ ctx.clearRect(0,0,W,H); return; }
    const fade=Math.min(1,Math.max(0,(dur/1000-t)/0.7));
    for(const p of ps){
      p.y+=p.vy*1.7; p.x+=p.vx+Math.sin(t*1.6+p.ph)*0.32*dpr;
      if(p.y<-12){ p.y=H+10; p.x=Math.random()*W; }
      const a=p.o*fade*(0.5+0.5*Math.sin(t*4+p.ph));
      ctx.globalAlpha=Math.max(0,a); ctx.fillStyle=p.hue;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1; requestAnimationFrame(step);
  })(performance.now());
}
function skillCinematic(h, label){
  const tier = SKILL_TIER(h);
  if(tier===0){ cutIn(h, label); return; }
  const src = heroArtSrc(h);
  if(!src){ cutIn(h, label); return; }
  const rar = RARITY_OF(h), ec = ELEM_COLOR[h.element] || '#ffd678', ur = tier===2;
  const life = ur ? 2280 : 1760;
  document.querySelectorAll('.skx,.ski').forEach(e=>e.remove());
  const nm = label || h.skillName;
  const chars = [...nm].map((c,i)=>`<span style="animation-delay:${(0.42+i*0.075).toFixed(3)}s">${c}</span>`).join('');
  const d = document.createElement('div');
  d.className = 'skx' + (ur ? ' UR' : ' mid');
  d.style.setProperty('--ec', ec);
  d.innerHTML = `<canvas class="skx-cv"></canvas>
    <div class="skx-glow"></div>
    <div class="skx-ring r1"></div><div class="skx-ring r2"></div><div class="skx-ring r3"></div>
    <img class="skx-art" src="${src}" alt="">
    <div class="skx-veil"></div>
    <div class="skx-box">
      <div class="skx-rar">${rar}${h.limited?' · 限定':''}</div>
      <div class="skx-name">${chars}</div>
      <div class="skx-hero">${h.name} · 决战 ${heroSkillLv(h)} / 被动 ${heroPassiveLv(h)}</div>
      <div class="skx-bar"><i></i></div>
    </div>
    <div class="skx-burst b1"></div><div class="skx-burst b2"></div><div class="skx-burst b3"></div>
    <div class="skx-flash"></div>`;
  document.body.appendChild(d);
  B.cineUntil = Math.max(B.cineUntil||0, B.time + life - 260);
  skxParticles(d, ec, life, ur ? 1.32 : 1.08);
  d.style.opacity = '1';
  setTimeout(()=>{ d.style.transition='opacity .3s ease'; d.style.opacity='0'; }, Math.max(0, life-330));
  setTimeout(()=>d.remove(), life+40);
  const at = B.time + Math.max(0, life-380);
  B.shake = {amp: ur?10:6, from:at, until:at+(ur?480:320)};
  const ys = ur ? [0.28,0.52,0.78] : [0.56];
  (B.ripples = B.ripples||[]).push({t0:at, dur: ur?980:640, ys, color:ec, hot: ur?1:0.6});
}

/* ---------- 八属性（伤害）与命运（武器类型）体系 ---------- */
const ELEM_DEFS = {
  fire:   {cn:'火炎', color:'#e2583a', ico:'🔥'},
  water:  {cn:'水冰', color:'#3fa7d6', ico:'🧊'},
  nature: {cn:'自然', color:'#5aa85a', ico:'🌿'},
  mech:   {cn:'机械', color:'#8b93a8', ico:'⚙️'},
  heaven: {cn:'天穹', color:'#6ec6ff', ico:'🕊️'},
  star:   {cn:'星辰', color:'#c9a8f0', ico:'✨'},
  dream:  {cn:'梦魇', color:'#9b6bd6', ico:'🌙'},
  order:  {cn:'秩序', color:'#d9b45a', ico:'🛡️'},
};
// 八属性两两相生克制环：克制方打被克方伤害 +30%，被克方打克制方 -15%
const ELEM_CYCLE = ['fire','water','nature','heaven','mech','star','dream','order'];
const ELEM_BEATS = {};
ELEM_CYCLE.forEach((e,i)=>{ ELEM_BEATS[e] = ELEM_CYCLE[(i+1)%ELEM_CYCLE.length]; });
function elemBeats(a,b){ return ELEM_BEATS[a]===b; }
function elemCounterMul(atk, def){
  if(!atk||!def||atk===def) return 1;
  if(ELEM_BEATS[atk]===def) return 1.30;   // 克制 +30%
  if(ELEM_BEATS[def]===atk) return 0.85;   // 被克 -15%
  return 1;
}
// 命运 = 武器类型：情感/理性/记忆保留，新增空间/秩序/变幻/生命/逻辑/意志/艺术
const FATE_DEFS = {
  emotion:{cn:'情感', color:'#d94a3d', ico:'💗'},
  reason: {cn:'理性', color:'#3f7fd0', ico:'📘'},
  memory: {cn:'记忆', color:'#d99a26', ico:'📜'},
  space:  {cn:'空间', color:'#4aa3a0', ico:'🌐'},
  order:  {cn:'秩序', color:'#c9a24a', ico:'⚖️'},
  change: {cn:'变幻', color:'#e07bb0', ico:'🌀'},
  life:   {cn:'生命', color:'#58b06a', ico:'🌱'},
  logic:  {cn:'逻辑', color:'#3f97c9', ico:'🧮'},
  will:   {cn:'意志', color:'#d96b3a', ico:'🏃'},
  art:    {cn:'艺术', color:'#c96bd0', ico:'🎨'},
};

const HEROES = [{"id":"detective","name":"侦探","emoji":"🕵️","star":3,"element":"order","baseAtk":80,"limited":false,"skillName":"洞察全局","skillIcon":"🔍","desc":["被动：机关攻击间隔 -5%，能量回复效率 +8%；主动：下一题排除 1 个错误答案","被动：机关攻击间隔 -10%，能量回复效率 +10%；主动：下一题排除 2 个错误答案","被动：机关攻击间隔 -15%，能量回复效率 +12%；主动：下一题排除 3 个错误答案"],"levels":[{"cost":20,"cd":20,"keywordHint":true,"detectiveIntervalMul":0.95,"exclude":1,"manaEff":8},{"cost":20,"cd":20,"keywordHint":true,"detectiveIntervalMul":0.9,"exclude":2,"manaEff":10},{"cost":20,"cd":20,"keywordHint":true,"detectiveIntervalMul":0.85,"exclude":3,"manaEff":12}],"fate":"reason"},{"id":"archer","name":"神射手","emoji":"🏹","star":3,"element":"heaven","baseAtk":100,"limited":false,"skillName":"一箭穿云","skillIcon":"🎯","desc":["被动：每释放 2 次技能，下一次技能威力 +40%；主动：对前 3 名敌人造成相当于攻击力 150% 的理性伤害","被动：每释放 2 次技能，下一次技能威力 +50%；主动：对前 3 名敌人造成相当于攻击力 220% 的理性伤害","被动：每释放 2 次技能，下一次技能威力 +60%；主动：对前 3 名敌人造成相当于攻击力 300% 的理性伤害"],"levels":[{"cost":25,"cd":20,"archerEmpowerPct":40,"volleyDmg":150,"volleyBossDmg":150},{"cost":25,"cd":20,"archerEmpowerPct":50,"volleyDmg":220,"volleyBossDmg":220},{"cost":25,"cd":20,"archerEmpowerPct":60,"volleyDmg":300,"volleyBossDmg":300}],"fate":"life"},{"id":"alchemist","name":"炼金师","emoji":"⚗️","star":3,"element":"fire","baseAtk":100,"limited":false,"skillName":"淘金热浪","skillIcon":"💰","desc":["被动：每次答题正确额外获得 15 金币；主动：15 秒内金币累积效率 +80%，期间答题正确对全场造成相当于攻击力 240% 的伤害并使 BOSS 中毒","被动：每次答题正确额外获得 30 金币；主动：15 秒内金币累积效率 +80%，期间答题正确对全场造成相当于攻击力 320% 的伤害并使 BOSS 中毒","被动：每次答题正确额外获得 45 金币；主动：15 秒内金币累积效率 +80%，期间答题正确对全场造成相当于攻击力 400% 的伤害并使 BOSS 中毒"],"levels":[{"cost":30,"cd":20,"alchemistGold":15,"goldEff":80,"alchemistDmg":240},{"cost":30,"cd":20,"alchemistGold":30,"goldEff":80,"alchemistDmg":320},{"cost":30,"cd":20,"alchemistGold":45,"goldEff":80,"alchemistDmg":400}],"fate":"order"},{"id":"missionary","name":"牧师","emoji":"🕊️","star":3,"element":"heaven","baseAtk":80,"limited":false,"skillName":"起死回生","skillIcon":"💗","desc":["被动：受到攻击时有 20% 概率抵挡本次攻击，能量回复效率 +10%；主动：若在 15 秒内战败，则立即复活并回复 3 心","被动：受到攻击时有 25% 概率抵挡本次攻击，能量回复效率 +12%；主动：若在 20 秒内战败，则立即复活并回复 4 心","被动：受到攻击时有 30% 概率抵挡本次攻击，能量回复效率 +15%；主动：若在 25 秒内战败，则立即复活并回复 5 心"],"levels":[{"cost":35,"cd":20,"blockChance":20,"reviveDur":15,"reviveHeal":3,"manaEff":10},{"cost":35,"cd":20,"blockChance":25,"reviveDur":20,"reviveHeal":4,"manaEff":12},{"cost":35,"cd":20,"blockChance":30,"reviveDur":25,"reviveHeal":5,"manaEff":15}],"fate":"emotion"},{"id":"king","name":"国王","emoji":"🤴","star":4,"element":"order","baseAtk":120,"limited":false,"skillName":"挥金如土","skillIcon":"👑","desc":["被动：局内金币累积效率 +15%；主动：城墙立即获得 1 层屏障（上限 6 层），20 秒内机关攻击间隔 -10%，并额外造成 50 点情感伤害","被动：局内金币累积效率 +30%；主动：城墙立即获得 4 层屏障（上限 6 层），20 秒内机关攻击间隔 -25%，并额外造成 150 点情感伤害","被动：局内金币累积效率 +45%；主动：城墙立即获得 6 层屏障（上限 6 层），20 秒内机关攻击间隔 -40%，并额外造成 250 点情感伤害"],"levels":[{"cost":20,"cd":20,"goldEff":15,"kingDmg":50,"kingFrenzyDur":20,"kingBarrier":1,"kingIntervalPct":10},{"cost":20,"cd":20,"goldEff":30,"kingDmg":150,"kingFrenzyDur":20,"kingBarrier":4,"kingIntervalPct":25},{"cost":20,"cd":20,"goldEff":45,"kingDmg":250,"kingFrenzyDur":20,"kingBarrier":6,"kingIntervalPct":40}],"fate":"space"},{"id":"mermaid","name":"美人鱼","emoji":"🧜‍♀️","star":5,"element":"water","baseAtk":180,"limited":false,"skillName":"浪潮狂涌","skillIcon":"🌊","desc":["被动：被冻结的敌人受到的所有伤害 +15%，每 30 秒获得 1 层屏障抵挡一次攻击（上限 4 层），能量回复效率 +10%；主动：卷起水流将敌人击退至起点并冻结 5 秒","被动：被冻结的敌人受到的所有伤害 +20%，每 30 秒获得 1 层屏障抵挡一次攻击（上限 5 层），能量回复效率 +12%；主动：卷起水流将敌人击退至起点并冻结 6 秒","被动：被冻结的敌人受到的所有伤害 +25%，每 30 秒获得 1 层屏障抵挡一次攻击（上限 6 层），能量回复效率 +15%；主动：卷起水流将敌人击退至起点并冻结 7 秒"],"levels":[{"cost":60,"cd":35,"freeze":5,"shieldCap":4,"manaEff":10,"mermaidFrozenVulnPct":15},{"cost":60,"cd":35,"freeze":6,"shieldCap":5,"manaEff":12,"mermaidFrozenVulnPct":20},{"cost":60,"cd":35,"freeze":7,"shieldCap":6,"manaEff":15,"mermaidFrozenVulnPct":25}],"fate":"life"},{"id":"unicorn","name":"独角兽","emoji":"🦄","star":4,"element":"nature","baseAtk":150,"limited":false,"skillName":"虹彩祝福","skillIcon":"🌈","desc":["被动：局内金币累积效率 +10%，每 10 秒额外获得 6 金币；主动：8 秒内机关攻击间隔 -28%、威力 +18%，期间每次答对延长 1 秒（单次最多延长 6 秒）","被动：局内金币累积效率 +16%，每 10 秒额外获得 10 金币；主动：9 秒内机关攻击间隔 -34%、威力 +24%，期间每次答对延长 1 秒（单次最多延长 6 秒）","被动：局内金币累积效率 +22%，每 10 秒额外获得 14 金币；主动：10 秒内机关攻击间隔 -40%、威力 +30%，期间每次答对延长 1 秒（单次最多延长 6 秒）"],"levels":[{"cost":25,"cd":20,"goldEff":10,"unicornBonusGold":6,"unicornGold":0,"unicornDur":8,"unicornIntervalMul":0.72,"unicornDmgPct":18,"unicornExtendSec":1,"unicornExtendMaxSec":6},{"cost":25,"cd":20,"goldEff":16,"unicornBonusGold":10,"unicornGold":0,"unicornDur":9,"unicornIntervalMul":0.66,"unicornDmgPct":24,"unicornExtendSec":1,"unicornExtendMaxSec":6},{"cost":25,"cd":20,"goldEff":22,"unicornBonusGold":14,"unicornGold":0,"unicornDur":10,"unicornIntervalMul":0.6,"unicornDmgPct":30,"unicornExtendSec":1,"unicornExtendMaxSec":6}],"fate":"emotion"},{"id":"dragon","name":"远古魔龙","emoji":"🐉","star":5,"element":"fire","baseAtk":200,"limited":false,"skillName":"爆炎狂噬","skillIcon":"🔥","desc":["被动：每 2 秒对全场敌人造成 1% 当前生命的记忆伤害；主动：吞掉所有小怪，对精英和 Boss 造成相当于攻击力 350% + 目标最大生命值 12%（封顶攻击力 800%）的记忆伤害","被动：每 2 秒对全场敌人造成 2% 当前生命的记忆伤害；主动：吞掉所有小怪，对精英和 Boss 造成相当于攻击力 420% + 目标最大生命值 15%（封顶攻击力 900%）的记忆伤害","被动：每 2 秒对全场敌人造成 3% 当前生命的记忆伤害；主动：吞掉所有小怪，对精英和 Boss 造成相当于攻击力 480% + 目标最大生命值 18%（封顶攻击力 1000%）的记忆伤害"],"levels":[{"cost":60,"cd":35,"lavaDps":1,"lavaTickSec":2,"breathDmg":350,"breathBossDmg":12,"breathCapMul":8},{"cost":60,"cd":35,"lavaDps":2,"lavaTickSec":2,"breathDmg":420,"breathBossDmg":15,"breathCapMul":9},{"cost":60,"cd":35,"lavaDps":3,"lavaTickSec":2,"breathDmg":480,"breathBossDmg":18,"breathCapMul":10}],"fate":"order"},{"id":"bomber","name":"轰炸狂","emoji":"💣","star":4,"element":"fire","baseAtk":150,"limited":false,"skillName":"狂轰乱炸","skillIcon":"💣","desc":["被动：我方造成的情感伤害 +10%；主动：随机选取 3 名敌人，造成相当于攻击力 300% 的情感范围伤害","被动：我方造成的情感伤害 +12%；主动：随机选取 3 名敌人，造成相当于攻击力 350% 的情感范围伤害","被动：我方造成的情感伤害 +15%；主动：随机选取 3 名敌人，造成相当于攻击力 400% 的情感范围伤害"],"levels":[{"cost":50,"cd":30,"firePhysBuff":10,"bomberDmg":300},{"cost":50,"cd":30,"firePhysBuff":12,"bomberDmg":350},{"cost":50,"cd":30,"firePhysBuff":15,"bomberDmg":400}],"fate":"order"},{"id":"magician","name":"魔术师","emoji":"🎩","star":4,"element":"dream","baseAtk":150,"limited":false,"skillName":"惊喜魔术","skillIcon":"🎩","desc":["被动：我方造成的记忆伤害 +10%，每次造成记忆伤害额外附加 50 点真实伤害；主动：抽取 1~13 的随机数，数字越大攻击段数越多，每段对随机一名敌人造成相当于攻击力 100% 的记忆伤害，最后一击必定定身 3 秒","被动：我方造成的记忆伤害 +20%，每次造成记忆伤害额外附加 100 点真实伤害；主动：抽取 1~13 的随机数，数字越大攻击段数越多，每段对随机一名敌人造成相当于攻击力 150% 的记忆伤害，最后一击必定定身 3 秒","被动：我方造成的记忆伤害 +30%，每次造成记忆伤害额外附加 150 点真实伤害；主动：抽取 1~13 的随机数，数字越大攻击段数越多，每段对随机一名敌人造成相当于攻击力 200% 的记忆伤害，最后一击必定定身 3 秒"],"levels":[{"cost":40,"cd":25,"starBuff":10,"magicianTrue":50,"magicianDmg":100},{"cost":40,"cd":25,"starBuff":20,"magicianTrue":100,"magicianDmg":150},{"cost":40,"cd":25,"starBuff":30,"magicianTrue":150,"magicianDmg":200}],"fate":"emotion"},{"id":"poseidon","name":"波塞冬","emoji":"🔱","star":5,"element":"water","baseAtk":200,"limited":false,"skillName":"海洋主宰","skillIcon":"🔱","desc":["被动：每答对 1 题，海龙卷冷却 -1 秒；每 10 秒用三叉戟攻击一名敌人，造成相当于攻击力 200% 的记忆伤害并使其减速 10%；主动：卷起海龙卷，对全场敌人每秒造成相当于攻击力 120% 的记忆伤害，并持续冻结敌人 8 秒","被动：每答对 1 题，海龙卷冷却 -1 秒；每 10 秒用三叉戟攻击一名敌人，造成相当于攻击力 200% 的记忆伤害并使其减速 20%；主动：卷起海龙卷，对全场敌人每秒造成相当于攻击力 170% 的记忆伤害，并持续冻结敌人 8 秒","被动：每答对 1 题，海龙卷冷却 -1 秒；每 10 秒用三叉戟攻击一名敌人，造成相当于攻击力 200% 的记忆伤害并使其减速 30%；主动：卷起海龙卷，对全场敌人每秒造成相当于攻击力 220% 的记忆伤害，并持续冻结敌人 8 秒"],"levels":[{"cost":75,"cd":45,"tritonDmg":200,"tritonSlow":10,"tsunamiDps":120,"tsunamiFreeze":8,"poseidonAnswerCdSec":1},{"cost":75,"cd":45,"tritonDmg":200,"tritonSlow":20,"tsunamiDps":170,"tsunamiFreeze":8,"poseidonAnswerCdSec":1},{"cost":75,"cd":45,"tritonDmg":200,"tritonSlow":30,"tsunamiDps":220,"tsunamiFreeze":8,"poseidonAnswerCdSec":1}],"fate":"space"},{"id":"mecha","name":"合金机甲","emoji":"🤖","star":4,"element":"mech","baseAtk":180,"limited":false,"skillName":"全弹发射","skillIcon":"⚙️","desc":["被动：防御塔的升级消耗 -10%；主动：10 秒内每秒对随机一名敌人造成相当于攻击力 130% 的理性伤害，期间防御塔攻击间隔 -10%","被动：防御塔的升级消耗 -15%；主动：10 秒内每秒对随机一名敌人造成相当于攻击力 145% 的理性伤害，期间防御塔攻击间隔 -20%","被动：防御塔的升级消耗 -20%；主动：10 秒内每秒对随机一名敌人造成相当于攻击力 160% 的理性伤害，期间防御塔攻击间隔 -30%"],"levels":[{"cost":50,"cd":30,"upgradeDiscount":10,"salvoDps":130,"salvoIntervalMul":0.9},{"cost":50,"cd":30,"upgradeDiscount":15,"salvoDps":145,"salvoIntervalMul":0.8},{"cost":50,"cd":30,"upgradeDiscount":20,"salvoDps":160,"salvoIntervalMul":0.7}],"fate":"order"},{"id":"dracula","name":"德古拉","emoji":"🧛","star":5,"element":"dream","baseAtk":200,"limited":false,"skillName":"血之拥抱","skillIcon":"🦇","desc":["被动：血量越少技能冷却越快（剩 1/2/3 心时冷却速度 +80%/+70%/+60%）；主动：吸取目标最大生命值的 30%（单次封顶攻击力 800%），造成相当于吸取量 +100% 攻击力的范围伤害","被动：血量越少技能冷却越快（剩 1/2/3 心时冷却速度 +85%/+75%/+65%）；主动：吸取目标最大生命值的 40%（单次封顶攻击力 800%），造成相当于吸取量 +100% 攻击力的范围伤害","被动：血量越少技能冷却越快（剩 1/2/3 心时冷却速度 +90%/+80%/+70%）；主动：吸取目标最大生命值的 50%（单次封顶攻击力 800%），造成相当于吸取量 +100% 攻击力的范围伤害"],"levels":[{"cost":50,"cd":30,"drainPct":30,"cdSpeed1":80,"cdSpeed2":70,"cdSpeed3":60},{"cost":50,"cd":30,"drainPct":40,"cdSpeed1":85,"cdSpeed2":75,"cdSpeed3":65},{"cost":50,"cd":30,"drainPct":50,"cdSpeed1":90,"cdSpeed2":80,"cdSpeed3":70}],"fate":"change"},{"id":"fairy","name":"小仙子","emoji":"🧚","star":4,"element":"nature","baseAtk":120,"limited":false,"skillName":"仙灵风","skillIcon":"🍃","desc":["被动：金币累积效率 +15%，敌人移动时有 5% 概率被小旋风击退 20% 并受到相当于攻击力 40% 的情感伤害、减速 20% 持续 3 秒，冷却 6 秒，能量回复效率 +10%；主动：自身被动增强，小旋风触发无需冷却，伤害提升至 60%（约 +50%），击退距离 +10%，15 秒内触发概率提升至 40%","被动：金币累积效率 +25%，敌人移动时有 10% 概率被小旋风击退 20% 并受到相当于攻击力 40% 的情感伤害、减速 20% 持续 3 秒，冷却 6 秒，能量回复效率 +12%；主动：自身被动增强，小旋风触发无需冷却，伤害提升至 60%（约 +50%），击退距离 +10%，15 秒内触发概率提升至 60%","被动：金币累积效率 +35%，敌人移动时有 15% 概率被小旋风击退 20% 并受到相当于攻击力 40% 的情感伤害、减速 20% 持续 3 秒，冷却 6 秒，能量回复效率 +15%；主动：自身被动增强，小旋风触发无需冷却，伤害提升至 60%（约 +50%），击退距离 +10%，15 秒内触发概率提升至 80%"],"levels":[{"cost":20,"cd":20,"manaCost":120,"goldEff":15,"knockChance":5,"knockPct":20,"knockCdSec":6,"knockDmgPct":40,"knockDmgBoostPct":60,"knockSlowPct":20,"knockSlowSec":3,"fairyBoostChance":40,"fairyBoostSec":15,"manaEff":10},{"cost":20,"cd":20,"manaCost":120,"goldEff":25,"knockChance":10,"knockPct":20,"knockCdSec":6,"knockDmgPct":40,"knockDmgBoostPct":60,"knockSlowPct":20,"knockSlowSec":3,"fairyBoostChance":60,"fairyBoostSec":15,"manaEff":12},{"cost":20,"cd":20,"manaCost":120,"goldEff":35,"knockChance":15,"knockPct":20,"knockCdSec":6,"knockDmgPct":40,"knockDmgBoostPct":60,"knockSlowPct":20,"knockSlowSec":3,"fairyBoostChance":80,"fairyBoostSec":15,"manaEff":15}],"fate":"emotion"},{"id":"windwhisperer","name":"风语者","emoji":"🌪️","star":5,"element":"nature","baseAtk":200,"limited":false,"skillName":"风过之处","skillIcon":"🌪️","desc":["被动：我方情感伤害 +15%，敌人被击退或减速时受到相当于攻击力 30% 的情感伤害（内置冷却 6 秒）；主动：狂风持续 8 秒，每秒对全场造成相当于攻击力 60% 的情感伤害并击退 30%，被击退至起点时额外造成相当于攻击力 100% 的情感伤害","被动：我方情感伤害 +25%，敌人被击退或减速时受到相当于攻击力 40% 的情感伤害（内置冷却 4.5 秒）；主动：狂风持续 8 秒，每秒对全场造成相当于攻击力 70% 的情感伤害并击退 30%，被击退至起点时额外造成相当于攻击力 120% 的情感伤害","被动：我方情感伤害 +35%，敌人被击退或减速时受到相当于攻击力 50% 的情感伤害（内置冷却 3 秒）；主动：狂风持续 8 秒，每秒对全场造成相当于攻击力 80% 的情感伤害并击退 30%，被击退至起点时额外造成相当于攻击力 150% 的情感伤害"],"levels":[{"cost":55,"cd":30,"natureBuff":15,"knockDmg":30,"knockDmgCdSec":6,"windDps":60,"windDur":8,"windKnockPct":30,"windBoomDmg":100},{"cost":55,"cd":30,"natureBuff":25,"knockDmg":40,"knockDmgCdSec":4.5,"windDps":70,"windDur":8,"windKnockPct":30,"windBoomDmg":120},{"cost":55,"cd":30,"natureBuff":35,"knockDmg":50,"knockDmgCdSec":3,"windDps":80,"windDur":8,"windKnockPct":30,"windBoomDmg":150}],"fate":"space"},{"id":"cowboy","name":"西部牛仔","emoji":"🤠","star":5,"element":"mech","baseAtk":200,"limited":false,"skillName":"枪决","skillIcon":"🔫","desc":["被动：机关理性伤害 +10%，自身理性伤害 +20%；主动：枪决攒力 5 秒，每攒力 1 秒伤害 +20%，随后射杀生命值最高的敌人；有敌人逼近城墙时立即射击，小怪直接秒杀，Boss 受相当于攻击力 500% 的理性伤害","被动：机关理性伤害 +20%，自身理性伤害 +30%；主动：枪决攒力 5 秒，每攒力 1 秒伤害 +20%，随后射杀生命值最高的敌人；有敌人逼近城墙时立即射击，小怪直接秒杀，Boss 受相当于攻击力 600% 的理性伤害","被动：机关理性伤害 +30%，自身理性伤害 +40%；主动：枪决攒力 5 秒，每攒力 1 秒伤害 +20%，随后射杀生命值最高的敌人；有敌人逼近城墙时立即射击，小怪直接秒杀，Boss 受相当于攻击力 700% 的理性伤害"],"levels":[{"cost":40,"cd":25,"mechPhysBuff":10,"selfPhysBuff":20,"duelBaseDmg":200,"duelPerSecBonus":20,"duelChargeSec":5,"duelBossDmg":500},{"cost":40,"cd":25,"mechPhysBuff":20,"selfPhysBuff":30,"duelBaseDmg":200,"duelPerSecBonus":20,"duelChargeSec":5,"duelBossDmg":600},{"cost":40,"cd":25,"mechPhysBuff":30,"selfPhysBuff":40,"duelBaseDmg":200,"duelPerSecBonus":20,"duelChargeSec":5,"duelBossDmg":700}],"fate":"order"},{"id":"meteor","name":"陨星","emoji":"☄️","star":5,"element":"heaven","baseAtk":200,"limited":false,"skillName":"天空陨落","skillIcon":"☄️","desc":["被动：机关攻击间隔 -10%，英雄造成理性伤害时自身技能冷却 -1 秒，机关造成理性伤害时自身技能冷却 -0.5 秒；主动：召唤 10 颗流星陆续坠落，每颗随机锁定，对大范围敌人造成相当于攻击力 300% 的理性伤害","被动：机关攻击间隔 -20%，英雄造成理性伤害时自身技能冷却 -1 秒，机关造成理性伤害时自身技能冷却 -0.5 秒；主动：召唤 10 颗流星陆续坠落，每颗随机锁定，对大范围敌人造成相当于攻击力 350% 的理性伤害","被动：机关攻击间隔 -30%，英雄造成理性伤害时自身技能冷却 -1 秒，机关造成理性伤害时自身技能冷却 -0.5 秒；主动：召唤 10 颗流星陆续坠落，每颗随机锁定，对大范围敌人造成相当于攻击力 400% 的理性伤害"],"levels":[{"cost":80,"cd":45,"meteorIntervalMul":0.9,"starCdReduce":1,"starCdReduceStruct":0.5,"meteorCount":10,"meteorDmg":170},{"cost":80,"cd":45,"meteorIntervalMul":0.8,"starCdReduce":1,"starCdReduceStruct":0.5,"meteorCount":10,"meteorDmg":170},{"cost":80,"cd":45,"meteorIntervalMul":0.7,"starCdReduce":1,"starCdReduceStruct":0.5,"meteorCount":10,"meteorDmg":170}],"fate":"life"},{"id":"navigator","name":"航海士","emoji":"⛵","star":3,"element":"water","baseAtk":80,"limited":false,"skillName":"乘风破浪","skillIcon":"⛵","desc":["被动：机关伤害 +5%，能量回复效率 +10%；主动：召唤巨船撞向敌人，对首个撞击的敌人及其周围大范围敌人造成相当于攻击力 300% 的记忆伤害，命中后使其减速 30% 持续 3 秒，并将其击退至起点","被动：机关伤害 +10%，能量回复效率 +12%；主动：召唤巨船撞向敌人，对首个撞击的敌人及其周围大范围敌人造成相当于攻击力 350% 的记忆伤害，命中后使其减速 30% 持续 3 秒，并将其击退至起点","被动：机关伤害 +15%，能量回复效率 +15%；主动：召唤巨船撞向敌人，对首个撞击的敌人及其周围大范围敌人造成相当于攻击力 400% 的记忆伤害，命中后使其减速 30% 持续 3 秒，并将其击退至起点"],"levels":[{"cost":35,"cd":20,"mechDmgBuff":5,"shipDmg":300,"manaEff":10,"shipSlowPct":30,"shipSlowSec":3},{"cost":35,"cd":20,"mechDmgBuff":10,"shipDmg":350,"manaEff":12,"shipSlowPct":30,"shipSlowSec":3},{"cost":35,"cd":20,"mechDmgBuff":15,"shipDmg":400,"manaEff":15,"shipSlowPct":30,"shipSlowSec":3}],"fate":"space"},{"id":"scorching","name":"炽热","emoji":"🔥","star":3,"element":"fire","baseAtk":80,"limited":false,"skillName":"萤火微光","skillIcon":"✨","desc":["被动：敌人受到情感伤害时陷入着火，每秒受到 2% 当前生命伤害，持续 2 秒，能量回复效率 +8%；主动：萤火微光——我方下次造成的伤害 +100%（单次提升量封顶攻击力 800%）","被动：敌人受到情感伤害时陷入着火，每秒受到 2% 当前生命伤害，持续 2 秒，能量回复效率 +10%；主动：萤火微光——我方下次造成的伤害 +130%（单次提升量封顶攻击力 900%）","被动：敌人受到情感伤害时陷入着火，每秒受到 2% 当前生命伤害，持续 2 秒，能量回复效率 +12%；主动：萤火微光——我方下次造成的伤害 +160%（单次提升量封顶攻击力 1000%）"],"levels":[{"cost":20,"cd":20,"emberBurnDps":2,"emberBurnDur":2,"emberBoostPct":100,"emberBoostCapMul":8,"manaEff":8},{"cost":20,"cd":20,"emberBurnDps":2,"emberBurnDur":2,"emberBoostPct":130,"emberBoostCapMul":9,"manaEff":10},{"cost":20,"cd":20,"emberBurnDps":2,"emberBurnDur":2,"emberBoostPct":160,"emberBoostCapMul":10,"manaEff":12}],"fate":"life"},{"id":"inquisitor","name":"审判官","emoji":"⚖️","star":4,"element":"dream","baseAtk":120,"limited":false,"skillName":"有罪判决","skillIcon":"⚖️","desc":["被动：开局将至多 8 颗心转化为护盾；每波使生命值最高的敌人最大生命 +200% 但移速 -40%；主动：有罪判决——生命值最高的敌人被判定有罪，受到的理性伤害 +50%，每 2 秒定住 1 秒，持续 15 秒","被动：开局将至多 8 颗心转化为护盾；每波使生命值最高的敌人最大生命 +200% 但移速 -50%；主动：有罪判决——生命值最高的敌人被判定有罪，受到的理性伤害 +65%，每 2 秒定住 1 秒，持续 15 秒","被动：开局将至多 8 颗心转化为护盾；每波使生命值最高的敌人最大生命 +200% 但移速 -60%；主动：有罪判决——生命值最高的敌人被判定有罪，受到的理性伤害 +80%，每 2 秒定住 1 秒，持续 15 秒"],"levels":[{"cost":25,"cd":20,"verdictShieldMax":8,"verdictHpPct":200,"verdictSlowPct":40,"verdictLtngBoostPct":50,"verdictStunEverySec":2,"verdictStunDurSec":1,"verdictDurSec":15},{"cost":25,"cd":20,"verdictShieldMax":8,"verdictHpPct":200,"verdictSlowPct":50,"verdictLtngBoostPct":65,"verdictStunEverySec":2,"verdictStunDurSec":1,"verdictDurSec":15},{"cost":25,"cd":20,"verdictShieldMax":8,"verdictHpPct":200,"verdictSlowPct":60,"verdictLtngBoostPct":80,"verdictStunEverySec":2,"verdictStunDurSec":1,"verdictDurSec":15}],"fate":"order"},{"id":"raphael","name":"拉斐尔","emoji":"👼","star":5,"element":"heaven","baseAtk":150,"limited":false,"skillName":"光辉神祠","skillIcon":"⛩️","desc":["被动：城墙受到伤害后或每 15 秒获得 1 层屏障（上限 6 层）；每层屏障使我方全体情感伤害 +3%、机关攻击间隔 -2%；每 5 秒对随机若干名（等于屏障层数）敌人施予光赐，造成相当于攻击力 40% 的情感伤害，20% 概率定身 1 秒，并使目标移速 -20%、情感抗性 -10%，持续 3 秒；主动：光辉神祠——立即补 3 层屏障，10 秒内全队技能冷却速度 +25%，期间每次答对全队冷却 -0.5 秒；最前方敌人定身 5 秒，并以目标为中心展开光圈，光圈内敌人移速 -30%、情感抗性 -10%、每秒受到相当于攻击力 40% 的伤害，持续 20 秒","被动：城墙受到伤害后或每 15 秒获得 1 层屏障（上限 6 层）；每层屏障使我方全体情感伤害 +4%、机关攻击间隔 -3%；每 5 秒对随机若干名（等于屏障层数）敌人施予光赐，造成相当于攻击力 40% 的情感伤害，20% 概率定身 1 秒，并使目标移速 -20%、情感抗性 -10%，持续 3 秒；主动：光辉神祠——立即补 3 层屏障，12 秒内全队技能冷却速度 +35%，期间每次答对全队冷却 -0.5 秒；最前方敌人定身 5 秒，并以目标为中心展开光圈，光圈内敌人移速 -40%、情感抗性 -15%、每秒受到相当于攻击力 50% 的伤害，持续 20 秒","被动：城墙受到伤害后或每 15 秒获得 1 层屏障（上限 6 层）；每层屏障使我方全体情感伤害 +5%、机关攻击间隔 -4%；每 5 秒对随机若干名（等于屏障层数）敌人施予光赐，造成相当于攻击力 40% 的情感伤害，20% 概率定身 1 秒，并使目标移速 -20%、情感抗性 -10%，持续 3 秒；主动：光辉神祠——立即补 3 层屏障，15 秒内全队技能冷却速度 +45%，期间每次答对全队冷却 -0.5 秒；最前方敌人定身 5 秒，并以目标为中心展开光圈，光圈内敌人移速 -50%、情感抗性 -20%、每秒受到相当于攻击力 60% 的伤害，持续 20 秒"],"levels":[{"cost":25,"cd":20,"raphaelShield":1,"raphaelSkyDmgPerLayerPct":3,"raphaelIntervalPctPerLayer":2,"lightBlessIntervalSec":5,"lightBlessPct":40,"lightBlessStunChance":20,"lightBlessStunSec":1,"lightSlowPct":20,"lightResistPct":10,"lightDebuffDurSec":3,"shrineRootSec":5,"shrineDpsPct":40,"shrineSlowPct":30,"shrineResistPct":10,"shrineDurSec":20,"shrineBarrierBack":3,"shrineCdSpeedPct":25,"shrineCdDurSec":10,"shrineAnswerCdSec":0.5},{"cost":25,"cd":20,"raphaelShield":1,"raphaelSkyDmgPerLayerPct":4,"raphaelIntervalPctPerLayer":3,"lightBlessIntervalSec":5,"lightBlessPct":40,"lightBlessStunChance":20,"lightBlessStunSec":1,"lightSlowPct":20,"lightResistPct":10,"lightDebuffDurSec":3,"shrineRootSec":5,"shrineDpsPct":50,"shrineSlowPct":40,"shrineResistPct":15,"shrineDurSec":20,"shrineBarrierBack":3,"shrineCdSpeedPct":35,"shrineCdDurSec":12,"shrineAnswerCdSec":0.5},{"cost":25,"cd":20,"raphaelShield":1,"raphaelSkyDmgPerLayerPct":5,"raphaelIntervalPctPerLayer":4,"lightBlessIntervalSec":5,"lightBlessPct":40,"lightBlessStunChance":20,"lightBlessStunSec":1,"lightSlowPct":20,"lightResistPct":10,"lightDebuffDurSec":3,"shrineRootSec":5,"shrineDpsPct":60,"shrineSlowPct":50,"shrineResistPct":20,"shrineDurSec":20,"shrineBarrierBack":3,"shrineCdSpeedPct":45,"shrineCdDurSec":15,"shrineAnswerCdSec":0.5}],"fate":"emotion"},{"id":"wan","name":"戏命师·妄","emoji":"🃏","star":5,"element":"dream","baseAtk":240,"limited":true,"skillName":"狂欢时刻","skillIcon":"🃏","desc":["被动：局内金币累积效率 +30%，每次答题正确额外获得 50 金币；作为队长入编时答题错误不扣金币。主动：狂欢时刻 12 秒，期间禁止释放其他英雄技能，妄每 3 秒发射彩带炮弹，对大范围敌人造成相当于攻击力 350% 的记忆伤害，Boss 额外受到 350 点真实伤害；期间答题正确延长狂欢时刻 6 秒（单次狂欢最多延长 18 秒）；作为队长入编时自身攻击力变为全队攻击力总和的 80%，技能威力 +15%","被动：局内金币累积效率 +45%，每次答题正确额外获得 50 金币；作为队长入编时答题错误不扣金币。主动：狂欢时刻 12 秒，期间禁止释放其他英雄技能，妄每 2.5 秒发射彩带炮弹，对大范围敌人造成相当于攻击力 420% 的记忆伤害，Boss 额外受到 350 点真实伤害；期间答题正确延长狂欢时刻 6 秒（单次狂欢最多延长 18 秒）；作为队长入编时自身攻击力变为全队攻击力总和的 80%，技能威力 +22%","被动：局内金币累积效率 +60%，每次答题正确额外获得 50 金币；作为队长入编时答题错误不扣金币。主动：狂欢时刻 12 秒，期间禁止释放其他英雄技能，妄每 2 秒发射彩带炮弹，对大范围敌人造成相当于攻击力 500% 的记忆伤害，Boss 额外受到 350 点真实伤害；期间答题正确延长狂欢时刻 6 秒（单次狂欢最多延长 18 秒）；作为队长入编时自身攻击力变为全队攻击力总和的 80%，技能威力 +30%"],"levels":[{"cost":75,"cd":45,"carnivalGoldBonus":50,"goldEff":30,"carnivalDur":9,"carnivalDmg":240,"carnivalBossTrue":350,"carnivalTickSec":3,"carnivalCaptainPct":15,"carnivalIntervalMul":1,"carnivalDmgPct":0,"wanExclude":1,"wanHintN":0},{"cost":75,"cd":45,"carnivalGoldBonus":50,"goldEff":45,"carnivalDur":9,"carnivalDmg":240,"carnivalBossTrue":350,"carnivalTickSec":2.5,"carnivalCaptainPct":22,"carnivalIntervalMul":1,"carnivalDmgPct":0,"wanExclude":1,"wanHintN":0},{"cost":75,"cd":45,"carnivalGoldBonus":50,"goldEff":60,"carnivalDur":9,"carnivalDmg":240,"carnivalBossTrue":350,"carnivalTickSec":2,"carnivalCaptainPct":30,"carnivalIntervalMul":1,"carnivalDmgPct":0,"wanExclude":2,"wanHintN":3}],"fate":"art"},{"id":"genie","name":"神灯","emoji":"🧞","star":4,"element":"dream","baseAtk":150,"limited":false,"skillName":"灯神祈愿","skillIcon":"🧞","desc":["被动：每 20 秒提示 1 题的答案，答对可延长狂欢时刻；每次答题正确，全队技能冷却 -0.3 秒；主动（建议在狂欢时刻结束后释放）：20 秒内每次答题无论对错都额外获得 50 金币，期间我方全体攻击力 +15% 持续 12 秒，释放时使最前方敌人定身 5 秒","被动：每 15 秒提示 1 题的答案，答对可延长狂欢时刻；每次答题正确，全队技能冷却 -0.4 秒；主动（建议在狂欢时刻结束后释放）：20 秒内每次答题无论对错都额外获得 60 金币，期间我方全体攻击力 +20% 持续 12 秒，释放时使最前方敌人定身 7 秒","被动：每 10 秒提示 1 题的答案，答对可延长狂欢时刻；每次答题正确，全队技能冷却 -0.5 秒；主动（建议在狂欢时刻结束后释放）：20 秒内每次答题无论对错都额外获得 80 金币，期间我方全体攻击力 +25% 持续 12 秒，释放时使最前方敌人定身 9 秒"],"levels":[{"cost":20,"cd":20,"genieHintSec":20,"genieWishGold":50,"genieWishDur":20,"genieAnswerCdSec":0.3,"genieAtkPct":15,"genieAtkDurSec":12,"genieRootSec":5},{"cost":20,"cd":20,"genieHintSec":15,"genieWishGold":60,"genieWishDur":20,"genieAnswerCdSec":0.4,"genieAtkPct":20,"genieAtkDurSec":12,"genieRootSec":7},{"cost":20,"cd":20,"genieHintSec":10,"genieWishGold":80,"genieWishDur":20,"genieAnswerCdSec":0.5,"genieAtkPct":25,"genieAtkDurSec":12,"genieRootSec":9}],"fate":"space"},{"id":"zhezhi","name":"折枝","emoji":"🌸","star":5,"element":"nature","baseAtk":240,"limited":true,"skillName":"山寺桃花开","skillIcon":"🌸","desc":["被动：每 12 秒累积 1 片花瓣（上限 6 片）。点亮桃花键后，升级机关金币不足时可用花瓣代为升级（每片花瓣抵 1000 金币）；编队内每有 1 名情感英雄，全队技能冷却 -8%（最多 -40%）。主动：山寺桃花开——全场飘落花瓣 30 秒，每秒对随机 2 名敌人造成相当于攻击力 100% 的情感伤害；连续命中同一敌人时攻击间隔 -0.1 秒（最低每 0.1 秒一次），额外造成 30 点真实伤害并使其减速 30%；每累计命中 20 次，定身最前方敌人 2 秒；作为队长入编时自身攻击力变为全队攻击力总和的 70%；技能期间机关攻击间隔 -45%、威力 +45%","被动：每 10 秒累积 1 片花瓣（上限 7 片）。点亮桃花键后，升级机关金币不足时可用花瓣代为升级（每片花瓣抵 1300 金币）；编队内每有 1 名情感英雄，全队技能冷却 -10%（最多 -50%）。主动：山寺桃花开——全场飘落花瓣 30 秒，每秒对随机 2 名敌人造成相当于攻击力 130% 的情感伤害；连续命中同一敌人时攻击间隔 -0.1 秒（最低每 0.1 秒一次），额外造成 50 点真实伤害并使其减速 30%；每累计命中 20 次，定身最前方敌人 2 秒；作为队长入编时自身攻击力变为全队攻击力总和的 75%；技能期间机关攻击间隔 -45%、威力 +45%","被动：每 8 秒累积 1 片花瓣（上限 8 片）。点亮桃花键后，升级机关金币不足时可用花瓣代为升级（每片花瓣抵 1600 金币）；编队内每有 1 名情感英雄，全队技能冷却 -12%（最多 -60%）。主动：山寺桃花开——全场飘落花瓣 30 秒，每秒对随机 2 名敌人造成相当于攻击力 160% 的情感伤害；连续命中同一敌人时攻击间隔 -0.1 秒（最低每 0.1 秒一次），额外造成 70 点真实伤害并使其减速 30%；每累计命中 20 次，定身最前方敌人 3 秒；作为队长入编时自身攻击力变为全队攻击力总和的 80%；技能期间机关攻击间隔 -45%、威力 +45%"],"levels":[{"cost":100,"cd":55,"zhezhiPetalSec":12,"zhezhiPetalMax":6,"zhezhiPetalGold":1000,"zhezhiEmotionCdPct":8,"zhezhiEmotionCdCapPct":40,"zhezhiDur":16,"zhezhiTargets":2,"zhezhiDmg":90,"zhezhiConsecDmg":30,"zhezhiSlowPct":30,"zhezhiRootEveryHits":20,"zhezhiRootSec":2,"zhezhiCaptainAtkPct":70,"zhezhiIntervalMul":0.55,"zhezhiStructDmgPct":45,"zzExclude":1,"zzHintN":0},{"cost":100,"cd":55,"zhezhiPetalSec":10,"zhezhiPetalMax":7,"zhezhiPetalGold":1300,"zhezhiEmotionCdPct":10,"zhezhiEmotionCdCapPct":50,"zhezhiDur":16,"zhezhiTargets":2,"zhezhiDmg":90,"zhezhiConsecDmg":50,"zhezhiSlowPct":30,"zhezhiRootEveryHits":20,"zhezhiRootSec":2,"zhezhiCaptainAtkPct":75,"zhezhiIntervalMul":0.55,"zhezhiStructDmgPct":45,"zzExclude":1,"zzHintN":0},{"cost":100,"cd":55,"zhezhiPetalSec":8,"zhezhiPetalMax":8,"zhezhiPetalGold":1600,"zhezhiEmotionCdPct":12,"zhezhiEmotionCdCapPct":60,"zhezhiDur":16,"zhezhiTargets":2,"zhezhiDmg":90,"zhezhiConsecDmg":70,"zhezhiSlowPct":30,"zhezhiRootEveryHits":20,"zhezhiRootSec":3,"zhezhiCaptainAtkPct":80,"zhezhiIntervalMul":0.55,"zhezhiStructDmgPct":45,"zzExclude":2,"zzHintN":3}],"fate":"art"},{"id":"heiran","name":"墨染","emoji":"🖌️","star":4,"element":"nature","baseAtk":162,"limited":false,"skillName":"墨竹点染","skillIcon":"🖌️","desc":["被动：每有 100 金币，全队攻击 +10%（上限 +60%），队长威力 +10%；主动：墨竹点染——队长位英雄的技能冷却立即 -8 秒（只对队长位生效），施放不消耗法力。该技能施放后立即进入冷却。","被动：每有 100 金币，全队攻击 +10%（上限 +75%），队长威力 +15%；主动：墨竹点染——队长位英雄的技能冷却立即 -10 秒（只对队长位生效），施放不消耗法力。该技能施放后立即进入冷却。","被动：每有 100 金币，全队攻击 +10%（上限 +90%），队长威力 +20%；主动：墨竹点染——队长位英雄的技能冷却立即 -12 秒（只对队长位生效），施放不消耗法力。该技能施放后立即进入冷却。"],"levels":[{"cost":20,"cd":20,"heiranTeamAtkPct":10,"heiranTeamAtkCapPct":60,"heiranCaptainPct":10,"heiranLeaderCdSec":8},{"cost":20,"cd":20,"heiranTeamAtkPct":10,"heiranTeamAtkCapPct":75,"heiranCaptainPct":15,"heiranLeaderCdSec":10},{"cost":20,"cd":20,"heiranTeamAtkPct":10,"heiranTeamAtkCapPct":90,"heiranCaptainPct":20,"heiranLeaderCdSec":12}],"fate":"art"},{"id":"mystic","name":"秘术师","emoji":"🔮","star":4,"element":"star","baseAtk":120,"limited":false,"skillName":"星辰秘法","skillIcon":"🔮","desc":["被动：局内始终锁定血量最高的敌人，每 0.5 秒造成相当于攻击力 6% 的理性伤害；主动：强化被动——锁定 3 名敌人，间隔 0.35 秒，伤害提升至相当于攻击力的 15%","被动：局内始终锁定血量最高的敌人，每 0.5 秒造成相当于攻击力 8% 的理性伤害；主动：强化被动——锁定 3 名敌人，间隔 0.35 秒，伤害提升至相当于攻击力的 20%","被动：局内始终锁定血量最高的敌人，每 0.5 秒造成相当于攻击力 10% 的理性伤害；主动：强化被动——锁定 3 名敌人，间隔 0.35 秒，伤害提升至相当于攻击力的 25%"],"levels":[{"cost":45,"cd":25,"mysticDotPct":6,"mysticDotInterval":0.5,"mysticLockCount":1,"mysticEnhancedLock":3,"mysticEnhancedInterval":0.35,"mysticEnhancedDotPct":15},{"cost":45,"cd":25,"mysticDotPct":8,"mysticDotInterval":0.5,"mysticLockCount":1,"mysticEnhancedLock":3,"mysticEnhancedInterval":0.35,"mysticEnhancedDotPct":20},{"cost":45,"cd":25,"mysticDotPct":10,"mysticDotInterval":0.5,"mysticLockCount":1,"mysticEnhancedLock":3,"mysticEnhancedInterval":0.35,"mysticEnhancedDotPct":25}],"fate":"logic"},{"id":"suiren","name":"燧人","emoji":"🪔","star":5,"element":"fire","baseAtk":180,"limited":false,"skillName":"余烬薪传","skillIcon":"🔥","desc":["被动：每 3 秒自动累积 1 层余烬（上限 8 层）；我方每造成 1 次记忆伤害额外 +1 层（每 0.5 秒最多 1 层）；每层使我方记忆伤害 +4%；能量回复效率 +10%；主动：引爆全部余烬，每层对随机敌人造成相当于攻击力 40% 的记忆伤害，并为全场敌人附加 3 层着火；随后 12 秒内敌人受到的记忆伤害 +15%","被动：每 3 秒自动累积 1 层余烬（上限 8 层）；我方每造成 1 次记忆伤害额外 +1 层（每 0.5 秒最多 1 层）；每层使我方记忆伤害 +5%；能量回复效率 +12%；主动：引爆全部余烬，每层对随机敌人造成相当于攻击力 50% 的记忆伤害，并为全场敌人附加 3 层着火；随后 12 秒内敌人受到的记忆伤害 +20%","被动：每 3 秒自动累积 1 层余烬（上限 8 层）；我方每造成 1 次记忆伤害额外 +1 层（每 0.5 秒最多 1 层）；每层使我方记忆伤害 +6%；能量回复效率 +15%；主动：引爆全部余烬，每层对随机敌人造成相当于攻击力 60% 的记忆伤害，并为全场敌人附加 3 层着火；随后 12 秒内敌人受到的记忆伤害 +25%"],"levels":[{"cost":30,"cd":20,"suirenEmberSec":3,"suirenEmberMax":8,"suirenEmberFirePct":4,"suirenDetDmg":40,"suirenVulnPct":15,"manaEff":10},{"cost":30,"cd":20,"suirenEmberSec":3,"suirenEmberMax":8,"suirenEmberFirePct":5,"suirenDetDmg":50,"suirenVulnPct":20,"manaEff":12},{"cost":30,"cd":20,"suirenEmberSec":3,"suirenEmberMax":8,"suirenEmberFirePct":6,"suirenDetDmg":60,"suirenVulnPct":25,"manaEff":15}],"fate":"life"},{"id":"xuenv","name":"冰雪女皇","emoji":"🧊","star":5,"element":"water","baseAtk":200,"limited":false,"skillName":"霜棺","skillIcon":"🧊","desc":["被动：对冻结或定身中的敌人造成的伤害 +35%；每次冻结敌人，自身技能冷却 -1 秒（每 10 秒最多 -3 秒）；主动：封锁随机 3 名敌人 3 秒（视为冻结），冰棺碎裂造成相当于攻击力 400% 的记忆伤害；命中已冻结目标时伤害 +50%，并对周围敌人范围伤害 75%","被动：对冻结或定身中的敌人造成的伤害 +40%；每次冻结敌人，自身技能冷却 -1 秒（每 10 秒最多 -3 秒）；主动：封锁随机 3 名敌人 4 秒（视为冻结），冰棺碎裂造成相当于攻击力 450% 的记忆伤害；命中已冻结目标时伤害 +50%，并对周围敌人范围伤害 75%","被动：对冻结或定身中的敌人造成的伤害 +45%；每次冻结敌人，自身技能冷却 -1 秒（每 10 秒最多 -3 秒）；主动：封锁随机 3 名敌人 5 秒（视为冻结），冰棺碎裂造成相当于攻击力 500% 的记忆伤害；命中已冻结目标时伤害 +50%，并对周围敌人范围伤害 75%"],"levels":[{"cost":40,"cd":25,"xuenvCtrlBonusPct":35,"xuenvCdReduceSec":1,"xuenvCdReduceMax":3,"xuenvLockSec":3,"xuenvDmg":400,"xuenvFrozenBonusPct":50,"xuenvSplashPct":75},{"cost":40,"cd":25,"xuenvCtrlBonusPct":40,"xuenvCdReduceSec":1,"xuenvCdReduceMax":3,"xuenvLockSec":4,"xuenvDmg":450,"xuenvFrozenBonusPct":50,"xuenvSplashPct":75},{"cost":40,"cd":25,"xuenvCtrlBonusPct":45,"xuenvCdReduceSec":1,"xuenvCdReduceMax":3,"xuenvLockSec":5,"xuenvDmg":500,"xuenvFrozenBonusPct":50,"xuenvSplashPct":75}],"fate":"life"},{"id":"diangong","name":"电工","emoji":"🔌","star":3,"element":"mech","baseAtk":100,"limited":false,"skillName":"并联回路","skillIcon":"⚡","desc":["被动：每答对 1 题累积 1 节电荷（上限 4 节），每节使我方理性伤害 +5%；答错扣 2 节（不清空）；主动：消耗全部电荷，向随机敌人弹射，每节 1 次，每次造成相当于攻击力 100% 的理性伤害；对同一目标连续命中每段 +20%（单次施放上限 +60%），最后一节附加定住 1 秒","被动：每答对 1 题累积 1 节电荷（上限 5 节），每节使我方理性伤害 +5%；答错扣 2 节（不清空）；主动：消耗全部电荷，向随机敌人弹射，每节 1 次，每次造成相当于攻击力 120% 的理性伤害；对同一目标连续命中每段 +20%（单次施放上限 +60%），最后一节附加定住 1 秒","被动：每答对 1 题累积 1 节电荷（上限 6 节），每节使我方理性伤害 +5%；答错扣 2 节（不清空）；主动：消耗全部电荷，向随机敌人弹射，每节 1 次，每次造成相当于攻击力 140% 的理性伤害；对同一目标连续命中每段 +20%（单次施放上限 +60%），最后一节附加定住 1 秒"],"levels":[{"cost":30,"cd":20,"diangongChargeMax":4,"diangongLtngBuffPct":5,"diangongWrongPenalty":2,"diangongDmg":100,"diangongStreakPct":20,"diangongStreakMaxPct":60,"diangongParalyzeSec":1},{"cost":30,"cd":20,"diangongChargeMax":5,"diangongLtngBuffPct":5,"diangongWrongPenalty":2,"diangongDmg":120,"diangongStreakPct":20,"diangongStreakMaxPct":60,"diangongParalyzeSec":1},{"cost":30,"cd":20,"diangongChargeMax":6,"diangongLtngBuffPct":5,"diangongWrongPenalty":2,"diangongDmg":140,"diangongStreakPct":20,"diangongStreakMaxPct":60,"diangongParalyzeSec":1}],"fate":"logic"},{"id":"zhupaoshi","name":"铸炮师","emoji":"🧨","star":4,"element":"mech","baseAtk":162,"limited":false,"skillName":"弹道解算","skillIcon":"💥","desc":["被动：机关攻击间隔 -8%，机关理性穿透 +10%；机关每次命中累积 1 层校准（上限 12 层，每波重置），每层使机关理性伤害 +2%；主动：15 秒内机关攻击附带范围伤害（对目标周围敌人造成相当于攻击力 70% 的理性伤害），机关威力 +25%，期间每 3 秒额外发射 1 发炮弹，造成相当于攻击力 180% 的理性伤害并使目标理性属性抗性 -20%","被动：机关攻击间隔 -10%，机关理性穿透 +15%；机关每次命中累积 1 层校准（上限 12 层，每波重置），每层使机关理性伤害 +2.5%；主动：15 秒内机关攻击附带范围伤害（对目标周围敌人造成相当于攻击力 85% 的理性伤害），机关威力 +35%，期间每 3 秒额外发射 1 发炮弹，造成相当于攻击力 220% 的理性伤害并使目标理性属性抗性 -20%","被动：机关攻击间隔 -12%，机关理性穿透 +20%；机关每次命中累积 1 层校准（上限 12 层，每波重置），每层使机关理性伤害 +3%；主动：15 秒内机关攻击附带范围伤害（对目标周围敌人造成相当于攻击力 100% 的理性伤害），机关威力 +45%，期间每 3 秒额外发射 1 发炮弹，造成相当于攻击力 260% 的理性伤害并使目标理性属性抗性 -20%"],"levels":[{"cost":40,"cd":25,"zhupaoshiIntervalPct":8,"zhupaoshiPenetratePct":10,"zhupaoshiCalibPct":2,"zhupaoshiCalibMax":12,"zhupaoshiSplashPct":70,"zhupaoshiPowerPct":25,"zhupaoshiCannonDmg":180,"zhupaoshiResistCutPct":20,"zhupaoshiDur":15},{"cost":40,"cd":25,"zhupaoshiIntervalPct":10,"zhupaoshiPenetratePct":15,"zhupaoshiCalibPct":2.5,"zhupaoshiCalibMax":12,"zhupaoshiSplashPct":85,"zhupaoshiPowerPct":35,"zhupaoshiCannonDmg":220,"zhupaoshiResistCutPct":20,"zhupaoshiDur":15},{"cost":40,"cd":25,"zhupaoshiIntervalPct":12,"zhupaoshiPenetratePct":20,"zhupaoshiCalibPct":3,"zhupaoshiCalibMax":12,"zhupaoshiSplashPct":100,"zhupaoshiPowerPct":45,"zhupaoshiCannonDmg":260,"zhupaoshiResistCutPct":20,"zhupaoshiDur":15}],"fate":"order"},{"id":"guanxing","name":"观星学徒","emoji":"🔭","star":3,"element":"star","baseAtk":80,"limited":false,"skillName":"星轨偏移","skillIcon":"🔭","desc":["被动：我方技能冷却 -5%；每 12 秒使随机 1 名队友当前冷却 -1 秒；能量回复 +8%；主动：10 秒内全队技能冷却速度 +35%，期间每次答对再使全队冷却 -0.5 秒","被动：我方技能冷却 -7%；每 12 秒使随机 1 名队友当前冷却 -1 秒；能量回复 +10%；主动：10 秒内全队技能冷却速度 +50%，期间每次答对再使全队冷却 -0.5 秒","被动：我方技能冷却 -9%；每 12 秒使随机 1 名队友当前冷却 -1 秒；能量回复 +12%；主动：10 秒内全队技能冷却速度 +65%，期间每次答对再使全队冷却 -0.5 秒"],"levels":[{"cost":20,"cd":20,"guanxingCdPct":5,"guanxingTickSec":12,"guanxingCdReduceSec":1,"guanxingDur":10,"guanxingCdSpeedPct":35,"guanxingAnswerCdSec":0.5,"manaEff":8},{"cost":20,"cd":20,"guanxingCdPct":7,"guanxingTickSec":12,"guanxingCdReduceSec":1,"guanxingDur":10,"guanxingCdSpeedPct":50,"guanxingAnswerCdSec":0.5,"manaEff":10},{"cost":20,"cd":20,"guanxingCdPct":9,"guanxingTickSec":12,"guanxingCdReduceSec":1,"guanxingDur":10,"guanxingCdSpeedPct":65,"guanxingAnswerCdSec":0.5,"manaEff":12}],"fate":"logic"},{"id":"shenghen","name":"圣痕骑士","emoji":"⚜️","star":5,"element":"order","baseAtk":200,"limited":false,"skillName":"圣痕解放","skillIcon":"⚜️","desc":["被动：每有 1 层城墙屏障，自身攻击 +6%；城墙满血时我方情感伤害 +15%；主动：消耗全部屏障（最多计 5 层），对全场敌人造成相当于攻击力 70% × 层数的情感伤害；消耗 ≥3 层时附加 2 秒定身，并立即为城墙补 1 层屏障","被动：每有 1 层城墙屏障，自身攻击 +8%；城墙满血时我方情感伤害 +20%；主动：消耗全部屏障（最多计 5 层），对全场敌人造成相当于攻击力 85% × 层数的情感伤害；消耗 ≥3 层时附加 2 秒定身，并立即为城墙补 1 层屏障","被动：每有 1 层城墙屏障，自身攻击 +10%；城墙满血时我方情感伤害 +25%；主动：消耗全部屏障（最多计 5 层），对全场敌人造成相当于攻击力 100% × 层数的情感伤害；消耗 ≥3 层时附加 2 秒定身，并立即为城墙补 1 层屏障"],"levels":[{"cost":50,"cd":30,"shenghenAtkPerBarrierPct":6,"shenghenSkyFullPct":15,"shenghenLayerMax":5,"shenghenDmgPerLayer":70,"shenghenRootSec":2,"shenghenBarrierBack":1},{"cost":50,"cd":30,"shenghenAtkPerBarrierPct":8,"shenghenSkyFullPct":20,"shenghenLayerMax":5,"shenghenDmgPerLayer":85,"shenghenRootSec":2,"shenghenBarrierBack":1},{"cost":50,"cd":30,"shenghenAtkPerBarrierPct":10,"shenghenSkyFullPct":25,"shenghenLayerMax":5,"shenghenDmgPerLayer":100,"shenghenRootSec":2,"shenghenBarrierBack":1}],"fate":"order"},{"id":"swordsman","name":"夜明","emoji":"🗡️","star":5,"element":"order","baseAtk":180,"limited":false,"skillName":"居合斩","skillIcon":"🗡️","desc":["被动：答题正确累积 1 层剑意（上限 5 层，波次间不重置），每层使自身情感伤害 +4%；主动：居合斩——消耗全部剑意，对全场敌人造成相当于攻击力 110% + 35% × 层数的情感伤害，每击杀 1 名敌人返还 10% 冷却（最多 50%）","被动：答题正确累积 1 层剑意（上限 5 层，波次间不重置），每层使自身情感伤害 +5%；主动：居合斩——消耗全部剑意，对全场敌人造成相当于攻击力 130% + 40% × 层数的情感伤害，每击杀 1 名敌人返还 10% 冷却（最多 50%）","被动：答题正确累积 1 层剑意（上限 5 层，波次间不重置），每层使自身情感伤害 +6%；主动：居合斩——消耗全部剑意，对全场敌人造成相当于攻击力 150% + 45% × 层数的情感伤害，每击杀 1 名敌人返还 10% 冷却（最多 50%）"],"levels":[{"cost":40,"cd":25,"swordIntentPct":4,"aoeBasePct":110,"aoePerStackPct":35,"killRefundPct":10},{"cost":40,"cd":25,"swordIntentPct":5,"aoeBasePct":130,"aoePerStackPct":40,"killRefundPct":10},{"cost":40,"cd":25,"swordIntentPct":6,"aoeBasePct":150,"aoePerStackPct":45,"killRefundPct":10}],"fate":"will"},{"id":"shopkeeper","name":"小掌柜","emoji":"🧮","star":4,"element":"order","baseAtk":150,"limited":false,"skillName":"金算盘·铜钱雨","skillIcon":"🧮","desc":["被动：每答对 2 题累积 1 枚铜钱（上限 6 枚），每枚使自身理性伤害 +2%；主动：金算盘·铜钱雨——撒出全部铜钱，每枚对随机 1 名敌人造成相当于攻击力 90% 的理性伤害；铜钱满 6 枚时，全场敌人理性抗性 -10% 持续 10 秒，并获得 30 金币","被动：每答对 2 题累积 1 枚铜钱（上限 6 枚），每枚使自身理性伤害 +3%；主动：金算盘·铜钱雨——撒出全部铜钱，每枚对随机 1 名敌人造成相当于攻击力 105% 的理性伤害；铜钱满 6 枚时，全场敌人理性抗性 -10% 持续 10 秒，并获得 30 金币","被动：每答对 2 题累积 1 枚铜钱（上限 6 枚），每枚使自身理性伤害 +4%；主动：金算盘·铜钱雨——撒出全部铜钱，每枚对随机 1 名敌人造成相当于攻击力 120% 的理性伤害；铜钱满 6 枚时，全场敌人理性抗性 -10% 持续 10 秒，并获得 30 金币"],"levels":[{"cost":30,"cd":20,"coinPct":2,"coinDmgPct":90,"coinMax":6,"resistCutPct":10,"resistDurSec":10,"bonusGold":30},{"cost":30,"cd":20,"coinPct":3,"coinDmgPct":105,"coinMax":6,"resistCutPct":10,"resistDurSec":10,"bonusGold":30},{"cost":30,"cd":20,"coinPct":4,"coinDmgPct":120,"coinMax":6,"resistCutPct":10,"resistDurSec":10,"bonusGold":30}],"fate":"space"},{"id":"falconer","name":"驭鹰人","emoji":"🦅","star":4,"element":"heaven","baseAtk":150,"limited":false,"skillName":"鹰击长空","skillIcon":"🦅","desc":["被动：答题正确累积 1 层鹰羽（上限 5 层），每层使自身对单体伤害 +5%；主动：鹰眼·裂空一击——放鹰扑击生命最高的敌人，造成相当于攻击力 350% 的情感伤害，目标生命每低 10% 伤害 +10%（残血斩杀），击杀返还 50% 技能冷却","被动：答题正确累积 1 层鹰羽（上限 5 层），每层使自身对单体伤害 +6%；主动：鹰眼·裂空一击——放鹰扑击生命最高的敌人，造成相当于攻击力 400% 的情感伤害，目标生命每低 10% 伤害 +10%（残血斩杀），击杀返还 50% 技能冷却","被动：答题正确累积 1 层鹰羽（上限 5 层），每层使自身对单体伤害 +7%；主动：鹰眼·裂空一击——放鹰扑击生命最高的敌人，造成相当于攻击力 450% 的情感伤害，目标生命每低 10% 伤害 +10%（残血斩杀），击杀返还 50% 技能冷却"],"levels":[{"cost":30,"cd":20,"featherPct":5,"strikePct":350,"executePerTenPct":10,"killRefundPct":50},{"cost":30,"cd":20,"featherPct":6,"strikePct":400,"executePerTenPct":10,"killRefundPct":50},{"cost":30,"cd":20,"featherPct":7,"strikePct":450,"executePerTenPct":10,"killRefundPct":50}],"fate":"life"},{"id":"archimedes","name":"高斯","emoji":"📐","star":5,"element":"mech","baseAtk":240,"limited":true,"skillName":"世界颠覆","skillIcon":"⚖️","desc":["被动：每答对 1 题累积 1 层「支点」（上限 6 层），每层使我方理性伤害 +5%、机关攻击间隔 -3%；满 6 层时机关攻击附带相当于攻击力 40% 的理性范围伤害；答题时排除 1 个错误答案。主动：世界颠覆——立起支点，将全场敌人向支点牵引并定身 3 秒，随后以支点为轴对全场敌人造成相当于攻击力 380% 的理性伤害；每消耗 1 层支点额外追加相当于攻击力 60% 的理性伤害（最多 360%）；技能结束时为城墙补 2 层屏障","被动：每答对 1 题累积 1 层「支点」（上限 6 层），每层使我方理性伤害 +6%、机关攻击间隔 -4%；满 6 层时机关攻击附带相当于攻击力 55% 的理性范围伤害；答题时排除 2 个错误答案。主动：世界颠覆——立起支点，将全场敌人向支点牵引并定身 4 秒，随后以支点为轴对全场敌人造成相当于攻击力 440% 的理性伤害；每消耗 1 层支点额外追加相当于攻击力 75% 的理性伤害（最多 450%）；技能结束时为城墙补 3 层屏障","被动：每答对 1 题累积 1 层「支点」（上限 6 层），每层使我方理性伤害 +7%、机关攻击间隔 -5%；满 6 层时机关攻击附带相当于攻击力 70% 的理性范围伤害；答题时排除 3 个错误答案。主动：世界颠覆——立起支点，将全场敌人向支点牵引并定身 5 秒，随后以支点为轴对全场敌人造成相当于攻击力 500% 的理性伤害；每消耗 1 层支点额外追加相当于攻击力 90% 的理性伤害（最多 540%）；技能结束时为城墙补 4 层屏障"],"levels":[{"cost":60,"cd":35,"archFulcrumDmgPct":5,"archFulcrumIntervalPct":3,"archFulcrumMax":6,"archSplashPct":40,"archExclude":1,"archPullSec":3,"archDmgPct":380,"archPerStackDmgPct":60,"archBarrierBack":2},{"cost":60,"cd":35,"archFulcrumDmgPct":6,"archFulcrumIntervalPct":4,"archFulcrumMax":6,"archSplashPct":55,"archExclude":2,"archPullSec":4,"archDmgPct":440,"archPerStackDmgPct":75,"archBarrierBack":3},{"cost":60,"cd":35,"archFulcrumDmgPct":7,"archFulcrumIntervalPct":5,"archFulcrumMax":6,"archSplashPct":70,"archExclude":3,"archPullSec":5,"archDmgPct":500,"archPerStackDmgPct":90,"archBarrierBack":4}],"fate":"reason"},{"id":"fengine","name":"差分机","emoji":"⚙️","star":4,"element":"mech","baseAtk":162,"limited":false,"skillName":"差分驱动","skillIcon":"⚙️","desc":["被动：每答对 1 题累积 1 层「算筹」（上限 6 层），每层使机关攻击间隔 -2%、我方理性伤害 +5%。主动：差分驱动——12 秒内机关攻击间隔 -25%、我方理性伤害 +15%，期间每 3 秒额外发射 1 发炮弹，对随机敌人造成相当于攻击力 200% 的理性伤害","被动：每答对 1 题累积 1 层「算筹」（上限 6 层），每层使机关攻击间隔 -3%、我方理性伤害 +6%。主动：差分驱动——14 秒内机关攻击间隔 -30%、我方理性伤害 +20%，期间每 3 秒额外发射 1 发炮弹，对随机敌人造成相当于攻击力 240% 的理性伤害","被动：每答对 1 题累积 1 层「算筹」（上限 6 层），每层使机关攻击间隔 -4%、我方理性伤害 +7%。主动：差分驱动——16 秒内机关攻击间隔 -35%、我方理性伤害 +25%，期间每 3 秒额外发射 1 发炮弹，对随机敌人造成相当于攻击力 280% 的理性伤害"],"levels":[{"cost":35,"cd":20,"fengineStackIntervalPct":2,"fengineStackDmgPct":5,"fengineStackMax":6,"fengineDur":12,"fengineIntervalPct":25,"fengineDmgPct":15,"fengineCannonDmg":200},{"cost":35,"cd":20,"fengineStackIntervalPct":3,"fengineStackDmgPct":6,"fengineStackMax":6,"fengineDur":14,"fengineIntervalPct":30,"fengineDmgPct":20,"fengineCannonDmg":240},{"cost":35,"cd":20,"fengineStackIntervalPct":4,"fengineStackDmgPct":7,"fengineStackMax":6,"fengineDur":16,"fengineIntervalPct":35,"fengineDmgPct":25,"fengineCannonDmg":280}],"fate":"logic"},{"id":"qin","name":"琴音","emoji":"🎼","star":5,"element":"star","baseAtk":190,"limited":false,"skillName":"旧日回响","skillIcon":"🎼","desc":["被动：每次造成记忆伤害累积 1 层「回声」（上限 8 层），每层使自身记忆伤害 +3%；满 8 层时对目标追加 1 次相当于攻击力 100% 的记忆伤害并定身 1 秒。主动：旧日回响——回放战场记忆，对全场敌人造成相当于攻击力 300% 的记忆伤害，并追加其本波已受伤害 10% 的真实伤害（单次封顶攻击力 300%）；随后 10 秒内我方记忆伤害 +15%","被动：每次造成记忆伤害累积 1 层「回声」（上限 8 层），每层使自身记忆伤害 +4%；满 8 层时对目标追加 1 次相当于攻击力 130% 的记忆伤害并定身 1 秒。主动：旧日回响——回放战场记忆，对全场敌人造成相当于攻击力 350% 的记忆伤害，并追加其本波已受伤害 12% 的真实伤害（单次封顶攻击力 350%）；随后 10 秒内我方记忆伤害 +20%","被动：每次造成记忆伤害累积 1 层「回声」（上限 8 层），每层使自身记忆伤害 +5%；满 8 层时对目标追加 1 次相当于攻击力 160% 的记忆伤害并定身 1 秒。主动：旧日回响——回放战场记忆，对全场敌人造成相当于攻击力 400% 的记忆伤害，并追加其本波已受伤害 15% 的真实伤害（单次封顶攻击力 400%）；随后 10 秒内我方记忆伤害 +25%"],"levels":[{"cost":55,"cd":35,"qinEchoPct":3,"qinEchoMax":8,"qinEchoDmgPct":110,"qinDmgPct":330,"qinBonusPct":11,"qinBonusCapPct":300,"qinBuffPct":16},{"cost":55,"cd":35,"qinEchoPct":4,"qinEchoMax":8,"qinEchoDmgPct":143,"qinDmgPct":385,"qinBonusPct":13,"qinBonusCapPct":350,"qinBuffPct":22},{"cost":55,"cd":35,"qinEchoPct":5,"qinEchoMax":8,"qinEchoDmgPct":176,"qinDmgPct":440,"qinBonusPct":16,"qinBonusCapPct":400,"qinBuffPct":28}],"fate":"memory"},{"id":"shiyiren","name":"拾遗人","emoji":"🧺","star":3,"element":"dream","baseAtk":90,"limited":false,"skillName":"旧物打捞","skillIcon":"🧺","desc":["被动：每答对 1 题额外获得 8 金币；我方记忆伤害 +6%。主动：旧物打捞——对随机 2 名敌人各造成相当于攻击力 130% 的记忆伤害，并使随机 2 名队友技能冷却 -1.2 秒","被动：每答对 1 题额外获得 12 金币；我方记忆伤害 +9%。主动：旧物打捞——对随机 2 名敌人各造成相当于攻击力 160% 的记忆伤害，并使随机 2 名队友技能冷却 -1.6 秒","被动：每答对 1 题额外获得 16 金币；我方记忆伤害 +12%。主动：旧物打捞——对随机 2 名敌人各造成相当于攻击力 190% 的记忆伤害，并使随机 2 名队友技能冷却 -2 秒"],"levels":[{"cost":20,"cd":20,"shiyirenGold":8,"shiyirenMemBuffPct":6,"shiyirenDmgPct":130,"shiyirenCdSec":1.2},{"cost":20,"cd":20,"shiyirenGold":12,"shiyirenMemBuffPct":9,"shiyirenDmgPct":160,"shiyirenCdSec":1.6},{"cost":20,"cd":20,"shiyirenGold":16,"shiyirenMemBuffPct":12,"shiyirenDmgPct":190,"shiyirenCdSec":2}],"fate":"memory"},{"id":"bell","name":"北境铃音","emoji":"🔔","star":5,"element":"water","baseAtk":200,"limited":false,"skillName":"霜铃诏","skillIcon":"❄️","desc":["被动·霜痕：冰霜区域持续叠加霜痕，叠满 3 层禁锢 0.8 秒；主动：指定位置生成冰霜区域 4 秒，每秒伤害并减速，消散时冻结 1.5 秒","被动·霜痕：叠满 3 层禁锢 1.0 秒；主动：冰霜区域 5 秒，伤害提高，消散时冻结 1.8 秒","被动·霜痕：叠满 3 层禁锢 1.2 秒；主动：冰霜区域 6 秒，伤害大幅提高，消散时冻结 2.2 秒"],"levels":[{"cost":35,"cd":20,"skillType":"frost","dps":70,"slow":40,"freeze":1.5,"r":0.15,"dur":4},{"cost":35,"cd":20,"skillType":"frost","dps":105,"slow":45,"freeze":1.8,"r":0.16,"dur":5},{"cost":35,"cd":20,"skillType":"frost","dps":145,"slow":50,"freeze":2.2,"r":0.17,"dur":6}],"fate":"art"},{"id":"ecko","name":"厄科","emoji":"🌟","star":5,"element":"star","baseAtk":180,"limited":false,"skillName":"圣墟祈颂","skillIcon":"✨","desc":["被动·芳息：每 5 秒自动释放微光，修复耐久最低的防御塔；主动：圣光光环，全塔增伤 20% 并回耐久，持续 5 秒","被动·芳息：每 4.5 秒释放；主动：全塔增伤 26%，持续 6 秒","被动·芳息：每 4 秒释放；主动：全塔增伤 32%，持续 7 秒"],"levels":[{"cost":20,"cd":20,"skillType":"aura","atk":1.2,"spd":0.95,"dur":5},{"cost":20,"cd":20,"skillType":"aura","atk":1.26,"spd":0.92,"dur":6},{"cost":20,"cd":20,"skillType":"aura","atk":1.32,"spd":0.88,"dur":7}],"fate":"art"},{"id":"bamboo","name":"青竹","emoji":"🎋","star":5,"element":"nature","baseAtk":180,"limited":false,"skillName":"竹月筹策","skillIcon":"🎍","desc":["被动·临楼：城楼高台释放时范围 +25%，减甲更强；主动：竹纹阵法，范围内敌人护甲 -30%，友方塔攻速提升","被动·临楼：范围 +30%；主动：护甲 -38%，攻速提升更多","被动·临楼：范围 +35%；主动：护甲 -45%，攻速提升显著"],"levels":[{"cost":30,"cd":20,"skillType":"shred","dps":40,"slow":20,"atk":1.15,"spd":0.85,"dur":6,"r":0.18,"armor":0.3},{"cost":30,"cd":20,"skillType":"shred","dps":60,"slow":25,"atk":1.22,"spd":0.82,"dur":7,"r":0.19,"armor":0.38},{"cost":30,"cd":20,"skillType":"shred","dps":85,"slow":30,"atk":1.3,"spd":0.78,"dur":8,"r":0.2,"armor":0.45}],"fate":"logic"},{"id":"ash","name":"灰烬","emoji":"🔥","star":3,"element":"fire","baseAtk":100,"limited":false,"skillName":"薪火承续","skillIcon":"🔥","desc":["被动·火种不灭：技能着火击杀后留下残火；主动：向路径投放火种，生成持续烈焰区域","被动：残火持续时间延长；主动：烈焰伤害提高","被动：残火更持久；主动：烈焰伤害大幅提高"],"levels":[{"cost":25,"cd":20,"skillType":"fire","dps":55,"slow":0,"dur":4,"r":0.16},{"cost":25,"cd":20,"skillType":"fire","dps":80,"slow":0,"dur":5,"r":0.17},{"cost":25,"cd":20,"skillType":"fire","dps":110,"slow":0,"dur":6,"r":0.18}],"fate":"life"},{"id":"pile","name":"筑桩师","emoji":"🧱","star":3,"element":"order","baseAtk":80,"limited":false,"skillName":"岩基构筑","skillIcon":"🪨","desc":["被动·凿岩：释放后被修复的塔缓慢自愈；主动：立即修复一座塔并附加岩石护盾","被动：自愈更快；主动：护盾更厚","被动：自愈显著；主动：护盾极厚"],"levels":[{"cost":20,"cd":20,"skillType":"aura","atk":1.1,"spd":0.75,"dur":5},{"cost":20,"cd":20,"skillType":"aura","atk":1.14,"spd":0.72,"dur":6},{"cost":20,"cd":20,"skillType":"aura","atk":1.18,"spd":0.68,"dur":7}],"fate":"order"},{"id":"ranger","name":"暗夜游侠","emoji":"🌒","star":4,"element":"dream","baseAtk":150,"limited":false,"skillName":"幽影淬矢","skillIcon":"🏹","desc":["被动·蚀毒：命中附加暗影毒素持续掉血；主动：射出淬毒弩箭，爆发暗影冲击，伤害并减速","被动：毒素更强；主动：冲击伤害提高","被动：毒素极强；主动：冲击伤害大幅提高"],"levels":[{"cost":25,"cd":20,"skillType":"fire","dps":45,"slow":28,"dur":4,"r":0.14},{"cost":25,"cd":20,"skillType":"fire","dps":65,"slow":33,"dur":5,"r":0.15},{"cost":25,"cd":20,"skillType":"fire","dps":90,"slow":38,"dur":6,"r":0.16}],"fate":"life"},{"id":"bellona","name":"贝洛娜","emoji":"🥁","star":4,"element":"order","baseAtk":130,"limited":false,"skillName":"振鼓齐鸣","skillIcon":"🥁","desc":["被动·军律：每隔一段时间奏响节拍，小幅提升附近塔攻速；主动：擂鼓鼓舞，范围内塔增伤且攻速加快","被动：节拍更频繁；主动：增益更强","被动：节拍密集；主动：增益极强"],"levels":[{"cost":25,"cd":20,"skillType":"aura","atk":1.25,"spd":0.8,"dur":5},{"cost":25,"cd":20,"skillType":"aura","atk":1.33,"spd":0.76,"dur":6},{"cost":25,"cd":20,"skillType":"aura","atk":1.42,"spd":0.72,"dur":7}],"fate":"will"},{"id":"bulwark","name":"坚垒","emoji":"🦁","star":4,"element":"order","baseAtk":150,"limited":false,"skillName":"狮吼轰击","skillIcon":"💥","desc":["被动·破甲：炮击命中后降低敌人防御；主动：引导火炮轰击指定区域，大范围爆破","被动：破甲更强；主动：爆破伤害提高","被动：破甲极强；主动：爆破伤害大幅提高"],"levels":[{"cost":25,"cd":20,"skillType":"blast","dps":120,"slow":0,"dur":2,"r":0.12},{"cost":25,"cd":20,"skillType":"blast","dps":175,"slow":0,"dur":2.5,"r":0.13},{"cost":25,"cd":20,"skillType":"blast","dps":240,"slow":0,"dur":3,"r":0.14}],"fate":"order"},{"id":"liangtian","name":"量天","emoji":"📐","star":4,"element":"star","baseAtk":150,"limited":false,"skillName":"棱晶寒矢","skillIcon":"❄️","desc":["被动·凝霜：命中附带短暂减速；主动：发射冰棱重弩，落点炸开冰晶，区域伤害并减速","被动：减速更强；主动：伤害提高","被动：减速显著；主动：伤害大幅提高"],"levels":[{"cost":25,"cd":20,"skillType":"frost","dps":60,"slow":45,"freeze":0,"r":0.13,"dur":3.5},{"cost":25,"cd":20,"skillType":"frost","dps":85,"slow":50,"freeze":0,"r":0.14,"dur":4},{"cost":25,"cd":20,"skillType":"frost","dps":115,"slow":55,"freeze":0,"r":0.15,"dur":4.5}],"fate":"life"},{"id":"relic","name":"遗迹巡矢","emoji":"🏛️","star":4,"element":"star","baseAtk":150,"limited":false,"skillName":"巡礼破魔矢","skillIcon":"✨","desc":["被动·遗迹共鸣：命中遗迹标记敌人伤害提升；主动：射出光箭，落点环形波纹，伤害并提升其受伤","被动：共鸣更强；主动：波纹伤害提高","被动：共鸣极强；主动：波纹伤害大幅提高"],"levels":[{"cost":30,"cd":20,"skillType":"blast","dps":95,"slow":15,"dur":2.5,"r":0.14},{"cost":30,"cd":20,"skillType":"blast","dps":135,"slow":20,"dur":3,"r":0.15},{"cost":30,"cd":20,"skillType":"blast","dps":185,"slow":25,"dur":3.5,"r":0.16}],"fate":"life"},{"id":"luban","name":"鲁班","emoji":"⚙️","star":5,"element":"mech","baseAtk":220,"limited":true,"skillName":"百机变","skillIcon":"🛠️","desc":["被动·榫卯：每答对 1 题积 1 层（上限 6，波次间保留），每层使防御塔攻击间隔 -3%、建造升级费用 -8%，满 6 层时新造的塔自动升到 2 级。主动·百机变：把一座塔临时改造成连弩台 / 投石机 / 火油柜之一，持续 20 秒，期间该塔理性伤害 +40%","被动·榫卯：每答对 1 题积 1 层（上限 6，波次间保留），每层使防御塔攻击间隔 -4%、建造升级费用 -8%，满 6 层时新造的塔自动升到 2 级。主动·百机变：把一座塔临时改造成连弩台 / 投石机 / 火油柜之一，持续 24 秒，期间该塔理性伤害 +55%","被动·榫卯：每答对 1 题积 1 层（上限 6，波次间保留），每层使防御塔攻击间隔 -5%、建造升级费用 -8%，满 6 层时新造的塔自动升到 2 级。主动·百机变：把一座塔临时改造成连弩台 / 投石机 / 火油柜之一，持续 28 秒，期间该塔理性伤害 +70%"],"levels":[{"cost":70,"cd":40,"lubanFormDur":20,"lubanFormDmgPct":40,"lubanLayerIntPct":3,"lubanLayerCostPct":8,"lubanExclude":1},{"cost":65,"cd":38,"lubanFormDur":24,"lubanFormDmgPct":55,"lubanLayerIntPct":4,"lubanLayerCostPct":8,"lubanExclude":1},{"cost":60,"cd":36,"lubanFormDur":28,"lubanFormDmgPct":70,"lubanLayerIntPct":5,"lubanLayerCostPct":8,"lubanExclude":2}],"fate":"order"},{"id":"lumiere","name":"卢米埃尔","emoji":"🎞️","star":5,"element":"star","baseAtk":220,"limited":true,"skillName":"影戏重演","skillIcon":"🎬","desc":["被动·胶片：每答对 1 题积 1 帧（上限 12），每满 3 帧全队技能冷却 -1 秒，并记录 8 秒内我方伤害最高的一次技能。主动·影戏重演：把记录里的技能原地重放一次，按 70% 威力结算；消耗 6 帧则 100% 威力重演并保留其控制","被动·胶片：每答对 1 题积 1 帧（上限 12），每满 3 帧全队技能冷却 -1.2 秒，并记录 8 秒内我方伤害最高的一次技能。主动·影戏重演：把记录里的技能原地重放一次，按 80% 威力结算；消耗 6 帧则 115% 威力重演并保留其控制","被动·胶片：每答对 1 题积 1 帧（上限 12），每满 3 帧全队技能冷却 -1.5 秒，并记录 8 秒内我方伤害最高的一次技能。主动·影戏重演：把记录里的技能原地重放一次，按 90% 威力结算；消耗 6 帧则 130% 威力重演并保留其控制"],"levels":[{"cost":60,"cd":45,"lumReplayPct":70,"lumReplayFullPct":100,"lumFrameMax":12,"lumFrameStep":3,"lumFrameCost":6,"lumFrameCdSec":1,"lumExclude":1,"lumHintN":0},{"cost":55,"cd":42,"lumReplayPct":80,"lumReplayFullPct":115,"lumFrameMax":12,"lumFrameStep":3,"lumFrameCost":6,"lumFrameCdSec":1.2,"lumExclude":1,"lumHintN":0},{"cost":50,"cd":38,"lumReplayPct":90,"lumReplayFullPct":130,"lumFrameMax":12,"lumFrameStep":3,"lumFrameCost":6,"lumFrameCdSec":1.5,"lumExclude":2,"lumHintN":3}],"fate":"art"},{"id":"palasha","name":"帕拉莎","emoji":"🩸","star":5,"element":"dream","baseAtk":210,"limited":true,"skillName":"碎心","skillIcon":"💔","desc":["被动·愈碎愈明：每失去 1 心，全队情感伤害 +12%、技能冷却速度 +10%（最多算 3 心）；剩 1 心时我方每 10 秒获得 1 层屏障。主动·碎心：自碎 1 心（不致死），全队情感伤害 +80%、机关威力 +50%，持续 12 秒，期间每次答对延长 1.5 秒（最多 9 秒）","被动·愈碎愈明：每失去 1 心，全队情感伤害 +15%、技能冷却速度 +12%（最多算 3 心）；剩 1 心时我方每 10 秒获得 1 层屏障。主动·碎心：自碎 1 心（不致死），全队情感伤害 +100%、机关威力 +60%，持续 14 秒，期间每次答对延长 1.5 秒（最多 9 秒）","被动·愈碎愈明：每失去 1 心，全队情感伤害 +18%、技能冷却速度 +14%（最多算 3 心）；剩 1 心时我方每 10 秒获得 1 层屏障。主动·碎心：自碎 1 心（不致死），全队情感伤害 +120%、机关威力 +70%，持续 16 秒，期间每次答对延长 1.5 秒（最多 9 秒）"],"levels":[{"cost":0,"cd":50,"pashaPerHeartPct":12,"pashaPerHeartCdPct":10,"pashaShieldSec":10,"pashaBuffPct":80,"pashaTowerPct":50,"pashaDur":12,"pashaExtend":1.5,"pashaExtendMax":9,"pashaBarrier":2,"pashaExclude":1},{"cost":0,"cd":48,"pashaPerHeartPct":15,"pashaPerHeartCdPct":12,"pashaShieldSec":10,"pashaBuffPct":100,"pashaTowerPct":60,"pashaDur":14,"pashaExtend":1.5,"pashaExtendMax":9,"pashaBarrier":2,"pashaExclude":1},{"cost":0,"cd":46,"pashaPerHeartPct":18,"pashaPerHeartCdPct":14,"pashaShieldSec":10,"pashaBuffPct":120,"pashaTowerPct":70,"pashaDur":16,"pashaExtend":1.5,"pashaExtendMax":9,"pashaBarrier":2,"pashaExclude":2}],"fate":"life"},{"id":"michael","name":"米迦勒","emoji":"🛡️","star":5,"element":"heaven","baseAtk":185,"limited":false,"skillName":"炽天之盾","skillIcon":"⚔️","desc":["被动·天军壁垒：城墙每次受到伤害，反击来源相当于攻击力 120% 的情感伤害（内置冷却 2 秒）；城墙满血时全队情感伤害 +15%。主动·炽天之盾：城墙获得 3 层圣盾，其间受到伤害 -40%，圣盾碎裂时对全场造成 300% 情感伤害","被动·天军壁垒：城墙每次受到伤害，反击来源相当于攻击力 150% 的情感伤害（内置冷却 2 秒）；城墙满血时全队情感伤害 +20%。主动·炽天之盾：城墙获得 3 层圣盾，其间受到伤害 -50%，圣盾碎裂时对全场造成 380% 情感伤害","被动·天军壁垒：城墙每次受到伤害，反击来源相当于攻击力 180% 的情感伤害（内置冷却 2 秒）；城墙满血时全队情感伤害 +25%。主动·炽天之盾：城墙获得 3 层圣盾，其间受到伤害 -60%，圣盾碎裂时对全场造成 460% 情感伤害"],"levels":[{"cost":45,"cd":30,"michaelCounterPct":120,"michaelCounterCdSec":2,"michaelShieldLayer":3,"michaelReducePct":40,"michaelBreakPct":300,"michaelSkyPct":15},{"cost":45,"cd":30,"michaelCounterPct":150,"michaelCounterCdSec":2,"michaelShieldLayer":3,"michaelReducePct":50,"michaelBreakPct":380,"michaelSkyPct":20},{"cost":45,"cd":30,"michaelCounterPct":180,"michaelCounterCdSec":2,"michaelShieldLayer":3,"michaelReducePct":60,"michaelBreakPct":460,"michaelSkyPct":25}],"fate":"order"},{"id":"hypatia","name":"希帕蒂娅","emoji":"📐","star":5,"element":"mech","baseAtk":185,"limited":false,"skillName":"抛物线","skillIcon":"📉","desc":["被动·圆锥曲线：每次造成理性伤害在目标位置留下 1 个焦点（上限 8），焦点之间连线扫过的敌人每 0.5 秒受到 40% 理性伤害。主动·抛物线：把前中段敌人拉向顶点并造成 260% 理性伤害，之后 6 秒内其理性抗性 -25%","被动·圆锥曲线：每次造成理性伤害留下 1 个焦点（上限 8），连线扫过的敌人每 0.5 秒受到 55% 理性伤害。主动·抛物线：拉向顶点并造成 320% 理性伤害，之后 6 秒内理性抗性 -32%","被动·圆锥曲线：每次造成理性伤害留下 1 个焦点（上限 8），连线扫过的敌人每 0.5 秒受到 70% 理性伤害。主动·抛物线：拉向顶点并造成 380% 理性伤害，之后 6 秒内理性抗性 -40%"],"levels":[{"cost":45,"cd":28,"hypDmgPct":260,"hypResistPct":25,"hypDur":6,"hypFocusPct":40},{"cost":45,"cd":28,"hypDmgPct":320,"hypResistPct":32,"hypDur":6,"hypFocusPct":55},{"cost":45,"cd":28,"hypDmgPct":380,"hypResistPct":40,"hypDur":6,"hypFocusPct":70}],"fate":"reason"},{"id":"nightwake","name":"夜未眠","emoji":"🌙","star":5,"element":"dream","baseAtk":175,"limited":false,"skillName":"彻夜","skillIcon":"🌌","desc":["被动·困意：敌人每移动 3 秒积 1 层困倦（上限 5，每层 -6% 移速），满 5 层陷入睡眠 2 秒（视为定身），醒来后 10 秒内受到记忆伤害 +25%。主动·彻夜：全场敌人立即 +2 层困倦，已睡眠的敌人受到 350% 记忆伤害并延长睡眠 2 秒","被动·困意：每层 -7% 移速，满 5 层睡眠 2.5 秒，醒后 10 秒受到记忆伤害 +30%。主动·彻夜：全场 +2 层困倦，睡眠中的敌人受到 420% 记忆伤害并延长睡眠 2.5 秒","被动·困意：每层 -8% 移速，满 5 层睡眠 3 秒，醒后 10 秒受到记忆伤害 +35%。主动·彻夜：全场 +2 层困倦，睡眠中的敌人受到 500% 记忆伤害并延长睡眠 3 秒"],"levels":[{"cost":40,"cd":26,"nightSlowPerStackPct":6,"nightSleepSec":2,"nightDmgPct":350,"nightVulnPct":25},{"cost":40,"cd":26,"nightSlowPerStackPct":7,"nightSleepSec":2.5,"nightDmgPct":420,"nightVulnPct":30},{"cost":40,"cd":26,"nightSlowPerStackPct":8,"nightSleepSec":3,"nightDmgPct":500,"nightVulnPct":35}],"fate":"life"},{"id":"hengji","name":"衡玑","emoji":"🔭","star":5,"element":"star","baseAtk":170,"limited":false,"skillName":"玉衡","skillIcon":"⭐","desc":["被动·璇玑：每波开始预先提示接下来 3 题的答案关键词；每答对 1 题积 1 层星度（上限 6），每层使全队记忆伤害 +4%。主动·玉衡：预判下一批敌人并预先施加 30% 易伤，同时让接下来 3 题高亮正确项","被动·璇玑：每波开始预先提示接下来 4 题的答案关键词；每答对 1 题积 1 层星度（上限 6），每层 +5%。主动·玉衡：预判敌人并预先施加 40% 易伤，同时让接下来 4 题高亮正确项","被动·璇玑：每波开始预先提示接下来 5 题的答案关键词；每答对 1 题积 1 层星度（上限 6），每层 +6%。主动·玉衡：预判敌人并预先施加 50% 易伤，同时让接下来 5 题高亮正确项"],"levels":[{"cost":35,"cd":25,"hengHintN":3,"hengStackPct":4,"hengVulnPct":30},{"cost":35,"cd":25,"hengHintN":4,"hengStackPct":5,"hengVulnPct":40},{"cost":35,"cd":25,"hengHintN":5,"hengStackPct":6,"hengVulnPct":50}],"fate":"logic"},{"id":"dagululu","name":"达古琉璐","emoji":"🐙","star":5,"element":"water","baseAtk":180,"limited":false,"skillName":"深海封印","skillIcon":"🌊","desc":["被动·深潜：被封印的敌人返回时最大生命 -15%（不致死）。主动·深海封印：把生命值最高的敌人拖入深海 3 秒（移出战场、不可被攻击也不攻击），返回时受到其已损失生命 40% 的记忆伤害（封顶攻击力 800%）","被动·深潜：返回时最大生命 -18%。主动·深海封印：封印 3.5 秒，返回时受到已损失生命 50% 的记忆伤害","被动·深潜：返回时最大生命 -22%。主动·深海封印：封印 4 秒，返回时受到已损失生命 60% 的记忆伤害"],"levels":[{"cost":55,"cd":35,"dagBanishSec":3,"dagReturnPct":40,"dagHpCutPct":15},{"cost":55,"cd":35,"dagBanishSec":3.5,"dagReturnPct":50,"dagHpCutPct":18},{"cost":55,"cd":35,"dagBanishSec":4,"dagReturnPct":60,"dagHpCutPct":22}],"fate":"space"},{"id":"xingdou","name":"星斗","emoji":"✨","star":5,"element":"star","baseAtk":175,"limited":false,"skillName":"七星","skillIcon":"🌠","desc":["被动·北斗注死：每 8 秒标记生命最高的敌人，其受到的任意伤害有 35% 转化为记忆伤害结算（吃记忆增伤）。主动·七星：标记 3 名敌人 10 秒，期间我方对其伤害 +30%，每次命中积 1 层星痕，满 10 层引爆 400% 记忆伤害","被动·北斗注死：伤害转化 42%。主动·七星：标记 3 名敌人，伤害 +38%，满 10 层引爆 480%","被动·北斗注死：伤害转化 50%。主动·七星：标记 3 名敌人，伤害 +46%，满 10 层引爆 560%"],"levels":[{"cost":40,"cd":26,"starMarkN":3,"starMarkDur":10,"starMarkAmpPct":30,"starEchoNeed":10,"starBurstPct":400,"starConvertPct":35},{"cost":40,"cd":26,"starMarkN":3,"starMarkDur":10,"starMarkAmpPct":38,"starEchoNeed":10,"starBurstPct":480,"starConvertPct":42},{"cost":40,"cd":26,"starMarkN":3,"starMarkDur":10,"starMarkAmpPct":46,"starEchoNeed":10,"starBurstPct":560,"starConvertPct":50}],"fate":"logic"},{"id":"qingdeng","name":"青灯夫人","emoji":"🏮","star":5,"element":"dream","baseAtk":170,"limited":false,"skillName":"青灯照夜","skillIcon":"🕯️","desc":["被动·引魂：敌人死亡时留下 1 盏鬼火（上限 6），鬼火每 2 秒对最近敌人造成 60% 攻击力的记忆伤害，不吃增益也不会被攻击。主动·青灯照夜：点燃全部鬼火，每盏造成 150% 记忆伤害并使其恐惧 1.5 秒（沿路径倒退）","被动·引魂：鬼火伤害 80%。主动·青灯照夜：每盏 190% 记忆伤害，恐惧 2 秒","被动·引魂：鬼火伤害 100%。主动·青灯照夜：每盏 230% 记忆伤害，恐惧 2.5 秒"],"levels":[{"cost":40,"cd":28,"qdGhostPct":60,"qdGhostMax":6,"qdIgnitePct":150,"qdFearSec":1.5},{"cost":40,"cd":28,"qdGhostPct":80,"qdGhostMax":6,"qdIgnitePct":190,"qdFearSec":2},{"cost":40,"cd":28,"qdGhostPct":100,"qdGhostMax":6,"qdIgnitePct":230,"qdFearSec":2.5}],"fate":"art"},{"id":"feixian","name":"绯弦","emoji":"🎻","star":5,"element":"star","baseAtk":175,"limited":false,"skillName":"断弦","skillIcon":"🎵","desc":["被动·弦鸣：每答对积 1 根弦（上限 5），每根使自身情感伤害 +6%。主动·断弦：对全场造成 220% 情感伤害，并给命中的敌人挂共鸣——其下一次受到的伤害 +80%（只生效一次）","被动·弦鸣：每根弦 +7%。主动·断弦：全场 280% 情感伤害，共鸣 +100%","被动·弦鸣：每根弦 +8%。主动·断弦：全场 340% 情感伤害，共鸣 +120%"],"levels":[{"cost":40,"cd":25,"fxDmgPct":220,"fxResonancePct":80,"fxStringPct":6},{"cost":40,"cd":25,"fxDmgPct":280,"fxResonancePct":100,"fxStringPct":7},{"cost":40,"cd":25,"fxDmgPct":340,"fxResonancePct":120,"fxStringPct":8}],"fate":"art"},{"id":"baihe","name":"白鹤","emoji":"🕊️","star":5,"element":"nature","baseAtk":170,"limited":false,"skillName":"长唳","skillIcon":"🎐","desc":["被动·鹤羽：每 10 秒给全队 1 层羽（上限 3），每层使城墙受到伤害 -15%，并免疫一次减速或冻结。主动·长唳：清除全场敌人的护盾与增益、驱散我方减益，随后 8 秒内全队闪避 +35%，闪避掉的城墙伤害转化为 1 心治疗（每场最多 3 次）","被动·鹤羽：每层 -18%。主动·长唳：闪避 +42%，持续 9 秒","被动·鹤羽：每层 -22%。主动·长唳：闪避 +50%，持续 10 秒"],"levels":[{"cost":35,"cd":25,"bhFeatherPct":15,"bhFeatherMax":3,"bhDodgePct":35,"bhDur":8},{"cost":35,"cd":25,"bhFeatherPct":18,"bhFeatherMax":3,"bhDodgePct":42,"bhDur":9},{"cost":35,"cd":25,"bhFeatherPct":22,"bhFeatherMax":3,"bhDodgePct":50,"bhDur":10}],"fate":"art"},{"id":"zuchongzhi","name":"祖冲之","emoji":"📏","star":4,"element":"mech","baseAtk":150,"limited":false,"skillName":"割圆","skillIcon":"⭕","desc":["被动·密率：每答对 3 题，机关下一次攻击额外多打 1 次（相当于攻击力 60% 的理性伤害）。主动·割圆：全场敌人被割圆 5 秒，其间每次受到理性伤害额外再受 40% 真实伤害","被动·密率：额外一击 75%。主动·割圆：追加 50% 真实伤害","被动·密率：额外一击 90%。主动·割圆：追加 60% 真实伤害"],"levels":[{"cost":30,"cd":20,"zcCirclePct":40,"zcCircleDur":5,"zcExtraPct":60},{"cost":30,"cd":20,"zcCirclePct":50,"zcCircleDur":5,"zcExtraPct":75},{"cost":30,"cd":20,"zcCirclePct":60,"zcCircleDur":5,"zcExtraPct":90}],"fate":"reason"},{"id":"shuangsheng","name":"双声","emoji":"🎤","star":4,"element":"star","baseAtk":145,"limited":false,"skillName":"回声","skillIcon":"🔁","desc":["被动·二重唱：每释放 1 次技能，30% 概率立即再释放 1 次（威力 50%）。主动·回声：对随机 2 名敌人各造成 180% 记忆伤害，若两名目标相邻则追加 120% 范围伤害","被动·二重唱：35% 概率再释放（威力 60%）。主动·回声：各 220% 记忆伤害","被动·二重唱：40% 概率再释放（威力 70%）。主动·回声：各 260% 记忆伤害"],"levels":[{"cost":30,"cd":22,"ssDmgPct":180,"ssAdjacentPct":120,"ssDoubleChance":30,"ssDoublePct":50},{"cost":30,"cd":22,"ssDmgPct":220,"ssAdjacentPct":140,"ssDoubleChance":35,"ssDoublePct":60},{"cost":30,"cd":22,"ssDmgPct":260,"ssAdjacentPct":160,"ssDoubleChance":40,"ssDoublePct":70}],"fate":"art"},{"id":"jiepai","name":"节拍","emoji":"🥁","star":4,"element":"star","baseAtk":135,"limited":false,"skillName":"踩点","skillIcon":"🎶","desc":["被动·节拍器：每次答对全队技能冷却 -0.4 秒；连对 3 题后全队攻击 +12% 持续 6 秒。主动·踩点：4 秒内每 0.5 秒对随机敌人造成 70% 情感伤害，期间每答对 1 题额外多打 1 拍","被动·节拍器：每次答对 -0.5 秒，连对 3 题全队攻击 +15%。主动·踩点：每拍 85%","被动·节拍器：每次答对 -0.6 秒，连对 3 题全队攻击 +18%。主动·踩点：每拍 100%"],"levels":[{"cost":25,"cd":18,"jpDmgPct":70,"jpDur":4,"jpTick":0.5,"jpAnswerCdSec":0.4,"jpAtkPct":12},{"cost":25,"cd":18,"jpDmgPct":85,"jpDur":4,"jpTick":0.5,"jpAnswerCdSec":0.5,"jpAtkPct":15},{"cost":25,"cd":18,"jpDmgPct":100,"jpDur":4,"jpTick":0.5,"jpAnswerCdSec":0.6,"jpAtkPct":18}],"fate":"art"},{"id":"layi","name":"蜡翼","emoji":"🕯️","star":4,"element":"fire","baseAtk":150,"limited":false,"skillName":"近日","skillIcon":"🔥","desc":["被动·蜡：每 20 秒获得 1 层蜡翼，每层使自身攻击 +25% 但城墙受到伤害 +5%（上限 3 层）。主动·近日：8 秒内自身攻击 +120%，结束时坠落对全场造成 350% 情感伤害并清空蜡翼","被动·蜡：每层 +30%。主动·近日：+145%，坠落 420%","被动·蜡：每层 +35%。主动·近日：+170%，坠落 500%"],"levels":[{"cost":30,"cd":25,"layiPerStackPct":25,"layiSelfPct":120,"layiCrashPct":350,"layiDur":8},{"cost":30,"cd":25,"layiPerStackPct":30,"layiSelfPct":145,"layiCrashPct":420,"layiDur":8},{"cost":30,"cd":25,"layiPerStackPct":35,"layiSelfPct":170,"layiCrashPct":500,"layiDur":8}],"fate":"art"},{"id":"tiexiu","name":"铁锈少女","emoji":"🔩","star":4,"element":"mech","baseAtk":150,"limited":false,"skillName":"锈雨","skillIcon":"🌧️","desc":["被动·锈蚀：被她命中的敌人护甲每秒 -4%（每层独立，上限 -40%）。主动·锈雨：范围内敌人受 200% 理性伤害，护甲 -30% 持续 8 秒","被动·锈蚀：每秒 -5%（上限 -50%）。主动·锈雨：240% 理性伤害","被动·锈蚀：每秒 -6%（上限 -60%）。主动·锈雨：280% 理性伤害"],"levels":[{"cost":30,"cd":20,"txDmgPct":200,"txArmorPct":30,"txArmorDur":8,"txRustPerSecPct":4,"txRustCapPct":40},{"cost":30,"cd":20,"txDmgPct":240,"txArmorPct":35,"txArmorDur":8,"txRustPerSecPct":5,"txRustCapPct":50},{"cost":30,"cd":20,"txDmgPct":280,"txArmorPct":40,"txArmorDur":8,"txRustPerSecPct":6,"txRustCapPct":60}],"fate":"order"},{"id":"caomengshi","name":"操梦师","emoji":"💤","star":4,"element":"dream","baseAtk":145,"limited":false,"skillName":"造梦","skillIcon":"🌙","desc":["被动·入梦：处于睡眠或定身中的敌人受到的记忆伤害 +20%。主动·造梦：随机 2 名敌人陷入梦境 3 秒（无法行动也不受伤害），醒来时受到 250% 记忆伤害","被动·入梦：受记忆伤害 +25%。主动·造梦：梦境 3.5 秒，醒来 300%","被动·入梦：受记忆伤害 +30%。主动·造梦：梦境 4 秒，醒来 350%"],"levels":[{"cost":30,"cd":24,"cmDreamSec":3,"cmWakePct":250,"cmSleepBonusPct":20},{"cost":30,"cd":24,"cmDreamSec":3.5,"cmWakePct":300,"cmSleepBonusPct":25},{"cost":30,"cd":24,"cmDreamSec":4,"cmWakePct":350,"cmSleepBonusPct":30}],"fate":"memory"},{"id":"icarus","name":"伊卡洛斯","emoji":"🕊️","star":4,"element":"heaven","baseAtk":145,"limited":false,"skillName":"光爆","skillIcon":"💡","desc":["被动·逐光：每答对 1 题给全队 1 层光（上限 10，本局不消失），每层使全队情感伤害 +3%。主动·光爆：消耗全部光，每层对随机敌人造成 40% 情感伤害；层数 ≥8 时额外为城墙补 1 层屏障","被动·逐光：每层 +3.5%。主动·光爆：每层 50%","被动·逐光：每层 +4%。主动·光爆：每层 60%"],"levels":[{"cost":30,"cd":26,"icPerLayerPct":40,"icLayerMax":10,"icTeamPerLayerPct":3},{"cost":30,"cd":26,"icPerLayerPct":50,"icLayerMax":10,"icTeamPerLayerPct":3.5},{"cost":30,"cd":26,"icPerLayerPct":60,"icLayerMax":10,"icTeamPerLayerPct":4}],"fate":"life"},{"id":"pascal","name":"帕斯卡","emoji":"🎲","star":4,"element":"mech","baseAtk":150,"limited":false,"skillName":"压强","skillIcon":"🌀","desc":["被动·帕斯卡赌注：每次释放技能有 50% 概率威力 +60%，50% 概率威力 -20%（期望仍为正）。主动·压强：对最密集的区域施加压力，范围内敌人受 180% 理性伤害并被压向中心","被动·赌注：+70% / -20%。主动·压强：220% 理性伤害","被动·赌注：+80% / -20%。主动·压强：260% 理性伤害"],"levels":[{"cost":25,"cd":18,"paDmgPct":180,"paGambleUpPct":60,"paGambleDownPct":20},{"cost":25,"cd":18,"paDmgPct":220,"paGambleUpPct":70,"paGambleDownPct":20},{"cost":25,"cd":18,"paDmgPct":260,"paGambleUpPct":80,"paGambleDownPct":20}],"fate":"reason"},{"id":"turing","name":"图灵","emoji":"🧮","star":4,"element":"mech","baseAtk":145,"limited":false,"skillName":"停机问题","skillIcon":"🔒","desc":["被动·译码：每答对 1 题积 1 层译码（上限 5），每层使下一题的读题保护时间 +1 秒。主动·停机问题：让一个敌人逻辑死锁 2 秒（无法行动也无法被选中），并对其造成 300% 伤害","被动·译码：每层读题保护 +1.2 秒。主动·停机问题：死锁 2.5 秒，360% 伤害","被动·译码：每层读题保护 +1.5 秒。主动·停机问题：死锁 3 秒，420% 伤害"],"levels":[{"cost":30,"cd":22,"turLockSec":2,"turDmgPct":300,"turDecodeMax":5,"turExtraSec":1},{"cost":30,"cd":22,"turLockSec":2.5,"turDmgPct":360,"turDecodeMax":5,"turExtraSec":1.2},{"cost":30,"cd":22,"turLockSec":3,"turDmgPct":420,"turDecodeMax":5,"turExtraSec":1.5}],"fate":"reason"},{"id":"tuoyinjia","name":"拓印家","emoji":"📜","star":4,"element":"dream","baseAtk":140,"limited":false,"skillName":"覆印","skillIcon":"🖨️","desc":["被动·拓片：敌人死亡时拓下它的一个特性（攻击 / 移速 / 生命）存为 1 张拓片（上限 3）。主动·覆印：把拓片覆印给全场敌人——攻高者削攻、速高者削速、血厚者削血，缓慢 8 秒","被动·拓片：上限 3 张。主动·覆印：削弱 20%","被动·拓片：上限 3 张。主动·覆印：削弱 25%"],"levels":[{"cost":30,"cd":24,"tyWeakenPct":15,"tyDur":8,"tySheetMax":3},{"cost":30,"cd":24,"tyWeakenPct":20,"tyDur":8,"tySheetMax":3},{"cost":30,"cd":24,"tyWeakenPct":25,"tyDur":8,"tySheetMax":3}],"fate":"memory"},{"id":"yaolishi","name":"药理师","emoji":"⚗️","star":4,"element":"nature","baseAtk":140,"limited":false,"skillName":"猛药","skillIcon":"💊","desc":["被动·调剂：每 15 秒为城墙回复 1 心（每场最多 6 次）。主动·猛药：全队攻击 +40% 持续 10 秒，期间城墙每秒 -1% 耐久（是药三分毒）","被动·调剂：每 13 秒回 1 心。主动·猛药：攻击 +48%","被动·调剂：每 11 秒回 1 心。主动·猛药：攻击 +56%"],"levels":[{"cost":30,"cd":25,"yaoAtkPct":40,"yaoDur":10,"yaoHeartSec":15,"yaoWallDrainPct":1},{"cost":30,"cd":25,"yaoAtkPct":48,"yaoDur":10,"yaoHeartSec":13,"yaoWallDrainPct":1},{"cost":30,"cd":25,"yaoAtkPct":56,"yaoDur":10,"yaoHeartSec":11,"yaoWallDrainPct":1}],"fate":"change"},{"id":"galileo","name":"伽利略","emoji":"🔭","star":4,"element":"heaven","baseAtk":150,"limited":false,"skillName":"落体","skillIcon":"⬇️","desc":["被动·望远镜：机关射程 +15%，对距离城墙最远的敌人伤害 +20%。主动·落体：对最远的 3 名敌人造成 220% 理性伤害，距离越远伤害越高（每远 10% 距离 +8%）","被动·望远镜：射程 +18%。主动·落体：260% 理性伤害","被动·望远镜：射程 +22%。主动·落体：300% 理性伤害"],"levels":[{"cost":30,"cd":20,"galDmgPct":220,"galFarBonusPct":8,"galRangePct":15},{"cost":30,"cd":20,"galDmgPct":260,"galFarBonusPct":8,"galRangePct":18},{"cost":30,"cd":20,"galDmgPct":300,"galFarBonusPct":8,"galRangePct":22}],"fate":"reason"},{"id":"zhushike","name":"逐时客","emoji":"⏳","star":4,"element":"star","baseAtk":135,"limited":false,"skillName":"抢时","skillIcon":"⏱️","desc":["被动·秒针：全队技能冷却速度 +8%。主动·抢时：全队当前技能冷却 -20%，并获得 3 秒时间加速（冷却速度 +100%）","被动·秒针：冷却速度 +10%。主动·抢时：-25%，加速 3.5 秒","被动·秒针：冷却速度 +12%。主动·抢时：-30%，加速 4 秒"],"levels":[{"cost":25,"cd":20,"zsCutPct":20,"zsSpeedPct":100,"zsDur":3,"zsPassiveCdPct":8},{"cost":25,"cd":20,"zsCutPct":25,"zsSpeedPct":100,"zsDur":3.5,"zsPassiveCdPct":10},{"cost":25,"cd":20,"zsCutPct":30,"zsSpeedPct":100,"zsDur":4,"zsPassiveCdPct":12}],"fate":"space"},{"id":"mo","name":"默","emoji":"🤫","star":4,"element":"dream","baseAtk":135,"limited":false,"skillName":"噤声","skillIcon":"🔇","desc":["被动·无声：被沉默的敌人无法释放技能（精英的加速、召唤、护盾全部失效）。主动·噤声：全场敌人沉默 4 秒，并造成 160% 情感伤害","被动·无声：沉默中的敌人移速额外 -15%。主动·噤声：4.5 秒，190%","被动·无声：沉默中的敌人移速额外 -25%。主动·噤声：5 秒，220%"],"levels":[{"cost":30,"cd":22,"moSilenceSec":4,"moDmgPct":160},{"cost":30,"cd":22,"moSilenceSec":4.5,"moDmgPct":190},{"cost":30,"cd":22,"moSilenceSec":5,"moDmgPct":220}],"fate":"art"},{"id":"muheng","name":"木蘅","emoji":"🌿","star":4,"element":"nature","baseAtk":130,"limited":false,"skillName":"成材","skillIcon":"🌳","desc":["被动·木纹：每 10 秒全队攻击 +4%（可叠 5 层，本局不消失）。主动·成材：立即获得 3 层木纹，并为城墙回复 2 心","被动·木纹：每层 +5%。主动·成材：获得 3 层，回 2 心","被动·木纹：每层 +6%。主动·成材：获得 3 层，回 3 心"],"levels":[{"cost":30,"cd":25,"mhAtkPerLayerPct":4,"mhLayerMax":5,"mhGainLayer":3,"mhHealHearts":2},{"cost":30,"cd":25,"mhAtkPerLayerPct":5,"mhLayerMax":5,"mhGainLayer":3,"mhHealHearts":2},{"cost":30,"cd":25,"mhAtkPerLayerPct":6,"mhLayerMax":5,"mhGainLayer":3,"mhHealHearts":3}],"fate":"life"},{"id":"chuipaoren","name":"吹泡人","emoji":"💧","star":3,"element":"mech","baseAtk":95,"limited":false,"skillName":"泡泡罩","skillIcon":"💧","desc":["被动：每 12 秒生成 1 个泡泡，可抵挡 1 次对城墙的攻击（上限 2）。主动：罩住 2 名敌人 2 秒（无法行动，可被击破），击破时对周围造成 100% 情感伤害","被动：泡泡上限 3 个。主动：罩住 3 名敌人 2 秒","被动：泡泡上限 4 个。主动：罩住 3 名敌人 2.5 秒"],"levels":[{"cost":25,"cd":20,"cpBubbleMax":2,"cpBubbleN":2,"cpBubbleSec":2,"cpBreakPct":100},{"cost":25,"cd":20,"cpBubbleMax":3,"cpBubbleN":3,"cpBubbleSec":2,"cpBreakPct":130},{"cost":25,"cd":20,"cpBubbleMax":4,"cpBubbleN":3,"cpBubbleSec":2.5,"cpBreakPct":160}],"fate":"life"},{"id":"jianyingren","name":"剪影人","emoji":"🌑","star":3,"element":"dream","baseAtk":90,"limited":false,"skillName":"召影","skillIcon":"👤","desc":["被动：敌人死亡有 20% 概率留下影子，影子按该敌人 30% 的属性自动攻击，持续 8 秒。主动：召唤 3 个影子持续 6 秒（不吃增益、不会被攻击）","被动：25% 概率，影子 40% 属性。主动：3 个影子 6 秒","被动：30% 概率，影子 50% 属性。主动：3 个影子 7 秒"],"levels":[{"cost":25,"cd":20,"jyGhostChance":20,"jySummonN":3,"jySummonSec":6,"jyGhostAttrPct":30},{"cost":25,"cd":20,"jyGhostChance":25,"jySummonN":3,"jySummonSec":6,"jyGhostAttrPct":40},{"cost":25,"cd":20,"jyGhostChance":30,"jySummonN":3,"jySummonSec":7,"jyGhostAttrPct":50}],"fate":"space"},{"id":"kezishi","name":"刻字师","emoji":"🔨","star":3,"element":"order","baseAtk":90,"limited":false,"skillName":"刻铭","skillIcon":"📝","desc":["被动：每答对 1 题在城墙刻 1 字（上限 10），每字使机关威力 +1.5%。主动：刻下「守」字，城墙获得 2 层屏障","被动：每字 +1.8%。主动：城墙获得 2 层屏障","被动：每字 +2.2%。主动：城墙获得 3 层屏障"],"levels":[{"cost":20,"cd":18,"kzPerWordPct":1.5,"kzWordMax":10,"kzBarrier":2},{"cost":20,"cd":18,"kzPerWordPct":1.8,"kzWordMax":10,"kzBarrier":2},{"cost":20,"cd":18,"kzPerWordPct":2.2,"kzWordMax":10,"kzBarrier":3}],"fate":"art"},{"id":"moyaoshi","name":"魔药师","emoji":"🧪","star":3,"element":"dream","baseAtk":95,"limited":false,"skillName":"毒瓶","skillIcon":"☠️","desc":["被动：我方情感伤害 +8%。主动：投掷药瓶，范围内 150% 情感伤害并中毒 4 秒（每秒 20%）","被动：情感伤害 +10%。主动：180% 情感伤害","被动：情感伤害 +12%。主动：210% 情感伤害"],"levels":[{"cost":25,"cd":20,"myDmgPct":150,"myPoisonPct":20,"myPoisonSec":4,"myEmotionPct":8},{"cost":25,"cd":20,"myDmgPct":180,"myPoisonPct":26,"myPoisonSec":4,"myEmotionPct":10},{"cost":25,"cd":20,"myDmgPct":210,"myPoisonPct":32,"myPoisonSec":4,"myEmotionPct":12}],"fate":"change"},{"id":"penjingshi","name":"盆景师","emoji":"🪴","star":3,"element":"nature","baseAtk":90,"limited":false,"skillName":"种树","skillIcon":"🌱","desc":["被动：每 15 秒在路旁种 1 棵小树，阻挡敌人 1.5 秒后消失。主动：种下大树阻挡 3 秒，并对周围造成 120% 记忆伤害","被动：小树阻挡 2 秒。主动：大树 3.5 秒","被动：小树阻挡 2.5 秒。主动：大树 4 秒，150% 记忆伤害"],"levels":[{"cost":20,"cd":18,"pjTreeSec":1.5,"pjBigSec":3,"pjBigDmgPct":120},{"cost":20,"cd":18,"pjTreeSec":2,"pjBigSec":3.5,"pjBigDmgPct":135},{"cost":20,"cd":18,"pjTreeSec":2.5,"pjBigSec":4,"pjBigDmgPct":150}],"fate":"life"},{"id":"tingzhuzhe","name":"停驻者","emoji":"🚦","star":3,"element":"order","baseAtk":85,"limited":false,"skillName":"红绿灯","skillIcon":"🟢","desc":["被动：每 20 秒让最前方的敌人停驻 1 秒。主动：红灯让全场敌人停驻 2 秒，绿灯让全队技能冷却 -15%（每次施放随机）","被动：停驻 1.2 秒。主动：红灯 2.5 秒","被动：停驻 1.5 秒。主动：红灯 3 秒"],"levels":[{"cost":25,"cd":20,"tzPassiveSec":1,"tzStopSec":2,"tzCdPct":15},{"cost":25,"cd":20,"tzPassiveSec":1.2,"tzStopSec":2.5,"tzCdPct":18},{"cost":25,"cd":20,"tzPassiveSec":1.5,"tzStopSec":3,"tzCdPct":22}],"fate":"space"},{"id":"xiaocaifeng","name":"小裁缝","emoji":"🧵","star":3,"element":"order","baseAtk":85,"limited":false,"skillName":"拆甲","skillIcon":"✂️","desc":["被动：每 2 波开始缝合城墙，回复 1 心。主动：裁掉目标的护甲衣，护甲 -25% 持续 6 秒","被动：每 2 波回 1 心。主动：护甲 -30%","被动：每 1 波回 1 心。主动：护甲 -35%"],"levels":[{"cost":25,"cd":20,"xcArmorPct":25,"xcArmorDur":6,"xcHealWave":2},{"cost":25,"cd":20,"xcArmorPct":30,"xcArmorDur":6,"xcHealWave":2},{"cost":25,"cd":20,"xcArmorPct":35,"xcArmorDur":6,"xcHealWave":1}],"fate":"life"},{"id":"xiubujiang","name":"修补匠","emoji":"🔧","star":3,"element":"mech","baseAtk":85,"limited":false,"skillName":"急修","skillIcon":"🛠️","desc":["被动：塔耐久低于 50% 时，每 10 秒自动修复 15%。主动：立即修复所有塔 25% 耐久，并让 1 座塔免费升 1 级（每场 2 次）","被动：自修 18%。主动：修复 30%","被动：自修 22%。主动：修复 35%"],"levels":[{"cost":25,"cd":22,"xbRepairPct":25,"xbSelfRepairPct":15,"xbFreeUp":1},{"cost":25,"cd":22,"xbRepairPct":30,"xbSelfRepairPct":18,"xbFreeUp":1},{"cost":25,"cd":22,"xbRepairPct":35,"xbSelfRepairPct":22,"xbFreeUp":1}],"fate":"order"},{"id":"huoqishi","name":"火漆师","emoji":"🕯️","star":3,"element":"order","baseAtk":90,"limited":false,"skillName":"盖章","skillIcon":"🔖","desc":["被动：每答对 1 题得 1 枚火漆（上限 5），每枚使金币收益 +4%。主动：给一个敌人盖章，封印 2 秒，受到的伤害 +25%","被动：每枚 +5%。主动：封印 2.5 秒，易伤 +30%","被动：每枚 +6%。主动：封印 3 秒，易伤 +35%"],"levels":[{"cost":25,"cd":20,"hqSealSec":2,"hqVulnPct":25,"hqGoldPerPct":4,"hqStampMax":5},{"cost":25,"cd":20,"hqSealSec":2.5,"hqVulnPct":30,"hqGoldPerPct":5,"hqStampMax":5},{"cost":25,"cd":20,"hqSealSec":3,"hqVulnPct":35,"hqGoldPerPct":6,"hqStampMax":5}],"fate":"art"},{"id":"zhongbiaojiang","name":"钟表匠","emoji":"⌚","star":3,"element":"mech","baseAtk":85,"limited":false,"skillName":"上弦","skillIcon":"🔩","desc":["被动：每 10 秒让随机 1 名队友技能冷却 -1.5 秒。主动：全队技能冷却速度 +8%，持续 5 秒","被动：每 10 秒 -1.8 秒。主动：冷却速度 +10%","被动：每 10 秒 -2.2 秒。主动：冷却速度 +12%"],"levels":[{"cost":20,"cd":18,"zbCdPct":8,"zbDur":5,"zbTickSec":10,"zbTickCutSec":1.5},{"cost":20,"cd":18,"zbCdPct":10,"zbDur":5,"zbTickSec":10,"zbTickCutSec":1.8},{"cost":20,"cd":18,"zbCdPct":12,"zbDur":5,"zbTickSec":10,"zbTickCutSec":2.2}],"fate":"memory"},{"id":"lingpaoyuan","name":"领跑员","emoji":"🏃","star":3,"element":"order","baseAtk":90,"limited":false,"skillName":"冲刺","skillIcon":"💨","desc":["被动：敌人每走 100 距离积 1 点进度，每点使机关攻速 +2%（上限 +10%）。主动：冲刺 8 秒，机关攻击间隔 -20%","被动：每点 +2.5%。主动：攻速 +24%","被动：每点 +3%。主动：攻速 +28%"],"levels":[{"cost":25,"cd":20,"lpPerPointPct":2,"lpCapPct":10,"lpSpdPct":20,"lpDur":8},{"cost":25,"cd":20,"lpPerPointPct":2.5,"lpCapPct":12,"lpSpdPct":24,"lpDur":8},{"cost":25,"cd":20,"lpPerPointPct":3,"lpCapPct":15,"lpSpdPct":28,"lpDur":8}],"fate":"will"},{"id":"zhushenjiang","name":"铸神匠","emoji":"⚒️","star":3,"element":"mech","baseAtk":95,"limited":false,"skillName":"熔炉爆发","skillIcon":"🔥","desc":["被动：每 20 秒锻出 1 枚铁片，每枚使所有塔耐久上限 +2%（上限 6）。主动：熔炉爆发，对范围内敌人造成 180% 情感伤害，并让 1 座塔耐久回满","被动：每枚 +2.5%。主动：210% 情感伤害","被动：每枚 +3%。主动：250% 情感伤害"],"levels":[{"cost":25,"cd":20,"zsjPlatePct":2,"zsjPlateMax":6,"zsjBurstPct":180},{"cost":25,"cd":20,"zsjPlatePct":2.5,"zsjPlateMax":6,"zsjBurstPct":210},{"cost":25,"cd":20,"zsjPlatePct":3,"zsjPlateMax":6,"zsjBurstPct":250}],"fate":"order"},{"id":"dengyuzhe","name":"灯语者","emoji":"🕯️","star":3,"element":"dream","baseAtk":90,"limited":false,"skillName":"掌灯","skillIcon":"💡","desc":["被动：每 12 秒点亮 1 盏灯（上限 4），灯照范围内敌人受到的伤害 +10%。主动：点亮全部灯，每盏造成 100% 记忆伤害，被照到的敌人暴露 4 秒（受到伤害 +15%）","被动：每盏 +12%。主动：每盏 115%，暴露 +18%","被动：每盏 +14%。主动：每盏 130%，暴露 +22%"],"levels":[{"cost":20,"cd":18,"dyLampPct":10,"dyLampMax":4,"dyDmgPct":100,"dyExposePct":15,"dyExposeDur":4},{"cost":20,"cd":18,"dyLampPct":12,"dyLampMax":4,"dyDmgPct":115,"dyExposePct":18,"dyExposeDur":4},{"cost":20,"cd":18,"dyLampPct":14,"dyLampMax":4,"dyDmgPct":130,"dyExposePct":22,"dyExposeDur":4}],"fate":"art"},{"id":"biluzhe","name":"笔录者","emoji":"📓","star":3,"element":"order","baseAtk":85,"limited":false,"skillName":"翻页","skillIcon":"📖","desc":["被动：记录每次答错的知识点，同一知识点再出现时自动排除 1 个错误选项。主动：翻页——立即换 1 道题，并排除 1 个错误选项（每场 3 次）","被动：记录 2 个知识点。主动：每场 4 次","被动：记录 3 个知识点。主动：每场 5 次"],"levels":[{"cost":20,"cd":18,"blWrongMem":1,"blRerollTimes":3,"blExclude":1},{"cost":20,"cd":18,"blWrongMem":2,"blRerollTimes":4,"blExclude":1},{"cost":20,"cd":18,"blWrongMem":3,"blRerollTimes":5,"blExclude":1}],"fate":"memory"},{"id":"medusa","name":"美杜莎","emoji":"🐍","star":4,"element":"dream","baseAtk":165,"limited":false,"skillName":"石化凝视","desc":["被动·蛇瞳凝视：每 3.5 秒给最前方敌人叠 1 层「注视」（上限 3 层），满层石化 1.2 秒；对石化中的敌人伤害 +25%。主动·石化凝视：石化至多 3 名敌人 3 秒（石像被打碎时爆裂，范围造成 180% 记忆伤害）","被动·蛇瞳凝视：每 3 秒叠 1 层「注视」（上限 3 层），满层石化 1.5 秒；对石化中的敌人伤害 +35%。主动·石化凝视：石化至多 4 名敌人 3.5 秒，石化中受伤 +50%，石像爆裂范围造成 230% 记忆伤害","被动·蛇瞳凝视：每 2.5 秒叠 1 层「注视」（上限 3 层），满层石化 1.8 秒；对石化中的敌人伤害 +45%。主动·石化凝视：石化至多 5 名敌人 4 秒，石化中受伤 +60%，石像爆裂范围造成 300% 记忆伤害"],"levels":[{"cost":30,"cd":22,"medusaStoneN":3,"medusaStoneSec":3,"medusaVulnPct":40,"medusaBurstPct":180,"medusaGazeSec":3.5,"medusaGazeStoneSec":1.2,"medusaVsStonePct":25},{"cost":30,"cd":20,"medusaStoneN":4,"medusaStoneSec":3.5,"medusaVulnPct":50,"medusaBurstPct":230,"medusaGazeSec":3,"medusaGazeStoneSec":1.5,"medusaVsStonePct":35},{"cost":30,"cd":18,"medusaStoneN":5,"medusaStoneSec":4,"medusaVulnPct":60,"medusaBurstPct":300,"medusaGazeSec":2.5,"medusaGazeStoneSec":1.8,"medusaVsStonePct":45}],"fate":"life"},{"id":"libai","name":"诗仙·李白","emoji":"🍶","star":5,"element":"fire","baseAtk":250,"limited":true,"skillName":"将进酒","desc":["被动·酒意：每答对 1 题累积 1 层酒意（上限 8 层）。每层使全队情感伤害 +5%、全队技能冷却速度 +2%。主动·将进酒（十步一剑）：对全场敌人造成 220% + 每层酒意 30% 的情感伤害（放完清空酒意），并定身 2.5 秒、挂 25% 易伤 8 秒；酒意达到 6 层时倍率 ×1.4，且释放后返还 25 能量；随后 6 秒机关攻击间隔 -25%、威力 +25%","被动·酒意：每答对 1 题累积 1 层酒意（上限 10 层）。每层使全队情感伤害 +6%、全队技能冷却速度 +3%。主动·将进酒（十步一剑）：对全场敌人造成 250% + 每层酒意 38% 的情感伤害（放完清空酒意），并定身 3 秒、挂 30% 易伤 8 秒；酒意达到 8 层时倍率 ×1.45 并返还 25 能量；随后 6 秒机关攻击间隔 -30%、威力 +30%","被动·酒意：每答对 1 题累积 1 层酒意（上限 12 层）。每层使全队情感伤害 +7%、全队技能冷却速度 +4%。主动·将进酒（十步一剑）：对全场敌人造成 280% + 每层酒意 45% 的情感伤害（放完清空酒意），并定身 3.5 秒、挂 35% 易伤 10 秒；酒意达到 10 层时倍率 ×1.5、返还 30 能量并立减 15 秒冷却；随后 6 秒机关攻击间隔 -35%、威力 +35%"],"levels":[{"cost":100,"cd":55,"lbBasePct":220,"lbPerWinePct":30,"lbWineMax":8,"lbFullAt":6,"lbFullMul":1.4,"lbRootSec":2.5,"lbVulnPct":25,"lbVulnDur":8,"lbManaBack":25,"lbCdCutSec":10,"lbBuffDur":6,"lbBuffSpdPct":25,"lbBuffAtkPct":25,"lbTeamPerPct":5,"lbCdPerWinePct":2,"lbExclude":1,"lbHintN":0},{"cost":100,"cd":55,"lbBasePct":250,"lbPerWinePct":38,"lbWineMax":10,"lbFullAt":8,"lbFullMul":1.45,"lbRootSec":3,"lbVulnPct":30,"lbVulnDur":8,"lbManaBack":25,"lbCdCutSec":12,"lbBuffDur":6,"lbBuffSpdPct":30,"lbBuffAtkPct":30,"lbTeamPerPct":6,"lbCdPerWinePct":3,"lbExclude":1,"lbHintN":0},{"cost":100,"cd":55,"lbBasePct":280,"lbPerWinePct":45,"lbWineMax":12,"lbFullAt":10,"lbFullMul":1.5,"lbRootSec":3.5,"lbVulnPct":35,"lbVulnDur":10,"lbManaBack":30,"lbCdCutSec":15,"lbBuffDur":6,"lbBuffSpdPct":35,"lbBuffAtkPct":35,"lbTeamPerPct":7,"lbCdPerWinePct":4,"lbExclude":2,"lbHintN":3}],"fate":"art"},{"id":"huayin","name":"偶像少女","emoji":"🎤","star":4,"element":"star","baseAtk":155,"limited":false,"skillName":"全场应援","desc":["被动·应援灯海：每答对 1 题积 1 层应援（上限 6 层）。每层使全队情感伤害 +3%、全队技能冷却速度 +1.5%。主动·全场应援：开唱 8 秒，每秒对随机 2 名敌人造成 110% 情感伤害，开唱瞬间给全场挂 12% 易伤 6 秒；期间机关威力 +22%、攻击间隔 -15%，每次答对延长领域 1 秒（最多 +5 秒）","被动·应援灯海：每答对 1 题积 1 层应援（上限 6 层）。每层使全队情感伤害 +3.5%、全队技能冷却速度 +2%。主动·全场应援：开唱 9 秒，每秒对随机 2 名敌人造成 135% 情感伤害，开唱瞬间给全场挂 14% 易伤 6 秒；期间机关威力 +26%、攻击间隔 -18%，每次答对延长领域 1 秒（最多 +5 秒）","被动·应援灯海：每答对 1 题积 1 层应援（上限 6 层）。每层使全队情感伤害 +4%、全队技能冷却速度 +2.5%。主动·全场应援：开唱 10 秒，每秒对随机 3 名敌人造成 160% 情感伤害，开唱瞬间给全场挂 16% 易伤 6 秒；期间机关威力 +30%、攻击间隔 -21%，每次答对延长领域 1 秒（最多 +5 秒）"],"levels":[{"cost":25,"cd":20,"hyTeamPerPct":3,"hyCdPerCheerPct":1.5,"hyCheerMax":6,"hyDur":8,"hyTick":1,"hyDmgPct":110,"hyN":2,"hyAtkPct":22,"hySpdPct":15,"hyVulnPct":12,"hyVulnDur":6,"hyExtendSec":1,"hyExtendMaxSec":5},{"cost":25,"cd":20,"hyTeamPerPct":3.5,"hyCdPerCheerPct":2,"hyCheerMax":6,"hyDur":9,"hyTick":1,"hyDmgPct":135,"hyN":2,"hyAtkPct":26,"hySpdPct":18,"hyVulnPct":14,"hyVulnDur":6,"hyExtendSec":1,"hyExtendMaxSec":5},{"cost":25,"cd":20,"hyTeamPerPct":4,"hyCdPerCheerPct":2.5,"hyCheerMax":6,"hyDur":10,"hyTick":1,"hyDmgPct":160,"hyN":3,"hyAtkPct":30,"hySpdPct":21,"hyVulnPct":16,"hyVulnDur":6,"hyExtendSec":1,"hyExtendMaxSec":5}],"fate":"emotion"},{"id":"starknight","name":"星骑士","emoji":"⚔️","star":3,"element":"heaven","baseAtk":90,"limited":false,"skillName":"星辉双斩","skillIcon":"⚔️","desc":["被动：我方情感伤害 +8%；主动：星辉双斩——对最前排敌人造成相当于攻击力 140% 的情感伤害并定身 1.5 秒，城墙获得 1 层屏障","被动：我方情感伤害 +10%；主动：星辉双斩——对最前排敌人造成相当于攻击力 180% 的情感伤害并定身 2 秒，城墙获得 1 层屏障","被动：我方情感伤害 +12%；主动：星辉双斩——对最前排敌人造成相当于攻击力 220% 的情感伤害并定身 2.5 秒，城墙获得 2 层屏障"],"levels":[{"cost":25,"cd":20,"manaEff":8,"sknEmotionPct":8,"sknDmgPct":140,"sknRootSec":1.5,"sknBarrier":1},{"cost":25,"cd":20,"manaEff":10,"sknEmotionPct":10,"sknDmgPct":180,"sknRootSec":2,"sknBarrier":1},{"cost":25,"cd":20,"manaEff":12,"sknEmotionPct":12,"sknDmgPct":220,"sknRootSec":2.5,"sknBarrier":2}],"fate":"life"},{"id":"magicalgirl","name":"魔法少女","emoji":"🌟","star":3,"element":"star","baseAtk":90,"limited":false,"skillName":"星辉祝福","skillIcon":"🌟","desc":["被动：我方记忆伤害 +8%；主动：星辉祝福——对全场敌人造成相当于攻击力 120% 的记忆伤害，祝福全队 5 秒内机关威力 +12%、攻击间隔 -10%","被动：我方记忆伤害 +10%；主动：星辉祝福——对全场敌人造成相当于攻击力 160% 的记忆伤害，祝福全队 6 秒内机关威力 +16%、攻击间隔 -14%","被动：我方记忆伤害 +12%；主动：星辉祝福——对全场敌人造成相当于攻击力 200% 的记忆伤害，祝福全队 7 秒内机关威力 +20%、攻击间隔 -18%"],"levels":[{"cost":20,"cd":20,"manaEff":8,"mgMemoryPct":8,"mgDmgPct":120,"mgAtkPct":12,"mgSpdPct":10,"mgDur":5},{"cost":20,"cd":20,"manaEff":10,"mgMemoryPct":10,"mgDmgPct":160,"mgAtkPct":16,"mgSpdPct":14,"mgDur":6},{"cost":20,"cd":20,"manaEff":12,"mgMemoryPct":12,"mgDmgPct":200,"mgAtkPct":20,"mgSpdPct":18,"mgDur":7}],"fate":"art"},{"id":"satan","name":"撒旦","emoji":"😈","star":4,"element":"dream","baseAtk":155,"limited":false,"skillName":"魔王黑焰","skillIcon":"😈","desc":["被动：我方记忆伤害 +10%；主动：魔王黑焰——对全场敌人造成相当于攻击力 180% 的记忆伤害，挂 25% 易伤（8 秒），黑焰灼烧 3 秒","被动：我方记忆伤害 +15%；主动：魔王黑焰——对全场敌人造成相当于攻击力 240% 的记忆伤害，挂 35% 易伤（8 秒），黑焰灼烧 4 秒","被动：我方记忆伤害 +20%；主动：魔王黑焰——对全场敌人造成相当于攻击力 300% 的记忆伤害，挂 45% 易伤（10 秒），黑焰灼烧 5 秒"],"levels":[{"cost":30,"cd":22,"manaEff":12,"satMemBuffPct":10,"satDmgPct":180,"satVulnPct":25,"satVulnDur":8,"satBurnSec":3},{"cost":30,"cd":22,"manaEff":13,"satMemBuffPct":15,"satDmgPct":240,"satVulnPct":35,"satVulnDur":8,"satBurnSec":4},{"cost":30,"cd":20,"manaEff":15,"satMemBuffPct":20,"satDmgPct":300,"satVulnPct":45,"satVulnDur":10,"satBurnSec":5}],"fate":"order"},{"id":"qinglong","name":"青龙","emoji":"🐉","star":4,"element":"nature","baseAtk":150,"limited":false,"skillName":"青龙风域","skillIcon":"🐉","desc":["被动：我方记忆伤害 +10%；主动：青龙风域——召唤风域持续 5 秒，每秒对随机敌人造成相当于攻击力 80% 的记忆伤害，并使其减速 25%","被动：我方记忆伤害 +15%；主动：青龙风域——召唤风域持续 6 秒，每秒对随机敌人造成相当于攻击力 105% 的记忆伤害，并使其减速 30%","被动：我方记忆伤害 +20%；主动：青龙风域——召唤风域持续 7 秒，每秒对随机敌人造成相当于攻击力 130% 的记忆伤害，并使其减速 35%"],"levels":[{"cost":30,"cd":22,"manaEff":12,"qlMemBuffPct":10,"qlDmgPct":80,"qlSlowPct":25,"qlDur":5},{"cost":30,"cd":22,"manaEff":13,"qlMemBuffPct":15,"qlDmgPct":105,"qlSlowPct":30,"qlDur":6},{"cost":30,"cd":20,"manaEff":15,"qlMemBuffPct":20,"qlDmgPct":130,"qlSlowPct":35,"qlDur":7}],"fate":"order"},{"id":"cybergirl","name":"赛博少女","emoji":"🤖","star":3,"element":"mech","baseAtk":90,"limited":false,"skillName":"赛博脉冲","skillIcon":"📡","desc":["被动：我方记忆伤害 +6%；主动：赛博脉冲——发射 3 枚数据弹随机打击敌人，每枚造成相当于攻击力 120% 的记忆伤害，并使其受伤 +12%（5 秒）","被动：我方记忆伤害 +9%；主动：赛博脉冲——发射 3 枚数据弹随机打击敌人，每枚造成相当于攻击力 150% 的记忆伤害，并使其受伤 +16%（5 秒）","被动：我方记忆伤害 +12%；主动：赛博脉冲——发射 3 枚数据弹随机打击敌人，每枚造成相当于攻击力 180% 的记忆伤害，并使其受伤 +20%（6 秒）"],"levels":[{"cost":22,"cd":20,"manaEff":8,"cyMemBuffPct":6,"cyDmgPct":120,"cyVulnPct":12,"cyVulnDur":5},{"cost":22,"cd":20,"manaEff":9,"cyMemBuffPct":9,"cyDmgPct":150,"cyVulnPct":16,"cyVulnDur":5},{"cost":22,"cd":18,"manaEff":10,"cyMemBuffPct":12,"cyDmgPct":180,"cyVulnPct":20,"cyVulnDur":6}],"fate":"logic"},{"id":"haiwang","name":"海望","emoji":"🧜","star":3,"element":"water","baseAtk":85,"limited":false,"skillName":"海之祝福","skillIcon":"🌊","desc":["被动：我方情感伤害 +6%；主动：海之祝福——全队攻击 +10% 并修复 8% 生命，持续 6 秒","被动：我方情感伤害 +9%；主动：海之祝福——全队攻击 +15% 并修复 10% 生命，持续 7 秒","被动：我方情感伤害 +12%；主动：海之祝福——全队攻击 +20% 并修复 12% 生命，持续 8 秒"],"levels":[{"cost":25,"cd":22,"manaEff":8,"hwEmotionPct":6,"hwAtkPct":10,"hwHealPct":8,"hwDur":6},{"cost":25,"cd":22,"manaEff":9,"hwEmotionPct":9,"hwAtkPct":15,"hwHealPct":10,"hwDur":7},{"cost":25,"cd":20,"manaEff":10,"hwEmotionPct":12,"hwAtkPct":20,"hwHealPct":12,"hwDur":8}],"fate":"life"},{"id":"chixiao","name":"赤霄","emoji":"👹","star":4,"element":"fire","baseAtk":150,"limited":false,"skillName":"焰刃重斩","skillIcon":"⚔️","desc":["被动：我方理性伤害 +10%；主动：焰刃重斩——突进斩向前排敌人，造成相当于攻击力 200% 的理性伤害，破甲使其受伤 +25%（6 秒），并定身 1.2 秒","被动：我方理性伤害 +15%；主动：焰刃重斩——突进斩向前排敌人，造成相当于攻击力 250% 的理性伤害，破甲使其受伤 +30%（7 秒），并定身 1.5 秒","被动：我方理性伤害 +20%；主动：焰刃重斩——突进斩向前排敌人，造成相当于攻击力 300% 的理性伤害，破甲使其受伤 +35%（8 秒），并定身 1.8 秒"],"levels":[{"cost":30,"cd":22,"manaEff":12,"cxReasonPct":10,"cxDmgPct":200,"cxArmorPct":25,"cxArmorDur":6,"cxRootSec":1.2},{"cost":30,"cd":22,"manaEff":13,"cxReasonPct":15,"cxDmgPct":250,"cxArmorPct":30,"cxArmorDur":7,"cxRootSec":1.5},{"cost":30,"cd":20,"manaEff":15,"cxReasonPct":20,"cxDmgPct":300,"cxArmorPct":35,"cxArmorDur":8,"cxRootSec":1.8}],"fate":"will"},{"id":"alice","name":"爱丽丝","emoji":"🕰️","star":4,"element":"dream","baseAtk":145,"limited":false,"skillName":"时滞领域","skillIcon":"⏳","desc":["被动：我方理性伤害 +10%；主动：时滞领域——使全场敌人受到相当于攻击力 150% 的理性伤害，减速 20%（6 秒）并定身 1 秒","被动：我方理性伤害 +15%；主动：时滞领域——使全场敌人受到相当于攻击力 190% 的理性伤害，减速 25%（7 秒）并定身 1.3 秒","被动：我方理性伤害 +20%；主动：时滞领域——使全场敌人受到相当于攻击力 230% 的理性伤害，减速 30%（8 秒）并定身 1.6 秒"],"levels":[{"cost":30,"cd":24,"manaEff":12,"alReasonPct":10,"alDmgPct":150,"alSlowPct":20,"alSlowDur":6,"alRootSec":1},{"cost":30,"cd":24,"manaEff":13,"alReasonPct":15,"alDmgPct":190,"alSlowPct":25,"alSlowDur":7,"alRootSec":1.3},{"cost":30,"cd":22,"manaEff":15,"alReasonPct":20,"alDmgPct":230,"alSlowPct":30,"alSlowDur":8,"alRootSec":1.6}],"fate":"logic"},{"id":"kyogenshi","name":"狂言师","emoji":"🎭","star":3,"element":"dream","baseAtk":85,"limited":false,"skillName":"咒言蛊惑","skillIcon":"🗣️","desc":["被动：我方情感伤害 +6%；主动：咒言蛊惑——对全场敌人造成相当于攻击力 110% 的情感伤害，并使其受伤 +10%（6 秒）","被动：我方情感伤害 +9%；主动：咒言蛊惑——对全场敌人造成相当于攻击力 140% 的情感伤害，并使其受伤 +14%（6 秒）","被动：我方情感伤害 +12%；主动：咒言蛊惑——对全场敌人造成相当于攻击力 170% 的情感伤害，并使其受伤 +18%（7 秒）"],"levels":[{"cost":22,"cd":20,"manaEff":8,"kyEmotionPct":6,"kyDmgPct":110,"kyVulnPct":10,"kyVulnDur":6},{"cost":22,"cd":20,"manaEff":9,"kyEmotionPct":9,"kyDmgPct":140,"kyVulnPct":14,"kyVulnDur":6},{"cost":22,"cd":18,"manaEff":10,"kyEmotionPct":12,"kyDmgPct":170,"kyVulnPct":18,"kyVulnDur":7}],"fate":"art"},{"id":"binder","name":"束缚者","emoji":"🦇","star":3,"element":"dream","baseAtk":85,"limited":false,"skillName":"提线束缚","skillIcon":"🧵","desc":["被动：我方记忆伤害 +6%；主动：提线束缚——丝线捆向前排敌人，造成相当于攻击力 130% 的记忆伤害，定身 1.2 秒并减速 20%（5 秒）","被动：我方记忆伤害 +9%；主动：提线束缚——丝线捆向前排敌人，造成相当于攻击力 160% 的记忆伤害，定身 1.5 秒并减速 25%（5 秒）","被动：我方记忆伤害 +12%；主动：提线束缚——丝线捆向前排敌人，造成相当于攻击力 190% 的记忆伤害，定身 1.8 秒并减速 30%（6 秒）"],"levels":[{"cost":25,"cd":20,"manaEff":8,"bdMemBuffPct":6,"bdDmgPct":130,"bdRootSec":1.2,"bdSlowPct":20,"bdSlowDur":5},{"cost":25,"cd":20,"manaEff":9,"bdMemBuffPct":9,"bdDmgPct":160,"bdRootSec":1.5,"bdSlowPct":25,"bdSlowDur":5},{"cost":25,"cd":18,"manaEff":10,"bdMemBuffPct":12,"bdDmgPct":190,"bdRootSec":1.8,"bdSlowPct":30,"bdSlowDur":6}],"fate":"space"},{"id":"ruibao","name":"瑞宝","emoji":"🐈‍⬛","star":3,"element":"dream","baseAtk":80,"limited":false,"skillName":"黑猫守护","skillIcon":"🐾","desc":["被动：我方记忆伤害 +6%；主动：黑猫守护——全队攻击 +8%，并回复 1 点心力，增益持续 6 秒","被动：我方记忆伤害 +9%；主动：黑猫守护——全队攻击 +12%，并回复 1 点心力，增益持续 7 秒","被动：我方记忆伤害 +12%；主动：黑猫守护——全队攻击 +16%，并回复 2 点心力，增益持续 8 秒"],"levels":[{"cost":20,"cd":18,"manaEff":8,"rbMemBuffPct":6,"rbAtkPct":8,"rbHearts":1,"rbDur":6},{"cost":20,"cd":18,"manaEff":9,"rbMemBuffPct":9,"rbAtkPct":12,"rbHearts":1,"rbDur":7},{"cost":20,"cd":16,"manaEff":10,"rbMemBuffPct":12,"rbAtkPct":16,"rbHearts":2,"rbDur":8}],"fate":"life"},{"id":"longjun","name":"圣龙君","emoji":"🐉","star":5,"element":"heaven","baseAtk":200,"limited":false,"skillName":"圣光龙冕","skillIcon":"👑","desc":["被动：我方记忆伤害 +10%；主动：圣光龙冕——金龙圣光笼罩全场，造成相当于攻击力 220% 的记忆伤害，城墙获得 2 层屏障，全队攻击 +25%，增益持续 8 秒","被动：我方记忆伤害 +15%；主动：圣光龙冕——金龙圣光笼罩全场，造成相当于攻击力 280% 的记忆伤害，城墙获得 3 层屏障，全队攻击 +32%，增益持续 10 秒","被动：我方记忆伤害 +20%；主动：圣光龙冕——金龙圣光笼罩全场，造成相当于攻击力 340% 的记忆伤害，城墙获得 4 层屏障，全队攻击 +40%，增益持续 12 秒"],"levels":[{"cost":40,"cd":30,"manaEff":15,"sljMemBuffPct":10,"sljDmgPct":220,"sljBarrier":2,"sljAtkPct":25,"sljDur":8},{"cost":40,"cd":28,"manaEff":16,"sljMemBuffPct":15,"sljDmgPct":280,"sljBarrier":3,"sljAtkPct":32,"sljDur":10},{"cost":40,"cd":26,"manaEff":18,"sljMemBuffPct":20,"sljDmgPct":340,"sljBarrier":4,"sljAtkPct":40,"sljDur":12}],"fate":"order"},{"id":"jiutail","name":"樱花九尾","emoji":"🦊","star":4,"element":"nature","baseAtk":150,"limited":false,"skillName":"狐魅樱吹雪","skillIcon":"🦊","desc":["被动：我方情感伤害 +10%；主动：狐魅樱吹雪——折扇散开狐火魅惑最强敌人，定身 3 秒并挂 20% 易伤（8 秒），造成相当于攻击力 120% 的情感伤害","被动：我方情感伤害 +15%；主动：狐魅樱吹雪——折扇散开狐火魅惑最强敌人，定身 4 秒并挂 28% 易伤（8 秒），造成相当于攻击力 160% 的情感伤害","被动：我方情感伤害 +20%；主动：狐魅樱吹雪——折扇散开狐火魅惑最强敌人，定身 5 秒并挂 36% 易伤（10 秒），造成相当于攻击力 200% 的情感伤害"],"levels":[{"cost":30,"cd":24,"manaEff":12,"jyEmotionPct":10,"jyDmgPct":120,"jyRootSec":3,"jyVulnPct":20,"jyVulnDur":8},{"cost":30,"cd":22,"manaEff":13,"jyEmotionPct":15,"jyDmgPct":160,"jyRootSec":4,"jyVulnPct":28,"jyVulnDur":8},{"cost":30,"cd":20,"manaEff":15,"jyEmotionPct":20,"jyDmgPct":200,"jyRootSec":5,"jyVulnPct":36,"jyVulnDur":10}],"fate":"emotion"},{"id":"leiming","name":"雷鸣骑士","emoji":"⚔️","star":4,"element":"mech","baseAtk":155,"limited":false,"skillName":"奔雷贯枪","skillIcon":"⚡","desc":["被动：我方理性伤害 +10%；主动：奔雷贯枪——长枪引雷狙击最强敌人，造成相当于攻击力 180% 的理性伤害并眩晕 2 秒，雷电溅射周围敌人","被动：我方理性伤害 +15%；主动：奔雷贯枪——长枪引雷狙击最强敌人，造成相当于攻击力 230% 的理性伤害并眩晕 2.5 秒，雷电溅射周围敌人","被动：我方理性伤害 +20%；主动：奔雷贯枪——长枪引雷狙击最强敌人，造成相当于攻击力 280% 的理性伤害并眩晕 3 秒，雷电溅射周围敌人"],"levels":[{"cost":30,"cd":22,"manaEff":12,"lmReasonPct":10,"lmDmgPct":180,"lmStunSec":2},{"cost":30,"cd":20,"manaEff":13,"lmReasonPct":15,"lmDmgPct":230,"lmStunSec":2.5},{"cost":30,"cd":18,"manaEff":15,"lmReasonPct":20,"lmDmgPct":280,"lmStunSec":3}],"fate":"order"},{"id":"canglong","name":"苍龙君","emoji":"🐲","star":5,"element":"star","baseAtk":200,"limited":false,"skillName":"苍龙观星","skillIcon":"🌌","desc":["被动：我方理性伤害 +10%；主动：苍龙观星——星轨笼罩全场，造成相当于攻击力 220% 的理性伤害，全队攻击 +25%，增益持续 8 秒","被动：我方理性伤害 +15%；主动：苍龙观星——星轨笼罩全场，造成相当于攻击力 280% 的理性伤害，全队攻击 +32%，增益持续 10 秒","被动：我方理性伤害 +20%；主动：苍龙观星——星轨笼罩全场，造成相当于攻击力 340% 的理性伤害，全队攻击 +40%，增益持续 12 秒"],"levels":[{"cost":40,"cd":30,"manaEff":15,"clReasonPct":10,"clDmgPct":220,"clAtkPct":25,"clDur":8},{"cost":40,"cd":28,"manaEff":16,"clReasonPct":15,"clDmgPct":280,"clAtkPct":32,"clDur":10},{"cost":40,"cd":26,"manaEff":18,"clReasonPct":20,"clDmgPct":340,"clAtkPct":40,"clDur":12}],"fate":"order"},{"id":"weixiu","name":"维修学徒","emoji":"🔧","star":3,"element":"mech","baseAtk":85,"limited":false,"skillName":"巧手检修","skillIcon":"🛠️","desc":["被动：我方理性伤害 +8%；主动：巧手检修——立即修复所有塔 20% 耐久","被动：我方理性伤害 +12%；主动：巧手检修——立即修复所有塔 25% 耐久","被动：我方理性伤害 +16%；主动：巧手检修——立即修复所有塔 30% 耐久"],"levels":[{"cost":25,"cd":22,"wxReasonPct":8,"xbRepairPct":20},{"cost":25,"cd":22,"wxReasonPct":12,"xbRepairPct":25},{"cost":25,"cd":22,"wxReasonPct":16,"xbRepairPct":30}],"fate":"order"},{"id":"cuifeng","name":"翠风游侠","emoji":"🏹","star":3,"element":"nature","baseAtk":90,"limited":false,"skillName":"翠风穿林","skillIcon":"🍃","desc":["被动：我方情感伤害 +8%；主动：翠风穿林——对前 3 名敌人造成相当于攻击力 130% 的情感伤害","被动：我方情感伤害 +12%；主动：翠风穿林——对前 3 名敌人造成相当于攻击力 160% 的情感伤害","被动：我方情感伤害 +16%；主动：翠风穿林——对前 3 名敌人造成相当于攻击力 190% 的情感伤害"],"levels":[{"cost":25,"cd":20,"cfEmotionPct":8,"volleyDmg":130},{"cost":25,"cd":20,"cfEmotionPct":12,"volleyDmg":160},{"cost":25,"cd":20,"cfEmotionPct":16,"volleyDmg":190}],"fate":"life"},{"id":"zhiyu","name":"治愈师","emoji":"💗","star":3,"element":"nature","baseAtk":80,"limited":false,"skillName":"圣光愈疗","skillIcon":"✨","desc":["被动：我方记忆伤害 +8%；主动：圣光愈疗——全队攻击 +10%，回复 1 点心力，增益持续 6 秒","被动：我方记忆伤害 +12%；主动：圣光愈疗——全队攻击 +14%，回复 1 点心力，增益持续 7 秒","被动：我方记忆伤害 +16%；主动：圣光愈疗——全队攻击 +18%，回复 2 点心力，增益持续 8 秒"],"levels":[{"cost":30,"cd":22,"zyMemBuffPct":8,"rbAtkPct":10,"rbHearts":1,"rbDur":6},{"cost":30,"cd":22,"zyMemBuffPct":12,"rbAtkPct":14,"rbHearts":1,"rbDur":7},{"cost":30,"cd":22,"zyMemBuffPct":16,"rbAtkPct":18,"rbHearts":2,"rbDur":8}],"fate":"life"}];
const HERO_MAP = Object.fromEntries(HEROES.map(h=>[h.id,h]));

/* ---------- 角色背景故事 & 语音集（文字版） ---------- */
const HERO_STORY = {
 "detective": "侦探，秩序属性、理性命运的守城英雄，凭技能「洞察全局」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "archer": "神射手，天穹属性、生命命运的守城英雄，凭技能「一箭穿云」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "alchemist": "炼金师，火炎属性、秩序命运的守城英雄，凭技能「淘金热浪」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "missionary": "牧师，天穹属性、情感命运的守城英雄，凭技能「起死回生」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "king": "国王，秩序属性、空间命运的守城英雄，凭技能「挥金如土」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "mermaid": "来自深海的美人鱼歌者，歌声能掀起浪潮。她记得每一条洄游的水路，也记得城墙被潮水围困时众人的坚守。冰与水在她掌心听候号令，退敌与守护皆是她的本分。",
 "unicorn": "独角兽，自然属性、情感命运的守城英雄，凭技能「虹彩祝福」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "dragon": "从熔岩深处苏醒的远古魔龙，喷吐的烈焰足以焚毁一整波敌潮。它性情孤傲，不轻易与人亲近，却认可城墙前并肩死战的人。记忆中的灼痕是它最锋利的武器。",
 "bomber": "轰炸狂，火炎属性、秩序命运的守城英雄，凭技能「狂轰乱炸」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "magician": "魔术师，梦魇属性、情感命运的守城英雄，凭技能「惊喜魔术」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "poseidon": "执掌四海的海神，三叉戟一挥便卷起冲天海龙卷。他在浪尖巡视疆域，最恨来犯之敌惊扰海域。答对每一道题，都能让他的力量更快重回战场。",
 "mecha": "合金机甲，机械属性、秩序命运的守城英雄，凭技能「全弹发射」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "dracula": "在长夜中独居的血族伯爵，越近濒死越显凌厉。他以血为誓，与队伍共守边境；血色的拥抱既吞噬敌人，也燃尽自身的迟疑。变幻之力让他在战阵间来去自如。",
 "fairy": "小仙子，自然属性、情感命运的守城英雄，凭技能「仙灵风」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "windwhisperer": "穿行于林梢与山脊的风语者，能听见风送来的军情。她的呼啸为队伍吹响反攻的号角，被击退的敌人在狂风里无处落脚。自然与空间的力量随风向流转。",
 "cowboy": "西部荒原上来的神枪手，拔枪快如闪电。他守着自己的规矩，也替队伍守住城墙；逼近的敌人在他枪口下无一走脱。机械与秩序的力量，凝于他扣动扳机的一瞬。",
 "meteor": "自天穹陨落的流星，拖着光尾砸向敌阵。它带来的不只是天火，还有战场上转瞬即逝的迅捷。生命之力护佑着它反复坠向最需要火力的位置。",
 "navigator": "航海士，水冰属性、空间命运的守城英雄，凭技能「乘风破浪」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "scorching": "炽热，火炎属性、生命命运的守城英雄，凭技能「萤火微光」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "inquisitor": "审判官，梦魇属性、秩序命运的守城英雄，凭技能「有罪判决」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "raphael": "栖身光辉神祠的天使，以温柔的圣光庇佑城墙。她的屏障既挡下伤害，也让同伴的攻势更凌厉；情感之力在她掌心暖如晨曦。",
 "wan": "戴着笑脸假面的戏命师，把整场守城当作一场盛大的狂欢。彩带与炮弹是他的台词，金币是他的底气；他执场时，答题失误也无损队伍的财货。艺术即他的战场。",
 "genie": "神灯，梦魇属性、空间命运的守城英雄，凭技能「灯神祈愿」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhezhi": "山寺桃花随她的指尖盛开，落瓣既是诗行也是武器。她护着队内情感充沛的同伴，花瓣能代付机关的开销。自然与艺术在她手中化作一场漫山花开。",
 "heiran": "墨染，自然属性、艺术命运的守城英雄，凭技能「墨竹点染」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "mystic": "秘术师，星辰属性、逻辑命运的守城英雄，凭技能「星辰秘法」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "suiren": "钻木取火的先民后人，掌中的余烬从未熄灭。他把火种一代代传下去，也把每一次记忆伤害汇成新的火苗。生命之力让余烬生生不息。",
 "xuenv": "寒冰国度的女皇，抬手便封出一口冰棺。她偏爱冻结与定身，在冰面上从容调度战局。生命之力让寒意始终围绕她流转。",
 "diangong": "电工，机械属性、逻辑命运的守城英雄，凭技能「并联回路」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhupaoshi": "铸炮师，机械属性、秩序命运的守城英雄，凭技能「弹道解算」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "guanxing": "观星学徒，星辰属性、逻辑命运的守城英雄，凭技能「星轨偏移」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "shenghen": "背负圣痕的骑士，以城墙屏障为盾。屏障越厚，他的攻势越烈；圣痕解放时，消耗的护佑会化作击退全场的锋芒。秩序之力是他的信条。",
 "swordsman": "隐居月下的居合剑士，剑意随答题的准头层层凝练。出鞘一瞬，斩尽全场；每斩杀一人，剑意便再快一分。意志支撑他出刀不回头。",
 "shopkeeper": "小掌柜，秩序属性、空间命运的守城英雄，凭技能「金算盘·铜钱雨」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "falconer": "驭鹰人，天穹属性、生命命运的守城英雄，凭技能「鹰击长空」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "archimedes": "以支点撬动世界的数学家，理性是他唯一的武器。每答对一题便垒起一层支点，待足够坚实，便颠覆全场战局。他相信算得清的战场，就守得住。",
 "fengine": "差分机，机械属性、逻辑命运的守城英雄，凭技能「差分驱动」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "qin": "抱琴而立的旧日回响，琴弦里封存着往昔战事的记忆。她回放战场的记忆，让敌人再受一次旧创。记忆之力在她弦上反复回响。",
 "shiyiren": "拾遗人，梦魇属性、记忆命运的守城英雄，凭技能「旧物打捞」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "bell": "北境铃音摇彻寒夜，霜铃一响，敌人便被禁锢在原地。她的铃声既是号令，也是冰原上最清冷的艺术。",
 "ecko": "圣墟之间祈颂的歌者，芳息所至，全队火力愈盛。她以古老的颂辞为塔台加持，艺术与星辰在墟土上共鸣。",
 "bamboo": "立在楼头的青竹，筹策之间算尽战局。她的箭出范围更广，出手亦愈疾。逻辑如竹节，节节分明。",
 "ash": "灰烬，火炎属性、生命命运的守城英雄，凭技能「薪火承续」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "pile": "筑桩师，秩序属性、秩序命运的守城英雄，凭技能「岩基构筑」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "ranger": "暗夜游侠，梦魇属性、生命命运的守城英雄，凭技能「幽影淬矢」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "bellona": "贝洛娜，秩序属性、意志命运的守城英雄，凭技能「振鼓齐鸣」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "bulwark": "坚垒，秩序属性、秩序命运的守城英雄，凭技能「狮吼轰击」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "liangtian": "量天，星辰属性、生命命运的守城英雄，凭技能「棱晶寒矢」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "relic": "遗迹巡矢，星辰属性、生命命运的守城英雄，凭技能「巡礼破魔矢」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "luban": "匠师之祖鲁班，随身机关百件、榫卯随身。他每答对一题便攒下一层匠意，城墙的塔台在他手中升格、变形。机械与秩序，是他造物的根本。",
 "lumiere": "掌着胶片与影戏的记录者，把队伍最凌厉的一击留在帧里重演。他记下八秒内的高光，待时机成熟便原样回放，威力随帧数倍增。艺术与星辰是他的光影。",
 "palasha": "身披白纱、伴白骨龙骸的芭蕾舞者，心越破碎，攻势越炽烈。她自碎心脉为全队燃尽火力，哪怕只剩最后一心，也愿为守城起舞。生命之力在碎裂中绽放。",
 "michael": "天军统帅米迦勒，盾出则城墙如铜墙铁壁。圣盾在身时伤害减半，碎裂瞬间反震全场；满血的城墙在他麾下坚不可摧。秩序与天穹之力，皆随他的盾落定。",
 "hypatia": "钻研圆锥曲线的学者，在战场留下一个个焦点，连线扫过之处皆成她的领地。理性推演让她的弹道精准而凌厉。",
 "nightwake": "彻夜不眠的守夜人，困意是她的武器。她一层层叠上睡意，待敌人沉沉睡去，再送出致命一击；醒后留下的创伤，久久难愈。梦魇与生命之力缠在她的夜色里。",
 "hengji": "执掌玉衡的观星者，能预先看见接下来的题目与战局。她的星度越高，预判越准；易伤先挂在敌人身上，队伍出手便占得先机。逻辑如星轨，环环相扣。",
 "dagululu": "深海中来的封印使，以身封镇强敌。她离开水域时生命受损，却以深海之力把敌人拖离战场；归来时，已损失的生命会化作反噬一击。空间与水冰随她沉潜。",
 "xingdou": "执掌北斗星斗的射手，注死之箭经她之手伤害转化分明。她标记敌人，星层叠满便引爆全场；逻辑与星辰在她箭上排成北斗。",
 "qingdeng": "提着青灯巡夜的夫人，灯火所照，游魂与敌寇皆被慑退。她的灯影引魂，恐惧随火光蔓延开来。梦魇与艺术，凝在一盏青灯里。",
 "feixian": "断弦成歌的乐者，琴弦每添一根，她的共鸣便强一分。断弦一瞬，全场情感伤害随共鸣炸开。星辰与艺术，缠在将断未断的弦上。",
 "baihe": "白鹤振翅，长唳穿林。她的羽层飘落，闪避随之攀升；一道鹤影掠过战场，来去如风。自然与艺术在她翅上舒展。",
 "zuchongzhi": "祖冲之，机械属性、理性命运的守城英雄，凭技能「割圆」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "shuangsheng": "双声，星辰属性、艺术命运的守城英雄，凭技能「回声」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "jiepai": "节拍，星辰属性、艺术命运的守城英雄，凭技能「踩点」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "layi": "蜡翼，火炎属性、艺术命运的守城英雄，凭技能「近日」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "tiexiu": "铁锈少女，机械属性、秩序命运的守城英雄，凭技能「锈雨」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "caomengshi": "操梦师，梦魇属性、记忆命运的守城英雄，凭技能「造梦」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "icarus": "伊卡洛斯，天穹属性、生命命运的守城英雄，凭技能「光爆」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "pascal": "帕斯卡，机械属性、理性命运的守城英雄，凭技能「压强」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "turing": "图灵，机械属性、理性命运的守城英雄，凭技能「停机问题」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "tuoyinjia": "拓印家，梦魇属性、记忆命运的守城英雄，凭技能「覆印」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "yaolishi": "药理师，自然属性、变幻命运的守城英雄，凭技能「猛药」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "galileo": "伽利略，天穹属性、理性命运的守城英雄，凭技能「落体」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhushike": "逐时客，星辰属性、空间命运的守城英雄，凭技能「抢时」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "mo": "默，梦魇属性、艺术命运的守城英雄，凭技能「噤声」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "muheng": "木蘅，自然属性、生命命运的守城英雄，凭技能「成材」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "chuipaoren": "吹泡人，机械属性、生命命运的守城英雄，凭技能「泡泡罩」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "jianyingren": "剪影人，梦魇属性、空间命运的守城英雄，凭技能「召影」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "kezishi": "刻字师，秩序属性、艺术命运的守城英雄，凭技能「刻铭」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "moyaoshi": "魔药师，梦魇属性、变幻命运的守城英雄，凭技能「毒瓶」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "penjingshi": "盆景师，自然属性、生命命运的守城英雄，凭技能「种树」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "tingzhuzhe": "停驻者，秩序属性、空间命运的守城英雄，凭技能「红绿灯」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "xiaocaifeng": "小裁缝，秩序属性、生命命运的守城英雄，凭技能「拆甲」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "xiubujiang": "修补匠，机械属性、秩序命运的守城英雄，凭技能「急修」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "huoqishi": "火漆师，秩序属性、艺术命运的守城英雄，凭技能「盖章」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhongbiaojiang": "钟表匠，机械属性、记忆命运的守城英雄，凭技能「上弦」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "lingpaoyuan": "领跑员，秩序属性、意志命运的守城英雄，凭技能「冲刺」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhushenjiang": "铸神匠，机械属性、秩序命运的守城英雄，凭技能「熔炉爆发」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "dengyuzhe": "灯语者，梦魇属性、艺术命运的守城英雄，凭技能「掌灯」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "biluzhe": "笔录者，秩序属性、记忆命运的守城英雄，凭技能「翻页」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "medusa": "美杜莎，梦魇属性、生命命运的守城英雄，凭技能「石化凝视」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "libai": "酒剑双绝的诗仙，酒意一层层上涌，全队攻势与冷却随之水涨船高。他十步一剑，定身全场；醉到酣处，倍率翻倍、能量返还。火炎与艺术，都在他的酒壶里。",
 "huayin": "偶像少女，星辰属性、情感命运的守城英雄，凭技能「全场应援」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "starknight": "星骑士，天穹属性、生命命运的守城英雄，凭技能「星辉双斩」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "magicalgirl": "魔法少女，星辰属性、艺术命运的守城英雄，凭技能「星辉祝福」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "satan": "撒旦，梦魇属性、秩序命运的守城英雄，凭技能「魔王黑焰」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "qinglong": "青龙，自然属性、秩序命运的守城英雄，凭技能「青龙风域」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "cybergirl": "赛博少女，机械属性、逻辑命运的守城英雄，凭技能「赛博脉冲」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "haiwang": "海望，水冰属性、生命命运的守城英雄，凭技能「海之祝福」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "chixiao": "赤霄，火炎属性、意志命运的守城英雄，凭技能「焰刃重斩」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "alice": "爱丽丝，梦魇属性、逻辑命运的守城英雄，凭技能「时滞领域」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "kyogenshi": "狂言师，梦魇属性、艺术命运的守城英雄，凭技能「咒言蛊惑」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "binder": "束缚者，梦魇属性、空间命运的守城英雄，凭技能「提线束缚」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "ruibao": "瑞宝，梦魇属性、生命命运的守城英雄，凭技能「黑猫守护」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "longjun": "承圣光之冕的圣龙君，金龙垂光护佑全场。龙冕之下，全队攻击大涨，城墙屏障层叠；记忆伤害随圣光一同洒落。天穹与秩序，是他的龙威所在。",
 "jiutail": "樱花九尾，自然属性、情感命运的守城英雄，凭技能「狐魅樱吹雪」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "leiming": "雷鸣骑士，机械属性、秩序命运的守城英雄，凭技能「奔雷贯枪」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "canglong": "观星苍龙，盘桓星轨之间。他以星轨笼罩全场，理性伤害与全队攻击一并抬升；观星之眼，从不错过来敌。星辰与秩序，在他鳞上流转。",
 "weixiu": "维修学徒，机械属性、秩序命运的守城英雄，凭技能「巧手检修」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "cuifeng": "翠风游侠，自然属性、生命命运的守城英雄，凭技能「翠风穿林」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。",
 "zhiyu": "治愈师，自然属性、生命命运的守城英雄，凭技能「圣光愈疗」随队伍镇守边境，遇事沉稳，是队伍里可靠的一员。"
};
const HERO_VOICE = {
 "detective": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「洞察全局」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "archer": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「一箭穿云」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "alchemist": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「淘金热浪」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "missionary": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「起死回生」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "king": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「挥金如土」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "mermaid": {
  "intro": [
   "潮水会为我让路，也会替我拦住敌人。",
   "浪花，随我同去。"
  ],
  "normal": [
   "听，水声近了。",
   "别再靠近城墙。"
  ],
  "skill": [
   "浪潮狂涌，卷退来敌！",
   "水流听令，掀起屏障。"
  ],
  "ult": [
   "冻结吧——浪潮将你推回起点！",
   "海水倾巢，冻结七秒！"
  ],
  "win": [
   "潮水退去，边境无恙。",
   "回去吧，大海还在等我。"
  ],
  "touch": [
   "你好呀，守城的伙伴。",
   "别怕，水流会护着你。"
  ]
 },
 "unicorn": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「虹彩祝福」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "dragon": {
  "intro": [
   "聒噪的小虫，也敢靠近我的领地？",
   "烈焰已经备好。"
  ],
  "normal": [
   "烧尽。",
   "吐息。"
  ],
  "skill": [
   "爆炎狂噬，吞噬一切！",
   "火海铺开。"
  ],
  "ult": [
   "吞掉所有杂兵——剩下的，受死！",
   "烈焰吞没全场！"
  ],
  "win": [
   "哼，蝼蚁散去。",
   "沉睡之前，总算清净了。"
  ],
  "touch": [
   "别吵醒我，除非有值得烧的敌人。",
   "你的气息，我记下了。"
  ]
 },
 "bomber": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「狂轰乱炸」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "magician": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「惊喜魔术」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "poseidon": {
  "intro": [
   "吾乃波塞冬，大海之主。",
   "风暴已在海面集结。"
  ],
  "normal": [
   "三叉戟，出击。",
   "海水听命。"
  ],
  "skill": [
   "海龙卷，席卷全场！",
   "海神之怒。"
  ],
  "ult": [
   "冻结八秒，海龙卷吞噬一切！",
   "翻江倒海，来敌尽退！"
  ],
  "win": [
   "海域重归平静。",
   "退下吧，潮水已守住边界。"
  ],
  "touch": [
   "陆地的伙伴，不必拘谨。",
   "海浪会记住你的名字。"
  ]
 },
 "mecha": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「全弹发射」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "dracula": {
  "intro": [
   "长夜漫漫，正好一战。",
   "你的心跳，我听得一清二楚。"
  ],
  "normal": [
   "血，不流血。",
   "退。"
  ],
  "skill": [
   "血之拥抱，奉上！",
   "汲取生命力。"
  ],
  "ult": [
   "把生命交出来——范围血蚀！",
   "愈是绝境，我的血越滚烫。"
  ],
  "win": [
   "长夜将尽，尚可一眠。",
   "倒下的，都是不识相之人。"
  ],
  "touch": [
   "别怕，我不吸你的血。",
   "长夜里，有个伴也好。"
  ]
 },
 "fairy": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「仙灵风」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "windwhisperer": {
  "intro": [
   "风来了，敌人也跟着来了。",
   "听，风在报信。"
  ],
  "normal": [
   "风，推一把。",
   "散。"
  ],
  "skill": [
   "风过之处，寸草不生！",
   "狂风呼啸。"
  ],
  "ult": [
   "全场狂风，把他们逼回起点！",
   "风卷残云，全数击退！"
  ],
  "win": [
   "风停了，边境守住了。",
   "随风归去，下一战再见。"
  ],
  "touch": [
   "风声说，你是个好人。"
  ]
 },
 "cowboy": {
  "intro": [
   "枪已上膛，谁先来？",
   "规矩很简单——守好这道墙。"
  ],
  "normal": [
   "命中。",
   "收枪。"
  ],
  "skill": [
   "枪决，攒力待发！",
   "枪口，对准最强的那个。"
  ],
  "ult": [
   "射杀生命值最高的敌人！小怪一律撂倒！",
   "一枪定胜负。"
  ],
  "win": [
   "收工，回荒原喝杯酒。",
   "城墙还在，就不算输。"
  ],
  "touch": [
   "别碰我的枪，朋友。",
   "你的赏金，我记下了。"
  ]
 },
 "meteor": {
  "intro": [
   "流星已进入轨道。",
   "看，天上又落下来一颗。"
  ],
  "normal": [
   "坠落。",
   "火光。"
  ],
  "skill": [
   "天空陨落，十星连坠！",
   "流星锁定目标。"
  ],
  "ult": [
   "大范围流星火雨！",
   "循着轨迹，砸向全场！"
  ],
  "win": [
   "余烬散尽，边境无恙。",
   "下次划过，记得抬头看。"
  ],
  "touch": [
   "我不烫，放心碰。"
  ]
 },
 "navigator": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「乘风破浪」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "scorching": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「萤火微光」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "inquisitor": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「有罪判决」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "raphael": {
  "intro": [
   "愿光辉护佑这道城墙。",
   "神祠的门，为守城者敞开。"
  ],
  "normal": [
   "圣光，护体。",
   "赐福降临。"
  ],
  "skill": [
   "光辉神祠，屏障加持！",
   "光赐束束。"
  ],
  "ult": [
   "光圈展开，定身全场！全队冷却加速！",
   "光辉笼罩，敌寇止步！"
  ],
  "win": [
   "圣光未曾熄灭，边境便安。",
   "愿下一战，依旧有光。"
  ],
  "touch": [
   "别怕，圣光一直都在。"
  ]
 },
 "wan": {
  "intro": [
   "狂欢时刻，开场！",
   "掌声呢？把敌人的惨叫当喝彩。"
  ],
  "normal": [
   "彩带一发。",
   "台步，走起。"
  ],
  "skill": [
   "狂欢时刻，彩带炮弹齐射！",
   "金币助兴，战场升温。"
  ],
  "ult": [
   "全场记忆伤害，真实伤害追加！答对一秒，狂欢再续！",
   "都留在我的舞台上！"
  ],
  "win": [
   "谢幕——可惜他们没等到掌声。",
   "今天的戏，值回票价。"
  ],
  "touch": [
   "假面之下，你猜我在笑什么？"
  ]
 },
 "genie": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「灯神祈愿」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhezhi": {
  "intro": [
   "山寺桃花，为你而开。",
   "风一来，花瓣就落了。"
  ],
  "normal": [
   "一瓣。",
   "花影，流连。"
  ],
  "skill": [
   "山寺桃花开，漫天落瓣！",
   "花瓣攒积，机关可铸。"
  ],
  "ult": [
   "全场花瓣倾泻，定身前敌！全队攻速提升！",
   "桃花落处，敌寇止步！"
  ],
  "win": [
   "花落尽了，城也守住了。",
   "明年春天，再来山寺看桃。"
  ],
  "touch": [
   "桃花很香，对不对？"
  ]
 },
 "heiran": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「墨竹点染」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "mystic": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「星辰秘法」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "suiren": {
  "intro": [
   "火种，在我手里。",
   "黑暗里，总得有团火。"
  ],
  "normal": [
   "余烬，添一层。",
   "火苗未熄。"
  ],
  "skill": [
   "余烬薪传，引燃全场！",
   "积蓄火种，以待爆发。"
  ],
  "ult": [
   "引爆全部余烬，全场着火！记忆伤害提升！",
   "薪火相传，烧退敌潮！"
  ],
  "win": [
   "火传下去了，边境也守住了。",
   "下一团火，还会再燃起。"
  ],
  "touch": [
   "离火近一点，不冷。"
  ]
 },
 "xuenv": {
  "intro": [
   "此地，将化为冰原。",
   "跪下吧，接受冰霜的封印。"
  ],
  "normal": [
   "冻。",
   "冰霜凝。"
  ],
  "skill": [
   "霜棺，封锁来敌！",
   "冰棺碎裂，范围寒伤。"
  ],
  "ult": [
   "随机三人，冰棺封冻五秒！已冻之敌，伤害翻倍！",
   "冰封全场！"
  ],
  "win": [
   "冰层厚了，边境就稳了。",
   "春天来时，我会记得这场雪。"
  ],
  "touch": [
   "我的手很凉，习惯就好。"
  ]
 },
 "diangong": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「并联回路」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhupaoshi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「弹道解算」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "guanxing": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「星轨偏移」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "shenghen": {
  "intro": [
   "圣痕在身，城墙在我。",
   "骑士不退，敌寇难前。"
  ],
  "normal": [
   "举盾。",
   "屏障，稳固。"
  ],
  "skill": [
   "圣痕解放，屏障化刃！",
   "护佑尽出，攻防一体。"
  ],
  "ult": [
   "屏障倾泻，全场情感伤害！三层以上，定身补盾！",
   "以痕为誓，守护到底！"
  ],
  "win": [
   "圣痕未褪，城池安在。",
   "骑士的荣耀，属于这道墙。"
  ],
  "touch": [
   "盾很沉，但我拿得稳。"
  ]
 },
 "swordsman": {
  "intro": [
   "刀已出鞘，不必多言。",
   "月下一战，正好。"
  ],
  "normal": [
   "一斩。",
   "收刀。"
  ],
  "skill": [
   "居合斩，剑意齐发！",
   "剑意，再添一层。"
  ],
  "ult": [
   "全场情感伤害，斩尽来敌！击杀返还冷却！",
   "拔刀——斩！"
  ],
  "win": [
   "刀归鞘，月正圆。",
   "下一个对手，值得我拔刀。"
  ],
  "touch": [
   "别挡在我刀前。"
  ]
 },
 "shopkeeper": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「金算盘·铜钱雨」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "falconer": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「鹰击长空」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "archimedes": {
  "intro": [
   "给我一个支点，我能撬动全场。",
   "数字不会骗人。"
  ],
  "normal": [
   "支点，加一层。",
   "推演，继续。"
  ],
  "skill": [
   "世界颠覆，牵引全场！",
   "支点堆叠，理性增伤。"
  ],
  "ult": [
   "支点牵引，定身五秒，全场理性重击！每层支点追加伤害！",
   "颠覆——开战！"
  ],
  "win": [
   "战局如方程，已解。",
   "下一道题，我等着。"
  ],
  "touch": [
   "别碰我的算稿，谢谢。"
  ]
 },
 "fengine": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「差分驱动」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "qin": {
  "intro": [
   "一曲未尽，战事已起。",
   "琴弦记得所有从前。"
  ],
  "normal": [
   "弦音，回荡。",
   "回声，累积。"
  ],
  "skill": [
   "旧日回响，回放战忆！",
   "回声叠满，追加重击。"
  ],
  "ult": [
   "全场记忆伤害，追加已受伤害！记忆伤害提升！",
   "旧响重现，重创来敌！"
  ],
  "win": [
   "曲终，城安。",
   "这段记忆，我会收好。"
  ],
  "touch": [
   "琴音吵到你了吗？"
  ]
 },
 "shiyiren": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「旧物打捞」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "bell": {
  "intro": [
   "铃响，冰封将至。",
   "北境的夜，安静得只剩铃声。"
  ],
  "normal": [
   "铃音，禁锢。",
   "霜痕，叠一层。"
  ],
  "skill": [
   "霜铃诏，冰霜领域展开！",
   "禁锢叠满，定身一刻。"
  ],
  "ult": [
   "冰霜区域消散，冻结来敌！",
   "铃诏落下，全场封寒！"
  ],
  "win": [
   "铃声歇了，边境守住了。",
   "下次摇铃，记得是我。"
  ],
  "touch": [
   "铃声清脆，对不对？"
  ]
 },
 "ecko": {
  "intro": [
   "祈颂响起，墟土应声。",
   "古老的歌，为守城者而唱。"
  ],
  "normal": [
   "芳息，散。",
   "颂辞，低吟。"
  ],
  "skill": [
   "圣墟祈颂，全塔增伤！",
   "芳息四落，火力助长。"
  ],
  "ult": [
   "颂辞加护，全场增伤！",
   "墟光庇佑，攻势更盛！"
  ],
  "win": [
   "颂辞落尽，城池无恙。",
   "墟土会记得这支歌。"
  ],
  "touch": [
   "墟土的风，很温柔。"
  ]
 },
 "bamboo": {
  "intro": [
   "竹月在楼，箭在弦上。",
   "筹策已定，无需多言。"
  ],
  "normal": [
   "一射。",
   "竹影，掠过。"
  ],
  "skill": [
   "竹月筹策，范围扩大！",
   "箭步加快，护甲卸下。"
  ],
  "ult": [
   "楼头青竹，箭雨全场！筹策无误，速战速决！",
   "放箭！"
  ],
  "win": [
   "月落楼头，城已守住。",
   "竹下一箭，再待来敌。"
  ],
  "touch": [
   "竹节很硬，别靠太近。"
  ]
 },
 "ash": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「薪火承续」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "pile": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「岩基构筑」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "ranger": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「幽影淬矢」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "bellona": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「振鼓齐鸣」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "bulwark": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「狮吼轰击」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "liangtian": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「棱晶寒矢」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "relic": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「巡礼破魔矢」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "luban": {
  "intro": [
   "机关已备，榫卯就位。",
   "我的造物，从不会辜负城墙。"
  ],
  "normal": [
   "榫卯，咬合。",
   "机关，转动。"
  ],
  "skill": [
   "百机变，塔台改造！",
   "匠意叠加，塔台升级。"
  ],
  "ult": [
   "连弩台、投石机、火油柜，随我变形！机关理性伤害暴涨！",
   "百机齐发，守牢城墙！"
  ],
  "win": [
   "机关停转，城池安然。",
   "下次动工，再请诸位旁观。"
  ],
  "touch": [
   "小心机关，别夹了手。"
  ]
 },
 "lumiere": {
  "intro": [
   "胶片已入卷，好戏开场。",
   "最精彩的一击，我替你留着。"
  ],
  "normal": [
   "一帧。",
   "光影，定格。"
  ],
  "skill": [
   "影戏重演，记录高光！",
   "帧数累积，冷却加快。"
  ],
  "ult": [
   "重演记录中的技能，满帧威力追加！把控制一并带回！",
   "光影重现，重击全场！"
  ],
  "win": [
   "胶片收尾，这一演圆满。",
   "下一幕，记得留座。"
  ],
  "touch": [
   "胶片怕光，凑近些。"
  ]
 },
 "palasha": {
  "intro": [
   "碎掉的心，才跳得最响。",
   "舞步已起，别挡在我身前。"
  ],
  "normal": [
   "一旋。",
   "裙摆，扬起。"
  ],
  "skill": [
   "碎心，自碎一心！全队情感火力暴涨！",
   "愈碎愈明，绝境反击。"
  ],
  "ult": [
   "情感伤害拉满，机关威力翻倍！答对续时，战舞不停！",
   "心碎，战起！"
  ],
  "win": [
   "曲终，城安。心跳还在，便还能跳。"
  ],
  "touch": [
   "我的心跳，你听见了吗？"
  ]
 },
 "michael": {
  "intro": [
   "天军壁垒，在此列阵。",
   "盾未落地，敌不得前。"
  ],
  "normal": [
   "举盾。",
   "圣盾，加护。"
  ],
  "skill": [
   "炽天之盾，三层圣盾！",
   "壁垒稳固，反击来敌。"
  ],
  "ult": [
   "圣盾碎裂，全场反震！减伤护佑，城墙不破！",
   "以盾为誓，守护到底！"
  ],
  "win": [
   "天军收盾，边境无恙。",
   "城墙仍在，便是凯旋。"
  ],
  "touch": [
   "盾面很凉，站我身后。"
  ]
 },
 "hypatia": {
  "intro": [
   "焦点已布，曲线已成。",
   "数学不会算错战场。"
  ],
  "normal": [
   "焦点，落一处。",
   "推演，继续。"
  ],
  "skill": [
   "抛物线，拉向顶点！焦点连线，持续灼伤。",
   "理性命中，抗性削弱。"
  ],
  "ult": [
   "全场抛物线重击，理性抗性大降！焦点齐扫，敌寇无所遁形！",
   "开战！"
  ],
  "win": [
   "曲线闭合，城已守住。",
   "下一个问题，我接着算。"
  ],
  "touch": [
   "算稿别乱翻，谢谢。"
  ]
 },
 "nightwake": {
  "intro": [
   "夜深了，该困了。",
   "别睁眼，睡吧。"
  ],
  "normal": [
   "困意，叠一层。",
   "夜色，压下。"
  ],
  "skill": [
   "彻夜，全场困倦！睡眠者受重创！",
   "困意叠加，睡去再来。"
  ],
  "ult": [
   "全场叠困，睡眠重击并延长睡眠！醒后记忆伤害加剧！",
   "长夜，困住他们！"
  ],
  "win": [
   "天快亮了，城也守住了。",
   "下一夜，我仍守在这里。"
  ],
  "touch": [
   "熬夜对身体不好，跟我学学。"
  ]
 },
 "hengji": {
  "intro": [
   "星轨已现，答案可推。",
   "玉衡一转，预判来敌。"
  ],
  "normal": [
   "星度，加一层。",
   "星象，观测。"
  ],
  "skill": [
   "玉衡，预判敌人易伤！接下来的题目，高亮正确项！",
   "星度累积，推演精准。"
  ],
  "ult": [
   "全场易伤先行，答案高亮！星轨笼罩，先机尽握！",
   "观星，开战！"
  ],
  "win": [
   "星轨落定，城安。",
   "下一局星图，我再为你看。"
  ],
  "touch": [
   "星子不烫，放心看。"
  ]
 },
 "dagululu": {
  "intro": [
   "深潜之前，先封了你。",
   "海底的封印，比你想得牢。"
  ],
  "normal": [
   "深潜，蓄势。",
   "水压，聚拢。"
  ],
  "skill": [
   "深海封印，拖离战场！归时反噬已损生命！",
   "深潜一击，封印到底。"
  ],
  "ult": [
   "全场封印数秒，归来重创！深海之力，困住来敌！",
   "下沉！"
  ],
  "win": [
   "封印稳住，边境安宁。",
   "回到深海前，再看一眼城墙。"
  ],
  "touch": [
   "身上带着海水的凉意。"
  ]
 },
 "xingdou": {
  "intro": [
   "北斗注死，箭无虚发。",
   "星斗已列，目标锁定。"
  ],
  "normal": [
   "星层，叠一叠。",
   "箭离弦。"
  ],
  "skill": [
   "七星，标记三名敌人！伤害提升，叠满引爆！",
   "星斗落位，伤害转化。"
  ],
  "ult": [
   "全场标记引爆，七星连珠！星层齐爆，重创来敌！",
   "放箭！"
  ],
  "win": [
   "星斗西沉，城已守住。",
   "北斗再亮时，我还在。"
  ],
  "touch": [
   "星箭很轻，别碰歪了。"
  ]
 },
 "qingdeng": {
  "intro": [
   "灯明一处，夜退三分。",
   "跟我灯影走，莫回头。"
  ],
  "normal": [
   "灯焰，摇曳。",
   "引魂，点灯。"
  ],
  "skill": [
   "青灯照夜，鬼火伤害翻倍！",
   "灯火所照，恐惧蔓延。"
  ],
  "ult": [
   "全场鬼火齐发，震慑敌寇！青灯长明，群邪退避！",
   "掌灯！"
  ],
  "win": [
   "灯息，城安。明夜，我再提灯来。"
  ],
  "touch": [
   "灯油别碰，会烫。"
  ]
 },
 "feixian": {
  "intro": [
   "弦已绷好，就等一曲。",
   "断弦之声，最是惊心。"
  ],
  "normal": [
   "弦鸣，又一音。",
   "指尖，离弦。"
  ],
  "skill": [
   "断弦，全场情感重击！共鸣叠加，威力倍增！",
   "弦音不绝，攻势不止。"
  ],
  "ult": [
   "断弦共鸣，全场情感伤害！弦音炸响，敌寇止步！",
   "拨弦——断！"
  ],
  "win": [
   "弦落曲终，城安。下一根弦，我再为你调。"
  ],
  "touch": [
   "琴弦很紧，别碰断了。"
  ]
 },
 "baihe": {
  "intro": [
   "鹤唳一声，阵脚先乱。",
   "羽翼已展，随时起飞。"
  ],
  "normal": [
   "鹤羽，落一瓣。",
   "振翅，闪避。"
  ],
  "skill": [
   "长唳，闪避大幅提升！鹤羽护体，来去自如。",
   "一飞冲天，躲开攻势。"
  ],
  "ult": [
   "全场鹤影，闪避与攻势齐升！长唳穿林，击退来敌！",
   "展翅！"
  ],
  "win": [
   "鹤落城头，城已守住。风再起时，我便再飞。"
  ],
  "touch": [
   "羽毛很轻，落你肩上了。"
  ]
 },
 "zuchongzhi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「割圆」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "shuangsheng": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「回声」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "jiepai": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「踩点」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "layi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「近日」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "tiexiu": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「锈雨」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "caomengshi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「造梦」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "icarus": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「光爆」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "pascal": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「压强」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "turing": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「停机问题」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "tuoyinjia": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「覆印」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "yaolishi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「猛药」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "galileo": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「落体」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhushike": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「抢时」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "mo": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「噤声」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "muheng": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「成材」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "chuipaoren": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「泡泡罩」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "jianyingren": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「召影」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "kezishi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「刻铭」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "moyaoshi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「毒瓶」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "penjingshi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「种树」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "tingzhuzhe": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「红绿灯」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "xiaocaifeng": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「拆甲」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "xiubujiang": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「急修」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "huoqishi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「盖章」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhongbiaojiang": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「上弦」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "lingpaoyuan": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「冲刺」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhushenjiang": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「熔炉爆发」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "dengyuzhe": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「掌灯」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "biluzhe": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「翻页」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "medusa": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「石化凝视」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "libai": {
  "intro": [
   "将进酒，杯莫停——敌寇也不妨陪我一醉。",
   "剑在手，酒在壶，城在身后。"
  ],
  "normal": [
   "酒意，添一层。",
   "一歌，一剑。"
  ],
  "skill": [
   "将进酒，全场情感重击！定身并挂易伤！酒意助燃全队！",
   "十步之内，剑不虚发。"
  ],
  "ult": [
   "酒意酣畅，倍率翻倍，能量返还！全场定身，易伤缠身！",
   "五花马，千金裘，呼儿将出换一战！"
  ],
  "win": [
   "酒尽剑收，边境无恙。下次对饮，记得带壶好酒。"
  ],
  "touch": [
   "酒香闻到了？再近点无妨。"
  ]
 },
 "huayin": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「全场应援」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "starknight": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「星辉双斩」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "magicalgirl": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「星辉祝福」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "satan": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「魔王黑焰」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "qinglong": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「青龙风域」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "cybergirl": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「赛博脉冲」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "haiwang": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「海之祝福」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "chixiao": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「焰刃重斩」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "alice": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「时滞领域」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "kyogenshi": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「咒言蛊惑」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "binder": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「提线束缚」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "ruibao": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「黑猫守护」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "longjun": {
  "intro": [
   "圣光龙冕，加护全场。",
   "龙威所及，敌寇退避。"
  ],
  "normal": [
   "龙冕，垂光。",
   "圣光，护体。"
  ],
  "skill": [
   "圣光龙冕，全队攻击提升，城墙补盾！",
   "龙光笼罩，记忆伤害洒落。"
  ],
  "ult": [
   "金龙圣光全场，重击与屏障齐至！全队增益，守牢城池！",
   "龙冕降临！"
  ],
  "win": [
   "龙光敛去，边境安澜。龙威仍在，城池不倾。"
  ],
  "touch": [
   "龙鳞很亮，别摸乱了。"
  ]
 },
 "jiutail": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「狐魅樱吹雪」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "leiming": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「奔雷贯枪」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "canglong": {
  "intro": [
   "苍龙观星，战局了然。",
   "星轨已现，来敌难逃。"
  ],
  "normal": [
   "星轨，转一圈。",
   "鳞光，亮起。"
  ],
  "skill": [
   "苍龙观星，全队攻击提升！星轨笼罩，理性伤害洒落。",
   "观星定位，预判战局。"
  ],
  "ult": [
   "苍龙星轨全场，重击与增益齐至！理性之光，击退来敌！",
   "盘星！"
  ],
  "win": [
   "星轨收束，城已守住。苍龙归星，下一战再见。"
  ],
  "touch": [
   "鳞甲微凉，站我身后无妨。"
  ]
 },
 "weixiu": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「巧手检修」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "cuifeng": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「翠风穿林」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 },
 "zhiyu": {
  "intro": [
   "跟上队伍，守住这道城墙。"
  ],
  "skill": [
   "看我的「圣光愈疗」！"
  ],
  "win": [
   "又守住了一城，诸位辛苦了。"
  ],
  "touch": [
   "放心，我就在你身边。"
  ]
 }
};
const VOICE_GROUPS = [['intro','登场'],['normal','普攻'],['skill','技能'],['ult','大招'],['win','胜利'],['touch','触摸']];
function heroStoryOf(h){ return (HERO_STORY[h.id] || ''); }
function heroVoiceOf(h){ return HERO_VOICE[h.id] || null; }

/* ---------- 数据层：敌人 ---------- */
const ENEMIES_NORMAL = {"normal":[{"id":"green-goblin","emoji":"👹","name":"绿皮魔","element":"memory","hpMul":1.0,"speedMul":1.0,"trait":"最常见的杂兵，攻守均衡。","defense":[{"element":"memory","pct":5}]},{"id":"fire-drake","emoji":"🐲","name":"小火龙","element":"reason","hpMul":1.0,"speedMul":1.15,"trait":"展翅飞行，逼近速度明显更快。","defense":[{"element":"reason","pct":5}]},{"id":"raptor","emoji":"🦖","name":"迅猛龙","element":"reason","hpMul":0.85,"speedMul":1.25,"trait":"高机动脆皮，答错一题就可能冲脸。","defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"wind-wolf","emoji":"🐺","name":"疾风狼","element":"emotion","hpMul":0.8,"speedMul":1.35,"trait":"全场最快的敌人，血量极低。","defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"horn-demon","emoji":"👿","name":"红角魔","element":"emotion","hpMul":1.2,"speedMul":0.95,"trait":"血厚耐打，移动稍慢。","defense":[{"element":"emotion","pct":5}]},{"id":"giant-ape","emoji":"🦍","name":"巨猩","element":"memory","hpMul":1.5,"speedMul":0.8,"trait":"皮糙肉厚的大块头，走得慢但很难啃。","defense":[{"element":"memory","pct":5}]},{"id":"boar","emoji":"🐗","name":"狂暴野猪","element":"memory","hpMul":1.3,"speedMul":0.9,"trait":"血厚势沉，横冲直撞。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"imp","emoji":"😈","name":"小恶魔","element":"emotion","hpMul":1.0,"speedMul":1.0,"trait":"与绿皮魔同级的普通敌人。","defense":[{"element":"emotion","pct":5}]},{"id":"iron-croc","emoji":"🐊","name":"铁甲鳄","element":"memory","hpMul":1.6,"speedMul":0.75,"trait":"全场最肉，移速最慢，攒满火力再收拾。","defense":[{"element":"memory","pct":5}]},{"id":"mouse","emoji":"🐭","name":"老鼠","element":"reason","hpMul":0.7,"speedMul":1.35,"trait":"又小又快，一溜烟就冲过来。","defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"fox","emoji":"🦊","name":"狐狸","element":"memory","hpMul":0.8,"speedMul":1.2,"trait":"动作敏捷，血量不高。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"bear","emoji":"🐻","name":"棕熊","element":"memory","hpMul":1.5,"speedMul":0.85,"trait":"壮实耐打，速度一般。","defense":[{"element":"memory","pct":5}]},{"id":"cow","emoji":"🐮","name":"奶牛","element":"memory","hpMul":1.4,"speedMul":0.85,"trait":"敦厚结实，走得稳当。","defense":[{"element":"memory","pct":5}]},{"id":"lobster","emoji":"🦞","name":"龙虾","element":"memory","hpMul":1.2,"speedMul":0.95,"trait":"张牙舞爪，血量不错。","defense":[{"element":"memory","pct":5}]},{"id":"crab","emoji":"🦀","name":"螃蟹","element":"memory","hpMul":1.3,"speedMul":0.9,"trait":"横着走，壳还挺硬。","defense":[{"element":"memory","pct":5}]},{"id":"turtle","emoji":"🐢","name":"乌龟","element":"memory","hpMul":1.6,"speedMul":0.6,"trait":"走得极慢但非常耐打。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"snake","emoji":"🐍","name":"毒蛇","element":"memory","hpMul":1.0,"speedMul":1.15,"trait":"蜿蜒爬行，速度不慢。","defense":[{"element":"memory","pct":5}]},{"id":"lizard","emoji":"🦎","name":"蜥蜴","element":"memory","hpMul":0.9,"speedMul":1.1,"trait":"反应灵敏的小家伙。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"blowfish","emoji":"🐡","name":"河豚","element":"memory","hpMul":1.1,"speedMul":1.0,"trait":"圆滚滚的，中规中矩。","defense":[{"element":"memory","pct":5}]},{"id":"mosquito","emoji":"🦟","name":"蚊子","element":"reason","hpMul":0.6,"speedMul":1.4,"trait":"又小又烦人，飞得飞快。","defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"caterpillar","emoji":"🐛","name":"毛毛虫","element":"memory","hpMul":0.75,"speedMul":0.7,"trait":"慢慢蠕动，血量不高。","defense":[{"element":"memory","pct":5}]},{"id":"ant","emoji":"🐜","name":"蚂蚁","element":"memory","hpMul":0.85,"speedMul":0.9,"trait":"勤劳的小搬运工。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"bee","emoji":"🐝","name":"蜜蜂","element":"reason","hpMul":0.8,"speedMul":1.1,"trait":"嗡嗡作响，飞得挺快。","defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"ladybug","emoji":"🐞","name":"瓢虫","element":"memory","hpMul":0.7,"speedMul":0.8,"trait":"慢悠悠的小圆点。","defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"goblin","emoji":"👺","name":"哥布林","element":"memory","hpMul":1.0,"speedMul":1.05,"trait":"官方名 Goblin。手脚不干净的小偷：抵达城墙时会偷走 3 金币，免疫一切减速。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"zombie","emoji":"🧟","name":"僵尸","element":"reason","hpMul":1.3,"speedMul":0.85,"trait":"官方名 Zombie。打不死的亡灵：被击杀时以 50% 血量复活一次，免疫眩晕与弱点标记。","ability":"revive","resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"scorpion","emoji":"🦂","name":"蝎子","element":"memory","hpMul":1.1,"speedMul":1.1,"trait":"官方名 Scorpion。尾针带毒：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"tiger","emoji":"🐯","name":"猛虎","element":"memory","hpMul":1.3,"speedMul":1.05,"trait":"官方名 Tiger。血怒：血量低于 50% 时移速暴涨 60%，免疫眩晕。","ability":"berserk","abilityValue":0.6,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"lion","emoji":"🦁","name":"狮王","element":"emotion","hpMul":1.4,"speedMul":0.95,"trait":"官方名 Lion。狮吼震城：抵达城墙额外扣 1 颗心，无法被弱点标记。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"bat","emoji":"🦇","name":"蝙蝠","element":"reason","hpMul":0.85,"speedMul":1.2,"trait":"官方名 Bat。夜袭：抵达城墙偷走 2 金币，飞行免疫减速。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"octopus","emoji":"🐙","name":"章鱼","element":"memory","hpMul":1.2,"speedMul":0.9,"trait":"官方名 Octopus。墨盾护体：受到的伤害减半，火雨再减半。","ability":"armor","abilityValue":0.5,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"squid","emoji":"🦑","name":"鱿鱼","element":"memory","hpMul":1.0,"speedMul":1.0,"trait":"官方名 Squid。再生之躯：每秒回复 2% 最大血量，免疫减速且火雨减半。","ability":"regenerate","abilityValue":0.02,"resist":[],"defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"spider","emoji":"🕷️","name":"毒蜘蛛","element":"memory","hpMul":1.1,"speedMul":1.1,"trait":"官方名 Spider。毒牙：抵达城墙额外扣 1 颗心，免疫眩晕与弱点标记。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"sauropod","emoji":"🦕","name":"梁龙","element":"memory","hpMul":1.8,"speedMul":0.7,"trait":"官方名 Sauropod。厚皮巨兽：受到的伤害减半，免疫减速与眩晕。","ability":"armor","abilityValue":0.5,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"ghost","emoji":"👻","name":"幽灵","element":"reason","hpMul":1.2,"speedMul":1.0,"trait":"官方名 Ghost。虚体：受到的伤害减半，免疫减速且无法被弱点标记。","ability":"armor","abilityValue":0.5,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"alien","emoji":"👽","name":"外星人","element":"reason","hpMul":1.5,"speedMul":0.85,"trait":"官方名 Alien。传送偷窃：抵达城墙偷走 3 金币，免疫眩晕且火雨减半。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"mars-golem","emoji":"🗿","name":"火星石魔","element":"emotion","hpMul":1.6,"speedMul":0.7,"trait":"火星霸主造出的岩石傀儡：皮糙肉厚走得慢，火雨伤害减半，免疫减速。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"abyss-kraken","emoji":"🦑","name":"深渊巨章","element":"memory","hpMul":1.5,"speedMul":0.8,"trait":"深渊里苏醒的巨型章鱼：每秒回复 2% 血量，抵达城墙额外扣 1 颗心。","ability":"regenerate","abilityValue":0.02,"defense":[{"element":"memory","pct":5}]},{"id":"lava-element","emoji":"🔥","name":"熔岩元素","element":"emotion","hpMul":1.2,"speedMul":1.1,"trait":"从岩浆里爬出的元素生物：血量低于 50% 时移速暴涨 50%，火雨伤害减半。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"tundra-wolf","emoji":"🐺","name":"冰原雪狼","element":"memory","hpMul":1.0,"speedMul":1.3,"trait":"在冰原上疾驰的雪狼：移速极快，抵达城墙偷走 2 金币。","ability":"steal","abilityValue":2,"defense":[{"element":"memory","pct":5}],"flipX":true},{"id":"bridge-sentinel","emoji":"🤖","name":"舰桥哨兵","element":"reason","hpMul":1.2,"speedMul":0.95,"trait":"星舰上的巡逻机械卫兵：抵达城墙偷走 2 金币，免疫眩晕。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"stage-puppet","emoji":"🎎","name":"提线木偶","element":"reason","hpMul":1.0,"speedMul":1.15,"trait":"被舞台机关操纵的木偶：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"plateau-yak","emoji":"🦬","name":"高原牦牛","element":"memory","hpMul":1.4,"speedMul":0.8,"trait":"高原上的厚毛巨兽：皮糙肉厚走得慢，受到的伤害减三成，免疫减速。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":5}]},{"id":"moon-crystal","emoji":"🪨","name":"月面晶虫","element":"reason","hpMul":1.1,"speedMul":1.1,"trait":"月球表面爬行的晶体生物：每秒回复 2% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.02,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"thunder-bird","emoji":"🐦","name":"雷鸟","element":"emotion","hpMul":0.9,"speedMul":1.2,"trait":"雷翼掠食者：飞行速度快，抵达城墙偷走 2 金币，免疫减速。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"electric-eel","emoji":"🐍","name":"电鳗","element":"emotion","hpMul":1.1,"speedMul":1.0,"trait":"周身放电的滑溜猎手：受到伤害减两成，火雨伤害减半。","ability":"armor","abilityValue":0.2,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"storm-wisp","emoji":"🌩️","name":"雷云精灵","element":"emotion","hpMul":0.8,"speedMul":1.3,"trait":"雷云凝聚的飘忽精灵：速度极快血量低，免疫减速。","resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"fire-salamander","emoji":"🦎","name":"火蜥蜴","element":"emotion","hpMul":1.2,"speedMul":1.0,"trait":"岩浆里钻出的烈火蜥蜴：血量低于 50% 时移速暴涨 50%，火雨伤害减半。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"vulture","emoji":"🦅","name":"秃鹫","element":"reason","hpMul":0.9,"speedMul":1.15,"trait":"高空盘旋的食腐猛禽：飞行免疫减速，抵达城墙偷走 2 金币。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"iron-guard","emoji":"🛡️","name":"铁卫","element":"reason","hpMul":1.5,"speedMul":0.75,"trait":"披甲重装卫兵：受到伤害减三成，免疫眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"thunder-golem","emoji":"🗿","name":"雷暴巨像","element":"emotion","hpMul":1.6,"speedMul":0.72,"trait":"雷云凝成的巨型石像：皮糙肉厚走得慢，受到伤害减三成，免疫减速与眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"lightning-serpent","emoji":"🐍","name":"闪蛇","element":"emotion","hpMul":1.0,"speedMul":1.15,"trait":"电弧游走的雷蛇：抵达城墙偷走 2 金币，免疫减速。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"thunder-crow","emoji":"🐦","name":"雷鸦","element":"emotion","hpMul":0.85,"speedMul":1.25,"trait":"振翅带电的雷鸦：飞行免疫减速，抵达城墙额外扣 1 颗心。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"thunder-beast","emoji":"🐂","name":"雷鸣兽","element":"emotion","hpMul":1.3,"speedMul":0.9,"trait":"乌云化身的雷鸣巨兽：血量低于 50% 时移速暴涨 50%，免疫眩晕。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"void-puppet","emoji":"🎎","name":"情感傀儡","element":"emotion","hpMul":1.0,"speedMul":1.1,"trait":"被情感丝线操纵的木偶：抵达城墙额外扣 1 颗心，免疫眩晕。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"void-wraith","emoji":"👻","name":"虚影幽魂","element":"emotion","hpMul":1.2,"speedMul":1.0,"trait":"舞台幕后游荡的虚影：受到伤害减三成，免疫减速。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"void-mask","emoji":"🎭","name":"空洞面具","element":"emotion","hpMul":0.8,"speedMul":1.3,"trait":"漂浮的戏台面具：速度极快血量低，免疫减速。","resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"void-jester","emoji":"🤡","name":"幻影小丑","element":"emotion","hpMul":1.1,"speedMul":1.15,"trait":"情感剧场的小丑：抵达城墙偷走 2 金币，火雨伤害减半。","ability":"steal","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"void-dancer","emoji":"💃","name":"情感舞者","element":"emotion","hpMul":0.9,"speedMul":1.2,"trait":"身影散作丝带的舞者：每秒回复 2% 血量，免疫减速。","ability":"regenerate","abilityValue":0.02,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"void-mannequin","emoji":"🗿","name":"空洞人偶","element":"emotion","hpMul":1.4,"speedMul":0.85,"trait":"橱窗里走出的无脸人偶：受到伤害减三成，免疫眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"wulin-boxer","emoji":"🥊","name":"铁拳武者","element":"reason","hpMul":1.1,"speedMul":1.1,"trait":"武林铁拳：血量低于 50% 时移速暴涨 50%，火雨伤害减半。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"wulin-swordsman","emoji":"🗡️","name":"快剑客","element":"reason","hpMul":0.85,"speedMul":1.25,"trait":"轻功绝顶的剑客：速度极快血量低，免疫减速。","resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"wulin-monk","emoji":"🧘","name":"铁布衫武僧","element":"reason","hpMul":1.5,"speedMul":0.8,"trait":"金钟罩护体：受到伤害减三成，免疫眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"heaven-cherub","emoji":"👼","name":"圣光小天使","element":"reason","hpMul":0.8,"speedMul":1.3,"trait":"圣翼轻灵：速度极快血量低，免疫减速。","resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"heaven-guardian","emoji":"🛡️","name":"圣殿卫士","element":"reason","hpMul":1.4,"speedMul":0.85,"trait":"圣盾守护：受到伤害减三成，免疫眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"heaven-seraph","emoji":"🔥","name":"炽天使","element":"reason","hpMul":1.2,"speedMul":1.0,"trait":"圣焰炽翼：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"backstage-puppeteer","emoji":"🎭","name":"幕后操偶师","element":"emotion","hpMul":1.0,"speedMul":1.15,"trait":"暗线操偶：抵达城墙额外扣 1 颗心，免疫眩晕。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"backstage-stagehand","emoji":"🎪","name":"后台场务","element":"emotion","hpMul":1.3,"speedMul":0.9,"trait":"搬景换幕的场务：受到伤害减三成，免疫减速。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"backstage-shadow","emoji":"🌑","name":"幕后黑影","element":"emotion","hpMul":0.85,"speedMul":1.3,"trait":"藏身幕布后的黑影：速度极快血量低，免疫减速。","resist":[],"defense":[{"element":"emotion","pct":5}],"flipX":true},{"id":"fire-hound","emoji":"🐶","name":"烈焰猎犬","element":"emotion","hpMul":0.9,"speedMul":1.25,"trait":"浑身冒火的猎犬，速度快血量低。","defense":[{"element":"emotion","pct":5}]},{"id":"flame-serpent","emoji":"🐍","name":"炎鳞蛇","element":"emotion","hpMul":1.1,"speedMul":1.15,"trait":"吐着火星的毒蛇，火雨伤害减半。","resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"fire-beetle","emoji":"🪲","name":"熔火甲虫","element":"emotion","hpMul":1.4,"speedMul":0.8,"trait":"熔岩外壳：受到伤害减三成，火雨伤害减半。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"emotion","pct":5}]},{"id":"thunder-ram","emoji":"🐏","name":"雷角羊","element":"emotion","hpMul":1.2,"speedMul":1.0,"trait":"雷霆冲撞：血量低于 50% 时移速暴涨 50%。","ability":"berserk","abilityValue":0.5,"defense":[{"element":"emotion","pct":5}]},{"id":"star-butterfly","emoji":"🦋","name":"星尘蝶","element":"reason","hpMul":0.7,"speedMul":1.3,"trait":"星光织成的蝴蝶，飞得快血量低，免疫减速。","resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"nebula-jelly","emoji":"🐙","name":"星云水母","element":"reason","hpMul":1.3,"speedMul":0.8,"trait":"星云凝胶躯体：受到伤害减三成。","ability":"armor","abilityValue":0.3,"defense":[{"element":"reason","pct":5}]},{"id":"starlight-deer","emoji":"🦌","name":"星光鹿","element":"reason","hpMul":1.5,"speedMul":0.85,"trait":"星光自愈：每秒回复少量血量，免疫减速。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"star-owl","emoji":"🦉","name":"星夜猫头鹰","element":"reason","hpMul":0.9,"speedMul":1.15,"trait":"夜巡星眼：抵达城墙额外扣 1 颗心。","ability":"venom","abilityValue":1,"defense":[{"element":"reason","pct":5}]},{"id":"iron-rhino","emoji":"🦏","name":"铁甲犀牛","element":"reason","hpMul":1.6,"speedMul":0.7,"trait":"重甲铁犀：受到伤害减三成，免疫眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"reason","pct":5}]},{"id":"axe-bearer","emoji":"🪓","name":"斧头兵","element":"reason","hpMul":1.1,"speedMul":1.05,"trait":"挥斧猛攻：血量低于 50% 时移速暴涨 50%。","ability":"berserk","abilityValue":0.5,"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"sky-horse","emoji":"🐎","name":"踏云天马","element":"reason","hpMul":1.0,"speedMul":1.2,"trait":"踏云疾驰，逼近速度更快，免疫减速。","resist":[],"defense":[{"element":"reason","pct":5}],"flipX":true},{"id":"elephant-king","emoji":"🐘","name":"草原象王","element":"memory","hpMul":3,"speedMul":0.72,"trait":"草原霸主·践踏狂暴：血量低于 50% 时移速暴涨 50%，免疫减速。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"scorpion-king","emoji":"🦂","name":"沙暴蝎皇","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"沙漠霸主·尾针剧毒：抵达城墙额外扣 2 颗心，火雨伤害减半。","ability":"venom","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"whale-king","emoji":"🐋","name":"深海鲸王","element":"memory","hpMul":3,"speedMul":0.58,"trait":"深海霸主·鲸歌自愈：每秒回复 1% 血量，免疫减速且火雨减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"bat-king","emoji":"🦇","name":"情感蝠王","element":"emotion","hpMul":3,"speedMul":0.9,"trait":"洞穴霸主·情感掠袭：抵达城墙偷走 5 金币，免疫减速与眩晕。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"leviathan-croc","emoji":"🐊","name":"深渊巨鳄","element":"reason","hpMul":3,"speedMul":0.74,"trait":"湖泊霸主·铁甲鳞皮：受到伤害 -40%，免疫减速。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"sky-eagle","emoji":"🦅","name":"理性鹰王","element":"reason","hpMul":3,"speedMul":0.95,"trait":"天空霸主·俯冲鹰啸：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"cosmic-core","emoji":"👾","name":"星核领主","element":"reason","hpMul":3,"speedMul":0.7,"trait":"宇宙霸主·星核回响：每秒回复 1% 血量，火雨减半且免疫弱点标记。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"treant-king","emoji":"🌳","name":"古木巨灵","element":"memory","hpMul":3,"speedMul":0.6,"trait":"森林霸主·巨木镇守：受到伤害 -35%，免疫减速、眩晕与弱点标记。","ability":"armor","abilityValue":0.35,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"mars-king","emoji":"👹","name":"火星霸主","element":"emotion","hpMul":3,"speedMul":0.8,"trait":"火星霸主·赤焰暴怒：血量低于 50% 时移速暴涨 60%，火雨伤害减半。","ability":"berserk","abilityValue":0.6,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"abyss-king","emoji":"🐙","name":"深渊霸主","element":"memory","hpMul":3,"speedMul":0.7,"trait":"深渊霸主·暗流涌动：每秒回复 1% 血量，抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"lava-king","emoji":"🔥","name":"熔岩君主","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"熔岩君主·岩浆护体：受到伤害 -40%，免疫减速且火雨伤害减半。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"tundra-king","emoji":"🧊","name":"冰原女王","element":"memory","hpMul":3,"speedMul":0.75,"trait":"冰原女王·极寒领域：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"bridge-king","emoji":"🧠","name":"星舰主脑","element":"reason","hpMul":3,"speedMul":0.8,"trait":"舰桥霸主·全息幻影：每秒回复 1% 血量，免疫眩晕与弱点标记。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"stage-king","emoji":"🎩","name":"舞台主宰","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"舞台霸主·谢幕重击：抵达城墙额外扣 2 颗心，免疫减速。情感属性，不参与属性克制。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true,"flipX":true},{"id":"plateau-king","emoji":"🦅","name":"雪峰鹰王","element":"memory","hpMul":3,"speedMul":0.7,"trait":"高原霸主·山岳之力：受到伤害 -40%，免疫减速与眩晕。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"moon-king","emoji":"🌑","name":"月宫领主","element":"reason","hpMul":3,"speedMul":0.75,"trait":"月球霸主·月华回响：抵达城墙偷走 5 金币，火雨伤害减半。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"thunder-king","emoji":"⛈️","name":"雷霆君主","element":"emotion","hpMul":3,"speedMul":0.78,"trait":"雷云霸主·万雷轰鸣：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"wulin-king","emoji":"🥋","name":"武林盟主","element":"reason","hpMul":3,"speedMul":0.8,"trait":"武林霸主·内力爆发：血量低于 50% 时移速暴涨 50%，免疫眩晕。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true,"flipX":true},{"id":"heaven-king","emoji":"⛪","name":"天堂之主","element":"reason","hpMul":3,"speedMul":0.78,"trait":"天堂霸主·圣光裁决：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true,"flipX":true},{"id":"backstage-king","emoji":"🎬","name":"幕后黑手","element":"emotion","hpMul":3,"speedMul":0.82,"trait":"幕后霸主·终幕降临：抵达城墙偷走 5 金币，免疫减速与眩晕。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true,"flipX":true}],"elite":[{"id":"elite-elephant-king","emoji":"🐘","name":"精英战象","element":"memory","hpMul":1.9,"speedMul":0.88,"trait":"草原象王麾下的战象卫队：皮糙肉厚，血量低于 50% 时移速暴涨 30%。","ability":"berserk","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-scorpion-king","emoji":"🦂","name":"精英毒蝎","element":"emotion","hpMul":1.8,"speedMul":0.95,"trait":"沙暴蝎皇的毒尾亲卫：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-whale-king","emoji":"🐋","name":"精英巨鲸","element":"memory","hpMul":2.0,"speedMul":0.72,"trait":"深海鲸王的巡游先锋：每秒回复 1% 血量，免疫减速。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true,"flipX":true},{"id":"elite-bat-king","emoji":"🦇","name":"精英血蝠","element":"emotion","hpMul":1.7,"speedMul":1.05,"trait":"情感蝠王的夜袭队：抵达城墙偷走 3 金币，免疫减速。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true,"flipX":true},{"id":"elite-leviathan-croc","emoji":"🐊","name":"精英巨鳄","element":"reason","hpMul":2.0,"speedMul":0.85,"trait":"深渊巨鳄的近卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-sky-eagle","emoji":"🦅","name":"精英天鹰","element":"reason","hpMul":1.7,"speedMul":1.0,"trait":"理性鹰王的先锋：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-cosmic-core","emoji":"👾","name":"精英星核","element":"reason","hpMul":1.8,"speedMul":0.85,"trait":"星核领主的碎片守卫：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-treant-king","emoji":"🌳","name":"精英古木","element":"memory","hpMul":2.1,"speedMul":0.74,"trait":"古木巨灵的枝蔓卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-mars-king","emoji":"👹","name":"精英炎魔","element":"emotion","hpMul":1.9,"speedMul":0.9,"trait":"火星霸主的炎兵：血量低于 50% 时移速暴涨 40%，火雨伤害减半。","ability":"berserk","abilityValue":0.4,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-abyss-king","emoji":"🐙","name":"精英巨章","element":"memory","hpMul":1.8,"speedMul":0.85,"trait":"深渊霸主的触须：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-lava-king","emoji":"🔥","name":"精英熔岩","element":"emotion","hpMul":1.9,"speedMul":0.95,"trait":"熔岩君主的傀儡：受到伤害 -25%，免疫减速且火雨伤害减半。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-tundra-king","emoji":"🧊","name":"精英冰姬","element":"memory","hpMul":1.8,"speedMul":0.9,"trait":"冰原女王的侍女：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-bridge-king","emoji":"🧠","name":"精英机核","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"星舰主脑的分机：每秒回复 1% 血量，免疫眩晕。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-stage-king","emoji":"🎩","name":"精英木偶","element":"reason","hpMul":1.7,"speedMul":0.95,"trait":"舞台主宰的提线偶：抵达城墙额外扣 1 颗心，免疫减速。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-plateau-king","emoji":"🦅","name":"精英雪雕","element":"memory","hpMul":1.9,"speedMul":0.85,"trait":"雪峰鹰王的座骑：受到伤害 -30%，免疫减速与眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-moon-king","emoji":"🌑","name":"精英月妖","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"月宫领主的信使：抵达城墙偷走 3 金币，火雨伤害减半。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"training-dummy","emoji":"🎯","name":"训练假人","element":"reason","hpMul":1,"speedMul":0,"trait":"训练假人：站在原地不动，只用来统计各方输出。","static":true}]};
const ENEMIES_ELITE = [{"id":"elite-elephant-king","emoji":"🐘","name":"精英战象","element":"memory","hpMul":1.9,"speedMul":0.88,"trait":"草原象王麾下的战象卫队：皮糙肉厚，血量低于 50% 时移速暴涨 30%。","ability":"berserk","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-scorpion-king","emoji":"🦂","name":"精英毒蝎","element":"emotion","hpMul":1.8,"speedMul":0.95,"trait":"沙暴蝎皇的毒尾亲卫：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-whale-king","emoji":"🐋","name":"精英巨鲸","element":"memory","hpMul":2.0,"speedMul":0.72,"trait":"深海鲸王的巡游先锋：每秒回复 1% 血量，免疫减速。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true,"flipX":true},{"id":"elite-bat-king","emoji":"🦇","name":"精英血蝠","element":"emotion","hpMul":1.7,"speedMul":1.05,"trait":"情感蝠王的夜袭队：抵达城墙偷走 3 金币，免疫减速。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true,"flipX":true},{"id":"elite-leviathan-croc","emoji":"🐊","name":"精英巨鳄","element":"reason","hpMul":2.0,"speedMul":0.85,"trait":"深渊巨鳄的近卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-sky-eagle","emoji":"🦅","name":"精英天鹰","element":"reason","hpMul":1.7,"speedMul":1.0,"trait":"理性鹰王的先锋：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-cosmic-core","emoji":"👾","name":"精英星核","element":"reason","hpMul":1.8,"speedMul":0.85,"trait":"星核领主的碎片守卫：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-treant-king","emoji":"🌳","name":"精英古木","element":"memory","hpMul":2.1,"speedMul":0.74,"trait":"古木巨灵的枝蔓卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-mars-king","emoji":"👹","name":"精英炎魔","element":"emotion","hpMul":1.9,"speedMul":0.9,"trait":"火星霸主的炎兵：血量低于 50% 时移速暴涨 40%，火雨伤害减半。","ability":"berserk","abilityValue":0.4,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-abyss-king","emoji":"🐙","name":"精英巨章","element":"memory","hpMul":1.8,"speedMul":0.85,"trait":"深渊霸主的触须：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-lava-king","emoji":"🔥","name":"精英熔岩","element":"emotion","hpMul":1.9,"speedMul":0.95,"trait":"熔岩君主的傀儡：受到伤害 -25%，免疫减速且火雨伤害减半。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-tundra-king","emoji":"🧊","name":"精英冰姬","element":"memory","hpMul":1.8,"speedMul":0.9,"trait":"冰原女王的侍女：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-bridge-king","emoji":"🧠","name":"精英机核","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"星舰主脑的分机：每秒回复 1% 血量，免疫眩晕。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-stage-king","emoji":"🎩","name":"精英木偶","element":"reason","hpMul":1.7,"speedMul":0.95,"trait":"舞台主宰的提线偶：抵达城墙额外扣 1 颗心，免疫减速。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-plateau-king","emoji":"🦅","name":"精英雪雕","element":"memory","hpMul":1.9,"speedMul":0.85,"trait":"雪峰鹰王的座骑：受到伤害 -30%，免疫减速与眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-moon-king","emoji":"🌑","name":"精英月妖","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"月宫领主的信使：抵达城墙偷走 3 金币，火雨伤害减半。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"training-dummy","emoji":"🎯","name":"训练假人","element":"reason","hpMul":1,"speedMul":0,"trait":"训练假人：站在原地不动，只用来统计各方输出。","static":true}];
const ENEMIES_BOSS = [{"id":"elephant-king","emoji":"🐘","name":"草原象王","element":"memory","hpMul":3,"speedMul":0.72,"trait":"草原霸主·践踏狂暴：血量低于 50% 时移速暴涨 50%，免疫减速。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"scorpion-king","emoji":"🦂","name":"沙暴蝎皇","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"沙漠霸主·尾针剧毒：抵达城墙额外扣 2 颗心，火雨伤害减半。","ability":"venom","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"whale-king","emoji":"🐋","name":"深海鲸王","element":"memory","hpMul":3,"speedMul":0.58,"trait":"深海霸主·鲸歌自愈：每秒回复 1% 血量，免疫减速且火雨减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"bat-king","emoji":"🦇","name":"情感蝠王","element":"emotion","hpMul":3,"speedMul":0.9,"trait":"洞穴霸主·情感掠袭：抵达城墙偷走 5 金币，免疫减速与眩晕。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"leviathan-croc","emoji":"🐊","name":"深渊巨鳄","element":"reason","hpMul":3,"speedMul":0.74,"trait":"湖泊霸主·铁甲鳞皮：受到伤害 -40%，免疫减速。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"sky-eagle","emoji":"🦅","name":"理性鹰王","element":"reason","hpMul":3,"speedMul":0.95,"trait":"天空霸主·俯冲鹰啸：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"cosmic-core","emoji":"👾","name":"星核领主","element":"reason","hpMul":3,"speedMul":0.7,"trait":"宇宙霸主·星核回响：每秒回复 1% 血量，火雨减半且免疫弱点标记。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"treant-king","emoji":"🌳","name":"古木巨灵","element":"memory","hpMul":3,"speedMul":0.6,"trait":"森林霸主·巨木镇守：受到伤害 -35%，免疫减速、眩晕与弱点标记。","ability":"armor","abilityValue":0.35,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"mars-king","emoji":"👹","name":"火星霸主","element":"emotion","hpMul":3,"speedMul":0.8,"trait":"火星霸主·赤焰暴怒：血量低于 50% 时移速暴涨 60%，火雨伤害减半。","ability":"berserk","abilityValue":0.6,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"abyss-king","emoji":"🐙","name":"深渊霸主","element":"memory","hpMul":3,"speedMul":0.7,"trait":"深渊霸主·暗流涌动：每秒回复 1% 血量，抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"lava-king","emoji":"🔥","name":"熔岩君主","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"熔岩君主·岩浆护体：受到伤害 -40%，免疫减速且火雨伤害减半。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"tundra-king","emoji":"🧊","name":"冰原女王","element":"memory","hpMul":3,"speedMul":0.75,"trait":"冰原女王·极寒领域：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"bridge-king","emoji":"🧠","name":"星舰主脑","element":"reason","hpMul":3,"speedMul":0.8,"trait":"舰桥霸主·全息幻影：每秒回复 1% 血量，免疫眩晕与弱点标记。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"stage-king","emoji":"🎩","name":"舞台主宰","element":"emotion","hpMul":3,"speedMul":0.85,"trait":"舞台霸主·谢幕重击：抵达城墙额外扣 2 颗心，免疫减速。情感属性，不参与属性克制。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true,"flipX":true},{"id":"plateau-king","emoji":"🦅","name":"雪峰鹰王","element":"memory","hpMul":3,"speedMul":0.7,"trait":"高原霸主·山岳之力：受到伤害 -40%，免疫减速与眩晕。","ability":"armor","abilityValue":0.4,"resist":[],"defense":[{"element":"memory","pct":25}],"isBoss":true},{"id":"moon-king","emoji":"🌑","name":"月宫领主","element":"reason","hpMul":3,"speedMul":0.75,"trait":"月球霸主·月华回响：抵达城墙偷走 5 金币，火雨伤害减半。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true},{"id":"thunder-king","emoji":"⛈️","name":"雷霆君主","element":"emotion","hpMul":3,"speedMul":0.78,"trait":"雷云霸主·万雷轰鸣：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true},{"id":"wulin-king","emoji":"🥋","name":"武林盟主","element":"reason","hpMul":3,"speedMul":0.8,"trait":"武林霸主·内力爆发：血量低于 50% 时移速暴涨 50%，免疫眩晕。","ability":"berserk","abilityValue":0.5,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true,"flipX":true},{"id":"heaven-king","emoji":"⛪","name":"天堂之主","element":"reason","hpMul":3,"speedMul":0.78,"trait":"天堂霸主·圣光裁决：抵达城墙额外扣 2 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":2,"resist":[],"defense":[{"element":"reason","pct":25}],"isBoss":true,"flipX":true},{"id":"backstage-king","emoji":"🎬","name":"幕后黑手","element":"emotion","hpMul":3,"speedMul":0.82,"trait":"幕后霸主·终幕降临：抵达城墙偷走 5 金币，免疫减速与眩晕。","ability":"steal","abilityValue":5,"resist":[],"defense":[{"element":"emotion","pct":25}],"isBoss":true,"flipX":true},{"id":"elite-elephant-king","emoji":"🐘","name":"精英战象","element":"memory","hpMul":1.9,"speedMul":0.88,"trait":"草原象王麾下的战象卫队：皮糙肉厚，血量低于 50% 时移速暴涨 30%。","ability":"berserk","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-scorpion-king","emoji":"🦂","name":"精英毒蝎","element":"emotion","hpMul":1.8,"speedMul":0.95,"trait":"沙暴蝎皇的毒尾亲卫：抵达城墙额外扣 1 颗心，火雨伤害减半。","ability":"venom","abilityValue":1,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-whale-king","emoji":"🐋","name":"精英巨鲸","element":"memory","hpMul":2.0,"speedMul":0.72,"trait":"深海鲸王的巡游先锋：每秒回复 1% 血量，免疫减速。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true,"flipX":true},{"id":"elite-bat-king","emoji":"🦇","name":"精英血蝠","element":"emotion","hpMul":1.7,"speedMul":1.05,"trait":"情感蝠王的夜袭队：抵达城墙偷走 3 金币，免疫减速。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true,"flipX":true},{"id":"elite-leviathan-croc","emoji":"🐊","name":"精英巨鳄","element":"reason","hpMul":2.0,"speedMul":0.85,"trait":"深渊巨鳄的近卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-sky-eagle","emoji":"🦅","name":"精英天鹰","element":"reason","hpMul":1.7,"speedMul":1.0,"trait":"理性鹰王的先锋：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true,"flipX":true},{"id":"elite-cosmic-core","emoji":"👾","name":"精英星核","element":"reason","hpMul":1.8,"speedMul":0.85,"trait":"星核领主的碎片守卫：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-treant-king","emoji":"🌳","name":"精英古木","element":"memory","hpMul":2.1,"speedMul":0.74,"trait":"古木巨灵的枝蔓卫：受到伤害 -25%，免疫减速。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-mars-king","emoji":"👹","name":"精英炎魔","element":"emotion","hpMul":1.9,"speedMul":0.9,"trait":"火星霸主的炎兵：血量低于 50% 时移速暴涨 40%，火雨伤害减半。","ability":"berserk","abilityValue":0.4,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-abyss-king","emoji":"🐙","name":"精英巨章","element":"memory","hpMul":1.8,"speedMul":0.85,"trait":"深渊霸主的触须：每秒回复 1% 血量，火雨伤害减半。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-lava-king","emoji":"🔥","name":"精英熔岩","element":"emotion","hpMul":1.9,"speedMul":0.95,"trait":"熔岩君主的傀儡：受到伤害 -25%，免疫减速且火雨伤害减半。","ability":"armor","abilityValue":0.25,"resist":[],"defense":[{"element":"emotion","pct":15}],"isElite":true},{"id":"elite-tundra-king","emoji":"🧊","name":"精英冰姬","element":"memory","hpMul":1.8,"speedMul":0.9,"trait":"冰原女王的侍女：抵达城墙额外扣 1 颗心，免疫减速与眩晕。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-bridge-king","emoji":"🧠","name":"精英机核","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"星舰主脑的分机：每秒回复 1% 血量，免疫眩晕。","ability":"regenerate","abilityValue":0.01,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-stage-king","emoji":"🎩","name":"精英木偶","element":"reason","hpMul":1.7,"speedMul":0.95,"trait":"舞台主宰的提线偶：抵达城墙额外扣 1 颗心，免疫减速。","ability":"roar","abilityValue":1,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"elite-plateau-king","emoji":"🦅","name":"精英雪雕","element":"memory","hpMul":1.9,"speedMul":0.85,"trait":"雪峰鹰王的座骑：受到伤害 -30%，免疫减速与眩晕。","ability":"armor","abilityValue":0.3,"resist":[],"defense":[{"element":"memory","pct":15}],"isElite":true},{"id":"elite-moon-king","emoji":"🌑","name":"精英月妖","element":"reason","hpMul":1.8,"speedMul":0.9,"trait":"月宫领主的信使：抵达城墙偷走 3 金币，火雨伤害减半。","ability":"steal","abilityValue":3,"resist":[],"defense":[{"element":"reason","pct":15}],"isElite":true},{"id":"training-dummy","emoji":"🎯","name":"训练假人","element":"reason","hpMul":1,"speedMul":0,"trait":"训练假人：站在原地不动，只用来统计各方输出。","static":true},{"id":"punish-dog","emoji":"🐕","name":"恶犬","element":"reason","hpMul":0.5,"speedMul":1.9,"trait":"跑得飞快但很脆的惩罚恶犬；如今答题金币不足时不再放出，改为自身短暂受罚。","defense":[{"element":"reason","pct":5}]}];

/* ---------- 数据层：题库 ---------- */
const QUESTIONS = [{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第一单元 万物有灵","题干":"《白鹭》的作者是（ ）。","选项A":"郭沫若","选项B":"巴金","选项C":"老舍","选项D":"叶圣陶","答案":"A","解析":"《白鹭》是郭沫若的散文。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第一单元 万物有灵","题干":"《白鹭》中「色素的配合，身段的大小，一切都是（ ）」。","选项A":"美丽的","选项B":"奇怪的","选项C":"独特的","选项D":"适宜的","答案":"D","解析":"课文说白鹭一切都很适宜。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第一单元 万物有灵","题干":"《落花生》中，父亲把花生和（ ）作比较。","选项A":"梨","选项B":"葡萄","选项C":"桃子、石榴、苹果","选项D":"西瓜","答案":"C","解析":"父亲将花生与桃子、石榴、苹果对比，突出花生朴实无华。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第一单元 万物有灵","题干":"《落花生》告诉我们做人要（ ）。","选项A":"贪图享乐","选项B":"做有用的人，不要只讲体面","选项C":"爱慕虚荣","选项D":"追求外表美","答案":"B","解析":"父亲借花生教育孩子做有用的人。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第一单元 万物有灵","题干":"《桂花雨》中母亲说「这里的桂花再香，也比不上家乡院子里的桂花」，表达了（ ）。","选项A":"对家乡的思念","选项B":"对桂花的讨厌","选项C":"对杭州的喜爱","选项D":"对花的偏爱","答案":"A","解析":"母亲借桂花表达浓浓的思乡之情。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第二单元 阅读策略","题干":"《搭石》中「紧走搭石慢过桥」说明走搭石要（ ）。","选项A":"慢慢走","选项B":"跑过去","选项C":"跳过去","选项D":"走得快一些","答案":"D","解析":"搭石不好走，要走得快而稳。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第二单元 阅读策略","题干":"《将相和》中，蔺相如在渑池会上立了功，被封为（ ）。","选项A":"丞相","选项B":"大夫","选项C":"上卿","选项D":"大将","答案":"C","解析":"渑池会后蔺相如被封为上卿。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第二单元 阅读策略","题干":"《什么比猎豹的速度更快》中，速度最快的是（ ）。","选项A":"猎豹","选项B":"光","选项C":"流星体","选项D":"火箭","答案":"B","解析":"课文按速度从慢到快排列，光速最快。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第二单元 阅读策略","题干":"《冀中的地道战》中，地道的主要作用是（ ）。","选项A":"坚持游击战争","选项B":"住人","选项C":"储藏粮食","选项D":"防洪","答案":"A","解析":"地道是冀中人民坚持敌后游击战争的方式。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第二单元 阅读策略","题干":"为了提高阅读速度，我们可以（ ）。","选项A":"一字一字地读","选项B":"出声朗读","选项C":"边读边抄写","选项D":"连词成句地读，不回读","答案":"D","解析":"集中注意力、连词成句地读能提高速度。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第三单元 民间故事","题干":"《猎人海力布》中，海力布为了救乡亲们，变成了（ ）。","选项A":"小鸟","选项B":"鱼","选项C":"石头","选项D":"大树","答案":"C","解析":"他说出实情救了乡亲，自己变成了石头。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第三单元 民间故事","题干":"海力布得到宝石后能（ ）。","选项A":"变大变小","选项B":"听懂动物的话","选项C":"飞上天空","选项D":"隐身","答案":"B","解析":"含着宝石能听懂动物说话，但不能对别人说。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第三单元 民间故事","题干":"《牛郎织女》中，织女每年（ ）与牛郎相会一次。","选项A":"七月初七","选项B":"正月十五","选项C":"八月十五","选项D":"五月初五","答案":"A","解析":"七夕节源于牛郎织女鹊桥相会的传说。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第三单元 民间故事","题干":"民间故事的特点是（ ）。","选项A":"记录真实历史","选项B":"科学说明","选项C":"抒情散文","选项D":"口耳相传，想象丰富","答案":"D","解析":"民间故事由人们口头流传，充满想象。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第三单元 民间故事","题干":"《牛郎织女》中，牛郎最亲密的伙伴是（ ）。","选项A":"小狗","选项B":"老羊","选项C":"老牛","选项D":"老马","答案":"C","解析":"老牛帮牛郎娶了织女，是牛郎的伙伴。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第四单元 家国情怀","题干":"《圆明园的毁灭》中，毁灭圆明园的是（ ）。","选项A":"沙俄军队","选项B":"英法联军","选项C":"日本军队","选项D":"八国联军","答案":"B","解析":"1860年英法联军侵入北京，火烧圆明园。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第四单元 家国情怀","题干":"《圆明园的毁灭》表达了作者（ ）的感情。","选项A":"对祖国文化瑰宝被毁的痛惜","选项B":"对圆明园的向往","选项C":"对侵略者的羡慕","选项D":"对皇帝的赞美","答案":"A","解析":"作者痛惜圆明园的毁灭，激发不忘国耻的情感。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第四单元 家国情怀","题干":"《少年中国说（节选）》的作者是（ ）。","选项A":"鲁迅","选项B":"严复","选项C":"康有为","选项D":"梁启超","答案":"D","解析":"这是梁启超的名篇，寄望少年中国。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第四单元 家国情怀","题干":"「红日初升，其道大光」在文中象征（ ）。","选项A":"光明节","选项B":"白天来临","选项C":"少年中国的美好前景","选项D":"夕阳西下","答案":"C","解析":"用红日初升比喻少年中国前途远大。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第四单元 家国情怀","题干":"「我劝天公重抖擞，不拘一格降人才」的作者是（ ）。","选项A":"王安石","选项B":"龚自珍","选项C":"陆游","选项D":"林则徐","答案":"B","解析":"这是龚自珍《己亥杂诗》中的诗句。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第五单元 说明文","题干":"《太阳》一文主要运用了（ ）等说明方法。","选项A":"列数字、作比较、举例子","选项B":"比喻、拟人","选项C":"排比、反复","选项D":"夸张","答案":"A","解析":"课文用列数字、作比较、举例子等方法说明太阳。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第五单元 说明文","题干":"「太阳离我们约有一亿五千万千米远」用了（ ）的说明方法。","选项A":"打比方","选项B":"作比较","选项C":"分类别","选项D":"列数字","答案":"D","解析":"用具体数字说明太阳离地球的距离。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第五单元 说明文","题干":"《松鼠》一文的语言特点是（ ）。","选项A":"深奥难懂","选项B":"简单幼稚","选项C":"生动活泼","选项D":"枯燥无味","答案":"C","解析":"布封笔下的松鼠形象生动，语言活泼。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第五单元 说明文","题干":"《太阳》中「没有太阳，就没有我们这个美丽可爱的世界」说明（ ）。","选项A":"太阳会消失","选项B":"太阳与人类关系密切","选项C":"太阳很美丽","选项D":"世界因太阳而毁灭","答案":"B","解析":"结尾点明太阳和人类关系十分密切。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第五单元 说明文","题干":"写说明文时，恰当使用说明方法能使文章（ ）。","选项A":"更准确、更清楚","选项B":"更抒情","选项C":"更简短","选项D":"更曲折","答案":"A","解析":"说明方法让被说明的事物更准确清楚。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第六单元 父母之爱","题干":"《慈母情深》中，母亲在（ ）工作。","选项A":"安静的办公室","选项B":"学校","选项C":"田里","选项D":"噪声震耳欲聋的工厂","答案":"D","解析":"母亲在嘈杂的缝纫工厂辛苦工作。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第六单元 父母之爱","题干":"《慈母情深》中，「我」想买（ ）。","选项A":"一件新衣服","选项B":"一双鞋","选项C":"一本《青年近卫军》","选项D":"一支钢笔","答案":"C","解析":"「我」想要一本《青年近卫军》，母亲给了钱。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第六单元 父母之爱","题干":"《父爱之舟》以（ ）为线索回忆父亲。","选项A":"一匹马","选项B":"一只小船","选项C":"一辆汽车","选项D":"一列火车","答案":"B","解析":"课文以梦中出现的小船为线索回忆父爱。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第六单元 父母之爱","题干":"《「精彩极了」和「糟糕透了」》中，母亲的评价是（ ）。","选项A":"「精彩极了」","选项B":"「糟糕透了」","选项C":"两者都不是","选项D":"两者都有","答案":"A","解析":"母亲总是鼓励，说「精彩极了」。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第六单元 父母之爱","题干":"面对父母鼓励和批评两种不同的爱，我们应该（ ）。","选项A":"只听母亲的","选项B":"只听父亲的","选项C":"都不理会","选项D":"正确看待两种爱","答案":"D","解析":"鼓励和提醒都是爱，要正确对待。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第七单元 四时景物","题干":"《四季之美》的作者是日本作家（ ）。","选项A":"安徒生","选项B":"冰心","选项C":"清少纳言","选项D":"川端康成","答案":"C","解析":"课文选自清少纳言的《枕草子》。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第七单元 四时景物","题干":"《四季之美》中，作者认为春天最美的是（ ）。","选项A":"夜晚","选项B":"黎明","选项C":"中午","选项D":"傍晚","答案":"B","解析":"课文说春天最美是黎明，天空泛起鱼肚白。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第七单元 四时景物","题干":"《鸟的天堂》的作者是（ ）。","选项A":"巴金","选项B":"老舍","选项C":"郭沫若","选项D":"许地山","答案":"A","解析":"《鸟的天堂》是巴金的名篇。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第七单元 四时景物","题干":"「那翠绿的颜色，明亮地照耀着我们的眼睛」写出了大榕树的（ ）。","选项A":"枯萎","选项B":"高大阴暗","选项C":"凋零","选项D":"生机勃勃","答案":"D","解析":"翠绿的颜色充满生命力。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第七单元 四时景物","题干":"《山居秋暝》中「空山新雨后，天气晚来秋」的作者是（ ）。","选项A":"杜甫","选项B":"孟浩然","选项C":"王维","选项D":"李白","答案":"C","解析":"这是王维的五言律诗。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第八单元 读书明智","题干":"「敏而好学，不耻下问」出自（ ）。","选项A":"《中庸》","选项B":"《论语》","选项C":"《孟子》","选项D":"《大学》","答案":"B","解析":"这是《论语》中孔子的话。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第八单元 读书明智","题干":"朱熹认为读书要「三到」，指的是（ ）。","选项A":"心到、眼到、口到","选项B":"手到、眼到、心到","选项C":"耳到、眼到、口到","选项D":"心到、手到、口到","答案":"A","解析":"朱熹说读书有三到：心到、眼到、口到。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第八单元 读书明智","题干":"《忆读书》的作者是（ ）。","选项A":"巴金","选项B":"老舍","选项C":"杨绛","选项D":"冰心","答案":"D","解析":"《忆读书》是冰心回忆读书经历的文章。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第八单元 读书明智","题干":"冰心认为「读书好，多读书，（ ）」。","选项A":"读古书","选项B":"读厚书","选项C":"读好书","选项D":"读新书","答案":"C","解析":"冰心总结为「读书好，多读书，读好书」。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"五年级上册","单元":"第八单元 读书明智","题干":"《我的「长生果」》中，「长生果」指的是（ ）。","选项A":"水果","选项B":"书","选项C":"花生","选项D":"药品","答案":"B","解析":"作者把书比作「长生果」，说明书的作用。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第一单元 触摸自然","题干":"《草原》的作者是（ ）。","选项A":"老舍","选项B":"巴金","选项C":"郭沫若","选项D":"叶圣陶","答案":"A","解析":"《草原》是老舍访问内蒙古时写的散文。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第一单元 触摸自然","题干":"《草原》中「在天底下，一碧千里，而并不茫茫」写出了草原（ ）的特点。","选项A":"干旱荒凉","选项B":"炎热","选项C":"寒冷","选项D":"辽阔碧绿","答案":"D","解析":"「一碧千里」写出草原的辽阔碧绿。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第一单元 触摸自然","题干":"《丁香结》中「芭蕉不展丁香结」写出了丁香（ ）的特点。","选项A":"花朵很大","选项B":"花期很长","选项C":"花蕾密布如结","选项D":"花香浓郁","答案":"C","解析":"「丁香结」指丁香花蕾密布，如同愁结。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第一单元 触摸自然","题干":"《花之歌》的作者是（ ）。","选项A":"普希金","选项B":"纪伯伦","选项C":"泰戈尔","选项D":"安徒生","答案":"B","解析":"《花之歌》是黎巴嫩诗人纪伯伦的作品。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第一单元 触摸自然","题干":"《西江月·夜行黄沙道中》「稻花香里说丰年，听取蛙声一片」的作者是（ ）。","选项A":"辛弃疾","选项B":"苏轼","选项C":"李白","选项D":"王安石","答案":"A","解析":"这是辛弃疾的词作。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第二单元 革命岁月","题干":"《七律·长征》中「五岭逶迤腾细浪」把五岭比作（ ）。","选项A":"泥丸","选项B":"巨龙","选项C":"长城","选项D":"细浪","答案":"D","解析":"把连绵的五岭比作翻腾的细浪。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第二单元 革命岁月","题干":"《狼牙山五壮士》中，五壮士最后的选择是（ ）。","选项A":"躲藏","选项B":"逃跑","选项C":"跳下悬崖","选项D":"投降","答案":"C","解析":"五壮士完成任务后英勇跳崖。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第二单元 革命岁月","题干":"《开国大典》中「中华人民共和国中央人民政府今天成立了」是在（ ）宣布的。","选项A":"广场中央","选项B":"天安门城楼","选项C":"人民大会堂","选项D":"中南海","答案":"B","解析":"1949年10月1日毛泽东在天安门城楼上宣告。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第二单元 革命岁月","题干":"《七律·长征》的作者是（ ）。","选项A":"毛泽东","选项B":"周恩来","选项C":"朱德","选项D":"陈毅","答案":"A","解析":"这首诗是毛泽东写的。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第二单元 革命岁月","题干":"《狼牙山五壮士》中「壮士」体现在他们（ ）。","选项A":"力气很大","选项B":"身体强壮","选项C":"穿着威武","选项D":"英勇无畏、视死如归","答案":"D","解析":"五壮士为掩护群众和部队主力，英勇跳崖。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第三单元 有目的地阅读","题干":"《竹节人》中，「我们」玩竹节人的乐趣在于（ ）。","选项A":"商店购买","选项B":"简单无聊","选项C":"自制玩具、对战有趣","选项D":"材料贵重","答案":"C","解析":"竹节人是自制的玩具，对战很有趣。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第三单元 有目的地阅读","题干":"《宇宙生命之谜》告诉我们，目前唯一被证实有生命的星球是（ ）。","选项A":"金星","选项B":"地球","选项C":"火星","选项D":"月球","答案":"B","解析":"科学家至今未在地球以外发现生命。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第三单元 有目的地阅读","题干":"《故宫博物院》按照（ ）的顺序介绍故宫。","选项A":"由南到北的空间顺序","选项B":"时间顺序","选项C":"由内到外","选项D":"事情发展顺序","答案":"A","解析":"课文按空间顺序，从天安门到神武门介绍。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第三单元 有目的地阅读","题干":"带着目的阅读时，遇到不相关的内容可以（ ）。","选项A":"逐字逐句全读","选项B":"只看图片","选项C":"抄写全文","选项D":"略过不读","答案":"D","解析":"根据阅读目的取舍内容，提高效率。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第三单元 有目的地阅读","题干":"《竹节人》中，老师没收竹节人后（ ）。","选项A":"交给了校长","选项B":"还给了学生","选项C":"自己也玩了起来","选项D":"扔掉了","答案":"C","解析":"老师没收后自己偷偷玩，很有意思。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第四单元 小说天地","题干":"《桥》中，老支书最后（ ）。","选项A":"先走了","选项B":"与儿子一起被洪水吞没","选项C":"安全撤离","选项D":"被救活了","答案":"B","解析":"老支书让群众先走，最后和儿子都被洪水吞没。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第四单元 小说天地","题干":"《桥》中，老汉把小伙子从队伍里揪出来，是因为（ ）。","选项A":"他是党员，要排在后面","选项B":"他插队","选项C":"他迟到了","选项D":"他年纪小","答案":"A","解析":"老汉要求党员排在后面，把小伙子揪出来。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第四单元 小说天地","题干":"《穷人》的作者是（ ）。","选项A":"安徒生","选项B":"契诃夫","选项C":"高尔基","选项D":"列夫·托尔斯泰","答案":"D","解析":"《穷人》是俄国作家列夫·托尔斯泰的作品。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第四单元 小说天地","题干":"《穷人》中，桑娜抱回的孩子是（ ）。","选项A":"远方亲戚的","选项B":"孤儿院的","选项C":"邻居西蒙的孩子","选项D":"渔夫的孩子","答案":"C","解析":"桑娜发现邻居西蒙去世，抱回了她的两个孩子。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第四单元 小说天地","题干":"小说一般通过（ ）刻画人物形象。","选项A":"议论说明","选项B":"语言、动作、心理等描写","选项C":"数字统计","选项D":"风景照片","答案":"B","解析":"小说通过描写人物言行心理塑造形象。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第五单元 围绕中心意思写","题干":"《夏天里的成长》是围绕（ ）这句话写的。","选项A":"夏天是万物迅速生长的季节","选项B":"秋天是收获的季节","选项C":"冬天是寒冷的季节","选项D":"春天是播种的季节","答案":"A","解析":"课文开头点明中心，写万物在夏天迅速生长。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第五单元 围绕中心意思写","题干":"《夏天里的成长》中写到了（ ）的生长。","选项A":"只有植物","选项B":"只有动物","选项C":"只有庄稼","选项D":"生物、山、地、河、人","答案":"D","解析":"课文写动植物、山河、人都在生长。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第五单元 围绕中心意思写","题干":"《盼》中「我」盼望的是（ ）。","选项A":"吃糖","选项B":"旅行","选项C":"穿上新雨衣","选项D":"放假","答案":"C","解析":"「我」盼着下雨好穿新雨衣。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第五单元 围绕中心意思写","题干":"围绕中心意思写，要（ ）。","选项A":"只写结尾","选项B":"选择能表现中心的材料","选项C":"把想到的都写上","选项D":"只写开头","答案":"B","解析":"选材要围绕中心，详略得当。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第五单元 围绕中心意思写","题干":"《盼》中「我」的心理变化是（ ）。","选项A":"盼望—失望—又盼—如愿","选项B":"平静—生气—高兴","选项C":"高兴—难过—生气","选项D":"无所谓—后悔","答案":"A","解析":"「我」盼下雨、失望又盼、最终穿上雨衣。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第六单元 保护环境","题干":"「九曲黄河万里沙，浪淘风簸自天涯」的作者是（ ）。","选项A":"李白","选项B":"杜牧","选项C":"王安石","选项D":"刘禹锡","答案":"D","解析":"这是刘禹锡《浪淘沙》中的诗句。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第六单元 保护环境","题干":"《江南春》中「南朝四百八十寺，多少楼台烟雨中」的作者是（ ）。","选项A":"王维","选项B":"苏轼","选项C":"杜牧","选项D":"刘禹锡","答案":"C","解析":"《江南春》是杜牧的诗。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第六单元 保护环境","题干":"《只有一个地球》告诉我们（ ）。","选项A":"地球很大不用保护","选项B":"要珍惜资源、保护地球","选项C":"地球资源取之不尽","选项D":"可以移居别的星球","答案":"B","解析":"课文呼吁珍惜资源，保护地球家园。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第六单元 保护环境","题干":"《青山不老》中老人坚持做的事情是（ ）。","选项A":"植树造林","选项B":"种庄稼","选项C":"养羊","选项D":"修路","答案":"A","解析":"老人在晋西北坚持植树造林，绿化荒山。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第六单元 保护环境","题干":"《三黑和土地》的作者是（ ）。","选项A":"艾青","选项B":"贺敬之","选项C":"臧克家","选项D":"苏金伞","答案":"D","解析":"《三黑和土地》是苏金伞写的诗。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第七单元 艺术之美","题干":"《文言文二则》中，锺子期把伯牙的琴声想象成（ ）。","选项A":"小溪","选项B":"雨声","选项C":"巍巍高山、汤汤流水","选项D":"瀑布","答案":"C","解析":"「巍巍乎若太山」「汤汤乎若流水」。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第七单元 艺术之美","题干":"《月光曲》的作者是（ ）。","选项A":"巴赫","选项B":"贝多芬","选项C":"莫扎特","选项D":"肖邦","答案":"B","解析":"《月光曲》传说是贝多芬创作的。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第七单元 艺术之美","题干":"《月光曲》中皮鞋匠看到的「月亮升起、微波粼粼」的景象是（ ）。","选项A":"由琴声产生的联想","选项B":"真实的月亮","选项C":"窗外的风景","选项D":"幻觉","答案":"A","解析":"课文用联想表现琴声的美妙。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第七单元 艺术之美","题干":"《京剧趣谈》中「马鞭」代替马，体现了京剧（ ）的特点。","选项A":"真实再现","选项B":"唱功高超","选项C":"脸谱丰富","选项D":"虚实相生","答案":"D","解析":"用马鞭代替马，虚实结合。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第七单元 艺术之美","题干":"「善哉乎鼓琴，巍巍乎若太山」中「善哉」的意思是（ ）。","选项A":"再来一次","选项B":"坏了","选项C":"好啊","选项D":"太好了吗","答案":"C","解析":"「善哉」是赞美之词，意为「好啊」。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第八单元 走近鲁迅","题干":"《少年闰土》中，闰土给「我」讲的新鲜事不包括（ ）。","选项A":"看跳鱼儿","选项B":"放牛","选项C":"看瓜刺猹","选项D":"雪地捕鸟","答案":"B","解析":"闰土讲了捕鸟、刺猹、拾贝、看跳鱼儿，没讲放牛。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第八单元 走近鲁迅","题干":"《好的故事》中「好的故事」指的是（ ）。","选项A":"朦胧的梦境","选项B":"真实的故事书","选项C":"电影","选项D":"传说","答案":"A","解析":"课文写的是鲁迅在朦胧中看见的美好梦境。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第八单元 走近鲁迅","题干":"《我的伯父鲁迅先生》中「碰壁」指的是（ ）。","选项A":"撞到墙上","选项B":"眼睛不好","选项C":"走路摔倒","选项D":"遭受反动势力的迫害","答案":"D","解析":"鲁迅借「碰壁」讽刺旧社会的黑暗迫害。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第八单元 走近鲁迅","题干":"《有的人》的作者是（ ）。","选项A":"郭沫若","选项B":"贺敬之","选项C":"臧克家","选项D":"艾青","答案":"C","解析":"《有的人——纪念鲁迅有感》是臧克家写的。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"六年级上册","单元":"第八单元 走近鲁迅","题干":"鲁迅的原名是（ ）。","选项A":"沈德鸿","选项B":"周树人","选项C":"周作人","选项D":"李尧棠","答案":"B","解析":"鲁迅原名周树人。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第一单元 自然风光","题干":"《观潮》描写的是（ ）的壮观景象。","选项A":"钱塘江大潮","选项B":"黄果树瀑布","选项C":"长江日出","选项D":"大海涨潮","答案":"A","解析":"课文写的是钱塘江大潮潮来前、潮来时、潮头过后的景象。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第一单元 自然风光","题干":"「浪潮越来越近，犹如千万匹白色战马齐头并进」运用了（ ）的修辞手法。","选项A":"拟人","选项B":"夸张","选项C":"排比","选项D":"比喻","答案":"D","解析":"把浪潮比作战马，是比喻。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第一单元 自然风光","题干":"《走月亮》描写的是（ ）夜晚的美景。","选项A":"海边","选项B":"沙漠","选项C":"乡村","选项D":"城市","答案":"C","解析":"课文写的是「我」和阿妈在乡间小路上走月亮的情景。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第一单元 自然风光","题干":"《繁星》的作者是（ ）。","选项A":"叶圣陶","选项B":"巴金","选项C":"老舍","选项D":"冰心","答案":"B","解析":"《繁星》选自巴金的散文，写他看星星的感受。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第一单元 自然风光","题干":"「霎时」的意思是（ ）。","选项A":"形容时间极短","选项B":"形容声音很大","选项C":"形容颜色很白","选项D":"形容范围很广","答案":"A","解析":"霎时指极短的时间，如「霎时潮头奔腾西去」。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第二单元 提问策略","题干":"《一个豆荚里的五粒豆》中第五粒豌豆发芽生长，给生病的小女孩带来了（ ）。","选项A":"许多财富","选项B":"很多朋友","选项C":"新玩具","选项D":"快乐和希望","答案":"D","解析":"小女孩看着豌豆苗长大，身体慢慢好起来，充满了快乐和希望。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第二单元 提问策略","题干":"《蝙蝠和雷达》告诉我们，雷达是模仿（ ）发明的。","选项A":"青蛙眼睛","选项B":"鸟的飞行","选项C":"蝙蝠探路","选项D":"蜻蜓翅膀","答案":"C","解析":"科学家从蝙蝠探路的方法中得到启示，发明了雷达。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第二单元 提问策略","题干":"《呼风唤雨的世纪》中，人类「呼风唤雨」依靠的是（ ）。","选项A":"风力发电","选项B":"科学技术","选项C":"神仙法术","选项D":"天气变化","答案":"B","解析":"20世纪科学技术的发展改变了人们的生活。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第二单元 提问策略","题干":"《蝴蝶的家》中「我」一直为（ ）担心。","选项A":"蝴蝶的家","选项B":"小鸟的巢","选项C":"蚂蚁的洞","选项D":"蜜蜂的窝","答案":"A","解析":"下雨时「我」为蝴蝶没有家躲雨而着急担心。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第二单元 提问策略","题干":"本单元学习的阅读策略是（ ）。","选项A":"预测故事情节","选项B":"快速默读","选项C":"边读边想象画面","选项D":"阅读时尝试从不同角度提问","答案":"D","解析":"第二单元语文要素是阅读时尝试从不同角度去思考、提出问题。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第三单元 连续观察","题干":"「横看成岭侧成峰，远近高低各不同」出自（ ）。","选项A":"《雪梅》","选项B":"《望庐山瀑布》","选项C":"《题西林壁》","选项D":"《暮江吟》","答案":"C","解析":"这是苏轼《题西林壁》中的诗句。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第三单元 连续观察","题干":"「不识庐山真面目，只缘身在此山中」蕴含的道理是（ ）。","选项A":"团结力量大","选项B":"当局者迷，旁观者清","选项C":"要珍惜时间","选项D":"要坚持不懈","答案":"B","解析":"身在山中反而看不清庐山，比喻身处其中难以看清全貌。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第三单元 连续观察","题干":"《爬山虎的脚》中，爬山虎的脚长在（ ）。","选项A":"茎上长叶柄的地方","选项B":"叶子中间","选项C":"根部","选项D":"藤的顶端","答案":"A","解析":"叶圣陶观察到爬山虎的脚长在茎上长叶柄的反面。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第三单元 连续观察","题干":"《蟋蟀的住宅》中，蟋蟀修建住宅靠的是（ ）。","选项A":"石头","选项B":"铲子","选项C":"树枝","选项D":"自己的足","答案":"D","解析":"蟋蟀用前足和后足一点点挖掘修建住宅。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第三单元 连续观察","题干":"《爬山虎的脚》的作者是（ ）。","选项A":"老舍","选项B":"许地山","选项C":"叶圣陶","选项D":"巴金","答案":"C","解析":"这篇课文是叶圣陶的观察名篇。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第四单元 神话","题干":"《盘古开天地》中，盘古的左眼变成了（ ）。","选项A":"大地","选项B":"太阳","选项C":"月亮","选项D":"星星","答案":"C","解析":"课文中盘古左眼变成太阳，右眼变成月亮。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第四单元 神话","题干":"《精卫填海》中，精卫是（ ）的小女儿变成的。","选项A":"炎帝","选项B":"龙王","选项C":"盘古","选项D":"黄帝","答案":"A","解析":"精卫是炎帝的小女儿女娃溺水后变成的鸟。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第四单元 神话","题干":"《普罗米修斯》中，普罗米修斯为人类取来了（ ）。","选项A":"粮食","选项B":"种子","选项C":"雨水","选项D":"火种","答案":"D","解析":"他从太阳神阿波罗那里取来火种，造福人类。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第四单元 神话","题干":"《女娲补天》中，女娲用来补天的是（ ）。","选项A":"泥土","选项B":"宝石","选项C":"五彩石","选项D":"金子","答案":"C","解析":"女娲炼五彩石修补了天空。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第四单元 神话","题干":"神话故事最突出的特点是（ ）。","选项A":"描写日常生活","选项B":"充满神奇的想象","选项C":"记录真实历史","选项D":"进行科学说明","答案":"B","解析":"神话是先民借助想象表达对世界的理解的故事。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第五单元 习作：把一件事写清楚","题干":"《麻雀》中，老麻雀面对猎狗的表现是（ ）。","选项A":"奋不顾身保护小麻雀","选项B":"害怕地逃走了","选项C":"冷漠地旁观","选项D":"犹豫不决","答案":"A","解析":"老麻雀像石头一样落下来，用身躯掩护小麻雀。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第五单元 习作：把一件事写清楚","题干":"《爬天都峰》中，「我」和老爷爷互相（ ），一起爬上了天都峰。","选项A":"批评","选项B":"嘲笑","选项C":"催促","选项D":"鼓舞","答案":"D","解析":"两人互相吸取力量，鼓起勇气爬上峰顶。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第五单元 习作：把一件事写清楚","题干":"把一件事写清楚，要按（ ）来写。","选项A":"外貌、语言、动作","选项B":"远近、上下、左右","选项C":"事情的起因、经过、结果","选项D":"时间、地点、人物","答案":"C","解析":"写事要交代清楚起因、经过和结果。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第五单元 习作：把一件事写清楚","题干":"写事情时把看到的、听到的、想到的写下来，能让文章（ ）。","选项A":"更加难懂","选项B":"更加生动具体","选项C":"更加简短","选项D":"更加抽象","答案":"B","解析":"把当时的所见所闻所想写清楚，事情才具体。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第五单元 习作：把一件事写清楚","题干":"《麻雀》一文主要表现了（ ）。","选项A":"母爱的伟大力量","选项B":"童年的快乐","选项C":"动物的凶猛","选项D":"登山的勇气","答案":"A","解析":"老麻雀奋不顾身救孩子，体现了母爱的力量。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第六单元 童年生活","题干":"《牛和鹅》告诉我们，看待事物要（ ）。","选项A":"只听别人怎么说","选项B":"害怕强大的事物","选项C":"欺负弱小的动物","选项D":"从不同角度观察","答案":"D","解析":"「我」对牛和鹅的态度转变说明看待事物的角度很重要。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第六单元 童年生活","题干":"《牛和鹅》中，「我」被鹅追赶时是（ ）救了「我」。","选项A":"妈妈","选项B":"同学","选项C":"金奎叔","选项D":"爸爸","答案":"C","解析":"金奎叔把鹅赶走，还告诉「我」不要怕鹅。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第六单元 童年生活","题干":"《陀螺》中，「我」的陀螺最后（ ）。","选项A":"被送人了","选项B":"战胜了大陀螺","选项C":"输给了大陀螺","选项D":"丢失了","答案":"B","解析":"「我」的小陀螺意外战胜了大陀螺，让「我」体会到快乐。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第六单元 童年生活","题干":"「人不可貌相，海水不可斗量」的意思是（ ）。","选项A":"不能只凭外表判断人","选项B":"海水太多无法测量","选项C":"人要注重外表","选项D":"海水很深","答案":"A","解析":"比喻不能只凭外表来评判一个人。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第六单元 童年生活","题干":"《一只窝囊的大老虎》中，「我」在演出中扮演的是（ ）。","选项A":"一只鹅","选项B":"一个猎人","选项C":"一只猴子","选项D":"一只老虎","答案":"D","解析":"「我」在班级演出中扮演老虎，却演得窝囊。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第七单元 家国情怀","题干":"「但使龙城飞将在，不教胡马度阴山」出自（ ）。","选项A":"《夏日绝句》","选项B":"《别董大》","选项C":"《出塞》","选项D":"《凉州词》","答案":"C","解析":"这是王昌龄《出塞》中的名句。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第七单元 家国情怀","题干":"《为中华之崛起而读书》中，周恩来立志读书是因为（ ）。","选项A":"老师的布置","选项B":"看到中华不振","选项C":"想当大官","选项D":"父母的要求","答案":"B","解析":"他在租界看到中华不振，立志为振兴中华读书。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第七单元 家国情怀","题干":"《梅兰芳蓄须》中，梅兰芳蓄须是为了（ ）。","选项A":"拒绝为日本人演戏","选项B":"保暖","选项C":"爱美","选项D":"遵守家规","答案":"A","解析":"他蓄须明志，宁可失业也不给日本人演出。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第七单元 家国情怀","题干":"《延安，我把你追寻》中，「延安」象征着（ ）。","选项A":"美丽风景","选项B":"现代都市","选项C":"童年生活","选项D":"革命精神","答案":"D","解析":"诗中延安代表自力更生、艰苦奋斗的革命精神。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第七单元 家国情怀","题干":"「生当作人杰，死亦为鬼雄」的作者是（ ）。","选项A":"苏轼","选项B":"陆游","选项C":"李清照","选项D":"王昌龄","答案":"C","解析":"这是李清照《夏日绝句》中的诗句。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第八单元 历史传说故事","题干":"《王戎不取道旁李》中，王戎不取李子的原因是（ ）。","选项A":"树太高够不着","选项B":"路边树上还有很多李子，说明是苦李","选项C":"李子太小","选项D":"不喜欢吃李子","答案":"B","解析":"王戎根据「树在道边而多子」推断出李子是苦的。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第八单元 历史传说故事","题干":"《王戎不取道旁李》中，王戎是（ ）时期的人。","选项A":"晋朝","选项B":"唐朝","选项C":"汉朝","选项D":"宋朝","答案":"A","解析":"王戎是西晋时期的名士，「竹林七贤」之一。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第八单元 历史传说故事","题干":"《西门豹治邺》中，西门豹用（ ）的办法惩治了巫婆和官绅。","选项A":"罚款","选项B":"关进监狱","选项C":"打板子","选项D":"把他们扔进河里","答案":"D","解析":"西门豹将巫婆和官绅头子扔进漳河，破除迷信。","难度":"容易"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第八单元 历史传说故事","题干":"《西门豹治邺》中，邺县田地荒芜、人烟稀少的原因是（ ）。","选项A":"洪水泛滥","选项B":"战争频繁","选项C":"河伯娶妻、官绅逼迫","选项D":"连年天旱","答案":"C","解析":"巫婆和官绅借河伯娶妻搜刮钱财，逼得百姓逃荒。","难度":"中等"},{"科目":"语文","版本":"统编版2024","年级":"四年级上册","单元":"第八单元 历史传说故事","题干":"《扁鹊治病》这个故事告诉我们（ ）。","选项A":"要按时吃饭","选项B":"要防微杜渐，及时听取劝告","选项C":"要相信医生","选项D":"要多锻炼身体","答案":"B","解析":"蔡桓侯讳疾忌医，小病拖成大病，说明要正视问题。","难度":"中等"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"比较大小：53224 ○ 53279，应填（ ）。","选项A":"无法比较","选项B":"<","选项C":">","选项D":"=","答案":"B","解析":"53224 小于 53279，位数相同时从高位比起。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"5418702 是（ ）位数。","选项A":"8","选项B":"6","选项C":"9","选项D":"7","答案":"D","解析":"5418702 共有 7 个数字，是 7 位数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"把 539637 四舍五入到万位约是（ ）。","选项A":"53万","选项B":"54万","选项C":"540万","选项D":"55万","答案":"B","解析":"539637 的千位决定进位，约 54万。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"16152298 中，从右往左第 7 位上的数字是（ ）。","选项A":"8","选项B":"7","选项C":"6","选项D":"9","答案":"C","解析":"16152298 从右往左：个、十、百、千、万……第 7 位是 6。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"把 250000 改写成用「万」作单位的数是（ ）。","选项A":"250万","选项B":"25万","选项C":"250000","选项D":"25十万","答案":"B","解析":"250000 = 25万。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"把 60000 改写成用「万」作单位的数是（ ）。","选项A":"6十万","选项B":"60000","选项C":"60万","选项D":"6万","答案":"D","解析":"60000 = 6万。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"比较大小：80809 ○ 80115，应填（ ）。","选项A":"无法比较","选项B":">","选项C":"<","选项D":"=","答案":"B","解析":"80809 大于 80115，位数相同时从高位比起。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"9449085 是（ ）位数。","选项A":"7","选项B":"6","选项C":"9","选项D":"8","答案":"A","解析":"9449085 共有 7 个数字，是 7 位数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"比较大小：16801 ○ 17215，应填（ ）。","选项A":"=","选项B":"<","选项C":">","选项D":"无法比较","答案":"B","解析":"16801 小于 17215，位数相同时从高位比起。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第一单元 认识更大的数","题干":"把 530000 改写成用「万」作单位的数是（ ）。","选项A":"53万","选项B":"530万","选项C":"530000","选项D":"53十万","答案":"A","解析":"530000 = 53万。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"钟面上 9 时整，时针与分针所成的角是（ ）°。","选项A":"90","选项B":"60","选项C":"120","选项D":"270","答案":"A","解析":"9 时整，两针相差 3 大格，每大格 30°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"直角再加上 80° 的角，一共是（ ）°。","选项A":"100","选项B":"10","选项C":"80","选项D":"170","答案":"D","解析":"90°+80°=170°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"直角再加上 30° 的角，一共是（ ）°。","选项A":"60","选项B":"150","选项C":"30","选项D":"120","答案":"D","解析":"90°+30°=120°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"1 个周角等于（ ）个直角。","选项A":"6","选项B":"2","选项C":"3","选项D":"4","答案":"D","解析":"周角 360°，直角 90°，360÷90=4。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"100° 的角是（ ）。","选项A":"锐角","选项B":"直角","选项C":"钝角","选项D":"平角","答案":"C","解析":"100° 在 90°～180° 之间，是钝角。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"钟面上 3 时整，时针与分针所成的角是（ ）°。","选项A":"90","选项B":"60","选项C":"120","选项D":"270","答案":"A","解析":"3 时整，两针相差 3 大格，每大格 30°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"直角再加上 70° 的角，一共是（ ）°。","选项A":"110","选项B":"160","选项C":"70","选项D":"20","答案":"B","解析":"90°+70°=160°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"150° 的角是（ ）。","选项A":"直角","选项B":"锐角","选项C":"钝角","选项D":"平角","答案":"C","解析":"150° 在 90°～180° 之间，是钝角。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"179° 的角是（ ）。","选项A":"平角","选项B":"锐角","选项C":"直角","选项D":"钝角","答案":"D","解析":"179° 在 90°～180° 之间，是钝角。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第二单元 线与角","题干":"直角再加上 60° 的角，一共是（ ）°。","选项A":"30","选项B":"150","选项C":"60","选项D":"120","答案":"B","解析":"90°+60°=150°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"509 × 30 =（ ）。","选项A":"15270","选项B":"15240","选项C":"15779","选项D":"1527","答案":"A","解析":"509×30=15270，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"231 × 95 =（ ）。","选项A":"22176","选项B":"21945","选项C":"21850","选项D":"2079","答案":"B","解析":"231×95=21945，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"895 × 74 =（ ）。","选项A":"6265","选项B":"66230","选项C":"67125","选项D":"66156","答案":"B","解析":"895×74=66230，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"591 × 71 =（ ）。","选项A":"41961","选项B":"4137","选项C":"42552","选项D":"41890","答案":"A","解析":"591×71=41961，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"286 × 39 =（ ）。","选项A":"11440","选项B":"858","选项C":"11154","选项D":"11115","答案":"C","解析":"286×39=11154，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"907 × 18 =（ ）。","选项A":"16326","选项B":"17233","选项C":"907","选项D":"16308","答案":"A","解析":"907×18=16326，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"427 × 98 =（ ）。","选项A":"3843","选项B":"41748","选项C":"42273","选项D":"41846","答案":"D","解析":"427×98=41846，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"710 × 93 =（ ）。","选项A":"66030","选项B":"6390","选项C":"65937","选项D":"66740","答案":"A","解析":"710×93=66030，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"616 × 79 =（ ）。","选项A":"49280","选项B":"4312","选项C":"48664","选项D":"48585","答案":"C","解析":"616×79=48664，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第三单元 乘法","题干":"714 × 32 =（ ）。","选项A":"22848","选项B":"23562","选项C":"2142","选项D":"22816","答案":"A","解析":"714×32=22848，注意用十位上的数去乘时积的末位要与十位对齐。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"4 × 4 × 13 =（ ）。","选项A":"68","选项B":"29","选项C":"208","选项D":"224","答案":"C","解析":"先算 4×4=16，再乘 13，得 208。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"4 × 8 × 7 =（ ）。","选项A":"39","选项B":"60","选项C":"256","选项D":"224","答案":"D","解析":"先算 4×8=32，再乘 7，得 224。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"125 × 4 × 19 =（ ）。","选项A":"9500","选项B":"519","选项C":"2875","选项D":"10000","答案":"A","解析":"先算 125×4=500，再乘 19，得 9500。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"99 × 12 用简便方法计算，结果是（ ）。","选项A":"1200","选项B":"1188","选项C":"1100","选项D":"1212","答案":"B","解析":"99×12=(100-1)×12=1200-12=1188。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"99 × 34 用简便方法计算，结果是（ ）。","选项A":"3366","选项B":"3300","选项C":"3434","选项D":"3400","答案":"A","解析":"99×34=(100-1)×34=3400-34=3366。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"99 × 37 用简便方法计算，结果是（ ）。","选项A":"3737","选项B":"3600","选项C":"3663","选项D":"3700","答案":"C","解析":"99×37=(100-1)×37=3700-37=3663。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"125 × 8 × 18 =（ ）。","选项A":"18000","选项B":"1018","选项C":"3250","选项D":"19000","答案":"A","解析":"先算 125×8=1000，再乘 18，得 18000。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"4 × 8 × 9 =（ ）。","选项A":"68","选项B":"288","选项C":"320","选项D":"41","答案":"B","解析":"先算 4×8=32，再乘 9，得 288。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"5 × (33 + 4) =（ ）。","选项A":"152","选项B":"186","选项C":"169","选项D":"185","答案":"D","解析":"乘法分配律：5×33+5×4=165+20=185。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第四单元 运算律","题干":"3 × (36 + 4) =（ ）。","选项A":"156","选项B":"121","选项C":"120","选项D":"112","答案":"C","解析":"乘法分配律：3×36+3×4=108+12=120。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (7,5) 表示第几列第几行？（ ）","选项A":"第7列第5行","选项B":"第7行第5列","选项C":"第5列第7行","选项D":"第8列第5行","答案":"A","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"教室座位中，小明坐在第 7 列第 1 行，用数对表示是（ ）。","选项A":"(7,2)","选项B":"(8,1)","选项C":"(1,7)","选项D":"(7,1)","答案":"D","解析":"数对先写列，再写行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"教室座位中，小明坐在第 2 列第 8 行，用数对表示是（ ）。","选项A":"(8,2)","选项B":"(2,9)","选项C":"(2,8)","选项D":"(3,8)","答案":"C","解析":"数对先写列，再写行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"教室座位中，小明坐在第 7 列第 2 行，用数对表示是（ ）。","选项A":"(7,3)","选项B":"(2,7)","选项C":"(8,2)","选项D":"(7,2)","答案":"D","解析":"数对先写列，再写行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"教室座位中，小明坐在第 4 列第 5 行，用数对表示是（ ）。","选项A":"(4,5)","选项B":"(5,5)","选项C":"(5,4)","选项D":"(4,6)","答案":"A","解析":"数对先写列，再写行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (5,2) 表示第几列第几行？（ ）","选项A":"第2列第5行","选项B":"第5行第2列","选项C":"第6列第2行","选项D":"第5列第2行","答案":"D","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (6,7) 表示第几列第几行？（ ）","选项A":"第6列第7行","选项B":"第7列第7行","选项C":"第6行第7列","选项D":"第7列第6行","答案":"A","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (6,8) 表示第几列第几行？（ ）","选项A":"第8列第6行","选项B":"第7列第8行","选项C":"第6列第8行","选项D":"第6行第8列","答案":"C","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (8,7) 表示第几列第几行？（ ）","选项A":"第7列第8行","选项B":"第8列第7行","选项C":"第8行第7列","选项D":"第9列第7行","答案":"B","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第五单元 方向与位置","题干":"数对 (1,7) 表示第几列第几行？（ ）","选项A":"第2列第7行","选项B":"第1行第7列","选项C":"第1列第7行","选项D":"第7列第1行","答案":"C","解析":"数对 (列, 行)，前一个数是列。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"3071 ÷ 83 的商是（ ），余数是（ ）。","选项A":"商38余0","选项B":"商37余0","选项C":"商37余1","选项D":"商36余0","答案":"B","解析":"83×37=3071，3071-3071=0，所以商 37 余 0。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"942 ÷ 35 的商是（ ），余数是（ ）。","选项A":"商26余32","选项B":"商26余33","选项C":"商25余3","选项D":"商27余32","答案":"A","解析":"35×26=910，942-910=32，所以商 26 余 32。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"515 ÷ 17 的商是（ ），余数是（ ）。","选项A":"商30余6","选项B":"商29余12","选项C":"商30余5","选项D":"商31余5","答案":"C","解析":"17×30=510，515-510=5，所以商 30 余 5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"319 ÷ 30 的商是（ ），余数是（ ）。","选项A":"商9余11","选项B":"商10余20","选项C":"商11余19","选项D":"商10余19","答案":"D","解析":"30×10=300，319-300=19，所以商 10 余 19。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"566 ÷ 43 的商是（ ），余数是（ ）。","选项A":"商14余7","选项B":"商12余36","选项C":"商13余8","选项D":"商13余7","答案":"D","解析":"43×13=559，566-559=7，所以商 13 余 7。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"752 ÷ 73 的商是（ ），余数是（ ）。","选项A":"商9余51","选项B":"商10余23","选项C":"商11余22","选项D":"商10余22","答案":"D","解析":"73×10=730，752-730=22，所以商 10 余 22。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"844 ÷ 35 的商是（ ），余数是（ ）。","选项A":"商23余31","选项B":"商25余4","选项C":"商24余5","选项D":"商24余4","答案":"D","解析":"35×24=840，844-840=4，所以商 24 余 4。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"1433 ÷ 87 的商是（ ），余数是（ ）。","选项A":"商17余41","选项B":"商16余41","选项C":"商15余46","选项D":"商16余42","答案":"B","解析":"87×16=1392，1433-1392=41，所以商 16 余 41。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"1745 ÷ 66 的商是（ ），余数是（ ）。","选项A":"商27余29","选项B":"商26余29","选项C":"商26余30","选项D":"商25余37","答案":"B","解析":"66×26=1716，1745-1716=29，所以商 26 余 29。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第六单元 除法","题干":"439 ÷ 15 的商是（ ），余数是（ ）。","选项A":"商28余11","选项B":"商29余4","选项C":"商29余5","选项D":"商30余4","答案":"B","解析":"15×29=435，439-435=4，所以商 29 余 4。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"收入 43 元记作 +43 元，那么支出 33 元记作（ ）。","选项A":"-33元","选项B":"33元","选项C":"-43元","选项D":"+33元","答案":"A","解析":"支出与收入相反，记作负数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"零下 15 ℃ 记作（ ）。","选项A":"-15℃","选项B":"15℃","选项C":"-16℃","选项D":"+15℃","答案":"A","解析":"零下用负数，记作 -15℃。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"比较大小：-8 ○ -10，应填（ ）。","选项A":"不能比较","选项B":"<","选项C":">","选项D":"=","答案":"C","解析":"负数比较，绝对值大的反而小。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"零下 3 ℃ 记作（ ）。","选项A":"-4℃","选项B":"3℃","选项C":"-3℃","选项D":"+3℃","答案":"C","解析":"零下用负数，记作 -3℃。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"收入 64 元记作 +64 元，那么支出 54 元记作（ ）。","选项A":"54元","选项B":"-64元","选项C":"+54元","选项D":"-54元","答案":"D","解析":"支出与收入相反，记作负数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"比较大小：-5 ○ -11，应填（ ）。","选项A":">","选项B":"=","选项C":"不能比较","选项D":"<","答案":"A","解析":"负数比较，绝对值大的反而小。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"比较大小：-1 ○ -14，应填（ ）。","选项A":"不能比较","选项B":"<","选项C":"=","选项D":">","答案":"D","解析":"负数比较，绝对值大的反而小。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"零下 7 ℃ 记作（ ）。","选项A":"+7℃","选项B":"-8℃","选项C":"7℃","选项D":"-7℃","答案":"D","解析":"零下用负数，记作 -7℃。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"海拔高度比海平面低 42 米，记作（ ）。","选项A":"42米","选项B":"+42米","选项C":"-52米","选项D":"-42米","答案":"D","解析":"低于海平面用负数表示。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第七单元 生活中的负数","题干":"零下 10 ℃ 记作（ ）。","选项A":"10℃","选项B":"+10℃","选项C":"-11℃","选项D":"-10℃","答案":"D","解析":"零下用负数，记作 -10℃。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"袋子里有 5 个红球、1 个白球，任意摸一个，摸到（ ）的可能性大。","选项A":"白球","选项B":"无法确定","选项C":"一样大","选项D":"红球","答案":"D","解析":"红球数量多，摸到的可能性大。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"掷一个正方体骰子（1～6），掷出的点数（ ）。","选项A":"一定是6","选项B":"可能是1～6中的任意一个","选项C":"不可能是3","选项D":"一定是1","答案":"B","解析":"骰子每个面都可能朝上。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"太阳从东方升起，这件事是（ ）。","选项A":"可能发生","选项B":"偶尔发生","选项C":"不可能发生","选项D":"一定发生","答案":"D","解析":"必然事件。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"袋子里有 6 个黄球和 2 个绿球，摸到黄球的可能性（ ）。","选项A":"比绿球小","选项B":"一定摸到黄球","选项C":"和绿球一样大","选项D":"比绿球大","答案":"D","解析":"数量多的那种球更容易摸到。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"掷一枚硬币，正面朝上这件事（ ）。","选项A":"必然发生","选项B":"不可能发生","选项C":"可能发生","选项D":"一定发生","答案":"C","解析":"正面、反面都有可能。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"盒子里全是苹果，任意摸一个，摸到梨是（ ）。","选项A":"不可能","选项B":"可能","选项C":"一定","选项D":"很可能","答案":"A","解析":"盒中没有梨。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"明天会下雨，这件事（ ）。","选项A":"可能发生","选项B":"必然发生","选项C":"一定发生","选项D":"不可能发生","答案":"A","解析":"天气变化是不确定的。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"转盘上红色占 3 格、蓝色占 1 格，指针停在红色区域的可能性（ ）。","选项A":"为0","选项B":"一样大","选项C":"更大","选项D":"更小","答案":"C","解析":"红色区域面积更大。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"袋中只有 4 个红球，摸出的是红球，这件事（ ）。","选项A":"不可能发生","选项B":"无法判断","选项C":"一定发生","选项D":"可能发生","答案":"C","解析":"只有红球，必然摸到红球。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"四年级上册","单元":"第八单元 可能性","题干":"石头、剪刀、布游戏中，你出石头，对方出剪刀（ ）。","选项A":"不可能发生","选项B":"一定发生","选项C":"可能发生","选项D":"必然发生","答案":"C","解析":"对方可能出石头、剪刀或布。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"比较大小：7.9 ○ 7.8，应填（ ）。","选项A":">","选项B":"=","选项C":"<","选项D":"无法比较","答案":"A","解析":"从整数部分开始，逐位比较。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"86.12 - 18.67 =（ ）。","选项A":"67.35","选项B":"67.45","选项C":"104.79","选项D":"68.45","答案":"B","解析":"小数点对齐后相减，得 67.45。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"22.34 + 18.2 =（ ）。","选项A":"40.54","选项B":"4.15","选项C":"39.54","选项D":"40.64","答案":"A","解析":"小数加减法要把小数点对齐，结果 40.54。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"比较大小：8.36 ○ 8.46，应填（ ）。","选项A":"无法比较","选项B":"=","选项C":">","选项D":"<","答案":"D","解析":"从整数部分开始，逐位比较。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"46.92 + 12.28 =（ ）。","选项A":"34.65","选项B":"59.2","选项C":"59.3","选项D":"58.2","答案":"B","解析":"小数加减法要把小数点对齐，结果 59.2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"39.41 - 16.63 =（ ）。","选项A":"56.04","选项B":"22.68","选项C":"23.78","选项D":"22.78","答案":"D","解析":"小数点对齐后相减，得 22.78。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"51.04 + 21.03 =（ ）。","选项A":"72.07","选项B":"71.07","选项C":"30.02","选项D":"72.17","答案":"A","解析":"小数加减法要把小数点对齐，结果 72.07。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"比较大小：6.25 ○ 6.35，应填（ ）。","选项A":"<","选项B":"无法比较","选项C":"=","选项D":">","答案":"A","解析":"从整数部分开始，逐位比较。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"比较大小：5.69 ○ 5.79，应填（ ）。","选项A":">","选项B":"=","选项C":"<","选项D":"无法比较","答案":"C","解析":"从整数部分开始，逐位比较。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第一单元 小数的再认识和加减法","题干":"比较大小：6.04 ○ 6.14，应填（ ）。","选项A":">","选项B":"<","选项C":"无法比较","选项D":"=","答案":"B","解析":"从整数部分开始，逐位比较。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"一个三角形最大的角是 100°，它是（ ）。","选项A":"等边三角形","选项B":"锐角三角形","选项C":"直角三角形","选项D":"钝角三角形","答案":"D","解析":"有一个角大于 90°，是钝角三角形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"等腰三角形的顶角是 80°，一个底角是（ ）°。","选项A":"60","选项B":"100","选项C":"50","选项D":"80","答案":"C","解析":"(180-80)÷2=50。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"下面三组线段，能围成三角形的是（ ）。","选项A":"1cm、2cm、3cm","选项B":"1cm、5cm、7cm","选项C":"3cm、4cm、5cm","选项D":"2cm、3cm、6cm","答案":"C","解析":"任意两边之和大于第三边，3+4>5 可以围成。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"三角形中两个角分别是 68° 和 37°，第三个角是（ ）°。","选项A":"112","选项B":"105","选项C":"75","选项D":"85","答案":"C","解析":"三角形内角和 180°，180-68-37=75。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"等腰三角形的顶角是 100°，一个底角是（ ）°。","选项A":"40","选项B":"100","选项C":"80","选项D":"50","答案":"A","解析":"(180-100)÷2=40。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"等腰三角形的顶角是 40°，一个底角是（ ）°。","选项A":"140","选项B":"80","选项C":"70","选项D":"40","答案":"C","解析":"(180-40)÷2=70。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"三角形中两个角分别是 51° 和 76°，第三个角是（ ）°。","选项A":"63","选项B":"129","选项C":"127","选项D":"53","答案":"D","解析":"三角形内角和 180°，180-51-76=53。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"三角形中两个角分别是 80° 和 65°，第三个角是（ ）°。","选项A":"35","选项B":"100","选项C":"145","选项D":"45","答案":"A","解析":"三角形内角和 180°，180-80-65=35。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"三角形中两个角分别是 34° 和 38°，第三个角是（ ）°。","选项A":"118","选项B":"146","选项C":"108","选项D":"72","答案":"C","解析":"三角形内角和 180°，180-34-38=108。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第二单元 三角形的再认识","题干":"等腰三角形的顶角是 50°，一个底角是（ ）°。","选项A":"65","选项B":"50","选项C":"75","选项D":"130","答案":"A","解析":"(180-50)÷2=65。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"1.81 × 0.77 的积是（ ）位小数。","选项A":"4","选项B":"3","选项C":"2","选项D":"1","答案":"A","解析":"两个因数共有 4 位小数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"4.23 × 58 =（ ）。","选项A":"245.34","选项B":"246.34","选项C":"24.534","选项D":"2453.4","答案":"A","解析":"先按整数相乘，再点小数点，得 245.34。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"8.87 × 0.54 的积是（ ）位小数。","选项A":"1","选项B":"3","选项C":"2","选项D":"4","答案":"D","解析":"两个因数共有 4 位小数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"5.6 × 22 =（ ）。","选项A":"1232","选项B":"123.2","选项C":"12.32","选项D":"124.2","答案":"B","解析":"先按整数相乘，再点小数点，得 123.2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"2.57 × 0.21 的积是（ ）位小数。","选项A":"3","选项B":"4","选项C":"2","选项D":"1","答案":"B","解析":"两个因数共有 4 位小数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"6.1 × 99 + 6.1 用简便方法，结果是（ ）。","选项A":"616.1","选项B":"610","选项C":"611","选项D":"603.9","答案":"B","解析":"=6.1×(99+1)=6.1×100=610。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"1.75 × 54 =（ ）。","选项A":"9.45","选项B":"945","选项C":"95.5","选项D":"94.5","答案":"D","解析":"先按整数相乘，再点小数点，得 94.5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"3.9 × 99 + 3.9 用简便方法，结果是（ ）。","选项A":"386.1","选项B":"391","选项C":"390","选项D":"393.9","答案":"C","解析":"=3.9×(99+1)=3.9×100=390。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"2.46 × 6 =（ ）。","选项A":"147.6","选项B":"14.76","选项C":"15.76","选项D":"1.476","答案":"B","解析":"先按整数相乘，再点小数点，得 14.76。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第三单元 小数乘法","题干":"8.8 × 99 + 8.8 用简便方法，结果是（ ）。","选项A":"888.8","选项B":"871.2","选项C":"880","选项D":"881","答案":"C","解析":"=8.8×(99+1)=8.8×100=880。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 4 元，一本本子 9 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"13(x+y)","选项B":"4x-9y","选项C":"4x+9y","选项D":"4y+9x","答案":"C","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"长方形的长是 a，宽是 b，周长可以表示为（ ）。","选项A":"ab","选项B":"2(a+b)","选项C":"a+b","选项D":"2ab","答案":"B","解析":"周长 = (长+宽)×2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"当 a=7 时，3a+5 的值是（ ）。","选项A":"21","选项B":"12","选项C":"22","选项D":"26","答案":"D","解析":"3×7+5=26。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 6 元，一本本子 7 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"6y+7x","选项B":"6x-7y","选项C":"13(x+y)","选项D":"6x+7y","答案":"D","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 5 元，一本本子 5 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"10(x+y)","选项B":"5x-5y","选项C":"5x+5y","选项D":"5y+5x","答案":"C","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 2 元，一本本子 3 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"2x+3y","选项B":"2x-3y","选项C":"2y+3x","选项D":"5(x+y)","答案":"A","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 7 元，一本本子 7 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"14(x+y)","选项B":"7x-7y","选项C":"7x+7y","选项D":"7y+7x","答案":"C","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 9 元，一本本子 4 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"13(x+y)","选项B":"9y+4x","选项C":"9x-4y","选项D":"9x+4y","答案":"D","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"一支笔 7 元，一本本子 3 元，买 x 支笔和 y 本本子共（ ）元。","选项A":"10(x+y)","选项B":"7x+3y","选项C":"7y+3x","选项D":"7x-3y","答案":"B","解析":"总价 = 单价 × 数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第四单元 用字母表示（一）","题干":"当 a=3 时，3a+5 的值是（ ）。","选项A":"10","选项B":"9","选项C":"8","选项D":"14","答案":"D","解析":"3×3+5=14。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"三角形底 18 cm，高 6 cm，面积是（ ）cm²。","选项A":"27","选项B":"54","选项C":"12","选项D":"108","答案":"B","解析":"S = 底 × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"平行四边形底 15 cm，高 5 cm，面积是（ ）cm²。","选项A":"75","选项B":"40","选项C":"37","选项D":"90","答案":"A","解析":"S = 底 × 高。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"1 公顷 = （ ）平方米。","选项A":"100000","选项B":"1000","选项C":"100","选项D":"10000","答案":"D","解析":"1 公顷 = 10000 平方米。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"梯形上底 4 cm，下底 6 cm，高 4 cm，面积是（ ）cm²。","选项A":"48","选项B":"24","选项C":"20","选项D":"40","答案":"C","解析":"S = (上底+下底) × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"梯形上底 7 cm，下底 15 cm，高 8 cm，面积是（ ）cm²。","选项A":"96","选项B":"420","选项C":"176","选项D":"88","答案":"D","解析":"S = (上底+下底) × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"平行四边形底 11 cm，高 7 cm，面积是（ ）cm²。","选项A":"36","选项B":"38","选项C":"88","选项D":"77","答案":"D","解析":"S = 底 × 高。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"三角形底 7 cm，高 4 cm，面积是（ ）cm²。","选项A":"14","选项B":"5.5","选项C":"28","选项D":"7","答案":"A","解析":"S = 底 × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"梯形上底 8 cm，下底 12 cm，高 6 cm，面积是（ ）cm²。","选项A":"66","选项B":"60","选项C":"120","选项D":"288","答案":"B","解析":"S = (上底+下底) × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"梯形上底 6 cm，下底 10 cm，高 4 cm，面积是（ ）cm²。","选项A":"64","选项B":"32","选项C":"120","选项D":"36","答案":"B","解析":"S = (上底+下底) × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第五单元 多边形的面积","题干":"三角形底 11 cm，高 4 cm，面积是（ ）cm²。","选项A":"11","选项B":"22","选项C":"7.5","选项D":"44","答案":"B","解析":"S = 底 × 高 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (3,5) 中，前一个数表示（ ）。","选项A":"方向","选项B":"第几列","选项C":"第几行","选项D":"行数+列数","答案":"B","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"点 A 的位置是 (4,1)，把它向右平移 3 格后是（ ）。","选项A":"(7,4)","选项B":"(4,4)","选项C":"(7,1)","选项D":"(1,1)","答案":"C","解析":"向右平移只改变列，列号加 3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"点 A 的位置是 (3,1)，把它向右平移 3 格后是（ ）。","选项A":"(6,4)","选项B":"(0,1)","选项C":"(3,4)","选项D":"(6,1)","答案":"D","解析":"向右平移只改变列，列号加 3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (8,6) 中，前一个数表示（ ）。","选项A":"第几列","选项B":"方向","选项C":"行数+列数","选项D":"第几行","答案":"A","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"点 A 的位置是 (8,1)，把它向右平移 3 格后是（ ）。","选项A":"(11,4)","选项B":"(11,1)","选项C":"(5,1)","选项D":"(8,4)","答案":"B","解析":"向右平移只改变列，列号加 3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (4,6) 中，前一个数表示（ ）。","选项A":"方向","选项B":"第几行","选项C":"行数+列数","选项D":"第几列","答案":"D","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (3,3) 中，前一个数表示（ ）。","选项A":"行数+列数","选项B":"第几列","选项C":"第几行","选项D":"方向","答案":"B","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"点 A 的位置是 (3,8)，把它向右平移 3 格后是（ ）。","选项A":"(0,8)","选项B":"(6,11)","选项C":"(3,11)","选项D":"(6,8)","答案":"D","解析":"向右平移只改变列，列号加 3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (2,3) 中，前一个数表示（ ）。","选项A":"第几行","选项B":"行数+列数","选项C":"方向","选项D":"第几列","答案":"D","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第六单元 图形的位置与运动（一）","题干":"数对 (7,8) 中，前一个数表示（ ）。","选项A":"第几行","选项B":"行数+列数","选项C":"方向","选项D":"第几列","答案":"D","解析":"数对先列后行。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"12 和 18 的最大公因数是（ ）。","选项A":"6","选项B":"12","选项C":"36","选项D":"3","答案":"A","解析":"12 和 18 的公因数有 1、2、3、6，最大是 6。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"24 的因数共有（ ）个。","选项A":"8","选项B":"6","选项C":"4","选项D":"10","答案":"A","解析":"1、2、3、4、6、8、12、24，共 8 个。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"下面是质数的是（ ）。","选项A":"1","选项B":"27","选项C":"23","选项D":"51","答案":"C","解析":"23 只有 1 和它本身两个因数。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"50 是 3 的倍数吗？（ ）","选项A":"无法判断","选项B":"一定是","选项C":"不是","选项D":"是","答案":"C","解析":"50 ÷ 3 不能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"37 是 3 的倍数吗？（ ）","选项A":"不是","选项B":"一定是","选项C":"无法判断","选项D":"是","答案":"A","解析":"37 ÷ 3 不能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"84 是 5 的倍数吗？（ ）","选项A":"不是","选项B":"是","选项C":"一定是","选项D":"无法判断","答案":"A","解析":"84 ÷ 5 不能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"18 是 5 的倍数吗？（ ）","选项A":"无法判断","选项B":"一定是","选项C":"不是","选项D":"是","答案":"C","解析":"18 ÷ 5 不能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"19 是 2 的倍数吗？（ ）","选项A":"一定是","选项B":"是","选项C":"无法判断","选项D":"不是","答案":"D","解析":"19 ÷ 2 不能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"93 是 3 的倍数吗？（ ）","选项A":"不是","选项B":"一定是","选项C":"无法判断","选项D":"是","答案":"D","解析":"93 ÷ 3 能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第七单元 倍数与因数","题干":"51 是 3 的倍数吗？（ ）","选项A":"是","选项B":"不是","选项C":"无法判断","选项D":"一定是","答案":"A","解析":"51 ÷ 3 能整除。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"转盘上一半红一半蓝，指针停在红色区域的可能性（ ）。","选项A":"比蓝色大","选项B":"和蓝色一样大","选项C":"比蓝色小","选项D":"为 0","答案":"B","解析":"两部分面积相同，可能性相同。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"盒子里有 10 个白球，任意摸一个，（ ）摸到红球。","选项A":"可能","选项B":"不可能","选项C":"一定","选项D":"很可能","答案":"B","解析":"盒中没有红球，不可能摸到。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"掷一个 1～6 的骰子，掷出 7 点（ ）。","选项A":"可能","选项B":"很可能","选项C":"一定","选项D":"不可能","答案":"D","解析":"骰子上没有 7 点。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"转盘上红色 3 格、蓝色 1 格，指针停在红色区域的可能性（ ）。","选项A":"为0","选项B":"和蓝色一样","选项C":"比蓝色大","选项D":"比蓝色小","答案":"C","解析":"面积大，可能性大。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"盒子里有 5 个白球、5 个黑球，任意摸一个，摸到白球和黑球的可能性（ ）。","选项A":"一样大","选项B":"无法比较","选项C":"黑球大","选项D":"白球大","答案":"A","解析":"两种球数量相同。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"下面游戏规则公平的是（ ）。","选项A":"一方掷骰子，另一方猜","选项B":"两人各掷一次骰子，点数大的赢","选项C":"一方先掷两次","选项D":"由一方决定先后","答案":"B","解析":"双方机会均等才公平。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"袋中放 2 个红球、8 个黄球，摸 10 次，摸到黄球的次数通常（ ）。","选项A":"为0","选项B":"比红球少","选项C":"和红球一样","选项D":"比红球多","答案":"D","解析":"黄球多，摸到次数应更多。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"从装有 3 个红球的袋中摸出白球（ ）。","选项A":"可能","选项B":"不可能","选项C":"很可能","选项D":"一定","答案":"B","解析":"袋中没有白球。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"小明罚点球 10 次进了 8 次，再罚一次（ ）。","选项A":"可能进","选项B":"一定进","选项C":"进球可能性为0","选项D":"一定不进","答案":"A","解析":"结果不确定。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"五年级上册","单元":"第八单元 可能性","题干":"盒里只有 1 个红球，任意摸一个，结果是（ ）。","选项A":"可能是白球","选项B":"可能是红球","选项C":"不可能是红球","选项D":"一定是红球","答案":"D","解析":"只有一种球。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"5/7 的倒数是（ ）。","选项A":"7/6","选项B":"6/7","选项C":"7/5","选项D":"5/7","答案":"C","解析":"把分子分母交换位置。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"3/7 的倒数是（ ）。","选项A":"3/7","选项B":"4/7","选项C":"7/3","选项D":"7/4","答案":"C","解析":"把分子分母交换位置。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"5/9 ÷ 2 =（ ）。","选项A":"5/18","选项B":"5/11","选项C":"10/9","选项D":"9/10","答案":"A","解析":"5/9 ÷ 2 = 5/9 × 1/2 = 5/18。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"一堆煤的 3/5 是 15 吨，这堆煤共（ ）吨。","选项A":"25","选项B":"12","选项C":"50","选项D":"35","答案":"A","解析":"已知部分求整体用除法：15 ÷ 3/5 = 25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"一堆煤的 2/5 是 40 吨，这堆煤共（ ）吨。","选项A":"200","选项B":"100","选项C":"50","选项D":"110","答案":"B","解析":"已知部分求整体用除法：40 ÷ 2/5 = 100。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"1/6 ÷ 2 =（ ）。","选项A":"2/6","选项B":"1/8","选项C":"6/2","选项D":"1/12","答案":"D","解析":"1/6 ÷ 2 = 1/6 × 1/2 = 1/12。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"4/7 ÷ 4 =（ ）。","选项A":"1/7","选项B":"16/7","选项C":"4/11","选项D":"7/16","答案":"A","解析":"4/7 ÷ 4 = 4/7 × 1/4 = 4/28 = 1/7。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"3/8 ÷ 4 =（ ）。","选项A":"12/8","选项B":"8/12","选项C":"3/32","选项D":"3/12","答案":"C","解析":"3/8 ÷ 4 = 3/8 × 1/4 = 3/32。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"一堆煤的 4/5 是 20 吨，这堆煤共（ ）吨。","选项A":"25","选项B":"12","选项C":"50","选项D":"35","答案":"A","解析":"已知部分求整体用除法：20 ÷ 4/5 = 25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第一单元 分数除法","题干":"1/9 ÷ 4 =（ ）。","选项A":"1/36","选项B":"4/9","选项C":"9/4","选项D":"1/13","答案":"A","解析":"1/9 ÷ 4 = 1/9 × 1/4 = 1/36。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"圆有（ ）条对称轴。","选项A":"1","选项B":"无数","选项C":"4","选项D":"2","答案":"B","解析":"任意一条直径所在直线都是对称轴。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"圆的直径是 18 cm，半径是（ ）cm。","选项A":"9","选项B":"36","选项C":"18","选项D":"4.5","答案":"A","解析":"半径 = 直径 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"圆的直径是 14 cm，半径是（ ）cm。","选项A":"7","选项B":"3.5","选项C":"28","选项D":"14","答案":"A","解析":"半径 = 直径 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 8 cm 的圆，面积是（ ）cm²。（π 取 3.14）","选项A":"25.12","选项B":"204.1","选项C":"50.24","选项D":"200.96","答案":"D","解析":"S = πr²。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 10 cm 的圆，面积是（ ）cm²。（π 取 3.14）","选项A":"317.14","选项B":"31.4","选项C":"314","选项D":"62.8","答案":"C","解析":"S = πr²。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"圆的直径是 8 cm，半径是（ ）cm。","选项A":"8","选项B":"16","选项C":"4","选项D":"2","答案":"C","解析":"半径 = 直径 ÷ 2。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 4 cm 的圆，周长是（ ）cm。（π 取 3.14）","选项A":"12.56","选项B":"25.12","选项C":"28.26","选项D":"50.24","答案":"B","解析":"C = 2πr。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 6 cm 的圆，面积是（ ）cm²。（π 取 3.14）","选项A":"18.84","选项B":"113.04","选项C":"37.68","选项D":"116.18","答案":"B","解析":"S = πr²。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 3 cm 的圆，面积是（ ）cm²。（π 取 3.14）","选项A":"28.26","选项B":"18.84","选项C":"9.42","选项D":"31.4","答案":"A","解析":"S = πr²。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"半径 5 cm 的圆，周长是（ ）cm。（π 取 3.14）","选项A":"31.4","选项B":"15.7","选项C":"78.5","选项D":"34.54","答案":"A","解析":"C = 2πr。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"正方形有（ ）条对称轴。","选项A":"2","选项B":"3","选项C":"4","选项D":"无数","答案":"C","解析":"正方形有 4 条对称轴：2 条对角线 + 2 条对边中点连线。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"长方形有（ ）条对称轴。","选项A":"1","选项B":"4","选项C":"无数","选项D":"2","答案":"D","解析":"长方形只有 2 条对称轴，就是两条对边中点连线；对角线不是对称轴。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"等边三角形有（ ）条对称轴。","选项A":"2","选项B":"3","选项C":"1","选项D":"无数","答案":"B","解析":"等边三角形三条边上的高（也是中线）都是对称轴。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"下面图形中，对称轴最多的是（ ）。","选项A":"正方形","选项B":"长方形","选项C":"等边三角形","选项D":"圆","答案":"D","解析":"圆有无数条对称轴，正方形 4 条、长方形 2 条、等边三角形 3 条。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"圆是轴对称图形，它的对称轴是（ ）。","选项A":"直径所在的直线","选项B":"一段弧","选项C":"半径","选项D":"一条弦","答案":"A","解析":"沿任意一条直径所在的直线对折，圆的两半都能完全重合。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第二单元 圆","题干":"等腰三角形有（ ）条对称轴。","选项A":"2","选项B":"3","选项C":"1","选项D":"无数","答案":"C","解析":"等腰三角形只有顶角平分线所在的直线是对称轴。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=5 时，4x-3 的值是（ ）。","选项A":"23","选项B":"20","选项C":"2","选项D":"17","答案":"D","解析":"4×5-3=17。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"用小棒摆正方形，摆 n 个正方形需要（ ）根小棒。","选项A":"2n+1","选项B":"3n","选项C":"4n","选项D":"3n+1","答案":"D","解析":"第一个 4 根，之后每个加 3 根，共 3n+1。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=3 时，4x-3 的值是（ ）。","选项A":"9","选项B":"12","选项C":"0","选项D":"15","答案":"A","解析":"4×3-3=9。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=7 时，4x-3 的值是（ ）。","选项A":"31","选项B":"28","选项C":"25","选项D":"4","答案":"C","解析":"4×7-3=25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=6 时，4x-3 的值是（ ）。","选项A":"21","选项B":"3","选项C":"24","选项D":"27","答案":"A","解析":"4×6-3=21。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=2 时，4x-3 的值是（ ）。","选项A":"-1","选项B":"11","选项C":"5","选项D":"8","答案":"C","解析":"4×2-3=5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=4 时，4x-3 的值是（ ）。","选项A":"1","选项B":"13","选项C":"16","选项D":"19","答案":"B","解析":"4×4-3=13。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=9 时，4x-3 的值是（ ）。","选项A":"6","选项B":"33","选项C":"39","选项D":"36","答案":"B","解析":"4×9-3=33。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 x=8 时，4x-3 的值是（ ）。","选项A":"5","选项B":"29","选项C":"35","选项D":"32","答案":"B","解析":"4×8-3=29。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"摆 1 个三角形用 3 根小棒，摆 n 个独立的三角形用（ ）根。","选项A":"2n+1","选项B":"3n","选项C":"4n","选项D":"3n+1","答案":"B","解析":"每个 3 根。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"1 张桌子坐 4 人，2 张拼一起坐 6 人，n 张拼一起坐（ ）人。","选项A":"2n","选项B":"4n","选项C":"2n+2","选项D":"4n-2","答案":"C","解析":"每多一张多 2 人。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"用小棒摆正方形，摆 5 个需要（ ）根。","选项A":"15","选项B":"16","选项C":"20","选项D":"21","答案":"B","解析":"3×5+1=16。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"a 的 3 倍与 5 的和是（ ）。","选项A":"3(a+5)","选项B":"3a+5","选项C":"a+15","选项D":"5a+3","答案":"B","解析":"先 3 倍再相加。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第三单元 用字母表示（二）","题干":"当 n=8 时，3n+1 的值是（ ）。","选项A":"27","选项B":"25","选项C":"24","选项D":"9","答案":"B","解析":"3×8+1=25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"40 的 1/4 是（ ）。","选项A":"10","选项B":"160","选项C":"39","选项D":"40","答案":"A","解析":"40÷4×1=10。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"80 的 3/4 是（ ）。","选项A":"106","选项B":"26","选项C":"60","选项D":"77","答案":"C","解析":"80÷4×3=60。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"60 的 3/4 是（ ）。","选项A":"20","选项B":"80","选项C":"45","选项D":"57","答案":"C","解析":"60÷4×3=45。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"80 的 1/4 是（ ）。","选项A":"20","选项B":"79","选项C":"320","选项D":"80","答案":"A","解析":"80÷4×1=20。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"一本书看了 2/5，正好 20 页，这本书共（ ）页。","选项A":"100","选项B":"40","选项C":"25","选项D":"50","答案":"D","解析":"20÷2/5=50。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"60 的 1/4 是（ ）。","选项A":"59","选项B":"15","选项C":"60","选项D":"240","答案":"B","解析":"60÷4×1=15。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"40 的 3/4 是（ ）。","选项A":"53","选项B":"13","选项C":"37","选项D":"30","答案":"D","解析":"40÷4×3=30。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"100 的 1/4 是（ ）。","选项A":"25","选项B":"400","选项C":"100","选项D":"99","答案":"A","解析":"100÷4×1=25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"100 的 3/4 是（ ）。","选项A":"97","选项B":"75","选项C":"33","选项D":"133","答案":"B","解析":"100÷4×3=75。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"80 的 1/2 是（ ）。","选项A":"20","选项B":"40","选项C":"39","选项D":"160","答案":"B","解析":"80÷2=40。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"60 的 2/3 是（ ）。","选项A":"40","选项B":"20","选项C":"90","选项D":"30","答案":"A","解析":"60÷3×2=40。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第四单元 分数的应用","题干":"一桶油 50 千克，用去 3/5，还剩（ ）千克。","选项A":"10","选项B":"20","选项C":"30","选项D":"25","答案":"B","解析":"剩下 2/5，50×2/5=20。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 5:8 的比值是（ ）。","选项A":"5/10","选项B":"6/9","选项C":"8/5","选项D":"5/8","答案":"D","解析":"比值 = 前项 ÷ 后项 = 5 ÷ 8 = 5/8。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"把 60 按 2:3 分配，两份分别是（ ）。","选项A":"30 和 30","选项B":"20 和 40","选项C":"12 和 48","选项D":"24 和 36","答案":"D","解析":"总份数 5，每份 12。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 4:6 的比值是（ ）。","选项A":"3/4","选项B":"2/5","选项C":"3/2","选项D":"2/3","答案":"D","解析":"比值 = 前项 ÷ 后项 = 4 ÷ 6 = 2/3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 3:4 的比值是（ ）。","选项A":"3/6","选项B":"4/5","选项C":"4/3","选项D":"3/4","答案":"D","解析":"比值 = 前项 ÷ 后项 = 3 ÷ 4 = 3/4。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 3:5 的比值是（ ）。","选项A":"3/5","选项B":"3/7","选项C":"5/3","选项D":"4/6","答案":"A","解析":"比值 = 前项 ÷ 后项 = 3 ÷ 5 = 3/5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 6:9 的比值是（ ）。","选项A":"3/4","选项B":"2/5","选项C":"3/2","选项D":"2/3","答案":"D","解析":"比值 = 前项 ÷ 后项 = 6 ÷ 9 = 2/3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 2:3 的比值是（ ）。","选项A":"2/5","选项B":"3/2","选项C":"3/4","选项D":"2/3","答案":"D","解析":"比值 = 前项 ÷ 后项 = 2 ÷ 3 = 2/3。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 2:5 的比值是（ ）。","选项A":"5/2","选项B":"2/7","选项C":"2/5","选项D":"3/6","答案":"C","解析":"比值 = 前项 ÷ 后项 = 2 ÷ 5 = 2/5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 3:4 的前项是（ ）。","选项A":"3","选项B":"4","选项C":"7","选项D":"0.75","答案":"A","解析":"写在冒号前面的是前项。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"化简比 12:18 =（ ）。","选项A":"18:12","选项B":"2:3","选项C":"4:6","选项D":"3:2","答案":"B","解析":"同除以最大公因数 6。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"把 20 按 1:4 分配，两份分别是（ ）。","选项A":"10 和 10","选项B":"4 和 16","选项C":"2 和 18","选项D":"5 和 15","答案":"B","解析":"总份数 5，每份 4。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比的前项和后项同时乘 3，比值（ ）。","选项A":"扩大3倍","选项B":"缩小3倍","选项C":"不变","选项D":"变成3","答案":"C","解析":"比的基本性质：前项后项同乘同一个不为 0 的数，比值不变。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"比 2:5 中，后项是（ ）。","选项A":"7","选项B":"2.5","选项C":"5","选项D":"2","答案":"C","解析":"冒号后面的数是后项。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"化简比 0.6:0.2 =（ ）。","选项A":"6:2","选项B":"3:1","选项C":"0.3:1","选项D":"1:3","答案":"B","解析":"化成整数再约分。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"盐 10 克放入 90 克水中，盐与盐水的比是（ ）。","选项A":"9:10","选项B":"10:1","选项C":"1:9","选项D":"1:10","答案":"D","解析":"盐水共 100 克。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第五单元 比的认识","题干":"甲数与乙数的比是 4:5，甲数是乙数的（ ）。","选项A":"5/4","选项B":"4/5","选项C":"4/9","选项D":"5/9","答案":"B","解析":"甲÷乙=4÷5。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"以学校为观测点，图书馆在学校北偏东 30° 方向，那么学校在图书馆的（ ）方向。","选项A":"北偏西30°","选项B":"北偏东30°","选项C":"南偏东30°","选项D":"南偏西30°","答案":"D","解析":"方向相反、角度相同。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"用方向和距离确定位置时，需要知道（ ）。","选项A":"方向和距离两个条件","选项B":"只要距离","选项C":"只要方向","选项D":"只要图上距离","答案":"A","解析":"方向和距离缺一不可。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"描述物体位置时，通常要说明（ ）。","选项A":"时间","选项B":"颜色和大小","选项C":"面积","选项D":"方向和距离","答案":"D","解析":"方向和距离缺一不可。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"以学校为观测点，公园在学校南偏东 40° 方向 200 米处，则学校在公园的（ ）。","选项A":"南偏西40°方向200米处","选项B":"北偏东40°方向200米处","选项C":"北偏西40°方向200米处","选项D":"南偏东40°方向200米处","答案":"C","解析":"方向相反、角度相同。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"北偏东 60° 也可以说成（ ）。","选项A":"南偏东60°","选项B":"东偏北30°","选项C":"东偏北60°","选项D":"北偏西60°","答案":"B","解析":"90°-60°=30°，方向转为东偏北。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"以灯塔为观测点，轮船在灯塔正东方向 5 千米处，方位角是（ ）。","选项A":"东偏北0°","选项B":"西偏南0°","选项C":"北偏东90°","选项D":"北偏东45°","答案":"A","解析":"正东即东偏北 0°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"从 A 点向东走 300 米到 B 点，A 在 B 的（ ）。","选项A":"正南方向300米处","选项B":"正北方向300米处","选项C":"正东方向300米处","选项D":"正西方向300米处","答案":"D","解析":"方向相反，距离相同。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"平面图上 1 厘米表示实际 200 米，图上 3 厘米表示实际（ ）米。","选项A":"60","选项B":"200","选项C":"6000","选项D":"600","答案":"D","解析":"200×3=600。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"确定位置时，只有方向没有距离，能唯一确定位置吗？（ ）","选项A":"不能","选项B":"能","选项C":"一定可以","选项D":"有时能","答案":"A","解析":"同一方向上有很多点。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第六单元 确定位置","题干":"在地图上，东北方向也可以说成（ ）。","选项A":"正东","选项B":"北偏西45°","选项C":"北偏东45°","选项D":"南偏东45°","答案":"C","解析":"东北在正北与正东正中间。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 400 元的商品打 9 折，现价是（ ）元。","选项A":"40","选项B":"360","选项C":"36","选项D":"391","答案":"B","解析":"9 折就是原价的 90%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 400 元的商品打 8 折，现价是（ ）元。","选项A":"32","选项B":"80","选项C":"392","选项D":"320","答案":"D","解析":"8 折就是原价的 80%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 500 元的商品打 8 折，现价是（ ）元。","选项A":"100","选项B":"492","选项C":"400","选项D":"40","答案":"C","解析":"8 折就是原价的 80%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"六（1）班 40 人，今天出勤 38 人，出勤率是（ ）。","选项A":"38%","选项B":"95%","选项C":"90%","选项D":"98%","答案":"B","解析":"38÷40=95%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 500 元的商品打 9 折，现价是（ ）元。","选项A":"45","选项B":"50","选项C":"491","选项D":"450","答案":"D","解析":"9 折就是原价的 90%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"25% 化成小数是（ ）。","选项A":"25","选项B":"2.5","选项C":"0.025","选项D":"0.25","答案":"D","解析":"25% = 25÷100 = 0.25。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"75% 化成小数是（ ）。","选项A":"7.5","选项B":"75","选项C":"0.075","选项D":"0.75","答案":"D","解析":"75% = 75÷100 = 0.75。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 300 元的商品打 8 折，现价是（ ）元。","选项A":"24","选项B":"60","选项C":"292","选项D":"240","答案":"D","解析":"8 折就是原价的 80%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 200 元的商品打 8 折，现价是（ ）元。","选项A":"160","选项B":"192","选项C":"40","选项D":"16","答案":"A","解析":"8 折就是原价的 80%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第七单元 百分数的认识与应用（一）","题干":"一件 300 元的商品打 9 折，现价是（ ）元。","选项A":"291","选项B":"27","选项C":"30","选项D":"270","答案":"D","解析":"9 折就是原价的 90%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从上面观察一个圆锥，看到的形状是（ ）。","选项A":"圆","选项B":"三角形","选项C":"长方形","选项D":"扇形","答案":"A","解析":"圆锥俯视图是圆。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面观察一个圆柱，看到的形状是（ ）。","选项A":"三角形","选项B":"长方形","选项C":"梯形","选项D":"圆","答案":"B","解析":"圆柱正面投影是长方形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面、上面、侧面观察球，看到的都是（ ）。","选项A":"圆","选项B":"长方形","选项C":"三角形","选项D":"正方形","答案":"A","解析":"球各方向投影都是圆。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从上面观察圆柱，看到的是（ ）。","选项A":"梯形","选项B":"三角形","选项C":"圆","选项D":"长方形","答案":"C","解析":"圆柱俯视图是圆。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面观察圆锥，看到的是（ ）。","选项A":"圆","选项B":"三角形","选项C":"梯形","选项D":"长方形","答案":"B","解析":"圆锥正视是三角形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从侧面观察圆柱，看到的是（ ）。","选项A":"长方形","选项B":"梯形","选项C":"圆","选项D":"三角形","答案":"A","解析":"圆柱侧视是长方形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面看是长方形、从上面看是圆的立体图形是（ ）。","选项A":"球","选项B":"圆锥","选项C":"圆柱","选项D":"正方体","答案":"C","解析":"圆柱的特征。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面看是三角形、从上面看是圆的立体图形是（ ）。","选项A":"圆柱","选项B":"球","选项C":"长方体","选项D":"圆锥","答案":"D","解析":"圆锥的特征。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从上面看是正方形的立体图形可能是（ ）。","选项A":"球","选项B":"圆锥","选项C":"正方体","选项D":"圆柱","答案":"C","解析":"正方体俯视图是正方形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第八单元 观察物体（二）","题干":"从正面看一个圆柱和一个圆锥（底面直径、高都相同），看到的形状（ ）。","选项A":"都是三角形","选项B":"相同","选项C":"都是圆","选项D":"不同","答案":"D","解析":"圆柱是长方形，圆锥是三角形。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"扇形统计图中某部分占 25%，圆心角是（ ）。","选项A":"90°","选项B":"180°","选项C":"25°","选项D":"360°","答案":"A","解析":"360°×25%=90°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"扇形统计图能清楚地表示（ ）。","选项A":"数量的增减变化","选项B":"数据的平均值","选项C":"各部分数量与总数之间的关系","选项D":"具体数量的多少","答案":"C","解析":"扇形统计图反映部分与整体的关系。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"要表示一周内每天气温的变化情况，选用（ ）最合适。","选项A":"统计表","选项B":"条形统计图","选项C":"折线统计图","选项D":"扇形统计图","答案":"C","解析":"折线统计图能反映变化趋势。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"要表示各部分占总数的百分比，最适合用（ ）。","选项A":"条形统计图","选项B":"扇形统计图","选项C":"统计表","选项D":"折线统计图","答案":"B","解析":"扇形图反映部分与整体。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"要直观比较几个数量的多少，最适合用（ ）。","选项A":"条形统计图","选项B":"扇形统计图","选项C":"统计表","选项D":"折线统计图","答案":"A","解析":"条形图便于比较数量。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"折线统计图的特点是能反映（ ）。","选项A":"部分与整体的关系","选项B":"数据的平均","选项C":"数量的大小比较","选项D":"数量的增减变化","答案":"D","解析":"折线图看趋势。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"扇形统计图中某部分占 40%，圆心角是（ ）。","选项A":"120°","选项B":"40°","选项C":"144°","选项D":"360°","答案":"C","解析":"360°×40%=144°。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"扇形统计图各部分百分比之和是（ ）。","选项A":"360%","选项B":"100%","选项C":"100","选项D":"50%","答案":"B","解析":"整体为 100%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"某班 50 人，喜欢足球的有 20 人，在扇形统计图中占（ ）。","选项A":"25%","选项B":"20%","选项C":"50%","选项D":"40%","答案":"D","解析":"20÷50=40%。","难度":"容易"},{"科目":"数学","版本":"北师大版2024","年级":"六年级上册","单元":"第九单元 数据的表示和分析（三）","题干":"记录病人一天体温的变化，最适合用（ ）。","选项A":"扇形统计图","选项B":"折线统计图","选项C":"统计表","选项D":"条形统计图","答案":"B","解析":"看变化用折线图。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 1 Helping at home","题干":"—What's your father's job? —He's a ______. He drives a bus.","选项A":"driver","选项B":"farmer","选项C":"nurse","选项D":"cook","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 1 Helping at home","题干":"My mother is a ______. She works in a hospital.","选项A":"nurse","选项B":"driver","选项C":"teacher","选项D":"farmer","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 1 Helping at home","题干":"We can ______ the floor at home.","选项A":"sweeps","选项B":"sweep","选项C":"swept","选项D":"sweeping","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 1 Helping at home","题干":"This is ______ book. （汤姆的书）","选项A":"Toms","选项B":"Tom is","选项C":"Tom","选项D":"Tom's","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 1 Helping at home","题干":"—Can you help me wash the ______? —Sure.","选项A":"dishes","选项B":"dish","选项C":"dishing","选项D":"to dish","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 2 My friends","题干":"My friend is tall. He ______ short hair.","选项A":"has","选项B":"is","选项C":"have","选项D":"are","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 2 My friends","题干":"She ______ glasses.","选项A":"wearing","选项B":"wears","选项C":"to wear","选项D":"wear","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 2 My friends","题干":"—Is he your friend? —Yes, ______.","选项A":"he isn't","选项B":"she is","选项C":"he is","选项D":"it is","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 2 My friends","题干":"Lily is my ______ friend. We play together every day.","选项A":"better","选项B":"best","选项C":"goodest","选项D":"well","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 2 My friends","题干":"My friend likes ______ books.","选项A":"read","选项B":"reads","选项C":"reading","选项D":"to reads","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 3 Places we live in","题干":"There ______ a park near my home.","选项A":"are","选项B":"am","选项C":"is","选项D":"be","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 3 Places we live in","题干":"There ______ two shops on the street.","选项A":"has","选项B":"is","选项C":"have","选项D":"are","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 3 Places we live in","题干":"I live in a small ______.","选项A":"village","选项B":"villages","选项C":"villagees","选项D":"a village","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 3 Places we live in","题干":"The library is ______ the school.","选项A":"next","选项B":"next to","选项C":"near to","选项D":"on","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 3 Places we live in","题干":"—Where do you live? —I live in ______ big city.","选项A":"the a","选项B":"an","选项C":"/","选项D":"a","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 4 Helping in the community","题干":"We can ______ the old people in the community.","选项A":"helps","选项B":"helping","选项C":"help","选项D":"helped","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 4 Helping in the community","题干":"We can ______ up the rubbish in the park.","选项A":"picks","选项B":"pick","选项C":"picking","选项D":"picked","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 4 Helping in the community","题干":"The ______ keeps our city clean.","选项A":"cleaner","选项B":"cleaning","选项C":"cleans","选项D":"clean","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 4 Helping in the community","题干":"Let's ______ the park together.","选项A":"clean","选项B":"to clean","选项C":"cleaning","选项D":"cleans","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 4 Helping in the community","题干":"We should be ______ to others.","选项A":"friendly","选项B":"friendlily","选项C":"friend","选项D":"friends","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 5 The weather and us","题干":"—What's the weather like today? —It's ______. Take your umbrella.","选项A":"rained","选项B":"rain","选项C":"rains","选项D":"rainy","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 5 The weather and us","题干":"It's ______ today. Let's make a snowman.","选项A":"snowy","选项B":"snow","选项C":"snowing","选项D":"snows","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 5 The weather and us","题干":"It's hot and ______ in summer here.","选项A":"suns","选项B":"sunning","选项C":"sun","选项D":"sunny","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 5 The weather and us","题干":"—Is it windy today? —No, ______.","选项A":"it not","选项B":"it is","选项C":"it isn't","选项D":"it does not","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 5 The weather and us","题干":"In different seasons, we wear different ______.","选项A":"cloths","选项B":"clothing","选项C":"clothes","选项D":"cloth","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 6 Changing for the seasons","题干":"There are four ______ in a year.","选项A":"seasones","选项B":"seasonal","选项C":"season","选项D":"seasons","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 6 Changing for the seasons","题干":"In ______, leaves turn yellow and fall.","选项A":"winter","选项B":"spring","选项C":"summer","选项D":"autumn","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 6 Changing for the seasons","题干":"It's cold in ______. We wear coats and scarves.","选项A":"winter","选项B":"autumn","选项C":"spring","选项D":"summer","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 6 Changing for the seasons","题干":"Spring is ______. Flowers come out.","选项A":"hot","选项B":"cold","选项C":"warm","选项D":"snowy","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"四年级上册","单元":"Unit 6 Changing for the seasons","题干":"—Which season do you like best? —I like ______ best. I can swim.","选项A":"autumn","选项B":"summer","选项C":"spring","选项D":"winter","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 1 Different friends","题干":"Tom is ______ than his brother.","选项A":"taller","选项B":"more tall","选项C":"tallest","选项D":"tall","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 1 Different friends","题干":"She is the ______ girl in our class.","选项A":"tall","选项B":"taller","选项C":"tallest","选项D":"more tall","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 1 Different friends","题干":"My friend is different ______ me.","选项A":"with","选项B":"for","选项C":"from","选项D":"to","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 1 Different friends","题干":"—What's she like? —She is ______.","选项A":"friend","选项B":"friendlily","选项C":"friendly","选项D":"friends","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 1 Different friends","题干":"Lucy ______ longer hair than me.","选项A":"has","选项B":"have","选项C":"are","选项D":"is","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 2 My feelings","题干":"—How do you feel? —I feel ______. I lost my pen.","选项A":"happy","选项B":"sad","选项C":"angry","选项D":"excited","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 2 My feelings","题干":"He is ______ because he got a new bike.","选项A":"afraid","选项B":"angry","选项C":"sad","选项D":"happy","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 2 My feelings","题干":"Don't be ______. We can help you.","选项A":"excited","选项B":"proud","选项C":"happy","选项D":"afraid","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 2 My feelings","题干":"She is ______ because her dog is ill.","选项A":"worried","选项B":"happy","选项C":"angry","选项D":"excited","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 2 My feelings","题干":"Take a deep breath. You will feel ______.","选项A":"well","选项B":"best","选项C":"good","选项D":"better","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 3 Work and play","题干":"My mother ______ in a hospital. She is a doctor.","选项A":"working","选项B":"work","选项C":"worked","选项D":"works","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 3 Work and play","题干":"—What does your father do? —He is a ______.","选项A":"police","选项B":"police officer","选项C":"police officers","选项D":"policeman officer","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 3 Work and play","题干":"He ______ to work by bus every day.","选项A":"goes","选项B":"went","选项C":"going","选项D":"go","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 3 Work and play","题干":"I usually ______ football after school.","选项A":"plays","选项B":"playing","选项C":"played","选项D":"play","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 3 Work and play","题干":"She doesn't ______ TV on school nights.","选项A":"watches","选项B":"watching","选项C":"watched","选项D":"watch","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 4 Healthy habits","题干":"You should ______ more water every day.","选项A":"drink","选项B":"drank","选项C":"drinks","选项D":"drinking","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 4 Healthy habits","题干":"We ______ eat too much candy.","选项A":"can","选项B":"shouldn't","选项C":"must","选项D":"should","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 4 Healthy habits","题干":"Going to bed early is a ______ habit.","选项A":"healthy","选项B":"unhealthy","选项C":"health","选项D":"healthily","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 4 Healthy habits","题干":"He ______ his teeth twice a day.","选项A":"brushing","选项B":"brushed","选项C":"brushes","选项D":"brush","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 4 Healthy habits","题干":"—How often do you exercise? —______.","选项A":"For a week","选项B":"Twice a week","选项C":"In a week","选项D":"Two weeks","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 5 Food we eat","题干":"I'd like some ______, please.","选项A":"noodless","选项B":"noodles","选项C":"noodle","选项D":"a noodle","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 5 Food we eat","题干":"There ______ some milk in the glass.","选项A":"have","选项B":"be","选项C":"are","选项D":"is","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 5 Food we eat","题干":"—Would you like an apple? —______","选项A":"Yes, I do.","选项B":"Yes, I'd like.","选项C":"Yes, please.","选项D":"No, please.","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 5 Food we eat","题干":"We need some ______ to make a salad.","选项A":"vegetabless","选项B":"vegetable","选项C":"vegetables","选项D":"a vegetables","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 5 Food we eat","题干":"How ______ eggs do you want?","选项A":"some","选项B":"any","选项C":"much","选项D":"many","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 6 Nature and us","题干":"There ______ many trees in the forest.","选项A":"be","选项B":"has","选项C":"are","选项D":"is","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 6 Nature and us","题干":"We should ______ water.","选项A":"save","选项B":"saving","选项C":"saved","选项D":"saves","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 6 Nature and us","题干":"Don't ______ trees.","选项A":"cut in","选项B":"cut down","选项C":"cut off","选项D":"cut up","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 6 Nature and us","题干":"The air is fresh in the ______.","选项A":"street","选项B":"factory","选项C":"city","选项D":"forest","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"五年级上册","单元":"Unit 6 Nature and us","题干":"Animals ______ us. We should protect them.","选项A":"needs","选项B":"need","选项C":"needed","选项D":"needing","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 1 Amazing places","题干":"I ______ to Beijing last summer.","选项A":"go","选项B":"going","选项C":"goes","选项D":"went","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 1 Amazing places","题干":"—Where did you go? —I ______ to the Great Wall.","选项A":"went","选项B":"going","选项C":"go","选项D":"goes","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 1 Amazing places","题干":"The food ______ delicious there.","选项A":"are","选项B":"were","选项C":"was","选项D":"is","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 1 Amazing places","题干":"We ______ many photos on the trip.","选项A":"taked","选项B":"takes","选项C":"took","选项D":"take","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 1 Amazing places","题干":"—Did you have a good time? —Yes, I ______.","选项A":"did","选项B":"do","选项C":"am","选项D":"was","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 2 Getting together","题干":"We ______ dumplings at the Spring Festival.","选项A":"eats","选项B":"ate","选项C":"eat","选项D":"eated","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 2 Getting together","题干":"—What did you do at the party? —We ______ songs.","选项A":"sing","选项B":"singed","选项C":"sang","选项D":"sings","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 2 Getting together","题干":"They ______ a big dinner together last night.","选项A":"haved","选项B":"had","选项C":"have","选项D":"has","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 2 Getting together","题干":"—When did you get together? —Last ______.","选项A":"a week","选项B":"weeks","选项C":"week","选项D":"weekly","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 2 Getting together","题干":"Everyone ______ happy at the party.","选项A":"was","选项B":"is","选项C":"were","选项D":"are","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 3 Healthy life","题干":"You look ill. You should ______ a doctor.","选项A":"see","选项B":"saw","选项C":"sees","选项D":"seeing","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 3 Healthy life","题干":"He has a ______. He should drink hot water.","选项A":"cold","选项B":"colds","选项C":"coldly","选项D":"a colds","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 3 Healthy life","题干":"Don't eat too much fast food. It's ______.","选项A":"healthy","选项B":"health","选项C":"healthily","选项D":"unhealthy","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 3 Healthy life","题干":"You ______ stay up late. It's bad for you.","选项A":"must","选项B":"shouldn't","选项C":"should","选项D":"can","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 3 Healthy life","题干":"Exercise every day ______ you healthy.","选项A":"makes","选项B":"make","选项C":"made","选项D":"making","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 4 Managing money well","题干":"I want to buy this book. It ______ 20 yuan.","选项A":"costing","选项B":"costed","选项C":"costs","选项D":"cost","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 4 Managing money well","题干":"She ______ her money on snacks last week.","选项A":"spend","选项B":"spent","选项C":"spended","选项D":"spends","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 4 Managing money well","题干":"We should ______ money for the future.","选项A":"saves","选项B":"save","选项C":"saving","选项D":"saved","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 4 Managing money well","题干":"—How much is it? —______","选项A":"It 15 yuan.","选项B":"They is 15 yuan.","选项C":"It are 15 yuan.","选项D":"It's 15 yuan.","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 4 Managing money well","题干":"He is going to ______ a new bike next month.","选项A":"buy","选项B":"buys","选项C":"bought","选项D":"buying","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 5 Exploring space","题干":"The moon ______ around the earth.","选项A":"go","选项B":"went","选项C":"goes","选项D":"going","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 5 Exploring space","题干":"Astronauts ______ to space by rocket.","选项A":"go","选项B":"going","选项C":"went","选项D":"goes","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 5 Exploring space","题干":"There ______ no air on the moon.","选项A":"are","选项B":"have","选项C":"is","选项D":"be","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 5 Exploring space","题干":"China ______ a rover to Mars in 2021.","选项A":"send","选项B":"sent","选项C":"sended","选项D":"sends","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 5 Exploring space","题干":"The sun is a ______.","选项A":"rocket","选项B":"moon","选项C":"star","选项D":"planet","答案":"C","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 6 Energy, nature and us","题干":"We should use ______ energy, like solar power.","选项A":"old","选项B":"clean","选项C":"dirty","选项D":"bad","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 6 Energy, nature and us","题干":"Don't waste ______. Turn off the lights.","选项A":"electricity","选项B":"electric","选项C":"water power","选项D":"electrical","答案":"A","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 6 Energy, nature and us","题干":"Rubbish ______ the earth.","选项A":"polluting","选项B":"pollute","选项C":"polluted","选项D":"pollutes","答案":"D","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 6 Energy, nature and us","题干":"We should ______ paper and bottles.","选项A":"recycled","选项B":"recycle","选项C":"recycling","选项D":"recycles","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"},{"科目":"英语","版本":"人教PEP2024","年级":"六年级上册","单元":"Unit 6 Energy, nature and us","题干":"Wind and sun give us ______.","选项A":"energetic","选项B":"energy","选项C":"energys","选项D":"energies","答案":"B","解析":"考查本单元核心词汇与句型。","难度":"容易"}];
const TEXTBOOK = {"chinese":{"name":"语文 · 统编版（2024）","units":{"4":{"上册":["第一单元 自然风光","第二单元 提问策略","第三单元 连续观察","第四单元 神话","第五单元 习作：把一件事写清楚","第六单元 童年生活","第七单元 家国情怀","第八单元 历史传说故事"]},"5":{"上册":["第一单元 万物有灵","第二单元 阅读策略","第三单元 民间故事","第四单元 家国情怀","第五单元 说明文","第六单元 父母之爱","第七单元 四时景物","第八单元 读书明智"]},"6":{"上册":["第一单元 触摸自然","第二单元 革命岁月","第三单元 有目的地阅读","第四单元 小说天地","第五单元 围绕中心意思写","第六单元 保护环境","第七单元 艺术之美","第八单元 走近鲁迅"]}}},"math":{"北师大版2024":{"name":"数学 · 北师大版（2024）","units":{"4":{"上册":["第一单元 认识更大的数","第二单元 线与角","第三单元 乘法","第四单元 运算律","第五单元 方向与位置","第六单元 除法","第七单元 生活中的负数","第八单元 可能性"]},"5":{"上册":["第一单元 小数的再认识和加减法","第二单元 三角形的再认识","第三单元 小数乘法","第四单元 用字母表示（一）","第五单元 多边形的面积","第六单元 图形的位置与运动（一）","第七单元 倍数与因数","第八单元 可能性"]},"6":{"上册":["第一单元 分数除法","第二单元 圆","第三单元 用字母表示（二）","第四单元 分数的应用","第五单元 比的认识","第六单元 确定位置","第七单元 百分数的认识与应用（一）","第八单元 观察物体（二）","第九单元 数据的表示和分析（三）"]}}}},"english":{"name":"英语 · 人教 PEP（2024）","units":{"4":{"上册":["Unit 1 Helping at home","Unit 2 My friends","Unit 3 Places we live in","Unit 4 Helping in the community","Unit 5 The weather and us","Unit 6 Changing for the seasons"]},"5":{"上册":["Unit 1 Different friends","Unit 2 My feelings","Unit 3 Work and play","Unit 4 Healthy habits","Unit 5 Food we eat","Unit 6 Nature and us"]},"6":{"上册":["Unit 1 Amazing places","Unit 2 Getting together","Unit 3 Healthy life","Unit 4 Managing money well","Unit 5 Exploring space","Unit 6 Energy, nature and us"]}}}};

/* ---------- 数据层：地图主题 ---------- */
const MAPS = [{"id":"desert","name":"沙漠","buffName":"流沙漫天","buffIcon":"⏳","buffDesc":"攻击命中率-10%；情感伤害+20%，情感伤害+20%；记忆伤害-20%，记忆伤害-20%"},{"id":"grassland","name":"草原","buffName":"一望无际","buffIcon":"🛣️","buffDesc":"敌人移速+10%；记忆伤害+20%，理性伤害+20%；记忆伤害-20%，理性伤害-20%"},{"id":"forest","name":"森林","buffName":"茂林障目","buffIcon":"🌳","buffDesc":"敌人生命+15%；记忆伤害+20%，情感伤害+20%；记忆伤害-20%，理性伤害-20%"},{"id":"lake","name":"湖泊","buffName":"水浅泥泞","buffIcon":"💦","buffDesc":"技能冷却+15%；记忆伤害+20%，理性伤害+20%；情感伤害-20%，记忆伤害-20%"},{"id":"deepsea","name":"海洋","buffName":"深水甬道","buffIcon":"🌀","buffDesc":"敌人移动时有10%概率开启传送门转移位置（单次传送距离不超过20%路程，触发后冷却8秒，进入本地图时传送处于冷却中）；情感伤害+20%，记忆伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"cave","name":"洞穴","buffName":"逼仄幽闭","buffIcon":"😣","buffDesc":"攻击命中率-25%；理性伤害+20%，理性伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"reason","name":"天空","buffName":"浮空航道","buffIcon":"✈️","buffDesc":"敌人移速+25%；情感伤害+20%，理性伤害+20%；理性伤害-20%，理性伤害-20%"},{"id":"cosmos","name":"宇宙","buffName":"空间虫洞","buffIcon":"🌌","buffDesc":"敌人移动时有25%概率开启传送门转移位置（单次传送距离不超过20%路程，触发后冷却8秒，进入本地图时传送处于冷却中）；理性伤害+20%，理性伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"mars","name":"火星","buffName":"炽热荒原","buffIcon":"☀️","buffDesc":"敌人移速+10%；情感伤害+20%，理性伤害+20%；记忆伤害-20%，理性伤害-20%"},{"id":"abyss","name":"深渊","buffName":"深海重压","buffIcon":"🌑","buffDesc":"敌人生命+15%；记忆伤害+20%，理性伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"lava","name":"熔岩","buffName":"岩浆沸腾","buffIcon":"🌋","buffDesc":"敌人移速+15%；情感伤害+20%，情感伤害+20%；记忆伤害-20%，理性伤害-20%"},{"id":"tundra","name":"冰原","buffName":"极寒冰封","buffIcon":"🧊","buffDesc":"机关攻击间隔+15%；记忆伤害+20%，记忆伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"bridge","name":"舰桥","buffName":"全息干扰","buffIcon":"🖥️","buffDesc":"攻击命中率-10%；理性伤害+20%，理性伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"stage","name":"舞台","buffName":"聚光舞台","buffIcon":"🎬","buffDesc":"机关攻击间隔-15%；理性伤害+20%，理性伤害+20%；记忆伤害-20%，情感伤害-20%"},{"id":"plateau","name":"高原","buffName":"稀薄劲风","buffIcon":"🌬️","buffDesc":"敌人移速+15%；记忆伤害+20%，理性伤害+20%；情感伤害-20%，理性伤害-20%"},{"id":"moon","name":"月球","buffName":"月面宝藏","buffIcon":"💎","buffDesc":"答对题额外获得2金币；理性伤害+20%，理性伤害+20%；记忆伤害-20%，情感伤害-20%"},{"id":"thundercloud","name":"雷云","buffName":"闷雷涌动","buffIcon":"⛈️","buffDesc":"敌人移速+10%；情感伤害+25%，理性伤害+15%；记忆伤害-20%，记忆伤害-20%"},{"id":"wulin","name":"武林","buffName":"武道内劲","buffIcon":"🗡️","buffDesc":"敌人移速+10%；理性伤害+25%，理性伤害+15%；记忆伤害-20%，情感伤害-20%"},{"id":"heaven","name":"天堂","buffName":"圣光普照","buffIcon":"☀️","buffDesc":"敌人生命+15%；理性伤害+25%，理性伤害+15%；理性伤害-20%，情感伤害-20%"},{"id":"backstage","name":"幕后","buffName":"黑暗帷幕","buffIcon":"🌑","buffDesc":"机关攻击间隔+15%；情感伤害+25%，理性伤害+15%；理性伤害-20%，理性伤害-20%"}];
/* ---------- 新增 12 张机制地图（第 21–32 关） ---------- */
const MAP_MODS = {
  sandglass:   { eSpd:0.90, tCd:1.15 },
  frostlake:   { eSpd:1.22, tCd:1.10 },
  lavarift:    { burn:0.012, gold0:0.70 },
  fogcity:     { range:0.80, eHp:0.90 },
  windplateau: { eSpd:1.25, gold:1.35 },
  tideharbor:  { tide:0.30 },
  wormhole:    { teleport:0.12 },
  twinhall:    { eHp:1.12 },
  nighttheater:{ range:0.85, gold:1.25 },
  starring:    { eSpd:1.12 },
  bramble:     { eHp:1.20, slotMul:1.15 },
  cloudstairs: { eSpd:1.15, tCd:0.90 },
};
MAPS.push(
 {id:'sandglass',   name:'沙漏回廊', buffIcon:'⏳', buffName:'流沙迟滞', buffDesc:'敌人移速 −10%，但塔攻击间隔 +15%：路很长，考验持续输出。'},
 {id:'frostlake',   name:'冰封湖面', buffIcon:'🧊', buffName:'薄冰冰面', buffDesc:'冰面让敌人移速 +22%，同时机关结霜攻击间隔 +10%。'},
 {id:'lavarift',    name:'熔岩裂谷', buffIcon:'🌋', buffName:'岩浆着火', buffDesc:'敌人每秒烧掉 1.2% 最大生命（自己也扛不住），但开局金币 −30%：速刷图。'},
 {id:'fogcity',     name:'迷雾古城', buffIcon:'🌫', buffName:'浓雾蔽目', buffDesc:'机关射程 −20%，但敌人生命 −10%：视野很近的贴身战。'},
 {id:'windplateau', name:'疾风高原', buffIcon:'🌬', buffName:'顺风疾行', buffDesc:'敌人移速 +25%，击杀金币 +35%：钱多跑得快，塔要够密。'},
 {id:'tideharbor',  name:'潮汐港湾', buffIcon:'🌊', buffName:'涨潮', buffDesc:'每 26 秒涨潮 6 秒，期间全线敌人加速 30%。'},
 {id:'wormhole',    name:'虫洞回廊', buffIcon:'🌀', buffName:'空间跳跃', buffDesc:'敌人每秒有 12% 概率瞬移前进一小段（同一只 6 秒冷却）。'},
 {id:'twinhall',    name:'双生回廊', buffIcon:'🪞', buffName:'镜像夹击', buffDesc:'两条路交叉成 X，敌人生命 +12%。'},
 {id:'nighttheater',name:'永夜剧院', buffIcon:'🎭', buffName:'聚光灯', buffDesc:'机关射程 −15%，但击杀金币 +25%。'},
 {id:'starring',    name:'星环轨道', buffIcon:'🪐', buffName:'环轨超长路', buffDesc:'一整圈的超长路线，敌人移速 +12%，适合堆多塔。'},
 {id:'bramble',     name:'荆棘迷宫', buffIcon:'🌿', buffName:'荆棘丛生', buffDesc:'敌人生命 +20%，但可建塔位 +15%。'},
 {id:'cloudstairs', name:'云海天梯', buffIcon:'☁️', buffName:'云梯疾行', buffDesc:'敌人移速 +15%，机关攻击间隔 −10%：双方都快。'},
);



/* ---------- 第 33–50 关机制（新增：regen 敌人自愈 / pack 每波加兵） ---------- */
Object.assign(MAP_MODS, {
  meltworks:    { gold:1.40, eHp:1.15 },
  saltflat:     { eSpd:1.18, tCd:1.10 },
  snowridge:    { eSpd:1.30, slotMul:1.12 },
  rootcourt:    { eHp:1.25, gold:1.20 },
  stardust:     { teleport:0.08, eSpd:1.10 },
  thundertower: { tCd:0.85, regen:0.006 },
  bloodaltar:   { regen:0.010, gold:1.30 },
  gearworks:    { pack:3, tCd:0.90 },
  shadowwalk:   { range:0.75, eSpd:1.12 },
  tidebreak:    { tide:0.35, eSpd:1.10 },
  sandtomb:     { eHp:1.30, gold0:0.60 },
  crystalcave:  { eHp:1.10, slotMul:1.20 },
  forgeheart:   { burn:0.020, pack:2 },
  silentsnow:   { eSpd:1.20, range:0.85 },
  floatingstones:{ teleport:0.15, eSpd:1.15 },
  rustfort:     { eHp:1.20, pack:2 },
  auroraplain:  { regen:0.008, gold:1.25 },
  finalgate:    { eHp:1.40, eSpd:1.20, gold:1.50 },
});

/* ---------- 第 33–50 关：18 张新地图 ---------- */
MAPS.push(
 {id:'meltworks',    name:'熔金铸造厂', buffIcon:'🏭', buffName:'滚烫钢水', buffDesc:'击杀金币 +40%，敌人生命 +15%：钱多也硬，考验输出。'},
 {id:'saltflat',     name:'盐碱荒滩',   buffIcon:'🧂', buffName:'盐壳打滑', buffDesc:'敌人移速 +18%，机关装填 +10%：追不上也打不快。'},
 {id:'snowridge',    name:'雪脊山脊',   buffIcon:'🏔️', buffName:'雪脊风道', buffDesc:'敌人移速 +30%，可建塔位 +12%：路窄人多，靠塔位堆密度。'},
 {id:'rootcourt',    name:'巨树根庭',   buffIcon:'🌳', buffName:'盘根错节', buffDesc:'敌人生命 +25%，击杀金币 +20%。'},
 {id:'stardust',     name:'星尘浅滩',   buffIcon:'✨', buffName:'星尘跃迁', buffDesc:'敌人每秒 8% 概率向前跃一小段。'},
 {id:'thundertower', name:'雷霆塔林',   buffIcon:'⚡', buffName:'雷励充能', buffDesc:'机关装填 −15%，但敌人每秒自愈 0.6% 最大生命：要嘛一次打穿。'},
 {id:'bloodaltar',   name:'血月祭坛',   buffIcon:'🩸', buffName:'血月回生', buffDesc:'敌人每秒自愈 1% 最大生命，击杀金币 +30%：压血线的塔在这里更值钱。'},
 {id:'gearworks',    name:'齿轮工坊',   buffIcon:'⚙️', buffName:'流水线', buffDesc:'每波敌人 +3 只，机关装填 −10%：数量压过来。'},
 {id:'shadowwalk',   name:'幽影长廊',   buffIcon:'🌑', buffName:'幽影蔽目', buffDesc:'机关射程 −25%，敌人移速 +12%：只能贴脸打。'},
 {id:'tidebreak',    name:'潮涌断桥',   buffIcon:'🌊', buffName:'断桥潮涌', buffDesc:'每 26 秒涨潮 6 秒，期间全线敌人加速 35%。'},
 {id:'sandtomb',     name:'黄沙墓冢',   buffIcon:'🏺', buffName:'沉沙墓道', buffDesc:'敌人生命 +30%，开局金币 −40%：开局最穷的一关。'},
 {id:'crystalcave',  name:'水晶洞窟',   buffIcon:'💎', buffName:'晶簇折射', buffDesc:'敌人生命 +10%，可建塔位 +20%：塔位最多的一张图。'},
 {id:'forgeheart',   name:'熔炉之心',   buffIcon:'🔥', buffName:'炉心着火', buffDesc:'敌人每秒烧掉 2% 最大生命（自己也会被烧），每波 +2 只。'},
 {id:'silentsnow',   name:'寂静雪原',   buffIcon:'❄️', buffName:'寂静风雪', buffDesc:'敌人移速 +20%，机关射程 −15%。'},
 {id:'floatingstones',name:'浮空石阵',  buffIcon:'🪨', buffName:'浮石乱流', buffDesc:'敌人每秒 15% 概率瞬移前冲，移速 +15%。'},
 {id:'rustfort',     name:'铁锈要塞',   buffIcon:'🛡️', buffName:'锈甲厚壁', buffDesc:'敌人生命 +20%，每波 +2 只：纯消耗战。'},
 {id:'auroraplain',  name:'极光平原',   buffIcon:'🌌', buffName:'极光回响', buffDesc:'敌人每秒自愈 0.8%，击杀金币 +25%。'},
 {id:'finalgate',    name:'边境终关',   buffIcon:'👑', buffName:'终关死守', buffDesc:'敌人生命 +40%、移速 +20%、金币 +50%：50 关的最后一战。'},
);

/* ---------- 常量口径（来自改动清单） ---------- */
const OPENING_SSR = ['poseidon','dracula','windwhisperer','raphael','cowboy','meteor','dragon']; // 合金机甲、独角兽降SR后为七位
const DOWNGRADED_SR = ['fengine','mecha','zhupaoshi','heiran'];
const OLD_SSR11 = ['xuenv','poseidon','dracula','windwhisperer','raphael','mermaid','shenghen','suiren','cowboy','dragon','meteor']; // 老英雄 11 位：常规池 + 常规自选卡
const NEW_SSR = HEROES.filter(h=>h.star===5 && !h.limited && !OLD_SSR11.includes(h.id)).map(h=>h.id); // 新英雄 SSR：特邀池 + 新星自选卡
const TOWER_COSTS = {
  arrow:{build:50,up1:30,up2:50,up3:80},
  cannon:{build:80,up1:50,up2:80,up3:128},
  rune:{build:70,up1:45,up2:70,up3:110},
  hero:{build:100,up1:60,up2:90,up3:144},
};
const GOLD_PER_KILL = {normal:6,elite:15};
const GROUP_SIZE = wave => Math.min(6, 4 + Math.floor((wave-1)/3)); // 每组4-6只随波次递增
const PLAYER_LEVEL_MAX = 60;
const MANA_REGEN_PER_SEC = 4;
const MANA_REGEN_IDLE = 0.5;   // 非教学层的被动能量回复：极低，能量主要靠答对题攒
const RARITY_OF = h => h.limited ? 'UR' : (h.star===5?'SSR':h.star===4?'SR':'R');
const RARITY_CINE = {};   /* 演出视频暂停：先用立绘演出，等新素材再开 {UR:1,SSR:1} */
function hasCine(h){ return h && RARITY_CINE[RARITY_OF(h)] ? true : false; }
const ELEM_NAME = {emotion:'情感',reason:'理性',memory:'记忆'};
const ELEM_CLS = {emotion:'emotion',reason:'reason',memory:'memory'};

/* ---------- 存档层：localStorage ---------- */
const SAVE_PREFIX = 'bjsc_v1_';
const Storage = {
  get(k, d){ try{ const v = localStorage.getItem(SAVE_PREFIX+k); return v?JSON.parse(v):d; }catch(e){ return d; } },
  set(k, v){
    try{ localStorage.setItem(SAVE_PREFIX+k, JSON.stringify(v)); return true; }
    catch(e){ console.warn('storage set fail', k, e && e.name); return false; }
  },
  del(k){ try{ localStorage.removeItem(SAVE_PREFIX+k); }catch(e){} },
};
const SAVE_SLOTS = 6;    // 这台平板固定放 6 个存档（够这几个人用）
function saveList(){ return Storage.get('saves', []); } // [{id,name,no,created}]
function currentSaveId(){ return Storage.get('currentSave', null); }
function saveData(id){
  const raw = Storage.get('save_'+id, null);
  if(raw) return sanitizeSave(raw);
  // 主档读不出来（被截断/损坏）就退回上一份自动备份
  const bak = Storage.get('save_'+id+'__bak', null);
  if(bak){
    try{ console.warn('主存档损坏，已从自动备份恢复'); }catch(_){}
    const d = sanitizeSave(bak);
    Storage.set('save_'+id, d);
    return d;
  }
  return sanitizeSave(null);
}
let __saveFailT = 0;
function writeSaveData(id, data){
  if(!id || !data) return true;
  try{
    // 写主档前，先把当前这份（上一版）留成备份；只在主档本身可读时才备份
    const prev = Storage.get('save_'+id, null);
    const ok = Storage.set('save_'+id, data);
    if(!ok){
      const now = Date.now();
      if(now - __saveFailT > 8000){
        __saveFailT = now;
        try{ if(typeof toast==='function') toast('⚠️ 存档写入失败：浏览器存储满了，先删掉不用的存档或清理空间'); }catch(_){}
      }
      return false;
    }
    if(prev) Storage.set('save_'+id+'__bak', prev);
    // 保证存档列表里有这个槽位
    const list = saveList();
    if(!list.some(x=>x.id===id) && list.length < SAVE_SLOTS){
      list.push({id, name:data.name||'将军', no:data.classNo||'', created:data.created||Date.now()});
      Storage.set('saves', list);
    }
    return true;
  }catch(e){
    console.warn('存档写入失败', e);
    try{ if(typeof toast==='function') toast('存档写入失败，请检查浏览器存储空间'); }catch(_){}
    return false;
  }
}
function freshSaveData(name){
  return {
    name, created: Date.now(),
    coins: 0, gems: 600, jade: 20, level: 1, exp: 0,
    heroes: ['detective','archer','alchemist','ruibao','lumiere','luban','palasha'], // 初始赠送 R 英雄（瑞宝为活动签到兜底：新注册即送角色卡，皮肤需签到/商城获取）
    heroLevels: {}, team: ['detective','archer','alchemist'],
    breaks: {}, wallLv: 1,
    mats: {wood:30, stone:30, iron:6, copper:3, mithril:1, scroll:5, beer:10, wine:3, forget:1, sweep:3, tea:2},
    treasures: {},
    recruitRecords: [],
    invited: null, invitedPool: [], invitedHistory: [], invitedWeek: null,
    question: {subject:'math', edition:'北师大版2024', grade:4, vol:'上册', units:[]},
    highestLayer: 1,
    pity: {normal:0, echo:0, limited:0},
    shards: {},   // 英雄碎片：技能升级只吃这个
    skillLv: {},  // {英雄:{entry:入场, passive:被动, ult:决战, link:连携}} 各 1~10
    heroLv: {},   // 历练等级 1~100
    heroLvExp: {},// 历练经验
    heroLvBreak: {},// 突破次数 0~4
    attrPts: {},  // 五维加点 {英雄:{atk,crit,critDmg,cd,faction}}
    wrongBook: [], wrongDay: '', wrongStudied: 0,   // 错题本：错题原样存下来，听讲解/复习可换养成素材
    pet: {type:null, full:70, mood:80, love:0, t:Date.now(), lastPat:0},
    avatar: 'p1', birthday: '', pwd: '',   // 头像（预设/上传 base64）、生日、存档密码哈希
    frame: 'f1', card: 'cd_default', heroUse: {},   // 头像框 / 名片 / 英雄上场次数（熟练度）
    home: {plots:[{c:null,t:0},{c:null,t:0},{c:null,t:0}], pens:[{a:'hen',t:Date.now()}]},   // 家园：农田与动物栏
    mine: {spots:[{miner:null,t:0},{miner:null,t:0},{miner:null,t:0}]},   // 矿场派遣
    workshop: {helper:null, t:0}, forge: null, weapons: [], equip: {}, weaponSeq: 0,   // 工坊与武器
    lightCones: [], equipCone: {}, coneSeq: 0, conePity: 0, conePityUp: 0, conePurple: 0,   // 光锥凝练
    cloud: {url:'', code:'', name:'', token:'', auto:true, last:0},
    rogueBest: 0, rogueRuns: 0, rogueAck: 0,   // 娱乐模式（乱斗）：只记最高层与场次，不产资源
    endlessLv: 51, endlessBest: 0,             // 边境之外（无尽层）：当前挑战层 / 历史最深层
    codexKill: {}, codexMap: {}, codexFarm: {}, seals: {},   // 收藏：击败过的敌人 / 通关过的区域 / 收获过的作物动物 / 已解锁纪念章
    killStat: {normal:0, elite:0, boss:0},
    flags: {ruibaoPending:false},
    ageMode: 'minor',   // 游玩模式：'adult' 成年（免答题直接战斗） / 'minor' 未成年（答题驱动战斗，纯答题也能过关）
  };
}
/* ---------- 存档版本与兜底合并（读档时补齐缺失字段，不清空旧档） ---------- */
const SAVE_VERSION = 1;
function sanitizeSave(raw){
  const def = freshSaveData('将军');
  const d = raw && typeof raw === 'object' ? Object.assign({}, def, raw) : Object.assign({}, def);
  // 数组/对象字段类型校验，缺失或类型错就补默认值
  const arr = ['heroes','team','treasures','recruitRecords','invitedHistory','wrongBook','mail','teams','qRecent','weapons','lightCones'];
  const obj = ['shards','skillLv','heroLv','heroLvExp','heroLvBreak','attrPts','pity','pityUp','mats','pet','cloud','home','mine','workshop','question','heroUse','equip','equipCone','heroLevels','breaks','codexKill','codexMap','codexFarm','seals','killStat','skins','checkin','flags'];
  // 旧档里 skins 曾按数组存过，这里转成对象（{英雄id:true} 表示穿着这套皮肤）
  if(Array.isArray(d.skins)){ const _so={}; d.skins.forEach(function(k){ if(typeof k==='string') _so[k]=true; }); d.skins=_so; }
  arr.forEach(k=>{ if(!Array.isArray(d[k])) d[k] = Array.isArray(def[k])? def[k].slice() : []; });
  obj.forEach(k=>{ if(!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = Object.assign({}, def[k]||{}); });
  ['teamMain','techPts','techPtsUsed','wrongStudied','weaponSeq','rogueBest','rogueRuns','rogueAck','coneSeq','conePity','conePityUp','conePurple'].forEach(k=>{ if(typeof d[k]!=='number' || !isFinite(d[k])) d[k]=typeof def[k]==='number'?def[k]:0; });
  if(!Array.isArray(d.invitedPool)) d.invitedPool = [];
  if(!Array.isArray(d.weapons)) d.weapons = [];
  if(!Array.isArray(d.equip) || typeof d.equip !== 'object') d.equip = {};
  ['gems','jade','level','exp','wallLv','highestLayer','weaponSeq','created','endlessLv','endlessBest'].forEach(k=>{ if(typeof d[k]!=='number') d[k]=def[k]||0; });
  // 游玩模式由生日身份锁定：有生日按成年/未成年判定，缺生日的旧档兜底为未成年
  // 测试账户（龙龙老师）豁免锁定，可在账户页手动切换两种模式做测试
  if(!isTeacherName(d.name)){
    if(isAdultAge(d.birthday)) d.ageMode = 'adult';
    else d.ageMode = 'minor';
  }
  if(typeof d.coins!=='number') d.coins = 0;
  fixHeroIds(d);
  /* 瑞宝为全员免费兜底英雄：旧存档缺少时先标记待领，登录后弹窗由玩家确认入编，不覆盖已有进度 */
  if(HERO_MAP['ruibao'] && Array.isArray(d.heroes) && !d.heroes.includes('ruibao') && !d.heroes.includes('ruibao')){
    if(!d.flags || typeof d.flags!=='object') d.flags={};
    d.flags.ruibaoPending = true;
  }
  /* 未成年模式：旧木材/矿石/结晶统一折算为万象宝石，清空旧分类 */
  if(d.ageMode==='minor' && d.mats && typeof d.mats==='object'){
    let g=0;
    UNIFY_MATS.forEach(k=>{ g+=(d.mats[k]||0); delete d.mats[k]; });
    if(g>0) d.mats.gemstone=(d.mats.gemstone||0)+g;
  }
  d.saveVersion = SAVE_VERSION;
  return d;
}
/* 旧版本英雄改名 / 改档位 / 改 id 的兜底：能认出来的换到新 id，认不出来的原样留在存档里，绝不静默删角色 */
const HERO_ALIAS = {};
/* 旧版本英雄改名：旧名字 -> 新 id（雪女 → 冰雪女皇，同一人） */
const HERO_NAME_ALIAS = { '雪女':'xuenv' };
function fixHeroIds(d){
  if(!d || typeof d !== 'object') return;
  const fix = id=>{
    if(id == null) return id;
    const k = String(id);
    if(HERO_MAP[k]) return k;
    if(HERO_ALIAS[k] && HERO_MAP[HERO_ALIAS[k]]) return HERO_ALIAS[k];
    const byName = HEROES.find(h=>h.name === k);
    if(byName) return byName.id;
    if(HERO_NAME_ALIAS[k] && HERO_MAP[HERO_NAME_ALIAS[k]]) return HERO_NAME_ALIAS[k];
    const lo = k.toLowerCase().replace(/\s+/g,'');
    const byId = HEROES.find(h=>h.id.toLowerCase() === lo);
    if(byId) return byId.id;
    return k; /* 未知 id 原样保留 */
  };
  if(Array.isArray(d.heroes)){
    const out = [];
    d.heroes.forEach(id=>{ const x = fix(id); if(x && HERO_MAP[x] && !out.includes(x)) out.push(x); });
    d.heroes = out;
  }
  ['team','teamMain2','teamMain3'].forEach(k=>{
    if(Array.isArray(d[k])) d[k] = [...new Set(d[k].map(fix))].filter(x=>x && HERO_MAP[x]);
  });
  if(Array.isArray(d.teams)) d.teams = d.teams.map(t=>({ ...t, heroes: Array.isArray(t.heroes)? [...new Set(t.heroes.map(fix))].filter(x=>x && HERO_MAP[x]) : [] }));
  if(d.teamMain && !HERO_MAP[d.teamMain]) d.teamMain = fix(d.teamMain);
}
function addExp(d, amount){
  const lvBefore = d.level;
  d.exp += amount;
  while(d.level < PLAYER_LEVEL_MAX && d.exp >= expNeed(d.level)){ d.exp -= expNeed(d.level); d.level++; }
  if(d.level >= PLAYER_LEVEL_MAX) d.exp = Math.min(d.exp, expNeed(PLAYER_LEVEL_MAX));
  if(d.level > lvBefore && typeof levelUpReward === 'function') levelUpReward(d, lvBefore, d.level);
}
function expNeed(level){ return 50 + level*30; }

/* ---------- 特邀池：每周一刷新四选一 ---------- */
function weekKey(){ const d = new Date(); const day = d.getDay()||7; d.setDate(d.getDate()-day+1); return d.toISOString().slice(0,10); }
function invitedCandidates(d){
  const pool = NEW_SSR.slice();
  const hist = d.invitedHistory||[];
  let avail = pool.filter(id=>!hist.includes(id));
  if(avail.length < 4){ d.invitedHistory = []; avail = pool.slice(); }
  // 洗牌取4
  for(let i=avail.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [avail[i],avail[j]]=[avail[j],avail[i]]; }
  return avail.slice(0,4);
}
function ensureInvitedPool(d){
  if(d.invited && !NEW_SSR.includes(d.invited)) d.invited = null;
  if(Array.isArray(d.invitedPool) && d.invitedPool.some(id=>!NEW_SSR.includes(id))) d.invitedPool = null;
  const wk = weekKey();
  if(d.invitedWeek !== wk){
    d.invitedWeek = wk;
    d.invited = null;
    d.invitedPool = invitedCandidates(d);
    writeSaveData(currentSaveId(), d);
  }
  if(!d.invitedPool || d.invitedPool.length===0){ d.invitedPool = invitedCandidates(d); writeSaveData(currentSaveId(), d); }
}

/* ---------- 抽卡逻辑：概率与保底对齐国产二游 ---------- */
const GACHA = {ssr:0.008, sr:0.051, r:0.60, frag:0.30, hard:80, soft:73, softStep:0.06, up:0.5, upGuard:1};
function ssrChanceOf(pity){
  if(pity >= GACHA.hard) return 1;
  if(pity >= GACHA.soft) return Math.min(1, GACHA.ssr + (pity - GACHA.soft + 1)*GACHA.softStep);
  return GACHA.ssr;
}
function rollOnce(d, poolType){
  d.pity = d.pity || {}; d.pityUp = d.pityUp || {};
  const key = poolType;
  const pity = (d.pity[key]||0) + 1; d.pity[key] = pity;
  const p5 = ssrChanceOf(pity);
  const roll = Math.random();
  if(roll < p5){
    d.pity[key] = 0;
    let upId = null, others = [];
    if(poolType==='invited'){
      upId = d.invited;
      others = HEROES.filter(h=>h.star===5 && !h.limited && OLD_SSR11.includes(h.id)).map(h=>h.id);
    } else if(poolType.startsWith('lim_')){
      upId = poolType.slice(4);
      others = HEROES.filter(h=>h.limited && h.id!==upId).map(h=>h.id);
    } else {
      others = HEROES.filter(h=>h.star===5 && !h.limited && OLD_SSR11.includes(h.id)).map(h=>h.id);
    }
    let id;
    if(upId && others.length){
      const upPity = d.pityUp[key]||0;
      if(upPity >= GACHA.upGuard || Math.random() < GACHA.up){ id = upId; d.pityUp[key] = 0; }
      else { id = others[Math.floor(Math.random()*others.length)]; d.pityUp[key] = upPity + 1; }
    } else {
      id = others[Math.floor(Math.random()*others.length)] || OPENING_SSR[0];
    }
    return grantHero(d, id);
  }
  if(roll < p5 + GACHA.sr){
    const pool4 = HEROES.filter(h=>h.star===4 && !h.limited);
    return grantHero(d, pool4[Math.floor(Math.random()*pool4.length)].id);
  }
  if(roll < p5 + GACHA.sr + GACHA.r){
    const pool3 = HEROES.filter(h=>h.star===3 && !h.limited);
    return grantHero(d, pool3[Math.floor(Math.random()*pool3.length)].id);
  }
  if(roll < p5 + GACHA.sr + GACHA.r + GACHA.frag){
    const pool = HEROES.filter(h=>!h.limited);
    const h = pool[Math.floor(Math.random()*pool.length)];
    shardAdd(h.id, 3, d);
    return {kind:'frag', heroId:h.id, count:3, text:`获得 ${h.name} 碎片 ×3`};
  }
  const gem = 15 + Math.floor(Math.random()*31);
  d.gems += gem;
  return {kind:'gold', text:`获得 ${gem} 点券`};
}
function grantHero(d, id){
  if(d.heroes.includes(id)){
    shardAdd(id, 12, d);
    return {kind:'dupe', heroId:id, text:`重复英雄 ${HERO_MAP[id].name}，转 ${HERO_MAP[id].name}碎片 ×12`};
  }
  d.heroes.push(id);
  return {kind:'hero', heroId:id, text:`新英雄：${HERO_MAP[id].name}`};
}
/* 未成年模式：所有英雄合并单池，限定(UR)概率低于普通 SSR；抽卡直接扣点券 */
const MINOR_GACHA={ssr:0.008, ur:0.003, sr:0.051, r:0.60};
const MINOR_DRAW_PRICE={1:30, 10:270};
function rollOnceMinor(d){
  d.pity=d.pity||{};
  const key='minor';
  const pity=(d.pity[key]||0)+1; d.pity[key]=pity;
  const pSsr=ssrChanceOf(pity);
  const roll=Math.random();
  const poolSSR=HEROES.filter(h=>h.star===5&&!h.limited);
  const poolUR=HEROES.filter(h=>h.limited);
  const poolSR=HEROES.filter(h=>h.star===4);
  const poolR=HEROES.filter(h=>h.star===3);
  const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
  if(roll<pSsr){
    d.pity[key]=0;
    const urShare=MINOR_GACHA.ur/(MINOR_GACHA.ssr+MINOR_GACHA.ur);
    const useUR=poolUR.length && Math.random()<urShare;
    const pool=useUR?poolUR:poolSSR;
    return grantHero(d, pick(pool).id);
  }
  if(roll<pSsr+MINOR_GACHA.sr && poolSR.length) return grantHero(d, pick(poolSR).id);
  if(roll<pSsr+MINOR_GACHA.sr+MINOR_GACHA.r && poolR.length) return grantHero(d, pick(poolR).id);
  const fragPool=HEROES;
  if(Math.random()<0.5){
    const h=pick(fragPool); shardAdd(h.id,3,d);
    return {kind:'frag',heroId:h.id,count:3,text:`获得 ${h.name} 碎片 ×3`};
  }
  const gem=15+Math.floor(Math.random()*31); d.gems+=gem;
  return {kind:'gold',text:`获得 ${gem} 点券`};
}

/* ---------- 出题 ---------- */
const SUBJ_CN = {math:'数学', chinese:'语文', english:'英语'};
const GRADE_CN = {4:'四年级上册', 5:'五年级上册', 6:'六年级上册'};
/* 数学题参数化生成器：按单元名匹配，答案由程序算出 */
const QGEN = (()=>{
  const ri=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const fmt=n=>{
    if(!isFinite(n)) return String(n);
    if(Number.isInteger(n)) return String(n);
    return String(Number(n.toFixed(2)));
  };
  function mk(text, correct, wrongs, meta){
    const c=String(correct);
    const ws=[];
    wrongs.forEach(w=>{ const s=String(w); if(s!==c && ws.indexOf(s)<0) ws.push(s); });
    let guard=0;
    while(ws.length<3 && guard++<50){
      const n=Number(c);
      const cand = isFinite(n) ? String(Number((n + (ws.length+1)*(n>=0?1:-1)*(1+Math.floor(Math.random()*9))).toFixed(2))) : c+ws.length;
      if(cand!==c && ws.indexOf(cand)<0) ws.push(cand);
    }
    const opts=sh([c,...ws.slice(0,3)]);
    const q={题干:text, 答案:'ABCD'[opts.indexOf(c)]};
    ['A','B','C','D'].forEach((k,i)=>q['选项'+k]=opts[i]);
    q.解析=(meta&&meta.jiexi)||'';
    return q;
  }
  const RULES=[
    {m:'认识更大的数', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const n=ri(12,98)*10000+ri(0,9999);
        const corr=Math.round(n/10000);
        return mk(`${n} 省略万位后面的尾数，约是（　）万。`, corr,
          [Math.floor(n/10000), corr+1, Math.floor(n/10000)+2], {jiexi:`千位上是 ${Math.floor(n%10000/1000)}，四舍五入后约 ${corr} 万`});
      }
      if(k===1){
        const a=ri(3,9)*1000000+ri(0,999999), b=a+ri(1,900000);
        return mk(`比较大小：${a} ○ ${b}，○ 里应填（　）。`, '<', ['>','=',`约等于`], {jiexi:`${a} 小于 ${b}`});
      }
      const w=ri(3,99), n=w*10000;
      return mk(`${n} 改写成用「万」作单位的数是（　）。`, `${w}万`, [`${w*10}万`,`${Math.round(w/10)}万`,`${w}亿`], {jiexi:`去掉末尾 4 个 0，加上「万」`});
    }},
    {m:'线与角', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const a=pick([30,45,60,90]), b=pick([30,45,60]);
        const s=a+b;
        return mk(`用一副三角板拼角，${a}° 和 ${b}° 拼成的角是（　）。`, `${s}°`, [`${Math.abs(a-b)}°`,`${s+15}°`,`${s-30}°`], {jiexi:`${a}° + ${b}° = ${s}°`});
      }
      if(k===1){
        const h=ri(1,12);
        const d=Math.min(h,12-h)*30;
        return mk(`钟面上 ${h} 时整，时针与分针所成的角是（　）。`, `${d}°`, [`${Math.abs(d-30)}°`,`${d+30}°`,`${(d+60)%360}°`], {jiexi:`每一大格 30°，相差 ${Math.min(h,12-h)} 格`});
      }
      const a=ri(10,170);
      return mk(`一个角与 ${a}° 的角正好拼成一个平角，这个角是（　）。`, `${180-a}°`, [`${a}°`,`${90-a>0?90-a:a+10}°`,`${180-a+10}°`], {jiexi:`平角 180°，180° − ${a}° = ${180-a}°`});
    }},
    {m:'乘法', f:()=>{
      const a=ri(112,989), b=ri(12,98);
      const p=a*b;
      return mk(`计算：${a} × ${b} =（　）。`, p, [a*(b+1), a*b+10, (a+10)*b], {jiexi:`${a} × ${b} = ${p}`});
    }},
    {m:'运算律', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const a=ri(12,89), p=99*a;
        return mk(`用简便方法计算：99 × ${a} =（　）。`, p, [100*a, p+99, p-a], {jiexi:`(100−1)×${a} = ${100*a} − ${a} = ${p}`});
      }
      if(k===1){
        const a=ri(12,89), p=101*a;
        return mk(`用简便方法计算：101 × ${a} =（　）。`, p, [100*a, p+a, p-101], {jiexi:`(100+1)×${a} = ${100*a} + ${a} = ${p}`});
      }
      const a=ri(3,9), b=ri(11,49), c=ri(11,49);
      const s=a*(b+c);
      return mk(`用简便方法计算：${a} × ${b} + ${a} × ${c} =（　）。`, s, [a*b+c, a+b+c, s+a], {jiexi:`${a}×(${b}+${c}) = ${a}×${b+c} = ${s}`});
    }},
    {m:'方向与位置', f:()=>{
      const c=ri(1,9), r=ri(1,9);
      if(ri(0,1)){
        return mk(`小明坐在第 ${c} 列第 ${r} 行，用数对表示是（　）。`, `(${c},${r})`, [`(${r},${c})`,`(${c+1},${r})`,`(${c},${r+1})`], {jiexi:`数对先写列再写行`});
      }
      return mk(`数对 (${c}, ${r}) 表示的位置是（　）。`, `第 ${c} 列第 ${r} 行`, [`第 ${r} 列第 ${c} 行`,`第 ${c} 行第 ${r} 列`,`第 ${c+1} 列第 ${r} 行`], {jiexi:`数对中前一个数是列`});
    }},
    {m:'除法', f:()=>{
      const b=ri(12,89), q0=ri(3,29), r0=ri(0,b-1);
      const a=b*q0+r0;
      return mk(`${a} ÷ ${b} 的商是（　），余数是（　）。`, `${q0} 余 ${r0}`, [`${q0+1} 余 ${r0}`,`${q0} 余 ${r0+1}`,`${q0-1>0?q0-1:q0+2} 余 ${r0}`], {jiexi:`${a} = ${b}×${q0} + ${r0}`});
    }},
    {m:'生活中的负数', f:()=>{
      const a=ri(1,15), b=ri(a+1,25);
      if(ri(0,1)){
        return mk(`零下 ${a} ℃ 记作（　）。`, `-${a}℃`, [`+${a}℃`,`${a}℃`,`-${a+1}℃`], {jiexi:`零下用负数表示`});
      }
      return mk(`比较大小：-${b} ℃ ○ -${a} ℃，○ 里应填（　）。`, '<', ['>','=','不能比较'], {jiexi:`零下度数越大温度越低，-${b} 更冷`});
    }},
    {m:'小数的再认识和加减法', f:()=>{
      const a=ri(10,99)/10, b=ri(1,89)/10;
      const s=Math.round((a+b)*100)/100;
      return mk(`计算：${a} + ${b} =（　）。`, fmt(s), [fmt(Math.round((a-b)*100)/100), fmt(s+1), fmt(Math.round((a+b*10)*100)/100)], {jiexi:`小数点对齐后相加`});
    }},
    {m:'小数乘法', f:()=>{
      if(ri(0,1)){
        const a=ri(11,99)/10, b=ri(2,9);
        const p=Math.round(a*b*100)/100;
        return mk(`计算：${a} × ${b} =（　）。`, fmt(p), [fmt(Math.round(p*10*100)/100), fmt(Math.round(p/10*100)/100), fmt(p+1)], {jiexi:`先按整数乘法算，再点小数点`});
      }
      const a=ri(11,49)/10, b=ri(11,49)/10;
      const p=Math.round(a*b*100)/100;
      return mk(`计算：${a} × ${b} =（　）。`, fmt(p), [fmt(Math.round(a*b*10)/100), fmt(p+1), fmt(Math.round(p/10*100)/100)], {jiexi:`两位小数相乘，积有几位小数要点准`});
    }},
    {m:'三角形的再认识', f:()=>{
      const a=ri(30,80), b=ri(30,140-a>30?140-a:30);
      const c=180-a-b;
      if(ri(0,1)){
        return mk(`三角形中两个角分别是 ${a}° 和 ${b}°，第三个角是（　）。`, `${c}°`, [`${a+b}°`,`${180-a}°`,`${c+10}°`], {jiexi:`三角形内角和 180°`});
      }
      const x=ri(3,9), y=ri(x+1,14), z=ri(1,x-1);
      return mk(`三根小棒长 ${x}cm、${y}cm、${z}cm，能围成三角形吗？（　）`, '不能', ['能','一定能','无法判断'], {jiexi:`${z}+${x} ≤ ${y}，两边之和不大于第三边`});
    }},
    {m:'用字母表示（一）', f:()=>{
      const a=ri(2,9), b=ri(1,20), x=ri(2,9);
      const v=a*x+b;
      return mk(`当 a = ${a}，b = ${b}，x = ${x} 时，${a}x + b =（　）。`, v, [a*x-b, a*(x+b), v+a], {jiexi:`${a}×${x}+${b} = ${v}`});
    }},
    {m:'多边形的面积', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const b=ri(4,20), h=ri(3,15);
        return mk(`平行四边形的底是 ${b}cm，高是 ${h}cm，面积是（　）。`, `${b*h}cm²`, [`${b*h/2}cm²`,`${2*(b+h)}cm²`,`${b*h+b}cm²`], {jiexi:`底×高 = ${b*h}`});
      }
      if(k===1){
        const b=ri(4,20), h=ri(3,15);
        const s=b*h/2;
        return mk(`三角形的底是 ${b}cm，高是 ${h}cm，面积是（　）。`, `${fmt(s)}cm²`, [`${b*h}cm²`,`${2*(b+h)}cm²`,`${fmt(b*h*2)}cm²`], {jiexi:`底×高÷2`});
      }
      const a=ri(3,12), b=ri(a+2,20), h=ri(3,14);
      const s=(a+b)*h/2;
      return mk(`梯形的上底 ${a}cm，下底 ${b}cm，高 ${h}cm，面积是（　）。`, `${fmt(s)}cm²`, [`${fmt((a+b)*h)}cm²`,`${fmt(a*b*h/2)}cm²`,`${fmt(s+h)}cm²`], {jiexi:`(上底+下底)×高÷2`});
    }},
    {m:'图形的位置与运动', f:()=>{
      const x=ri(1,8), y=ri(1,8), k=ri(2,5);
      if(ri(0,1)){
        return mk(`点 A 在数对 (${x}, ${y})，向右平移 ${k} 格后的位置是（　）。`, `(${x+k},${y})`, [`(${x},${y+k})`,`(${x+k},${y+k})`,`(${x-k>0?x-k:x+1},${y})`], {jiexi:`向右平移，列数增加`});
      }
      return mk(`点 A 在数对 (${x}, ${y})，向上平移 ${k} 格后的位置是（　）。`, `(${x},${y+k})`, [`(${x+k},${y})`,`(${x+k},${y+k})`,`(${x},${y-k>0?y-k:y+1})`], {jiexi:`向上平移，行数增加`});
    }},
    {m:'倍数与因数', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const n=ri(4,60)*3;
        return mk(`${n} 是（　）的倍数。`, '3', ['4','7','8'], {jiexi:`${n} 各位数字之和是 3 的倍数`});
      }
      if(k===1){
        const p=pick([2,3,5,7,11,13,17,19]);
        return mk(`${p} 是（　）。`, '质数', ['合数','既不是质数也不是合数','偶数'], {jiexi:`${p} 只有 1 和它本身两个因数`});
      }
      const n=ri(2,12);
      return mk(`${n} 的因数一共有（　）个。`, (()=>{let c=0;for(let i=1;i<=n;i++) if(n%i===0) c++;return c;})(), [n, n+1, 2], {jiexi:`成对找出 ${n} 的因数`});
    }},
    {m:'分数除法', f:()=>{
      const mf=()=>{ const d=ri(2,9); const n=ri(1,d-1); const g=gcd(n,d); return [n/g,d/g]; };
      const [a,b]=mf(); const [c,d]=mf();
      const num=a*d, den=b*c, g=gcd(num,den);
      const corr = (den/g===1) ? `${num/g}` : `${num/g}/${den/g}`;
      return mk(`${a}/${b} ÷ ${c}/${d} =（　）。`, corr, [`${a*c}/${b*d}`,`${a+b}/${c+d}`,`${num}/${den}`], {jiexi:`除以一个分数等于乘它的倒数，约分后是 ${corr}`});
    }},
    {m:'圆', f:()=>{
      const r=ri(2,12);
      if(ri(0,1)){
        const c=Math.round(2*3.14*r*100)/100;
        return mk(`半径 ${r}cm 的圆，周长是（　）cm。（π 取 3.14）`, fmt(c), [fmt(r*3.14), fmt(2*r), fmt(Math.round(3.14*r*r*100)/100)], {jiexi:`C = 2πr = ${fmt(c)}`});
      }
      const s=Math.round(3.14*r*r*100)/100;
      return mk(`半径 ${r}cm 的圆，面积是（　）cm²。（π 取 3.14）`, fmt(s), [fmt(2*3.14*r), fmt(3.14*2*r*r), fmt(Math.round(s/2*100)/100)], {jiexi:`S = πr² = ${fmt(s)}`});
    }},
    {m:'用字母表示（二）', f:()=>{
      const a=ri(2,9), x=ri(2,12), b=ri(1,30);
      const c=a*x+b;
      return mk(`解方程：${a}x + ${b} = ${c}，x =（　）。`, x, [x+1, Math.round(c/a), x-1>0?x-1:x+2], {jiexi:`${a}x = ${c-b}，x = ${x}`});
    }},
    {m:'分数的应用', f:()=>{
      const n=pick([12,18,20,24,30,36,40,48,60]);
      const d=pick([2,3,4,5,6]);
      const v=n/d;
      return mk(`${n} 的 1/${d} 是（　）。`, v, [n*d, v+1, n-d], {jiexi:`${n} ÷ ${d} = ${v}`});
    }},
    {m:'比的认识', f:()=>{
      const k=ri(2,9), a=k*ri(2,6), b=k*ri(2,6);
      const g=gcd(a,b);
      return mk(`把 ${a} : ${b} 化成最简整数比是（　）。`, `${a/g} : ${b/g}`, [`${a/g} : ${b/g+1}`,`${b/g} : ${a/g}`,`${a} : ${b/g}`], {jiexi:`前后项同除以 ${g}`});
    }},
    {m:'确定位置', f:()=>{
      const d=pick([10,20,25,30,35,40,45,60]), n=pick(['北偏东','北偏西','南偏东','南偏西']);
      return mk(`一艘船在灯塔的${n} ${d}° 方向，这里是以（　）为观测点。`, '灯塔', ['船','正北方向','正东方向'], {jiexi:`描述方向时后面那个物体是观测点`});
    }},
    {m:'百分数', f:()=>{
      const k=ri(0,2);
      if(k===0){
        const n=pick([200,300,400,500,800]), p=pick([10,20,25,30,40,50,75]);
        const v=n*p/100;
        return mk(`${n} 的 ${p}% 是（　）。`, fmt(v), [fmt(n*p/10), fmt(v+10), fmt(n-p)], {jiexi:`${n} × ${p}% = ${fmt(v)}`});
      }
      if(k===1){
        const price=pick([80,120,200,300,400]), d=pick([7,8,9]);
        const v=price*d/10;
        return mk(`一件商品原价 ${price} 元，打 ${d} 折后是（　）元。`, fmt(v), [fmt(price-d), fmt(price*(10-d)/10), fmt(v+10)], {jiexi:`${d} 折就是原价的 ${d*10}%`});
      }
      const tot=pick([20,25,40,50]), part=pick([5,8,10,15]);
      const p=part/tot*100;
      return mk(`${tot} 人中 ${part} 人及格，及格率是（　）。`, `${fmt(p)}%`, [`${fmt(part/tot*10)}%`,`${part}%`,`${fmt(p+10)}%`], {jiexi:`${part} ÷ ${tot} × 100%`});
    }},
    {m:'数据的表示和分析', f:()=>{
      const n=ri(3,6), base=ri(60,90);
      const arr=[]; let s=0;
      for(let i=0;i<n;i++){ const v=base+ri(-8,8); arr.push(v); s+=v; }
      const avg=Math.round(s/n*10)/10;
      return mk(`${arr.join('、')} 这组数的平均数是（　）。`, fmt(avg), [fmt(base), fmt(avg+1), fmt(arr[0])], {jiexi:`总和 ${s} ÷ ${n} = ${fmt(avg)}`});
    }}
  ];
  function make(unitName, meta){
    if(!unitName) return null;
    let best=null;
    for(const r of RULES){ if(String(unitName).indexOf(r.m)>=0 && (!best || r.m.length > best.m.length)) best=r; }
    if(!best) return null;
    try{ const q=best.f(); if(q){ Object.assign(q, meta||{}); return q; } }catch(e){ return null; }
    return null;
  }
  return {make, units:()=>RULES.map(r=>r.m)};
})();

/* 语文/英语参数化生成器：不依赖课文，出通用基础题，题量近乎无限 */
const LANG_GEN = (()=>{
  const ri=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const CN='ABCD';
  function mk(text, correct, wrongs, jiexi){
    const c=String(correct);
    const ws=[];
    wrongs.forEach(w=>{ const t=String(w); if(t!==c && ws.indexOf(t)<0) ws.push(t); });
    if(ws.length<3) return null;
    const opts=sh([c,...ws.slice(0,3)]);
    const q={题干:text, 答案:CN[opts.indexOf(c)], 解析:jiexi||''};
    ['A','B','C','D'].forEach((k,i)=>q['选项'+k]=opts[i]);
    return q;
  }
  /* ---------- 语文 ---------- */
  const SYN=[['美丽','漂亮'],['高兴','快乐'],['立刻','马上'],['忽然','突然'],['认真','仔细'],['温暖','暖和'],
    ['安静','宁静'],['珍贵','宝贵'],['勇敢','英勇'],['宽阔','宽广'],['奇怪','古怪'],['明白','清楚'],
    ['遥远','辽远'],['朴素','简朴'],['鼓励','鼓舞'],['凶猛','猛烈'],['鲜艳','艳丽'],['沉重','繁重']];
  const ANT=[['宽','窄'],['高','低'],['远','近'],['快','慢'],['冷','热'],['明','暗'],['开','关'],['深','浅'],
    ['重','轻'],['粗','细'],['安静','喧闹'],['简单','复杂'],['危险','安全'],['骄傲','谦虚'],['勤奋','懒惰'],
    ['节约','浪费'],['清楚','模糊'],['寒冷','炎热']];
  const IDIOM=['画蛇添足','守株待兔','亡羊补牢','井底之蛙','掩耳盗铃','刻舟求剑','对牛弹琴','揠苗助长',
    '狐假虎威','惊弓之鸟','杯弓蛇影','滥竽充数','自相矛盾','三顾茅庐','望梅止渴','雪中送炭','锦上添花',
    '一鸣惊人','专心致志','全神贯注','兴致勃勃','恍然大悟','语无伦次','一望无际'];
  const RHET=[['弯弯的月亮像一只小船。','比喻'],['春天像个害羞的小姑娘。','比喻'],
    ['小鸟在枝头唱歌。','拟人'],['风儿轻轻地抚摸着大地。','拟人'],
    ['他跑得比风还快。','夸张'],['这间屋子小得连转身都难。','夸张'],
    ['桂林的山真奇啊，像老人，像巨象，像骆驼。','排比']];
  const chinese=()=>{
    const k=ri(0,3);
    if(k===0){
      const p=pick(SYN); const others=[...SYN].filter(x=>x[0]!==p[0]).map(x=>x[1]);
      return mk(`「${p[0]}」的近义词是（　）。`, p[1], sh(others).slice(0,3), `${p[0]} 和 ${p[1]} 意思相近`);
    }
    if(k===1){
      const p=pick(ANT); const others=[...ANT].filter(x=>x[0]!==p[0]).map(x=>x[1]);
      return mk(`「${p[0]}」的反义词是（　）。`, p[1], sh(others).slice(0,3), `${p[0]} 与 ${p[1]} 意思相反`);
    }
    if(k===2){
      const w=pick(IDIOM);
      const pos=Math.floor(w.length*0.6);
      const miss=w[pos];
      const pool=[]; IDIOM.forEach(x=>{ for(const ch of x) if(ch!==miss && pool.indexOf(ch)<0) pool.push(ch); });
      const wrongChars=sh(pool).slice(0,3);
      const shown=w.slice(0,pos)+'□'+w.slice(pos+1);
      return mk(`把成语补充完整：${shown}，□ 里应填（　）。`, miss, wrongChars, `完整成语是「${w}」`);
    }
    const s=pick(RHET);
    const kinds=['比喻','拟人','夸张','排比'].filter(x=>x!==s[1]);
    return mk(`「${s[0]}」这句话使用的修辞手法是（　）。`, s[1], kinds, s[1]==='排比'?'句子连用三个以上结构相似的短语':'把事物当作另一类事物来写');
  };
  /* ---------- 英语 ---------- */
  const WEATHER=[['sunny','晴朗的'],['rainy','下雨的'],['windy','有风的'],['cloudy','多云的'],['snowy','下雪的']];
  const SUBJ=[['I','am','a student'],['He','is','a student'],['She','is','a student'],['They','are','students'],['We','are','students'],['It','is','a cat']];
  const VERB3=[['go','goes'],['do','does'],['watch','watches'],['study','studies'],['have','has'],['play','plays'],['wash','washes']];
  const PLURAL=[['box','boxes'],['child','children'],['tomato','tomatoes'],['foot','feet'],['bus','buses'],['baby','babies'],['knife','knives']];
  const PREP=[['Monday','on'],['the morning','in'],['night','at'],['Sunday afternoon','on'],['seven o\u0027clock','at'],['winter','in']];
  const english=()=>{
    const k=ri(0,5);
    if(k===0){
      const p=pick(SUBJ);
      return mk(`选择正确的 be 动词：${p[0]} ___ ${p[2]}.`, p[1], ['am','is','are','be'].filter(x=>x!==p[1]), `${p[0]} 后面用 ${p[1]}`);
    }
    if(k===1){
      const p=pick(VERB3);
      return mk(`选择正确的形式：He ___ to school every day.`, p[1], [p[0], p[0]+'ing', p[0]+'ed'], `第三人称单数用 ${p[1]}`);
    }
    if(k===2){
      const p=pick(PLURAL);
      return mk(`写出复数形式：${p[0]} → （　）`, p[1], [p[0]+'s', p[0]+'es', p[0]+'ies', p[0]+'ves'].filter(x=>x!==p[1]), `${p[0]} 的复数是 ${p[1]}`);
    }
    if(k===3){
      const p=pick(PREP);
      return mk(`选择正确的介词：___ ${p[0]}`, p[1], ['in','on','at','of'].filter(x=>x!==p[1]), `${p[0]} 前面用 ${p[1]}`);
    }
    if(k===4){
      const p=pick(WEATHER);
      return mk(`选择正确的中文意思：${p[0]}`, p[1], sh(WEATHER.filter(x=>x[0]!==p[0]).map(x=>x[1])).slice(0,3), `${p[0]} 表示「${p[1]}」`);
    }
    return mk(`选择正确的答语：— How\u0027s the weather today?  — ___`, `It\u0027s sunny.`, [`It\u0027s Monday.`,`It\u0027s seven.`,`It\u0027s a book.`], `问天气，用 It\u0027s + 天气词回答`);
  };
  function make(subject, meta){
    for(let t=0;t<8;t++){
      const q = subject==='chinese' ? chinese() : (subject==='english' ? english() : null);
      if(q){ Object.assign(q, meta||{}); return q; }
    }
    return null;
  }
  return {make};
})();

/* 题目去重：最近 240 道不再出现 */
function qhash(s){ let h=0; s=String(s); for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; return h; }
function qRecent(){ if(!D) return []; D.qRecent = D.qRecent||[]; return D.qRecent; }
function qMark(q){ const l=qRecent(); l.push(qhash(q['题干'])); if(l.length>240) l.splice(0, l.length-240); }
function qIsRecent(q){ return qRecent().indexOf(qhash(q['题干']))>=0; }

function chosenUnits(q){
  if(Array.isArray(q.units) && q.units.length) return q.units;
  return q.unit ? [q.unit] : [];
}
function unitQuestions(d){
  const q = d.question;
  const us = chosenUnits(q);
  if(!us.length) return [];
  return QUESTIONS.filter(item=>
    item['科目']===SUBJ_CN[q.subject] &&
    item['年级']===GRADE_CN[q.grade] &&
    us.includes(item['单元'])
  );
}
let currentQuestion = null;
const QDECKS = {};
function shuffledIdx(n){
  const a = Array.from({length:n}, (_,i)=>i);
  for(let i=n-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function pickQuestion(d){
  let qs = unitQuestions(d);
  // 兜底：没选单元或选题库为空时，自动落到本册第一单元，绝不让玩家进战斗后没题答
  if(qs.length===0 && d && d.question){
    try{
      const list = getUnitList(d.question);
      if(list.length){
        d.question.units = [list[0]]; d.question.unit='';
        try{ writeSaveData(currentSaveId(), d); }catch(e){}
        qs = unitQuestions(d);
      }
    }catch(e){}
  }
  if(qs.length===0){ currentQuestion = null; return null; }
  const q = d && d.question || {};
  // 数学：优先出参数化生成题（题量无限，学生背不住"答案是第几个"）
  const us = chosenUnits(q);
  const u0 = us.length ? us[Math.floor(Math.random()*us.length)] : (qs[0] && qs[0]['单元']);
  const meta = {'单元':u0, '年级':GRADE_CN[q.grade]||'', '科目':SUBJ_CN[q.subject]||''};
  const genRate = q.subject==='math' ? 0.8 : ((q.subject==='chinese'||q.subject==='english') ? 0.55 : 0);
  if(genRate && Math.random() < genRate){
    for(let t=0;t<8;t++){
      const g = (q.subject==='math') ? QGEN.make(u0, meta) : LANG_GEN.make(q.subject, meta);
      if(!g) break;
      if(!qIsRecent(g)){ qMark(g); currentQuestion = g; return g; }
    }
  }
  const key = [q.subject,q.grade,q.vol,chosenUnits(q).slice().sort().join('+')].join('|');
  let st = QDECKS[key];
  if(!st || st.total !== qs.length){ st = QDECKS[key] = {order:shuffledIdx(qs.length), i:0, last:-1, total:qs.length}; }
  let pickIdx = -1;
  const tries = Math.min(qs.length, 12);
  for(let t=0;t<tries;t++){
    if(st.i >= st.order.length){
      st.order = shuffledIdx(qs.length); st.i = 0;
      if(qs.length > 1 && st.order[0] === st.last){ st.order.push(st.order.shift()); }
    }
    const cand = st.order[st.i++];
    if(!qIsRecent(qs[cand]) || t === tries-1){ pickIdx = cand; break; }
  }
  if(pickIdx < 0) pickIdx = st.order[Math.max(0, st.i-1)];
  st.last = pickIdx;
  currentQuestion = qs[pickIdx];
  qMark(currentQuestion);
  return currentQuestion;
}

/* ---------- 渲染层：页面路由 ---------- */
const app = document.getElementById('app');
let D = null; // 当前存档数据
const PAGES = {};
let LOGI_TAB = 'team';
const TEAM_PRESET_MAX = 10;   // 常用编队方案上限
function teamsInit(d){
  d = d || D;
  if(!Array.isArray(d.teams) || !d.teams.length) d.teams = [{team:(d.team||[]).slice(0,3)}];
  while(d.teams.length < TEAM_PRESET_MAX) d.teams.push({team:[]});
  d.teams = d.teams.slice(0,TEAM_PRESET_MAX).map(t=>({team:(t && Array.isArray(t.team)) ? t.team.slice(0,3) : []}));
  if(typeof d.teamMain !== 'number' || d.teamMain < 0 || d.teamMain >= TEAM_PRESET_MAX) d.teamMain = 0;
  return d.teams;
}
function teamPresetApply(i){
  const ts = teamsInit(), p = ts[(typeof i === 'number') ? i : D.teamMain];
  if(!p || !p.team.length) return false;
  const owned = p.team.filter(id=>HERO_MAP[id] && (D.heroes||[]).includes(id)).slice(0,3);
  if(!owned.length) return false;
  D.team = owned;
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  return true;
}
function logiTabs(active){
  const T = [['team','🛡️ 编队'],['fort','🏰 防御工事'],['bag','🎒 背包道具']];
  return `<div class="logitabs">${T.map(([k,nm])=>`<button class="ltab ${k===active?'on':''}" data-logi="${k}">${nm}</button>`).join('')}</div>`;
}
function bindLogiTabs(){
  document.querySelectorAll('[data-logi]').forEach(b=>b.onclick=()=>{ LOGI_TAB = b.dataset.logi; go(LOGI_TAB); });
}
function mountLogiTabs(pageId, active){
  const pg = document.getElementById(pageId);
  if(!pg) return;
  pg.insertAdjacentHTML('afterbegin', logiTabs(active));
  bindLogiTabs();
}
/* 页面栈：返回键逐级回到上一页，不再跳回首页 */
const NAV_STACK=[];
let NAV_CURRENT='home';
const NAV_ROOTS=['home','saves'];
/* 图片空闲预载：去重后用 Image() 提前拉取，进关键界面时不再等大图 */
var __artPrefetched = {};
function prefetchArt(urls){
  if(!urls) return;
  for(var i=0;i<urls.length;i++){
    var u=urls[i];
    if(!u || typeof u!=='string' || __artPrefetched[u]) continue;
    __artPrefetched[u]=1;
    var im=new Image(); im.src=u;
  }
}
function prefetchHeroArt(h){
  if(!h) return;
  var urls=[heroArtSrc(h), heroThumbSrc(h)];
  try{ var sk=wornSkinDef(h.id); if(sk && ART[sk.art]) urls.push(ART[sk.art]); }catch(e){}
  prefetchArt(urls);
}
function prefetchForPage(page, args){
  try{
    if(page==='shop'){
      var wide=[];
      if(typeof ART_UI!=='undefined' && ART_UI.heroWide){ for(var k in ART_UI.heroWide){ var w=ART_UI.heroWide[k]; if(w) wide.push(w); } }
      if(typeof SKIN==='object' && SKIN){ for(var sk in SKIN){ var s=SKIN[sk]; if(s && ART[s.art]) wide.push(ART[s.art]); } }
      prefetchArt(wide);
    }
  }catch(e){}
}
function showPage(page, ...args){
  if(!D && page!=='saves'){ page='saves'; }
  prefetchForPage(page, args);
  if(page!=='battle' && typeof B!=='undefined' && B && B.running){ B.running=false; stopBattle(); }
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  const el = document.getElementById('page_'+page);
  if(el) el.classList.add('active');
  (PAGES[page]||(()=>{}))(...args);
  if(typeof closeGuide==='function' && document.getElementById('guideLayer')) closeGuide(true);
  if(typeof petFloatRender==='function') petFloatRender();
}
function go(page, ...args){
  const prev=NAV_CURRENT;
  if(page!==prev){
    if(NAV_ROOTS.includes(page)){ NAV_STACK.length=0; }
    else if(NAV_ROOTS.includes(prev)){ NAV_STACK.push({page:prev,args:[]}); }
    else { const top=NAV_STACK[NAV_STACK.length-1]; if(!top||top.page!==prev) NAV_STACK.push({page:prev,args:[]}); }
  }
  NAV_CURRENT=page;
  showPage(page,...args);
}
function navBack(){
  const prev=NAV_STACK.pop();
  if(prev){ NAV_CURRENT=prev.page; showPage(prev.page,...prev.args); }
  else { NAV_CURRENT='home'; showPage('home'); }
}
window.navBack=navBack;
function toast(msg){
  const t = document.getElementById('toast');
  if(!t) return;
  t.textContent = msg; t.style.display='block';
  clearTimeout(t._h); t._h = setTimeout(()=>t.style.display='none', 1800);
}
/* ---------- 换设备：换机码 / 备份文件（不需要任何服务器） ---------- */
function _b64enc(str){ const b=new TextEncoder().encode(str); let s=''; for(let i=0;i<b.length;i++) s+=String.fromCharCode(b[i]); return btoa(s); }
function _b64dec(b64){ const bin=atob(b64); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return new TextDecoder().decode(u); }
function _b64uEnc(u8){
  let b=''; const CH=0x8000;
  for(let i=0;i<u8.length;i+=CH) b+=String.fromCharCode.apply(null,u8.subarray(i,i+CH));
  return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function _b64uDec(str){
  let b=String(str).replace(/-/g,'+').replace(/_/g,'/');
  while(b.length%4) b+='=';
  const bin=atob(b), u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  return u;
}
async function _deflateRaw(u8){
  const cs=new CompressionStream('deflate-raw');
  const w=cs.writable.getWriter();
  try{ w.write(u8).catch(()=>{}); w.close().catch(()=>{}); }catch(e){}
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
async function _inflateRaw(u8){
  const ds=new DecompressionStream('deflate-raw');
  const w=ds.writable.getWriter();
  try{ w.write(u8).catch(()=>{}); w.close().catch(()=>{}); }catch(e){}
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
async function saveCodeOf(d){
  /* 换机码不带错题本：错题是中文长文本，占整段码的一半以上；新设备上空着不影响任何功能 */
  let _src = d||D;
  try{
    const _c = JSON.parse(JSON.stringify(_src));
    _c.wrongBook = []; _c.wrongDay = ''; _c.wrongStudied = 0;
    _src = _c;
  }catch(e){}
  const s=JSON.stringify(_src);
  if(window.CompressionStream){
    try{ return 'BSC2:'+_b64uEnc(await _deflateRaw(new TextEncoder().encode(s))); }catch(e){}
  }
  return 'BSC1:'+_b64enc(s);
}
function _joinSegments(raw){
  /* 换机码可能被拆成多条发（BSC2S1/3:xxx BSC2S2/3:yyy ...），这里按序号拼回去 */
  const src=String(raw||'');
  const re=/BSC[2]S(\d+)\/(\d+):([A-Za-z0-9\-_]+)/g;
  const got={}; let total=0, m;
  while((m=re.exec(src))){ got[+m[1]]=m[3]; if(+m[2]>total) total=+m[2]; }
  if(!total) return src;
  let out='BSC2:';
  for(let i=1;i<=total;i++){ if(!got[i]) return src; out+=got[i]; }
  return out;
}
function _splitCode(code, seg){
  seg = seg || 1000;
  const head='BSC2:';
  if(code.length<=seg+8 || code.indexOf(head)!==0) return [code];
  const body=code.slice(head.length);
  const parts=[];
  for(let i=0;i<body.length;i+=seg) parts.push(body.slice(i,i+seg));
  const n=parts.length;
  return parts.map((p,i)=>'BSC2S'+(i+1)+'/'+n+':'+p);
}
async function parseSaveCode(code){
  const c=_joinSegments(code).replace(/\s+/g,'');
  let json=null;
  if(c.indexOf('BSC2:')===0){
    if(!window.DecompressionStream) throw new Error('这台设备浏览器太旧，读不了新格式，让对方点「存成文件」发 .json 给你');
    json=new TextDecoder().decode(await _inflateRaw(_b64uDec(c.slice(5))));
  }else if(c.indexOf('BSC1:')===0){
    json=_b64dec(c.slice(5));
  }else throw new Error('换机码要以 BSC1: 或 BSC2: 开头');
  let d;
  try{ d=JSON.parse(json); }catch(e){ throw new Error('这段码读不出来，可能复制少了一段'); }
  if(!d || typeof d!=='object') throw new Error('内容不是存档');
  return sanitizeSave(d);
}
function _uniqSaveName(nm){
  const names=saveList().map(x=>(x.name||''));
  if(names.indexOf(nm)<0) return nm;
  const base = nm.length>7 ? nm.slice(0,7) : nm;
  for(let i=2;i<100;i++){ const c=base+'·'+i; if(names.indexOf(c)<0) return c; }
  return nm;
}
function addSaveFromData(d){
  const list=saveList();
  if(list.length>=SAVE_SLOTS) throw new Error(`存档位已经满了（最多 ${SAVE_SLOTS} 个），先删一个再导入`);
  const id='s'+Date.now();
  const name=_uniqSaveName(String(d.name||'将军').slice(0,8));
  list.push({id, name, created:Date.now(), pwd: d.pwd||''});
  Storage.set('saves', list);
  d.name=name;
  d.ageMode = isAdultAge(d.birthday) ? 'adult' : 'minor';   // 导入存档按生日锁定模式，缺生日按未成年
  writeSaveData(id, d);
  try{ migratePwdMeta(); }catch(e){}
  return id;
}
function replaceSaveFromData(d, id){
  const list=saveList();
  const rec=list.find(x=>x.id===id);
  if(!rec) throw new Error('找不到这个存档');
  const name=String(d.name||rec.name||'将军').slice(0,8);
  rec.name=name; rec.created=Date.now(); if(d.pwd) rec.pwd=d.pwd;
  Storage.set('saves', list);
  d.name=name;
  d.ageMode = isAdultAge(d.birthday) ? 'adult' : 'minor';   // 替换导入同样按生日锁定模式
  writeSaveData(id, d);
  try{ migratePwdMeta(); }catch(e){}
  return id;
}
function downloadSaveFile(){
  try{
    const blob=new Blob([JSON.stringify(D)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='边境守城_'+(D.name||'将军')+'.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 6000);
    toast('备份文件已存到手机的「下载」里');
  }catch(e){ toast('这个浏览器存不了文件，用「复制换机码」吧'); }
}
async function openTransfer(){
  window.__guideHold = true;
  try{ closeGuide(false); }catch(e){}
  modal(`<h2>换设备 / 备份</h2>
  <div class="card small" style="line-height:1.8">
    <b>换新手机，三步走：</b><br>
    ① 点下面的绿色按钮「发到微信」<br>
    ② 微信里发给「文件传输助手」，或者发给老师<br>
    ③ 新手机打开游戏 → 登录页点「📥 导入换机码」→ 粘贴
    <div style="margin-top:6px;color:#8b7a62">换机码只搬游戏进度，<b>不含错题本</b>（错题是长文本，塞进去码会长一倍）。错题也要一起搬，就点下面的「📎 存成文件」，把文件发过去，一样能导入。</div>
  </div>
  <textarea id="trCode" readonly style="width:100%;height:86px;font-size:11px;line-height:1.35;border-radius:12px;border:1.5px solid #E2D3B8;padding:8px;margin-top:10px;resize:none;background:#FFFDF7">生成中…</textarea>
  <div class="small center mt8" id="trLen" style="color:#8b7a62"></div>
  <div id="trParts" class="mt8"></div>
  <div class="row mt8">
    <button class="btn" style="flex:1.4" id="trShare">📤 发到微信</button>
    <button class="btn secondary" style="flex:1" id="trCopy">复制</button>
  </div>
  <div class="row mt8">
    <button class="btn secondary" style="flex:1" id="trFile">📎 存成文件 / 发给老师</button>
  </div>
  <div class="row mt12"><button class="btn secondary" style="flex:1" onclick="closeModal()">关闭</button></div>`);
  let code='';
  try{ code=await saveCodeOf(D); }catch(e){ code=saveCodeOf(D)||''; }
  const ta=document.getElementById('trCode');
  const segs=_splitCode(code, 1000);
  if(ta){ ta.value=segs.join('\n'); }
  const ln=document.getElementById('trLen');
  if(ln){
    ln.innerHTML = segs.length<=1
      ? '共 '+code.length+' 个字符，复制后发一条微信就够'
      : '这个档比较大（'+code.length+' 个字符），已经自动拆成 <b>'+segs.length+' 条</b>，一条一条发，别漏';
  }
  const box=document.getElementById('trParts');
  if(box){
    box.innerHTML = segs.length<=1 ? '' : segs.map((seg,i)=>
      '<div class="row" style="gap:8px;align-items:center;margin-top:6px">'+
      '<span class="small" style="flex:none;color:#8b7a62">第 '+(i+1)+'/'+segs.length+' 条 · '+seg.length+' 字</span>'+
      '<button class="btn secondary" style="flex:1;padding:6px 10px;font-size:12.5px" data-seg="'+i+'">复制第 '+(i+1)+' 条</button>'+
      '</div>').join('');
    box.querySelectorAll('[data-seg]').forEach(b=>b.onclick=async()=>{
      const seg=segs[+b.dataset.seg];
      try{ await navigator.clipboard.writeText(seg); toast('第 '+(+b.dataset.seg+1)+' 条已复制'); return; }catch(e){}
      if(ta){ ta.focus(); ta.select(); }
      try{ document.execCommand('copy'); toast('第 '+(+b.dataset.seg+1)+' 条已复制'); }catch(e2){ toast('长按上面文本框手动复制'); }
    });
  }
  document.getElementById('trCopy').onclick=async()=>{
    try{ await navigator.clipboard.writeText(code); toast('已复制，去微信粘贴给自己'); return; }catch(e){}
    const t=document.getElementById('trCode'); t.focus(); t.select();
    try{ document.execCommand('copy'); toast('已复制'); }catch(e2){ toast('长按上面的码手动复制'); }
  };
  const shBtn=document.getElementById('trShare');
  if(shBtn) shBtn.onclick=async()=>{
    try{
      if(navigator.share){
        await navigator.share({title:'边境守城存档', text:'这是一份边境守城存档码，换新手机时用它接上进度：\n'+code});
        return;
      }
    }catch(e){ if(e && e.name==='AbortError') return; }
    try{ await navigator.clipboard.writeText(code); toast('这台浏览器不能直接分享，已经帮你复制好了，去微信长按粘贴'); }
    catch(e){ toast('这台浏览器不支持分享，请长按上面的码全选复制'); }
  };
  document.getElementById('trFile').onclick=async()=>{
    const fname='边境守城_'+(D.name||'将军')+'.json';
    try{
      const file=new File([JSON.stringify(D)], fname, {type:'application/json'});
      if(navigator.canShare && navigator.canShare({files:[file]})){
        await navigator.share({files:[file], title:'边境守城存档'});
        return;
      }
    }catch(e){ if(e && e.name==='AbortError') return; }
    downloadSaveFile();
  };
}
function openImport(){
  window.__guideHold = true;
  try{ closeGuide(false); }catch(e){}
  modal(`<h2>📥 导入存档</h2>
  <div class="small" style="line-height:1.7">把旧设备上的换机码粘贴到这里；或者直接选旧设备存下来的 .json 文件。导入后会变成一个独立存档，不会覆盖现有的。<br><span style="color:#8b7a62">如果对方发来的是好几条，全部一起粘进来也行，会自动拼好。</span></div>
  <textarea id="imCode" placeholder="BSC1:..." style="width:100%;height:86px;font-size:11px;border-radius:12px;border:1.5px solid #E2D3B8;padding:8px;margin-top:10px;resize:none;background:#FFFDF7"></textarea>
  <div class="row mt8">
    <button class="btn" style="flex:1" id="imDo">用这段码导入</button>
    <button class="btn secondary" style="flex:1" id="imPick">选文件…</button>
  </div>
  <input type="file" id="imFile" accept=".json,application/json,text/plain" style="display:none">
  <div class="small mt12" style="line-height:1.7;color:#8b8069">网址换过一次域名时，旧存档还在旧网址里：先去旧版「账户信息 → 备份 / 换设备 → 导出换机码」，再回来粘到这里。</div>
  <div class="row mt8"><button class="btn secondary" style="flex:1" id="imOld">↗ 打开旧网址</button></div>
  <div class="row mt12"><button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button></div>`);
  const ob=document.getElementById('imOld');
  if(ob) ob.onclick=()=>window.open('https://aka.doubaocdn.com/s/HJeds0BkjL','_blank');
  const finish=(id)=>{
    Storage.set('currentSave', id);
    D=saveData(id);
    closeModal(); buildShell(); go('home');
    toast('导入成功，欢迎回来：'+D.name);
  };
  const done=(d)=>{
    const list=saveList();
    if(list.length<SAVE_SLOTS){
      let id;
      try{ id=addSaveFromData(d); }catch(e){ toast(e.message); return; }
      finish(id);
      return;
    }
    /* 存档位满了：让学生自己选一个替换，而不是卡在这里 */
    const nm=String(d.name||'将军').slice(0,8);
    modal(`<h2>存档位满了（${SAVE_SLOTS}/${SAVE_SLOTS}）</h2>
      <div class="small" style="line-height:1.7">这台设备最多放 ${SAVE_SLOTS} 个存档。你想让「<b>${nm}</b>」顶掉哪一个？（被顶掉的那个会消失，建议先导出备份）</div>
      <div class="mt12" style="display:flex;flex-direction:column;gap:8px">
        ${list.map(s=>`<button class="btn secondary" style="width:100%;text-align:left" data-replace="${s.id}">替换「${s.name}」</button>`).join('')}
      </div>
      <div class="row mt12"><button class="btn secondary" style="flex:1" onclick="closeModal()">先不导入了</button></div>`);
    document.querySelectorAll('[data-replace]').forEach(b=>b.onclick=()=>{
      let id;
      try{ id=replaceSaveFromData(d, b.dataset.replace); }catch(e){ toast(e.message); return; }
      finish(id);
    });
  };
  document.getElementById('imDo').onclick=async()=>{
    const v=document.getElementById('imCode').value;
    if(!v.trim()){ toast('先把换机码粘贴进来'); return; }
    const btn=document.getElementById('imDo'); const old=btn.textContent;
    btn.textContent='读取中…'; btn.disabled=true;
    try{ done(await parseSaveCode(v)); }
    catch(e){ toast(e.message); }
    finally{ const b2=document.getElementById('imDo'); if(b2){ b2.textContent=old; b2.disabled=false; } }
  };
  const fileEl=document.getElementById('imFile');
  document.getElementById('imPick').onclick=()=>fileEl.click();
  fileEl.onchange=()=>{
    const f=fileEl.files && fileEl.files[0]; if(!f) return;
    const rd=new FileReader();
    rd.onload=async()=>{
      try{
        const txt=String(rd.result||'').trim();
        done(/^BSC[12]:/.test(txt) ? await parseSaveCode(txt) : sanitizeSave(JSON.parse(txt)));
      }catch(e){ toast('这个文件不是存档'); }
    };
    rd.readAsText(f);
  };
}
function modal(html){
  const m = document.getElementById('modalMask'), b = document.getElementById('modalBody');
  b.innerHTML = html; m.classList.add('show');
}
function closeModal(){ document.getElementById('modalMask').classList.remove('show'); window.__guideHold=false; }
document.getElementById('modalMask').addEventListener('click', e=>{ if(e.target.id==='modalMask') closeModal(); });

/* ---------- 存档安全网：回收站 + 全量备份 ---------- */
const TRASH_DAYS = 7;
function trashList(){
  let t = Storage.get('trash', []);
  if(!Array.isArray(t)) t = [];
  const cut = Date.now() - TRASH_DAYS*86400000;
  const keep = t.filter(x=>x && x.t > cut);
  if(keep.length !== t.length) Storage.set('trash', keep);
  return keep;
}
function trashPush(entry){
  const t = trashList();
  t.unshift({...entry, t: Date.now()});
  Storage.set('trash', t.slice(0,6));
}
function openTrash(){
  const t = trashList();
  if(!t.length){ toast('回收站是空的'); return; }
  const rows = t.map((x,i)=>`<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px dashed #efe6d3">
      <div style="flex:1;min-width:0">
        <div style="font-weight:800;font-size:14px;color:#3B2F26">${x.name}${x.no?' #'+x.no:''}</div>
        <div class="small" style="color:#8b8069;margin-top:2px">${x.save?('第 '+(x.save.highestLayer||1)+' 层 · 英雄 '+((x.save.heroes||[]).length)+' 位'):'（无存档内容）'} · ${Math.max(0,Math.ceil((TRASH_DAYS*86400000-(Date.now()-x.t))/86400000))} 天后清空</div>
      </div>
      <button class="btn" style="flex:none;padding:7px 14px;font-size:12.5px" data-trestore="${i}">恢复</button>
    </div>`).join('');
  modal(`<h2>🗑 回收站</h2>
    <p class="small" style="color:#8b8069">删掉的存档会在这里留 ${TRASH_DAYS} 天，恢复后会回到存档列表。</p>
    <div class="mt8">${rows}</div>
    <div class="row mt16"><button class="btn secondary" style="width:100%" onclick="closeModal()">关闭</button></div>`);
  document.querySelectorAll('[data-trestore]').forEach(b=>b.onclick=()=>{
    const i = +b.dataset.trestore;
    const list = trashList(); const it = list[i];
    if(!it) return;
    const saves = saveList();
    if(saves.length >= SAVE_SLOTS){ toast('存档位满了，先删一个'); return; }
    let id = it.id;
    if(saves.some(x=>x.id===id)) id = 's'+Date.now();
    if(it.save) writeSaveData(id, sanitizeSave(it.save));
    saves.push({id, name:it.name||(it.save&&it.save.name)||'将军', no:it.no||'', created:(it.save&&it.save.created)||Date.now()});
    Storage.set('saves', saves);
    Storage.set('trash', list.filter((_,k)=>k!==i));
    closeModal(); PAGES.saves();
    toast('已恢复「'+(it.name||'存档')+'」');
  });
}
function exportAllSaves(){
  const list = saveList();
  if(!list.length){ toast('还没有存档'); return; }
  const pack = {type:'bsc_all', v:1, at:Date.now(), saves:list, data:{}};
  list.forEach(s=>{ pack.data[s.id] = Storage.get('save_'+s.id, null); });
  try{
    const blob = new Blob([JSON.stringify(pack)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '边境守城_全班存档备份_'+new Date().toISOString().slice(0,10)+'.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
    toast('已导出 '+list.length+' 个存档，存好这个文件');
  }catch(e){ toast('这个浏览器存不了文件，换个浏览器试试'); }
}
function importAllSaves(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = ()=>{
    const f = inp.files && inp.files[0];
    if(!f) return;
    const fr = new FileReader();
    fr.onload = ()=>{
      let pack = null;
      try{ pack = JSON.parse(fr.result); }catch(e){ toast('这个文件读不出来'); return; }
      if(!pack || pack.type !== 'bsc_all' || !pack.data){ toast('不是全班备份文件'); return; }
      const incoming = Object.keys(pack.data);
      modal(`<h2>📂 从备份还原</h2>
        <p class="small" style="color:#8b8069">文件里有 ${incoming.length} 个存档（${new Date(pack.at||Date.now()).toLocaleString('zh-CN')} 备份）。<br>「合并」只补本机没有的；「覆盖」会用备份里的版本替换同名存档。</p>
        <div class="row mt16" style="gap:8px">
          <button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button>
          <button class="btn secondary" style="flex:1" id="iaMerge">合并</button>
          <button class="btn" style="flex:1" id="iaOver">覆盖</button>
        </div>`);
      const doImport = (over)=>{
        let saves = saveList();
        let add = 0, rep = 0, skip = 0;
        incoming.forEach(id=>{
          const d = pack.data[id];
          if(!d) return;
          const nm = d.name || '将军';
          const exist = saves.find(x=>x.id===id) || saves.find(x=>x.name===nm && String(x.no||'')===String(d.classNo||''));
          if(exist){
            if(over){ writeSaveData(exist.id, sanitizeSave(d)); rep++; }
            else skip++;
            return;
          }
          if(saves.length >= SAVE_SLOTS){ skip++; return; }
          let nid = id;
          if(saves.some(x=>x.id===nid)) nid = 's'+Date.now()+Math.floor(Math.random()*900+100);
          writeSaveData(nid, sanitizeSave(d));
          saves.push({id:nid, name:nm, no:d.classNo||'', created:d.created||Date.now()});
          add++;
        });
        Storage.set('saves', saves);
        closeModal(); PAGES.saves();
        toast(`还原完成：新增 ${add}${rep?' · 覆盖 '+rep:''}${skip?' · 跳过 '+skip:''}`);
      };
      document.getElementById('iaMerge').onclick = ()=>doImport(false);
      document.getElementById('iaOver').onclick = ()=>doImport(true);
    };
    fr.readAsText(f);
  };
  inp.click();
}
window.exportAllSaves = exportAllSaves;
window.importAllSaves = importAllSaves;
window.openTrash = openTrash;

PAGES.saves = function(){
  migratePwdMeta();
  const list = saveList();
  const vis = list.filter(function(x){ return !isTeacherName(x.name); });
  app.innerHTML = `
  <div class="saves-bg" style="background-image:url(${ART_UI.home})"></div>
  <div class="saves-wrap">
    <div class="saves-logo">
      <img src="${ART_UI.title}" alt="边境守城">
      <div class="saves-sub">请选择账号进入游戏</div>
    </div>
    <div class="save-head">🗂 我的存档（${vis.length}/${SAVE_SLOTS}）</div>
    <div class="svlist">
    ${vis.length?vis.map(s=>{
      const d = saveData(s.id)||{};
      const cur = currentSaveId()===s.id;
      return `<div class="savecard ${cur?'cur':''}" data-id="${s.id}">
        <div class="sv-ava">🛡️</div>
        <div class="info">
          <div class="name">${escT(s.name)}<span class="${s.pwd?'sv-lock':'sv-warn'}">${s.pwd?'🔒 已上锁':'⚠️ 未设密码'}</span>${cur?'<span class="sv-cur">当前</span>':''}</div>
          <div class="meta">Lv.${d.level||1} · 第 ${d.highestLayer||1} 层 · 英雄 ${(d.heroes||[]).length} 位</div>
        </div>
        ${IS_TEACHER()?`<button class="sv-reset" data-act="reset" title="老师重置这个账号的密码">🔓</button>`:''}
        <button class="sv-btn" data-act="enter">进入</button>
        ${isTeacherName(s.name)?'':'<button class="sv-del" data-act="del">✕</button>'}
      </div>`;
    }).join(''):`<p class="small center mt8">还没有存档，先注册一个吧</p>`}
    </div>
    ${vis.length<SAVE_SLOTS
      ? `<button class="save-new mt8" data-act="new">＋ 注册新账号（${vis.length}/${SAVE_SLOTS}）</button>`
      : `<p class="small center mt8">存档位已满（${SAVE_SLOTS}/${SAVE_SLOTS}），删一个才能再建</p>`}
    <button class="btn secondary mt8" style="width:100%" data-act="import">📥 已玩过？导入换机码 / 备份文件</button>
    <div class="row mt8" style="gap:8px">
      <button class="btn secondary" style="flex:1" data-act="backup">💾 备份全部存档</button>
      <button class="btn secondary" style="flex:1" data-act="restoreall">📂 从备份还原</button>
    </div>
    ${trashList().length?`<button class="btn secondary mt8" style="width:100%" data-act="trash">🗑 回收站（${trashList().length}）· 可恢复误删的存档</button>`:''}
    <p class="small center mt8" style="opacity:.75">账号名 + 密码就是你的钥匙，别人登不进你的存档；换手机用上面的备份搬过去</p>
  </div>
  <button data-act="teahidden" title="教师入口" style="position:fixed;left:10px;bottom:10px;z-index:30;width:36px;height:30px;opacity:0;pointer-events:auto;background:transparent;border:0;color:transparent;padding:0;cursor:default;border-radius:999px">师</button>`;
  app.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click', e=>{
    e.stopPropagation();
    const act = b.dataset.act;
    if(act==='import'){ openImport(); return; }
    if(act==='backup'){ exportAllSaves(); return; }
    if(act==='restoreall'){ importAllSaves(); return; }
    if(act==='trash'){ openTrash(); return; }
    if(act==='new'){ openRegAcc(); return; }
    if(act==='import'){ openImport(); return; }
    if(act==='backup'){ exportAllSaves(); return; }
    if(act==='restoreall'){ importAllSaves(); return; }
    if(act==='trash'){ openTrash(); return; }
    if(act==='reset'){ openTeacherReset(b.closest('.savecard').dataset.id); return; }
    if(act==='teahidden'){ ensureTeacherAccount(); gateEnter('teacher'); return; }
    {
      const card = b.closest('.savecard'); const id = card.dataset.id;
      if(act==='enter'){ gateEnter(id); }
      else if(act==='del'){ gateDel(id); }
    }
  }));
};

/* ---------- 账号密码：注册 / 登录 / 改密 / 老师重置 ---------- */
const TEACHER_NAME = '龙龙老师';
function isTeacherName(n){ return String(n||'') === TEACHER_NAME; }
function ensureTeacherAccount(){
  try{
    const list = saveList();
    const TEA_PWD = accHash('3205862');
    let t = list.find(function(x){ return x.id==='teacher'; });
    if(!t){
      // 兼容历史上用别的 id / 别名存下的教师记录：按名字找回并归正
      const legacy = list.find(function(x){ return isTeacherName(x.name); });
      if(legacy){ legacy.id='teacher'; t=legacy; }
    }
    if(!t){
      t = { id:'teacher', name:TEACHER_NAME, pwd:TEA_PWD, created:Date.now() };
      list.push(t);
      Storage.set('saves', list);
      writeSaveData('teacher', sanitizeSave(freshSaveData(TEACHER_NAME)));
    }else{
      // 清掉其余同名的重复教师记录；已有测试账户保留其进度与手动选择的模式，不覆盖数据
      for(let i=list.length-1;i>=0;i--){ if(list[i]!==t && isTeacherName(list[i].name)) list.splice(i,1); }
      if(t.name!==TEACHER_NAME) t.name=TEACHER_NAME;
      if(!t.pwd) t.pwd=TEA_PWD;
      Storage.set('saves', list);
    }
    return t;
  }catch(e){ return null; }
}
function IS_TEACHER(){
  if(window.__TEACHER) return true;
  try{ const m = accMetaOf(currentSaveId()); return !!m && isTeacherName(m.name); }catch(e){ return false; }
}
/* 测试账户专用：在成年 / 未成年模式间自由切换，便于分别测试两条玩法线；普通账户调用直接拒绝 */
function switchAgeMode(mode){
  if(!IS_TEACHER()){ toast('普通账户模式已锁定，不可切换'); return; }
  D.ageMode = (mode==='adult') ? 'adult' : 'minor';
  writeSaveData(currentSaveId(), D);
  toast(D.ageMode==='adult' ? '已切换到成年模式（免答题，机关常驻火力）' : '已切换到未成年模式（答题驱动战斗）');
  try{ buildShell(); }catch(e){}
  go('home');
}
function escT(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
function pwdOk(v){ return /^[0-9]{4,8}$/.test(String(v||'')); }
function accMetaOf(id){ return saveList().find(function(s){ return s.id===id; }) || null; }
function accSetMetaPwd(id, h){
  const list = saveList(); const m = list.find(function(s){ return s.id===id; });
  if(m){ m.pwd = h; Storage.set('saves', list); }
}
function accLocked(){
  const m = accMetaOf(currentSaveId());
  return !!(m && m.pwd);
}
function accNameNum(name){ return String(name||'').replace(/\s+/g,''); }

/* 老存档：以前密码只记在存档里（D.pwd），这里搬到账号列表，登录才能校验 */
function migratePwdMeta(){
  const list = saveList(); let ch = false;
  list.forEach(function(s){
    if(!s.pwd){
      const d = Storage.get('save_'+s.id, null);
      if(d && d.pwd){ s.pwd = d.pwd; ch = true; }
    }
  });
  if(ch) Storage.set('saves', list);
}
/* 瑞宝兜底领取：登录后检测到待领则弹窗，确认后入编；已领/已拥有不再弹 */
function claimRuibaoPopup(){
  if(!D || !HERO_MAP['ruibao']) return;
  const has = Array.isArray(D.heroes) && D.heroes.includes('ruibao');
  const pending = !has && D.flags && D.flags.ruibaoPending;
  if(!pending) return;
  const h = HERO_MAP['ruibao'];
  const art = heroArtSrc(h) || '';
  modal(`
    <div style="text-align:center;padding:6px 2px">
      <div style="font-size:15px;font-weight:800;margin-bottom:4px">🎁 免费英雄 · 瑞宝</div>
      <div style="font-size:12.5px;color:#8b8069;margin-bottom:12px">签到活动已结束，特为所有玩家补发黑猫看板娘</div>
      <img src="${art}" alt="${h.name}" style="width:150px;height:150px;object-fit:cover;border-radius:14px;margin:0 auto 12px;display:block;background:#2b2418">
      <div style="font-size:14px;font-weight:700">${h.emoji||''} ${h.name}</div>
      <div style="font-size:12px;color:#8b8069;margin:4px 0 14px">${h.skillName||''}</div>
      <button class="btn orange" style="width:100%" id="rbClaimBtn">收下瑞宝</button>
    </div>`);
  const btn=document.getElementById('rbClaimBtn');
  if(btn) btn.onclick=()=>{
    if(!Array.isArray(D.heroes)) D.heroes=[];
    if(!D.heroes.includes('ruibao')) D.heroes.push('ruibao');
    if(!D.flags || typeof D.flags!=='object') D.flags={};
    D.flags.ruibaoPending=false;
    D.flags.ruibaoGranted=true;
    writeSaveData(currentSaveId(), D);
    closeModal();
    toast('已入编：瑞宝 🐈‍⬛');
  };
}
function accBoot(id){
  const m = accMetaOf(id) || {};
  Storage.set('currentSave', id);
  D = migrateSave(saveData(id) || freshSaveData(m.name||'将军'));
  if(m.pwd) D.pwd = m.pwd;
  try{ if(typeof hsState==='function') hsState(D); }catch(e){}
  try{ if(typeof mailInit==='function') mailInit(D); }catch(e){}
  try{ if(typeof ensureInvitedPool==='function') ensureInvitedPool(D); }catch(e){}
  writeSaveData(id, D);
  closeModal();
  buildShell(); go('home');
  setTimeout(claimRuibaoPopup, 900);
  setTimeout(openCheckinAuto, 1200);
}
/* 登录：有密码就验，没密码先让他设一个 */
function gateEnter(id){
  let m = accMetaOf(id);
  if(!m && id==='teacher'){
    const t = ensureTeacherAccount();
    m = accMetaOf('teacher') || t;
  }
  if(!m){ toast('找不到这个账号'); return; }
  if(!m.pwd){ openSetPwd(id); return; }
  modal(`<h2>🔐 输入密码</h2>
    <p class="small">账号：<b>${escT(m.name)}</b></p>
    <input id="pwdIn" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="密码" style="margin-top:12px">
    <p class="small" id="pwdErr" style="color:#c2571f;min-height:17px;margin-top:6px"></p>
    <div class="row" style="gap:8px">
      <button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button>
      <button class="btn" style="flex:1" id="pwdGo">进入</button>
    </div>
    <p class="small center mt8" style="opacity:.7">忘了密码找老师重置</p>`);
  const go1 = function(){
    const v = document.getElementById('pwdIn').value || '';
    const e = document.getElementById('pwdErr');
    if(!v){ e.textContent = '先输密码'; return; }
    if(accHash(v) !== m.pwd){ e.textContent = '密码不对，再试一次'; document.getElementById('pwdIn').value=''; return; }
    accBoot(id);
  };
  document.getElementById('pwdGo').onclick = go1;
  document.getElementById('pwdIn').onkeydown = function(ev){ if(ev.key==='Enter') go1(); };
  setTimeout(function(){ const el=document.getElementById('pwdIn'); if(el&&el.focus) el.focus(); }, 80);
}
/* 首次设密码（老账号、班级还原的账号都会走这里） */
function openSetPwd(id){
  const m = accMetaOf(id) || {};
  modal(`<h2>🔐 给这个账号设密码</h2>
    <p class="small">账号：<b>${escT(m.name||'')}</b> · 还没有密码，这台设备上谁都能点进去。</p>
    <p class="small" style="color:#8b8069">设一个 4~8 位数字，自己记住；忘了找老师重置。</p>
    <input id="np1" type="password" inputmode="numeric" maxlength="8" placeholder="新密码（4~8 位数字）" style="margin-top:12px">
    <input id="np2" type="password" inputmode="numeric" maxlength="8" placeholder="再输一次" style="margin-top:8px">
    <p class="small" id="npErr" style="color:#c2571f;min-height:17px;margin-top:6px"></p>
    <div class="row" style="gap:8px">
      <button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button>
      <button class="btn" style="flex:1" id="npGo">设好并进入</button>
    </div>`);
  document.getElementById('npGo').onclick = function(){
    const a = (document.getElementById('np1').value||'').trim();
    const b = (document.getElementById('np2').value||'').trim();
    const e = document.getElementById('npErr');
    if(!pwdOk(a)){ e.textContent = '密码要 4~8 位数字'; return; }
    if(a !== b){ e.textContent = '两次输入不一样'; return; }
    const list = saveList(); const mm = list.find(function(s){ return s.id===id; });
    if(!mm){ e.textContent = '找不到这个账号'; return; }
    mm.pwd = accHash(a); Storage.set('saves', list);
    toast('密码已设好，记牢');
    accBoot(id);
  };
}
/* 注册：账号名 + 密码 + 生日（强制成年身份验证），账号名不能重 */
function openRegAcc(){
  modal(`<h2>注册新账号</h2>
    <p class="small" style="color:#8b8069">账号名就是登录名，起一个自己记得住的，别人不能用同一个。</p>
    <label>账号名（2~10 个字）</label>
    <input id="accName" maxlength="10" placeholder="比如 小明、三班07" style="margin-top:6px">
    <label style="margin-top:10px">密码（4~8 位数字）</label>
    <input id="accPw" type="password" inputmode="numeric" maxlength="8" placeholder="4~8 位数字" style="margin-top:6px">
    <label style="margin-top:10px">再输一次密码</label>
    <input id="accPw2" type="password" inputmode="numeric" maxlength="8" placeholder="再输一次" style="margin-top:6px">
    <label style="margin-top:10px">生日（用于成年身份验证 · 满 18 周岁）</label>
    <input id="accBirthDay" type="date" style="margin-top:6px">
    <label style="margin-top:10px;display:flex;gap:8px;align-items:center"><input type="checkbox" id="accAdultConfirm" style="width:auto"> 我已满 18 周岁，已通过成年身份验证</label>
    <p class="small" id="accErr" style="color:#c2571f;min-height:17px;margin-top:6px"></p>
    <div class="row" style="gap:8px">
      <button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button>
      <button class="btn" style="flex:1" id="createSave">创建</button>
    </div>`);
  document.getElementById('createSave').onclick = function(){
    const name = (document.getElementById('accName').value||'').trim();
    const a = (document.getElementById('accPw').value||'').trim();
    const b = (document.getElementById('accPw2').value||'').trim();
    const bd = (document.getElementById('accBirthDay').value||'').trim();
    const confirmed = document.getElementById('accAdultConfirm').checked;
    const e = document.getElementById('accErr');
    if(name.length < 2){ e.textContent = '账号名至少 2 个字'; return; }
    if(accNameNum(name).length !== name.length){ e.textContent = '账号名里不要加空格'; return; }
    if(isTeacherName(name)){ e.textContent = '这个名字不能用'; return; }
    if(saveList().some(function(s){ return s.name === name; })){ e.textContent = '这个账号名已经有人用了，换一个'; return; }
    if(!pwdOk(a)){ e.textContent = '密码要 4~8 位数字'; return; }
    if(a !== b){ e.textContent = '两次输入不一样'; return; }
    if(!bd){ e.textContent = '请填写生日用于成年身份验证'; return; }
    const d0 = new Date(bd + 'T00:00:00');
    if(isNaN(d0.getTime()) || d0 > new Date()){ e.textContent = '这个生日不太对'; return; }
    if(!isAdultAge(bd)){ e.textContent = '未满 18 周岁，不能注册成年账号'; return; }
    if(!confirmed){ e.textContent = '请勾选「我已满 18 周岁」完成成年身份验证'; return; }
    let id = 'a' + accHash(name).slice(1);
    while(saveList().some(function(s){ return s.id === id; })) id = id + 'x';
    const list = saveList();
    list.push({id: id, name: name, pwd: accHash(a), created: Date.now()});
    Storage.set('saves', list);
    const sd = sanitizeSave(freshSaveData(name));
    sd.birthday = bd;
    sd.ageMode = 'adult';   // 注册时已通过成年身份验证，模式锁定为成年
    writeSaveData(id, sd);
    toast('账号建好了，密码记牢');
    accBoot(id);
  };
}
/* 删除：要密码 */
function gateDel(id){
  const m = accMetaOf(id) || {};
  if(isTeacherName(m.name)){ toast('测试账户不能删除'); return; }
  if(!m.pwd){
    modal(`<h2>删除存档</h2><p>确定删除「${escT(m.name||'')}」吗？进度不可恢复。</p>
    <div class="row mt16"><button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button><button class="btn danger" style="flex:1" id="delSave">删除</button></div>`);
    document.getElementById('delSave').onclick = function(){ doDelSave(id); };
    return;
  }
  modal(`<h2>删除存档</h2>
    <p>删除「${escT(m.name||'')}」要先输入它的密码。</p>
    <input id="pwdIn" type="password" inputmode="numeric" maxlength="8" placeholder="密码" style="margin-top:10px">
    <p class="small" id="pwdErr" style="color:#c2571f;min-height:17px;margin-top:6px"></p>
    <div class="row" style="gap:8px">
      <button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button>
      <button class="btn danger" style="flex:1" id="pwdGo">删除</button>
    </div>`);
  document.getElementById('pwdGo').onclick = function(){
    const v = document.getElementById('pwdIn').value || '';
    if(accHash(v) !== m.pwd){ document.getElementById('pwdErr').textContent = '密码不对'; return; }
    doDelSave(id);
  };
}
function doDelSave(id){
  const meta = accMetaOf(id) || {};
  if(isTeacherName(meta.name)){ toast('测试账户不能删除'); return; }
  trashPush({id: id, name: meta.name||'未命名', no: meta.no||'', save: Storage.get('save_'+id, null)});
  Storage.set('saves', saveList().filter(function(s){ return s.id !== id; }));
  Storage.del('save_'+id);
  Storage.del('save_'+id+'__bak');
  if(currentSaveId() === id) Storage.del('currentSave');
  closeModal(); PAGES.saves();
  toast('已移入回收站，7 天内可恢复');
}
/* 老师端：清掉某个账号的密码，学生下次进来重新设 */
function openTeacherReset(id){
  const m = accMetaOf(id) || {};
  modal(`<h2>🔓 重置密码</h2>
    <p>把「${escT(m.name||'')}」的密码清掉？学生下次进入时会要求重新设一个。</p>
    <div class="row mt16"><button class="btn secondary" style="flex:1" onclick="closeModal()">取消</button><button class="btn orange" style="flex:1" id="rstGo">重置</button></div>`);
  document.getElementById('rstGo').onclick = function(){
    const list = saveList(); const mm = list.find(function(s){ return s.id===id; });
    if(mm){ delete mm.pwd; Storage.set('saves', list); }
    const d = Storage.get('save_'+id, null);
    if(d && d.pwd){ delete d.pwd; Storage.set('save_'+id, d); }
    closeModal(); PAGES.saves();
    toast('密码已重置，学生下次进来会要求设新的');
  };
}

/* ---------- 外壳（顶栏+资源条+页面容器） ---------- */
function buildShell(){
  app.innerHTML = `
  <div class="topbar" id="topbar"></div>
  <div class="resbar" id="resbar"></div>
  <div id="pages" style="flex:1;overflow:hidden;display:flex;flex-direction:column">
    <div class="page" id="page_home"></div>
    <div class="page" id="page_codex"></div>
    <div class="page" id="page_bag"></div>
    <div class="page" id="page_wrong"></div>
    <div class="page" id="page_play"></div>
    <div class="page" id="page_quests"></div>
    <div class="page" id="page_cloud"></div>
    <div class="page" id="page_peers"></div>
    <div class="page" id="page_fort"></div>
    <div class="page" id="page_modes"></div>
    <div class="page" id="page_shop"></div>
    <div class="page" id="page_heroes"></div>
    <div class="page" id="page_herodetail"></div>
    <div class="page" id="page_bestiary"></div>
    <div class="page" id="page_maps"></div>
    <div class="page" id="page_hard"></div>
    <div class="page" id="page_treasure"></div>
    <div class="page" id="page_collection"></div>
    <div class="page" id="page_guide"></div>
    <div class="page" id="page_tier"></div>
    <div class="page" id="page_setup"></div>
    <div class="page" id="page_team"></div>
    <div class="page" id="page_account"></div>
    <div class="page" id="page_profile"></div>
    <div class="page" id="page_farm"></div>
    <div class="page" id="page_hs"></div>
    <div class="page" id="page_battle" style="padding:0"></div>
  </div>
  <div id="petFloat"></div>`;
}
function renderTop(title, back){
  const _tb = document.getElementById('topbar');
  if(!_tb) return;
  _tb.classList.remove('home-topbar');
  _tb.classList.remove('team-topbar');
  _tb.innerHTML = `
    ${back?`<button class="iconbtn" onclick="navBack()" title="返回上一页">🏠</button>`:`<button class="iconbtn" data-nav="saves" title="切换账号 / 换头像" style="padding:0;overflow:hidden;border-radius:50%;display:flex;align-items:center;justify-content:center">${avatarInner(34)}</button>`}
    <div class="title">${title}</div>
    <span class="cloudbadge" title="${cloudReady()?'已登录云端，进度可换设备同步':'离线游客，进度只在本机'}">${cloudReady()?'☁️':'🚪'}</span>
    <button class="iconbtn" data-guide="1" title="重看新手引导">❓</button>
    <button class="iconbtn" data-nav="home">🏰</button>`;
  app.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{
    if(b.dataset.nav==='saves'){ NAV_STACK.length=0; NAV_CURRENT='saves'; PAGES.saves(); }
    else go(b.dataset.nav);
  });
  const gb = _tb.querySelector('[data-guide]');
  if(gb) gb.onclick = ()=>{ try{ go('home'); }catch(e){} setTimeout(()=>{ try{ showGuide(); }catch(e){} }, 220); };
  renderRes();
}
/* ---------- 体力（防沉迷：离线也能按时间恢复） ---------- */
const STAMINA_MAX = 100;                     // 体力上限
const STAMINA_MS = 6 * 60 * 1000;            // 每 6 分钟回 1 点（满值约 10 小时）
const STAMINA_COST = { battle: 18, play: 8 }; // 推层一局 / 轻松学一局
function staminaState(d){
  d = d || D;
  if(!d.stamina || typeof d.stamina !== 'object') d.stamina = {};
  const s = d.stamina;
  if(typeof s.cur !== 'number') s.cur = STAMINA_MAX;
  if(typeof s.t !== 'number') s.t = Date.now();
  s.cur = Math.max(0, Math.min(STAMINA_MAX, s.cur));
  return s;
}
function staminaTick(save){
  const s = staminaState();
  const now = Date.now();
  if(s.cur >= STAMINA_MAX){ s.cur = STAMINA_MAX; s.t = now; return s; }
  if(s.t > now || s.t < now - 86400000*30) s.t = now;   // 时钟回拨或数据异常
  const gain = Math.floor((now - s.t) / STAMINA_MS);
  if(gain > 0){
    s.cur = Math.min(STAMINA_MAX, s.cur + gain);
    s.t = (s.cur >= STAMINA_MAX) ? now : s.t + gain * STAMINA_MS;
    if(save !== false){ try{ writeSaveData(currentSaveId(), D); }catch(e){} }
  }
  return s;
}
function staminaNextMs(){
  const s = staminaTick();
  if(s.cur >= STAMINA_MAX) return 0;
  return Math.max(0, STAMINA_MS - (Date.now() - s.t));
}
function staminaTimeText(ms){
  const m = Math.ceil(ms/60000);
  if(m >= 60) return Math.floor(m/60)+' 小时 '+(m%60)+' 分钟';
  return m+' 分钟';
}
function staminaSpend(n, label){
  const s = staminaTick();
  if(s.cur < n){
    const need = n - s.cur;
    modal(`<h2>体力不够了</h2><div class="card mt8 small">
      <p>${label||'这一局'} 要 <b>${n}</b> 点体力，现在只有 <b>${s.cur}</b> 点。</p>
      <p>还差 ${need} 点，大约 <b>${staminaTimeText(need*STAMINA_MS)}</b> 后恢复。</p>
      <p>等不及可以先做不耗体力的：<b>错题整理</b>把错题听一遍，也算练。</p>
    </div>
    <div class="row mt16">
      ${matHave('tea')>0?`<button class="btn orange" style="flex:1" id="stTea2">🍵 喝绿茶 +${TEA_HEAL}</button>`:''}
      <button class="btn" style="flex:1" id="stGoWrong2">去错题整理</button>
      <button class="btn secondary" style="flex:1" id="stOk">知道了</button>
    </div>
    ${matHave('tea')>0?'':`<p class="small mt8" style="color:#8b8069">绿茶在「任务与邮件」里领：做任务、收班级邮件、将军升级都会送。</p>`}`);
    const a = document.getElementById('stGoWrong2'), b2 = document.getElementById('stOk');
    const t2 = document.getElementById('stTea2');
    if(t2) t2.onclick = ()=>{ closeModal(); teaUse(); };
    if(a) a.onclick = ()=>{ closeModal(); WRONG_TAB='todo'; go('wrong'); };
    if(b2) b2.onclick = ()=>closeModal();
    return false;
  }
  if(s.cur >= STAMINA_MAX) s.t = Date.now();
  s.cur -= n;
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes();
  return true;
}
function showStaminaPanel(){
  const s = staminaTick(); const next = staminaNextMs();
  modal(`<h2>体力</h2><div class="card mt8 small">
    <p>当前 <b>${s.cur}</b> / ${STAMINA_MAX}${s.cur>=STAMINA_MAX? '（满了）': ''}</p>
    <p>每 6 分钟恢复 1 点，${s.cur>=STAMINA_MAX? '已经攒满，先去玩两局吧' : '下一点还要 '+staminaTimeText(next)}</p>
    <p>推层守城 <b>${STAMINA_COST.battle}</b> 点一局 · 轻松学 <b>${STAMINA_COST.play}</b> 点一局 · 错题整理和教学层<b>不耗体力</b></p>
    <p style="color:#8b8069">体力是防止连刷太久的护栏，玩累了就先歇一会，恢复是自动的。</p>
    <div class="tealine">
      <span>🍵 绿茶 ×${matHave('tea')}</span>
      <span class="small" style="color:#8b8069">一杯 +${TEA_HEAL} 体力</span>
      <button class="btn orange sm" id="stTea" ${matHave('tea')>0?'':'disabled'}>喝一杯</button>
    </div>
    <p class="small" style="color:#8b8069">绿茶从新手任务、每日任务、活动任务、将军升级、班级邮件里来。</p>
  </div><div class="row mt16"><button class="btn" style="flex:1" id="stClose">知道了</button></div>`);
  const c = document.getElementById('stClose');
  if(c) c.onclick = ()=>{ window.__stamPanelOpen=false; closeModal(); };
  const st2 = document.getElementById('stTea');
  if(st2) st2.onclick = ()=>{ window.__stamPanelOpen=true; teaUse(); };
  window.__stamPanelOpen = true;
}
function staminaWatch(){
  if(window.__stamT) return;
  window.__stamT = setInterval(()=>{
    const pill = document.getElementById('stamPill');
    if(!pill) return;
    const s = staminaTick();
    pill.innerHTML = `⚡ <b>${s.cur}</b>/${STAMINA_MAX}`;
  }, 15000);
}
/* ---------- 道具：绿茶（恢复体力） ---------- */
const TEA_HEAL = 30;
function teaUse(){
  if(matHave('tea') < 1){ toast('没有绿茶了：做任务、领邮件、将军升级都会送'); return; }
  const s = staminaTick();
  if(s.cur >= STAMINA_MAX){ toast('体力已经满了，先打两局再喝，别浪费'); return; }
  const before = s.cur;
  matAdd('tea', -1);
  s.cur = Math.min(STAMINA_MAX, s.cur + TEA_HEAL);
  if(s.cur >= STAMINA_MAX) s.t = Date.now();
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes();
  const got = s.cur - before;
  toast(`🍵 喝了一杯绿茶，体力 +${got}（${s.cur}/${STAMINA_MAX}）${got<TEA_HEAL? '，超出上限的部分浪费了':''}`);
  if(document.querySelector('#page_bag.active')) PAGES.bag();
  if(document.getElementById('stamPill')) showStaminaPanelIfOpen();
}
function showStaminaPanelIfOpen(){
  const m = document.getElementById('modalMask');
  if(m && m.classList.contains('show') && window.__stamPanelOpen) showStaminaPanel();
}

/* ---------- 统计埋点（任务进度） ---------- */
function statInit(d){
  d = d || D;
  if(!d.stat || typeof d.stat !== 'object') d.stat = {};
  const s = d.stat;
  ['build','correct','recruit','battle','play','wrong'].forEach(k=>{ if(typeof s[k] !== 'number') s[k] = 0; });
  const tk = todayKey(), wk = weekKey();
  if(!s.day || s.day.key !== tk) s.day = {key:tk, correct:0, battle:0, play:0, wrong:0, build:0, harvest:0};
  if(!s.day || typeof s.day.build !== 'number'){ s.day = Object.assign({build:0, harvest:0}, s.day || {}); }
  if(!s.week || s.week.key !== wk) s.week = {key:wk, correct:0, battle:0, play:0, build:0};
  if(!s.week || typeof s.week.build !== 'number'){ s.week = Object.assign({build:0}, s.week || {}); }
  return s;
}
function statAdd(k, n){
  if(typeof D === 'undefined' || !D) return;
  const s = statInit(), add = n || 1;
  s[k] = (s[k] || 0) + add;
  if(s.day && typeof s.day[k] === 'number') s.day[k] += add;
  if(s.week && typeof s.week[k] === 'number') s.week[k] += add;
}

/* ---------- 任务系统（新手 / 每日 / 活动） ---------- */
const TASK_NEWBIE = [
  {id:'n1', nm:'造第一座机关塔',   tip:'战斗里点空石台，花金币造塔',      trk:'build',       need:1,   rw:{tea:1, gem:60}},
  {id:'n2', nm:'累计答对 10 道题', tip:'答对才会让塔持续开火',            trk:'correct',     need:10,  rw:{tea:1, scroll:3}},
  {id:'n3', nm:'凑满 3 人编队',    tip:'编队页选 1 名队长 + 2 名队员',    trk:'team',        need:3,   rw:{tea:1, wood:20}},
  {id:'n4', nm:'城墙升到 Lv.2',    tip:'背包与强化页，用木材和石矿强化',  trk:'wall',        need:2,   rw:{tea:1, stone:20}},
  {id:'n5', nm:'抽卡 1 名英雄',    tip:'商城 → 抽卡，用啤酒或红酒',      trk:'recruit',     need:1,   rw:{tea:2, gem:100}},
  {id:'n6', nm:'素材关过 1 关',    tip:'开始守城 → 素材关，知识点/诗词/口算/单词都算', trk:'play',  need:1,   rw:{tea:1, scroll:5}},
  {id:'n7', nm:'守城推到第 3 层',  tip:'推层守城，答对才守得住',          trk:'layer',       need:3,   rw:{tea:2, gem:200}},
];
const TASK_DAILY = [
  {id:'d0', nm:'今天登录一次',   tip:'打开游戏就算，顺手把补给领了',   trk:'login',      need:1,  act:10, rw:{gem:20}},
  {id:'d1', nm:'打 1 局推层',   tip:'一局 18 体力，教学层免费',        trk:'battleDay',  need:1,  act:15, rw:{tea:1, gem:30}},
  {id:'d2', nm:'今天答对 20 题', tip:'推层里答题，错题会收进错题整理',   trk:'correctDay', need:20, act:20, rw:{scroll:3, gem:30}},
  {id:'d3', nm:'素材关 1 次',   tip:'知识点、诗词成语、口算、单词斩都算',  trk:'playDay',    need:1,  act:15, rw:{scroll:3}},
  {id:'d4', nm:'整理 1 道错题', tip:'错题整理 → 听讲解',               trk:'wrongDay',   need:1,  act:10, rw:{wood:10, gem:20}},
  {id:'d5', nm:'造 3 座机关塔', tip:'战斗里点空石台建造',               trk:'buildDay',   need:3,  act:15, rw:{gem:30}},
  {id:'d6', nm:'家园收一次作物', tip:'家园 → 田地/动物栏，成熟了点收获',   trk:'harvestDay', need:1,  act:15, rw:{feed:2, gem:20}},
];
const TASK_WEEK = [
  {id:'w1', nm:'本周守城 5 次',   tip:'推层算一次，输了也算',       trk:'battleWeek',  need:5,   act:20, rw:{gem:80}},
  {id:'w2', nm:'本周答对 100 题', tip:'推层 + 轻松学都计入',        trk:'correctWeek', need:100, act:25, rw:{scroll:6}},
  {id:'w3', nm:'本周素材关 3 次', tip:'四关轮着练，别只刷一关',        trk:'playWeek',    need:3,   act:20, rw:{sweep:1}},
  {id:'w4', nm:'本周造塔 15 座',  tip:'拆了也能再建，别怕浪费',      trk:'buildWeek',   need:15,  act:15, rw:{wood:40}},
  {id:'w5', nm:'推层最高到第 8 层', tip:'历史最高纪录达到就算',       trk:'layer',       need:8,   act:20, rw:{gem:100}},
];
const TASK_EVENT = [
  {id:'e1', nm:'本周守城 5 次',   tip:'周一刷新，下周一重新开始', trk:'battleWeek',  need:5,   rw:{tea:3, gem:150}},
  {id:'e2', nm:'本周答对 100 题', tip:'攒得快的话两三天就能拿',   trk:'correctWeek', need:100, rw:{tea:3, scroll:10}},
  {id:'e3', nm:'推层最高到第 8 层', tip:'历史最高纪录达到第 8 层就行',   trk:'layer',       need:8,   rw:{tea:4, gem:300}},
];
function taskList(g){ return g === 'n' ? TASK_NEWBIE : g === 'd' ? TASK_DAILY : g === 'w' ? TASK_WEEK : TASK_EVENT; }
function taskProg(t){
  const s = statInit();
  switch(t.trk){
    case 'team':  return (D.team || []).length;
    case 'wall':  return D.wallLv || 1;
    case 'layer': return D.highestLayer || 1;
    case 'build': return s.build;
    case 'correct': return s.correct;
    case 'recruit': return s.recruit;
    case 'play': return s.play;
    case 'wrong': return s.wrong;
    case 'battleDay': return s.day.battle;
    case 'correctDay': return s.day.correct;
    case 'playDay': return s.day.play;
    case 'wrongDay': return s.day.wrong;
    case 'battleWeek': return s.week.battle;
    case 'correctWeek': return s.week.correct;
    case 'playWeek': return s.week.play;
    case 'buildDay': return s.day.build || 0;
    case 'buildWeek': return s.week.build || 0;
    case 'harvestDay': return s.day.harvest || 0;
    case 'login': return 1;
  }
  return 0;
}
function taskDoneMap(g){
  if(!D.taskDone || typeof D.taskDone !== 'object') D.taskDone = {};
  if(g === 'n'){ if(!D.taskDone.n) D.taskDone.n = {}; return D.taskDone.n; }
  const key = g === 'n' ? '' : (g === 'd' ? todayKey() : weekKey());
  if(!D.taskDone[g] || D.taskDone[g].key !== key) D.taskDone[g] = {key, ids:{}};
  return D.taskDone[g].ids;
}
function taskClaimable(g){
  const done = taskDoneMap(g);
  return taskList(g).filter(t=>!done[t.id] && taskProg(t) >= t.need).length;
}
function taskTotalClaimable(){ return taskClaimable('n') + taskClaimable('d') + taskClaimable('w') + taskClaimable('e') + (typeof actClaimable === 'function' ? actClaimable() : 0); }
function grantPack(rw){
  const parts = [];
  Object.keys(rw || {}).forEach(k=>{
    const n = rw[k]; if(!n) return;
    matAdd(k, n);
    parts.push(`${(ITEM_BY_KEY[k] || {}).name || (k === 'gem' ? '点券' : k)}×${n}`);
  });
  return parts.join(' · ');
}

/* ================= 每日签到 ================= */
const CHECKIN_MAKEUP_COST=50;
const CHECKIN_MONTH_START='2027-01';
const CHECKIN_MONTHLY_DAYS=21;
const CHECKIN_MONTHLY_GEM=1000;
const CHECKIN_MONTHLY_SKIN=null;   // 月度赠送皮肤 key，归属待定；null 则只发点券
const CHECKIN_DAILY=[
  {gem:100, tea:1, sweep:2},    // 周日
  {gem:60,  beer:1, scroll:2},  // 周一（额外啤酒）
  {gem:40,  wood:60, scroll:2}, // 周二
  {gem:40,  tea:1, iron:4},     // 周三
  {gem:50,  sweep:1, scroll:3}, // 周四
  {gem:60,  cryM:2},             // 周五
  {gem:80,  scroll:4, cryM:1},  // 周六
];
const CHECKIN_EMOJI={gem:'💎',beer:'🍺',wine:'🍾',tea:'🍵',scroll:'📜',sweep:'🎫',wood:'🪵',stone:'🪨',iron:'⛓️',copper:'🟠',mithril:'💠',cryE:'💗',cryR:'🔷',cryM:'🟣',feed:'🥣'};
const CHECKIN_ACT=[
  {date:'2026-12-24', kind:'hero', id:'ruibao',       title:'新英雄 · 瑞宝',       sub:'签到即送黑猫看板娘'},
  {date:'2026-12-25', kind:'skin', id:'ruibao_xmas',  title:'瑞宝皮肤 · 冬夜暖喵', sub:'圣诞换装 · 明日预告'},
];
function _ckNum(s){ const p=String(s).split('-').map(Number); return p[0]*372+p[1]*31+p[2]; }
function _ckMonthNum(mk){ const p=mk.split('-').map(Number); return p[0]*12+p[1]; }
function _ckToday(){ return new Date(); }
function _ckKey(dt){ return dt.getFullYear()+'-'+(dt.getMonth()+1)+'-'+dt.getDate(); }
function _ckMonth(dt){ return dt.getFullYear()+'-'+(dt.getMonth()+1); }
function checkinState(){
  if(!D.checkin || typeof D.checkin!=='object') D.checkin={};
  const c=D.checkin;
  if(!c.days || typeof c.days!=='object') c.days={};
  if(!c.act || typeof c.act!=='object') c.act={};
  const mk=_ckMonth(_ckToday());
  if(c.month!==mk){ c.month=mk; c.monthDays=0; c.monthClaimed=false; }
  return c;
}
function checkinMonthActive(){ return _ckMonthNum(_ckMonth(_ckToday())) >= _ckMonthNum(CHECKIN_MONTH_START); }
function ckTodayKey(){ return _ckKey(_ckToday()); }
function ckSignedToday(){ return !!checkinState().days[ckTodayKey()]; }
function ckActStatus(a){
  const t=_ckNum(ckTodayKey());
  if(_ckNum(a.date)<t) return 'past';
  if(_ckNum(a.date)===t) return 'today';
  return 'future';
}
function ckPackIcons(rw){
  return Object.keys(rw||{}).filter(k=>rw[k]).map(k=>{
    const it=ITEM_BY_KEY[k]; const ic=CHECKIN_EMOJI[k]||(it&&it.emoji)||'🎁';
    return `<span class="ck-chip">${ic} ${(it&&it.name)||k}×${rw[k]}</span>`;
  }).join('');
}
function ckActHead(a){
  if(a.kind==='hero'){ const h=HERO_MAP[a.id]; return `<img src="${heroArtSrc(h)||''}">`; }
  const sk=SKIN[a.id]; return `<img src="${ART[sk.art]||''}">`;
}
function refreshHomeSilent(){ try{ if(typeof NAV_CURRENT!=='undefined' && NAV_CURRENT==='home' && typeof PAGES!=='undefined' && PAGES.home) PAGES.home(); }catch(e){} }
function openCheckin(){
  refreshHomeSilent();
  const c=checkinState();
  const now=_ckToday(); const y=now.getFullYear(), m=now.getMonth();
  const daysIn=new Date(y,m+1,0).getDate();
  const firstDow=(new Date(y,m,1).getDay()+6)%7;
  const tk=ckTodayKey();
  const todayRw=CHECKIN_DAILY[now.getDay()]||CHECKIN_DAILY[0];
  const actCards=CHECKIN_ACT.map((a,i)=>{
    const st=ckActStatus(a); const claimed=!!c.act[a.date];
    let btn='';
    if(st==='today' && !claimed) btn=`<button class="btn orange sm" data-ckact="${i}">领取</button>`;
    else if(claimed) btn=`<span class="ck-done">✓ 已领取</span>`;
    else if(st==='future') btn=`<span class="ck-lock">🔒 未开放</span>`;
    else btn=`<span class="ck-lock">已结束</span>`;
    return `<div class="ck-act ${st}">${ckActHead(a)}<div class="ck-act-body"><b>${a.title}</b><span>${a.sub}</span></div><div class="ck-act-btn">${btn}</div></div>`;
  }).join('');
  let cells='';
  for(let i=0;i<firstDow;i++) cells+='<div class="ck-cell off"></div>';
  const nd=new Date(); nd.setHours(0,0,0,0);
  for(let d=1;d<=daysIn;d++){
    const dt=new Date(y,m,d); dt.setHours(0,0,0,0);
    const key=_ckKey(dt); const signed=!!c.days[key];
    const isToday=key===tk; const future=dt>nd; const past=dt<nd;
    const dow=dt.getDay();
    let cls='ck-cell'; if(signed)cls+=' got'; if(isToday)cls+=' today'; if(future)cls+=' fut';
    let inner=`<span class="ck-dn">${d}</span>`;
    if(dow===1) inner+='<span class="ck-beer">🍺</span>';
    if(!signed && past) inner+=`<span class="ck-makeup">补签 ${CHECKIN_MAKEUP_COST}💎</span>`;
    else if(signed) inner+='<span class="ck-ok">✓</span>';
    cells+=`<div class="${cls}" ${(!signed&&past)?`data-ckmakeup="${key}"`:''}>${inner}</div>`;
  }
  const monthOn=checkinMonthActive();
  const md=c.monthDays||0; const canMonthly=monthOn && md>=CHECKIN_MONTHLY_DAYS && !c.monthClaimed;
  const monthlySkinNote=CHECKIN_MONTHLY_SKIN&&SKIN[CHECKIN_MONTHLY_SKIN]?(' + '+SKIN[CHECKIN_MONTHLY_SKIN].name):'';
  modal(`
  <h2>🎁 每日签到</h2>
  <div class="ck-month">本月已签 <b>${monthOn?md:'—'}</b>/${CHECKIN_MONTHLY_DAYS} 天 ${monthOn?'':'（月度奖励下月起统计）'}</div>
  <div class="ck-acts">${actCards}</div>
  <div class="ck-week">${['一','二','三','四','五','六','日'].map(x=>`<span>${x}</span>`).join('')}</div>
  <div class="ck-grid">${cells}</div>
  <div class="ck-today">今日奖励：${ckPackIcons(todayRw)}</div>
  <div class="row mt12">
    ${ckSignedToday()
      ? '<button class="btn secondary" style="width:100%" disabled>今日已签到</button>'
      : `<button class="btn orange" style="width:100%" id="ckTodayBtn">签到领取</button>`}
  </div>
  <div class="ck-monthly">
    <div class="ck-monthly-info"><b>📦 月度累计奖励</b><span>${monthOn?`${Math.min(md,CHECKIN_MONTHLY_DAYS)}/${CHECKIN_MONTHLY_DAYS}`:'未开启'}</span></div>
    <div class="small" style="color:#8b8069">累计签到 ${CHECKIN_MONTHLY_DAYS} 天：${CHECKIN_MONTHLY_GEM} 点券${monthlySkinNote||'（赠送皮肤待定）'}</div>
    <div class="row mt8">${canMonthly?`<button class="btn orange sm" id="ckMonthlyBtn">领取月度奖励</button>`:`<button class="btn secondary sm" disabled>${c.monthClaimed?'已领取':'未达标'}</button>`}</div>
  </div>
  <div class="row mt12"><button class="btn ghost" style="width:100%" onclick="closeModal()">关闭</button></div>`);
  const tb=document.getElementById('ckTodayBtn'); if(tb) tb.onclick=doCheckinToday;
  const mb=document.getElementById('ckMonthlyBtn'); if(mb) mb.onclick=claimMonthly;
  document.querySelectorAll('[data-ckact]').forEach(b=>b.onclick=()=>claimAct(+b.dataset.ckact));
  document.querySelectorAll('[data-ckmakeup]').forEach(b=>b.onclick=()=>makeupCheckin(b.dataset.ckmakeup));
}
function doCheckinToday(){
  const c=checkinState(), tk=ckTodayKey();
  if(c.days[tk]){ toast('今天已经签到过啦'); return; }
  const now=_ckToday(); const rw=CHECKIN_DAILY[now.getDay()]||CHECKIN_DAILY[0];
  const txt=grantPack(rw);
  c.days[tk]='normal';
  if(checkinMonthActive()) c.monthDays=(c.monthDays||0)+1;
  writeSaveData(currentSaveId(),D); renderRes();
  toast(`签到成功：${txt}`);
  openCheckin();
}
function makeupCheckin(key){
  const c=checkinState();
  if(c.days[key]){ return; }
  const pa=key.split('-').map(Number); const dt=new Date(pa[0],pa[1]-1,pa[2]); dt.setHours(0,0,0,0);
  const nd=new Date(); nd.setHours(0,0,0,0);
  if(dt>=nd){ toast('还没到这一天，不能补签'); return; }
  if(_ckMonth(dt)!==_ckMonth(nd)){ toast('只能补签本月遗漏的日期'); return; }
  if(D.gems<CHECKIN_MAKEUP_COST){ toast('点券不足，无法补签'); return; }
  D.gems-=CHECKIN_MAKEUP_COST;
  const rw=CHECKIN_DAILY[dt.getDay()]||CHECKIN_DAILY[0];
  const txt=grantPack(rw);
  c.days[key]='makeup';
  if(checkinMonthActive()) c.monthDays=(c.monthDays||0)+1;
  writeSaveData(currentSaveId(),D); renderRes();
  toast(`补签成功：${txt}`);
  openCheckin();
}
function claimAct(i){
  const c=checkinState(); const a=CHECKIN_ACT[i]; if(!a) return;
  if(ckActStatus(a)!=='today'){ toast('当前不是活动领取日'); return; }
  if(c.act[a.date]){ toast('这份活动奖励已领取'); return; }
  if(a.kind==='hero'){
    const dup=D.heroes.includes(a.id);
    if(dup){ shardAdd(a.id,12,D); } else { D.heroes.push(a.id); }
    c.act[a.date]=true;
    writeSaveData(currentSaveId(),D); renderRes();
    const h=HERO_MAP[a.id];
    const res=[dup?{kind:'dupe',heroId:a.id,text:`重复英雄 ${h.name}，转碎片`}:{kind:'hero',heroId:a.id,text:`新英雄：${h.name}`}];
    openCheckin();
    showGacha(res);
    return;
  }
  if(a.kind==='skin'){
    skinOwnMap().hero[a.id]=1; c.act[a.date]=true;
    writeSaveData(currentSaveId(),D); renderRes();
    toast(`已领取皮肤「${SKIN[a.id].name}」，可在衣橱换上`);
    openCheckin();
  }
}
function claimMonthly(){
  const c=checkinState();
  if(!checkinMonthActive()){ toast('月度累计奖励下月起统计'); return; }
  if((c.monthDays||0)<CHECKIN_MONTHLY_DAYS){ toast(`还差 ${CHECKIN_MONTHLY_DAYS-(c.monthDays||0)} 天`); return; }
  if(c.monthClaimed){ toast('本月月度奖励已领取'); return; }
  const txt=grantPack({gem:CHECKIN_MONTHLY_GEM});
  let extra='';
  if(CHECKIN_MONTHLY_SKIN && SKIN[CHECKIN_MONTHLY_SKIN]){ skinOwnMap().hero[CHECKIN_MONTHLY_SKIN]=1; extra=' · '+SKIN[CHECKIN_MONTHLY_SKIN].name; }
  c.monthClaimed=true;
  writeSaveData(currentSaveId(),D); renderRes();
  toast(`月度奖励：${txt}${extra}`);
  openCheckin();
}
function openCheckinAuto(){
  if(!D) return;
  if(document.getElementById('guideLayer')){ setTimeout(openCheckinAuto,600); return; }
  if(!ckSignedToday()) openCheckin();
}
function checkinTileSub(){
  const c=checkinState();
  if(!c.days[ckTodayKey()]) return '今日可签到 · 领材料道具';
  const md=c.monthDays||0;
  return md>=CHECKIN_MONTHLY_DAYS?'月度奖励可领':`本月已签 ${md}/${CHECKIN_MONTHLY_DAYS}`;
}

function rwText(rw){
  return Object.keys(rw || {}).filter(k=>rw[k]).map(k=>`${(ITEM_BY_KEY[k] || {}).name || (k === 'gem' ? '点券' : k)}×${rw[k]}`).join(' · ');
}
/* ---------- 每日 / 每周活跃度 ---------- */
const ACT_DAY_MARKS=[20,40,60,80,100];
const ACT_DAY_RW={20:{gem:40},40:{tea:1},60:{scroll:4},80:{sweep:2},100:{gem:120,tea:1}};
const ACT_WEEK_MARKS=[40,70,100];
const ACT_WEEK_RW={40:{gem:150},70:{scroll:10},100:{gem:300,beer:3}};
function actGotMap(g){
  if(!D.act || typeof D.act !== 'object') D.act = {};
  const slot = g === 'w' ? 'week' : 'day';
  const key = g === 'w' ? weekKey() : todayKey();
  if(!D.act[slot] || D.act[slot].key !== key) D.act[slot] = {key, got:{}};
  return D.act[slot].got;
}
function actOf(g){
  let n = 0;
  taskList(g).forEach(t=>{ if(taskProg(t) >= t.need) n += (t.act || 0); });
  return Math.min(100, n);
}
function actMarkRw(g, m){ return (g === 'w' ? ACT_WEEK_RW : ACT_DAY_RW)[m] || {}; }
function actClaim(g, mark){
  const got = actGotMap(g);
  if(got[mark]) return;
  if(actOf(g) < mark){ toast('活跃度还没到，先把任务做几条'); return; }
  got[mark] = true;
  const txt = grantPack(actMarkRw(g, mark));
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.quests(g);
  toast(`🎁 活跃度 ${mark} 宝箱：${txt}`);
}
function actClaimableMark(g){
  const marks = g === 'w' ? ACT_WEEK_MARKS : ACT_DAY_MARKS;
  const got = actGotMap(g), cur = actOf(g);
  let n = 0; marks.forEach(m=>{ if(cur >= m && !got[m]) n++; });
  return n;
}
function actClaimable(){
  let n = 0;
  [['d',ACT_DAY_MARKS],['w',ACT_WEEK_MARKS]].forEach(([g,marks])=>{
    const got = actGotMap(g), cur = actOf(g);
    marks.forEach(m=>{ if(cur >= m && !got[m]) n++; });
  });
  return n;
}
function actRefreshLeft(g){
  const now = new Date();
  let t;
  if(g === 'w'){
    const d = new Date(now); const dow = (d.getDay() + 6) % 7;   // 周一=0
    d.setDate(d.getDate() + (7 - dow)); d.setHours(0,0,0,0);
    if(d <= now) d.setDate(d.getDate() + 7);
    t = d - now;
  } else {
    const d = new Date(now); d.setHours(24,0,0,0); t = d - now;
  }
  const h = Math.floor(t/3600000), m = Math.floor((t%3600000)/60000);
  return `${h} 小时 ${m} 分钟后刷新`;
}
function actCardHTML(g){
  const marks = g === 'w' ? ACT_WEEK_MARKS : ACT_DAY_MARKS;
  const cur = actOf(g), got = actGotMap(g);
  const nodes = marks.map(m=>{
    const on = cur >= m, claimed = !!got[m];
    return `<button class="actnode ${on?'on':''} ${claimed?'got':''}" ${on && !claimed ? `data-actclaim="${g}:${m}"` : 'disabled'}>
      <span class="actbox">${claimed?'✓':(on?'🎁':'🔒')}</span>
      <span class="actnum">${m}</span>
    </button>`;
  }).join('');
  return `<div class="actcard">
    <div class="acthead">
      <b>${g === 'w' ? '本周活跃度' : '今日活跃度'}</b>
      <span class="actval">${cur}<i>/100</i></span>
    </div>
    <div class="actbar"><i style="width:${cur}%"></i></div>
    <div class="actnodes">${nodes}</div>
    <div class="actrw">${marks.map(m=>`<span><b>${m}</b> ${rwText(actMarkRw(g,m))}</span>`).join('')}</div>
    <div class="acttip">${actRefreshLeft(g)} · 做完任务自动涨活跃度，够了点宝箱领</div>
  </div>`;
}
function claimAllTasks(g){
  const list = taskList(g), done = taskDoneMap(g);
  let n = 0;
  list.forEach(t=>{
    if(done[t.id] || taskProg(t) < t.need) return;
    done[t.id] = true; n++;
    Object.keys(t.rw || {}).forEach(k=>matAdd(k, t.rw[k]));
  });
  if(!n){ toast('现在没有可以领的任务奖励'); return; }
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.quests(g);
  toast(`📥 一键领取 ${n} 条任务奖励`);
}
function claimAllAct(g){
  const marks = g === 'w' ? ACT_WEEK_MARKS : ACT_DAY_MARKS;
  const got = actGotMap(g), cur = actOf(g);
  let n = 0;
  marks.forEach(m=>{
    if(cur < m || got[m]) return;
    got[m] = true; n++;
    const rw = actMarkRw(g, m);
    Object.keys(rw).forEach(k=>matAdd(k, rw[k]));
  });
  if(!n){ toast('活跃度宝箱都领过了'); return; }
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.quests(g);
  toast(`🎁 领了 ${n} 个活跃度宝箱`);
}
function taskClaim(g, id){
  const t = taskList(g).find(x=>x.id === id); if(!t) return;
  const done = taskDoneMap(g);
  if(done[id]){ toast('这份奖励已经领过了'); return; }
  if(taskProg(t) < t.need){ toast('还没完成，先去把这件做了'); return; }
  done[id] = true;
  const txt = grantPack(t.rw);
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.quests(g);
  toast(`🎁 领取成功：${txt}`);
}

/* ---------- 将军升级奖励（给账号等级） ---------- */
function levelRewardOf(lv){ return {tea:1, gem: 30 + lv * 10, tech:1}; }
function levelUpReward(d, from, to){
  if(!d || d !== D) return;
  d.levelGot = d.levelGot || {};
  const parts = [];
  for(let lv = from + 1; lv <= to; lv++){
    if(d.levelGot[lv]) continue;
    d.levelGot[lv] = 1;
    const rw = levelRewardOf(lv);
    Object.keys(rw).forEach(k=>{ if(k !== 'tech') matAdd(k, rw[k]); });
    D.techPts = (D.techPts || 0) + (rw.tech || 0); D.techPtsUsed = D.techPtsUsed || 0;
    parts.push(`Lv.${lv} 绿茶×${rw.tea}、点券×${rw.gem}、科技点×${rw.tech}`);
  }
  if(!parts.length) return;
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes();
  toast(`🎖 将军升级！${parts.join(' · ')}`);
}

/* ---------- 班级邮件 ---------- */
function mailInit(d){
  d = d || D;
  if(!d) return [];
  if(!Array.isArray(d.mail)) d.mail = [];
  let changed = false;
  const _freshSave = !d.mailInit;
  if(!d.mailInit){
    changed = true;
    d.mailInit = 1;
    d.mail.unshift({id:'welcome', from:'班主任', ttl:'欢迎来到边境守城',
      body:'第 1 层是教学层，输了不扣东西，先熟悉一下造塔和答题。累了就喝杯茶。',
      items:{tea:2, scroll:3}, t:Date.now(), got:false});
  }
  /* 12-22 美术二次调整补偿：老档一次性，全员啤酒30 + 红酒30 */
  const _veteran = !_freshSave || !!d.classNo || (d.gem||0) > 0 || (d.beer||0) > 0 || (d.wine||0) > 0;
  if(_veteran && !d.comp1222){
    d.comp1222 = 1; changed = true;
    d.mail.unshift({id:'comp1222', from:'边境守城开发组', ttl:'资源调整补偿',
      body:'这次又改了图鉴头像和招募横幅，来回折腾给你添麻烦了。一点心意：啤酒×30、红酒×30，收下吧，谢谢包容。',
      items:{beer:30, wine:30}, t:Date.now(), got:false});
  }
  /* 旧版本删档补偿：只发给从班级备份还原来的存档，且只发一次 */
  if(d.classNo && !d.settleMailDone){
    if(!d.mail.some(x=>x.id === 'settle_'+d.classNo)){
      d.mail.unshift({id:'settle_'+d.classNo, from:'边境守城开发组', ttl:'旧版本删档补偿',
        body:'感谢你陪边境守城走过测试期。这次换新版本，旧的闯关进度要清回第 1 层，但你练出来的英雄、道具、记录都给你留着。这份补给请收下：25000 点券、一张新星自选卡（只能选新星池的 SSR）、一张改名卡。',
        items:{gem:25000, rename:1}, pickHero:true, pickNew:true, t:Date.now(), got:false});
      changed = true;
    }
  }
  /* 养成补给：卷轴+木材+三类结晶+扫荡券，班级存档各发一次 */
  if(d.classNo && !d.boostMailDone){
    d.boostMailDone = 1;
    d.mail.unshift({id:'boost_'+d.classNo, from:'班主任', ttl:'养成补给 · 把英雄练起来',
      body:'这一批是养英雄用的：经验卷轴够两个英雄各升到 50 级，木材和结晶够做完两次突破；扫荡券 30 张，刷素材关不用一局局打。升级在「图鉴收藏 → 英雄 → 升级」。',
      items:{scroll:120, wood:1200, cryE:60, cryR:60, cryM:60, sweep:30}, t:Date.now(), got:false});
    changed = true;
  }
  const tk = todayKey();
  if(d.mailDaily !== tk){
    d.mailDaily = tk;
    d.mail.unshift({id:'daily_'+tk, from:'班级信箱', ttl:'每日补给',
      body:'今天的一点心意：一杯绿茶、一捆木材。记得先去轻松学热热身。',
      items:{tea:1, wood:10}, t:Date.now(), got:false});
  }
  const wk = weekKey();
  if(d.mailWeek !== wk){
    d.mailWeek = wk;
    d.mail.unshift({id:'week_'+wk, from:'班主任', ttl:'本周班级小目标',
      body:'本周大家一起守城：完成「活动任务」里的三条，还能再领一份奖励。',
      items:{tea:2}, t:Date.now(), got:false});
  }
  if(d.mail.length > 30){ d.mail.length = 30; changed = true; }
  if(changed){ try{ writeSaveData(currentSaveId(), D); }catch(e){} }
  return d.mail;
}
function mailPending(){ try{ return mailInit().filter(m=>!m.got).length; }catch(e){ return 0; } }
function mailTake(id, silent){
  const list = mailInit();
  const m = list.find(x=>x.id === id);
  if(!m || m.got) return '';
  m.got = true; m.gotT = Date.now();
  const txt = grantPack(m.items);
  if(m.pickHero || m.pickNew){
    D.settleGranted = 1;
    D.settleKind = m.pickNew ? 'new' : 'old';
    if(!D.settleMailDone) setTimeout(()=>openSettlePick(false, D.settleKind), 320);
  }
  if(m.cloud && typeof cloudApi === 'function'){
    try{ cloudApi('/api/mailClaim', {token: cloudCfg().token, id: m.cloud}).catch(()=>{}); }catch(e){}
  }
  if(!silent){
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    renderRes(); PAGES.quests('m');
    toast(`📬 领取成功：${txt}`);
  }
  return txt;
}
function mailTakeAll(){
  const list = mailInit().filter(m=>!m.got);
  if(!list.length){ toast('没有待领取的邮件'); return; }
  const parts = [];
  let needPick = false;
  list.forEach(m=>{ m.got = true; m.gotT = Date.now(); parts.push(grantPack(m.items)); if(m.pickHero || m.pickNew){ D.settleGranted = 1; D.settleKind = m.pickNew ? 'new' : 'old'; needPick = !D.settleMailDone; } });
  if(needPick) setTimeout(()=>openSettlePick(false, D.settleKind||'old'), 320);
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.quests('m');
  toast(`📬 一键领取：${parts.join(' | ')}`);
}


/* ---------- 删档补偿：英雄自选卡 ---------- */
function settleMailFinish(){
  D.settleMailDone = true;
  try{ (D.mail||[]).forEach(x=>{ if((x.pickHero || x.pickNew) && !x.got){ x.got = true; x.gotT = Date.now(); } }); }catch(e){}
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
}
function settleEnsureGrant(){
  if(!D || D.settleGranted) return;
  const m = (D.mail||[]).find(x=>x.pickHero && !x.got);
  if(!m) return;
  grantPack(m.items);
  D.settleGranted = 1;
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  try{ renderRes(); }catch(e){}
}
/* 老档补回：早期版本点「稍后再选」会直接丢卡，这里给已发过补偿但没选的档补 1 张到背包 */
function settlePickRepair(){
  try{
    if(!D || D.pickRepaired) return;
    if(D.settleGranted && !D.settleMailDone && !((D.pickCards||0) > 0) && !((D.pickCardsNew||0) > 0)){
      if(D.settleKind === 'new') D.pickCardsNew = 1;
      else D.pickCards = 1;
      D.pickRepaired = 1;
      writeSaveData(currentSaveId(), D);
    }
  }catch(e){}
}
function settlePickLater(kind){
  try{
    if(kind==='new') D.pickCardsNew = (D.pickCardsNew||0) + 1;
    else D.pickCards = (D.pickCards||0) + 1;
    writeSaveData(currentSaveId(), D);
  }catch(e){}
  closeModal();
  try{ renderRes(); }catch(e){}
  toast(kind==='new' ? '🌟 新星自选卡已存入背包' : '🎁 常规自选卡已存入背包');
}

window.settlePickLater = settlePickLater;
/* 首次进入某个功能时的一句轻提示，只用一次，不打断操作 */
function firstTip(key, text){
  try{
    if(!D) return;
    if(!D.tips || typeof D.tips !== 'object') D.tips = {};
    if(D.tips[key]) return;
    D.tips[key] = 1;
    writeSaveData(currentSaveId(), D);
    setTimeout(()=>{ try{ toast(text); }catch(e){} }, 260);
  }catch(e){}
}
/* 存档英雄补丁：只给指定班级号补发指定英雄，不动其它任何进度 */
const CLASS_HERO_PATCH = [{no:'7625', id:'mecha', nm:'合金机甲', mark:'mechaPatched'}];
function classHeroPatch(){
  try{
    if(!D || !D.classNo) return;
    let changed = false;
    CLASS_HERO_PATCH.forEach(p=>{
      if(String(D.classNo) !== p.no) return;
      if(D[p.mark]) return;
      if(!Array.isArray(D.heroes)) D.heroes = [];
      if(!D.heroes.includes(p.id)){
        D.heroes.push(p.id);
        changed = true;
        try{ toast(`补发：${p.nm} 已加入你的英雄库`); }catch(e){}
      }
      D[p.mark] = 1; changed = true;
    });
    if(changed){ writeSaveData(currentSaveId(), D); try{ renderRes(); }catch(e){} }
  }catch(e){}
}

function openSettlePick(fromBag, kind){
  if(typeof D==='undefined' || !D) return;
  const k = (kind==='new') ? 'new' : 'old';
  if(!fromBag && k==='old') settleEnsureGrant();
  const owned = new Set(D.heroes||[]);
  const ids = (k==='new') ? NEW_SSR : OLD_SSR11;
  const pool = ids.map(id=>HERO_MAP[id]).filter(h=>h && !owned.has(h.id)).sort((a,b)=>b.star-a.star);
  const title = `<img src="${ART_ITEM[k==='new'?'20':'19']}" style="width:26px;height:26px;vertical-align:-6px;margin-right:6px">${k==='new'?'新星自选卡':'常规自选卡'}`;
  const sub = k==='new'
    ? '新星池里的 SSR 英雄任选一位（只能选 SSR，UR / SR / R 不在此卡范围）。选完直接入队。'
    : '老将池里的 SSR 英雄任选一位（只能选 SSR，UR / SR / R 不在此卡范围）。选完直接入队。';
  const dropCard = ()=>{
    if(!fromBag) return;
    if(k==='new') D.pickCardsNew = Math.max(0,(D.pickCardsNew||0)-1);
    else D.pickCards = Math.max(0,(D.pickCards||0)-1);
  };
  if(!pool.length){
    D.gems = (D.gems||0) + 5000;
    if(k==='old') settleMailFinish(); else settleMailFinish();
    dropCard();
    closeModal(); renderRes();
    toast('这批 SSR 你已经都有了，这张自选卡换 5000 点券');
    return;
  }
  const rows = pool.map(h=>`<button class="spick" data-spick="${h.id}">
      <span class="spick-ic">${heroMini(h)}</span>
      <span class="spick-nm">${h.name}</span>
      <span class="spick-rar rSSR">SSR</span>
    </button>`).join('');
  modal(`<h2>${title}</h2>
    <p class="small" style="color:#8b8069">${sub}</p>
    <div class="spickwrap">${rows}</div>
    <div class="row mt12"><button class="btn secondary" style="flex:1" onclick="settlePickLater('${k}')">稍后再选（存进背包）</button></div>`);
  document.querySelectorAll('[data-spick]').forEach(b=>b.onclick=()=>{
    const id = b.dataset.spick, h = HERO_MAP[id];
    if(!h) return;
    if(!Array.isArray(D.heroes)) D.heroes=[];
    if(!D.heroes.includes(id)) D.heroes.push(id);
    if(!Array.isArray(D.team)) D.team=[];
    if(D.team.length<3 && !D.team.includes(id)) D.team.push(id);
    settleMailFinish();
    dropCard();
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    closeModal(); renderRes();
    if(typeof toast==='function') toast(`🎉 ${h.name} 加入你的队伍`);
    try{ if(NAV_CURRENT==='heroes'||NAV_CURRENT==='team') go(NAV_CURRENT); }catch(e){}
  });
}
window.openSettlePick = openSettlePick;
/* ---------- 页面：任务与邮件 ---------- */
let QUEST_TAB = 'd';
PAGES.quests = function(g){
  if(g) QUEST_TAB = g;
  renderTop('📋 任务与邮件', true);
  mailInit();
  const tabs = [['d','📋 每日'],['w','🗓 每周'],['n','🎯 新手'],['e','🎉 活动'],['m','📬 邮件']];
  const dot = k=>{ if(k === 'm') return mailPending(); return taskClaimable(k) + (k === 'd' || k === 'w' ? actClaimableMark(k) : 0); };
  const bar = `<div class="tabs">${tabs.map(([k,nm])=>{
    const c = dot(k);
    return `<button class="tab ${QUEST_TAB===k?'on':''}" data-qtab="${k}">${nm}${c?`<i class="qdot">${c}</i>`:''}</button>`;
  }).join('')}</div>`;

  let body = '';
  if(QUEST_TAB === 'm'){
    const list = mailInit();
    body = list.length ? list.map(m=>`
      <div class="mailrow ${m.got?'qdone':''}">
        <div class="mailic">${m.got?'📭':'📬'}</div>
        <div class="mailmain">
          <div class="mailttl">${m.ttl}</div>
          <div class="qtip">${m.from} · ${new Date(m.t).toLocaleDateString('zh-CN')}</div>
          <div class="mailbody">${m.body}</div>
          <div class="qrw">${rwText(m.items)}</div>
        </div>
        <button class="btn ${m.got?'secondary':'orange'} sm" ${m.got?'disabled':`data-mail="${m.id}"`}>${m.got?'已领':'领取'}</button>
      </div>`).join('') + (mailPending()? `<button class="btn orange mt8" style="width:100%" id="mailAll">📬 一键领取（${mailPending()}）</button>` : '')
      : `<div class="card small">暂时没有邮件，明天会有新的每日补给。</div>`;
  } else {
    const list = taskList(QUEST_TAB);
    const done = taskDoneMap(QUEST_TAB);
    body = list.map(t=>{
      const cur = Math.min(taskProg(t), t.need), ok = taskProg(t) >= t.need, got = !!done[t.id];
      const pct = Math.round(cur / t.need * 100);
      return `<div class="qrow ${got?'qdone':''}">
        <div class="qmain">
          <div class="qname">${t.nm}${got?'<span class="qtag">已领</span>':''}</div>
          <div class="qtip">${t.tip||''}</div>
          <div class="qbar"><i style="width:${pct}%"></i></div>
          <div class="qfoot"><span class="qrw">${rwText(t.rw)}</span><span class="qnum">${cur}/${t.need}</span></div>
        </div>
        <button class="btn ${ok && !got ? 'orange' : 'secondary'} sm" ${ok && !got ? `data-tclaim="${QUEST_TAB}:${t.id}"` : 'disabled'}>${got?'已领取':ok?'领取':'进行中'}</button>
      </div>`;
    }).join('');
  }

  document.getElementById('page_quests').innerHTML = `
  ${(QUEST_TAB === 'd' || QUEST_TAB === 'w') ? actCardHTML(QUEST_TAB) : ''}
  ${bar}
  ${body}
  ${QUEST_TAB !== 'm' ? `<div class="row mt8" style="gap:8px">
    <button class="btn secondary" style="flex:1" id="qAllTask">📥 领取全部任务</button>
    ${(QUEST_TAB === 'd' || QUEST_TAB === 'w') && actClaimableMark(QUEST_TAB) ? `<button class="btn orange" style="flex:1" id="qAllAct">🎁 领活跃宝箱（${actClaimableMark(QUEST_TAB)}）</button>` : ''}
  </div>` : ''}
  <div class="card" style="margin-top:10px">
    <div style="font-weight:800;font-size:14px">🍵 绿茶：一杯回 ${TEA_HEAL} 点体力</div>
    <div class="small mt8">做任务、收班级邮件都能拿到绿茶和养成素材。<b>每日任务每天 0 点刷新，每周任务周一刷新。</b></div>
  </div>
  <div style="height:20px"></div>`;

  document.querySelectorAll('[data-qtab]').forEach(b=>b.onclick=()=>{ QUEST_TAB = b.dataset.qtab; PAGES.quests(); });
  document.querySelectorAll('[data-tclaim]').forEach(b=>b.onclick=()=>{
    const [g,id] = b.dataset.tclaim.split(':'); taskClaim(g, id);
  });
  document.querySelectorAll('[data-actclaim]').forEach(b=>b.onclick=()=>{
    const [g,m] = b.dataset.actclaim.split(':'); actClaim(g, +m);
  });
  const qa = document.getElementById('qAllTask');
  if(qa) qa.onclick = ()=>claimAllTasks(QUEST_TAB);
  const qb = document.getElementById('qAllAct');
  if(qb) qb.onclick = ()=>claimAllAct(QUEST_TAB);
  document.querySelectorAll('[data-mail]').forEach(b=>b.onclick=()=>mailTake(b.dataset.mail));
  const ma = document.getElementById('mailAll');
  if(ma) ma.onclick = ()=>mailTakeAll();
};

/* ---------- 班级云端（可选，不连也能单机玩） ---------- */
function cloudCfg(){
  if(typeof D === 'undefined' || !D) return {};
  if(!D.cloud || typeof D.cloud !== 'object') D.cloud = {url:'', code:'', name:'', token:'', auto:true, last:0};
  const c = D.cloud;
  if(typeof c.auto !== 'boolean') c.auto = true;
  if(typeof c.token !== 'string') c.token = '';
  if(typeof c.url !== 'string') c.url = '';
  if(!c.url && typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) c.url = location.origin;
  if(typeof location !== 'undefined' && location.search){
    try{
      const q = new URLSearchParams(location.search);
      if(!c.code && q.get('code')) c.code = q.get('code');
    }catch(e){}
  }
  return c;
}
function cloudReady(){ const c = cloudCfg(); return !!(c && c.url && c.token); }
async function cloudApi(path, body, ms){
  const c = cloudCfg();
  if(!c || !c.url) throw new Error('先填服务器地址');
  const ctl = new AbortController();
  const timer = setTimeout(()=>ctl.abort(), ms || 12000);
  try{
    const r = await fetch(c.url.replace(/\/+$/, '') + path, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(body || {}), signal: ctl.signal,
    });
    const j = await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(j.error || ('服务器 ' + r.status));
    return j;
  } finally { clearTimeout(timer); }
}
function cloudStats(){
  const s = statInit();
  return {games:s.battle, correct:s.correct, wrong:s.wrong, layer:D.highestLayer, level:D.level, heroes:D.heroes.length};
}
async function cloudJoin(){
  const c = cloudCfg();
  const url = (document.getElementById('clUrl').value || '').trim();
  const code = (document.getElementById('clCode').value || '').trim();
  const name = (document.getElementById('clName').value || '').trim();
  if(!url || !code || !name){ toast('地址、班级码、名字都要填'); return; }
  c.url = url.replace(/\/+$/, ''); c.code = code; c.name = name;
  try{
    const r = await cloudApi('/api/join', {code, name});
    c.token = r.token; c.last = Date.now();
    D.name = name;
    writeSaveData(currentSaveId(), D); renderRes(); PAGES.cloud();
    toast('☁️ 已登录：' + code); cloudRestore();
  }catch(e){ toast('连不上：' + e.message); }
}
function cloudLeave(){
  const c = cloudCfg(); c.token = ''; c.last = 0;
  writeSaveData(currentSaveId(), D); PAGES.cloud(); toast('已断开云端，仍可单机玩');
}
function switchAccount(){
  modal(`<h2>切换账号</h2><p>会先保存当前进度，再返回存档选择界面。确定要切换账号吗？</p>
  <div class="row mt16"><button class="btn secondary" onclick="closeModal()">取消</button><button class="btn danger" id="doSwitch">切换账号</button></div>`);
  document.getElementById('doSwitch').onclick = ()=>{
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    closeModal();
    NAV_STACK.length=0; NAV_CURRENT='saves';
    PAGES.saves();
  };
}
window.switchAccount=switchAccount;
async function cloudSync(silent){
  const c = cloudCfg();
  if(!c || !c.token){ if(!silent) toast('先连接班级'); return false; }
  try{
    const r = await cloudApi('/api/sync', {token: c.token, save: D, stats: cloudStats()}, 20000);
    c.last = Date.now(); writeSaveData(currentSaveId(), D);
    if(!silent){ toast('☁️ 存档已上传 · 班级共 ' + (r.mails || 0) + ' 封邮件'); PAGES.cloud(); }
    return true;
  }catch(e){ if(!silent) toast('上传失败：' + e.message); return false; }
}
function cloudSaveScore(s){
  s = s || {};
  return ((s.highestLayer||1)*100000) + ((s.level||1)*1000) + (s.heroes?s.heroes.length*10:0) + Math.min(1e9, s.created||0);
}
function cloudSummary(s){
  s = s || {};
  return `第 ${s.highestLayer||1} 层 · Lv.${s.level||1} · ${(s.heroes||[]).length} 名英雄`;
}
function cloudRestore(){
  const c = cloudCfg();
  if(!c || !c.token){ toast('先登录账号'); return; }
  modal(`<h2>☁️ 云端存档</h2>
    <div class="card mt8 small">
      <p>本地进度：<b>${cloudSummary(D)}</b></p>
      <p>正在从云端拉取存档对比…</p>
    </div>
    <div class="row mt16"><button class="btn secondary" style="flex:1" id="crNo">取消</button></div>`);
  document.getElementById('crNo').onclick = ()=>closeModal();
  (async ()=>{
    let remote=null;
    try{ const r = await cloudApi('/api/pull', {token: c.token}); remote = r.save || null; }
    catch(e){ toast('云端拉取失败：'+e.message); return; }
    if(!remote){ closeModal(); modal(`<h2>☁️ 云端存档</h2><div class="card mt8 small"><p>云端还没有存档，先点「上传存档」把本地进度保存到云端。</p></div>
      <div class="row mt16"><button class="btn secondary" style="flex:1" id="crNo2">关闭</button><button class="btn" style="flex:1" id="crUp2">上传本地存档</button></div>`);
      document.getElementById('crNo2').onclick=()=>closeModal();
      document.getElementById('crUp2').onclick=()=>{ closeModal(); cloudSync(false); };
      return; }
    const localScore = cloudSaveScore(D), remoteScore = cloudSaveScore(remote);
    const remoteNewer = remoteScore > localScore;
    modal(`<h2>☁️ 云端存档</h2>
      <div class="card mt8 small">
        <p>本地进度：<b>${cloudSummary(D)}</b></p>
        <p>云端进度：<b>${cloudSummary(remote)}</b>${remoteNewer?'<br><span style="color:#7fb6e8">云端进度更新，建议下载</span>':'<br><span style="color:#8b8069">本地进度更新，建议上传</span>'}</p>
      </div>
      <div class="row mt16">
        <button class="btn secondary" style="flex:1" id="crNo3">取消</button>
        <button class="btn secondary" style="flex:1" id="crUp3">⬆️ 上传本地覆盖云端</button>
        <button class="btn orange" style="flex:1" id="crYes3">⬇️ 下载云端覆盖本地</button>
      </div>`);
    document.getElementById('crNo3').onclick=()=>closeModal();
    document.getElementById('crUp3').onclick=()=>{ closeModal(); cloudSync(false); };
    document.getElementById('crYes3').onclick= async ()=>{
      const id = currentSaveId();
      const keepCloud = D.cloud, keepName = D.name;
      D = migrateSave(sanitizeSave(remote));
      D.cloud = Object.assign({}, keepCloud);
      D.name = D.name || keepName;
      writeSaveData(id, D);
      closeModal(); renderRes(); buildShell(); go('home');
      setTimeout(claimRuibaoPopup, 900);
      toast('☁️ 已同步云端存档');
    };
  })();
}
/* 启动时：已登录且云端有更新存档，自动询问是否下载 */
async function cloudBootPrompt(){
  if(!cloudReady()) return;
  let remote=null;
  try{ const r = await cloudApi('/api/pull', {token: cloudCfg().token}); remote = r.save || null; }
  catch(e){ return; }
  if(!remote) return;
  if(cloudSaveScore(remote) <= cloudSaveScore(D)) return;
  modal(`<h2>☁️ 发现云端存档</h2>
    <div class="card mt8 small">
      <p>这台设备本地：<b>${cloudSummary(D)}</b></p>
      <p>云端存档：<b>${cloudSummary(remote)}</b>（更新）</p>
    </div>
    <div class="row mt16">
      <button class="btn secondary" style="flex:1" id="bpNo">保留本地</button>
      <button class="btn orange" style="flex:1" id="bpYes">下载云端存档</button>
    </div>`);
  document.getElementById('bpNo').onclick=()=>closeModal();
  document.getElementById('bpYes').onclick=()=>{
    const id = currentSaveId();
    const keepCloud=D.cloud, keepName=D.name;
    D = migrateSave(sanitizeSave(remote));
    D.cloud=Object.assign({},keepCloud); D.name=D.name||keepName;
    writeSaveData(id,D); closeModal(); renderRes(); buildShell(); go('home');
    setTimeout(claimRuibaoPopup, 900);
    toast('☁️ 已同步云端存档');
  };
}

async function cloudMails(){
  const c = cloudCfg();
  if(!c || !c.token){ toast('先连接班级'); return; }
  try{
    const r = await cloudApi('/api/mails', {token: c.token});
    mailInit();
    let n = 0;
    (r.mails || []).forEach(m=>{
      if(m.claimed) return;
      const id = 'c_' + m.id;
      if(D.mail.some(x=>x.id === id)) return;
      D.mail.unshift({id, from:m.from || '班主任', ttl:m.ttl || '班级邮件', body:m.body || '', items:m.items || {}, t:Date.now(), got:false, cloud:m.id});
      n++;
    });
    writeSaveData(currentSaveId(), D);
    if(document.querySelector('#page_quests.active')) PAGES.quests('m');
    toast(n ? '📬 收到 ' + n + ' 封班级邮件' : '没有新邮件');
  }catch(e){ toast('收信失败：' + e.message); }
}

PAGES.cloud = function(){
  renderTop('班级云端', true);
  const c = cloudCfg();
  const on = !!c.token;
  document.getElementById('page_cloud').innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:15px">☁️ 班级云端（可选）</div>
    <div class="small mt8">不上云也能照常玩，进度只在这台设备上。连上以后：<b>换设备接着玩</b>、<b>成绩汇总给老师</b>、<b>收到老师发的班级邮件</b>。</div>
    <div class="small mt8" style="color:#8b8069">服务器是老师电脑上开的一个小服务，同一个 WiFi 就能连，不用花钱、不用域名。</div>
    <div class="small mt8" style="color:#8b8069">不弄服务器也没关系：换设备用「账户信息 → 备份 / 换设备」里的换机码搬，一样不会丢。</div>
  </div>
  <div class="card">
    <div class="clrow"><span class="cllb">服务器地址</span><input class="clin" id="clUrl" value="${c.url || ''}" placeholder="http://192.168.1.23:8787"></div>
    <div class="clrow"><span class="cllb">班级码</span><input class="clin" id="clCode" value="${c.code || ''}" placeholder="4年2班"></div>
    <div class="clrow"><span class="cllb">你的名字</span><input class="clin" id="clName" value="${c.name || ''}" placeholder="张小明"></div>
    <button class="btn orange mt8" style="width:100%" id="clJoin">${on ? '重新连接' : '连接班级'}</button>
  </div>
  ${on ? `<div class="card">
    <div class="small">已连接 <b>${c.code}</b> · ${c.name || ''}</div>
    <div class="small" style="color:#8b8069">最后同步：${c.last ? new Date(c.last).toLocaleString('zh-CN') : '还没同步'}</div>
    <div class="row mt8">
      <button class="btn" style="flex:1" id="clUp">⬆️ 上传存档</button>
      <button class="btn secondary" style="flex:1" id="clDown">⬇️ 下载存档</button>
    </div>
    <div class="row mt8">
      <button class="btn secondary" style="flex:1" id="clMail">📬 收班级邮件</button>
      <button class="btn secondary" style="flex:1" id="clOff">断开</button>
    </div>
    <label class="clcheck"><input type="checkbox" id="clAuto" ${c.auto ? 'checked' : ''}> 每局结束自动上传成绩</label>
  </div>` : ''}
  `;
  const j = document.getElementById('clJoin');
  if(j) j.onclick = ()=>cloudJoin();
  const up = document.getElementById('clUp');
  if(up) up.onclick = ()=>cloudSync(false);
  const dn = document.getElementById('clDown');
  if(dn) dn.onclick = ()=>cloudRestore();
  const ml = document.getElementById('clMail');
  if(ml) ml.onclick = ()=>cloudMails();
  const off = document.getElementById('clOff');
  if(off) off.onclick = ()=>cloudLeave();
  const au = document.getElementById('clAuto');
  if(au) au.onchange = ()=>{ cloudCfg().auto = au.checked; writeSaveData(currentSaveId(), D); toast(au.checked ? '每局结束自动上报' : '已关闭自动上报'); };
};

/* ---------- 同学互赠（需连接班级云端） ---------- */
const GIFT_LIMIT = {tea:2, scroll:3, wood:20, stone:20, sweep:1};
const GIFT_ORDER = ['tea','scroll','wood','stone','sweep'];
let PEER_DATA = null;

async function cloudPeers(){
  const c = cloudCfg();
  if(!c || !c.token) throw new Error('先连接班级');
  const r = await cloudApi('/api/peers', {token: c.token});
  PEER_DATA = r;
  return r;
}
function peersBadge(){
  if(!cloudReady()) return;
  cloudPeers().then(r=>{
    const n = (r.gifts || []).length;
    const sub = document.querySelector('#page_home [data-go="peers"] .tsub');
    if(sub && n > 0) sub.innerHTML = `<b>有 ${n} 份礼物待领取</b>`;
  }).catch(()=>{});
}
PAGES.peers = async function(){
  renderTop('同学互赠', true);
  const host = document.getElementById('page_peers');
  if(!cloudReady()){
    host.innerHTML = `<div class="card">
      <div style="font-weight:800">要先连接班级</div>
      <div class="small mt8">互赠礼物要经过班级服务器：同学的礼物得有个地方存着，你打开时才送到手上。</div>
      <button class="btn orange mt8" style="width:100%" id="pGoCloud">去连接班级</button>
    </div>`;
    const b = document.getElementById('pGoCloud');
    if(b) b.onclick = ()=>go('cloud');
    return;
  }
  host.innerHTML = `<div class="card small">正在找同学…</div>`;
  let r;
  try{ r = await cloudPeers(); }
  catch(e){
    host.innerHTML = `<div class="card small">连不上班级：${e.message}<br><span style="color:#8b8069">看一下老师电脑上的服务窗口还开着没。</span></div>`;
    return;
  }
  const sent = r.sent;
  const gifts = r.gifts || [];
  const peers = r.peers || [];

  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:15px">👫 互赠礼物 · 每周一次</div>
    <div class="small mt8">每周可以给<b>一位</b>同学送一份礼物（周一刷新）。别人送你的不限次数，领了直接进背包。</div>
    <div class="small mt8" style="color:#8b8069">能送：绿茶最多 2、卷轴 3、木材 20、石矿 20、扫荡券 1，只能送自己背包里有的。</div>
    <div class="giftstat ${sent ? 'done' : ''}">${sent ? `本周已送给 <b>${sent.to}</b> · 下周一可以再送` : '本周还没送 · 挑个同学送点东西吧'}</div>
  </div>

  ${gifts.length ? `<div class="card">
    <div style="font-weight:800;font-size:14px">🎁 收到的礼物（${gifts.length}）</div>
    ${gifts.map(g=>`<div class="giftrow">
      <div class="gmain"><b>${g.from}</b> 送你的<div class="qrw mt4">${rwText(g.items)}</div></div>
      <button class="btn orange sm" data-gclaim="${g.id}">领取</button>
    </div>`).join('')}
  </div>` : ''}

  <div class="card">
    <div style="font-weight:800;font-size:14px;margin-bottom:6px">🏫 ${r.className} · ${peers.length} 位同学</div>
    ${peers.length ? peers.map(p=>`
      <div class="peerrow">
        <div class="pava">${(p.name||'?').slice(0,1)}</div>
        <div class="pmain"><b>${p.name}</b><span class="small">${p.giftWaiting ? '给你留了礼物' : '同班同学'}</span></div>
        <button class="btn ${sent ? 'secondary' : 'orange'} sm" ${sent ? 'disabled' : `data-gsend="${p.token}"`}>${sent ? (p.sentByMe ? '已赠送' : '本周已送') : (p.giftWaiting ? '回赠' : '送礼物')}</button>
      </div>`).join('') : '<p class="small">班里还没有别的同学加入，把地址发到群里。</p>'}
  </div>
  <div style="height:20px"></div>`;

  host.querySelectorAll('[data-gclaim]').forEach(b=>b.onclick=()=>cloudGiftClaim(b.dataset.gclaim));
  host.querySelectorAll('[data-gsend]').forEach(b=>b.onclick=()=>{
    const p = peers.find(x=>x.token === b.dataset.gsend);
    if(p) openGiftModal(p);
  });
};

function openGiftModal(peer){
  const rows = GIFT_ORDER.map(k=>{
    const it = ITEM_BY_KEY[k], have = matHave(k), max = Math.min(GIFT_LIMIT[k], have);
    return `<div class="grow">
      <span class="gic">${ART_ITEM[it.id] ? `<img src="${ART_ITEM[it.id]}" alt="">` : `<b style="font-size:12px">${(it.name||'').slice(0,1)}</b>`}</span>
      <span class="gnm">${it.name}<i>持有 ${have}${max<=0?' · 不够送':''}</i></span>
      <span class="gq">
        <button class="gqb" data-gm="${k}" data-d="-1" ${max<=0?'disabled':''}>−</button>
        <b id="gq_${k}">0</b>
        <button class="gqb" data-gm="${k}" data-d="1" ${max<=0?'disabled':''}>＋</button>
      </span>
    </div>`;
  }).join('');
  modal(`<h2>送给 ${peer.name}</h2>
  <div class="small mt8">只能送背包里有的，送完这周就不能再送给别的同学了。</div>
  <div class="giftsel mt8">${rows}</div>
  <div class="row mt16">
    <button class="btn secondary" style="flex:1" id="gCancel">取消</button>
    <button class="btn orange" style="flex:1" id="gSend">送出</button>
  </div>`);
  const pick = {};
  GIFT_ORDER.forEach(k=>pick[k]=0);
  document.querySelectorAll('[data-gm]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.gm, d = +b.dataset.d;
    const max = Math.min(GIFT_LIMIT[k], matHave(k));
    pick[k] = Math.max(0, Math.min(max, (pick[k]||0) + d));
    const el = document.getElementById('gq_'+k);
    if(el) el.textContent = pick[k];
  });
  document.getElementById('gCancel').onclick = ()=>closeModal();
  document.getElementById('gSend').onclick = async ()=>{
    const items = {};
    let total = 0;
    Object.keys(pick).forEach(k=>{ if(pick[k]>0){ items[k]=pick[k]; total += pick[k]; } });
    if(!total){ toast('还没选要送的东西'); return; }
    const gb = document.getElementById('gSend');
    gb.disabled = true; gb.textContent = '送出中…';
    try{
      if(!matSpend(items)){ toast('背包里不够了'); gb.disabled=false; gb.textContent='送出'; return; }
      const c = cloudCfg();
      const r = await cloudApi('/api/gift/send', {token: c.token, to: peer.token, items});
      writeSaveData(currentSaveId(), D);
      closeModal();
      toast(`🎁 已送给 ${r.to}：${rwText(items)}`);
      cloudSync(true);
      PAGES.peers();
    }catch(e){
      gb.disabled = false; gb.textContent = '送出';
      toast('送出失败：' + e.message);
    }
  };
}

async function cloudGiftClaim(id){
  const c = cloudCfg();
  try{
    const r = await cloudApi('/api/gift/claim', {token: c.token, id});
    const txt = grantPack(r.items || {});
    writeSaveData(currentSaveId(), D); renderRes();
    toast(`${r.from || '同学'} 的礼物：${txt}`);
    PAGES.peers();
  }catch(e){ toast('领取失败：' + e.message); }
}

/* ---------- 防御工事：城墙 + 防御塔科技 ---------- */
const TECH_MAX_LV = 4;                      // 点满"解锁专精"后塔才到 4 级
const TECH_TREES = {
  arrow: { nm:'速射塔', element:'reason', ic:'📖', nodes:[
    {id:'arrow_d1', ic:'🎯', nm:'火力 I',  desc:'速射塔伤害 +10%', cost:1, x:20,  y:120, px:142, py:14},
    {id:'arrow_d2', ic:'⚔️', nm:'火力 II', desc:'速射塔伤害再 +15%', cost:2, req:'arrow_d1', x:160, y:44, px:12, py:112},
    {id:'arrow_s1', ic:'⏱️', nm:'装填更快',    desc:'速射塔攻击间隔 -8%', cost:2, req:'arrow_d1', x:160, y:196, px:272, py:112},
    {id:'arrow_x',  ic:'🎖️', nm:'开放满级',    desc:'速射塔可以升到专精 III（4 级）', cost:3, req:'arrow_d2', x:300, y:44, px:12, py:210},
    {id:'arrow_s2', ic:'🌀', nm:'连射更快',    desc:'速射塔攻击间隔再 -7%', cost:2, req:'arrow_s1', x:300, y:196, px:272, py:210},
    {id:'arrow_g',  ic:'🪙', nm:'开局给钱',      desc:'开局金币 +20（四塔科技共享）', cost:1, req:'arrow_d1', x:300, y:306, px:142, py:210},
    {id:'arrow_x2', ic:'✨', nm:'满级更强',    desc:'专精 III 的伤害加成再 +50%', cost:3, req:'arrow_x', x:440, y:44, px:12, py:308},
    {id:'arrow_a',  ic:'🛡️', nm:'同阵营加成',    desc:'每座速射塔让理性英雄技能伤害 +6%（最多叠 2 座）', cost:4, req:'arrow_x', x:440, y:150, px:272, py:308},
    {id:'arrow_a2', ic:'💫', nm:'加成更强',    desc:'阵营共鸣每座由 +6% 提升到 +9%', cost:3, req:'arrow_a', x:580, y:150, px:272, py:406},
  ]},
  cannon: { nm:'群攻塔', element:'emotion', ic:'🔔', nodes:[
    {id:'cannon_d1', ic:'🎯', nm:'火力 I',  desc:'群攻塔伤害 +10%', cost:1, x:20,  y:120, px:142, py:14},
    {id:'cannon_d2', ic:'⚔️', nm:'火力 II', desc:'群攻塔伤害再 +15%', cost:2, req:'cannon_d1', x:160, y:44, px:12, py:112},
    {id:'cannon_s1', ic:'⏱️', nm:'装填更快',    desc:'群攻塔攻击间隔 -8%', cost:2, req:'cannon_d1', x:160, y:196, px:272, py:112},
    {id:'cannon_x',  ic:'🎖️', nm:'开放满级',    desc:'群攻塔可以升到专精 III（4 级）', cost:3, req:'cannon_d2', x:300, y:44, px:12, py:210},
    {id:'cannon_s2', ic:'🌀', nm:'连射更快',    desc:'群攻塔攻击间隔再 -7%', cost:2, req:'cannon_s1', x:300, y:196, px:272, py:210},
    {id:'cannon_g',  ic:'🪙', nm:'开局给钱',      desc:'开局金币 +20（四塔科技共享）', cost:1, req:'cannon_d1', x:300, y:306, px:142, py:210},
    {id:'cannon_x2', ic:'✨', nm:'满级更强',    desc:'专精 III 的伤害加成再 +50%', cost:3, req:'cannon_x', x:440, y:44, px:12, py:308},
    {id:'cannon_a',  ic:'🛡️', nm:'同阵营加成',    desc:'每座群攻塔让情感英雄技能伤害 +6%（最多叠 2 座）', cost:4, req:'cannon_x', x:440, y:150, px:272, py:308},
    {id:'cannon_a2', ic:'💫', nm:'加成更强',    desc:'阵营共鸣每座由 +6% 提升到 +9%', cost:3, req:'cannon_a', x:580, y:150, px:272, py:406},
  ]},
  rune: { nm:'减速塔', element:'memory', ic:'🔯', nodes:[
    {id:'rune_d1', ic:'🎯', nm:'符力贯通 I',  desc:'减速塔伤害 +10%', cost:1, x:20,  y:120, px:142, py:14},
    {id:'rune_d2', ic:'⚔️', nm:'符力贯通 II', desc:'减速塔伤害再 +15%', cost:2, req:'rune_d1', x:160, y:44, px:12, py:112},
    {id:'rune_s1', ic:'⏱️', nm:'符速改良',    desc:'减速塔攻击间隔 -8%', cost:2, req:'rune_d1', x:160, y:196, px:272, py:112},
    {id:'rune_x',  ic:'🎖️', nm:'开放满级',    desc:'减速塔可以升到专精 III（4 级）', cost:3, req:'rune_d2', x:300, y:44, px:12, py:210},
    {id:'rune_s2', ic:'🌀', nm:'符速联动',    desc:'减速塔攻击间隔再 -7%', cost:2, req:'rune_s1', x:300, y:196, px:272, py:210},
    {id:'rune_g',  ic:'🪙', nm:'开局给钱',      desc:'开局金币 +20（四塔科技共享）', cost:1, req:'rune_d1', x:300, y:306, px:142, py:210},
    {id:'rune_x2', ic:'✨', nm:'满级更强',    desc:'专精 III 的减速与伤害再 +50%', cost:3, req:'rune_x', x:440, y:44, px:12, py:308},
    {id:'rune_a',  ic:'🛡️', nm:'同阵营加成',    desc:'每座减速塔让记忆英雄技能伤害 +6%（最多叠 2 座）', cost:4, req:'rune_x', x:440, y:150, px:272, py:308},
    {id:'rune_a2', ic:'💫', nm:'加成更强',    desc:'阵营共鸣每座由 +6% 提升到 +9%', cost:3, req:'rune_a', x:580, y:150, px:272, py:406},
  ]},
  hero: { nm:'阻拦塔', element:'reason', ic:'🛡️', nodes:[
    {id:'hero_d1', ic:'🎯', nm:'卫戍操练 I',  desc:'阻拦塔伤害 +10%', cost:1, x:20,  y:120, px:142, py:14},
    {id:'hero_d2', ic:'⚔️', nm:'卫戍操练 II', desc:'阻拦塔伤害再 +15%', cost:2, req:'hero_d1', x:160, y:44, px:12, py:112},
    {id:'hero_s1', ic:'⏱️', nm:'更替轮值',    desc:'阻拦塔攻击间隔 -8%', cost:2, req:'hero_d1', x:160, y:196, px:272, py:112},
    {id:'hero_x',  ic:'🎖️', nm:'开放满级',    desc:'阻拦塔可以升到专精 III（4 级）', cost:3, req:'hero_d2', x:300, y:44, px:12, py:210},
    {id:'hero_s2', ic:'🌀', nm:'轮值联动',    desc:'阻拦塔攻击间隔再 -7%', cost:2, req:'hero_s1', x:300, y:196, px:272, py:210},
    {id:'hero_g',  ic:'🪙', nm:'开局给钱',      desc:'开局金币 +20（四塔科技共享）', cost:1, req:'hero_d1', x:300, y:306, px:142, py:210},
    {id:'hero_x2', ic:'✨', nm:'满级更强',    desc:'专精 III 的伤害加成再 +50%', cost:3, req:'hero_x', x:440, y:44, px:12, py:308},
    {id:'hero_a',  ic:'🛡️', nm:'同阵营加成',    desc:'每座阻拦塔让理性英雄技能伤害 +6%（最多叠 2 座）', cost:4, req:'hero_x', x:440, y:150, px:272, py:308},
    {id:'hero_a2', ic:'💫', nm:'加成更强',    desc:'阵营共鸣每座由 +6% 提升到 +9%', cost:3, req:'hero_a', x:580, y:150, px:272, py:406},
  ]},
};
function techInit(d){
  d = d || D;
  if(!d || typeof d !== 'object') return {pts:0, done:{}};
  if(!d.techPtsUsed || typeof d.techPtsUsed !== 'number') d.techPtsUsed = 0;
  // 应得科技点 = 初始 3 + 将军每升 1 级 1 点；做一次对账，老档和漏发都能补齐且不会重复发
  const _exp = Math.max(0, (d.level || 1) - 1) + 3;
  const _have = (typeof d.techPts === 'number' ? d.techPts : 0) + d.techPtsUsed;
  if(typeof d.techPts !== 'number' || _have < _exp) d.techPts = _exp - d.techPtsUsed;
  if(!d.tech || typeof d.tech !== 'object') d.tech = {};
  return {pts:d.techPts, done:d.tech};
}
function techOf(id){ const t = techInit(); return t.done[id] ? 1 : 0; }
function techCanBuy(id){
  const t = techInit();
  if(t.done[id]) return false;
  let node = null;
  Object.keys(TECH_TREES).forEach(k=>TECH_TREES[k].nodes.forEach(n=>{ if(n.id === id) node = n; }));
  if(!node) return false;
  if(node.req && !t.done[node.req]) return false;
  return t.pts >= node.cost;
}
function techBuy(id){
  const t = techInit();
  if(t.done[id]){ toast('已经研究过了'); return false; }
  let node = null;
  Object.keys(TECH_TREES).forEach(k=>TECH_TREES[k].nodes.forEach(n=>{ if(n.id === id) node = n; }));
  if(!node) return false;
  if(node.req && !t.done[node.req]){ toast('要先研究前置科技'); return false; }
  if(t.pts < node.cost){ toast('科技点不够，将军每升 1 级给 1 点'); return false; }
  t.done[id] = 1; t.pts -= node.cost; D.techPts = t.pts; D.techPtsUsed = (D.techPtsUsed||0) + node.cost;
  writeSaveData(currentSaveId(), D);
  toast(`⚙ 已研究：${node.nm}`);
  PAGES.fort();
  return true;
}
/* 战斗内的科技加成 */
function towerDmgMul(type){
  let m = 1;
  if(techOf(type + '_d1')) m += 0.10;
  if(techOf(type + '_d2')) m += 0.15;
  if(towerSkinOf(type)) m += TOWER_SKIN_BUFF;   // 皮肤微量加成
  return m;
}
function towerCdMul(type){ return (techOf(type + '_s1') ? 0.92 : 1) * (techOf(type + '_s2') ? 0.93 : 1); }
function techStartGold(){ let n=0; Object.keys(TECH_TREES).forEach(k=>{ if(techOf(k + '_g')) n++; }); return n*20; }
function towerMaxLv(type){ return techOf(type + '_x') ? TECH_MAX_LV : 3; }
function towerSpecBoost(type){ return techOf(type + '_x2') ? 0.5 : 0; }
function towerAuraOf(elem){
  if(typeof B === 'undefined' || !B || !Array.isArray(B.towers)) return 0;
  let n = 0;
  B.towers.forEach(t=>{
    if(!t) return;
    const meta = TOWER_META[t.type];
    if(meta && normElem(meta.element) === normElem(elem) && techOf(t.type + '_a')) n++;
  });
  const per = techOf('arrow_a2') || techOf('cannon_a2') || techOf('rune_a2') || techOf('hero_a2') ? 0.09 : 0.06;
  let per2 = 0.06;
  if(B && Array.isArray(B.towers)){
    for(const tw of B.towers){
      if(!tw) continue;
      const mt = TOWER_META[tw.type];
      if(mt && normElem(mt.element) === normElem(elem) && techOf(tw.type + '_a2')){ per2 = 0.09; break; }
    }
  }
  return Math.min(2, n) * per2;
}

let FORT_TAB = 'arrow';
let FORT_PAN = null;
function fortNodeFind(id){
  let out = null;
  Object.keys(TECH_TREES).forEach(k=>TECH_TREES[k].nodes.forEach(n=>{ if(n.id === id) out = {node:n, tree:TECH_TREES[k]}; }));
  return out;
}
const TREE_LAND = {w:726, h:400}, TREE_PORT = {w:410, h:494};
let FORT_DIM = {w:726, h:400};
function fortTreeHTML(type){
  const tree = TECH_TREES[type], t = techInit();
  const narrow = innerWidth < 620;
  const dim = narrow ? TREE_PORT : TREE_LAND;
  FORT_DIM = dim;
  const pos = n => narrow ? {x:n.px, y:n.py} : {x:n.x, y:n.y};
  const lines = tree.nodes.filter(n=>n.req).map(n=>{
    const p = tree.nodes.find(m=>m.id === n.req); if(!p) return '';
    const a = pos(p), b = pos(n);
    const on = !!t.done[n.req] && !!t.done[n.id], reach = !!t.done[n.req];
    let d;
    if(narrow){
      const x1 = a.x + 63, y1 = a.y + 74, x2 = b.x + 63, y2 = b.y, mid = (y1 + y2) / 2;
      d = `M${x1} ${y1} V${mid} H${x2} V${y2}`;
    }else{
      const x1 = a.x + 126, y1 = a.y + 37, x2 = b.x, y2 = b.y + 37, mid = (x1 + x2) / 2;
      d = `M${x1} ${y1} H${mid} V${y2} H${x2}`;
    }
    return `<path d="${d}" fill="none" stroke="${on?'#E8A13C':reach?'#CBBA92':'#E0D5BE'}" stroke-width="${on?3.2:2.2}"${reach?'':' stroke-dasharray="6 6"'} stroke-linecap="round"/>`;
  }).join('');
  const nodes = tree.nodes.map(n=>{
    const done = !!t.done[n.id], pre = n.req && !t.done[n.req], can = !done && !pre && t.pts >= n.cost;
    const cls = done ? 'done' : pre ? 'lock' : can ? 'can' : 'wait';
    const q = pos(n);
    return `<div class="tnode ${cls}" style="left:${q.x}px;top:${q.y}px" data-tnode="${n.id}">
      ${pre ? '<span class="tnlock">🔒</span>' : ''}
      <span class="tni">${(n.nm||'?').slice(0,1)}</span>
      <span class="tnn">${n.nm}</span>
      <span class="tnc">${done ? '✔' : n.cost}</span>
    </div>`;
  }).join('');
  return `<div class="treecanvas" style="width:${dim.w}px;height:${dim.h}px">
    <svg class="tlink" width="${dim.w}" height="${dim.h}">${lines}</svg>${nodes}</div>`;
}
function fortNodeModal(id){
  const hit = fortNodeFind(id); if(!hit) return;
  const n = hit.node, t = techInit();
  const done = !!t.done[id];
  const preNm = (n.req && !t.done[n.req]) ? (fortNodeFind(n.req) || {}).node : null;
  const can = !done && !preNm && t.pts >= n.cost;
  modal(`<h2>${n.nm}</h2>
    <div class="small" style="margin:-4px 0 10px">${hit.tree.nm} · 消耗 ⚙${n.cost}</div>
    <div style="background:#FFF9EC;border:1.5px solid #F0E4CB;border-radius:14px;padding:10px 12px;font-size:14px;line-height:1.55;color:#4a3a22">${n.desc}</div>
    ${done ? '<div class="mndone" style="color:#3f7a2f">✔ 已研究，永久生效</div>'
      : preNm ? `<div class="mndone" style="color:#B4761C">🔒 需先研究「${preNm.nm}」</div>`
      : can ? `<button class="btn orange" style="width:100%;margin-top:10px" id="techGo">研究（⚙${n.cost}）</button>`
      : `<div class="mndone" style="color:#C0492B">科技点不足（现有 ⚙${t.pts}）</div>`}
    <button class="btn secondary" style="width:100%;margin-top:8px" id="techClose">关闭</button>`);
  const g = document.getElementById('techGo');
  if(g) g.onclick = ()=>{ closeModal(); techBuy(id); };
  const c = document.getElementById('techClose');
  if(c) c.onclick = closeModal;
}
PAGES.fort = function(){
  renderTop('后勤整备', true);
  const t = techInit();
  const wl = D.wallLv || 1, wh = wallHearts(wl), wc = wl < WALL_MAX ? wallCost(wl) : null;
  const type = TECH_TREES[FORT_TAB] ? FORT_TAB : 'arrow';

  document.getElementById('page_fort').innerHTML = `
  <div class="forttop">
    <div class="card techhead">
      <div class="thleft"><div class="thpt">⚙ <b>${t.pts}</b></div><div class="small">可用科技点</div></div>
      <div class="thright small">将军 <b>Lv.${D.level}</b> · 每升 1 级 +1 点<br><span style="color:#8b8069">研究后永久生效</span></div>
    </div>
    <div class="wallcard">
      <img class="wallimg" src="${ART_WALL}" alt="城墙">
      <div class="wallinfo">
        <div class="walllv">城墙 Lv.${wl}${wl>=WALL_MAX?' · MAX':''}</div>
        <div class="wallsub">开局 ${wh} 条命（每升 3 级 +1，最多 6 条）</div>
        ${wc?`<div class="upcost">${costText(wc)}</div><button class="btn orange mt8" style="width:100%" id="wallUp">强化城墙 → Lv.${wl+1}</button>`
            :`<div class="updone">城墙已满级</div>`}
      </div>
    </div>
  </div>

  <div class="card skinpanel">
    <div class="skinhead"><b>${TOWER_META[type].name} · 外观皮肤</b><span class="small">同一套四塔共用 · 塔伤害 +2%</span></div>
    <div class="skinrow">${[{id:'',name:'默认'}].concat(TOWER_SKIN_DEFS).map(sk=>{
      const cur = towerSkinOf(type) === sk.id;
      const key = sk.id ? (sk.id + '_' + TOWER_META[type].art) : TOWER_META[type].art;
      return `<button class="skcell ${cur?'on':''}" data-tskin="${sk.id}">
        <img src="${ART_TOWER[key]||''}" alt=""><span>${sk.name}</span></button>`;
    }).join('')}</div>
  </div>

  <div class="card treepanel">
    <div class="techtabs">${Object.keys(TECH_TREES).map(k=>{
      const tr = TECH_TREES[k], got = tr.nodes.filter(n=>t.done[n.id]).length;
      return `<button class="ttab ${k===type?'on':''}" data-ttab="${k}">${tr.nm}<i>${got}/${tr.nodes.length}</i></button>`;
    }).join('')}</div>
    <div class="treewrap" id="treeWrap">${fortTreeHTML(type)}</div>
    <div class="treefoot">
      <span class="small">拖动可平移 · 点节点看详情和研究</span>
      <div class="treezoom"><button class="tzbtn" data-tz="-">－</button><button class="tzbtn" data-tz="0">复位</button><button class="tzbtn" data-tz="+">＋</button></div>
    </div>
  </div>
  <p class="small fortnote" style="color:#8b8069;margin:2px 2px 14px">${isMinorMode()?'城墙吃万象宝石，不花点券':'城墙吃木材和石矿，不花点券'}；不点「解锁专精」的话，塔最高只能到 3 级（专精 II）。</p>`;

  document.querySelectorAll('[data-ttab]').forEach(b=>b.onclick=()=>{ FORT_TAB = b.dataset.ttab; FORT_PAN = null; PAGES.fort(); });
  document.querySelectorAll('[data-tskin]').forEach(b=>b.onclick=()=>{
    const m = towerSkinMap(), v = b.dataset.tskin;
    if(v && typeof towerSkinOwned==='function' && !towerSkinOwned(v)){ toast('这套皮肤还没解锁，去「王城商城 → 皮肤」买'); return; }
    if(v) m[type] = v; else delete m[type];
    writeSaveData(currentSaveId(), D);
    const nm = v ? ((TOWER_SKIN_DEFS.find(x=>x.id===v)||{}).name || v) : '默认外观';
    toast(`${TOWER_META[type].name} 换成「${nm}」`);
    PAGES.fort();
  });

  const wrap = document.getElementById('treeWrap');
  const cv = wrap.querySelector('.treecanvas');
  const applyPan = ()=>{ cv.style.transform = `translate(${FORT_PAN.x}px,${FORT_PAN.y}px) scale(${FORT_PAN.z})`; };
  const fitPan = ()=>{
    const r = wrap.getBoundingClientRect();
    const vw = r.width || wrap.clientWidth, vh = r.height || wrap.clientHeight;
    const fit = Math.min((vw - 10) / FORT_DIM.w, (vh - 10) / FORT_DIM.h);
    const z = Math.min(1.45, Math.max(0.5, fit));
    FORT_PAN = {z, x:Math.max(3, (vw - FORT_DIM.w*z)/2), y:Math.max(3, (vh - FORT_DIM.h*z)/2)};
    applyPan();
  };
  if(!FORT_PAN){ fitPan(); requestAnimationFrame(fitPan); } else applyPan();

  let drag = false, sx = 0, sy = 0, ox = 0, oy = 0, moved = 0;
  wrap.addEventListener('pointerdown', e=>{
    if(e.target.closest('.tnode')) return;
    drag = true; moved = 0; sx = e.clientX; sy = e.clientY; ox = FORT_PAN.x; oy = FORT_PAN.y;
    wrap.classList.add('grabbing');
    try{ wrap.setPointerCapture(e.pointerId); }catch(err){}
  });
  wrap.addEventListener('pointermove', e=>{
    if(!drag) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    FORT_PAN.x = ox + dx; FORT_PAN.y = oy + dy; applyPan();
  });
  const endDrag = ()=>{ drag = false; wrap.classList.remove('grabbing'); };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);
  wrap.addEventListener('pointerleave', endDrag);
  wrap.querySelectorAll('[data-tnode]').forEach(el=>el.onclick=()=>{ if(moved > 8) return; fortNodeModal(el.dataset.tnode); });

  document.querySelectorAll('[data-tz]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.tz;
    if(k === '0'){ FORT_PAN = null; return fitPan(); }
    const vw = wrap.clientWidth, vh = wrap.clientHeight;
    const nz = Math.max(0.5, Math.min(1.7, FORT_PAN.z * (k === '+' ? 1.18 : 0.85)));
    const cx = vw / 2, cy = vh / 2;
    FORT_PAN.x = cx - (cx - FORT_PAN.x) * (nz / FORT_PAN.z);
    FORT_PAN.y = cy - (cy - FORT_PAN.y) * (nz / FORT_PAN.z);
    FORT_PAN.z = nz; applyPan();
  });

  const wu = document.getElementById('wallUp');
  if(wu) wu.onclick = ()=>{
    const l = D.wallLv || 1;
    if(l >= WALL_MAX) return;
    if(!matSpend(wallCost(l))){ toast('材料不够，去家园挖矿砍树或商城买'); return; }
    D.wallLv = l + 1;
    writeSaveData(currentSaveId(), D);
    toast(`城墙强化至 Lv.${l+1}，开局 ${wallHearts(l+1)} 心`);
    PAGES.fort();
  };
  mountLogiTabs('page_fort', 'fort');
};

function itemIc(id, emoji, cls){
  const src = (typeof ART_ITEM!=='undefined') && ART_ITEM[id];
  return src ? `<img class="${cls||'ic16'}" src="${src}" alt="">` : (emoji||'');
}
function renderRes(){


  const st = staminaTick();
  document.getElementById('resbar').innerHTML = `
    <span> Lv.<b>${D.level}</b></span><span>${itemIc('02','💎')}<b>${D.gems}</b> 点券</span><span class="jade-pill"><i class="jadecoin"></i><b>${D.jade||0}</b> 玉币</span><span id="stamPill" style="cursor:pointer">⚡ <b>${st.cur}</b>/${STAMINA_MAX}</span><span>🦸 <b>${D.heroes.length}</b></span>`;
  const pill = document.getElementById('stamPill');
  if(pill) pill.onclick = ()=>showStaminaPanel();
  staminaWatch();
}

/* ---------- 桌宠（芋圆 / 瑞宝） ---------- */
const PETS = {
  yuyuan: {name:'芋圆', desc:'三花猫 · 贪吃', css:'@'},
  ruibao: {name:'瑞宝', desc:'黑猫 · 黏人'},
};
const PET_FEED_COST = 6;       // 喂食消耗木材（点券只用于商城购物/抽卡）
const PET_PAT_COOL = 6000;     // 抚摸冷却 6 秒
function petInit(d){
  if(!d.pet) d.pet = {type:null, full:70, mood:80, love:0, t:Date.now(), lastPat:0};
  const p = d.pet;
  if(typeof p.full!=='number') p.full = 70;
  if(typeof p.mood!=='number') p.mood = 80;
  if(typeof p.love!=='number') p.love = 0;
  if(typeof p.t!=='number') p.t = Date.now();
  if(typeof p.lastPat!=='number') p.lastPat = 0;
  return p;
}
function petTick(d){
  const p = petInit(d);
  const now = Date.now();
  const hrs = Math.max(0, (now - p.t) / 3600000);
  if(hrs > 0){
    p.full = Math.max(0, p.full - hrs * 3.2);
    let moodDrop = hrs * 2.6;
    if(p.full < 20) moodDrop += hrs * 2.4;      // 饿着心情掉得快
    p.mood = Math.max(0, p.mood - moodDrop);
    p.t = now;
  }
  return p;
}
function petMood(p){
  if(p.full < 20) return '饿得直叫，快喂点东西～';
  if(p.mood < 30) return '有点不高兴，摸摸它吧';
  if(p.love >= 80) return '已经很黏你了，蹭你裤脚';
  if(p.mood >= 75) return '蹲在你门口晒太阳';
  return '趴着看你答题';
}
function petBar(v, cls){
  const w = Math.round(Math.max(0, Math.min(100, v)));
  return `<div class="petbar ${cls||''}"><i style="width:${w}%"></i><em>${w}</em></div>`;
}
function petCardHtml(){
  const p = petTick(D);
  if(!p.type){
    return `<div class="petcard pick">
      <div class="pk-title">🏠 选一只当你的桌宠</div>
      <div class="pk-row">
        ${Object.entries(PETS).map(([k,v])=>`<button class="pk" data-pet-pick="${k}">
          <img src="${ART_PET[k]}" alt="${v.name}"><b>${v.name}</b><small>${v.desc}</small></button>`).join('')}
      </div>
      <div class="pk-hint">选好会蹲在首页陪你，随时能换</div>
    </div>`;
  }
  return '';   // 已领养：改成右下角浮动小猫头（见 petFloatRender）
}
function bindPet(){
  const pg = document.getElementById('page_home');
  pg.querySelectorAll('[data-pet-pick]').forEach(b=>b.onclick=()=>{
    petInit(D); D.pet.type = b.dataset.petPick; D.pet.t = Date.now();
    writeSaveData(currentSaveId(), D); toast(`领养了 ${PETS[b.dataset.petPick].name}`);
    PAGES.home();
  });
}
function petFly(txt){
  const host = document.querySelector('#petFloat .pf-wrap') || document.querySelector('#page_home .petcard');
  if(!host) return;
  const s = document.createElement('span');
  s.className = 'petfly'; s.textContent = txt;
  s.style.left = (18 + Math.random()*22) + '%';
  host.appendChild(s);
  setTimeout(()=>s.remove(), 1100);
}

/* 右下角 Q 宠式小猫头 */
function petFloatRender(){
  const box = document.getElementById('petFloat');
  if(!box || !D) return;
  const p = petInit(D);
  const act = document.querySelector('.page.active');
  const pid = act ? act.id : '';
  if(!p.type || pid==='page_battle' || pid==='page_saves'){ box.className=''; box.innerHTML=''; return; }
  const meta = PETS[p.type] || PETS.yuyuan;
  const wasOpen = box.classList.contains('open');
  box.className = 'on' + (wasOpen?' open':'');
  box.innerHTML = `
    <div class="pf-wrap">
      <div class="pf-ava" data-pet-head="1"><img class="pf-head" id="petImg" data-p="${p.type}" src="${ART_PET[p.type]}" alt="${meta.name}"></div>
      <div class="pf-bars" data-pet-head="1">
        <div class="pf-bar full"><i style="width:${Math.round(p.full)}%"></i></div>
        <div class="pf-bar mood"><i style="width:${Math.round(p.mood)}%"></i></div>
      </div>
      <div class="pf-pop">
        <div class="pf-row1"><b>${meta.name}</b><span>亲密 ${Math.round(p.love)}</span></div>
        <div class="pf-hint">${petMood(p)}</div>
        <div class="pf-nums"><span>🍚 吃饱 ${Math.round(p.full)}</span><span>💗 心情 ${Math.round(p.mood)}</span></div>
        <div class="pf-btns">
          <button class="pfb" data-pet-feed="1">喂食 ${matHave('feed')>0?itemIc('18','🥣')+'×1':itemIc('03','🪵')+'×'+PET_FEED_COST}</button>
          <button class="pfb ghost" data-pet-pat="1">摸摸</button>
          <button class="pfb ghost" data-pet-switch="${p.type==='yuyuan'?'ruibao':'yuyuan'}">换一只</button>
          ${isMinorMode()?`<button class="pfb ghost" data-pet-ask="1">提问</button>`:''}
        </div>
      </div>
    </div>`;
  box.onmouseenter = ()=>{ if(box.classList.contains('dock-l')||box.classList.contains('dock-r')) box.classList.add('peek'); };
  box.onmouseleave = ()=>{ box.classList.remove('peek'); };
  petApplyPos();
}

/* ---- 悬浮位置 / 长按拖动 / 靠边收起 ---- */
const PET_POS_KEY='pet_float_pos';
function petGetPos(){
  let v=null; try{ v=JSON.parse(localStorage.getItem(PET_POS_KEY)||'null'); }catch(e){}
  if(!v || typeof v.x!=='number') v={x:Math.max(10,innerWidth-124), y:Math.max(120,innerHeight-200), dock:''};
  return v;
}
function petSetPos(v){ try{ localStorage.setItem(PET_POS_KEY, JSON.stringify(v)); }catch(e){} }
function petApplyPos(){
  const box=document.getElementById('petFloat'); if(!box) return;
  const v=petGetPos();
  box.classList.remove('dock-l','dock-r');
  if(v.dock==='l') box.classList.add('dock-l');
  if(v.dock==='r') box.classList.add('dock-r');
  const w=box.offsetWidth||96, h=box.offsetHeight||132;
  let x=Math.min(Math.max(v.x,-w*0.30), innerWidth-w*0.55);
  if(v.dock==='l') x=0;
  if(v.dock==='r') x=innerWidth-w;
  const y=Math.min(Math.max(v.y,58), Math.max(58,innerHeight-h-8));
  box.style.left=Math.round(x)+'px';
  box.style.top=Math.round(y)+'px';
}
function petFixPop(){
  const box=document.getElementById('petFloat'); if(!box) return;
  const pop=box.querySelector('.pf-pop'); if(!pop) return;
  pop.style.marginLeft='0px'; pop.style.left='0px';
  pop.style.marginTop=''; pop.style.bottom=''; pop.style.top='';
  const br=box.getBoundingClientRect();
  const r=pop.getBoundingClientRect();
  let targetX;
  if(br.left < innerWidth*0.42) targetX = br.right + 8;            // 猫头在左：面板挂右边
  else targetX = br.left - 8 - r.width;                             // 猫头在右：面板挂左边
  targetX = Math.min(Math.max(targetX, 8), innerWidth - r.width - 8);
  pop.style.left = Math.round(targetX - r.left) + 'px';
  if(r.top < 8){ pop.style.bottom='auto'; pop.style.top='calc(100% + 10px)'; }
  else { pop.style.top='auto'; pop.style.bottom='calc(100% + 10px)'; }
}
let petPress=null;
document.addEventListener('pointerdown', e=>{
  const head = (e.target && e.target.closest) ? e.target.closest('[data-pet-head]') : null;
  if(!head) return;
  const box=document.getElementById('petFloat'); if(!box) return;
  const r=box.getBoundingClientRect();
  petPress={id:e.pointerId, sx:e.clientX, sy:e.clientY, ox:r.left, oy:r.top, box, active:false, moved:false};
  petPress.timer=setTimeout(()=>{
    if(!petPress) return;
    petPress.active=true;
    box.classList.add('dragging');
    box.classList.remove('open');
    if(navigator.vibrate) try{ navigator.vibrate(8); }catch(_){}
  }, 200);
}, {passive:true});
document.addEventListener('pointermove', e=>{
  if(!petPress || e.pointerId!==petPress.id) return;
  const dx=e.clientX-petPress.sx, dy=e.clientY-petPress.sy;
  if(!petPress.active){
    if(Math.hypot(dx,dy)>10){ clearTimeout(petPress.timer); petPress=null; }
    return;
  }
  if(e.cancelable) e.preventDefault();
  petPress.moved=true;
  window.__petClickBlock=Date.now()+600;
  const box=petPress.box;
  box.style.left=Math.round(petPress.ox+dx)+'px';
  box.style.top=Math.round(petPress.oy+dy)+'px';
}, {passive:false});
function petDrop(){
  if(!petPress) return;
  const pr=petPress; petPress=null; clearTimeout(pr.timer);
  const box=pr.box; if(!box) return;
  box.classList.remove('dragging');
  if(!pr.active) return;
  const w=box.offsetWidth||96, h=box.offsetHeight||132;
  const x=parseFloat(box.style.left)||0, y=parseFloat(box.style.top)||0;
  const cx=x+w/2;
  let dock='', nx=x;
  if(cx < innerWidth*0.18){ dock='l'; nx=0; }
  else if(cx > innerWidth*0.82){ dock='r'; nx=innerWidth-w; }
  const ny=Math.min(Math.max(y,58), Math.max(58,innerHeight-h-8));
  box.style.left=Math.round(nx)+'px';
  box.style.top=Math.round(ny)+'px';
  box.classList.remove('dock-l','dock-r');
  if(dock==='l') box.classList.add('dock-l');
  if(dock==='r') box.classList.add('dock-r');
  petSetPos({x:nx, y:ny, dock});
  window.__petClickBlock=Date.now()+450;
}
document.addEventListener('pointerup', petDrop);
document.addEventListener('pointercancel', petDrop);

window.addEventListener('resize', ()=>{ petApplyPos(); });

function petDoFeed(){
  const p = petTick(D);
  const hasFeed = matHave('feed') > 0;
  if(!hasFeed && matHave('wood') < PET_FEED_COST){ toast('食粮和木材都不够，去家园收点庄稼'); return; }
  if(p.full >= 99){ toast('它已经很饱了，晚点再喂'); return; }
  if(hasFeed){
    matSpend({feed:1});
    p.full = Math.min(100, p.full + 32);
    p.mood = Math.min(100, p.mood + 8);
  } else {
    matAdd('wood', -PET_FEED_COST);
    p.full = Math.min(100, p.full + 24);
    p.mood = Math.min(100, p.mood + 6);
  }
  p.love = Math.min(100, p.love + 2);
  homeRun('feed');
  writeSaveData(currentSaveId(), D); renderRes(); petFloatRender();
  refreshFarmIfActive();
  toast(`${PETS[p.type].name} 吃得很香`);
  petFly('🍖');
}
function petDoPat(){
  const p = petTick(D);
  const now = Date.now();
  if(now - (p.lastPat||0) < PET_PAT_COOL){ toast('它还在回味刚才那下～'); petFly('💤'); return; }
  p.lastPat = now;
  p.mood = Math.min(100, p.mood + 5);
  p.love = Math.min(100, p.love + 1.5);
  homeRun('pat');
  writeSaveData(currentSaveId(), D);
  const img = document.getElementById('petImg');
  if(img){ img.classList.add('pat'); setTimeout(()=>img.classList.remove('pat'), 420); }
  petFly(Math.random() < 0.5 ? '❤️' : '✨');
  petFloatRender(); refreshFarmIfActive();
}
/* 未成年模式：桌宠预设问答 */
const PET_QUESTIONS = [
  {q:'怎么买皮肤？', a:'去「王城商城」，选皮肤分类，看中哪套用点券买下；买到后回到英雄详情页的「英雄衣橱」换上就好啦。', go:['商城','shop']},
  {q:'怎么抽新英雄？', a:'去「王城商城」的抽卡池，用点券单抽或十连；另外每打通一层新关卡，也会随机送你一张英雄卡。', go:['商城','shop']},
  {q:'怎么看我有多少碎片？', a:'打开任意一位英雄的详情页，上面就能看到这位英雄的碎片数量；碎片攒够了可以用来升级他的技能。', go:['英雄','heroes']},
  {q:'怎么打开背包？', a:'回到首页，点「背包」按钮，里面能看到你拥有的道具、材料和经验卷轴。', go:['背包','bag']},
  {q:'怎么升级英雄？', a:'进英雄详情页，用经验卷轴点「升级」，每到一定等级要突破一次；多余的能力点，在「能力加点」里想加哪项就加哪项。', go:['英雄','heroes']},
  {q:'战斗里我要做什么？', a:'守住城主要靠答题：答对一题，全场机关火力全开、一起打敌人；不答题或者答错，机关就会熄火，很快就守不住啦。', go:null},
  {q:'材料不够了怎么办？', a:'打通新关卡、做错题整理和日常任务都能拿到材料；实在不够，也可以去商城用点券买万象宝石。', go:['商城','shop']},
  {q:'怎么给英雄换外观？', a:'先去商城买到皮肤，再打开这位英雄的详情页，在「英雄衣橱」里点想穿的那套就行，换好立绘和战斗里都会跟着变。', go:['英雄','heroes']}
];
function petAskModal(){
  const p = petInit(D);
  const meta = PETS[p.type] || PETS.yuyuan;
  const rows = PET_QUESTIONS.map((it,i)=>`<button class="btn secondary" style="width:100%;margin-top:8px;text-align:left" data-paq="${i}">💬 ${it.q}</button>`).join('');
  modal(`<h2>🙋 问问 ${meta.name}</h2>
    <div class="card mt8 small">选一个你想知道的问题，我告诉你怎么做～</div>
    <div>${rows}</div>
    <div id="paqAns" class="mt8"></div>
    <button class="btn mt16" style="width:100%" onclick="closeModal()">关闭</button>`);
  document.querySelectorAll('[data-paq]').forEach(b=>b.onclick=()=>{
    const it=PET_QUESTIONS[+b.dataset.paq];
    const box=document.getElementById('paqAns');
    if(!box) return;
    box.innerHTML=`<div class="card mt8" style="border-left:3px solid #7fb6e8"><p class="small">${it.a}</p>${it.go?`<button class="btn orange mt8" data-paqgo="${it.go[1]}" style="width:100%">去${it.go[0]}</button>`:''}</div>`;
    box.querySelectorAll('[data-paqgo]').forEach(g=>g.onclick=()=>{ closeModal(); go(g.dataset.paqgo); });
  });
}
document.addEventListener('click', e=>{
  const t = e.target; if(!t || !t.closest) return;
  const box = document.getElementById('petFloat');
  const feed = t.closest('[data-pet-feed]'), pat = t.closest('[data-pet-pat]'), sw = t.closest('[data-pet-switch]'), ask = t.closest('[data-pet-ask]');
  if(feed){ e.preventDefault(); petDoFeed(); return; }
  if(pat){ e.preventDefault(); petDoPat(); return; }
  if(ask){ e.preventDefault(); petAskModal(); return; }
  if(sw){
    e.preventDefault();
    petInit(D); D.pet.type = sw.dataset.petSwitch; D.pet.t = Date.now();
    writeSaveData(currentSaveId(), D); toast(`换成了 ${PETS[sw.dataset.petSwitch].name}`);
    petFloatRender(); if(PAGES.home) PAGES.home();
    return;
  }
  if(t.closest('[data-pet-head]')){
    if(Date.now() < (window.__petClickBlock||0)) return;
    if(!box) return;
    if(box.classList.contains('dock-l') || box.classList.contains('dock-r')){
      const v=petGetPos(); v.dock=''; petSetPos(v);
      box.classList.remove('dock-l','dock-r');
      box.classList.add('open');
      petFixPop();
      return;
    }
    box.classList.toggle('open');
    if(box.classList.contains('open')) petFixPop();
    return;
  }
  if(box && box.classList.contains('open') && !t.closest('.pf-pop')) box.classList.remove('open');
});

/* ---------- 页面：首页 ---------- */
/* 首页左中立绘：取当前出战编队首位已拥有的英雄（优先宽版立绘） */
function homeHeroArt(){
  try{
    const ids = Array.isArray(D.team) ? D.team : [];
    const id = ids.find(x=>HERO_MAP[x] && (D.heroes||[]).includes(x));
    if(id && HERO_MAP[id]){
      const h = HERO_MAP[id];
      const src = heroArtSrc(h) || heroThumbSrc(h) || (ART_UI.heroWide && ART_UI.heroWide[id]) || '';
      if(src) return {src, name:h.name||''};
    }
  }catch(e){}
  return null;
}
PAGES.home = function(){
  try{ settlePickRepair(); }catch(e){}
  try{ classHeroPatch(); }catch(e){}
  renderTop('边境守城', false);
  document.getElementById('topbar').classList.add('home-topbar');
  const pg = document.getElementById('page_home');
  if(!pg) return;
  pg.style.backgroundImage = `url(${ART_UI.home})`;
  pg.style.backgroundSize = 'cover';
  pg.style.backgroundPosition = 'center top';
  const num = (D.classNo ? String(D.classNo) : ((currentSaveId()||'').replace(/\D/g,'').slice(-4) || '0000'));
  const gotT = Object.keys(D.treasures||{}).length;
  const unWrong = (Array.isArray(D.wrongBook)?D.wrongBook:[]).filter(x=>!x.mastered).length;
  const tiles = [
    ['logi','🧰','后勤整备', (()=>{ try{ const t=teamsInit(); const n=(t[D.teamMain||0].team||[]).length; return `编队 ${n} 人 · 城墙 Lv.${D.wallLv||1} · 背包道具`; }catch(e){ return '编队 · 防御工事 · 背包'; } })(),'purple'],
    ['quests','📋','任务与邮件', (()=>{ const n=(typeof taskTotalClaimable==='function'?taskTotalClaimable():0)+(typeof mailPending==='function'?mailPending():0); return n? `有 ${n} 份奖励可领` : '新手任务 · 每日 · 活动 · 班级邮件'; })(),'purple'],
    ['checkin','🎁','每日签到', checkinTileSub(), 'orange'],
    ['hs','🌾','家园', (()=>{ try{ const n=hsReadyCount(); return `🪙 ${hsCoin()} · ${n? n+' 块地可摘':'可在长'}`; }catch(e){ return '开新田 · 耕种 · 牧场'; } })(),'green'],
    ['shop','🛒','王城商城',`啤酒 ${matHave('beer')} · 红酒 ${matHave('wine')}`,'orange'],
    ['codex','🗂️','图鉴收藏',`英雄 ${D.heroes.length} · 宝物 ${gotT} · 区域 ${MAPS.length}`,'blue'],
    ['wrong','📕','错题整理', unWrong? `待复习 ${unWrong} 题 · 听讲解换素材` : '答错自动收录 · 听讲解','green'],
    ['tier','📖','攻略排行','英雄强度榜 · 强队排行榜','gold','wide'],
  ];
  const mainTiles = tiles.filter(t=>t[0]!=='quests');
  const hha = homeHeroArt();
  pg.innerHTML = `
  <div class="home-heroart" aria-hidden="true">${hha?`<img class="hha-img" src="${hha.src}" alt="${hha.name}">`:''}</div>
  <div class="home-shell">
    <div class="home-user">
      <div class="acct-ava">${avatarHTML(46)}</div>
      <div class="hu-meta">
        <div class="acct-name">${D.name}<span class="${accLocked()?'sv-lock':'sv-warn'}">${accLocked()?'🔒 已上锁':'⚠️ 未设密码'}</span></div>
        <div class="acct-sub">Lv.${D.level} · 最高第 ${D.highestLayer} 层</div>
      </div>
      <button class="acct-go" data-go="account">›</button>
    </div>
    <div class="home-body">
    <nav class="home-sys">
      <button class="sys-btn" data-go="quests"><span class="sb-ic">📋</span><span class="sb-nm">任务</span></button>
      <button class="sys-btn" data-go="peers"><span class="sb-ic">👥</span><span class="sb-nm tsub">好友</span></button>
      <button class="sys-btn" data-go="account"><span class="sb-ic">⚙️</span><span class="sb-nm">设置</span></button>
      <button class="sys-btn" data-go="cloud"><span class="sb-ic">☁️</span><span class="sb-nm">云存</span></button>
      <button class="sys-btn" data-go="guide"><span class="sb-ic">❓</span><span class="sb-nm">引导</span></button>
    </nav>
    <div class="home-main">
      <button class="tile green main wide" data-go="modes">
        <span class="tico">⚔️</span>
        <span class="twide"><span class="tname">开始守城</span><span class="tsub">推层守城 · 轻松学 · 错题复习 · 最高第 ${D.highestLayer} 层</span></span>
        <span class="tarrow">›</span>
      </button>
      ${petCardHtml()}
      <div class="home-grid">
        ${mainTiles.map(([k,ic,nm,sub,c,wide])=>`<button class="tile ${c}${wide?' wide':''}" data-go="${k}">
          <span class="tico">${ic}</span><span class="tname">${nm}</span><span class="tsub">${sub}</span></button>`).join('')}
      </div>
    </div>
  </div>
</div>`;
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{ if(b.dataset.go==='checkin'){ openCheckin(); return; } go(b.dataset.go); });
  bindPet();
  petFloatRender();
  try{ if(typeof peersBadge==='function') peersBadge(); }catch(e){}
  if(!D.guideSeen){
    clearTimeout(window.__gT);
    window.__gT = setTimeout(()=>{
      const ph = document.getElementById('page_home');
      if(!window.__guideHold && !document.getElementById('guideLayer') && ph && ph.classList.contains('active')) showGuide();
    }, 900);
  }
};


/* ---------- 新手引导 ---------- */
const GUIDE_STEPS = [
  {sel:'[data-go="setup"]', icon:'⚔️', title:'① 开始闯关', text:'点这里，选科目、选英雄就能开打。<b>答对题，塔就打得更猛</b>；答错会熄火一阵。'},
  {sel:'[data-go="shop"]', icon:'🎁', title:'② 抽新英雄', text:'通关答题能赚点券，在这里用<b>啤酒</b>抽英雄。先打两关，攒够了再来抽。'},
  {sel:'[data-go="codex"]', icon:'🛡️', title:'③ 把英雄练强', text:'点进英雄图鉴，能给英雄升级、升技能。打不过关，就回来练一练。'}
];
let GUIDE_I = 0;
function closeGuide(mark){
  const g = document.getElementById('guideLayer');
  if(g) g.remove();
  if(mark && D){ D.guideSeen = true; try{ writeSaveData(currentSaveId(), D); }catch(e){} }
}
function guideBlockUpdate(){
  const g = document.getElementById('guideLayer'); if(!g) return;
  const blk = g.querySelector('#gBlk'); if(!blk || blk.children.length<4) return;
  const [t,b,l,r] = blk.children;
  const st = GUIDE_STEPS[GUIDE_I];
  const el = st && st.sel ? document.querySelector(st.sel) : null;
  const rc = el ? el.getBoundingClientRect() : null;
  const W = window.innerWidth, H = window.innerHeight;
  let x=0,y=0,w=0,h=0;
  if(rc && rc.width && rc.height){ x = rc.left-6; y = rc.top-6; w = rc.width+12; h = rc.height+12; }
  x = Math.max(0, Math.min(W, x)); y = Math.max(0, Math.min(H, y));
  w = Math.max(0, Math.min(W-x, w)); h = Math.max(0, Math.min(H-y, h));
  t.style.cssText = `left:0;top:0;width:${W}px;height:${y}px`;
  b.style.cssText = `left:0;top:${y+h}px;width:${W}px;height:${Math.max(0,H-y-h)}px`;
  l.style.cssText = `left:0;top:${y}px;width:${x}px;height:${h}px`;
  r.style.cssText = `left:${x+w}px;top:${y}px;width:${Math.max(0,W-x-w)}px;height:${h}px`;
}
function guideSpotPos(){
  const g = document.getElementById('guideLayer'); if(!g) return;
  const st = GUIDE_STEPS[GUIDE_I], spot = g.querySelector('#guideSpot'), card = g.querySelector('#guideCard');
  const hole = g.querySelector('#gHole');
  if(!st || !spot || !card) return;
  const el = st.sel ? document.querySelector(st.sel) : null;
  const r = el ? el.getBoundingClientRect() : null;
  if(!r || !r.width || !r.height){
    spot.style.display='none';
    if(hole){ hole.setAttribute('width',0); hole.setAttribute('height',0); }
    guideBlockUpdate();
    return;
  }
  spot.style.display='block';
  spot.style.left = (r.left-6)+'px'; spot.style.top = (r.top-6)+'px';
  spot.style.width = (r.width+12)+'px'; spot.style.height = (r.height+12)+'px';
  if(hole){
    hole.setAttribute('x', Math.max(0,r.left-6)); hole.setAttribute('y', Math.max(0,r.top-6));
    hole.setAttribute('width', r.width+12); hole.setAttribute('height', r.height+12);
  }
  guideBlockUpdate();
}
function guidePaint(){
  const g = document.getElementById('guideLayer'); if(!g) return;
  const st = GUIDE_STEPS[GUIDE_I], card = g.querySelector('#guideCard'); if(!st||!card) return;
  const el = st.sel ? document.querySelector(st.sel) : null;
  if(el && el.scrollIntoView) el.scrollIntoView({block:'center', behavior:'smooth'});
  card.innerHTML = `<h3>${st.title}</h3><p>${st.text}</p>
    <div class="gfoot"><span class="gcount">${GUIDE_I+1} / ${GUIDE_STEPS.length}</span>
      <button class="gbtn ghost" id="gSkip">跳过</button>
      ${GUIDE_I>0?'<button class="gbtn ghost" id="gPrev">上一步</button>':''}
      <button class="gbtn" id="gNext">${GUIDE_I===GUIDE_STEPS.length-1?'去开始守城':'下一步'}</button></div>`;
  setTimeout(()=>{
    if(!document.getElementById('guideLayer')) return;
    guideSpotPos();
    if(!el){ card.style.top='auto'; card.style.bottom='20px'; return; }
    const r = el.getBoundingClientRect(), cardH = card.offsetHeight||200;
    if(r.top > window.innerHeight*0.34 && r.bottom + cardH + 26 > window.innerHeight){ card.style.top='auto'; card.style.bottom='20px'; }
    else if(r.bottom + cardH + 26 < window.innerHeight){ card.style.top=(r.bottom+14)+'px'; card.style.bottom='auto'; }
    else { card.style.top='auto'; card.style.bottom='20px'; }
  }, 340);
  guideSpotPos();
}
function showGuide(){
  closeGuide(false);
  GUIDE_I = 0;
  const g = document.createElement('div');
  g.id='guideLayer';
  g.innerHTML = `<svg id="gmask" style="position:fixed;inset:0;width:100%;height:100%;z-index:9601;pointer-events:none">
      <defs><mask id="gmk" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <rect x="0" y="0" width="100%" height="100%" fill="#fff"/>
        <rect id="gHole" x="0" y="0" width="0" height="0" rx="16" fill="#000"/>
      </mask></defs>
      <rect x="0" y="0" width="100%" height="100%" fill="rgba(24,18,8,.58)" mask="url(#gmk)"/>
    </svg><div id="gBlk"><i></i><i></i><i></i><i></i></div><div id="guideSpot"></div><div id="guideCard"></div>`;
  setTimeout(guideBlockUpdate, 0);
  document.body.appendChild(g);
  g.addEventListener('click', e=>{
    const id = e.target && e.target.id;
    if(id==='gSkip'){ closeGuide(true); return; }
    if(id==='gPrev'){ GUIDE_I = Math.max(0, GUIDE_I-1); guidePaint(); }
    else if(id==='gNext'){
      if(GUIDE_I >= GUIDE_STEPS.length-1){ closeGuide(true); go('setup'); return; }
      GUIDE_I++; guidePaint();
    }
  }, true);
  window.addEventListener('scroll', ()=>{ if(document.getElementById('guideLayer')) guideSpotPos(); }, {passive:true});
  window.addEventListener('resize', ()=>{ if(document.getElementById('guideLayer')) guideSpotPos(); });
  window.addEventListener('orientationchange', ()=>{ setTimeout(()=>{ if(document.getElementById('guideLayer')) guideSpotPos(); }, 260); });
  guidePaint();
}

/* ---------- 页面：图鉴收藏（四本图鉴合一处） ---------- */
const CODEX_TABS = [['heroes','🦸','英雄'],['treasure','💎','宝物'],['maps','🗺️','区域'],['hard','🔥','高难'],['bestiary','👹','敌人'],['collection','🏅','收藏馆']];
function codexTabs(active){
  return `<div class="cxtabs">
    ${CODEX_TABS.map(([k,ic,nm])=>`<button class="cxtab ${k===active?'on':''}" data-cx="${k}">${ic} ${nm}</button>`).join('')}
    <button class="cxtab" data-cx="codex">🗂️ 总览</button>
  </div>`;
}
document.addEventListener('click', e=>{
  const b = e.target && e.target.closest ? e.target.closest('[data-cx]') : null;
  if(b) go(b.dataset.cx);
});
PAGES.codex = function(){
  renderTop('图鉴收藏', true);
  const h = D.heroes.length, t = Object.keys(D.treasures||{}).length;
  const en = allEnemies().length;
  const ov = collOverall();
  const rows = [
    ['heroes','🦸','英雄图鉴',`${h} / ${HEROES.length}`,`UR ${HEROES.filter(x=>RARITY_OF(x)==='UR').length} 位 · SSR ${HEROES.filter(x=>RARITY_OF(x)==='SSR').length} 位 · 点击查看立绘`,'blue'],
    ['treasure','💎','宝物收藏',`${t} / ${TREASURES.length}`,'守城掉落 · 图鉴与数量','pink'],
    ['maps','🗺️','区域图鉴',`${collMap().got} / ${MAPS.length}`,'多起点 · 唯一城门 · 场地 Buff','green'],
    ['hard','🔥','高难图鉴',`${Object.keys(D.hardCleared||{}).length} / ${MAPS.length}`,'每关一套限制 · 首通点券 +80 与自选碎片','orange'],
    ['bestiary','👹','敌人图鉴',`${collEnemy().got} / ${en}`,'首次击败入册 · 数值 · 特性','purple'],
    ['collection','🏅','收藏馆',`${Math.round(ov.pct*100)}%`,`总收集度 · 纪念章 ${ov.seals.got}/${ov.seals.all} 枚`,'gold'],
  ];
  document.getElementById('page_codex').innerHTML = `
  <div class="card small">英雄、宝物、区域、高难、敌人五本图鉴加上收藏馆，都收在这一处，进入后顶部可随时切换。</div>
  <div class="tilegrid">
    ${rows.map(([k,ic,nm,cnt,sub,c])=>`<button class="tile ${c}" data-cx="${k}">
      <span class="tico">${ic}</span><span class="tname">${nm}</span>
      <span class="tsub">${cnt}</span><span class="tsub">${sub}</span></button>`).join('')}
  </div>`;
};

/* ---------- 页面：收藏馆（收集度 + 纪念章陈列柜） ---------- */
const SEAL_ART = {first_win:"@@A731@@",layer5:"@@A737@@",layer10:"@@A734@@",layer15:"@@A735@@",layer20:"@@A736@@",endless10:"@@A728@@",endless30:"@@A729@@",elite50:"@@A727@@",boss10:"@@A724@@",kill500:"@@A733@@",codex_half:"@@A726@@",codex_all:"@@A725@@",tre10:"@@A742@@",tre_all:"@@A743@@",hard1:"@@A732@@",tower4:"@@A741@@",farm20:"@@A730@@",ur1:"@@A744@@",rogue10:"@@A739@@",rogue40:"@@A740@@",map_all:"@@A738@@"};
const COLL_SEALS = [
  {id:'first_win', nm:'初战告捷', ic:'🏳️', ds:'第一次守城成功', ok:()=>((D.stat&&D.stat.battle)||0)>=1},
  {id:'layer5', nm:'打通 5 层', ic:'🗼', ds:'推进到第 6 层', ok:()=>(D.highestLayer||1)>=6},
  {id:'layer10', nm:'打通 10 层', ic:'🏯', ds:'推进到第 11 层', ok:()=>(D.highestLayer||1)>=11},
  {id:'layer15', nm:'打通 15 层', ic:'🏰', ds:'推进到第 16 层', ok:()=>(D.highestLayer||1)>=16},
  {id:'layer20', nm:'打通 20 层', ic:'👑', ds:'推进到第 21 层', ok:()=>(D.highestLayer||1)>=21},
  {id:'endless10', nm:'边境 10 层', ic:'🌌', ds:'边境之外打到第 10 层', ok:()=>(D.endlessBest||0)>=MAPS.length+10},
  {id:'endless30', nm:'边境 30 层', ic:'🌠', ds:'边境之外打到第 30 层', ok:()=>(D.endlessBest||0)>=MAPS.length+30},
  {id:'elite50', nm:'精英猎手', ic:'🗡', ds:'击败 50 只精英', ok:()=>((D.killStat&&D.killStat.elite)||0)>=50},
  {id:'boss10', nm:'BOSS 终结者', ic:'☠️', ds:'击败 10 只 BOSS', ok:()=>((D.killStat&&D.killStat.boss)||0)>=10},
  {id:'kill500', nm:'打满 500 只', ic:'⚔️', ds:'累计击杀 500 只敌人', ok:()=>collKillTotal()>=500},
  {id:'codex_half', nm:'图鉴收一半', ic:'📖', ds:'敌人图鉴收集 50%', ok:()=>collEnemy().pct>=0.5},
  {id:'codex_all', nm:'敌人全收齐', ic:'🔮', ds:'敌人图鉴全部收齐', ok:()=>collEnemy().got>=collEnemy().all},
  {id:'tre10', nm:'寻宝人', ic:'💎', ds:'收集 10 种宝物', ok:()=>Object.keys(D.treasures||{}).length>=10},
  {id:'tre_all', nm:'大收藏家', ic:'🏆', ds:'宝物图鉴全部收齐', ok:()=>Object.keys(D.treasures||{}).length>=(TREASURES.length||21)},
  {id:'hard1', nm:'迎难而上', ic:'🔥', ds:'首次通关高难模式', ok:()=>Object.keys(D.hardCleared||{}).length>=1},
  {id:'tower4', nm:'四式机关', ic:'⚙️', ds:'速射塔 / 群攻塔 / 减速塔 / 阻拦塔都造过', ok:()=>['arrow','cannon','rune','hero'].every(k=>((D.stat&&D.stat['build_'+k])||0)>=1)},
  {id:'farm20', nm:'勤恳农夫', ic:'🧺', ds:'家园累计收获 20 次', ok:()=>collFarmTotal()>=20},
  {id:'ur1', nm:'第一只 UR', ic:'✨', ds:'拥有一位 UR 英雄', ok:()=>(D.heroes||[]).some(id=>{const h=HERO_MAP[id];return h&&RARITY_OF(h)==='UR';})},
  {id:'rogue10', nm:'乱斗旅人', ic:'🎲', ds:'乱斗模式打到第 10 层', ok:()=>(D.rogueBest||0)>=10},
  {id:'rogue40', nm:'乱斗狂人', ic:'🎯', ds:'乱斗模式通关 40 层', ok:()=>(D.rogueBest||0)>=40},
  {id:'map_all', nm:'走遍边境', ic:'🗺️', ds:'所有区域都通关过', ok:()=>collMap().got>=collMap().all},
];
function collKillTotal(){
  const k = D.killStat || {};
  return (k.normal||0) + (k.elite||0) + (k.boss||0);
}
function collEnemy(){
  const all = (typeof allEnemies==='function'?allEnemies():[]);
  const ids = new Set(all.map(e=>e.id));
  const got = Object.keys(D.codexKill||{}).filter(id=>ids.has(id)).length;
  return {got, all: all.length, pct: all.length? got/all.length : 0};
}
function collMap(){
  const cm = D.codexMap||{};
  const got = MAPS.filter(m=>(cm[m.id]||{}).n>0).length;
  const hard = MAPS.filter(m=>(cm[m.id]||{}).hard).length;
  return {got, all: MAPS.length, hard, pct: MAPS.length? got/MAPS.length : 0};
}
function collFarmTotal(){
  const cf = D.codexFarm||{};
  return Object.keys(cf).reduce((a,k)=>a+(cf[k]||0),0);
}
function collFarm(){
  const cf = D.codexFarm||{};
  const crops = Object.keys(typeof HS_CROPS!=='undefined'?HS_CROPS:{});
  const animals = Object.keys(typeof HS_ANIMALS!=='undefined'?HS_ANIMALS:{});
  const gotC = crops.filter(k=>(cf[k]||0)>0).length;
  const gotA = animals.filter(k=>(cf['pen_'+k]||0)>0).length;
  return {got:gotC+gotA, all:crops.length+animals.length, gotC, gotA, crops:crops.length, animals:animals.length};
}
function awardSeals(){
  let added = [];
  D.seals = D.seals || {};
  COLL_SEALS.forEach(s=>{
    if(D.seals[s.id]) return;
    let ok = false; try{ ok = !!s.ok(); }catch(e){ ok = false; }
    if(ok){ D.seals[s.id] = Date.now(); added.push(s); }
  });
  if(added.length){ try{ writeSaveData(currentSaveId(), D); }catch(e){} }
  return added;
}
function collOverall(){
  const en = collEnemy(), mp = collMap(), fm = collFarm();
  const heroes = {got:(D.heroes||[]).length, all:HEROES.length};
  const tre = {got:Object.keys(D.treasures||{}).length, all:TREASURES.length};
  const seals = {got:Object.keys(D.seals||{}).length, all:COLL_SEALS.length};
  const parts = [en, mp, fm, heroes, tre, seals];
  const got = parts.reduce((a,x)=>a+x.got,0), all = parts.reduce((a,x)=>a+x.all,0);
  return {got, all, pct: all? got/all : 0, en, mp, fm, heroes, tre, seals};
}
PAGES.collection = function(){
  renderTop('收藏馆', true);
  const newly = awardSeals();
  if(newly.length) setTimeout(()=>toast(`🏅 新纪念章：${newly.map(s=>s.nm).join('、')}`), 400);
  const o = collOverall();
  const bar = (label, ic, got, all, sub) => {
    const pct = all? Math.round(got/all*100) : 0;
    return `<div class="card mt8">
      <div class="row" style="align-items:center">
        <div style="font-size:22px;width:30px;text-align:center">${ic}</div>
        <div style="flex:1;min-width:0">
          <div class="row" style="align-items:baseline"><b style="font-size:13.5px">${label}</b>
            <span class="small" style="margin-left:auto">${got} / ${all}</span></div>
          <div style="height:7px;border-radius:5px;background:#EFE6D6;margin-top:5px;overflow:hidden">
            <div style="height:100%;width:${pct}%;border-radius:5px;background:linear-gradient(90deg,#ffd06a,#ff9c5a)"></div>
          </div>
          <div class="small" style="margin-top:4px;color:#8b8069">${sub}</div>
        </div>
      </div>
    </div>`;
  };
  const seals = COLL_SEALS.map(s=>{
    const on = !!(D.seals||{})[s.id];
    return `<div class="seal ${on?'on':''}" title="${s.nm}：${s.ds}">
      <div class="seal-ic">${SEAL_ART[s.id]?`<img src="${SEAL_ART[s.id]}" alt="">`:`<span class="seal-em">${(s.nm||'?').slice(0,1)}</span>`}<span class="seal-lk">${on?'':'🔒'}</span></div>
      <div class="seal-nm">${s.nm}</div>
      <div class="seal-ds">${s.ds}</div>
    </div>`;
  }).join('');
  document.getElementById('page_collection').innerHTML = `
  ${codexTabs('collection')}
  <div class="card">
    <div class="row" style="align-items:center">
      <div style="flex:1">
        <div style="font-weight:900;font-size:17px">🏅 总收集度</div>
        <div class="small mt8">图鉴、区域、家园、纪念章都算在内</div>
      </div>
      <div style="font-size:30px;font-weight:900;color:#c07a1e">${Math.round(o.pct*100)}<span style="font-size:15px">%</span></div>
    </div>
    <div style="height:9px;border-radius:6px;background:#EFE6D6;margin-top:9px;overflow:hidden">
      <div style="height:100%;width:${Math.round(o.pct*100)}%;background:linear-gradient(90deg,#8fd38f,#ffd06a,#ff9c5a)"></div>
    </div>
    <div class="small mt8" style="color:#8b8069">已收集 ${o.got} / ${o.all} 项 · 击败敌人、通关区域、收获作物都会自动记录</div>
  </div>
  ${bar('敌人图鉴','👹',o.en.got,o.en.all,`首次击败即入册 · 还差 ${o.en.all-o.en.got} 种`)}
  ${bar('区域通关','🗺️',o.mp.got,o.mp.all,`高难已通关 ${o.mp.hard} 张 · 打过的区域会点亮`)}
  ${bar('英雄收藏','🦸',o.heroes.got,o.heroes.all,`含限定角色 · 图鉴里能看立绘`)}
  ${bar('宝物收藏','💎',o.tre.got,o.tre.all,`守城随机掉落 · 共 ${o.tre.all} 种`)}
  ${bar('家园图鉴','🌾',o.fm.got,o.fm.all,`作物 ${o.fm.gotC}/${o.fm.crops} · 动物 ${o.fm.gotA}/${o.fm.animals}（收获过才算）`)}
  ${bar('纪念章','🏅',o.seals.got,o.seals.all,`达成条件自动点亮，会进陈列柜`)}
  <div class="secttitle mt12">🏛 纪念章陈列柜</div>
  <div class="sealwall">${seals}</div>
  <div class="card mt8 small" style="color:#8b8069">陈列柜纯展示，不给属性加成；灰章下面写的就是要达成什么，边玩边把柜子填满吧。</div>`;
  const act = document.querySelector('#page_collection .cxtab.on');
  if(act && act.scrollIntoView) try{ act.scrollIntoView({block:'nearest',inline:'center'}); }catch(e){}
};

/* ---------- 页面：出题设定 ---------- */
PAGES.setup = function(){
  renderTop('出题设定', true);
  const q = D.question;
  const grades = [[4,'四年级'],[5,'五年级'],[6,'六年级']];
  const subjects = [['math','数学'],['chinese','语文'],['english','英语']];
  const EDITION_NAME = {math:'北师大版 2024', chinese:'统编版 2024', english:'人教 PEP 2024'};
  if(q.subject==='math') q.edition='北师大版2024';
  const units = getUnitList(q);
  // 新手默认：没选过单元时自动选本册第一单元，避免第一次进战斗没有题目
  if(!chosenUnits(q).length && units.length){ q.units = [units[0]]; q.unit=''; writeSaveData(currentSaveId(), D); }
  document.getElementById('page_setup').innerHTML = `
  <div class="card">
    <label>科目</label>
    <div class="row">${subjects.map(([v,t])=>`<button class="btn ${q.subject===v?'':'secondary'}" data-subj="${v}" style="flex:1">${t}</button>`).join('')}</div>
    <label>教材版本</label>
    <div class="row"><span class="tag">${EDITION_NAME[q.subject]}</span><span class="small" style="margin-left:auto">题库已按 2024 新教材目录对齐</span></div>
    <label>年级</label>
    <div class="row">${grades.map(([v,t])=>`<button class="btn ${q.grade===v?'':'secondary'}" data-grade="${v}" style="flex:1">${t}</button>`).join('')}</div>
    <div class="row" style="align-items:center;margin-top:10px">
      <label style="margin:0">单元（可多选）</label>
      <span style="margin-left:auto;display:flex;gap:6px">
        <button class="btn ghost" id="pickAll" style="padding:4px 10px;font-size:12px">全选本册</button>
        <button class="btn ghost" id="clearAll" style="padding:4px 10px;font-size:12px">清空</button>
      </span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
      ${units.map(u=>`<button class="btn ${chosenUnits(q).includes(u)?'':'ghost'}" data-unit="${u}" style="padding:6px 10px;font-size:13px">${u}</button>`).join('')}
    </div>
    <p class="small mt8">${chosenUnits(q).length?`已选 ${chosenUnits(q).length} 个单元 · 题库 ${unitQuestions({question:{...q}}).length} 道 + 自动出题（同类型换数字/换选项，答错不显示答案、选项位置每次随机，学生背不住）。`:'先选单元（可多选），再进入战斗。'}</p>
  </div>
  <button class="btn" style="width:100%;padding:14px" id="goBattle">下一步：选择英雄 →</button>`;
  document.querySelectorAll('[data-subj]').forEach(b=>b.onclick=()=>{ q.subject=b.dataset.subj; q.units=[]; q.unit=''; writeSaveData(currentSaveId(),D); PAGES.setup(); });
  document.querySelectorAll('[data-grade]').forEach(b=>b.onclick=()=>{ q.grade=+b.dataset.grade; q.units=[]; q.unit=''; writeSaveData(currentSaveId(),D); PAGES.setup(); });
  document.querySelectorAll('[data-unit]').forEach(b=>b.onclick=()=>{
    const u = b.dataset.unit, cur = chosenUnits(q).slice();
    const i = cur.indexOf(u);
    if(i>=0) cur.splice(i,1); else cur.push(u);
    q.units = cur; q.unit = '';
    writeSaveData(currentSaveId(),D); PAGES.setup();
  });
  document.getElementById('pickAll').onclick = ()=>{ q.units = units.slice(); q.unit=''; writeSaveData(currentSaveId(),D); PAGES.setup(); };
  document.getElementById('clearAll').onclick = ()=>{ q.units = []; q.unit=''; writeSaveData(currentSaveId(),D); PAGES.setup(); };
  document.getElementById('goBattle').onclick = ()=>{
    if(!chosenUnits(q).length){ toast('请先选择至少一个单元'); return; }
    try{ teamPresetApply(D.teamMain); }catch(e){}
    go('team', true);
  };
};
function getUnitList(q){
  try{
    if(q.subject==='math') return TEXTBOOK.math['北师大版2024'].units[q.grade][q.vol] || [];
    if(q.subject==='chinese') return TEXTBOOK.chinese.units[q.grade][q.vol] || [];
    return TEXTBOOK.english.units[q.grade][q.vol] || [];
  }catch(e){ return []; }
}

PAGES.logi = function(){ go(LOGI_TAB || 'team'); };

/* ---------- 页面：编队 ---------- */
let TEAM_FILTER = {q:'', elem:'all', rar:'all'};
let TEAM_BASE = [];
const TEAM_ELEM_CHIPS = [['all','全部']].concat(Object.entries(ELEM_DEFS||{}).map(([k,v])=>[k, v.ico+' '+v.cn]));
const TEAM_RAR_CHIPS = [['all','全部'],['SSR','SSR'],['SR','SR'],['R','R'],['UR','UR']];
const TEAM_EMPTY = '<div class="small" style="padding:24px 6px;text-align:center;color:#A8977C">没有符合条件的英雄</div>';

function teamCardHTML(h){
  const i = D.team.indexOf(h.id), rar = RARITY_OF(h), lv = heroLvOf(h);
  const thumb = (typeof avArtUrl==='function' && avArtUrl(h.id)) || heroThumbSrc(h) || heroArtSrc(h);
  const ec = ELEM_COLOR[h.element] || '#8a8a8a';
  return `<div class="hcard ${i>=0?'sel':''}" data-hero="${h.id}">
    <div class="hc-ava">${thumb?`<img src="${thumb}" alt="${h.name}" draggable="false">`:`<span>${(h.name||'?').slice(0,1)}</span>`}</div>
    ${i>=0?`<span class="hc-slot">${i+1}</span>`:''}
    ${i===0?`<span class="hc-lead">队长</span>`:''}
    <div class="hc-name">${h.name}</div>
    <div class="hc-meta"><span class="hc-elem" style="background:none;padding:0;color:${ec}">${elemIco(h.element,'etag')}</span><span class="hc-rar ${rar}">${rar}</span></div>
  </div>`;
}
function teamFiltered(){
  const f = TEAM_FILTER;
  return TEAM_BASE.filter(h=>{
    if(f.elem!=='all' && h.element!==f.elem) return false;
    if(f.rar!=='all' && RARITY_OF(h)!==f.rar) return false;
    if(f.q && !String(h.name).includes(f.q)) return false;
    return true;
  });
}
PAGES.team = function(fromSetup){
  renderTop(fromSetup ? '编队 · 出战' : '后勤整备', true);
  document.getElementById('topbar').classList.add('team-topbar');
  TEAM_BASE = D.heroes.map(id=>HERO_MAP[id]).filter(Boolean)
    .sort((a,b)=>{
      const ia = D.team.indexOf(a.id), ib = D.team.indexOf(b.id);
      if(ia>=0 && ib<0) return -1;
      if(ib>=0 && ia<0) return 1;
      if(ia>=0 && ib>=0) return ia-ib;
      return (b.star-a.star) || String(a.name).localeCompare(String(b.name),'zh');
    });
  const filtered = teamFiltered();
  const cards = filtered.map(teamCardHTML).join('') || TEAM_EMPTY;
  const chipRow = (arr,key)=>arr.map(([v,t])=>`<button class="fchip ${TEAM_FILTER[key]===v?'on':''}" data-f="${key}" data-v="${v}">${t}</button>`).join('');
  const ts = teamsInit();
  const echoes = echoList();
  const presetRows = ts.map((p,k)=>{
    const names = p.team.map(id=>HERO_MAP[id]).filter(Boolean).map(h=>h.name);
    return {k, names, main:(D.teamMain||0)===k};
  });
  const presetOpen = !!D.presetOpen;
  const slots = [0,1,2].map(k=>{
    const id = D.team[k], h = id ? HERO_MAP[id] : null;
    if(!h) return `<div class="tslot" data-slot="${k}">
      <div class="tsart empty">＋</div>
      <div class="tsinfo"><b>空位 ${k+1}</b><span>从英雄库点选加入${k===0?'（首位为队长）':''}</span></div>
    </div>`;
    const thumb = heroThumbSrc(h) || heroArtSrc(h);
    const ec = ELEM_COLOR[h.element] || '#8a8a8a';
    return `<div class="tslot filled" data-slot="${k}" data-drop="${h.id}">
      <div class="tsart">${thumb?`<img src="${thumb}" alt="${h.name}">`:heroMini(h)}</div>
      <div class="tsinfo"><b>${h.name}${k===0?' <em>队长</em>':''}</b>
        <span><i class="tsdot" style="display:none;background:${ec}"></i>${elemIco(h.element,'ets')} · Lv.${heroLvOf(h)} · 攻 ${heroAtkOf(h)}</span></div>
      <span class="tsx">✕</span>
    </div>`;
  }).join('');
  document.getElementById('page_team').innerHTML = `
  <div class="teamwrap">
    <div class="teampick">
      <div class="tp-head"><b>英雄库</b><span id="teamCount">共 ${TEAM_BASE.length} 名</span></div>
      <div class="teamfilters">
        <input id="teamQ" class="tsearch" type="text" placeholder="搜英雄名字" value="${TEAM_FILTER.q}" autocomplete="off">
        <div class="fchiprow">${chipRow(TEAM_ELEM_CHIPS,'elem')}</div>
        <div class="fchiprow">${chipRow(TEAM_RAR_CHIPS,'rar')}</div>
      </div>
      <div class="hgrid" id="teamGrid">${cards}</div>
      <div class="tp-hint">点一下进编队，再点一下撤下 · 最多 3 名</div>
    </div>
    <div class="teamside">
      <div class="tp-head"><b>当前编队</b><span>点槽位可撤下</span></div>
      <div class="teamslots">${slots}</div>
      ${fromSetup
        ? `<button class="btn${D.team.length?'':' off'}" id="startBattle" style="width:100%;padding:14px;margin-top:12px" ${D.team.length?'':'disabled'}>${D.team.length?'开始战斗 · '+((!D.tutorialDone && D.highestLayer<=1)?'教学层免费':'⚡'+STAMINA_COST.battle):'未编入英雄 · 不能开战'}</button>`
        : `<button class="btn orange" id="goFight" style="width:100%;padding:13px;margin-top:12px">⚔️ 去开战（自动用默认编队）</button>`}
      <div class="echos">${echoes.length
        ? echoes.map(e=>`<div class="echobar on">⚡ ${e.ico}${e.cn}回响：${e.cn}属性伤害 +${e.pct}%（×${e.n}）</div>`).join('')
        : `<div class="echobar">暂无同属性回响 · 编入 2 名以上同属性英雄可激活</div>`}</div>
      ${D.team.length ? '' : `<div class="teamblock">⚠ 编队是空的 · 至少编入 1 名英雄才能开战</div>`}
      <div class="presetbox${presetOpen?' open':''}">
        <div class="ps-head" id="presetHead">
          <span class="ps-caret">${presetOpen?'▾':'▸'}</span><b>常用编队</b><span class="ps-count">${presetRows.filter(r=>r.names.length).length}/${TEAM_PRESET_MAX}</span>
        </div>
        <div class="ps-list" id="presetList">
          ${presetRows.map(({k,names,main})=>`
          <div class="prow ${main?'on':''}" draggable="true" data-preset="${k}">
            <span class="pno">${k+1}</span>
            <div class="pnames"><b>${names.length?names.join(' · '):'（空）'}</b><span>${main?'进战自动使用':(names.length?'可设为默认':'把当前编队存进来')}</span></div>
            <div class="pbtns">
              <button class="pbtn" data-psave="${k}">存为</button>
              <button class="pbtn" data-pload="${k}" ${names.length?'':'disabled'}>载入</button>
              <button class="pbtn ${main?'on':''}" data-pmain="${k}">默认</button>
            </div>
          </div>`).join('')}
        </div>
      </div>
      <div class="logi-quick">
        <button class="pbtn" data-logi="fort">🏰 防御工事</button>
        <button class="pbtn" data-logi="bag">🎒 背包道具</button>
      </div>
    </div>
  </div>`;

  const refreshGrid = ()=>{
    const host = document.getElementById('teamGrid');
    if(host) host.innerHTML = teamFiltered().map(teamCardHTML).join('') || TEAM_EMPTY;
    const cnt = document.getElementById('teamCount');
    if(cnt) cnt.textContent = `共 ${TEAM_BASE.length} 名 · 筛选 ${teamFiltered().length}`;
    bindCards();
  };
  const bindCards = ()=>{
    document.querySelectorAll('#teamGrid [data-hero]').forEach(el=>el.onclick=()=>{
      const id = el.dataset.hero;
      const i = D.team.indexOf(id);
      if(i>=0){ D.team.splice(i,1); }
      else { if(D.team.length>=3){ D.team[2]=id; toast('编队已满，替换第 3 位'); } else D.team.push(id); }
      writeSaveData(currentSaveId(), D);
      PAGES.team(fromSetup);
    });
  };
  bindCards();
  const q = document.getElementById('teamQ');
  if(q) q.oninput = ()=>{ TEAM_FILTER.q = q.value.trim(); refreshGrid(); };
  document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{
    TEAM_FILTER[b.dataset.f] = b.dataset.v; PAGES.team(fromSetup);
  });
  document.querySelectorAll('[data-logi]').forEach(b=>b.onclick=()=>{ LOGI_TAB=b.dataset.logi; go(LOGI_TAB); });
  const ph = document.getElementById('presetHead');
  if(ph) ph.onclick = ()=>{ D.presetOpen = !D.presetOpen; writeSaveData(currentSaveId(), D); PAGES.team(fromSetup); };
  let dragPreset = null;
  document.querySelectorAll('#presetList [data-preset]').forEach(el=>{
    el.addEventListener('dragstart',()=>{ dragPreset=+el.dataset.preset; el.classList.add('dragging'); });
    el.addEventListener('dragend',()=>el.classList.remove('dragging'));
    el.addEventListener('dragover',e=>e.preventDefault());
    el.addEventListener('drop',e=>{
      e.preventDefault();
      const to=+el.dataset.preset;
      if(dragPreset==null||to===dragPreset) return;
      const arr=teamsInit(), mainRef=arr[D.teamMain||0];
      const [m]=arr.splice(dragPreset,1); arr.splice(to,0,m);
      D.teams=arr;
      const ni=arr.indexOf(mainRef); if(ni>=0) D.teamMain=ni;
      writeSaveData(currentSaveId(), D); PAGES.team(fromSetup);
    });
  });
  document.querySelectorAll('[data-psave]').forEach(b=>b.onclick=()=>{
    const k = +b.dataset.psave;
    if(!D.team.length){ toast('当前编队是空的'); return; }
    teamsInit();
    D.teams[k] = {team: D.team.slice(0,3)};
    writeSaveData(currentSaveId(), D);
    toast(`已存为第 ${k+1} 组常用编队`);
    PAGES.team(fromSetup);
  });
  document.querySelectorAll('[data-pload]').forEach(b=>b.onclick=()=>{
    const k = +b.dataset.pload;
    if(!teamPresetApply(k)){ toast('这组里没有可用的英雄'); return; }
    toast(`已载入第 ${k+1} 组`);
    PAGES.team(fromSetup);
  });
  document.querySelectorAll('[data-pmain]').forEach(b=>b.onclick=()=>{
    const k = +b.dataset.pmain;
    const p = teamsInit()[k];
    if(!p.team.length){ toast('先给这一组存个编队'); return; }
    D.teamMain = k;
    writeSaveData(currentSaveId(), D);
    toast(`默认编队：第 ${k+1} 组`);
    PAGES.team(fromSetup);
  });
  document.querySelectorAll('[data-slot]').forEach(el=>el.onclick=()=>{
    const drop = el.dataset.drop;
    if(!drop){ toast('从英雄库挑英雄放进来'); return; }
    D.team = D.team.filter(x=>x!==drop);
    writeSaveData(currentSaveId(), D);
    PAGES.team(fromSetup);
  });
  const sb = document.getElementById('startBattle');
  if(sb) sb.onclick = ()=>{
    if(D.team.length===0){ toast('至少选择 1 名英雄'); return; }
    startBattle();
  };
  const gf = document.getElementById('goFight');
  if(gf) gf.onclick = ()=>{ LOGI_TAB='team'; go('modes'); };
};

/* ---------- 页面：商城（抽卡 / 购买） ---------- */
let SHOP_TAB='gacha';
let SHOP_POOL=0;   // 卡池轮播当前页
const BUY_LIST=[
  // 抽卡券是稀有资源：单价按材料体系的 10 倍定价
  {k:'beer', n:1, price:300, wk:30}, {k:'beer', n:10, price:2700, wk:5},
  {k:'crystal', n:1, price:300, wk:30}, {k:'crystal', n:10, price:2700, wk:5},
  {k:'wine', n:1, price:600, wk:0}, {k:'wine', n:10, price:5400, wk:0},
  {k:'wood', n:10, price:90}, {k:'stone', n:10, price:90},
  {k:'iron', n:5, price:135}, {k:'copper', n:5, price:210},
  {k:'mithril', n:2, price:270}, {k:'scroll', n:5, price:150},
  {k:'cryE', n:3, price:180}, {k:'cryR', n:3, price:180}, {k:'cryM', n:3, price:180},
  {k:'forget', n:1, price:240},
  {k:'sweep', n:1, price:150}, {k:'sweep', n:5, price:600},
  {k:'rename', n:1, price:600},
  {k:'feed', n:5, price:120},
];
/* 抽卡券每周购买上限：只买不玩的学生，一周最多补 2 瓶啤酒，且点券还得靠答题挣 */
function buyWeekMap(){
  const wk = weekKey();
  if(!D.buyWeek || D.buyWeek.key !== wk) D.buyWeek = {key:wk, used:{}};
  if(!D.buyWeek.used || typeof D.buyWeek.used !== 'object') D.buyWeek.used = {};
  return D.buyWeek.used;
}
function buyLeftOf(b){
  if(!b.wk) return Infinity;
  const used = buyWeekMap()[b.k+'|'+b.n] || 0;
  return Math.max(0, b.wk - used);
}
/* 未成年模式：旧素材与啤酒红酒下架，统一用万象宝石；成年模式保持原购买列表 */
function shopBuyList(){
  if(isMinorMode()){
    const drop=new Set([...UNIFY_MATS,'beer','wine']);
    const list=BUY_LIST.filter(b=>!drop.has(b.k));
    list.push({k:'gemstone',n:10,price:90},{k:'gemstone',n:50,price:400});
    return list;
  }
  return BUY_LIST;
}
/* 每周五：抽卡券（啤酒/红酒）5 折。不弹窗、不横幅、不预告，只在商品卡上挂标签，玩家自己发现 */
function isFriDay(){ try{ return new Date().getDay()===5; }catch(e){ return false; } }
function shopPriceOf(b){
  const tk = (b.k==='beer' || b.k==='wine');
  return (tk && isFriDay()) ? Math.round(b.price*0.5) : b.price;
}
function ticketOf(pool){ return pool.startsWith('lim_') ? 'wine' : 'beer'; }
/* 限定池：每天第一次十连只吃 1 红酒（按本地日期零点重置，单抽不占名额） */
function todayKey(){ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
function limFirst10Left(){ try{ return (D && D.limFirst10===todayKey()) ? 0 : 1; }catch(e){ return 1; } }
function limNextDayName(){
  try{
    const nd=(new Date().getDay()+1)%7;
    const nx=LIMITED_POOLS.find(x=>x.days.includes(nd));
    return nx && HERO_MAP[nx.heroId] ? HERO_MAP[nx.heroId].name : '';
  }catch(e){ return ''; }
}
function poolShort(p){
  if(!p) return '';
  if(p.key==='normal') return '常规';
  if(p.key==='invited') return '特邀';
  if(p.key==='lim_off') return '今天不开放';
  if(String(p.key).indexOf('lim_')===0){ const h=HERO_MAP[String(p.key).slice(4)]; return h?h.name:'限定'; }
  return '';
}
const _shopRender = function(){
  firstTip('shop', isMinorMode()?'点券直接抽卡，通关新层送英雄卡':'啤酒抽普通和特邀，红酒抽限定');
  renderTop('王城商城', true);
  ensureInvitedPool(D);
  const normalSSR = HEROES.filter(h=>h.star===5 && !h.limited && OLD_SSR11.includes(h.id));
  const invPool = D.invitedPool.map(id=>HERO_MAP[id]);
  const artQin = (HERO_MAP['qin']?heroThumbSrc(HERO_MAP['qin']):'') || ART_UI.recruit;
  const invHero = D.invited ? HERO_MAP[D.invited] : null;
  const artInv = invHero ? (heroArtSrc(invHero) || heroThumbSrc(invHero)) : '';
  const tabBar = `<div class="tabs">
    <button class="tab ${SHOP_TAB==='gacha'?'on':''}" data-shoptab="gacha">🎁 抽卡</button>
    <button class="tab ${SHOP_TAB==='cone'?'on':''}" data-shoptab="cone">🔮 光锥凝练</button>
    <button class="tab ${SHOP_TAB==='buy'?'on':''}" data-shoptab="buy">🛒 购买</button>
    <button class="tab ${SHOP_TAB==='skin'?'on':''}" data-shoptab="skin">🎨 皮肤</button>
  </div>`;
  if(SHOP_TAB==='cone'){ renderShopCone(tabBar); return; }
  if(SHOP_TAB==='buy'){
    document.getElementById('page_shop').innerHTML = tabBar + `
    <div class="walletbar">${isMinorMode()?`<span class="witem"><em class="wn">${itemIc('23','💠')}万象宝石</em><b class="wv">${matHave('gemstone')}</b></span>`:`<span class="witem"><em class="wn">${itemIc('09','🍺')}啤酒</em><b class="wv">${matHave('beer')}</b></span><span class="witem"><em class="wn">${itemIc('10','🍾')}红酒</em><b class="wv">${matHave('wine')}</b></span><span class="witem"><em class="wn">${itemIc('22','🔮')}晶体</em><b class="wv">${matHave('crystal')}</b></span>`}<span class="witem"><em class="wn">${itemIc('02','💎')}点券</em><b class="wv">${D.gems}</b></span></div>
    <div class="matgrid">${shopBuyList().map(b=>{const it=ITEM_BY_KEY[b.k],have=matHave(b.k),p=shopPriceOf(b);return `
      <div class="matcard">
        ${ART_ITEM[it.id]?`<img class="maticon" src="${ART_ITEM[it.id]}" alt="${it.name}">`:`<div class="maticon" style="display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800">${(it.name||'').slice(0,1)}</div>`}
        <div class="matname">${it.name} ×${b.n}${(p<b.price)?'<span class="dsc">🔥周五5折</span>':''}</div>
        <div class="matsub">持有 ${have}${b.wk?` · 本周还可买 ${buyLeftOf(b)}`:''}</div>
        <button class="btn orange sm" data-buy="${b.k}" data-n="${b.n}" data-price="${p}" ${(D.gems<p||buyLeftOf(b)<=0)?'disabled':''}>${buyLeftOf(b)<=0?'本周已购满':(p<b.price?`${p} 点券 <s style="opacity:.55">${b.price}</s>`:p+' 点券')}</button>
      </div>`;}).join('')}</div>
    <div class="recordcard"><b>💡 说明</b>${isMinorMode()
      ?`<p class="small mt8">万象宝石用来升级、突破和加点英雄；点券可以直接在这里抽卡。打通新关卡会随机送你一张英雄卡，认真答题、往前推层就能攒到资源。</p>`
      :`<p class="small mt8">啤酒抽普通池（常规 / 特邀），红酒抽限定池（周一至周六每天一位，周日今天不开放）。<b>点券只在这两件事上花：商城购物、抽卡</b>。抽卡道具主要来自<b>通关新关卡首通</b>（每层 +1 啤酒，高难首通再 +1），商店只是补充购买。木材和石矿主要喂城墙，木材也是英雄两种突破的硬需求；经验卷轴是英雄历练升级的核心材料；碎片管技能升级，结晶管每 20 级的突破。</p><p class="small mt8" style="color:#8b6b3a"><b>🍺 抽卡券怎么来：</b>推层<b>首通新层</b>（每层 1 瓶）、<b>高难首通</b>（1 瓶）、做题类任务与活跃度宝箱。<b>重复刷已通关的同一层不产券</b>，家园产出的也只是建材；商城每周最多补 2 瓶啤酒 / 1 瓶红酒——想多抽卡，只能往前打或认真答题。</p>`}</div>`;
    document.querySelectorAll('[data-shoptab]').forEach(b=>b.onclick=()=>{SHOP_TAB=b.dataset.shoptab;PAGES.shop();});
    document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{
      const k=b.dataset.buy,n=+b.dataset.n,price=+b.dataset.price;
      const item = shopBuyList().find(x=>x.k===k && x.n===n);
      if(item && buyLeftOf(item)<=0){ toast('这一档本周已经买满了，下周再来'); return; }
      if(D.gems<price){ toast('点券不足'); return; }
      D.gems-=price; matAdd(k,n);
      if(item && item.wk){ const u=buyWeekMap(); u[k+'|'+n]=(u[k+'|'+n]||0)+1; }
      writeSaveData(currentSaveId(),D); renderRes();
      toast(`已购买 ${ITEM_BY_KEY[k].name} ×${n}`); PAGES.shop();
    });
    return;
  }
  if(SHOP_TAB==='skin'){
    const tm = skinOwnMap();
    const towerCards = TOWER_SKIN_DEFS.map(sk=>{
      const own = !!tm.tower[sk.id];
      const usingAll = ['arrow','cannon','rune','hero'].every(k=>towerSkinOf(k)===sk.id);
      const price = TOWER_SKIN_PRICE[sk.id]||800;
      return `<div class="skcard ${own?'own':''}">
        <img src="${ART_TOWER[sk.id+'_book']||''}" alt="${sk.name}">
        <b>${sk.name}</b>
        <div class="skbuff">四座塔伤害 +2%</div>
        <div class="skprice">${own?(usingAll?'已装在 4 座塔上':'已拥有'):price+' 点券'}</div>
        ${own
          ? `<button class="btn ${usingAll?'ghost':'orange'} sm" data-tskinall="${sk.id}" ${usingAll?'disabled':''}>${usingAll?'使用中':'装到全部塔'}</button>`
          : `<button class="btn orange sm" data-buyskin="${sk.id}" ${D.gems<price?'disabled':''}>${D.gems<price?'点券不足':'购买'}</button>`}
      </div>`;
    }).join('');
    const heroCards = Object.keys(SKIN).filter(key=>SKIN[key].shop!==false).map(key=>{
      const sk = SKIN[key], h = HERO_MAP[sk.owner], own = !!skinOwnMap().hero[key];
      const on = wornSkinKey(sk.owner)===key;
      const price = HERO_SKIN_PRICE[key]||1500;
      return `<div class="skcard ${own?'own':''}">
        <img src="${ART[sk.art]||''}" alt="${sk.name}">
        <b>${h?h.name:'—'} · ${sk.name}</b>
        <div class="skbuff">该英雄攻击 +2%</div>
        <div class="skprice">${own?(on?'穿着中':'已拥有'):price+' 点券'}</div>
        ${own
          ? `<button class="btn ${on?'ghost':'orange'} sm" data-wearskin="${key}" ${on?'disabled':''}>${on?'使用中':'穿上'}</button>`
          : `<button class="btn orange sm" data-buyskinhero="${key}" ${D.gems<price?'disabled':''}>${D.gems<price?'点券不足':'购买'}</button>`}
      </div>`;
    }).join('');
    document.getElementById('page_shop').innerHTML = tabBar + `
    <div class="walletbar"><span class="witem"><em class="wn">${itemIc('02','💎')}点券</em><b class="wv">${D.gems}</b></span></div>
    <div class="secttitle">🏯 防御塔皮肤</div>
    <div class="skingrid">${towerCards}</div>
    <div class="secttitle">英雄皮肤</div>
    <div class="skingrid">${heroCards}</div>
    <p class="small" style="margin:2px 4px 14px;color:#8b8069">皮肤只加一点点属性：塔 +2% 伤害、英雄 +2% 攻击。不买也能照常玩。</p>`;
    document.querySelectorAll('[data-shoptab]').forEach(b=>b.onclick=()=>{SHOP_TAB=b.dataset.shoptab;PAGES.shop();});
    document.querySelectorAll('[data-buyskin]').forEach(b=>b.onclick=()=>{
      const id = b.dataset.buyskin, price = TOWER_SKIN_PRICE[id]||800;
      if(D.gems < price){ toast('点券不足'); return; }
      D.gems -= price; skinOwnMap().tower[id] = 1;
      writeSaveData(currentSaveId(), D); renderRes();
      toast('已解锁皮肤，可以装到塔上');
      PAGES.shop();
    });
    document.querySelectorAll('[data-buyskinhero]').forEach(b=>b.onclick=()=>{
      const key = b.dataset.buyskinhero, price = HERO_SKIN_PRICE[key]||1500;
      if(D.gems < price){ toast('点券不足'); return; }
      D.gems -= price; skinOwnMap().hero[key] = 1;
      writeSaveData(currentSaveId(), D); renderRes();
      toast(`已解锁「${SKIN[key].name}」`);
      PAGES.shop();
    });
    document.querySelectorAll('[data-tskinall]').forEach(b=>b.onclick=()=>{
      applyTowerSkinAll(b.dataset.tskinall);
      PAGES.shop();
    });
    document.querySelectorAll('[data-wearskin]').forEach(b=>b.onclick=()=>{
      const key = b.dataset.wearskin, owner = SKIN[key].owner;
      D.skins = D.skins || {};
      const cur = wornSkinKey(owner);
      D.skins[owner] = (cur===key) ? false : key;
      writeSaveData(currentSaveId(), D);
      toast(D.skins[owner] ? `已穿上「${SKIN[key].name}」` : '已换回默认外观');
      PAGES.shop();
    });
    return;
  }
  const POOLS = [];
  POOLS.push({
    key:'normal', title:'🏰 普通抽卡池', art:ART_UI.recruitWide, wide:true, badge:`共 ${HEROES.filter(h=>!h.limited).length} 位英雄`, hot:false,
    meta: `老英雄都在这儿 · 5★ 0.8%（全 ${normalSSR.length} 位老英雄）· 4★ 5.1% · 80 抽必出 5★ · 每次 1 瓶啤酒`,
    chips: normalSSR.map(h=>`<span class="herochip">${heroMini(h)}${h.name}<span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span></span>`).join(''),
    btns: `<button class="btn orange" data-pool="normal" data-n="1" ${matHave('beer')<1?'disabled':''}>单抽 · ${itemIc('09','🍺')}1</button>
        <button class="btn secondary" data-pool="normal" data-n="10" ${matHave('beer')<9?'disabled':''}>十连 · ${itemIc('09','🍺')}9</button>
        <button class="btn sm" data-rates="normal">中奖率说明</button>`
  });
  POOLS.push({
    key:'invited', title:'🌟 特邀抽卡', art:(D.invited&&ART_UI.heroWide&&ART_UI.heroWide[D.invited])||artInv, wide:true, empty:!D.invited, badge:(D.invited?'本期 UP':'待选 UP')+' · 每周刷新', hot:true,
    meta: D.invited
      ? `本期 UP：<b>${HERO_MAP[D.invited].name}</b> · 出 SSR/UR 时 50% 为 UP · 每次 1 瓶啤酒`
      : '<b style="color:#C25A00">还没选 UP —— 先在下面四位里点一位</b>（选好就能抽卡，确认后本周不可改）',
    chips: D.invited ? '' : invPool.map(h=>`<button class="btn ghost" data-invite="${h.id}" style="padding:7px 11px;font-size:13px;box-shadow:none">${heroMini(h)} ${h.name} <span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span></button>`).join(''),
    btns: D.invited ? `<button class="btn orange" data-pool="invited" data-n="1" ${matHave('beer')<1?'disabled':''}>单抽 · ${itemIc('09','🍺')}1</button>
        <button class="btn secondary" data-pool="invited" data-n="10" ${matHave('beer')<9?'disabled':''}>十连 · ${itemIc('09','🍺')}9</button>` : '<div class="invcta">👆 先在上面点一位英雄，选好就能抽卡</div>'
  });
  const _f10 = limFirst10Left();
  const _nextNm = limNextDayName();
  LIMITED_POOLS.forEach(p=>{
    const h=HERO_MAP[p.heroId], open=limitedOpen(p), pity=D.pity?.['lim_'+h.id]||0;
    if(!open) return;   // 每天只渲染今天开放的那一个限定池，不用左右翻
    POOLS.push({
      key:'lim_'+h.id, title:`${heroMini(h)} ${h.name} <span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span>`,
      art: (ART_UI.heroWide && ART_UI.heroWide[h.id]) || heroArtSrc(h) || heroThumbSrc(h) || ART_UI.recruit,
      wide: true,
      badge:'限定 UP · 今日开放', hot:true,
      meta:`只开 ${p.label} 这一天 · 出 5★ 时 50% 为 ${h.name} · 歪一次下次必中<br>距上次 5★ ${pity} 抽（80 抽必出）${_nextNm?`<br><span style="opacity:.75">每日轮换，明天轮到 ${_nextNm}</span>`:''}`,
      chips:'',
      btns:`<button class="btn orange" data-pool="lim_${h.id}" data-n="1" ${matHave('wine')<1?'disabled':''}>单抽 · ${itemIc('10','🍾')}1</button>
        <button class="btn secondary" data-pool="lim_${h.id}" data-n="10" ${matHave('wine')<(_f10?1:9)?'disabled':''}>十连 · ${itemIc('10','🍾')}${_f10?1:9}${_f10?'<b class="first10">今日首次</b>':''}</button>
        <button class="btn sm" data-rates="lim_${h.id}">中奖率说明</button>`
    });
  });
  if(!POOLS.some(p=>String(p.key).startsWith('lim_'))){
    POOLS.push({
      key:'lim_off', title:'🎴 限定抽卡', art:ART_UI.recruitWide, wide:true, badge:'今日今天不开放', hot:false,
      meta:`限定池每天只开放一位英雄，今天是周日，全池今天不开放。${_nextNm?`明天轮到 <b>${_nextNm}</b>。`:''}`,
      chips:'', btns:`<div class="poollock">今天周日今天不开放，${_nextNm||'明天'}再来</div>`
    });
  }
  if(isMinorMode()){
    POOLS.length=0;
    const nAll=HEROES.length, nUr=HEROES.filter(h=>h.limited).length;
    POOLS.push({
      key:'minor', title:'🎁 全部英雄抽卡池', art:ART_UI.recruitWide, wide:true,
      badge:`共 ${nAll} 位英雄（含 ${nUr} 位限定）`,
      meta:`未成年模式所有英雄在一个池里：<b>限定英雄概率比普通五星更低</b> · 四星 5.1% · 五星 80 抽保底 · 直接用点券抽取`,
      chips:'',
      btns:`<button class="btn orange" data-pool="minor" data-n="1" ${D.gems<MINOR_DRAW_PRICE[1]?'disabled':''}>单抽 · 💎${MINOR_DRAW_PRICE[1]}</button>
        <button class="btn secondary" data-pool="minor" data-n="10" ${D.gems<MINOR_DRAW_PRICE[10]?'disabled':''}>十连 · 💎${MINOR_DRAW_PRICE[10]}</button>`
    });
  }
  if(!(SHOP_POOL>=0 && SHOP_POOL<POOLS.length)) SHOP_POOL=0;
  const cur = POOLS[SHOP_POOL];
  window.__poolN = POOLS.length;
  document.getElementById('page_shop').innerHTML = tabBar + `
  <div class="walletbar">${isMinorMode()?`<span class="witem"><em class="wn">${itemIc('02','💎')}点券</em><b class="wv">${D.gems}</b></span>`:`<span class="witem"><em class="wn">${itemIc('09','🍺')}啤酒</em><b class="wv">${matHave('beer')}</b></span><span class="witem"><em class="wn">${itemIc('10','🍾')}红酒</em><b class="wv">${matHave('wine')}</b></span><span class="witem"><em class="wn">${itemIc('02','💎')}点券</em><b class="wv">${D.gems}</b></span>`}</div>
  <div class="poolviewer${cur.empty?' pickmode':''}">
    <div class="poolstage${cur.wide?' wide':''}${cur.empty?' pick':''}">
      ${cur.art?`<div class="pbg" style="background-image:url('${cur.art}')"></div><img class="pimg" src="${cur.art}" alt="${cur.title}">`:''}
      ${cur.empty?`<div class="invhintbar">👇 先点一名英雄，选他当本期 UP</div>
      <div class="invpick">${invPool.map(h=>`<button class="invcard" data-invite="${h.id}" aria-label="选择 ${h.name}作为UP">
        <img src="${(ART_UI.heroWide&&ART_UI.heroWide[h.id])||heroArtSrc(h)||heroThumbSrc(h)}" alt="${h.name}">
        <span class="ivtag">${RARITY_OF(h)}</span>
        <span>${heroMini(h)} ${h.name}</span></button>`).join('')}</div>`:''}
      <button class="parrow l" data-pnav="-1" aria-label="上一个池：${poolShort(POOLS[(SHOP_POOL-1+POOLS.length)%POOLS.length])}">‹</button>
      <span class="ptip l">${poolShort(POOLS[(SHOP_POOL-1+POOLS.length)%POOLS.length])}</span>
      <button class="parrow r" data-pnav="1" aria-label="下一个池：${poolShort(POOLS[(SHOP_POOL+1)%POOLS.length])}">›</button>
      <span class="ptip r">${poolShort(POOLS[(SHOP_POOL+1)%POOLS.length])}</span>
      <span class="pbadge ${cur.hot?'hot':''}">${cur.badge}</span>
      <div class="pdots">${POOLS.map((p,i)=>`<span class="pdot ${i===SHOP_POOL?'on':''}" data-pgo="${i}"></span>`).join('')}</div>
    </div>
    <div class="poolinfo">
      <div class="pmswitch">
        <button data-pnav="-1">‹ ${poolShort(POOLS[(SHOP_POOL-1+POOLS.length)%POOLS.length])}</button>
        <b>当前 ${poolShort(cur)}</b>
        <button data-pnav="1">${poolShort(POOLS[(SHOP_POOL+1)%POOLS.length])} ›</button>
      </div>
      <div class="pooltitle">${cur.title}</div>
      <div class="poolmeta">${cur.meta}</div>
      ${cur.chips?`<div class="chips">${cur.chips}</div>`:''}
      <div class="poolbtns">${cur.btns}</div>
      <div class="small poolhint" style="text-align:center;margin-top:10px;color:#a89b84">‹ ${poolShort(POOLS[(SHOP_POOL-1+POOLS.length)%POOLS.length])} · 当前 ${poolShort(cur)} · ${poolShort(POOLS[(SHOP_POOL+1)%POOLS.length])} ›</div>
    </div>
  </div>
  ${isMinorMode()?'':limitedScheduleCard()}
  <div class="recordcard"><b>抽卡记录</b>${D.recruitRecords.slice(0,10).map(r=>`<p class="small mt8">${r}</p>`).join('')||'<p class="small mt8">暂无</p>'}</div>`;
  document.querySelectorAll('[data-shoptab]').forEach(b=>b.onclick=()=>{SHOP_TAB=b.dataset.shoptab;PAGES.shop();});
  document.querySelectorAll('[data-invite]').forEach(b=>b.onclick=()=>{
    const id = b.dataset.invite;
    modal(`<h2>确认选择</h2><p>本期特邀 UP 确定为「${HERO_MAP[id].name}」？确认后本周不可更改。</p>
    <div class="row mt16"><button class="btn secondary" onclick="closeModal()">再想想</button><button class="btn" id="confirmInvite">确认</button></div>`);
    document.getElementById('confirmInvite').onclick = ()=>{
      D.invited = id;
      D.invitedHistory = D.invitedHistory||[];
      D.invitedHistory.push(id);
      writeSaveData(currentSaveId(), D);
      closeModal(); PAGES.shop();
      try{ toast(`已选好「${HERO_MAP[id].name}」，现在可以抽卡了`); }catch(e){}
    };
  });
  document.querySelectorAll('[data-rates]').forEach(b=>b.onclick=()=>showRates(b.dataset.rates));
  document.querySelectorAll('[data-pool]').forEach(b=>b.onclick=()=>{
    const pool = b.dataset.pool, n = +b.dataset.n;
    if(isMinorMode()){
      const price = MINOR_DRAW_PRICE[n]||MINOR_DRAW_PRICE[1];
      if(D.gems < price){ toast('点券不足，认真答题、往前推层就能赚点券'); return; }
      D.gems -= price;
      statAdd('recruit',1);
      const results=[];
      for(let i=0;i<n;i++) results.push(rollOnceMinor(D));
      if(n===10 && !results.some(r=>resultRank(r)>=4)){
        const pool4=HEROES.filter(h=>h.star===4);
        if(pool4.length){ const h4=pool4[Math.floor(Math.random()*pool4.length)]; results[9]=grantHero(D,h4.id); }
      }
      D.recruitRecords.unshift(`${new Date().toLocaleString('zh-CN')} · ${n}连 · ${results.map(r=>r.text).join('、')}`);
      D.recruitRecords = D.recruitRecords.slice(0,30);
      writeSaveData(currentSaveId(), D); renderRes(); PAGES.shop(); showGacha(results);
      return;
    }
    if(pool.startsWith('lim_')){
      const lp=LIMITED_POOLS.find(x=>'lim_'+x.heroId===pool);
      if(!lp || !limitedOpen(lp)){ toast('本期未开放'); return; }
    }
    const tk = ticketOf(pool);
    const _first10 = pool.startsWith('lim_') && n===10 && limFirst10Left()>0;
    const need = _first10 ? 1 : (n===10?9:1);
    if(matHave(tk) < need){ toast(`${ITEM_BY_KEY[tk].name}不足，去「购买」补充`); return; }
    matAdd(tk, -need);
    if(_first10) D.limFirst10 = todayKey();
    statAdd('recruit',1);
    const results = [];
    for(let i=0;i<n;i++) results.push(rollOnce(D, pool));
    // 十连保底：整组没有 4★ 及以上，末位替换为 4★（与主流二游一致）
    if(n===10 && !results.some(r=>resultRank(r)>=4)){
      const pool4 = HEROES.filter(h=>h.star===4 && !h.limited);
      if(pool4.length){
        const h4 = pool4[Math.floor(Math.random()*pool4.length)];
        results[9] = grantHero(D, h4.id);
      }
    }
    D.recruitRecords.unshift(`${new Date().toLocaleString('zh-CN')} · ${n}连 · ${results.map(r=>r.text).join('、')}`);
    D.recruitRecords = D.recruitRecords.slice(0,30);
    writeSaveData(currentSaveId(), D);
    renderRes();
    PAGES.shop();
    showGacha(results);
  });
};
function coneOwnerName(u){ const eq=D.equipCone||{}; const hid=Object.keys(eq).find(k=>eq[k]===u); return hid?(HERO_MAP[hid]?HERO_MAP[hid].name:hid):''; }
function coneUsableHeroes(def){ return (D.heroes||[]).map(id=>HERO_MAP[id]).filter(h=>h&&canEquipCone(h.id,def).ok); }
const CONE_RAR_ORDER={gold:0,purple:1,blue:2,green:3};
function renderShopCone(tabBar){
  coneInit();
  const crystal=matHave('crystal');
  const pity=D.conePity||0, purpleLeft=Math.max(0, CONE_GACHA.purplePity-(D.conePurple||0));
  const cones=(D.lightCones||[]).slice().sort((a,b)=>{ const da=LIGHT_CONES[a.def],db=LIGHT_CONES[b.def]; return CONE_RAR_ORDER[da.rar]-CONE_RAR_ORDER[db.rar]; });
  const rarLabel={gold:'金',purple:'紫',blue:'蓝',green:'绿'};
  const coneCard=c=>{
    const def=LIGHT_CONES[c.def]; if(!def) return '';
    const on=coneOwnerName(c.u);
    const fateF=FATE_DEFS[def.fate]||{};
    return `<div class="skcard" data-cone-equip="${c.u}">
      <div class="maticon" style="font-size:26px">${def.ic}</div>
      <b>${def.nm}</b>
      <div class="skbuff">${fateF.ico||''} ${fateF.cn||def.fate} · ${rarLabel[def.rar]}光锥</div>
      <div class="skbuff small" style="color:#8b7a62">${def.owner?(HERO_MAP[def.owner]?HERO_MAP[def.owner].name:'专属'):'同命运通用'}</div>
      <div class="skprice">${on?'装备于 '+on:'未装备'}</div>
      <button class="btn ${on?'ghost':'orange'} sm" data-cone-equip="${c.u}">${on?'更换':'装备'}</button>
    </div>`;
  };
  document.getElementById('page_shop').innerHTML = tabBar + `
  <div class="walletbar"><span class="witem"><em class="wn">${itemIc('22','🔮')}凝练晶体</em><b class="wv">${crystal}</b></span><span class="witem"><em class="wn">${itemIc('02','💎')}点券</em><b class="wv">${D.gems}</b></span></div>
  <div class="recordcard" style="margin-top:10px">
    <b>🔮 光锥凝练 · 概率与保底</b>
    <p class="small mt8" style="line-height:1.8">
    <b style="color:#E8A33C">金（专属 / 通用金锥）</b> 1.6% · <b style="color:#9b6bd6">紫</b> 5.5% · <b style="color:#3f7fd0">蓝</b> 20.9% · <b style="color:#8b93a8">绿</b> 72.0%<br>
    · 金锥保底：${CONE_GACHA.goldHard} 发必出金，${CONE_GACHA.goldSoft} 发起概率逐发递增；当前金保底 ${pity}/${CONE_GACHA.goldHard}。<br>
    · 金锥内 50% 为已拥有英雄的<b>专属光锥</b>；歪出通用金后下一次金锥必为专属（大保底 ${CONE_GACHA.upGuard} 次）。<br>
    · 紫锥保底：再抽 ${purpleLeft} 发内必出紫及以上。<br>
    · 光锥按<b>命运</b>装备：命运不符不可装；专属光锥仅对应英雄可装备。家园锻造武器为通用底装，与光锥各占一槽。</p>
  </div>
  <div class="row mt12" style="gap:10px">
    <button class="btn orange" style="flex:1" data-cone-draw="1" ${crystal<1?'disabled':''}>单抽 · 🔮1</button>
    <button class="btn secondary" style="flex:1" data-cone-draw="10" ${crystal<9?'disabled':''}>十连 · 🔮9</button>
  </div>
  <div class="recordcard mt12"><b>我的光锥（${cones.length}）</b>
    ${cones.length?`<div class="matgrid mt8">${cones.map(coneCard).join('')}</div>`:'<p class="small mt8">还没有光锥，凝练一次试试。</p>'}
  </div>`;
  document.querySelectorAll('[data-shoptab]').forEach(b=>b.onclick=()=>{SHOP_TAB=b.dataset.shoptab;PAGES.shop();});
  document.querySelectorAll('[data-cone-draw]').forEach(b=>b.onclick=()=>{
    const n=+b.dataset.coneDraw;
    const res=rollCone(D,n);
    if(!res) return;
    renderRes(); PAGES.shop(); showGacha(res);
  });
  document.querySelectorAll('[data-cone-equip]').forEach(b=>b.onclick=()=>{ openConeEquip(+b.dataset.coneEquip); });
}
function openConeEquip(u){
  const c=coneByUid(u); if(!c){ toast('光锥不存在'); return; }
  const def=LIGHT_CONES[c.def];
  const list=coneUsableHeroes(def);
  const on=coneOwnerName(u);
  modal(`<h2>${def.ic} ${def.nm}</h2>
    <p class="small" style="color:#8b8069;line-height:1.6">${def.desc}</p>
    <p class="small mt8">${def.owner?'专属光锥，仅 '+(HERO_MAP[def.owner]?HERO_MAP[def.owner].name:'该英雄')+' 可装备':(FATE_DEFS[def.fate]?FATE_DEFS[def.fate].cn+'命运通用':'')}</p>
    ${list.length?`<div class="hpick">${list.map(h=>`<button class="hpk" data-ceq="${h.id}" ${on===h.name?'style="border-color:#c2571f"':''}>
      <div style="font-size:20px">${h.emoji||'🎖'}</div><b>${h.name}</b><small>${on===h.name?'当前装备':'可装备'}</small></button>`).join('')}</div>`:'<p class="small mt8" style="color:#c2571f">暂无符合命运的英雄可装备。</p>'}
    <div class="row mt12"><button class="btn ghost" onclick="closeModal()">关闭</button></div>`);
  document.querySelectorAll('[data-ceq]').forEach(b=>b.onclick=()=>{ const hid=b.dataset.ceq; if(equipConeTo(hid,u)){ closeModal(); PAGES.shop(); } });
}
function openHeroConePick(hid){
  const h=HERO_MAP[hid]; if(!h) return;
  const cur=(D.equipCone||{})[hid];
  const list=(D.lightCones||[]).filter(c=>{ const def=LIGHT_CONES[c.def]; return def && canEquipCone(hid,def).ok; });
  modal(`<h2>${h.name} · 选择光锥</h2>
    <p class="small" style="color:#8b8069">命运 ${((FATE_DEFS[h.fate]||{}).ico||'')}${(FATE_DEFS[h.fate]||{}).cn||h.fate}；仅同命运、且非他人专属的光锥可装备。</p>
    ${list.length?`<div class="hpick mt8">${list.map(c=>{const def=LIGHT_CONES[c.def];const on=cur===c.u;return `<button class="hpk" data-pickcone="${c.u}" ${on?'style="border-color:#c2571f"':''}>
      <div style="font-size:20px">${def.ic}</div><b>${def.nm}</b><small>${on?'当前装备':(def.owner?'专属':'通用')}</small></button>`;}).join('')}</div>`:'<p class="small mt8" style="color:#c2571f">暂无可装备的光锥，去「商城 · 光锥凝练」抽取同命运光锥。</p>'}
    <div class="row mt12"><button class="btn ghost" onclick="closeModal()">关闭</button></div>`);
  document.querySelectorAll('[data-pickcone]').forEach(b=>b.onclick=()=>{ if(equipConeTo(hid,+b.dataset.pickcone)){ closeModal(); renderHeroDetail(hid); } });
}
PAGES.shop = function(){ _shopRender.apply(this, arguments); layoutShop(); };
/* 把「抽卡/购买/皮肤」和「资源」两行从顶部挪到左右两侧（DOM 包装，三套分支共用） */
function layoutShop(){
  const pg = document.getElementById('page_shop');
  if(!pg || pg.querySelector(':scope > .shop-wrap')) return;
  const tb = pg.querySelector(':scope > .tabs');
  const wb = pg.querySelector(':scope > .walletbar');
  if(!tb || !wb) return;
  const kids = Array.prototype.slice.call(pg.childNodes);
  tb.classList.add('shop-tabs');
  wb.classList.add('shop-wallet');
  const wrap = document.createElement('div'); wrap.className = 'shop-wrap';
  const main = document.createElement('div'); main.className = 'shop-main';
  wrap.appendChild(tb);
  kids.forEach(function(n){ if(n !== tb && n !== wb) main.appendChild(n); });
  wrap.appendChild(main);
  wrap.appendChild(wb);
  pg.appendChild(wrap);
}

/* ---------- 抽卡演出 ---------- */
function resultRank(r){
  if(r.def) return ({gold:5,purple:4,blue:3,green:2})[r.def.rar]||1;
  if(r.kind==='hero'||r.kind==='dupe'){ const st=HERO_MAP[r.heroId].star; return st===5?5:st===4?4:3; }
  return r.kind==='frag' ? 2 : 1;
}
function gcardHTML(r){
  const rank = resultRank(r);
  let front;
  if(r.def && (r.kind==='cone'||r.kind==='dupe')){
    const d=r.def;
    front = `<div class="g-front">
      <div class="g-emo">${d.ic}</div>
      <div class="g-cap"><b>${d.nm}</b><span>${coneRarityOf(d.rar)} · ${((FATE_DEFS[d.fate]||{}).cn)||d.fate}</span></div>
      ${r.kind==='cone'?'<i class="g-new">NEW</i>':'<i class="g-dupe">重复</i>'}
    </div>`;
  } else if(r.kind==='hero' || r.kind==='dupe'){
    const h = HERO_MAP[r.heroId];
    const src = heroArtSrc(h);
    front = `<div class="g-front">
      ${src?`<img src="${src}" alt="${h.name}">`:`<div class="g-emo">${(h.name||'?').slice(0,1)}</div>`}
      <div class="g-cap"><b>${h.name}</b><span>${RARITY_OF(h)} · ${elemIco(h.element,'ets')}</span></div>
      ${r.kind==='hero'?'<i class="g-new">NEW</i>':'<i class="g-dupe">重复</i>'}
    </div>`;
  } else if(r.kind==='frag'){
    front = `<div class="g-front"><div class="g-emo"><img src="${ART_ITEM['21']}" style="width:100%;height:100%;object-fit:contain;display:block"></div><div class="g-cap"><b>碎片 ×${r.count||3}</b><span>合成材料</span></div></div>`;
  } else {
    front = `<div class="g-front"><div class="g-emo">💎</div><div class="g-cap"><b>点券</b><span>+${(r.text.match(/\d+/)||[''])[0]}</span></div></div>`;
  }
  return `<div class="g-slot r${rank}"><div class="g-back">★</div>${front}</div>`;
}
let GACHA_UI = null;
function showGacha(results){
  const old = document.getElementById('gacha'); if(old) old.remove();
  const best = results.slice().sort((a,b)=>resultRank(b)-resultRank(a))[0];
  const br = resultRank(best);
  const tier = br>=5 ? 'gold' : br===4 ? 'purple' : 'plain';
  const wrap = document.createElement('div');
  wrap.id = 'gacha';
  wrap.className = 'gacha tier-'+tier;
  const narrow = (typeof window!=='undefined') && window.innerWidth<620;
  const cols = results.length>6 ? (narrow?3:5) : Math.min(results.length,3);
  wrap.innerHTML = `
    <div class="g-pack">
      <div class="g-halo"></div><div class="g-rays"></div>
      <div class="g-card-back">${br>=5?'★':'✦'}</div>
      <div class="g-hint">点击跳过</div>
    </div>
    <div class="g-grid" style="--cols:${cols}">${results.map(gcardHTML).join('')}</div>
    <div class="g-detail"></div>
    ${results.some(r=>r.kind==='hero')?`<div class="g-detail" style="margin-top:6px;font-size:12.5px;color:#FFE9B0">🎖 新英雄已入编，他的证件照头像也在「名片与装饰 · 头像」里自动解锁了</div>`:''}
    <button class="g-close">收下</button>`;
  document.body.appendChild(wrap);
  GACHA_UI = {wrap, results, step:0, timers:[], newOnes: results.filter(r=>r.kind==='hero')};

  const later = (fn, ms)=>{ const t=setTimeout(fn, ms); GACHA_UI.timers.push(t); };
  const reveal = ()=>{
    if(GACHA_UI.step>=1) return;
    GACHA_UI.step = 1;
    wrap.classList.add('revealing');
    const slots = [...wrap.querySelectorAll('.g-slot')];
    slots.forEach((el,i)=> later(()=>{
      el.classList.add('on');
      if(resultRank(results[i])>=5) el.classList.add('shine');
    }, 110*i));
    if(br>=5) later(()=>wrap.classList.add('flash'), 110*slots.length + 180);
    later(()=>showGachaDetail(), 110*slots.length + 720);
  };
  const skipAll = ()=>{
    if(GACHA_UI.step>=2) return;
    if(br>=5) wrap.classList.add('flash');
    GACHA_UI.step = 2;
    GACHA_UI.timers.forEach(clearTimeout); GACHA_UI.timers.length = 0;
    wrap.classList.add('revealing');
    wrap.querySelectorAll('.g-slot').forEach(el=>el.classList.add('on'));
    showGachaDetail();
  };
  wrap.querySelector('.g-pack').onclick = reveal;
  wrap.querySelector('.g-grid').onclick = skipAll;
  wrap.querySelector('.g-close').onclick = ()=> wrap.remove();
  later(reveal, 950);
}
function summonCinematic(h, onDone){
  const src = heroArtSrc(h);
  const rar = RARITY_OF(h), ec = ELEM_COLOR[h.element] || '#ffd678', ur = (rar==='UR');
  document.querySelectorAll('.sum').forEach(e=>e.remove());
  const chars = [...h.name].map((c,i)=>`<span style="animation-delay:${(1.12+i*0.09).toFixed(2)}s">${c}</span>`).join('');
  const d = document.createElement('div');
  d.className = 'sum' + (ur?' ur':'');
  d.style.setProperty('--ec', ec);
  d.innerHTML = `<canvas class="sum-cv"></canvas>
    ${ur?'<div class="sum-ray"></div>':''}
    <div class="sum-beam"></div>
    <div class="sum-ring a"></div><div class="sum-ring b"></div>
    <svg class="sum-ink" viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="86" pathLength="1"/>
      <circle cx="100" cy="100" r="66" pathLength="1" style="animation-delay:.34s"/>
      <circle cx="100" cy="100" r="44" pathLength="1" style="animation-delay:.5s"/>
    </svg>
    ${src?`<img class="sum-art" src="${src}" alt="${h.name}">`:''}
    <div class="sum-mist"></div>
    <div class="sum-foot"></div>
    <div class="sum-vig"></div>
    <div class="sum-name"><b>${chars}</b>
      <div class="sum-sub">${rar} · ${elemIco(h.element,'ets')}${h.limited?' · 限定':''}</div></div>
    <div class="sum-seal">${rar}</div>
    <div class="sum-tip">点击继续</div>`;
  document.body.appendChild(d);
  summonDust(d, ec, ur?3200:2800);
  let done=false;
  const close=()=>{
    if(done) return; done=true;
    d.classList.add('out');
    setTimeout(()=>d.remove(), 340);
    setTimeout(()=>{ onDone && onDone(); }, 200);
  };
  d.onclick = close;
  setTimeout(close, 12000);
  return d;
}
function showGachaDetail(){
  const wrap = document.getElementById('gacha'); if(!wrap) return;
  const box = wrap.querySelector('.g-detail');
  const queue = GACHA_UI.newOnes.slice();
  const render = ()=>{
    const r = queue.shift();
    if(!r){ box.classList.remove('on'); box.onclick = null; return; }
    const h = HERO_MAP[r.heroId];
    if(r.kind==='hero' && resultRank(r)>=5 && heroArtSrc(h) && hasCine(h)){
      const afterGold = ()=>summonCinematic(h, ()=>drawCard(r, h));
      if(goldVideoOnce(h.id)) playSkillVideo(h.id, {mode:'gacha', onEnd:afterGold});
      else afterGold();
    }
    else drawCard(r, h);
  };
  const drawCard = (r, h)=>{
    const src = heroArtSrc(h);
    let svOK = false;
    try{ svOK = (r.kind==='hero') && hasCine(h); }catch(e){}
    box.innerHTML = `<div class="gcard">
      ${src?`<img class="gcard-art" src="${src}" alt="${h.name}">`:''}
      <div class="gcard-veil"></div><div class="gcard-shine"></div>
      <div class="gcard-side">角色卡</div>
      <div class="gcard-brand">边境守城</div>
      <div class="gcard-rar">${RARITY_OF(h)}</div>
      <div class="gcard-new">NEW</div>
      <div class="gcard-info">
        <div class="gcard-name">${h.name}</div>
        <div class="gcard-meta">${elemIco(h.element,'ets')}${h.limited?' · 限定':''}</div>
        <div class="gcard-stars">${RARITY_OF(h)}</div>
        <div class="gcard-skill">${h.skillName}</div>
        ${svOK?`<button class="gcard-sv" type="button" data-gsv="${h.id}">看技能演出</button>`:''}
      </div>
    </div>`;
    box.classList.add('on');
    box.onclick = ()=>render();
    const gsb = box.querySelector('[data-gsv]');
    if(gsb) gsb.onclick = (e)=>{ e.stopPropagation(); playSkillVideo(h.id); };
  };
  wrap.classList.add('done');
  if(queue.length) render();
}
/* 中奖率说明 */
function showRates(pool){
  const p = D.pity?.[pool]||0, pu = D.pityUp?.[pool]||0;
  const next = ssrChanceOf(p+1)*100;
  modal(`<h2>抽卡中奖率说明</h2>
  <div class="card mt8 small">
    <b>本池：</b>${pool==='normal'?('普通抽卡池（'+OLD_SSR11.length+' 位老英雄，全部 SSR）'):pool==='invited'?('特邀抽卡（UP：'+(D.invited?HERO_MAP[D.invited].name:'待选')+'）'):('限定抽卡（UP：'+((HERO_MAP[pool.slice(4)]||{}).name||'')+'）')}<br>
    <b>5★（SSR/UR 整卡）</b>：基础 ${(GACHA.ssr*100).toFixed(2)}%<br>
    <b>4★（SR）</b>：${(GACHA.sr*100).toFixed(2)}%<br>
    <b>3★（R）</b>：${(GACHA.r*100).toFixed(2)}%<br>
    <b>碎片</b>：${(GACHA.frag*100).toFixed(2)}%<br>
    <b>点券</b>：${((1-GACHA.ssr-GACHA.sr-GACHA.r-GACHA.frag)*100).toFixed(2)}%
  </div>
  <div class="card mt8 small">
    <b>保底规则</b><br>
    · 基础 0.8%，第 74 抽起进入软保底，每抽 +6%，第 80 抽必出 5★（硬保底）<br>
    · 出 5★ 后计数清零；保底计数<b>跨周跨月累计</b>，不会清空<br>
    · 带 UP 的池：出 5★ 时 50% 为 UP；歪成其它 5★ 后，<b>下一次 5★ 必为 UP</b>（大保底）<br>· 十连整组无 4★ 时，末位保底给 4★
  </div>
  <div class="card mt8 small">
    <b>当前进度</b><br>
    距上次 5★：${p} 抽 · 本抽 5★ 概率 ${next.toFixed(2)}%${p>=GACHA.soft?'（已进入软保底）':''}<br>
    UP 大保底：${pu?'已歪 1 次，下次 5★ 必为 UP':'未触发'}
  </div>
  <button class="btn mt16" style="width:100%" onclick="closeModal()">知道了</button>`);
}

/* ---------- 页面：英雄图鉴 ---------- */
let HF = {sort:'default', rar:'all', elem:'all'};
const RAR_ORDER={UR:4,SSR:3,SR:2,R:1};
/* 未解锁英雄：只做浏览（立绘 / 档位 / 属性 / 技能说明），不开放任何养成操作 */
function showHeroPreview(h){
  const src = heroArtSrc(h) || heroThumbSrc(h) || '';
  const sk = (h.desc && h.desc[0]) ? h.desc[0] : '技能详情待获得后查看';
  modal(`<h2>${h.name} <span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span></h2>
    ${src?`<img src="${src}" alt="${h.name}" style="width:100%;max-height:44vh;object-fit:contain;object-position:center top;border-radius:14px;margin:8px 0">`:''}
    <p class="small">${elemIco(h.element,'ets')} · 基础攻击 ${h.baseAtk||'—'}${h.limited?' · <b style="color:#c2571f">限定</b>':''}</p>
    <div class="card mt8 small" style="border-left:3px solid #c2571f">${sk}</div>
    <p class="small mt8" style="color:#a8863c">尚未获得 · 获得后才能历练、升技能、编入队伍</p>
    <button class="btn ghost mt12" style="width:100%" onclick="closeModal()">关闭</button>`);
}

PAGES.heroes = function(){
  firstTip('codex','点你有的英雄就能升级；没得到的也能看，只是会变暗');
  renderTop('英雄图鉴', true);
  const owned = new Set(D.heroes);
  let list = HEROES.slice();
  if(HF.rar!=='all') list = list.filter(h=>RARITY_OF(h)===HF.rar);
  if(HF.elem!=='all') list = list.filter(h=>h.element===HF.elem);
  if(HF.sort==='rarity') list.sort((a,b)=>RAR_ORDER[RARITY_OF(b)]-RAR_ORDER[RARITY_OF(a)] || a.name.localeCompare(b.name,'zh'));
  else if(HF.sort==='atk') list.sort((a,b)=>b.baseAtk-a.baseAtk);
  else list.sort((a,b)=>(owned.has(b.id)?1:0)-(owned.has(a.id)?1:0) || RAR_ORDER[RARITY_OF(b)]-RAR_ORDER[RARITY_OF(a)]);
  const chip=(on,attr,val,txt)=>`<button class="fchip ${on?'on':''}" ${attr}="${val}">${txt}</button>`;
  document.getElementById('page_heroes').innerHTML = `
  ${codexTabs('heroes')}
  <div class="filtercard">
    <div class="fline"><span class="flabel">排序</span><div class="fchips">
      ${chip(HF.sort==='default','data-sort','default','默认')}
      ${chip(HF.sort==='rarity','data-sort','rarity','档位')}
      ${chip(HF.sort==='atk','data-sort','atk','攻击')}
    </div></div>
    <div class="fline"><span class="flabel">档位</span><div class="fchips">
      ${chip(HF.rar==='all','data-rar','all','全部')}
      ${['UR','SSR','SR','R'].map(v=>chip(HF.rar===v,'data-rar',v,v)).join('')}
    </div></div>
    <div class="fline"><span class="flabel">属性</span><div class="fchips">
      ${chip(HF.elem==='all','data-elem','all','全部')}
      ${Object.entries(ELEM_DEFS||{}).map(([k,v])=>chip(HF.elem===k,'data-elem',k,v.ico+' '+v.cn)).join('')}
    </div></div>
    <div class="fcount">显示 ${list.length} / ${HEROES.length} 位英雄</div>
  </div>
  <p class="small" style="margin:4px 4px 10px">👆 点你有的英雄卡片，能做三件事：<b>练级</b>（1~100 级，每升 1 级送 1 点）、<b>升技能</b>（入场技 / 被动技 / 决战技 / 连携技各 10 级，各自吃<b>这个英雄的碎片</b>）、<b>加点</b>（攻击 / 暴击 / 暴伤 / 冷却 / 阵营）。没得到的英雄也能点开看大图和技能，只是颜色会变暗；要用啤酒 / 红酒抽到才能练。</p>
  <div class="recordcard" style="margin:0 4px 10px"><b>⚔ 八属性克制环</b>
    <div class="small mt8" style="line-height:2">${ELEM_CYCLE.map(e=>{const d=ELEM_DEFS[e],b=ELEM_DEFS[ELEM_BEATS[e]];return `<span style="color:${d.color}">${d.ico}${d.cn}</span>→<span style="color:${b.color}">${b.cn}</span>`;}).join('　')}</div>
    <div class="small" style="color:#8b7a62">克制方对被克方伤害 +30%，被克方打克制方 -15%；同属性不加成。属性决定伤害，<b>命运</b>决定可装备的光锥类型。</div>
  </div>
  <div class="hgrid">
  ${list.map(h=>{
    const has = owned.has(h.id);
    const src = heroThumbSrc(h) || '';
    const hlv = heroLvOf(h), skl = skillLvOf(h.id), sh = shardOf(h.id);
    return `<div class="hcard ${has?'':'lock'} ${RARITY_OF(h)}" data-hid="${h.id}">
      ${src?`<img src="${src}" alt="${h.name}">`:`<div class="hph">❓</div>`}
      ${h.limited?'<span class="htag">限定</span>':''}
      <div class="hinfo">
        <div class="hname">${h.name}</div>
        <div class="hrar"><span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span><span class="elemchip">${elemIco(h.element,'ets')}</span></div>
        <div class="hlv">${has?`Lv.${hlv} · 决战 ${skl.ult}/被动 ${skl.passive}${sh?` · 碎片${sh}`:''}`:'未获得'}</div>
      </div>
    </div>`;
  }).join('')}
  </div>`;
  document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{ HF.sort=b.dataset.sort; PAGES.heroes(); });
  document.querySelectorAll('[data-rar]').forEach(b=>b.onclick=()=>{ HF.rar=b.dataset.rar; PAGES.heroes(); });
  document.querySelectorAll('[data-elem]').forEach(b=>b.onclick=()=>{ HF.elem=b.dataset.elem; PAGES.heroes(); });
  document.querySelectorAll('[data-hid]').forEach(el=>el.onclick=()=>{
    const h = HERO_MAP[el.dataset.hid];
    if(!D.heroes.includes(h.id)){ showHeroPreview(h); return; }
    go('herodetail', h.id);
  });
};

function attrRadarSVG(h){
  const a = attrOf(h);
  const base = {
    atk: Math.min(100, 20 + (h.baseAtk||100)*0.22),
    crit: 30 + (h.star===5?8:0),
    critDmg: 40 + (h.star===5?8:0),
    cd: 45,
    faction: 50 + (h.limited?10:0),
  };
  const vals = ATTR_DEFS.map(d=> Math.min(100, base[d.k] + (a[d.k]||0)*(d.k==='atk'?1.2:1.6)));
  const cx=112, cy=112, R=76;
  const pt=(i,r)=>{ const ang=-Math.PI/2 + i*2*Math.PI/5; return [cx+Math.cos(ang)*r, cy+Math.sin(ang)*r]; };
  const rings=[0.25,0.5,0.75,1].map(k=>`<polygon points="${ATTR_DEFS.map((d,i)=>pt(i,R*k).map(n=>n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#e8ddc8" stroke-width="1"/>`).join('');
  const axes=ATTR_DEFS.map((d,i)=>{ const p=pt(i,R); return `<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="#e8ddc8" stroke-width="1"/>`; }).join('');
  const poly=ATTR_DEFS.map((d,i)=>pt(i,R*vals[i]/100).map(n=>n.toFixed(1)).join(',')).join(' ');
  const dots=ATTR_DEFS.map((d,i)=>{ const p=pt(i,R*vals[i]/100); return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="${d.color}"/>`; }).join('');
  const labels=ATTR_DEFS.map((d,i)=>{ const p=pt(i,R+17); return `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" font-size="11" font-weight="700" fill="${d.color}" text-anchor="middle" dominant-baseline="middle">${d.name} ${Math.round(vals[i])}</text>`; }).join('');
  return `<svg viewBox="0 0 224 222" style="width:100%;max-width:250px;display:block;margin:10px auto 0;overflow:visible">${rings}${axes}<polygon points="${poly}" fill="rgba(226,138,60,0.28)" stroke="#e08a35" stroke-width="2"/>${dots}${labels}</svg>`;
}

let HERO_DETAIL_ID=null;
PAGES.herodetail=function(id){ if(id) HERO_DETAIL_ID=id; renderTop('英雄详情', true); renderHeroDetail(HERO_DETAIL_ID); };

function renderHeroDetail(id){
  const h = HERO_MAP[id];
  if(!h){ go('heroes'); return; }
  prefetchHeroArt(h);
  const hl = heroLvOf(h), hb = heroLvBreakOf(h), scrollN = matHave('scroll');
  const needBrk = heroLvNeedBreak(h), brkCost = needBrk ? heroLvBreakCost(h) : null;
  const brk = (D.breaks||{})[id]||0, bc = brk<BREAK_MAX ? breakCost(brk) : null;
  const skl = skillLvOf(id), E = skl.entry, P = skl.passive, U = skl.ult, L = skl.link;
  const uCost = U<SKILL_LV_MAX ? skillUpCost('ult',U) : 0;
  const pCost = P<SKILL_LV_MAX ? skillUpCost('passive',P) : 0;
  const eCost = E<SKILL_LV_MAX ? skillUpCost('entry',E) : 0;
  const lCost = L<SKILL_LV_MAX ? skillUpCost('link',L) : 0;
  const pts = attrOf(h), used = attrUsed(h), pool = attrPool(h), free = Math.max(0, pool-used);
  const nodeRow = (kind, cur, label)=>{
    const body = SKILL_NODES[kind].map(nd=>{
      const on = cur>=nd.lv;
      return `<div style="display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-top:1px dashed #efe6d3">
        <div style="width:32px;flex:none;font-size:11px;font-weight:800;text-align:center;border-radius:6px;padding:2px 0;background:${on?'#f6c453':'#efe8da'};color:${on?'#5a431a':'#b7ab93'}">Lv.${nd.lv}</div>
        <div class="small" style="flex:1;min-width:0;line-height:1.45;color:${on?'#4a4136':'#a89b84'}">${nd.evolve?`<b style="color:#c2571f">质变</b> · `:''}${nd.text}${on?' ✅':''}</div>
      </div>`;
    }).join('');
    return `<details class="hd-nodes">
      <summary><span>${label}</span></summary>
      <div class="hd-nodes-body">${body}</div>
    </details>`;
  };
  const expPct = Math.min(100, hl/HERO_LV_MAX*100);
  const wcur = (typeof weaponOfHero==='function') ? weaponOfHero(id) : null;

  const cardWeapon = `<div class="upcard">
    <div class="uptitle">武器 <span class="upstage">${wcur?wcur.nm:'未装备'}</span></div>
    <div class="upsub">武器不限类型，谁都能装；属性直接算进面板，特效在战斗里生效。</div>
    ${wcur?`<div class="card mt8 small" style="border-left:3px solid #c2571f"><b>${wcur.nm}</b> · ${wcur.desc}<br><span style="color:#c2571f">特效「${wcur.fx}」</span> ${wcur.fxDesc}</div>
      <div class="row mt8"><button class="btn secondary" style="flex:1" data-hwsel="${id}">换一把</button><button class="btn ghost" data-hwunequip="${id}">卸下</button></div>`
      :`<div class="card mt8 small">还没装武器。去家园工坊用矿石打一把，任何英雄都能装。</div>
        <button class="btn secondary mt8" style="width:100%" data-hwsel="${id}">装一把武器</button>`}
  </div>`;
  const coneCur = (typeof coneOfHero==='function') ? coneOfHero(id) : null;
  const cardCone = `<div class="upcard">
    <div class="uptitle">光锥 <span class="upstage">${coneCur?coneCur.nm:'未装备'}</span></div>
    <div class="upsub">光锥按<b>命运</b>装备，命运不符不可装；专属光锥仅对应英雄可用。</div>
    ${coneCur?`<div class="card mt8 small" style="border-left:3px solid #E8A33C"><b>${coneCur.nm}</b> · ${coneCur.desc}</div>
      <div class="row mt8"><button class="btn secondary" style="flex:1" data-hcone="${id}">更换光锥</button><button class="btn ghost" data-hconeunequip="${id}">卸下</button></div>`
      :`<div class="card mt8 small">还没装光锥。去「商城 · 光锥凝练」抽取。</div>
        <button class="btn secondary mt8" style="width:100%" data-hcone="${id}">选择光锥</button>`}
  </div>`;

  // 英雄衣橱：卡片式切换外观
  const items = skinItemsOf(id);
  const worn = wornSkinKey(id);
  const skinOn = !!worn;
  const ownedCount = items.filter(it=>!!skinOwnMap().hero[it.key]).length;
  const cardSkin = `<div class="upcard hd-wardrobe">
    <div class="uptitle">英雄衣橱 <span class="upstage">${items.length?`${ownedCount}/${items.length} 套`:'只有默认外观'}</span></div>
    <div class="upsub">${items.length?'点下面的卡片换外观，立绘、头像和战斗里会一起变':`${h.name} 目前只有一套默认外观，以后上架新皮肤会出现在这里`}</div>
    <div class="wr-grid">
      <button class="wr-cell${skinOn?'':' on'}" data-skin="">
        <div class="wr-pic"><img src="${ART[id]||''}" alt="默认外观">${skinOn?'':'<span class="wr-badge">穿着中</span>'}</div>
        <div class="wr-nm">默认外观</div>
      </button>
      ${items.map(it=>{
        const own = !!skinOwnMap().hero[it.key], on = worn===it.key;
        return `<button class="wr-cell${on?' on':''}${own?'':' lock'}" data-skin="${it.key}">
        <div class="wr-pic"><img src="${ART[it.art]||ART_THUMB[it.art]||''}" alt="${it.name}">${on?'<span class="wr-badge">穿着中</span>':(own?'':'<span class="wr-badge">未解锁</span>')}</div>
        <div class="wr-nm">${it.name}</div>
      </button>`;
      }).join('')}
    </div>
    <div class="wr-tip">${items.length ? (ownedCount ? '皮肤只改外观，穿着时攻击 +2%，就这一点加成，不影响平衡' : '这套还没解锁 · 去「王城商城 → 皮肤」买') : '以后上架新外观，抽到就会出现在这里'}</div>
  </div>`;

  const cardLevel = `<div class="upcard">
    <div class="uptitle">历练养成 <span class="upstage">Lv.${hl}/${HERO_LV_MAX}</span></div>
    <div class="upsub">每升 1 级<b>消耗 1 张经验卷轴</b>，得 1 点能力点；每 20 级要一次突破才能继续升（${isMinorMode()?'万象宝石':'木材 + 该属性结晶'}，第 4 次突破额外 +1 点）</div>
    <div style="height:9px;background:#efe6d3;border-radius:5px;overflow:hidden;margin:9px 0 5px">
      <div style="height:100%;width:${expPct}%;background:linear-gradient(90deg,#f0b95c,#e08a35)"></div>
    </div>
    <div class="small">经验卷轴持有 <b>${scrollN}</b> 张（每级 1 张） · 突破 ${hb}/4 · 能力点 ${used}/${pool}${free>0?`（剩 ${free} 点可加）`:''}</div>
    ${hl>=HERO_LV_MAX?`<div class="updone mt8">已满级 100</div>`:
      needBrk?`<div class="upcost">${costText(brkCost)}</div><button class="btn orange mt8" style="width:100%" data-lvbrk="${id}">突破 ${hb+1}/4（解锁 Lv.${LV_BREAK_AT[hb]+1}）</button>`:
      `<button class="btn mt8" style="width:100%" data-lvup="${id}" ${scrollN<1?'disabled':''}>升级 → Lv.${hl+1}（卷轴 ×1 · 持有 ${scrollN}）</button>
       <button class="btn secondary mt8" style="width:100%" data-lvbulk="${id}">⬆️ 一键升到下一道关隘</button>`}
  </div>`;

  const cardBreak = `<div class="upcard">
    <div class="uptitle">阶位突破 <span class="upstage">${brk}/${BREAK_MAX}</span></div>
    <div class="upsub">${isMinorMode()?'吃万象宝石':'吃木材 + 铁矿 / 铜矿 / 秘银'}，每阶攻击 +6% → 当前 +${brk*6}%（与每 20 级的突破是两套）</div>
    ${bc?`<div class="upcost">${costText(bc)}</div><button class="btn orange mt8" style="width:100%" data-brk="${id}">突破至 ${brk+1} 阶</button>`
        :`<div class="updone">已满阶（+30% 攻击）</div>`}
  </div>`;

  const hasVid = (function(){ try{ return hasCine(h); }catch(e){ return false; } })();
  const cardUlt = `<div class="upcard">
    <div class="uptitle">决战技 <span class="upstage">Lv.${U}/${SKILL_LV_MAX}</span></div>
    <div class="upsub">技能威力 <b>×${skillPowerMul(h).toFixed(2)}</b> · 冷却缩减 ${Math.round(cdCutOf(h)*100)}%</div>
    ${hasVid?`<button class="btn secondary" style="width:100%;margin-top:8px" data-sv="${id}">看技能演出</button>`:''}
    <div class="card mt8 small" style="border-left:3px solid var(--accent)">实战效果：${skillEffectText(h)}</div>
    <div class="mt8">${nodeRow('ult', U, `决战技 10 级效果（已点 ${U} 级）`)}</div>
    ${U<SKILL_LV_MAX?`<button class="btn mt8" style="width:100%" data-skill="ult" ${shardOf(id)<uCost?'disabled':''}>升到 Lv.${U+1} · 碎片 ${uCost}</button>`
      :`<div class="updone">决战技已满级</div>`}
  </div>`;

  const cardPassive = `<div class="upcard">
    <div class="uptitle">被动技 <span class="upstage">Lv.${P}/${SKILL_LV_MAX}</span></div>
    <div class="upsub">英雄攻击 +${((P-1)*0.6 + (P>=3?2:0) + (P>=6?6:0) + (P>=10?4:0)).toFixed(1)}%${P>=2?' · 答对额外回蓝 +3':''}${P>=4?' · 默契护连对':''}</div>
    <div class="card mt8 small"><b class="small" style="color:#8b8069">被动 / 决战说明书</b><br>${(h.desc&&h.desc[Math.min(2,Math.floor((U-1)/4))])||'（被动描述待补充）'}</div>
    <div class="mt8">${nodeRow('passive', P, `被动技 10 级效果（已点 ${P} 级）`)}</div>
    ${P<SKILL_LV_MAX?`<button class="btn mt8" style="width:100%" data-skill="passive" ${shardOf(id)<pCost?'disabled':''}>升到 Lv.${P+1} · 碎片 ${pCost}</button>`
      :`<div class="updone">被动技已满级</div>`}
  </div>`;

  const cardEntry = `<div class="upcard">
    <div class="uptitle">入场技 <span class="upstage">Lv.${E}/${SKILL_LV_MAX}</span></div>
    <div class="upsub">战斗开始时立即释放，整场仅一次</div>
    <div class="card mt8 small" style="border-left:3px solid var(--accent)">实战效果：${entryDescOf(h)}</div>
    <div class="mt8">${nodeRow('entry', E, `入场技 10 级效果（已点 ${E} 级）`)}</div>
    ${E<SKILL_LV_MAX?`<button class="btn mt8" style="width:100%" data-skill="entry" ${shardOf(id)<eCost?'disabled':''}>升到 Lv.${E+1} · 碎片 ${eCost}</button>`
      :`<div class="updone">入场技已满级</div>`}
  </div>`;

  const cardLink = `<div class="upcard">
    <div class="uptitle">连携技 <span class="upstage">Lv.${L}/${SKILL_LV_MAX}</span></div>
    <div class="upsub">同属性队友释放决战技时，协助出战</div>
    <div class="card mt8 small" style="border-left:3px solid var(--accent)">实战效果：${linkDescOf(h)}</div>
    <div class="mt8">${nodeRow('link', L, `连携技 10 级效果（已点 ${L} 级）`)}</div>
    ${L<SKILL_LV_MAX?`<button class="btn mt8" style="width:100%" data-skill="link" ${shardOf(id)<lCost?'disabled':''}>升到 Lv.${L+1} · 碎片 ${lCost}</button>`
      :`<div class="updone">连携技已满级</div>`}
  </div>`;

  const cardAttr = `<div class="upcard">
    <div class="uptitle">能力加点 <span class="upstage">${used}/${ATTR_TOTAL}</span></div>
    <div class="upsub">五维图随加点实时变化，单维最多 ${ATTR_MAX} 点；点数来自历练等级</div>
    ${attrRadarSVG(h)}
    ${ATTR_DEFS.map(d=>{
      const on = pts[d.k]||0;
      return `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px dashed #efe6d3">
        <span style="width:34px;font-weight:800;font-size:13px;color:${d.color}">${d.name}</span>
        <span class="small" style="flex:1;min-width:0">${d.desc}</span>
        <span class="small" style="width:44px;text-align:right;font-weight:700">${on}/${ATTR_MAX}</span>
        <button class="btn" data-attr="${d.k}" ${(free>0&&on<ATTR_MAX)?'':'disabled'} style="width:36px;padding:5px 0;flex:none">＋</button>
      </div>`;
    }).join('')}
    <div class="small mt8">可用点数 <b>${free}</b> / 已用 ${used} / 上限 ${ATTR_TOTAL}（历练 Lv.${hl}${hb>=4?' + 突破奖励 1':''}）</div>
    ${used>0?`<button class="btn secondary mt8" style="width:100%" data-forget="${id}" ${matHave('forget')<1?'disabled':''}>💧 用遗忘水清零五维加点（点数回到未分配池）${matHave('forget')<1?' · 没有遗忘水':''}</button>`:''}
  </div>`;

  const storyTxt = heroStoryOf(h);
  const cardStory = `<details class="hd-story">
    <summary>📖 角色故事</summary>
    <p class="small" style="color:#5a4a35;margin-top:6px">${storyTxt || '角色背景文案待补充，后续版本随英雄设定上线。'}</p>
  </details>`;
  const cardVoice = (function(){
    const v=heroVoiceOf(h); if(!v) return '';
    const rows=VOICE_GROUPS.filter(g=>v[g[0]]&&v[g[0]].length).map(g=>
      `<div style="padding:6px 0;border-top:1px dashed #efe6d3">
        <b style="color:#c2571f">${g[1]}：</b>
        <span class="small" style="color:#4a4136">${v[g[0]].join('；')}</span></div>`).join('');
    return rows?`<details class="hd-story" open><summary>🎙️ 语音集</summary><div style="margin-top:6px">${rows}</div></details>`:'';
  })();

  const art = heroArtSrc(h)?`<div class="hd-art"><img src="${heroArtSrc(h)}" alt="${h.name}"></div>`:'';

  let html;
  if(isMinorMode()){
    // 未成年模式：只展示立绘大图、衣橱、综合战力、技能概述（无数值、大白话）、养成（升级/晋级/加点）
    const ps = heroPowerScore(h);
    const summaryRows = minorSkillSummary(h).map(([t,x])=>`<div style="padding:6px 0;border-top:1px dashed #efe6d3"><b style="color:#c2571f">${t}：</b><span class="small" style="color:#4a4136">${x}</span></div>`).join('');
    const attrRows = ATTR_DEFS.map(d=>{
      const on=pts[d.k]||0;
      return `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px dashed #efe6d3">
        <span style="width:34px;font-weight:800;font-size:13px;color:${d.color}">${d.name}</span>
        <span class="small" style="flex:1;min-width:0">${d.desc}</span>
        <span class="small" style="width:44px;text-align:right;font-weight:700">${on}/${ATTR_MAX}</span>
        <button class="btn" data-attr="${d.k}" ${(free>0&&on<ATTR_MAX)?'':'disabled'} style="width:36px;padding:5px 0;flex:none">＋</button>
      </div>`;
    }).join('');
    html = `
    <div class="hd-wrap">
      <div class="hd-side">
        <div class="hd-head">
          ${art}
          <div class="hd-id">
            <button class="btn secondary hd-back" data-hdback>← 返回图鉴</button>
            <h2>${h.name} <span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span>${h.limited?' <span class="tag">限定</span>':''}</h2>
            <div class="hd-line">${elemIco(h.element,'ets')} · 命运 ${((FATE_DEFS[h.fate]||{}).ico||'')}${(FATE_DEFS[h.fate]||{}).cn||h.fate}</div>
            <div class="hd-line">综合战力：<b style="font-size:18px;color:#c2571f">${ps}</b> · ${minorPowerTier(ps)}</div>
          </div>
        </div>
      </div>
      <div class="hd-main">
        ${cardSkin}
        <div class="upcard">
          <div class="uptitle">技能概览</div>
          <div class="upsub">这里只说他大概会做什么，具体数字进战斗自己感受就好。</div>
          ${summaryRows}
        </div>
        ${cardLevel}
        ${cardBreak}
        ${cardStory}
        ${cardVoice}
        <div class="upcard">
          <div class="uptitle">能力加点 <span class="upstage">${used}/${ATTR_TOTAL}</span></div>
          <div class="upsub">升级得到的能力点，想加强哪项就点哪边。</div>
          ${attrRows}
          <div class="small mt8">可用点数 <b>${free}</b> / 已用 ${used}</div>
          ${used>0?`<button class="btn secondary mt8" style="width:100%" data-forget="${id}" ${matHave('forget')<1?'disabled':''}>💧 遗忘水清零加点</button>`:''}
        </div>
      </div>
    </div>`;
  } else {
  html = `
  <div class="hd-wrap">
    <div class="hd-side">
      <div class="hd-head">
        ${art}
        <div class="hd-id">
          <button class="btn secondary hd-back" data-hdback>← 返回图鉴</button>
          <h2>${h.name} <span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span>${h.limited?' <span class="tag">限定</span>':''}</h2>
          <div class="hd-line">${elemIco(h.element,'ets')} · 命运 ${((FATE_DEFS[h.fate]||{}).ico||'')}${(FATE_DEFS[h.fate]||{}).cn||h.fate} · 攻击 <b>${heroAtkOf(h)}</b>（基础 ${h.baseAtk}）</div>
          <div class="hd-line">历练 Lv.${hl}/${HERO_LV_MAX} · 突破 ${hb}/4 · 阶位 ${brk}/5</div>
          <div class="hd-line">入场 ${E} · 被动 ${P} · 决战 ${U} · 连携 ${L} ｜ 碎片 <b>${shardOf(id)}</b> 张</div>
        </div>
      </div>
    </div>
    <div class="hd-main">
      ${cardSkin}
      ${cardLevel}
      ${cardBreak}
      ${cardEntry}
      ${cardPassive}
      ${cardUlt}
      ${cardLink}
      ${cardWeapon}
      ${cardCone}
      ${cardAttr}
      ${cardStory}
      ${cardVoice}
    </div>
  </div>`;
  }
  const pg = document.getElementById('page_herodetail');
  if(pg) pg.innerHTML = html;

  const on=(sel,fn)=>{ const el=pg&&pg.querySelector(sel); if(el) el.onclick=fn; };
  on(`[data-brk="${id}"]`, ()=>{
    const b=(D.breaks||{})[id]||0; if(b>=BREAK_MAX) return;
    if(!matSpend(breakCost(b))){ toast('材料不足，去商城购买或推层获取'); return; }
    D.breaks=D.breaks||{}; D.breaks[id]=b+1;
    writeSaveData(currentSaveId(),D); toast(`${h.name} 突破至 ${b+1} 阶`); renderHeroDetail(id);
  });
  on(`[data-lvup="${id}"]`, ()=>{ if(heroLvUp(id)){ renderHeroDetail(id); } });
  on(`[data-lvbrk="${id}"]`, ()=>{ if(heroLvBreakUp(id)){ renderHeroDetail(id); } });
  on(`[data-lvbulk="${id}"]`, ()=>{
    let n=0; while(n<200 && heroLvUp(id)) n++;
    if(n>0){ writeSaveData(currentSaveId(),D); toast(`${h.name} 连升 ${n} 级 → Lv.${heroLvOf(h)}`); }
    renderHeroDetail(id);
  });
  on(`[data-sv="${id}"]`, ()=>{ playSkillVideo(id); });
  pg&&pg.querySelectorAll('[data-skin]').forEach(cell=>cell.onclick=()=>{
    const key = cell.getAttribute('data-skin') || '';
    const cur = wornSkinKey(id);
    if(!key){
      if(!cur){ toast('现在就是默认外观'); return; }
      D.skins[id] = false;
      writeSaveData(currentSaveId(), D);
      toast(`${h.name} 换回默认外观`);
      renderHeroDetail(id); return;
    }
    const sk = SKIN[key]; if(!sk) return;
    if(cur===key){ toast(`已经穿着「${sk.name}」了`); return; }
    if(!skinOwnMap().hero[key]){ toast('这套皮肤还没解锁，去「王城商城 → 皮肤」买'); return; }
    D.skins = D.skins || {}; D.skins[id] = key;
    writeSaveData(currentSaveId(), D);
    toast(`${h.name} 换上了「${sk.name}」`);
    renderHeroDetail(id);
  });
  ['entry','passive','ult','link'].forEach(kind=>{
    on(`[data-skill="${kind}"]`, ()=>{ if(skillUp(id, kind)) renderHeroDetail(id); });
  });
  on(`[data-forget="${id}"]`, ()=>{
    const have = matHave('forget');
    if(have<1){ toast('没有遗忘水：王城商城 240 点券一瓶'); return; }
    const used = attrUsed(h);
    if(used<=0){ toast('这个英雄还没加过点'); return; }
    modal(`<h2>用遗忘水清零加点？</h2>
      <p class="small mt8">${heroMini(h)} <b>${h.name}</b> 的五维加点会全部清空：</p>
      <p class="small mt8">已投入 <b>${used}</b> 点回到未分配池，技能等级与历练等级不变。</p>
      <p class="small mt8">消耗遗忘水 1 瓶（现有 ${have} 瓶）。</p>
      <p class="small mt8" style="color:#b3541e">清零后要重新分配，退不回遗忘水。</p>
      <div class="row mt16"><button class="btn secondary" onclick="closeModal()">再想想</button><button class="btn" id="doForget">确认清零</button></div>`);
    document.getElementById('doForget').onclick = ()=>{
      if(matHave('forget')<1){ closeModal(); toast('没有遗忘水了'); return; }
      matAdd('forget',-1);
      const am = attrMap(); am[id] = {};
      writeSaveData(currentSaveId(),D);
      closeModal();
      toast(`五维加点已清零，${used} 点回到未分配池`);
      renderHeroDetail(id);
    };
  });
  pg&&pg.querySelectorAll('[data-attr]').forEach(b=>b.onclick=()=>{
    if(attrAdd(id, b.dataset.attr)) renderHeroDetail(id);
  });
  const hwsel = pg&&pg.querySelector(`[data-hwsel="${id}"]`);
  if(hwsel) hwsel.onclick = ()=>{ pickWeapon(id); };
  const hwune = pg&&pg.querySelector(`[data-hwunequip="${id}"]`);
  if(hwune) hwune.onclick = ()=>{
    const eq = D.equip || {};
    if(eq[id]){ delete eq[id]; writeSaveData(currentSaveId(), D); toast('已卸下武器'); }
    renderHeroDetail(id);
  };
  const hcone = pg&&pg.querySelector(`[data-hcone="${id}"]`);
  if(hcone) hcone.onclick = ()=>{ openHeroConePick(id); };
  const hconeune = pg&&pg.querySelector(`[data-hconeunequip="${id}"]`);
  if(hconeune) hconeune.onclick = ()=>{
    const eq = D.equipCone || {};
    if(eq[id]){ delete eq[id]; writeSaveData(currentSaveId(), D); toast('已卸下光锥'); }
    renderHeroDetail(id);
  };
  const back = pg&&pg.querySelector('[data-hdback]');
  if(back) back.onclick = ()=>go('heroes');
}
/* ---------- 技能演出视频（vidpack 延迟解析） ---------- */
window.VID = {};
window.__VID_STATE = 2;
function ensureVidPack(){ return true; }
function __ensureVidPackUnused(){
  return true;
  var txt = el.textContent || '';
  var arr = txt.split('\n');
  for(var i=0;i<arr.length;i++){
    var L = arr[i];
    if(!L) continue;
    var q = L.indexOf('\t');
    if(q < 1) continue;
    var hid = L.slice(0,q), b64 = L.slice(q+1);
    if(hid && b64) window.VID[hid] = 'data:video/mp4;base64,' + b64;
  }
  el.textContent = '';
  try{ el.parentNode.removeChild(el); }catch(e){}
  window.__VID_STATE = 2;
  return true;
}
window.hasSkillVideo = function(id){ return svHas(id); };
/* 站点模式（http/https）直接按需请求 videos/<id>.mp4，不再解析 50MB 内嵌包；
   单文件 / file:// 才解析 vidpack 的 base64，两者互为兜底。 */
function svIsHttp(){
  try{ return location.protocol==='http:' || location.protocol==='https:'; }catch(e){ return false; }
}
function svResolve(id){
  var sk='';
  try{ sk = wornSkinKey(id) || ''; }catch(e){ sk=''; }
  return { skin: sk, hero: id, skinSrc: sk ? ('skin_'+sk) : '' };
}
function svDataSrc(id){
  if(!ensureVidPack()) return '';
  var r = svResolve(id);
  if(r.skinSrc && window.VID && window.VID[r.skinSrc]) return window.VID[r.skinSrc];
  return (window.VID && window.VID[id]) || '';
}
function svHas(id){
  if(!HERO_MAP[id]) return false;
  if(svIsHttp()) return true;
  return !!svDataSrc(id);
}

var __svMask = null;
function __svStyle(){
  if(document.getElementById('svStyle')) return;
  var st = document.createElement('style');
  st.id = 'svStyle';
  st.textContent = [
    '.svMask{position:fixed;inset:0;z-index:99999;background:#0a0708;display:flex;align-items:center;justify-content:center;padding:10px;animation:svIn .18s ease-out}',
    '@keyframes svIn{from{opacity:0}to{opacity:1}}',
    '.svBox{width:min(96vw,470px);max-height:97vh;display:flex;flex-direction:column;gap:8px;position:relative}',
    '.svTop{display:flex;align-items:center;gap:10px;color:#f3ead9}',
    '.svTitle{flex:1;min-width:0;font-size:13.5px;line-height:1.4;color:#ffe6b8;font-weight:700}',
    '.svX{width:34px;height:34px;flex:none;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.1);color:#f3ead9;font-size:16px;line-height:1;cursor:pointer}',
    '.svX:active{background:rgba(255,255,255,.22)}',
    '.svStage{position:relative;border-radius:16px;overflow:hidden;background:#000;box-shadow:0 18px 46px rgba(0,0,0,.55)}',
    '.svStage video{display:block;width:100%;max-height:78vh;object-fit:contain;background:#000}',
    '.svUnmute{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);padding:7px 15px;border-radius:999px;border:1px solid rgba(255,255,255,.34);background:rgba(0,0,0,.55);color:#fff;font-size:12.5px;cursor:pointer;z-index:4;animation:svIn .2s ease-out}',
    '.svBar{height:4px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden}',
    '.svFill{height:100%;width:0%;background:linear-gradient(90deg,#f6c453,#e08a35);transition:width .12s linear}',
    '.svTip{font-size:11.5px;color:#b3a893;text-align:center;letter-spacing:.02em}',
    '.svBigPlay{position:absolute;inset:0;display:none;align-items:center;justify-content:center;font-size:46px;color:rgba(255,255,255,.9);text-shadow:0 4px 18px rgba(0,0,0,.6);pointer-events:none}',
    '.svMask.paused .svBigPlay{display:flex}',
    '.svLoad{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#cfc4ae;background:#0b0806}',
    '.svMask.playing .svLoad{display:none}',
    '.svSkip{position:absolute;right:10px;bottom:10px;padding:8px 15px;border-radius:999px;border:1px solid rgba(255,255,255,.34);background:rgba(0,0,0,.46);color:#fff;font-size:13px;cursor:pointer;z-index:3}',
    '.svSkip:active{background:rgba(0,0,0,.7)}',
    '.sv-gacha{background:radial-gradient(circle at 50% 42%,#4a2c10 0%,#1a0d05 46%,#07060a 100%)}',
    '.svMask.full{padding:0;background:#000}',
    '.svMask.full .svBox{width:100%;max-height:100%;height:100%;gap:0}',
    '.svMask.full .svStage{border-radius:0;box-shadow:none;flex:1;display:flex;min-height:0}',
    '.svMask.full .svStage video{width:100%;height:100%;max-height:100%;object-fit:contain}',
    '.svMask.full .svBigPlay{font-size:40px}',
    '.sv-gacha .svBox{width:min(96vw,520px)}',
    '.sv-gacha .svStage{box-shadow:0 0 0 2px rgba(255,214,120,.6),0 0 64px rgba(255,178,58,.55),0 22px 60px rgba(0,0,0,.65)}',
    '.sv-battle{background:rgba(6,5,8,.95)}',
    'body.svLock{overflow:hidden}'
  ].join('\n');
  document.head.appendChild(st);
}
function closeSkillVideo(){
  if(!__svMask) return;
  var m = __svMask; __svMask = null;
  try{
    var v = m.querySelector('video');
    if(v){ v.pause(); v.removeAttribute('src'); try{ v.load(); }catch(e){} }
  }catch(e){}
  try{ m.parentNode.removeChild(m); }catch(e){}
  document.body.classList.remove('svLock');
  try{ if(m.__done) m.__done(); }catch(e){}
}
window.closeSkillVideo = closeSkillVideo;
function playSkillVideo(id, opts){
  opts = opts || {};
  var h = HERO_MAP[id];
  if(!h){ toast('英雄不存在'); return; }
  var mode = opts.mode || 'detail';
  var useUrl = svIsHttp();
  var cached = null;
  function dataOf(){ if(cached===null){ try{ cached = svDataSrc(id); }catch(e){ cached=''; } } return cached; }
  if(!useUrl && !dataOf()){ toast(h.name+'的技能演出还没做好'); return; }
  closeSkillVideo();
  __svStyle();
  var full = false;
  var mask = document.createElement('div');
  mask.className = 'svMask sv-' + mode + (full ? ' full' : '');
  var head = full ? ''
    : '<div class="svTop"><div class="svTitle">' + (opts.title || (h.name + ' · ' + h.skillName)) + '</div><button class="svX" type="button">✕</button></div>';
  var bar = full ? '' : '<div class="svBar"><div class="svFill"></div></div>';
  var tip = full ? '' : '<div class="svTip">' + (mode==='detail' ? '点画面暂停 / 继续 · Esc 关闭' : '点击「跳过」直接进入下一步') + '</div>';
  mask.innerHTML = '<div class="svBox">'
    + head
    + '<div class="svStage"><video playsinline webkit-playsinline preload="auto"></video><div class="svLoad">技能演算中…</div><div class="svBigPlay">▶</div><div class="svSkip">跳过 ▶</div></div>'
    + bar + tip
    + '</div>';
  document.body.appendChild(mask);
  document.body.classList.add('svLock');
  __svMask = mask;
  var v = mask.querySelector('video');
  var fill = mask.querySelector('.svFill');
  var stage = mask.querySelector('.svStage');
  var doneCalled = false, guard = null;
  function fire(){
    if(doneCalled) return;
    doneCalled = true;
    if(guard){ clearTimeout(guard); guard = null; }
    if(opts.onEnd){ try{ opts.onEnd(); }catch(e){} }
  }
  mask.__done = fire;
  function finish(){ closeSkillVideo(); fire(); }
  /* 演出音轨：自带音轨的 mp4 用画面里的声音；纯画面素材仍走音效引擎打点 */
  var svNext = 1.2, svEnded = false, svHasAudio = null;
  v.volume = 0.92;
  function svSfx(fn){ if(svHasAudio) return; try{ if(window.Sfx && typeof Sfx[fn]==='function') Sfx[fn](); }catch(e){} }
  function svProbe(){
    if(svHasAudio!==null) return;
    if(v.webkitAudioDecodedByteCount>0 || v.mozHasAudio===true){ svHasAudio = true; return; }
    if(v.currentTime > 1.4){ svHasAudio = false; }
  }
  function svTick(){
    svProbe();
    if(svHasAudio===false){
      var dur = v.duration || 6;
      if(v.currentTime >= svNext && svNext < dur - 1.3){ svSfx('skillPulse'); svNext = v.currentTime + 1.35; }
      if(!svEnded && v.currentTime >= Math.max(0.6, dur - 1.2)){ svEnded = true; svSfx('skillEnd'); }
    }
  }
  v.addEventListener('playing', ()=>{ mask.classList.add('playing'); mask.classList.remove('paused'); svProbe(); if(svHasAudio===false) svSfx('skillShow'); });
  v.addEventListener('timeupdate', ()=>{
    if(v.duration) fill.style.width = (v.currentTime/v.duration*100).toFixed(1)+'%';
    svTick();
    if(opts.maxSecs && v.currentTime >= opts.maxSecs){ svSfx('skillEnd'); finish(); }
  });
  v.addEventListener('ended', ()=>{
    fill.style.width = '100%';
    if(mode==='detail'){ mask.classList.add('ended'); mask.classList.remove('playing'); }
    else setTimeout(finish, 240);
  });
  var r = svResolve(id);
  var fbStage = 0; // 0 皮肤url 1 本体url 2 base64
  function svRetryPlay(){ try{ var pr=v.play(); if(pr&&pr.catch) pr.catch(function(){}); }catch(e){} }
  v.addEventListener('error', ()=>{
    if(fbStage===0 && r.skinSrc){ fbStage=1; v.src='videos/'+r.hero+'.mp4'; svRetryPlay(); return; }
    if(fbStage<=1){ var d=dataOf(); if(d){ fbStage=2; v.src=d; svRetryPlay(); return; } }
    var ld = mask.querySelector('.svLoad');
    if(ld){ ld.textContent = '视频加载失败'; ld.style.display = 'flex'; }
    setTimeout(finish, 900);
  });
  mask.querySelector('.svX').onclick = finish;
  mask.querySelector('.svSkip').onclick = (e)=>{ e.stopPropagation(); finish(); };
  stage.onclick = ()=>{
    if(mask.classList.contains('ended')){ try{ v.currentTime=0; v.play(); }catch(e){} mask.classList.remove('ended'); svNext=1.2; svEnded=false; return; }
    if(v.paused){ try{ v.play(); }catch(e){} } else { try{ v.pause(); }catch(e){} }
  };
  v.src = useUrl ? (r.skinSrc ? ('videos/'+r.skinSrc+'.mp4') : ('videos/'+r.hero+'.mp4')) : dataOf();
  svBoot();
  function svBoot(){
    var pr = null;
    try{ pr = v.play(); }catch(e){}
    if(pr && pr.catch){
      pr.catch(function(){
        if(v.muted) return;
        v.muted = true;
        try{ var p2 = v.play(); if(p2 && p2.catch) p2.catch(function(){}); }catch(e){}
        if(!mask.querySelector('.svUnmute')){
          var ub = document.createElement('div');
          ub.className = 'svUnmute';
          ub.textContent = '🔊 点亮开启声音';
          ub.onclick = function(ev){ ev.stopPropagation(); v.muted = false; v.volume = 0.92; ub.remove(); try{ v.play(); }catch(e){} };
          stage.appendChild(ub);
        }
      });
    }
  }
  if(mode!=='detail') guard = setTimeout(finish, mode==='battle' ? 13000 : 14000);
  var esc = function(ev){ if(ev.key==='Escape'){ finish(); document.removeEventListener('keydown', esc); } };
  document.addEventListener('keydown', esc);
}
window.playSkillVideo = playSkillVideo;

/* 战斗内技能演出：每局每位英雄第一次放大招播一次，播完自动恢复战斗 */
function battleSkillShow(h){
  try{
    if(!B || !B.running || B.paused) return;
    if(typeof D!=='undefined' && D.opts && D.opts.svBattle===0) return;
    B.svShown = B.svShown || {};
    if(B.svShown[h.id]) return;
    if(!hasCine(h)) return;
    if(!svHas(h.id)) return;
    B.svShown[h.id] = 1;
    B.paused = true;
    playSkillVideo(h.id, {mode:'battle', maxSecs:10.4, title:h.name + ' · ' + h.skillName,
      onEnd:function(){ try{ if(B) B.paused = false; }catch(e){} }});
  }catch(e){ try{ if(B) B.paused = false; }catch(e2){} }
}
/* 出金演出：每位 5★ 英雄第一次抽到时播完整演出，之后不再播 */
function goldVideoOnce(id){
  try{
    if(!svHas(id)) return false;
    D.svGold = D.svGold || {};
    if(D.svGold[id]) return false;
    D.svGold[id] = 1;
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    return true;
  }catch(e){ return false; }
}

function showHeroModal(id){ go('herodetail', id); }
window.showHeroModal = showHeroModal;

function toggleSkin(id){
  D.skins = D.skins || {};
  const cur = wornSkinKey(id);
  if(cur){ D.skins[id] = false; }
  else{
    const it = skinItemsOf(id)[0];
    if(!it) return;
    if(!skinOwnMap().hero[it.key]){ toast('这套皮肤还没解锁，去「王城商城 → 皮肤」买'); return; }
    D.skins[id] = it.key;
  }
  writeSaveData(currentSaveId(), D);
  if(HERO_DETAIL_ID===id) renderHeroDetail(id); else PAGES.heroes();
}
window.toggleSkin = toggleSkin;

/* ---------- 页面：背包与强化 ---------- */
PAGES.bag = function(){
  renderTop('后勤整备', true);
  const wl = D.wallLv||1, wh = wallHearts(wl), wc = wl<WALL_MAX?wallCost(wl):null;
  const matKeys=isMinorMode()?['gemstone','scroll']:['wood','stone','iron','copper','mithril','scroll','cryE','cryR','cryM'];
  const itemKeys=(isMinorMode()?['tea','feed','forget','sweep','rename']:['tea','feed','beer','wine','forget','sweep','rename']).filter(k=>['rename','feed'].indexOf(k)<0 || matHave(k)>0);
  const cell=k=>{const it=ITEM_BY_KEY[k];return `<div class="matcard">
      ${ART_ITEM[it.id]?`<img class="maticon" src="${ART_ITEM[it.id]}" alt="${it.name}">`:`<div class="maticon" style="display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800">${(it.name||'').slice(0,1)}</div>`}
      <div class="matname">${it.name}</div>
      <div class="matnum">×${matHave(k)}</div>
      <div class="matuse">${it.desc}</div>
      ${k==='tea'?`<button class="btn orange sm" style="width:100%;margin-top:6px" data-teause="1">喝一杯 · 体力 +${TEA_HEAL}</button>`:''}
    </div>`;};
  document.getElementById('page_bag').innerHTML = `
  <div class="card small" style="background:#FFF6E6">
    🏰 城墙强化与塔科技在「防御工事」页：<button class="footlink" data-gofort="1">去防御工事 ›</button>
  </div>
  <div class="secttitle">材料（英雄升级 / 突破 / 技能）</div>
  <div class="matgrid">${matKeys.map(cell).join('')}</div>
  ${((D.pickCards||0)>0 || (D.pickCardsNew||0)>0 || (D.shardTickets||0)>0)?`<div class="secttitle">待领取</div>
  <div class="matgrid">
    ${(D.pickCards||0)>0?`<button class="matcard pickcard" data-usePick="old"><img class="maticon" src="${ART_ITEM['19']}" alt=""><div class="matname">常规自选卡</div><div class="matnum">×${D.pickCards}</div><div class="matuse">老将池 SSR 里任选一位</div></button>`:''}
    ${(D.pickCardsNew||0)>0?`<button class="matcard pickcard" data-usePick="new"><img class="maticon" src="${ART_ITEM['20']}" alt=""><div class="matname">新星自选卡</div><div class="matnum">×${D.pickCardsNew}</div><div class="matuse">新星池 SSR 里任选一位</div></button>`:''}
    ${(D.shardTickets||0)>0?`<button class="matcard pickcard" data-useShard="1"><img class="maticon" src="${ART_ITEM['21']}" alt=""><div class="matname">自选英雄碎片</div><div class="matnum">×${D.shardTickets}</div><div class="matuse">点这里选一位英雄，得碎片 ×1</div></button>`:''}
  </div>`:''}
  <div class="secttitle">道具</div>
  <div class="matgrid">${itemKeys.map(cell).join('')}</div>
  <p class="small mt8">去英雄图鉴，点你有的英雄就能突破、升技能。</p>`;
  const tu=document.querySelector('#page_bag [data-teause]');
  if(tu) tu.onclick=()=>teaUse();
  document.querySelectorAll('#page_bag [data-usePick]').forEach(b=>b.onclick=()=>openSettlePick(true, b.getAttribute('data-usePick')));
  const ush=document.querySelector('#page_bag [data-useShard]');
  if(ush) ush.onclick=()=>pickShardForHard(true);
  const gf=document.querySelector('#page_bag [data-gofort]');
  if(gf) gf.onclick=()=>{ LOGI_TAB='fort'; go('fort'); };
  mountLogiTabs('page_bag', 'bag');
};

/* ---------- 页面：敌人图鉴 ---------- */
let EF = {type:'all', elem:'all'};
const ELEM_CN = Object.assign({emotion:'情感', reason:'理性', memory:'记忆'}, Object.fromEntries(Object.entries(ELEM_DEFS||{}).map(([k,v])=>[k,v.cn])));
function allEnemies(){ return [].concat(ENEMIES_NORMAL.normal||[], ENEMIES_NORMAL.elite||[]); }
PAGES.bestiary = function(){
  renderTop('敌人图鉴', true);
  const all = allEnemies();
  let list = all.slice();
  if(EF.type==='boss') list = list.filter(e=>e.isBoss);
  else if(EF.type==='elite') list = list.filter(e=>e.isElite);
  else if(EF.type==='normal') list = list.filter(e=>!e.isBoss && !e.isElite);
  if(EF.elem!=='all') list = list.filter(e=>e.element===EF.elem);
  const chip=(on,attr,val,txt)=>`<button class="fchip ${on?'on':''}" ${attr}="${val}">${txt}</button>`;
  document.getElementById('page_bestiary').innerHTML = `
  ${codexTabs('bestiary')}
  <div class="filtercard">
    <div class="fline"><span class="flabel">类型</span><div class="fchips">
      ${chip(EF.type==='all','data-et','all','全部')}
      ${chip(EF.type==='normal','data-et','normal','小怪')}
      ${chip(EF.type==='elite','data-et','elite','精英')}
      ${chip(EF.type==='boss','data-et','boss','Boss')}
    </div></div>
    <div class="fline"><span class="flabel">属性</span><div class="fchips">
      ${chip(EF.elem==='all','data-ee','all','全部')}
      ${chip(EF.elem==='emotion','data-ee','emotion','情感')}
      ${chip(EF.elem==='reason','data-ee','reason','理性')}
      ${chip(EF.elem==='memory','data-ee','memory','记忆')}
    </div></div>
    <div class="fcount">显示 ${list.length} / ${all.length} 种敌人</div>
  </div>
  <div class="card small" style="margin-bottom:10px">
    <b>⚙ 敌人特性（第 ${D.highestLayer||1} 层规则）</b>
    <p class="mt8">第 5 层起小怪带 1 条特性、精英带 2 条；第 9 层起小怪 2 条、精英与 BOSS 最多 3 条。特性是随层数对英雄强度做的克制，靠"换一种输出手段"破解：</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
      ${AFFIX_KEYS.map(k=>{const a=AFFIX[k];return `<span class="echip" style="border-color:${a.color}66;color:${a.color}">${a.mark} ${a.name} · ${a.desc}</span>`}).join('')}
    </div>
    <p class="mt8" style="opacity:.8">破解：塔伤害吃「护甲」，技能伤害吃「技能盾 / 抗法伤」；控制流怕「硬皮甲」，单点爆发怕「分裂」，能量流怕「吸能量」。哪条特性多，就换另一条线打。</p>
  </div>
  <div class="egrid">
  ${list.map(e=>{
    const defs = (e.defense||[]).map(d=>`<span class="echip def">🛡 ${ELEM_CN[d.element]||''}防御 ${d.pct}%</span>`).join('');
    const abil = e.ability ? `<span class="echip ab">✦ ${({steal:'偷金币',revive:'复活一次',venom:'额外扣心',berserk:'残血加速',roar:'额外扣心',armor:'减伤',regenerate:'持续回血'})[e.ability]||e.ability}</span>` : '';
    const badge = e.isBoss?'<span class="ebadge boss">BOSS</span>':e.isElite?'<span class="ebadge elite">精英</span>':'';
    return `<div class="ecard">
      <div class="eico el-${e.element||'none'}">${e.emoji||'❓'}</div>
      <div style="flex:1;min-width:0">
        <div class="ename">${e.name}${badge}</div>
        <div class="emeta">${ELEM_CN[e.element]||''} · 基础血量 ${Math.round(300*(e.hpMul||1))} · 速度 ×${e.speedMul||1}</div>
        <div class="etrait">${e.trait||''}</div>
        <div class="echips">${defs}${abil}</div>
      </div>
    </div>`;
  }).join('')}
  </div>`;
  document.querySelectorAll('[data-et]').forEach(b=>b.onclick=()=>{ EF.type=b.dataset.et; PAGES.bestiary(); });
  document.querySelectorAll('[data-ee]').forEach(b=>b.onclick=()=>{ EF.elem=b.dataset.ee; PAGES.bestiary(); });
};

/* ---------- 页面：区域图鉴 ---------- */
const REGION_BOSS = {desert:'scorpion-king', grassland:'elephant-king', forest:'treant-king', lake:'leviathan-croc',
  deepsea:'whale-king', cave:'bat-king', reason:'sky-eagle', cosmos:'cosmic-core', mars:'mars-king', abyss:'abyss-king',
  lava:'lava-king', tundra:'tundra-king', bridge:'bridge-king', stage:'stage-king', plateau:'plateau-king',
  moon:'moon-king', thundercloud:'thunder-king', wulin:'wulin-king', heaven:'heaven-king', backstage:'backstage-king'};
function routeSVG(id){
  const rs = MAP_ROUTES_ONE[id] || MAP_ROUTES_ONE.desert;
  return rs.map((r,i)=>{
    const d = r.map(p=>`${(p[0]*100).toFixed(1)},${(p[1]*64).toFixed(1)}`).join(' ');
    return `<polyline points="${d}" fill="none" stroke="rgba(255,242,208,.92)" stroke-width="2.4"
      stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="5 3" opacity="${(0.95-i*0.16).toFixed(2)}"/>`;
  }).join('') + rs.map(r=>`<circle cx="${(r[0][0]*100).toFixed(1)}" cy="${(r[0][1]*64).toFixed(1)}" r="2.2" fill="#ff9c5a"/>`).join('')
    + `<polygon points="${((SINGLE_END[0]-0.035)*100).toFixed(1)},${(SINGLE_END[1]*64).toFixed(1)} ${((SINGLE_END[0]+0.02)*100).toFixed(1)},${((SINGLE_END[1]-0.075)*64).toFixed(1)} ${((SINGLE_END[0]+0.02)*100).toFixed(1)},${((SINGLE_END[1]+0.075)*64).toFixed(1)}" fill="#ffd76a"/><circle cx="${(SINGLE_END[0]*100).toFixed(1)}" cy="${(SINGLE_END[1]*64).toFixed(1)}" r="4.2" fill="none" stroke="#ffd76a" stroke-width="1.3"/>`;
}
PAGES.maps = function(){
  renderTop('区域图鉴', true);
  document.getElementById('page_maps').innerHTML = `
  ${codexTabs('maps')}
  
  <div class="card small">${MAPS.length} 张主题区域：<b>多个起点、唯一一个终点</b>——不管几条路，敌人最后都汇到地图左侧同一个城门。第 21 关起每张图都有<b>独立机制</b>（着火 / 传送 / 涨潮 / 迷雾射程 / 冰面加速 / 荆棘加塔位…），第 33 关起又加了 <b>敌人自愈</b> 和 <b>每波加兵</b> 两类。点卡片看路线全图与机制说明。</div>
  <div class="rgrid">
    ${MAPS.map((m,i)=>`<button class="rtile" data-map="${m.id}">
      <img src="${ART_MAP[m.id]||''}" alt="${m.name}">
      <svg class="rtile-route" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">${routeSVG(m.id)}</svg>
      <span>${m.name}<em>${routeInfo(m.id).n}路 · ${'★'.repeat(Math.min(5,1+Math.round(i/4)))}</em></span>
    </button>`).join('')}
  </div>`;
  document.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{
    const m = MAPS.find(x=>x.id===b.dataset.map);
    const boss = allEnemies().find(e=>e.id===REGION_BOSS[m.id]);
    modal(`
      <img class="herocard-art mb8" src="${ART_MAP[m.id]||''}" alt="${m.name}">
      <h2>${m.name}</h2>
      <button class="btn mt12" style="width:100%" id="goMap">▶ 以「${m.name}」地图开战</button>
      <div class="card mt8 small"><b>行军路线 · ${routeInfo(m.id).n} 条 · ${routeInfo(m.id).bends} 处转弯</b>
        <div class="route-preview"><svg viewBox="0 0 100 64" preserveAspectRatio="none">${routeSVG(m.id)}</svg></div>
        <p class="mt8">${routeInfo(m.id).n===1?'单路推进，守住一条线就行。':routeInfo(m.id).n===2?'两路夹击，塔要分在两条路旁。':'三路并进，必须靠技能与塔位覆盖全场。'}</p></div>
      <div class="card mt8 small"><b>关卡强度 · 难度 ×${(1+Math.max(0,MAPS.findIndex(x=>x.id===m.id))*0.055).toFixed(2)}</b>
        <p class="mt8">推荐作为第 ${MAPS.findIndex(x=>x.id===m.id)+1} 关攻略；敌人血量与速度按区域序号递增。</p></div>
      <div class="card mt8 small"><b>场地 Buff · ${m.buffName}</b><p class="mt8">${m.buffDesc}</p></div>
      ${boss?`<div class="ecard mt8"><div class="eico el-${boss.element||'none'}">${boss.emoji}</div>
        <div style="flex:1"><div class="ename">${boss.name}<span class="ebadge boss">特色 BOSS</span></div>
        <div class="emeta">${ELEM_CN[boss.element]} · 基础血量 ${Math.round(300*(boss.hpMul||1))}</div>
        <div class="etrait">${boss.trait}</div></div></div>`:''}
      <button class="btn ghost mt8" style="width:100%" onclick="closeModal()">关闭</button>`);
    document.getElementById('goMap').onclick = ()=>{
      if(!D.team || D.team.length===0){ toast('先在编队里选好英雄'); closeModal(); return; }
      D.curMap = m.id; writeSaveData(currentSaveId(), D); closeModal();
      if(!document.getElementById('page_battle')) buildShell();
      startBattle(m.id);
    };
  });
};


/* ---------- 页面：高难图鉴（50 关 × 高难规则） ---------- */
PAGES.hard = function(){
  renderTop('高难图鉴', true);
  const cleared = D.hardCleared || {};
  const got = MAPS.filter(m=>cleared[m.id]).length;
  const pct = Math.round(got/MAPS.length*100);
  const tiles = MAPS.map((m,i)=>{
    const R = hardRuleOf(m.id);
    const done = !!cleared[m.id];
    const open = (D.highestLayer||1) >= i+1;
    return `<button class="rtile ${done?'hdone':''} ${open?'':'hlock'}" data-hmap="${m.id}">
      <img src="${ART_MAP[m.id]||''}" alt="${m.name}">
      <span class="hbadge ${done?'ok':(open?'go':'lk')}">${done?'✔ 已通':(open?'可挑战':'🔒 主线第'+(i+1)+'层')}</span>
      <span>${m.name}<em>${done?'高难已通':'第 '+(i+1)+' 关'}</em></span>
    </button>`;
  }).join('');
  document.getElementById('page_hard').innerHTML = `
  ${codexTabs('hard')}
  <div class="card small">每张区域都配了一套「高难」规则：敌人更硬更快，再叠加一条限制——禁用一种塔、开局金币减半、城墙少 1 心、可用塔位 −18%。
  通关主线第 N 层后就能挑战该层高难，<b>每关首通给点券 +80 和自选英雄碎片 ×1</b>。</div>
  <div class="card small"><b>高难进度 ${got} / ${MAPS.length}（${pct}%）</b>
    <div class="hbarwrap"><i style="width:${pct}%"></i></div></div>
  <div class="rgrid">${tiles}</div>`;
  document.querySelectorAll('[data-hmap]').forEach(b=>b.onclick=()=>{
    const id = b.dataset.hmap;
    const i = MAPS.findIndex(x=>x.id===id);
    const m = MAPS[i]; const R = hardRuleOf(id);
    const done = !!(D.hardCleared||{})[id];
    const open = (D.highestLayer||1) >= i+1;
    modal(`
      <img class="herocard-art mb8" src="${ART_MAP[id]||''}" alt="${m.name}">
      <h2>${m.name} · 高难</h2>
      <div class="card mt8 small"><b>本关限制</b><p class="mt8">${R.text}</p>
        <p class="mt8">敌人血量 ×1.35 · 速度 ×1.12 · 通关金币 ×1.15（${{arrow:'速射塔',cannon:'群攻塔',rune:'减速塔',hero:'阻拦塔'}[R.ban]||R.ban} 本关禁用）</p></div>
      <div class="card mt8 small"><b>首通奖励</b><p class="mt8">点券 +80 · 自选英雄碎片 ×1 ${done?'<b style="color:#7fb6e8">（已领取）</b>':''}</p></div>
      ${open?'':`<div class="card mt8 small" style="color:#c9483c"><b>尚未解锁</b><p class="mt8">先把主线推进到第 ${i+1} 层。</p></div>`}
      <button class="btn ${open?'':'ghost'} mt12" style="width:100%" id="hdGo" ${open?'':'disabled'}>${done?'再打一次高难':'⚔ 挑战高难'}</button>
      <button class="btn ghost mt8" style="width:100%" onclick="closeModal()">关闭</button>`);
    const g = document.getElementById('hdGo');
    if(g) g.onclick = ()=>{
      if(!D.team || D.team.length===0){ toast('先在编队里选好英雄'); closeModal(); return; }
      D.curMap = id; writeSaveData(currentSaveId(), D); closeModal();
      if(!document.getElementById('page_battle')) buildShell();
      startBattle(id, true);
    };
  });
};
/* ---------- 页面：宝物收藏 ---------- */
const TRE_COLOR = {普通:'#B9B2A6', 稀有:'#5FA8E0', 珍贵:'#9B6BE8', 传说:'#F0A81E'};
PAGES.treasure = function(){
  renderTop('宝物收藏', true);
  const have = D.treasures || {};
  const got = TREASURES.filter(t=>have[t.id]).length;
  document.getElementById('page_treasure').innerHTML = `
  ${codexTabs('treasure')}
  
  <div class="card small">守城成功有 55% 概率掉落一件宝物（稀有 27%、珍贵 13%、传说 5%）。当前已收集 <b>${got}</b> / ${TREASURES.length} 件。</div>
  <div class="tgrid">
    ${TREASURES.map(t=>{
      const n = have[t.id]||0;
      return `<div class="tcard ${n?'':'lock'}" style="--tc:${TRE_COLOR[t.rarity]||'#ccc'}">
        <img src="${ART_TRE[t.id]}" alt="${t.name}">
        <div class="tname">${t.name}</div>
        <div class="trar" style="color:${TRE_COLOR[t.rarity]}">${t.rarity}</div>
        <div class="tcnt">${n?('×'+n):'未获得'}</div>
      </div>`;
    }).join('')}
  </div>
  <div class="card mt8 small">宝物目前只作收藏展示，后续版本会开放兑换点券。</div>`;
};

/* ---------- 页面：攻略指南 ---------- */
/* ---------- 页面：攻略排行（英雄强度榜 / 主流强队榜） ---------- */
function heroDescTxt(h){ return (h.desc && h.desc[2]) || ''; }
/* 强度锚点档位加成：顶点 T0 李白/高斯/妄；次顶级 折枝/鲁班/卢米埃尔；比肩 SSR 圣龙君/苍龙君/白鹤/衡玑/达古琉璐；帕拉莎 UR 内偏弱。常驻老英雄基础档下调，自然落 T1~2。 */
const NEW_TIER_SSR = new Set(['longjun','canglong','baihe','hengji','dagululu']);
const POWER_TIER_BONUS = { wan:10, luban:24, lumiere:20, baihe:23, hengji:29, dagululu:22, palasha:-6 };
/* 未成年模式：技能概述去数值、大白话；综合战力段位 */
function minorCleanTxt(s){
  return String(s||'')
    .replace(/\d+(\.\d+)?\s*(%|点|秒|张|层|心|金币|下|次)?/g,'')
    .replace(/[×xX]\s*\d+/g,'')
    .replace(/[（(][^）)]*[）)]/g,'')
    .replace(/\s{2,}/g,' ').trim();
}
function minorSkillSummary(h){
  const main = minorCleanTxt(heroDescTxt(h));
  const rows = [
    ['入场技','战斗一开始就自动发动，帮队伍开个好头。'],
    ['被动技','一直跟着队伍生效，让这位英雄更好用。'],
    ['决战技','攒够能量放出的大招，关键时刻给敌人狠狠一击。'],
    ['连携技','队友放大招时，他会一起出手帮忙。']
  ];
  if(main) rows.push(['拿手本领', main]);
  return rows;
}
function minorPowerTier(ps){ return ps>=40?'顶尖':ps>=30?'很强':ps>=20?'不错':'实用'; }
function heroPowerScore(h){
  var d = heroDescTxt(h), L = (h.levels && h.levels[2]) || {};
  var s = (h.baseAtk || 80) * 0.30;
  s += h.limited ? 26 : (h.star===5 ? (NEW_TIER_SSR.has(h.id) ? 24 : 18) : (({3:8,4:16})[h.star] || 10));
  if(h.limited) s += 6;
  if(/全场|全体|所有敌人/.test(d)) s += 18;
  else if(/范围|周围|多名|3 名|随机 3|区域内|大范围/.test(d)) s += 10;
  if(/定身|冻结|禁锢|封印|拖入|睡眠|沉默|定住|停驻|无法行动/.test(d)) s += 10;
  if(/击退|减速|易伤|抗性 -/.test(d)) s += 5;
  if(/屏障|护盾|复活|回复 \d 心|回 \d 心|治疗|闪避|补 \d 层/.test(d)) s += 9;
  if(/攻击间隔 -|攻速|威力 \+|增伤|冷却 -|冷却速度|攻击 \+|伤害 \+/.test(d)) s += 9;
  if(d.indexOf('真实伤害') >= 0) s += 5;
  if(/秒杀|直接击杀|立即击杀/.test(d)) s += 8;
  if(d.indexOf('金币') >= 0) s += 3;
  var mx = 0, m = d.match(/(\d{2,4})%/g) || [];
  m.forEach(function(x){ var v = parseInt(x, 10); if(v > mx) mx = v; });
  s += Math.min(28, mx * 0.07);
  s += Math.max(0, 45 - (L.cd || 25)) * 0.6;
  s += POWER_TIER_BONUS[h.id] || 0;
  return Math.round(s * 10) / 10;
}
function heroRarityTxt(h){
  if(h.limited) return 'UR';
  return h.star >= 5 ? 'SSR' : (h.star >= 4 ? 'SR' : 'R');
}
function elemIco(elem, cls){
  var u = (typeof ART_ELEM !== 'undefined') && ART_ELEM[elem];
  if(u) return '<img class="elemico' + (cls ? ' ' + cls : '') + '" src="' + u + '" alt="">';
  var d = (typeof ELEM_DEFS !== 'undefined') && ELEM_DEFS[elem];
  if(d) return '<span class="elemico' + (cls ? ' ' + cls : '') + '" style="font-size:13px">' + d.ico + '</span>';
  return '';
}
function heroElemTag(h){
  var e = normElem(h.element);
  var d = ELEM_DEFS[e] || {cn:'?', color:'#888', ico:'?'};
  return '<span class="tier-elem" style="background:' + d.color + '">' + d.ico + ' ' + d.cn + '</span>';
}
const GUIDE_TEAMS = [
  {name:'狂欢一波流', prio:30, tip:'妄开狂欢时其他技能一律让路，靠答题续时间把这一波直接推平。',
   slots:[{label:'队长', own:true, want:function(h){ return h.id === 'wan'; }},
          {label:'冷却手', want:function(h){ return /冷却|金币/.test(heroDescTxt(h)); }},
          {label:'补位', same:'captain'}]},
  {name:'记忆冰封阵', prio:20, tip:'先把敌人钉住，记忆系的范围爆发再一口气收走。控场越稳，伤害越满。',
   slots:[{label:'队长', want:function(h){ return h.element==='memory' && /冻结|定身|封印|睡眠|禁锢/.test(heroDescTxt(h)); }},
          {label:'主输出', want:function(h){ return h.element==='memory'; }},
          {label:'补位', same:'captain'}]},
  {name:'情感爆发阵', prio:15, tip:'情感系叠满增伤，靠一波高倍率范围技能把整屏清空。',
   slots:[{label:'队长', want:function(h){ return h.element==='emotion' && /全场|全体|所有敌人/.test(heroDescTxt(h)); }},
          {label:'主输出', want:function(h){ return h.element==='emotion'; }},
          {label:'补位', same:'captain'}]},
  {name:'理性机关阵', prio:14, tip:'把防御塔的攻速、穿透、威力全拉起来，英雄只负责补刀和控场。',
   slots:[{label:'队长', want:function(h){ return h.element==='reason' && /机关/.test(heroDescTxt(h)); }},
          {label:'主输出', want:function(h){ return h.element==='reason'; }},
          {label:'补位', same:'captain'}]},
  {name:'控场慢杀阵', prio:12, tip:'冻住、定住、减速，让敌人寸步难行，靠持续伤害一点点磨。',
   slots:[{label:'队长', want:function(h){ return /冻结|定身|睡眠/.test(heroDescTxt(h)) && (h.baseAtk || 0) >= 170; }},
          {label:'持续伤害', want:function(h){ var d=heroDescTxt(h); return /每秒|持续/.test(d) && d.indexOf('伤害') >= 0; }},
          {label:'补位', same:'captain'}]},
  {name:'铁壁续航阵', prio:10, tip:'屏障、护心、闪避叠起来，城墙不掉血就能慢慢把对面磨死。',
   slots:[{label:'队长', want:function(h){ return /屏障|护盾|闪避/.test(heroDescTxt(h)); }},
          {label:'护心手', want:function(h){ return /回复 \d 心|回 \d 心|复活/.test(heroDescTxt(h)); }},
          {label:'补位', same:'captain'}]}
];
function pickTeamLine(t, taken){
  var used = {}, out = [];
  function find(sl, relaxSame){
    var want = sl.want;
    if(sl.same === 'captain' && !relaxSame && out[0]){
      var el = out[0].h.element, base = want;
      want = function(h){ return h.element === el && (!base || base(h)); };
    }
    var best = null, bs = -1e9;
    HEROES.forEach(function(h){
      if(used[h.id]) return;
      if(taken && taken[h.id] && !sl.own) return;
      if(want && !want(h)) return;
      var v = heroPowerScore(h);
      if(v > bs){ bs = v; best = h; }
    });
    return best;
  }
  t.slots.forEach(function(sl){
    var best = find(sl, false);
    if(!best && sl.same) best = find(sl, true);
    if(best){ used[best.id] = 1; out.push({h:best, label:sl.label}); }
  });
  if(out.length < 3){
    HEROES.slice().sort(function(a, b){ return heroPowerScore(b) - heroPowerScore(a); }).forEach(function(h){
      if(out.length >= 3 || used[h.id]) return;
      if(taken && taken[h.id]) return;
      used[h.id] = 1;
      out.push({h:h, label:'补位'});
    });
  }
  return out;
}
function teamPower(mem){
  if(!mem.length) return 0;
  var sum = 0, els = {}, ctrl = 0, sup = 0, buff = 0;
  mem.forEach(function(m){
    sum += heroPowerScore(m.h);
    els[m.h.element] = (els[m.h.element] || 0) + 1;
    var d = heroDescTxt(m.h);
    if(/冻结|定身|沉默|睡眠|封印|禁锢/.test(d)) ctrl = 1;
    if(/屏障|护盾|闪避|回复 \d 心|回 \d 心|复活/.test(d)) sup = 1;
    if(/冷却|攻击间隔|攻速|攻击 \+|威力 \+/.test(d)) buff = 1;
  });
  var same = 0;
  Object.keys(els).forEach(function(k){ if(els[k] > same) same = els[k]; });
  return Math.round(sum / mem.length + (same >= 3 ? 10 : (same === 2 ? 5 : 0)) + ctrl * 6 + sup * 5 + buff * 5);
}
function teamStars(sc){
  var n = sc >= 175 ? 5 : sc >= 162 ? 4 : sc >= 148 ? 3 : 2, txt = '';
  for(var i = 0; i < 5; i++) txt += i < n ? '★' : '<i>★</i>';
  return {n:n, txt:txt + ' <em style="font-style:normal;color:#B08A4A">' + sc + '</em>'};
}
function tierCellHtml(h){
  return '<button class="tier-cell" data-hero="' + h.id + '">'
    + heroFace(h) + heroElemTag(h)
    + '<span class="tier-nm">' + h.name + '</span>'
    + '<span class="tier-sc"><b>' + Math.round(heroPowerScore(h)) + '</b> · ' + heroRarityTxt(h) + '</span>'
    + '</button>';
}
PAGES.tier = function(){
  renderTop('攻略排行', true);
  var pg = document.getElementById('page_tier');
  if(!pg) return;
  var tab = window.__GW_TAB || 'hero';
  var body = '';
  if(tab === 'hero'){
    var list = HEROES.map(function(h){ return {h:h, s:heroPowerScore(h)}; })
                     .sort(function(a, b){ return b.s - a.s; });
    var cuts = [['t0','T0 · 顶级',0,8],['t1','T1 · 强力',8,22],['t2','T2 · 好用',22,48],['t3','T3 · 看阵容',48,list.length]];
    body = cuts.map(function(c){
      var seg = list.slice(c[2], c[3]);
      if(!seg.length) return '';
      return '<div class="tier-band ' + c[0] + '">'
        + '<div class="tier-hd"><span class="tier-badge">' + c[0].toUpperCase() + '</span>' + c[1]
        + '<span class="tier-note">' + seg.length + ' 位</span></div>'
        + '<div class="tier-grid">' + seg.map(function(x){ return tierCellHtml(x.h); }).join('') + '</div>'
        + '</div>';
    }).join('');
  } else {
    var built = GUIDE_TEAMS.map(function(t){
      var mem0 = pickTeamLine(t);
      return {t:t, mem:mem0, sc:teamPower(mem0)};
    });
    /* 有固定核心的阵容先挑人，其余按分数依次占用，避免六套阵容全是同一批英雄 */
    var order = built.slice().sort(function(a, b){ return (b.t.prio || 10) - (a.t.prio || 10); });
    var taken = {}, finalMap = {};
    order.forEach(function(x){
      var mem = pickTeamLine(x.t, taken);
      mem.forEach(function(m){ taken[m.h.id] = 1; });
      finalMap[x.t.name] = {t:x.t, mem:mem, sc:teamPower(mem)};
    });
    var teams = built.map(function(x){ return finalMap[x.t.name]; })
                     .sort(function(a, b){ return b.sc - a.sc; });
    body = '<div class="team-rows">' + teams.map(function(x){
      var st = teamStars(x.sc);
      return '<div class="team-card">'
        + '<div class="team-hd"><span class="team-nm">' + x.t.name + '</span><span class="team-star">' + st.txt + '</span></div>'
        + '<div class="team-tip">' + x.t.tip + '</div>'
        + '<div class="team-mem">' + x.mem.map(function(m){
            return '<button class="mem-cell" data-hero="' + m.h.id + '">'
              + heroFace(m.h) + heroElemTag(m.h) + (m.label === '队长' ? '<span class="mem-crown">👑</span>' : '')
              + '<span class="tier-nm">' + m.h.name + '</span>'
              + '<span class="mem-tag">' + m.label + '</span>'
              + '</button>';
          }).join('') + '</div>'
        + '</div>';
    }).join('') + '</div>';
  }
  pg.innerHTML = '<div class="gw-wrap">'
    + '<div class="card"><h2>攻略排行</h2>'
    + '<p class="gw-lead">分数是程序按<b>当前版本每一位英雄的真实数值</b>现场算的：攻击、技能倍率、控场、续航、增益、冷却全部计入。以后改数值、加新英雄，这里会自己重排，不用手动维护。</p>'
    + '<p class="gw-lead">这是<b>版本强度</b>，不是你已经养到几级。分差 5 分以内基本算同一档，点英雄可以直接看他的详情。</p></div>'
    + '<div class="gw-tabs">'
    + '<button class="gw-tab ' + (tab === 'hero' ? 'on' : '') + '" data-tab="hero">🏅 英雄强度</button>'
    + '<button class="gw-tab ' + (tab === 'team' ? 'on' : '') + '" data-tab="team">👥 强队榜</button>'
    + '</div>' + body
    + '<p class="gw-lead" style="text-align:center;margin-top:4px">按当前版本自动计算 · 共 ' + HEROES.length + ' 位英雄</p>'
    + '</div>';
  pg.querySelectorAll('[data-tab]').forEach(function(b){ b.onclick = function(){ window.__GW_TAB = b.dataset.tab; PAGES.tier(); }; });
  pg.querySelectorAll('[data-hero]').forEach(function(b){ b.onclick = function(){ go('herodetail', b.dataset.hero); }; });
};

PAGES.guide = function(){
  renderTop('攻略指南', true);
  document.getElementById('page_guide').innerHTML = `
  <div class="card" style="display:flex;align-items:center;gap:10px">
    <div style="flex:1;min-width:0"><b>想知道现在谁最强？</b><div class="small">英雄强度榜 + 主流强队榜，按版本数值自动算。</div></div>
    <button class="btn" style="white-space:nowrap" onclick="go('tier')">看排行 ›</button>
  </div>
  <div class="card">
    <h2>核心玩法</h2>
    <p class="small mt8">敌人从右侧出怪口沿当前地图的行军路线冲向左侧城墙（有的地图 1 条直路，有的地图 3 条并进、带 U 形折返）。机关开火靠答题维持：答对一题，全场火力拉满（前四层 30 秒、更深层 22 秒，连对可叠加到 40 秒以上），并结算金币、对全场敌人打一发齐射；超过这个时长还不答题，机关会慢慢熄火（最低只剩 7% 火力），敌人还会加速冲城；能量也几乎不再自动回复，技能同样要等你答对才够劲。答错只扣 2 金币、连对清零，火力不会倒退；但一直不答对，机关就一路熄火，塔基本打不动。敌人摸到城墙就掉心，心掉光即失守。</p>
  </div>
  <div class="card">
    <h2>🏯 四类机关</h2>
    <p class="small mt8"><b>速射塔</b> 50 金币起 · 单体连射，满专精带暴击，主力输出。</p>
    <p class="small mt8"><b>群攻塔</b> 80 金币起 · 范围震荡，清理密集小怪。</p>
    <p class="small mt8"><b>减速塔</b> 70 金币起 · 减速控场，对中前段敌人挂减速。</p>
    <p class="small mt8"><b>阻拦塔</b> 100 金币起 · 阻挡最前敌人并持续掉血。</p>
    <p class="small mt8">每座塔可以升 3 次，升满后显示金色 MAX。</p>
  </div>
  <div class="card">
    <h2>⚙️ 敌人特性怎么打</h2>
    <p class="small mt8">第 5 层起敌人开始带特性，它们专门克制某一种输出方式：</p>
    <p class="small mt8"><b>技能盾 →</b> 技能先打盾、破盾才掉血，别把爆发全砸在盾上，用塔磨。</p>
    <p class="small mt8"><b>抗法伤 →</b> 技能伤害 -45%，这座场就要把塔养起来。</p>
    <p class="small mt8"><b>硬皮甲 →</b> 控一次就获得 2.5 秒免疫，冻结连不起来，改成"控住立刻爆发"。</p>
    <p class="small mt8"><b>分裂 →</b> 死后裂成两只小体，单点秒杀反向帮它刷数量，用范围清。</p>
    <p class="small mt8"><b>吸能量 →</b> 每秒吸走能量，优先集火它，否则技能根本转不起来。</p>
    <p class="small mt8"><b>叫帮手 →</b> 半血召两只随从，尽量在半血前用控制+爆发带走。</p>
    <p class="small mt8"><b>死后复活 →</b> 死后 45% 血复生一次，留一手第二段爆发。</p>
  </div>
  <div class="card">
    <h2>编队与技能</h2>
    <p class="small mt8">最多 3 名英雄上场，第一位是队长（耗 1× 能量与冷却）；其余队员也能放，但耗 <b>1.25×</b> 能量、冷却 <b>1.15×</b>，按钮上标 <b>·1.25×</b>。战斗中点亮英雄头像就能放技能。</p>
    <p class="small mt8"><b>能量</b>：上限 <b>240</b>，每秒回 <b>4</b>，<b>答对一题额外 +6</b>（连对每 2 连再多 +1，最多 +10）。每个技能按钮右下角的 <b>⚡数字</b> 就是它的能量价，灰底红字表示当前不够；技能强度越高价越贵、冷却越长（15~110 能量 / 20~55 秒）。</p>
    <p class="small mt8"><b>演出分级</b>：UR 全屏切入（立绘铺满＋技能名＋三道全线冲击波）、SSR 中幅切入（单道冲击波）、SR/R 左下小窗提示。过场约 1 秒内敌人原地定格，不会趁你看动画偷家。</p>
  </div>
  <div class="card">
    <h2>💰 经济</h2>
    <p class="small mt8">开局 260 金币起（层数越深金币越多，每深一层 +25）。答对题目、清波都会进账；答错扣 2 金币 + 连对清零。金币<b>只在局内造塔、升塔</b>用，打完不带走。</p>
    <p class="small mt8">${isMinorMode()?'<b>点券可以直接抽卡、买商城物品</b>。养成素材统一用「万象宝石」，经验卷轴喂英雄等级，碎片喂技能。':'<b>点券只有两个去处：商城购物、抽卡</b>，不再直接喂养成。局外养成各走各的材料：经验卷轴喂英雄历练等级、碎片喂技能、木材 + 矿石喂城墙与阶位突破、木材 + 属性结晶喂每 20 级的突破。'}</p>
  </div>
  ${isMinorMode()?`<div class="card">
    <h2>抽卡：点券直接抽</h2>
    <p class="small mt8">所有英雄在同一个池子里，限定英雄概率比普通五星更低；五星 80 抽保底，十连必有四星。打通新关卡还会随机送一张英雄卡。</p>
  </div>`:`<div class="card">
    <h2>抽卡：啤酒抽普通 · 红酒抽限定</h2>
    <p class="small mt8"><b>啤酒</b>（普通券）：常规池、特邀池通用，单抽 1 瓶、十连 9 瓶。</p>
    <p class="small mt8"><b>红酒</b>（限定券）：六个限定分池，按周轮流开放——高斯（周一至周三）、折枝（周四至周五）、戏命师·妄（周六至周日）。单抽 1 瓶、十连 9 瓶，池子关着时按钮不可点。</p>
    <p class="small mt8">概率：SSR/UR 0.8%（出时 50% 为池内 UP，歪一次下次必中）· SR 5.1% · R 60% · 碎片 30%，其余为点券。第 74 抽起软保底、80 抽硬保底，每个池子单独记保底计数、跨周累计。</p>
  </div>`}
  <div class="card">
    <h2>塔的攻击与回收</h2>
    <p class="small mt8">塔会自动<b>优先攻击最靠近城门的敌人</b>，不用手动设置。点塔可以升级，也能以 70% 价格回收换金币。</p>
    <p class="small mt8"><b>催战</b>：把下一波敌人提前叫来，立刻拿 20 金币，但场上压力更大。每一波只能催一次——缺钱时用它换节奏，稳的时候别乱按。</p>
  </div>
  <div class="card">
    <h2>连对与经济</h2>
    <p class="small mt8">连续答对会叠连击：金币从 +20 涨到最高 +50，塔的攻速加成时间也跟着延长、齐射伤害更高。答错一次连击清零。</p>
    <p class="small mt8">所以「先攒连击再放大招」是这局的核心节奏，而不是每题随便点。</p>
  </div>
  <div class="card">
    <h2>⚖️ 元素克制</h2>
    <p class="small mt8">四类机关各有属性：速射塔=理性、群攻塔=情感、减速塔=记忆、阻拦塔=理性。敌人图鉴里的「防御百分比」现在真的生效——打同属性目标会被减伤。</p>
    <p class="small mt8">敌人特性也开始起作用：💰偷金币、☠额外扣心、🛡减伤、♻回血、💢残血加速。看到一个带 🛡 的敌人，就该让另外两种属性的机关去处理它。</p>
  </div>
  <div class="card">
    <h2>材料与强化</h2>
    ${isMinorMode()?`
    <p class="small mt8"><b>万象宝石</b>：未成年模式的万能养成素材，城墙强化、英雄阶位突破、每 20 级突破都用它；通关、家园、错题和商城购买都能拿到。</p>
    <p class="small mt8"><b>经验卷轴</b>：英雄历练每升 1 级吃 1 张（Lv1~100）；5 张也能换 1 张英雄碎片。</p>
    <p class="small mt8"><b>英雄碎片</b>：英雄技能升级的唯一材料，打关胜利、抽到重复英雄都给；打通新关卡还会随机送一张英雄卡。</p>
    `:`
    <p class="small mt8"><b>木材 / 石矿</b>：城墙强化的主要材料（开局 3 条命 → 最多 6 条），后期还要铁矿。木材同时也是两种英雄突破的硬需求，基本什么时候都缺。</p>
    <p class="small mt8"><b>铁矿 / 铜矿 / 秘银矿</b>：英雄阶位突破 1~5 阶（配合木材），每阶攻击 +6%（满阶 +30%），后段需要铜矿、秘银。</p>
    <p class="small mt8"><b>经验卷轴</b>：英雄历练每升 1 级吃 1 张（Lv1~100），是英雄养成的主力消耗；5 张也能换 1 张英雄碎片。</p>
    <p class="small mt8"><b>属性结晶</b>：情感 / 理性 / 记忆三色，对应属性英雄每 20 级突破时消耗，推层和商城都能拿。</p>
    <p class="small mt8"><b>技能质变节点</b>：主动 Lv2 答对减技能冷却 1 秒、Lv4 技能期间答对追加齐射、Lv6 连对满 3 放技能威力 ×1.6；被动 Lv2 答对多回蓝、Lv4 每局 2 次答错不断连对、Lv8 技能冷却 -15%。这些不是数值堆叠，会直接改手感。</p>
    <p class="small mt8"><b>英雄碎片</b>：英雄入场 / 被动 / 决战 / 连携四类技能升级的唯一材料，打关胜利、抽到重复英雄都给；<b>经验卷轴</b>可 5 张换 1 张碎片，不再直接升级技能。</p>
    <p class="small mt8">来源：通关按层数掉落（层数越高，铁矿/铜矿/秘银越多），也可以在商城「购买」用点券补货。</p>
    `}
  </div>
  <div class="card">
    <h2>💾 存档</h2>
    <p class="small mt8">进度保存在本机浏览器（localStorage），同一台电脑、同一个浏览器打开就能接着玩。换浏览器或清缓存会丢档。</p>
  </div>
  <div class="card">
    <h2>⚙️ 数值口径</h2>
    <p class="small mt8">技能描述里的「造成 xx% 伤害」＝ 相当于英雄攻击力的 xx%。「每秒造成伤害」属于持续伤害，每秒结算一次。真实伤害无视属性防御。</p>
  </div>`;
};

/* ---------- 页面：账户 ---------- */
/* ---------- 账户信息页 ---------- */
/* ---------- 证件照头像包 / 场景名片包 ---------- */
const AV_ART = {
  gen_m:'@@A254@@',
  gen_f:'@@A255@@',
  yuyuan:'@@A256@@',
  ruibao:'@@A257@@',
  detective:'@@A258@@',
  archer:'@@A259@@',
  alchemist:'@@A750@@',
  missionary:'@@A261@@',
  king:'@@A262@@',
  unicorn:'@@A263@@',
  dragon:'@@A264@@',
  mermaid:'@@A265@@',
  wan:'@@A266@@',
  zhezhi:'@@A267@@',
  archimedes:'@@A268@@',
  qin:'@@A269@@',
  bomber:'@@A282@@',
  magician:'@@A283@@',
  poseidon:'@@A284@@',
  mecha:'@@A285@@',
  dracula:'@@A286@@',
  fairy:'@@A287@@',
  windwhisperer:'@@A288@@',
  cowboy:'@@A289@@',
  meteor:'@@A290@@',
  navigator:'@@A291@@',
  scorching:'@@A292@@',
  inquisitor:'@@A293@@',
  raphael:'@@A294@@',
  genie:'@@A295@@',
  heiran:'@@A747@@',
  mystic:'@@A297@@',
  suiren:'@@A298@@',
  xuenv:'@@A299@@',
  diangong:'@@A300@@',
  zhupaoshi:'@@A301@@',
  guanxing:'@@A302@@',
  shenghen:'@@A303@@',
  swordsman:'@@A746@@',
  shopkeeper:'@@A305@@',
  falconer:'@@A306@@',
  fengine:'@@A307@@',
  shiyiren:'@@A308@@',
  bell:'@@A309@@',
  ecko:'@@A310@@',
  bamboo:'@@A311@@',
  ash:'@@A312@@',
  pile:'@@A313@@',
  ranger:'@@A314@@',
  bellona:'@@A315@@',
  bulwark:'@@A316@@',
  liangtian:'@@A317@@',
  relic:'@@A318@@',   luban:'@@A764@@',   lumiere:'@@A408@@',   palasha:'@@A409@@',   michael:'@@A410@@',   hypatia:'@@A411@@',   nightwake:'@@A412@@',   hengji:'@@A413@@',   dagululu:'@@A414@@',   xingdou:'@@A415@@',   qingdeng:'@@A416@@',   feixian:'@@A417@@',   baihe:'@@A418@@',   zuchongzhi:'@@A419@@',   shuangsheng:'@@A420@@',   jiepai:'@@A421@@',   layi:'@@A422@@',   tiexiu:'@@A423@@',   caomengshi:'@@A424@@',   icarus:'@@A425@@',   pascal:'@@A426@@',   turing:'@@A427@@',   tuoyinjia:'@@A428@@',   yaolishi:'@@A429@@',   galileo:'@@A430@@',   zhushike:'@@A748@@',   mo:'@@A432@@',   muheng:'@@A433@@',   chuipaoren:'@@A434@@',   jianyingren:'@@A435@@',   kezishi:'@@A749@@',   moyaoshi:'@@A437@@',   penjingshi:'@@A438@@',   tingzhuzhe:'@@A439@@',   xiaocaifeng:'@@A440@@',   xiubujiang:'@@A441@@',   huoqishi:'@@A442@@',   zhongbiaojiang:'@@A443@@',   lingpaoyuan:'@@A444@@',   zhushenjiang:'@@A445@@',   dengyuzhe:'@@A446@@',   biluzhe:'@@A447@@',
  longjun:'@@A812@@',jiutail:'@@A813@@',leiming:'@@A814@@',canglong:'@@A815@@',weixiu:'@@A816@@',cuifeng:'@@A817@@',zhiyu:'@@A818@@',
  medusa:'@@A833@@',libai:'@@A834@@',huayin:'@@A835@@',starknight:'@@A836@@',magicalgirl:'@@A837@@',satan:'@@A838@@',qinglong:'@@A840@@',cybergirl:'@@A841@@',haiwang:'@@A842@@',chixiao:'@@A843@@',alice:'@@A844@@',kyogenshi:'@@A845@@',binder:'@@A846@@'
};
const CD_ART = {
  detective:'@@A270@@',
  archer:'@@A271@@',
  alchemist:'@@A272@@',
  missionary:'@@A273@@',
  king:'@@A274@@',
  unicorn:'@@A275@@',
  dragon:'@@A276@@',
  mermaid:'@@A277@@',
  wan:'@@A278@@',
  zhezhi:'@@A279@@',
  archimedes:'@@A280@@',
  qin:'@@A698@@',
  bomber:'@@A319@@',
  magician:'@@A320@@',
  poseidon:'@@A321@@',
  mecha:'@@A322@@',
  dracula:'@@A323@@',
  fairy:'@@A324@@',
  windwhisperer:'@@A700@@',
  cowboy:'@@A326@@',
  meteor:'@@A327@@',
  navigator:'@@A328@@',
  scorching:'@@A329@@',
  inquisitor:'@@A330@@',
  raphael:'@@A331@@',
  genie:'@@A332@@',
  heiran:'@@A333@@',
  mystic:'@@A334@@',
  suiren:'@@A335@@',
  xuenv:'@@A336@@',
  diangong:'@@A337@@',
  zhupaoshi:'@@A338@@',
  guanxing:'@@A339@@',
  shenghen:'@@A340@@',
  swordsman:'@@A341@@',
  shopkeeper:'@@A342@@',
  falconer:'@@A343@@',
  fengine:'@@A344@@',
  shiyiren:'@@A345@@',
  bell:'@@A692@@',
  ecko:'@@A347@@',
  bamboo:'@@A348@@',
  ash:'@@A349@@',
  pile:'@@A350@@',
  ranger:'@@A351@@',
  bellona:'@@A352@@',
  bulwark:'@@A353@@',
  liangtian:'@@A354@@',
  relic:'@@A355@@',
  cd_grp_a:'@@A356@@',
  cd_grp_b:'@@A357@@',
  cd_default:'@@A358@@',
  cd_l5:'@@A359@@',
  cd_l10:'@@A360@@',
  cd_l15:'@@A361@@',
  cd_l20:'@@A362@@',
  cd_task:'@@A363@@',
  cd_col20:'@@A364@@',
  cd_tre10:'@@A365@@',   luban:'@@A448@@',   lumiere:'@@A449@@',   palasha:'@@A450@@',   michael:'@@A695@@',   hypatia:'@@A452@@',   nightwake:'@@A697@@',   hengji:'@@A454@@',   dagululu:'@@A693@@',   xingdou:'@@A701@@',   qingdeng:'@@A699@@',   feixian:'@@A694@@',   baihe:'@@A691@@',   zuchongzhi:'@@A460@@',   shuangsheng:'@@A461@@',   jiepai:'@@A462@@',   layi:'@@A463@@',   tiexiu:'@@A464@@',   caomengshi:'@@A465@@',   icarus:'@@A466@@',   pascal:'@@A467@@',   turing:'@@A468@@',   tuoyinjia:'@@A469@@',   yaolishi:'@@A470@@',   galileo:'@@A471@@',   zhushike:'@@A472@@',   mo:'@@A473@@',   muheng:'@@A696@@',   chuipaoren:'@@A475@@',   jianyingren:'@@A476@@',   kezishi:'@@A477@@',   moyaoshi:'@@A478@@',   penjingshi:'@@A479@@',   tingzhuzhe:'@@A480@@',   xiaocaifeng:'@@A481@@',   xiubujiang:'@@A482@@',   huoqishi:'@@A483@@',   zhongbiaojiang:'@@A484@@',   lingpaoyuan:'@@A485@@',   zhushenjiang:'@@A486@@',   dengyuzhe:'@@A487@@',   biluzhe:'@@A488@@',
  longjun:'@@A819@@',jiutail:'@@A820@@',leiming:'@@A821@@',canglong:'@@A822@@',weixiu:'@@A823@@',cuifeng:'@@A824@@',zhiyu:'@@A825@@',
  medusa:'@@A847@@',libai:'@@A848@@',huayin:'@@A849@@',starknight:'@@A850@@',magicalgirl:'@@A851@@',satan:'@@A852@@',qinglong:'@@A854@@',cybergirl:'@@A855@@',haiwang:'@@A856@@',chixiao:'@@A857@@',alice:'@@A858@@',kyogenshi:'@@A859@@',binder:'@@A860@@',ruibao:'@@A861@@'
};
const CD_THUMB = {  alchemist:'@@A582@@', archer:'@@A583@@', archimedes:'@@A584@@', ash:'@@A585@@', baihe:'@@A702@@', bamboo:'@@A587@@', bell:'@@A703@@', bellona:'@@A589@@', biluzhe:'@@A590@@', bomber:'@@A591@@', bulwark:'@@A592@@', caomengshi:'@@A593@@', cd_col20:'@@A594@@', cd_default:'@@A595@@', cd_grp_a:'@@A596@@', cd_grp_b:'@@A597@@', cd_l10:'@@A598@@', cd_l15:'@@A599@@', cd_l20:'@@A600@@', cd_l5:'@@A601@@', cd_task:'@@A602@@', cd_tre10:'@@A603@@', chuipaoren:'@@A604@@', cowboy:'@@A605@@', dagululu:'@@A704@@', dengyuzhe:'@@A607@@', detective:'@@A608@@', diangong:'@@A609@@', dracula:'@@A610@@', dragon:'@@A611@@', ecko:'@@A612@@', fairy:'@@A613@@', falconer:'@@A614@@', feixian:'@@A705@@', fengine:'@@A616@@', galileo:'@@A617@@', genie:'@@A618@@', guanxing:'@@A619@@', heiran:'@@A620@@', hengji:'@@A621@@', huoqishi:'@@A622@@', hypatia:'@@A623@@', icarus:'@@A624@@', inquisitor:'@@A625@@', jianyingren:'@@A626@@', jiepai:'@@A627@@', kezishi:'@@A628@@', king:'@@A629@@', layi:'@@A630@@', liangtian:'@@A631@@', lingpaoyuan:'@@A632@@', luban:'@@A633@@', lumiere:'@@A634@@', magician:'@@A635@@', mecha:'@@A636@@', mermaid:'@@A637@@', meteor:'@@A638@@', michael:'@@A706@@', missionary:'@@A640@@', mo:'@@A641@@', moyaoshi:'@@A642@@', muheng:'@@A707@@', mystic:'@@A644@@', navigator:'@@A645@@', nightwake:'@@A708@@', palasha:'@@A647@@', pascal:'@@A648@@', penjingshi:'@@A649@@', pile:'@@A650@@', poseidon:'@@A651@@', qin:'@@A709@@', qingdeng:'@@A710@@', ranger:'@@A654@@', raphael:'@@A655@@', relic:'@@A656@@', scorching:'@@A657@@', shenghen:'@@A658@@', shiyiren:'@@A659@@', shopkeeper:'@@A660@@', shuangsheng:'@@A661@@', suiren:'@@A662@@', swordsman:'@@A663@@', tiexiu:'@@A664@@', tingzhuzhe:'@@A665@@', tuoyinjia:'@@A666@@', turing:'@@A667@@', unicorn:'@@A668@@', wan:'@@A669@@', windwhisperer:'@@A711@@', xiaocaifeng:'@@A671@@', xingdou:'@@A712@@', xiubujiang:'@@A673@@', xuenv:'@@A674@@', yaolishi:'@@A675@@', zhezhi:'@@A676@@', zhongbiaojiang:'@@A677@@', zhupaoshi:'@@A678@@', zhushenjiang:'@@A679@@', zhushike:'@@A680@@', zuchongzhi:'@@A681@@', longjun:'@@A826@@',jiutail:'@@A827@@',leiming:'@@A828@@',canglong:'@@A829@@',weixiu:'@@A830@@',cuifeng:'@@A831@@',zhiyu:'@@A832@@', medusa:'@@A862@@',libai:'@@A863@@',huayin:'@@A864@@',starknight:'@@A865@@',magicalgirl:'@@A866@@',satan:'@@A867@@',qinglong:'@@A869@@',cybergirl:'@@A870@@',haiwang:'@@A871@@',chixiao:'@@A872@@',alice:'@@A873@@',kyogenshi:'@@A874@@',binder:'@@A875@@',ruibao:'@@A876@@'  };
const AV_SYS = [
  {k:'sys_gm', art:'gen_m', nm:'将军 · 男', cond:'默认拥有'},
  {k:'sys_gf', art:'gen_f', nm:'将军 · 女', cond:'默认拥有'},
  {k:'pet_yuyuan', art:'yuyuan', nm:'桌宠 · 芋圆', cond:'默认拥有'},
  {k:'pet_ruibao', art:'ruibao', nm:'桌宠 · 瑞宝', cond:'默认拥有'},
];
const AV_PRESETS = [
  {k:'p1', e:'🛡️', nm:'守城盾', c:'linear-gradient(135deg,#A6DE8F,#4F9E5D)'},
  {k:'p2', e:'📖', nm:'速射塔',   c:'linear-gradient(135deg,#9FC0F2,#3F6FC4)'},
  {k:'p3', e:'🎼', nm:'音律',   c:'linear-gradient(135deg,#F2AAD2,#C2528C)'},
  {k:'p4', e:'🔥', nm:'烽火',   c:'linear-gradient(135deg,#FFC078,#E0642F)'},
  {k:'p5', e:'💎', nm:'秘宝',   c:'linear-gradient(135deg,#A6E6E2,#3F9FB0)'},
  {k:'p6', e:'🌙', nm:'夜月',   c:'linear-gradient(135deg,#CBBAF7,#6C53C0)'},
];
/* ---------- 熟练度 · 名片 · 头像框 ---------- */
const PROF_MAX = 10, PROF_PER = 3;   // 每上场 3 次算 1 级熟练度，10 级 = 30 次
function heroUses(id){ return ((D && D.heroUse) || {})[id] || 0; }
function heroProfLv(id){ return Math.min(PROF_MAX, Math.floor(heroUses(id) / PROF_PER)); }
function newbieAllDone(){
  try{ const done = taskDoneMap('n') || {}; return TASK_NEWBIE.every(t=>done[t.id]); }catch(e){ return false; }
}
function anyProfMax(){
  try{ return HEROES.some(h=>heroProfLv(h.id) >= PROF_MAX); }catch(e){ return false; }
}
function heroUseAdd(id){
  if(!id || !D) return;
  D.heroUse = D.heroUse || {};
  const before = heroProfLv(id);
  D.heroUse[id] = (D.heroUse[id] || 0) + 1;
  const after = heroProfLv(id);
  if(after > before){
    const h = HERO_MAP[id], nm = h ? h.name : '英雄';
    if(after === 5) toast(`${nm} 熟练度 Lv.5 · 再上 15 次解锁专属场景名片`);
    if(after === PROF_MAX) toast(`${nm} 熟练度满级 · 解锁专属场景名片`);
  }
}
const AV_UNLOCK = [
  {k:'a5', e:'🏹', c:'linear-gradient(135deg,#FFE1A6,#E0913F)', nm:'守城新星', cond:'推层到第 5 层', ok:()=>(D.highestLayer||1)>=5},
  {k:'a10',e:'⚔️', c:'linear-gradient(135deg,#C3DAF8,#4C6FB0)', nm:'百战之将', cond:'推层到第 10 层', ok:()=>(D.highestLayer||1)>=10},
  {k:'a15',e:'🐉', c:'linear-gradient(135deg,#A9E3DC,#2E7E86)', nm:'龙城守将', cond:'推层到第 15 层', ok:()=>(D.highestLayer||1)>=15},
  {k:'at', e:'📜', c:'linear-gradient(135deg,#EFD9B4,#A8793F)', nm:'任务达人', cond:'完成全部新手任务', ok:()=>newbieAllDone()},
  {k:'ap', e:'🎖️', c:'linear-gradient(135deg,#D6C6F5,#6C53C0)', nm:'默契搭档', cond:'任一英雄熟练度 10 级', ok:()=>anyProfMax()},
];
const FRAMES = [
  {id:'f1', nm:'旧木框', cond:'默认拥有', art:'@@A892@@', mark:'', css:'linear-gradient(135deg,#E8D2AC,#B08A55)', ok:()=>true},
  {id:'f2', nm:'藤蔓环', cond:'推层到第 5 层', art:'@@A893@@', mark:'🌿', css:'linear-gradient(135deg,#B7E4A2,#4E9E5B)', ok:()=>(D.highestLayer||1)>=5},
  {id:'f3', nm:'鎏金环', cond:'推层到第 10 层', art:'@@A894@@', mark:'✨', css:'linear-gradient(135deg,#FFE7A6,#C99A2E)', ok:()=>(D.highestLayer||1)>=10},
  {id:'f4', nm:'星轨环', cond:'任一英雄熟练度 10 级', art:'@@A895@@', mark:'🌟', css:'linear-gradient(135deg,#D3C6FA,#6C53C0)', ok:()=>anyProfMax()},
  {id:'f5', nm:'龙纹环', cond:'推层到第 20 层', art:'@@A896@@', mark:'🐉', css:'linear-gradient(135deg,#A8E1E8,#2F7F8C)', ok:()=>(D.highestLayer||1)>=20},
  {id:'f6', nm:'王冠环', cond:'完成全部新手任务', art:'@@A897@@', mark:'👑', css:'linear-gradient(135deg,#FFD98F,#D2601F)', ok:()=>newbieAllDone()},
];
function frameOf(id){ return FRAMES.find(f=>f.id===id) || FRAMES[0]; }
/* ---------- 名片线索手记（每张场景名片一句话，点开看） ---------- */
const HERO_NOTE = {
  detective:'结案报告写到第三页就停了。那杯咖啡凉了两次，线索还差最后一根线。',
  archer:'弓弦松了半寸，是昨晚没拉满。明天再校一次，就一次。',
  alchemist:'第七次蒸馏还是绿的。配方没错，是火太大——和上回一样。',
  missionary:'今天没有人来告解。我把蜡烛点了两支，一支留给会来的人。',
  king:'披风在这儿挂了三天。地图上那三个红圈，我还没决定先动哪一个。',
  mermaid:'贝壳梳子断了两根齿。是潮水太急，不是我不小心。',
  unicorn:'泉水今晚特别亮。我数过，光点一共 137 个，比昨天多一个。',
  dragon:'金币又少了一堆。不是我数错了，是它们总往底下沉。',
  bomber:'引线剪短了三寸，这样才响。图纸？图纸在火里。',
  magician:'今晚这场，第十三个观众会鼓掌。我数过每一场。',
  poseidon:'三叉戟放在这儿，谁也别碰。海会自己记账。',
  mecha:'左臂关节还有 0.3 毫米误差。修了六次，还是 0.3。',
  dracula:'月亮爬到窗棂第三格，我就该下楼了。酒杯已经温过。',
  fairy:'花蜜剩半杯，是留给那只迷路的蜂的。',
  windwhisperer:'风铃响了三声，说明西边的云走得比昨天慢。',
  cowboy:'威士忌剩最后一口，留给明早的准星。',
  meteor:'今晚的星图缺了一角——那颗不在天上，在我这儿。',
  navigator:'罗盘指北，可我总觉得偏了一度。船长说，一度也算错。',
  scorching:'手套又烧穿了。铁没红，是我心急。',
  inquisitor:'卷宗第 41 号还没判。火盆里的灰，比昨天厚了一层。',
  raphael:'羽毛落在杯沿上，我没拂。它自己会走。',
  wan:'镜子上有人用雾气写了四个字。我没擦，等它自己散。',
  genie:'灯擦了三下才亮。前两下，我在想该许什么愿。',
  zhezhi:'折的那枝樱花插在石灯里。风大，花瓣落在第三级台阶上。',
  heiran:'墨还没干，鹭鸟的腿少一笔。等天亮再补。',
  mystic:'法阵画到第七圈手抖了。重画的话，蜡烛不够。',
  suiren:'火种要压在灰底下，露出来就会被风吹灭。',
  xuenv:'冰玫瑰冻在第三年的冬天。花开的时候，我会知道。',
  diangong:'闸推上去会跳。不是线路的错，是这栋楼太老。',
  zhupaoshi:'第三发偏左两寸。风、药量，还是我的手？',
  guanxing:'今晚的星位记满了一页。老师说，记多了反而看不清。',
  shenghen:'盔甲擦到发亮，可圣痕还是不显。也许是心不静。',
  swordsman:'刀出鞘三寸，雨就停了。收回去，雨又下起来。',
  shopkeeper:'算盘珠卡在第七档。今天的账，多算了三文。',
  falconer:'鹰今天不肯落架。它比我早知道要变天。',
  archimedes:'黑板写满了，擦掉一半重来。支点还没找到。',
  fengine:'纸带卡在第四十八行。那个数字，机器算了整整一夜。',
  qin:'琴弦断了一根。断在第七徽，正好是我最常按的地方。',
  shiyiren:'今天拾到半面铜镜、一枚断箭，还有一只没有盖的茶壶。',
  bell:'铃铛挂在门口，风一来就响。我睡着的时候它替我守夜。',
  ecko:'喊了一声，山回了三声。第三声不太像我。',
  bamboo:'棋下到一半停了。白子还有一口气，我不忍心落。',
  ash:'火灭了。灰还是温的，说明它烧到了最后。',
  pile:'第七根桩打歪了。拔出来重打，土还是软的。',
  ranger:'脚印到河边就断了。它是过河了，还是回头了？',
  bellona:'鼓面裂了一道。补上还能打，只是声音会哑。',
  bulwark:'箭孔又多了三个。补墙的石头，明天得再去拉一车。',
  liangtian:'浑天仪转了三圈，星没动。是我记错了时辰。',
  relic:'拓片拓到第三张，纸破了。石上的字，比我想的深。',
  /* —— 41 位新角色名片线索手记 —— */
  luban:'刨花堆到脚踝，榫头还差半毫米。那只机关鸟的翅膀已经能抬起来了，就是还不会飞。',
  lumiere:'胶片接了三处，接痕在第七分钟。放映机的灯泡又暗了一点，我把它留给最后一幕。',
  palasha:'一双冰做的舞鞋，鞋尖已经裂了。碎掉的地方没有补，因为下一次旋转还要靠它。',
  michael:'盾面上的凹痕比昨天又多了一道。军旗没洗，油灯还亮着，换岗的人还没来。',
  hypatia:'沙盘上那条抛物线画歪了。擦了三次，最后一遍的顶点终于落在了该落的地方。',
  nightwake:'第三杯茶凉透了。窗帘缝里的光已经开始泛白，我还没有困。',
  hengji:'星图上钉了七枚小针，第七枚歪了。明天要考的那道题，我还没想好怎么提示。',
  dagululu:'钟沉在水下，指针还在走。链子松了一扣，海草从缝里长出来，没有人来收。',
  xingdou:'红线在北斗的第五颗星上系了个结。朱砂磨得太细，写在纸上的名字有点淡。',
  qingdeng:'六盏灯，六个人。香烧到只剩一寸，纸灰没扫——扫了，他们就找不到回来的路。',
  feixian:'断的是第三弦。断口很齐，不像断的，像被人掐断的。谱子停在那一页，没往后翻。',
  baihe:'三根鹤羽，插在清水盆边。白衣晾了半宿还没干，风是从西边来的。',
  zuchongzhi:'圆被割到第一千九百二十边。笔尖断了，墨也快干了，可还差一点点才够圆。',
  huayin:'第七排灯牌举反了。散场后我把那句应援词写在手心，第二天没洗掉。',
  shuangsheng:'两个话筒，一个人。第二遍唱到一半总会自己接上，我也不知道是谁在接。',
  jiepai:'节拍器摆到第七十二下。谱子上被铅笔戳出一个小洞，正好在休止符上。',
  layi:'翅膀是蜡做的，边缘已经开始化了。窗户开着，风一吹就要散——我想再看一次太阳。',
  tiexiu:'这把刀锈得比昨天更厉害，可它切东西反而更快了。锈不是病，是它自己在吃。',
  caomengshi:'被子掀开一半，枕头上还有凹痕。梦做到第三幕就断了，我不敢睡回去。',
  icarus:'十片羽毛，用蜂蜡一片片粘上去。桌上留了一小撮蜡屑，是今天下午掉的。',
  pascal:'赌注写在一张纸条背面，压在水杯底下。正面那行字我改了七遍，还是不敢念出来。',
  turing:'打字机卡在同一个字母上。纸卷上那行句子重复了十六次，我还是读不懂它想说什么。',
  tuoyinjia:'三张拓片压在砚台下，一张比一张薄。最厚的那张，是从最难打的怪物身上剥下来的。',
  yaolishi:'药煎到第二遍，颜色还是太深。旁边那杯清水是给自己准备的——三分毒，我记着。',
  galileo:'镜筒擦了三遍，最远那块城砖上的裂缝终于看清了。原来它早就裂了，只是没人往那边看。',
  zhushike:'秒针跳得比心跳快。桌上那只沙漏倒过来了，可时间没有跟着往回走。',
  mo:'房间里最响的东西是钟。我把钟摘了，现在只剩窗外那一点风声。',
  muheng:'木纹绕了五圈，今年的年轮比去年窄。再长两圈，就够做一根梁了。',
  chuipaoren:'最大的那个泡泡撑了四秒才破。配方改到第九版，我想让它撑到六秒。',
  jianyingren:'灯一灭，墙上那些影子就不肯下来了。皮影的关节松了，我用线重新绑了一遍。',
  kezishi:'石上的字刻到第七笔就停了。凿子钝了，那个「守」字的最后一横，还差一点。',
  moyaoshi:'紫烟冒到第三层就散了。瓶底沉淀的东西在动，像是有话要说。',
  penjingshi:'这棵松压了七年，才弯成这个样子。今天剪掉一枝，剪完就后悔了。',
  tingzhuzhe:'这张椅子坐了很久，木头上有一个浅浅的坑。我站起来之后，坑还在慢慢回弹。',
  xiaocaifeng:'人台上的裙子差最后一道锁边。线用完了，颜色对不上，只能等下一批布。',
  xiubujiang:'补了十一次的茶壶还能用。壶嘴那道裂缝里，藏着一层又一层旧胶。',
  huoqishi:'蜡烧到只剩一个圆。印章压在信封上，字是反的，可我知道它写的是什么。',
  zhongbiaojiang:'这台钟快了十一秒，我调了三次还是快。也许不是钟的问题，是我太急了。',
  lingpaoyuan:'秒表停在四十二秒三。跑道上那双鞋还摆着，鞋带没系——明天还要再跑一次。',
  zhushenjiang:'炉子烧了一整夜。第一块铁片敲出来的时候天刚好亮，火星落在雪上没有声音。',
  dengyuzhe:'灯塔的第四盏灯有点闪。我把灯芯剪了一截，现在它愿意亮了，虽然只亮一半。',
  biluzhe:'错题抄到第四十页。同一个知识点，我又写错了一次，红笔在页边画了个圈。',

};
function cardList(){
  const L = [
    {id:'cd_default', nm:'边境初望', kind:'默认', art:'cd_default', note:'第一次把旗子升上哨塔那天，风正好把旗吹直了。', cond:'默认拥有', bg:'linear-gradient(135deg,#CFE8B8,#7FB883 45%,#3F7A57)', ok:()=>true},
    {id:'cd_l5',  nm:'烽火初燃', kind:'成就', art:'cd_l5', note:'烽火一烧，十里的村子都看得见——这是守城人最不想点的那把火。', cond:'推层到第 5 层',  bg:'linear-gradient(135deg,#FFD9A0,#E58A4A 55%,#B4552C)', ok:()=>(D.highestLayer||1)>=5},
    {id:'cd_l10', nm:'十里长墙', kind:'成就', art:'cd_l10', note:'从东门楼走到西门楼要小半个时辰，每十步一盏灯，一盏都不能灭。', cond:'推层到第 10 层', bg:'linear-gradient(135deg,#CFE0F5,#5C82B8 55%,#2F4C74)', ok:()=>(D.highestLayer||1)>=10},
    {id:'cd_l15', nm:'铁壁雄关', kind:'成就', art:'cd_l15', note:'门闩要七个人才抬得动，落下去那一声，全城都听得见。', cond:'推层到第 15 层', bg:'linear-gradient(135deg,#DCD2C4,#8A7255 55%,#4A3A28)', ok:()=>(D.highestLayer||1)>=15},
    {id:'cd_l20', nm:'万军莫开', kind:'成就', art:'cd_l20', note:'箭插满了城墙根。天亮了，门一次也没有开。', cond:'推层到第 20 层', bg:'linear-gradient(135deg,#F5D6DE,#B45C77 55%,#6B2A3E)', ok:()=>(D.highestLayer||1)>=20},
    {id:'cd_task', nm:'新兵列阵', kind:'任务', art:'cd_task', note:'草人身上补了三十七个洞，才轮到你上墙。', cond:'完成全部新手任务', bg:'linear-gradient(135deg,#E9F3D8,#8FB45C 55%,#4A6B24)', ok:()=>newbieAllDone()},
    {id:'cd_col20', nm:'群英初聚', kind:'收集', art:'cd_col20', note:'长桌上的杯子越来越多，说明来的人越来越齐。', cond:'收集 20 位英雄', bg:'linear-gradient(135deg,#DDE9F8,#6E8FC0 55%,#3A5580)', ok:()=>(D.heroes||[]).length>=20},
    {id:'cd_tre10', nm:'探宝之人', kind:'收集', art:'cd_tre10', note:'地图上那个叉，是第三次才画准的。', cond:'收集 10 件宝物', bg:'linear-gradient(135deg,#F7E7C6,#C79A4E 55%,#7A551E)', ok:()=>Object.keys(D.treasures||{}).length>=10},
  ];
  const SET_A = ['detective','archer','alchemist','missionary','king'];
  const SET_B = ['wan','zhezhi','archimedes'];
  L.push({id:'cd_grp_a', nm:'边境旧档', kind:'套装', art:'cd_grp_a',
    cond:'凑齐 5 位守城旧部的名片',
    ok:()=>SET_A.every(id=>heroProfLv(id)>=PROF_MAX),
    prog:()=>SET_A.filter(id=>heroProfLv(id)>=PROF_MAX).length+'/5'});
  L.push({id:'cd_grp_b', nm:'月下三页', kind:'套装', art:'cd_grp_b',
    cond:'凑齐 3 位限定英雄的名片',
    ok:()=>SET_B.every(id=>heroProfLv(id)>=PROF_MAX),
    prog:()=>SET_B.filter(id=>heroProfLv(id)>=PROF_MAX).length+'/3'});
  HEROES.forEach(h=>{
    L.push({id:'ch_'+h.id, nm:h.name, kind:'英雄', hero:h.id, cond:'熟练度 10 级解锁', ok:()=>heroProfLv(h.id)>=PROF_MAX});
  });
  return L;
}
function cardOf(id){ const L = cardList(); return L.find(c=>c.id===id) || L[0]; }
function cdThumbUrl(k){ try{ return (typeof CD_THUMB!=='undefined' && CD_THUMB[k]) || ''; }catch(e){ return ''; } }
function cardStyle(c, small){
  if(c && c.art){
    const s2 = (small && cdThumbUrl(c.art)) || cdArtUrl(c.art);
    if(s2) return `background-image:linear-gradient(180deg,rgba(10,8,6,0) 42%,rgba(10,8,6,.55)),url('${s2}');background-size:cover;background-position:center`;
  }
  if(c && c.hero){
    const src = (small && cdThumbUrl(c.hero)) || cdArtUrl(c.hero);
    if(src) return `background-image:linear-gradient(180deg,rgba(10,8,6,0) 42%,rgba(10,8,6,.55)),url('${src}');background-size:cover;background-position:center`;
    return `background:linear-gradient(135deg,#E4D6BE,#8A7255 55%,#3A2E20)`;
  }
  return `background:${(c && c.bg) || 'linear-gradient(135deg,#CFE8B8,#3F7A57)'}`;
}
function avArtUrl(k){
  try{
    if(typeof AV_ART==='undefined') return '';
    if(AV_ART[k]) return AV_ART[k];
    var sy=(typeof AV_SYS!=='undefined')?AV_SYS.find(function(x){return x.k===k;}):null;
    if(sy && AV_ART[sy.art]) return AV_ART[sy.art];
  }catch(e){}
  return '';
}
function cdArtUrl(k){ try{ return (typeof CD_ART!=='undefined' && CD_ART[k]) || ''; }catch(e){ return ''; } }
function heroAvaUrl(id){ const h = HERO_MAP[id]; const a = avArtUrl(id); return a || (h ? heroThumbSrc(h) : ''); }
function avatarInner(size){
  size = size || 40;
  const av = (D && D.avatar) || 'p1';
  if(av.indexOf('data:image') === 0){
    return `<img src="${av}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;display:block">`;
  }
  const direct = avArtUrl(av);
  if(direct) return `<img src="${direct}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;object-position:center 50%;display:block">`;
  if(av.indexOf('h_') === 0){
    const h = HERO_MAP[av.slice(2)], src = h ? heroAvaUrl(h.id) : '';
    if(src) return `<img src="${src}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;object-position:center 50%;display:block">`;
  }
  const p = AV_PRESETS.find(x=>x.k===av) || AV_UNLOCK.find(x=>x.k===av) || AV_PRESETS[0];
  return `<span style="width:${size}px;height:${size}px;border-radius:50%;background:${p.c};display:flex;align-items:center;justify-content:center;font-size:${Math.round(size*0.46)}px;line-height:1">${p.e || (p.nm||'?').slice(0,1)}</span>`;
}
function frameAvatarHTML(f, size){
  size = size || 52;
  const img = f && f.art ? `<img class="frframe" src="${f.art}" alt="">` : '';
  return `<span class="frframewrap" style="width:${size}px;height:${size}px">${img}<span class="fravatar">${avatarInner(Math.round(size*0.76))}</span></span>`;
}
function avatarHTML(size){
  size = size || 46;
  const f = frameOf(D && D.frame);
  return frameAvatarHTML(f, size);
}
function avaList(){
  const L = AV_SYS.map(p=>({k:p.k, grp:'sys', img:avArtUrl(p.art), nm:p.nm, cond:p.cond, ok:()=>true}));
  AV_PRESETS.forEach(p=>L.push({k:p.k, grp:'mark', e:p.e, c:p.c, nm:'徽记 · '+p.nm, cond:'默认拥有', ok:()=>true}));
  AV_UNLOCK.forEach(u=>L.push({k:u.k, grp:'ach', e:u.e, c:u.c, nm:u.nm, cond:u.cond, ok:u.ok}));
  (D.heroes||[]).forEach(id=>{
    const h = HERO_MAP[id]; if(!h) return;
    L.push({k:'h_'+id, grp:'hero', img:heroAvaUrl(id), nm:h.name, cond:'抽到即解锁', ok:()=>true, hasArt:!!avArtUrl(id)});
  });
  return L;
}
function avaCell(a){
  const eq = (D.avatar||'p1') === a.k;
  const inner = a.img ? `<img src="${a.img}" alt="">` : `<span style="background:${a.c}">${a.e || (a.nm||'?').slice(0,1)}</span>`;
  return `<button class="avcell ${a.ok()?'':'lock'} ${eq?'on':''}" data-av="${a.k}" ${a.ok()?'':'disabled'}>
        <span class="avring">${inner}</span>
        <div class="avnm">${a.nm}${eq?' · 使用中':''}</div>
        <div class="avcond">${a.ok()?(eq?'':'点击使用'):a.cond}</div>
      </button>`;
}
let PROF_TAB = 'card';
function profCellCard(c){
  const un = c.ok(), eq = (D.card || 'cd_default') === c.id;
  const tag = `<span>${c.kind==='套装' ? '套装 · '+c.nm : c.nm}</span>`;
  const sym = (!c.hero && !c.art && c.sym) ? `<b class="cdsym">${c.sym}</b>` : '';
  const sub = un ? (eq ? '使用中' : '点击查看') : (c.prog ? `${c.cond}（${c.prog()}）` : c.cond);
  return `<button class="cdcell ${un?'':'lock'} ${eq?'on':''} ${c.art?'set':''}" data-cd="${c.id}">
    <div class="cdmin" style="${cardStyle(c,1)}">${sym}${tag}</div>
    <div class="cdnm">${c.nm}${eq?' · 已装备':''}</div>
    <div class="cdcond">${sub}</div>
  </button>`;
}
function showCardWall(){
  const L = cardList().filter(c=>c.ok());
  if(!L.length){ toast('还没有解锁任何名片'); return; }
  const mask = document.createElement('div');
  mask.className='wallmask'; mask.id='wallMask';
  mask.innerHTML = `<div class="wallhd"><h2>名片墙</h2><div class="small">${(D.name||'将军')} · Lv.${D.level||1} · 已集 ${L.length} 张</div></div>
    <div class="wallbd"><div class="wallgrid">${L.map((c,i)=>`<div class="wallcard" style="transform:rotate(${((i*37)%9)-4}deg);${cardStyle(c)}">${c.sym?`<b class="wallsym">${c.sym}</b>`:''}<span>${c.nm}</span></div>`).join('')}</div></div>
    <div class="wallft"><button class="btn" id="wallSave">存成图片</button><button class="btn secondary" id="wallClose">收起</button></div>`;
  document.body.appendChild(mask);
  document.getElementById('wallClose').onclick=()=>mask.remove();
  document.getElementById('wallSave').onclick=()=>cardWallSave(L);
}
function _ldImg(src){
  return new Promise(res=>{ if(!src) return res(null); const im=new Image(); im.onload=()=>res(im); im.onerror=()=>res(null); im.src=src; });
}
function cardWallSave(L){
  const cols=3, cw=330, ch=220, gap=18, pad=44, head=124, foot=64;
  const rows=Math.ceil(L.length/cols);
  const W=pad*2+cols*cw+(cols-1)*gap, H=head+rows*(ch+gap)+foot;
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const x=cv.getContext('2d');
  const g=x.createLinearGradient(0,0,0,H); g.addColorStop(0,'#FBF3E2'); g.addColorStop(1,'#EEE0C4');
  x.fillStyle=g; x.fillRect(0,0,W,H);
  x.fillStyle='#4A3A28'; x.font='bold 44px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  x.fillText('我的名片墙', pad, 80);
  x.fillStyle='#8A7255'; x.font='22px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  x.fillText(`${D.name||'将军'} · Lv.${D.level||1} · 已集 ${L.length} 张`, pad, 112);
  (async()=>{
    for(let i=0;i<L.length;i++){
      const c=L[i], r=Math.floor(i/cols), col=i%cols;
      const cx=pad+col*(cw+gap), cy=head+r*(ch+gap);
      const src = c.hero ? cdArtUrl(c.hero) : (c.art ? cdArtUrl(c.art) : '');
      const im = await _ldImg(src);
      x.save();
      x.beginPath(); x.roundRect(cx,cy,cw,ch,16); x.clip();
      if(im){ x.drawImage(im,cx,cy,cw,ch); }
      else {
        const cols=((c.bg||'').match(/#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\)/g)||['#E4D6BE','#8A7255']);
        const gg=x.createLinearGradient(cx,cy,cx+cw,cy+ch);
        cols.forEach((cl,i2)=>gg.addColorStop(i2/Math.max(1,cols.length-1), cl));
        x.fillStyle=gg; x.fillRect(cx,cy,cw,ch);
        if(c.sym){ x.font='72px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign='center'; x.globalAlpha=.45; x.fillText(c.sym, cx+cw/2, cy+ch/2+14); x.globalAlpha=1; x.textAlign='left'; }
      }
      const ov=x.createLinearGradient(0,cy+ch*0.4,0,cy+ch); ov.addColorStop(0,'rgba(10,8,6,0)'); ov.addColorStop(1,'rgba(10,8,6,.62)');
      x.fillStyle=ov; x.fillRect(cx,cy,cw,ch);
      x.restore();
      x.fillStyle='#fff'; x.font='bold 23px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
      x.fillText(c.nm, cx+16, cy+ch-18);
    }
    x.fillStyle='#A08B6A'; x.font='18px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
    x.fillText('边境守城 · 名片收藏', pad, H-26);
    cv.toBlob(b=>{
      const a=document.createElement('a'); a.href=URL.createObjectURL(b);
      a.download='边境守城_名片墙.png'; a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),4000); toast('已存到下载文件夹');
    },'image/png');
  })();
}
function showCardGap(){
  const owned = HEROES.filter(h=>(D.heroes||[]).includes(h.id));
  const lack = owned.filter(h=>heroProfLv(h.id) < PROF_MAX)
    .map(h=>({h, lv:heroProfLv(h.id), need:PROF_MAX*PROF_PER - heroUses(h.id)}))
    .sort((a,b)=> b.lv-a.lv || a.need-b.need);
  modal(`<h2>名片缺口</h2>
   <p class="small">名片要练到熟练度 10 级（上场 30 次）才送。下面按熟练度从高到低排，先挑离得最近的几位上场。</p>
   <div class="gaplist">${lack.length ? lack.map(x=>`<div class="gaprow"><img src="${heroAvaUrl(x.h.id)}" alt=""><div><div class="gnm">${x.h.name}</div><div class="small">Lv.${x.lv}/10 · 还差 ${x.need} 次上场</div></div></div>`).join('') : '<p class="small mt8">已拥有的英雄名片全部集齐了。</p>'}</div>
   <div class="row mt12"><button class="btn" onclick="closeModal();go('setup')">去编队刷熟练度</button><button class="btn ghost" onclick="closeModal()">关掉</button></div>`);
}
function showCardDetail(id){
  const c = cardOf(id), un = c.ok(), eq = (D.card||'cd_default')===c.id;
  const h = c.hero ? HERO_MAP[c.hero] : null;
  const note = h ? (HERO_NOTE[h.id] || '') : (c.note || '');
  modal(`<h2>${c.nm}</h2>
   <div class="cdbig" style="${cardStyle(c)}">${note?`<button class="cddot" id="cdDot" title="看一眼线索"></button>`:''}</div>
   <p class="small">${c.kind} · ${un ? '已解锁' : c.cond}${(c.prog && !un) ? `（${c.prog()}）` : ''}</p>
   ${note ? `<div class="cdnote" id="cdNote" style="display:none">「${note}」</div>` : ''}
   <div class="row mt12">
     ${un && !eq ? `<button class="btn" id="cdEq">装备这张</button>` : `<button class="btn ghost" onclick="closeModal()">${eq?'正在使用':'还没解锁'}</button>`}
     <button class="btn secondary" onclick="closeModal()">关闭</button>
   </div>`);
  const dot = document.getElementById('cdDot');
  if(dot) dot.onclick = ()=>{ const n2=document.getElementById('cdNote'); if(n2){ n2.style.display='block'; dot.style.display='none'; } };
  const b = document.getElementById('cdEq');
  if(b) b.onclick = ()=>{ D.card = c.id; writeSaveData(currentSaveId(), D); closeModal(); PAGES.profile(); toast('已换上「'+c.nm+'」'); };
}
PAGES.profile = function(){
  renderTop('名片与装饰', true);
  const cur = cardOf(D.card || 'cd_default');
  const tabs = `<div class="tabs">
    <button class="tab ${PROF_TAB==='card'?'on':''}" data-ptab="card">📇 名片</button>
    <button class="tab ${PROF_TAB==='ava'?'on':''}" data-ptab="ava">🖼️ 头像</button>
    <button class="tab ${PROF_TAB==='frame'?'on':''}" data-ptab="frame">⭕ 头像框</button>
  </div>`;
  const preview = `<div class="pcard small" style="${cardStyle(cur)}">
    <div class="pshade"></div>
    <div class="pcont">
      ${frameAvatarHTML(frameOf(D.frame||'f1'), 52)}
      <div class="pinfo">
        <div class="pnm" style="font-size:17px">${D.name}</div>
        <div class="psb">Lv.${D.level} · 最高第 ${D.highestLayer} 层</div>
      </div>
    </div>
    <div class="pfoot"><span class="pcnm">📇 ${cur.nm}</span><span class="pcsrc">来源：${cur.cond}</span></div>
  </div>`;
  let body = '';
  if(PROF_TAB === 'card'){
    const L = cardList();
    const main = L.filter(c=>!c.hero && c.kind!=='套装');
    const sets = L.filter(c=>c.kind==='套装');
    const heroes = L.filter(c=>c.hero && (D.heroes||[]).includes(c.hero));
    const ownedH = HEROES.filter(h=>(D.heroes||[]).includes(h.id));
    const fullN = ownedH.filter(h=>heroProfLv(h.id)>=PROF_MAX).length;
    body = `<div class="cdbar">
      <span class="small">英雄名片已集 <b>${fullN}</b> / ${ownedH.length}</span>
      <span class="row" style="gap:8px">
        <button class="btn ghost sm" id="cdWall">名片墙</button>
        <button class="btn ghost sm" id="cdGap" ${ownedH.length? '':'disabled'}>看缺口 ›</button>
      </span>
    </div>
    <div class="secttitle">套装名片 <span class="accsmall">集齐整组的专属名片才给</span></div>
    <div class="cdgrid">${sets.map(profCellCard).join('')}</div>
    <div class="secttitle">成就 · 任务 · 收集</div>
    <div class="cdgrid">${main.map(profCellCard).join('')}</div>
    <div class="secttitle">英雄名片 <span class="accsmall">熟练度 10 级解锁 · 场景不含人物 · 只列已拥有</span></div>
    ${heroes.length ? `<div class="cdgrid">${heroes.map(profCellCard).join('')}</div>`
      : `<div class="card small">还没有已获得的英雄。去商城抽卡，或者推层攒碎片。</div>`}`;
  } else if(PROF_TAB === 'ava'){
    const L = avaList();
    const G = (t, s2) => `<div class="secttitle">${t} <span class="accsmall">${s2}</span></div>`;
    const g = k => L.filter(a=>a.grp===k);
    const cellOf = k => `<div class="avg2">${g(k).map(avaCell).join('')}</div>`;
    body = `<div class="card small">头像都是证件照式的正脸像。将军男女形象与桌宠芋圆、瑞宝默认可用；<b>抽到哪位英雄就自动得到他的头像</b>，不用练熟练度；熟练度满 10 级才送这位英雄的专属场景名片。</div>`
      + G('🎖 将军与桌宠','默认拥有') + cellOf('sys')
      + G('🔰 将军徽记','默认拥有') + cellOf('mark')
      + G('🏅 成就头像','推层 / 任务解锁') + cellOf('ach')
      + (g('hero').length ? G('🦸 英雄头像','抽到即自动解锁 · 只列已拥有') + cellOf('hero')
        : G('🦸 英雄头像','抽到即自动解锁') + `<div class="card small">还没有英雄。去商城抽卡，或者推层攒碎片。</div>`);
  } else {
    body = `<div class="card small">头像框会套在头像外面，账户页和首页都会显示。</div>
    <div class="frcellgrid">${FRAMES.map(f=>{
      const eq = (D.frame||'f1') === f.id;
      return `<button class="frcell ${f.ok()?'':'lock'} ${eq?'on':''}" data-fr="${f.id}" ${f.ok()?'':'disabled'}>
        ${frameAvatarHTML(f, 62)}
        <div class="frnm">${f.nm}${eq?' · 使用中':''}</div>
        <div class="frcond">获取渠道：${f.cond}${f.ok()&&!eq?' · 点击使用':''}</div>
      </button>`;
    }).join('')}</div>`;
  }
  document.getElementById('page_profile').innerHTML = tabs + preview + body;
  document.querySelectorAll('[data-ptab]').forEach(b=>b.onclick=()=>{ PROF_TAB = b.dataset.ptab; PAGES.profile(); });
  const gapBtn = document.getElementById('cdGap');
  if(gapBtn) gapBtn.onclick = showCardGap;
  const wallBtn = document.getElementById('cdWall');
  if(wallBtn) wallBtn.onclick = showCardWall;
  document.querySelectorAll('[data-cd]').forEach(b=>b.onclick=()=> showCardDetail(b.dataset.cd));
  document.querySelectorAll('[data-av]').forEach(b=>b.onclick=()=>{
    D.avatar = b.dataset.av; writeSaveData(currentSaveId(), D); PAGES.profile(); toast('头像已更换');
  });
  document.querySelectorAll('[data-fr]').forEach(b=>b.onclick=()=>{
    const f = frameOf(b.dataset.fr);
    if(!f.ok()){ toast('还没解锁：' + f.cond); return; }
    D.frame = f.id; writeSaveData(currentSaveId(), D); PAGES.profile(); toast('已换上「' + f.nm + '」');
  });
};

function accAge(){
  const bd = D && D.birthday;
  if(!bd) return null;
  const b = new Date(bd + 'T00:00:00');
  if(isNaN(b.getTime())) return null;
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  const m = n.getMonth() - b.getMonth();
  if(m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
  return a >= 0 && a < 130 ? a : null;
}
// 按生日计算周岁年龄
function ageFromBirth(bd){
  if(!bd) return null;
  const b = new Date(bd + 'T00:00:00');
  if(isNaN(b.getTime())) return null;
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  const m = n.getMonth() - b.getMonth();
  if(m < 0 || (m === 0 && n.getDate() < b.getDate())) a--;
  return a >= 0 && a < 130 ? a : null;
}
// 满 18 岁为成年（注册时强制身份验证）
function isAdultAge(bd){ const a = ageFromBirth(bd); return a !== null && a >= 18; }
// 游玩模式由注册时的生日身份锁定，不允许手动切换：满 18 进成年，否则未成年
function isAdultMode(){ return !!(D && D.ageMode === 'adult'); }
function isMinorMode(){ return !isAdultMode(); }
function accHash(t){
  let h = 5381;  for(let i=0;i<t.length;i++) h = ((h*33) ^ t.charCodeAt(i)) >>> 0;
  return 'p' + h.toString(36);
}
function accPickAvatar(){
  const cur = (D.avatar||'p1');
  modal(`<h2>更换头像</h2>
  <p class="small">可以选一个将军徽记，也可以拍照或从相册里选一张。</p>
  <div class="avgrid mt12">
    ${AV_SYS.map(p=>`<button class="avpick ${cur===p.k?'on':''}" data-avp="${p.k}"><span style="background:none"><img src="${avArtUrl(p.art)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block"></span></button>`).join('')}
    ${AV_PRESETS.map(p=>`<button class="avpick ${cur===p.k?'on':''}" data-avp="${p.k}"><span style="background:${p.c}">${p.e || p.nm.slice(0,1)}</span></button>`).join('')}
  </div>
  <input type="file" id="avCam" accept="image/*" capture="environment" style="display:none">
  <input type="file" id="avLib" accept="image/*" style="display:none">
  <div class="row mt12">
    <button class="btn orange" id="avShot">📷 拍照</button>
    <button class="btn secondary" id="avFile">🖼️ 图库</button>
    <button class="btn ghost" onclick="closeModal()">取消</button>
  </div>
  <div class="row mt8"><button class="btn ghost sm" id="avMore">🏅 更多头像 / 头像框 ›</button></div>`);
  document.getElementById('avMore').onclick = ()=>{ closeModal(); PROF_TAB = 'ava'; go('profile'); };
  document.querySelectorAll('[data-avp]').forEach(b=>b.onclick=()=>{
    D.avatar = b.dataset.avp; writeSaveData(currentSaveId(), D); closeModal(); PAGES.account(); toast('头像已更换');
  });
  document.getElementById('avShot').onclick = ()=>document.getElementById('avCam').click();
  document.getElementById('avFile').onclick = ()=>document.getElementById('avLib').click();
  ['avCam','avLib'].forEach(id=>{
    const inp = document.getElementById(id);
    inp.onchange = ()=>{
      const f = inp.files && inp.files[0];
      if(!f) return;
      if(!/^image\//.test(f.type)){ toast('请选择图片文件'); return; }
      const fr = new FileReader();
      fr.onload = ()=>{
        const img = new Image();
        img.onload = ()=>{
          try{
            const S = 320, cv = document.createElement('canvas');
            cv.width = S; cv.height = S;
            const g = cv.getContext('2d');
            const r = Math.max(S/img.width, S/img.height);
            const w = img.width*r, h = img.height*r;
            g.drawImage(img, (S-w)/2, (S-h)/2, w, h);
            D.avatar = cv.toDataURL('image/jpeg', 0.82);
            writeSaveData(currentSaveId(), D);
            closeModal(); PAGES.account(); toast('头像已更新');
          }catch(e){ toast('这张图处理不了，换一张试试'); }
        };
        img.onerror = ()=>toast('图片读取失败');
        img.src = fr.result;
      };
      fr.readAsDataURL(f);
    };
  });
}
function accRename(){
  const card = matHave('rename') || 0;
  modal(`<h2>修改昵称</h2>
  <p class="small">改名要用 1 张「改名卡」（现有 ${card} 张）。商城 600 点券一张，任务和邮件也会送。</p>
  <input id="rnInput" maxlength="8" placeholder="2~8 个字" value="${D.name}" style="margin-top:12px">
  <div class="row mt16">
    <button class="btn secondary" onclick="closeModal()">取消</button>
    <button class="btn orange" id="rnOk" ${card>0?'':'disabled'}>确认改名</button>
  </div>
  ${card>0?'':'<p class="small mt8" style="color:#c9483c">没有改名卡，先去商城买一张。</p>'}`);
  const ok = document.getElementById('rnOk');
  if(ok) ok.onclick = ()=>{
    const v = (document.getElementById('rnInput').value||'').trim();
    if(v.length < 2 || v.length > 8){ toast('昵称要 2~8 个字'); return; }
    if(isTeacherName(v)){ toast('这个名字不能用'); return; }
    if(v === D.name){ toast('和现在的昵称一样'); return; }
    if(!matSpend({rename:1})){ toast('改名卡不足'); return; }
    D.name = v; writeSaveData(currentSaveId(), D); closeModal(); PAGES.account(); renderRes();
    toast('昵称已改为 ' + v);
  };
}
function accPwd(){
  const has = !!D.pwd;
  modal(`<h2>${has?'修改密码':'设置密码'}</h2>
  <p class="small">密码只保存在本机存档里，用来防止别人误清空进度。${has?'需要先输入现在的密码。':''}</p>
  ${has?'<input id="pwOld" type="password" placeholder="现在的密码" style="margin-top:12px">':''}
  <input id="pwNew" type="password" placeholder="新密码（4~8 位数字）" inputmode="numeric" maxlength="8" style="margin-top:${has?'8px':'12px'}">
  <input id="pwNew2" type="password" placeholder="再输一次" style="margin-top:8px">
  <div class="row mt16">
    <button class="btn secondary" onclick="closeModal()">取消</button>
    <button class="btn orange" id="pwOk">确认</button>
  </div>`);
  document.getElementById('pwOk').onclick = ()=>{
    if(has){
      const o = (document.getElementById('pwOld').value||'');
      if(accHash(o) !== D.pwd){ toast('原密码不对'); return; }
    }
    const a = (document.getElementById('pwNew').value||'').trim();
    const b = (document.getElementById('pwNew2').value||'').trim();
    if(!pwdOk(a)){ toast('新密码 4~8 位数字'); return; }
    if(a !== b){ toast('两次输入不一致'); return; }
    D.pwd = accHash(a); writeSaveData(currentSaveId(), D); accSetMetaPwd(currentSaveId(), accHash(a)); closeModal(); PAGES.account();
    toast('密码已更新');
  };
}
function accNeedPwd(then){
  if(!D.pwd){ then(); return; }
  modal(`<h2>输入密码</h2>
  <p class="small">这个存档设了密码，先验证一下。</p>
  <input id="pwChk" type="password" placeholder="存档密码" style="margin-top:12px">
  <div class="row mt16">
    <button class="btn secondary" onclick="closeModal()">取消</button>
    <button class="btn danger" id="pwGo">确定</button>
  </div>`);
  document.getElementById('pwGo').onclick = ()=>{
    const v = (document.getElementById('pwChk').value||'');
    if(accHash(v) !== D.pwd){ toast('密码不对'); return; }
    closeModal(); then();
  };
}
PAGES.account = function(){
  renderTop('账户信息', true);
  const age = accAge();
  const owned = (D.heroes||[]).slice();
  const all = HEROES.slice().sort((a,b)=>{
    const oa = owned.includes(a.id)?1:0, ob = owned.includes(b.id)?1:0;
    if(oa !== ob) return ob - oa;
    return (b.star||0) - (a.star||0);
  });
  const have = D.treasures || {};
  const gotT = TREASURES.filter(t=>have[t.id]).length;
  const need = expNeed(D.level);
  const curCard = cardOf(D.card || 'cd_default');
  const pct = Math.min(100, Math.round((D.exp||0) / Math.max(1,need) * 100));
  const tSorted = TREASURES.slice().sort((a,b)=>{
    const oa = have[a.id]?1:0, ob = have[b.id]?1:0;
    if(oa !== ob) return ob - oa;
    return 0;
  });
  document.getElementById('page_account').innerHTML = `
  <div class="pcard" style="${cardStyle(curCard)}">
    <div class="pshade"></div>
    <div class="pcont">
      <button class="accavabtn" id="accAva">${avatarHTML(68)}<span class="acccam">📷</span></button>
      <div class="pinfo">
        <div class="pnm">${D.name}<button class="accpen" id="accRename">✏️ 改名</button></div>
        <div class="psb">Lv.${D.level} · 最高第 ${D.highestLayer} 层 · 英雄 ${owned.length} 位</div>
        <div class="pxp"><i style="width:${pct}%"></i></div>
        <div class="pxpt">经验 ${D.exp||0} / ${need}</div>
      </div>
    </div>
    <div class="pfoot">
      <span class="pcnm">📇 ${curCard.nm}</span>
      <button class="pbtn" id="accCard">更换名片 ›</button>
    </div>
  </div>
  <div class="card">
    <div style="font-weight:800;font-size:14px">🔊 音效</div>
    <div class="small mt8" style="color:#8b7a62;line-height:1.7">答题对错、开火、破城、抽卡都有声音，全部现场合成，不占游戏体积。觉得吵可以关掉。</div>
    <div class="row mt8">
      <button class="btn" style="flex:1" id="sfxToggle">音效：开</button>
      <button class="btn secondary" style="flex:1" id="sfxS">小</button>
      <button class="btn secondary" style="flex:1" id="sfxM">中</button>
      <button class="btn secondary" style="flex:1" id="sfxL">大</button>
    </div>
  </div>
  <div class="card">
    <div style="font-weight:800;font-size:14px">🎮 游玩模式</div>
    <div class="small mt8" style="color:#8b7a62;line-height:1.7">
      当前：<b>${isAdultMode() ? '🧑 成年模式' : '🧒 未成年模式'}</b>（${isAdultMode() ? '免答题，机关常驻火力、能量自回' : '答题驱动战斗，纯答题也能过关'}）<br>
      ${IS_TEACHER()?`<div class="row mt8">
        <button class="btn ${isAdultMode()?'orange':'secondary'}" style="flex:1" id="modeAdult">🧑 成年模式</button>
        <button class="btn ${isMinorMode()?'orange':'secondary'}" style="flex:1" id="modeMinor">🧒 未成年模式</button>
      </div><p class="small mt8" style="color:#c07a1e">测试账户：可自由切换两种模式进行测试。</p>`:`模式由注册时的身份验证锁定，进入游戏后不可切换。`}
    </div>
  </div>
  <div class="card">
    <div style="font-weight:800;font-size:14px">☁️ 班级云（可选 · 需要老师开服务器）</div>
    <div class="small mt8" style="color:#8b7a62;line-height:1.7">老师在自己电脑上开一个小服务，全班就能共用存档、互赠礼物、老师看班级数据。<b>没开也没关系</b>，上面「备份 / 换设备」一样能搬存档。</div>
    <div class="row mt8">
      <button class="btn secondary" style="flex:1" id="accCloud">☁️ 进入班级云</button>
      <button class="btn secondary" style="flex:1" id="accPeers">👫 同学互赠</button>
    </div>
  </div>
  <div class="card">
    <div style="font-weight:800;font-size:14px">🔄 备份 / 换设备</div>
    <div class="small mt8" style="color:#8b7a62;line-height:1.7">换手机、换电脑时把进度搬过去；也建议每周存一份留底。不需要服务器。</div>
    <div class="row mt8">
      <button class="btn" style="flex:1" id="accTransfer">📤 导出换机码</button>
      <button class="btn secondary" style="flex:1" id="accImport">📥 导入</button>
    </div>
  </div>
  <div class="card" style="display:flex;gap:10px;align-items:center;justify-content:space-between">
    <div>
      <div style="font-weight:800;font-size:14px">👤 账号</div>
      <div class="small" style="color:#8b7a62">当前：${D.name}${cloudReady()?' · ☁️ 已连接':' · 🚪 单机'}</div>
    </div>
    <button class="btn secondary" id="accSwitch">切换账号</button>
  </div>
  <div class="card">
    <div class="accrow"><span class="acck">年级</span>
      <select id="accGrade" style="flex:1">
        ${[1,2,3,4,5,6].map(g=>`<option value="${g}" ${(D.question&&D.question.grade)===g?'selected':''}>${g} 年级</option>`).join('')}
      </select>
    </div>
    <div class="accrow"><span class="acck">生日</span>
      <input type="date" id="accBirth" value="${D.birthday||''}" style="flex:1" readonly title="注册时已通过身份验证，不可修改">
    </div>
    <div class="accrow"><span class="acck">年龄</span>
      <span class="accv">${age===null?'还没填生日':(age + ' 岁')}</span>
    </div>
    <div class="accrow" style="border-bottom:none"><span class="acck">闯关</span>
      <span class="accv">最高第 ${D.highestLayer} 层 · 本档累计通关 ${Math.max(0,(D.highestLayer||1)-1)} 层</span>
    </div>
  </div>
  <div class="secttitle">英雄收集 <span class="accsmall">${owned.length} / ${HEROES.length}</span></div>
  <div class="hstrip">
    ${all.map(h=>{
      const ok = owned.includes(h.id);
      const lv = ((D.heroLv||{})[h.id]) || 1;
      const src = heroThumbSrc(h);
      return `<div class="hcell ${ok?'':'lock'}">
        ${src?`<img src="${src}" alt="${h.name}">`:`<div class="hnoimg">${(h.name||'?').slice(0,1)}</div>`}
        <div class="hcn">${ok?h.name:'???'}</div>
        <div class="hcs"><span class="tag ${RARITY_OF(h)}">${RARITY_OF(h)}</span></div>
        <div class="hcl">${ok?('Lv.'+lv):'未获得'}</div>
        ${ok?`<div class="hcp">熟练 ${heroProfLv(h.id)}/10</div>`:''}
      </div>`;
    }).join('')}
  </div>
  <div class="secttitle">宝物收集 <span class="accsmall">${gotT} / ${TREASURES.length}</span></div>
  <div class="tstrip">
    ${tSorted.map(t=>{
      const n = have[t.id]||0;
      return `<div class="tscell ${n?'':'lock'}">
        <img src="${ART_TRE[t.id]}" alt="${t.name}">
        <div class="tscn">${t.name}</div>
        <div class="tscr" style="color:${TRE_COLOR[t.rarity]||'#999'}">${t.rarity}</div>
        <div class="tscq">${n?('×'+n):'—'}</div>
      </div>`;
    }).join('')}
  </div>
  <div class="row mt8"><button class="btn ghost sm" id="accToTreasure">去宝物图鉴看详情 ›</button></div>
  <div class="card center mt12">
    <button class="btn secondary" id="accPwd">🔑 ${D.pwd?'修改密码':'设置密码'}</button>
    <p class="small mt8">密码只存在本机存档，用来防止别人误清空进度。</p>
  </div>
  <div class="card center">
    <button class="btn danger sm" id="clearSave">清空本存档</button>
  </div>`;
  document.getElementById('accAva').onclick = ()=>accPickAvatar();
  document.getElementById('accRename').onclick = ()=>accRename();
  document.getElementById('accCard').onclick = ()=>{ PROF_TAB = 'card'; go('profile'); };
  document.getElementById('accPwd').onclick = ()=>accPwd();
  document.getElementById('accToTreasure').onclick = ()=>go('treasure');
  document.getElementById('accSwitch').onclick = ()=>switchAccount();
  const _mA=document.getElementById('modeAdult'), _mM=document.getElementById('modeMinor');
  if(_mA) _mA.onclick=()=>switchAgeMode('adult');
  if(_mM) _mM.onclick=()=>switchAgeMode('minor');
  document.getElementById('accGrade').onchange = (e)=>{
    const g = +e.target.value;
    if(!D.question) D.question = {};
    D.question.grade = g; D.question.units = [];
    writeSaveData(currentSaveId(), D);
    toast(`年级已改为 ${g} 年级，题目单元需要重新选`);
  };
  // 生日在注册时锁定，模式随身份绑定，进入账户后不再允许修改
  const _birthEl=document.getElementById('accBirth');
  if(_birthEl) _birthEl.onchange=()=>{ toast('生日与游玩模式在注册时已锁定，不可修改'); _birthEl.value=D.birthday||''; };
  const _sfxT=document.getElementById('sfxToggle');
  if(_sfxT && window.Sfx){
    _sfxT.textContent='音效：'+(Sfx.enabled()?'开':'关');
    _sfxT.onclick=()=>{ const on=Sfx.toggle(); _sfxT.textContent='音效：'+(on?'开':'关'); if(on) Sfx.click(); };
    const map=[[0.3,'小'],[0.55,'中'],[0.85,'大']];
    [['sfxS',0],['sfxM',1],['sfxL',2]].forEach(([id,i])=>{
      const b=document.getElementById(id); if(!b) return;
      b.onclick=()=>{ Sfx.volume(map[i][0]); toast('音效音量：'+map[i][1]); Sfx.correct(); };
    });
  }
  const _cBtn=document.getElementById('accCloud'); if(_cBtn) _cBtn.onclick=()=>go('cloud');
  const _pBtn=document.getElementById('accPeers'); if(_pBtn) _pBtn.onclick=()=>go('peers');
  const _trBtn=document.getElementById('accTransfer'); if(_trBtn) _trBtn.onclick=()=>openTransfer();
  const _imBtn=document.getElementById('accImport'); if(_imBtn) _imBtn.onclick=()=>openImport();
  document.getElementById('clearSave').onclick = ()=>{
    accNeedPwd(()=>{
      modal(`<h2>清空存档</h2><p>将重置「${D.name}」的全部进度，确定吗？</p>
      <div class="row mt16"><button class="btn secondary" onclick="closeModal()">取消</button><button class="btn danger" id="doClear">清空</button></div>`);
      document.getElementById('doClear').onclick = ()=>{
        const _sd = sanitizeSave(freshSaveData(D.name));
        _sd.birthday = D.birthday || '';   // 清空进度保留注册身份与模式，避免绕过身份验证
        writeSaveData(currentSaveId(), _sd);
        D = saveData(currentSaveId());
        closeModal(); toast('已清空'); go('home');
      };
    });
  };
};

/* ---------- 家园：农田 · 动物栏 · 宠物增幅 ---------- */
const CROPS = {
  wheat:  {nm:'小麦', ic:'🌾', seed:3,  ms:12*60000,  out:{wood:6,  feed:3},  jade:1, desc:'12 分钟 · 木材 6 + 食粮 3 + 玉币 1'},
  corn:   {nm:'玉米', ic:'🌽', seed:8,  ms:30*60000,  out:{wood:18, feed:8},  jade:2, desc:'30 分钟 · 木材 18 + 食粮 8 + 玉币 2'},
  pumpkin:{nm:'南瓜', ic:'🎃', seed:18, ms:75*60000,  out:{wood:50, feed:20}, jade:4, desc:'75 分钟 · 木材 50 + 食粮 20 + 玉币 4'},
};
const ANIMALS = {
  hen: {nm:'母鸡', ic:'🐔', buy:6,  ms:20*60000,  out:{feed:14},          jade:1, desc:'20 分钟 · 食粮 14 + 玉币 1'},
  goat:{nm:'山羊', ic:'🐐', buy:16, ms:45*60000,  out:{wood:12, feed:30}, jade:2, desc:'45 分钟 · 木材 12 + 食粮 30 + 玉币 2'},
  cow: {nm:'奶牛', ic:'🐄', buy:30, ms:100*60000, out:{feed:60, iron:5},  jade:3, desc:'100 分钟 · 食粮 60 + 铁矿 5 + 玉币 3'},
};
const HOME_PLOW_COST = [30, 60, 100];                                  // 开新田第 4/5/6 块田（玉币）
const HOME_PEN_COST  = [40, 80];                                       // 建第 2/3 个动物栏（玉币）
const FORGE_FEE = {w_iron:10, w_copper:18, w_mithril:30, w_star:24, w_dagger:16, w_shield:22}; // 工坊加工费（玉币）
const PET_BATTLE_FULL = 8, PET_BATTLE_MOOD = 5, PET_BUFF_MIN = 30, PET_SKILL_BUFF = 0.08, PET_TOWER_BUFF = 0.05;

function farmInit(){
  if(!D.home || typeof D.home !== 'object') D.home = {};
  const h = D.home;
  if(!Array.isArray(h.plots) || !h.plots.length){
    h.plots = [{c:null,t:0}, {c:null,t:0}, {c:null,t:0}];
  }
  h.plots.forEach(p=>{ if(!p || typeof p !== 'object'){ p.c = null; p.t = 0; } });
  if(!Array.isArray(h.pens) || !h.pens.length){
    h.pens = [{a:'hen', t:Date.now()}];
  }
  h.pens.forEach(p=>{ if(!p || typeof p !== 'object'){ p.a = null; p.t = Date.now(); } });
  return h;
}
/* ---------- 玉币（玉币） ---------- */
function jadeHave(){ return D.jade||0; }
function jadeGain(n){ D.jade = (D.jade||0)+n; }
function jadeSpend(n){ if(jadeHave() < n){ toast('玉币不够'); return false; } D.jade -= n; return true; }
function jadeText(n){ return `玉币 ${n}`; }
function matHaveAll(cost){ for(const k in cost){ if(cost[k]>0 && matHave(k)<cost[k]) return false; } return true; }

/* ---------- 桌宠每日委托 ---------- */
const HOME_TASK_POOL = [
  {key:'harvest', desc:'在家园收获 3 份作物或动物', need:3, jade:16},
  {key:'mine',    desc:'派 1 位英雄去矿场采矿',     need:1, jade:14},
  {key:'work',    desc:'在工坊完成 1 次帮忙',       need:1, jade:14},
  {key:'forge',   desc:'在工坊打造 1 件武器',       need:1, jade:20},
  {key:'feed',    desc:'喂饱桌宠 1 次',             need:1, jade:10},
  {key:'pat',     desc:'摸摸桌宠 1 次',             need:1, jade:10},
];
function homeRunInit(){
  if(!D.home || typeof D.home !== 'object') D.home = {};
  const h = D.home;
  const today = todayKey();
  if(h.runDay !== today || !h.run){ h.runDay = today; h.run = {harvest:0,mine:0,work:0,forge:0,feed:0,pat:0}; }
  if(h.tasksDay !== today || !Array.isArray(h.tasks)){
    h.tasksDay = today;
    const pool = HOME_TASK_POOL.slice();
    for(let i=pool.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [pool[i],pool[j]]=[pool[j],pool[i]]; }
    h.tasks = pool.slice(0,3).map(t=>({key:t.key, desc:t.desc, jade:t.jade, done:false, claim:false}));
  }
  if(typeof h.rebuildDone !== 'boolean') h.rebuildDone = false;
  if(!h.rebuild) h.rebuild = {planted:false, bought:false};
  if(h.pens && h.pens[0] && h.pens[0].a) h.rebuild.bought = true;
  return h;
}
function refreshFarmIfActive(){ const pg=document.getElementById('page_farm'); if(pg && pg.classList.contains('active') && typeof PAGES.farm==='function') PAGES.farm(); }
function homeRun(key, n){
  const h = homeRunInit();
  h.run[key] = (h.run[key]||0) + (n||1);
  writeSaveData(currentSaveId(), D);
}
function homeTaskDef(t){ return HOME_TASK_POOL.find(x=>x.key===t.key); }
function homeTaskProgress(t){ const h=homeRunInit(); const def=homeTaskDef(t); return Math.min(h.run[t.key]||0, def?def.need:0); }
function farmFmt(ms){
  const s = Math.max(0, Math.ceil(ms/1000));
  const m = Math.floor(s/60), sec = s%60;
  return m >= 60 ? `${Math.floor(m/60)} 小时 ${m%60} 分` : `${m}:${String(sec).padStart(2,'0')}`;
}
function plotReady(p){ return p.c && (p.t + CROPS[p.c].ms) <= Date.now(); }
function penReady(p){ return p.a && (p.t + ANIMALS[p.a].ms) <= Date.now(); }
function farmReadyCount(){
  const h = farmInit();
  let n = h.plots.filter(plotReady).length + h.pens.filter(penReady).length;
  try{
    const m = mineInit();
    m.spots.forEach((s,i)=>{ if(s.miner && Date.now()-s.t >= MINE_SPOTS[i].ms) n++; });
    const ws = workshopInit();
    if(ws.helper && Date.now()-ws.t >= 60*60000) n++;
    if(D.forge && Date.now()-D.forge.t >= WEAPONS[D.forge.def].ms) n++;
  }catch(e){}
  return n;
}
function farmOutText(out){
  return Object.keys(out).map(k=>{
    if(k === 'gem') return `点券 ${out[k]}`;
    return `${ITEM_BY_KEY[k] ? ITEM_BY_KEY[k].name : k} ${out[k]}`;
  }).join(' · ');
}
function farmGain(out){
  Object.keys(out).forEach(k=>{
    if(k === 'gem') D.gems += out[k];
    else matAdd(k, out[k]);
  });
}
function farmPlant(idx){
  const h = farmInit();
  const p = h.plots[idx]; if(!p || p.c) return;
  modal(`<h2>种点什么</h2>
  <p class="small">种子只花玉币，收成给木材、食粮和少量玉币。</p>
  <div class="farmpick">
    ${Object.entries(CROPS).map(([k,c])=>`<button class="fpk" data-pick="${k}" data-idx="${idx}">
      <span class="fpki">${artIcon(HS_ART,k,c.nm)}</span>
      <b>${c.nm}</b>
      <small>${c.desc}</small>
      <em>种子 <i class="jadecoin"></i> ${c.seed}（现有 ${jadeHave()}）</em>
    </button>`).join('')}
  </div>
  <div class="row mt12"><button class="btn ghost" onclick="closeModal()">取消</button></div>`);
  document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.pick, c = CROPS[k], i = +b.dataset.idx;
    if(!jadeSpend(c.seed)){ toast(`玉币不够，种子要 ${c.seed}`); return; }
    const pl = farmInit().plots[i];
    pl.c = k; pl.t = Date.now();
    const rh = homeRunInit(); rh.rebuild.planted = true;
    writeSaveData(currentSaveId(), D); closeModal(); renderRes(); PAGES.farm();
    toast(`种下了 ${c.nm}`);
  });
}
function farmHarvestPlot(idx){
  const h = farmInit(), p = h.plots[idx];
  if(!p || !plotReady(p)) return;
  const c = CROPS[p.c];
  farmGain(c.out); jadeGain(c.jade); p.c = null; p.t = 0;
  statAdd('harvest',1); homeRun('harvest');
  writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
  toast(`收成：${farmOutText(c.out)} · 玉币 ${c.jade}`);
}
function farmHarvestAll(){
  const h = farmInit();
  let txt = {}, n = 0;
  h.plots.forEach(p=>{ if(plotReady(p)){ const c = CROPS[p.c]; Object.keys(c.out).forEach(k=>txt[k]=(txt[k]||0)+c.out[k]); jadeGain(c.jade); p.c=null; p.t=0; n++; } });
  h.pens.forEach(p=>{ if(penReady(p)){ const a = ANIMALS[p.a]; Object.keys(a.out).forEach(k=>txt[k]=(txt[k]||0)+a.out[k]); jadeGain(a.jade); p.t=Date.now(); n++; } });
  if(n) statAdd('harvest',1);
  homeRun('harvest', n);
  if(!n){ toast('还没有成熟的东西'); return; }
  farmGain(txt);
  writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
  toast(`一键收下 ${n} 份：${farmOutText(txt)}`);
}
function farmBuyAnimal(penIdx){
  const h = farmInit();
  if(!h.pens[penIdx] || h.pens[penIdx].a) return;
  modal(`<h2>养点什么</h2>
  <p class="small">幼崽只花玉币，养好以后每轮都能收，不用重新买。</p>
  <div class="farmpick">
    ${Object.entries(ANIMALS).map(([k,a])=>`<button class="fpk" data-buyanimal="${k}" data-pen="${penIdx}">
      <span class="fpki">${artIcon(HS_ART,k,a.nm)}</span>
      <b>${a.nm}</b>
      <small>${a.desc}</small>
      <em>幼崽 <i class="jadecoin"></i> ${a.buy}（现有 ${jadeHave()}）</em>
    </button>`).join('')}
  </div>
  <div class="row mt12"><button class="btn ghost" onclick="closeModal()">取消</button></div>`);
  document.querySelectorAll('[data-buyanimal]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.buyanimal, a = ANIMALS[k], i = +b.dataset.pen;
    if(!jadeSpend(a.buy)){ toast(`玉币不够，幼崽要 ${a.buy}`); return; }
    const pen = farmInit().pens[i];
    pen.a = k; pen.t = Date.now();
    const rh = homeRunInit(); rh.rebuild.bought = true;
    writeSaveData(currentSaveId(), D); closeModal(); renderRes(); PAGES.farm();
    toast(`养上了 ${a.nm}`);
  });
}
function farmHarvestPen(idx){
  const h = farmInit(), p = h.pens[idx];
  if(!p || !penReady(p)) return;
  const a = ANIMALS[p.a];
  farmGain(a.out); jadeGain(a.jade); p.t = Date.now();
  statAdd('harvest',1); homeRun('harvest');
  writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
  toast(`${a.nm} 给的东西收下了：${farmOutText(a.out)} · 玉币 ${a.jade}`);
}
/* 宠物战斗增幅 */
function petCanHelp(){
  const p = petInit(D);
  if(!p.type) return false;
  return p.full >= PET_BUFF_MIN && p.mood >= PET_BUFF_MIN;
}
function petBuffAtk(){ return petCanHelp() ? PET_SKILL_BUFF : 0; }
function petBuffTower(){ return petCanHelp() ? PET_TOWER_BUFF : 0; }
function petBattleCost(){
  const p = petInit(D);
  if(!p.type) return;
  p.full = Math.max(0, p.full - PET_BATTLE_FULL);
  p.mood = Math.max(0, p.mood - PET_BATTLE_MOOD);
  p.t = Date.now();
  writeSaveData(currentSaveId(), D);
}
/* ---------- 家园：矿场 · 工坊 ---------- */
const MINE_SPOTS = [
  {nm:'石矿坑', ic:'🪨', ms:60*60000,  out:{stone:16},  desc:'60 分钟 · 石矿'},
  {nm:'铁矿脉', ic:'⛏️', ms:90*60000,  out:{iron:8},    desc:'90 分钟 · 铁矿'},
  {nm:'秘银洞', ic:'💠', ms:120*60000, out:{mithril:2}, desc:'120 分钟 · 秘银'},
];
const LIGHT_CONES = {"lc_green_emotion":{"nm":"情感·微光","ic":"💗","fate":"emotion","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_emotion":{"nm":"情感·残响","ic":"💗","fate":"emotion","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_emotion":{"nm":"情感·仪轨","ic":"💗","fate":"emotion","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_emotion":{"nm":"情感·冕光","ic":"💗","fate":"emotion","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"情感命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_reason":{"nm":"理性·微光","ic":"📘","fate":"reason","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_reason":{"nm":"理性·残响","ic":"📘","fate":"reason","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_reason":{"nm":"理性·仪轨","ic":"📘","fate":"reason","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_reason":{"nm":"理性·冕光","ic":"📘","fate":"reason","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"理性命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_memory":{"nm":"记忆·微光","ic":"📜","fate":"memory","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_memory":{"nm":"记忆·残响","ic":"📜","fate":"memory","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_memory":{"nm":"记忆·仪轨","ic":"📜","fate":"memory","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_memory":{"nm":"记忆·冕光","ic":"📜","fate":"memory","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"记忆命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_space":{"nm":"空间·微光","ic":"🌐","fate":"space","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_space":{"nm":"空间·残响","ic":"🌐","fate":"space","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_space":{"nm":"空间·仪轨","ic":"🌐","fate":"space","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_space":{"nm":"空间·冕光","ic":"🌐","fate":"space","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"空间命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_order":{"nm":"秩序·微光","ic":"⚖️","fate":"order","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_order":{"nm":"秩序·残响","ic":"⚖️","fate":"order","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_order":{"nm":"秩序·仪轨","ic":"⚖️","fate":"order","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_order":{"nm":"秩序·冕光","ic":"⚖️","fate":"order","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"秩序命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_change":{"nm":"变幻·微光","ic":"🌀","fate":"change","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_change":{"nm":"变幻·残响","ic":"🌀","fate":"change","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_change":{"nm":"变幻·仪轨","ic":"🌀","fate":"change","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_change":{"nm":"变幻·冕光","ic":"🌀","fate":"change","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"变幻命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_life":{"nm":"生命·微光","ic":"🌱","fate":"life","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_life":{"nm":"生命·残响","ic":"🌱","fate":"life","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_life":{"nm":"生命·仪轨","ic":"🌱","fate":"life","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_life":{"nm":"生命·冕光","ic":"🌱","fate":"life","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"生命命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_logic":{"nm":"逻辑·微光","ic":"🧮","fate":"logic","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_logic":{"nm":"逻辑·残响","ic":"🧮","fate":"logic","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_logic":{"nm":"逻辑·仪轨","ic":"🧮","fate":"logic","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_logic":{"nm":"逻辑·冕光","ic":"🧮","fate":"logic","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"逻辑命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_will":{"nm":"意志·微光","ic":"🏃","fate":"will","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_will":{"nm":"意志·残响","ic":"🏃","fate":"will","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_will":{"nm":"意志·仪轨","ic":"🏃","fate":"will","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_will":{"nm":"意志·冕光","ic":"🏃","fate":"will","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"意志命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_green_art":{"nm":"艺术·微光","ic":"🎨","fate":"art","owner":null,"rar":"green","atk":0.06,"crit":0,"critDmg":0,"cd":0,"desc":"攻击 +6%"},"lc_blue_art":{"nm":"艺术·残响","ic":"🎨","fate":"art","owner":null,"rar":"blue","atk":0.1,"crit":0.02,"critDmg":0,"cd":0,"desc":"攻击 +10% · 暴击 +2%"},"lc_purple_art":{"nm":"艺术·仪轨","ic":"🎨","fate":"art","owner":null,"rar":"purple","atk":0.14,"crit":0.04,"critDmg":0.1,"cd":0,"desc":"攻击 +14% · 暴击 +4% · 暴伤 +10%"},"lc_gold_art":{"nm":"艺术·冕光","ic":"🎨","fate":"art","owner":null,"rar":"gold","atk":0.18,"crit":0.06,"critDmg":0.16,"cd":0,"desc":"艺术命运通用光锥：攻击 +18% · 暴击 +6% · 暴伤 +16%"},"lc_mermaid":{"nm":"美人鱼·生命契光","ic":"🧜‍♀️","fate":"life","owner":"mermaid","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 美人鱼 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_dragon":{"nm":"远古魔龙·秩序契光","ic":"🐉","fate":"order","owner":"dragon","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 远古魔龙 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_poseidon":{"nm":"波塞冬·空间契光","ic":"🔱","fate":"space","owner":"poseidon","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 波塞冬 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_dracula":{"nm":"德古拉·变幻契光","ic":"🧛","fate":"change","owner":"dracula","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 德古拉 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_windwhisperer":{"nm":"风语者·空间契光","ic":"🌪️","fate":"space","owner":"windwhisperer","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 风语者 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_cowboy":{"nm":"西部牛仔·秩序契光","ic":"🤠","fate":"order","owner":"cowboy","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 西部牛仔 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_meteor":{"nm":"陨星·生命契光","ic":"☄️","fate":"life","owner":"meteor","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 陨星 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_raphael":{"nm":"拉斐尔·情感契光","ic":"👼","fate":"emotion","owner":"raphael","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 拉斐尔 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_wan":{"nm":"戏命师·妄·艺术契光","ic":"🃏","fate":"art","owner":"wan","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 戏命师·妄 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_zhezhi":{"nm":"折枝·艺术契光","ic":"🌸","fate":"art","owner":"zhezhi","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 折枝 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_suiren":{"nm":"燧人·生命契光","ic":"🪔","fate":"life","owner":"suiren","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 燧人 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_xuenv":{"nm":"冰雪女皇·生命契光","ic":"🧊","fate":"life","owner":"xuenv","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 冰雪女皇 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_shenghen":{"nm":"圣痕骑士·秩序契光","ic":"⚜️","fate":"order","owner":"shenghen","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 圣痕骑士 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_swordsman":{"nm":"夜明·意志契光","ic":"🗡️","fate":"will","owner":"swordsman","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 夜明 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_archimedes":{"nm":"高斯·理性契光","ic":"📐","fate":"reason","owner":"archimedes","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 高斯 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_qin":{"nm":"琴音·记忆契光","ic":"🎼","fate":"memory","owner":"qin","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 琴音 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_bell":{"nm":"北境铃音·艺术契光","ic":"🔔","fate":"art","owner":"bell","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 北境铃音 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_ecko":{"nm":"厄科·艺术契光","ic":"🌟","fate":"art","owner":"ecko","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 厄科 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_bamboo":{"nm":"青竹·逻辑契光","ic":"🎋","fate":"logic","owner":"bamboo","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 青竹 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_luban":{"nm":"鲁班·秩序契光","ic":"⚙️","fate":"order","owner":"luban","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 鲁班 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_lumiere":{"nm":"卢米埃尔·艺术契光","ic":"🎞️","fate":"art","owner":"lumiere","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 卢米埃尔 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_palasha":{"nm":"帕拉莎·生命契光","ic":"🩸","fate":"life","owner":"palasha","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 帕拉莎 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_michael":{"nm":"米迦勒·秩序契光","ic":"🛡️","fate":"order","owner":"michael","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 米迦勒 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_hypatia":{"nm":"希帕蒂娅·理性契光","ic":"📐","fate":"reason","owner":"hypatia","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 希帕蒂娅 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_nightwake":{"nm":"夜未眠·生命契光","ic":"🌙","fate":"life","owner":"nightwake","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 夜未眠 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_hengji":{"nm":"衡玑·逻辑契光","ic":"🔭","fate":"logic","owner":"hengji","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 衡玑 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_dagululu":{"nm":"达古琉璐·空间契光","ic":"🐙","fate":"space","owner":"dagululu","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 达古琉璐 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_xingdou":{"nm":"星斗·逻辑契光","ic":"✨","fate":"logic","owner":"xingdou","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 星斗 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_qingdeng":{"nm":"青灯夫人·艺术契光","ic":"🏮","fate":"art","owner":"qingdeng","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 青灯夫人 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_feixian":{"nm":"绯弦·艺术契光","ic":"🎻","fate":"art","owner":"feixian","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 绯弦 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_baihe":{"nm":"白鹤·艺术契光","ic":"🕊️","fate":"art","owner":"baihe","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 白鹤 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_libai":{"nm":"诗仙·李白·艺术契光","ic":"🍶","fate":"art","owner":"libai","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 诗仙·李白 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_longjun":{"nm":"圣龙君·秩序契光","ic":"🐉","fate":"order","owner":"longjun","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 圣龙君 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"},"lc_canglong":{"nm":"苍龙君·秩序契光","ic":"🐲","fate":"order","owner":"canglong","rar":"gold","atk":0.22,"crit":0.08,"critDmg":0.22,"cd":0.04,"desc":"专属光锥：仅 苍龙君 装备可发挥全力。攻击 +22% · 暴击 +8% · 暴伤 +22% · 冷却 -4%；同命运其他英雄不可装备。"}};
/* ---------- 光锥凝练（武器池） ---------- */
const CONE_GACHA = {gold:0.016, purple:0.055, blue:0.209, green:0.720, goldHard:80, goldSoft:65, softStep:0.05, up:0.5, upGuard:2, purplePity:10};
function coneInit(){
  if(!Array.isArray(D.lightCones)) D.lightCones=[];
  if(!D.equipCone || typeof D.equipCone!=='object') D.equipCone={};
  if(typeof D.coneSeq!=='number') D.coneSeq=0;
  if(typeof D.conePity!=='number') D.conePity=0;
  if(typeof D.conePityUp!=='number') D.conePityUp=0;
  if(typeof D.conePurple!=='number') D.conePurple=0;
}
function coneByUid(u){ return (D.lightCones||[]).find(c=>c.u===u)||null; }
function coneOfHero(hid){ const u=(D.equipCone||{})[hid]; const c=coneByUid(u); return c?LIGHT_CONES[c.def]:null; }
function coneStat(hid,k){ const c=coneOfHero(hid); return (c&&typeof c[k]==='number')?c[k]:0; }
function coneRarityOf(rar){ return ({gold:'金',purple:'紫',blue:'蓝',green:'绿'})[rar]||rar; }
function canEquipCone(hid, def){
  const h=HERO_MAP[hid]; if(!h||!def) return {ok:false, why:'无效光锥'};
  if(def.fate!==h.fate) return {ok:false, why:'命运不符：需 ' + ((FATE_DEFS[def.fate]||{}).cn||def.fate) + ' 命运'};
  if(def.owner && def.owner!==hid) return {ok:false, why:'专属光锥，仅 ' + (HERO_MAP[def.owner]?HERO_MAP[def.owner].name:'该英雄') + ' 可装备'};
  return {ok:true};
}
function equipConeTo(hid,u){
  const c=coneByUid(u); if(!c) return false;
  const def=LIGHT_CONES[c.def]; const chk=canEquipCone(hid,def);
  if(!chk.ok){ toast(chk.why); return false; }
  const eq=D.equipCone||(D.equipCone={});
  Object.keys(eq).forEach(k=>{if(eq[k]===u) delete eq[k];});
  eq[hid]=u; writeSaveData(currentSaveId(),D);
  toast((HERO_MAP[hid]?HERO_MAP[hid].name:'') + ' 装备了 ' + def.nm);
  return true;
}
function coneGoldChance(pity){
  if(pity>=CONE_GACHA.goldHard) return 1;
  if(pity>=CONE_GACHA.goldSoft) return Math.min(1, CONE_GACHA.gold + (pity-CONE_GACHA.goldSoft+1)*CONE_GACHA.softStep);
  return CONE_GACHA.gold;
}
function grantCone(d, defKey){
  const def=LIGHT_CONES[defKey]; if(!def) return {kind:'none'};
  d.coneSeq=(d.coneSeq||0)+1;
  const u=d.coneSeq;
  const dup=(d.lightCones||[]).some(c=>c.def===defKey);
  if(dup){ matAdd('coneFrag', def.rar==='gold'?5:(def.rar==='purple'?3:1), d); return {kind:'dupe', defKey, def, text:'重复光锥 ' + def.nm + '，转光锥碎片'}; }
  d.lightCones.push({u, def:defKey});
  return {kind:'cone', u, defKey, def, text:coneRarityOf(def.rar)+'光锥 · '+def.nm};
}
function rollConeOnce(d){
  coneInit();
  d.conePity++; d.conePurple++;
  const goldP=coneGoldChance(d.conePity);
  const roll=Math.random();
  if(roll<goldP){
    d.conePity=0; d.conePurple=0;
    const owned=new Set(d.heroes||[]);
    const specIds=Object.keys(LIGHT_CONES).filter(k=>LIGHT_CONES[k].owner && owned.has(LIGHT_CONES[k].owner));
    const generic=Object.keys(LIGHT_CONES).filter(k=>LIGHT_CONES[k].rar==='gold' && !LIGHT_CONES[k].owner);
    let defKey; const upPity=d.conePityUp||0;
    if(specIds.length && (upPity>=CONE_GACHA.upGuard || Math.random()<CONE_GACHA.up)){
      defKey=specIds[Math.floor(Math.random()*specIds.length)]; d.conePityUp=0;
    } else if(generic.length){
      if(specIds.length) d.conePityUp=upPity+1;
      defKey=generic[Math.floor(Math.random()*generic.length)];
    } else { defKey=specIds[0]||generic[0]; }
    return grantCone(d, defKey);
  }
  if(roll<goldP+CONE_GACHA.purple || d.conePurple>=CONE_GACHA.purplePity){
    d.conePurple=0;
    const pool=Object.keys(LIGHT_CONES).filter(k=>LIGHT_CONES[k].rar==='purple');
    return grantCone(d, pool[Math.floor(Math.random()*pool.length)]);
  }
  if(roll<goldP+CONE_GACHA.purple+CONE_GACHA.blue){
    const pool=Object.keys(LIGHT_CONES).filter(k=>LIGHT_CONES[k].rar==='blue');
    return grantCone(d, pool[Math.floor(Math.random()*pool.length)]);
  }
  const pool=Object.keys(LIGHT_CONES).filter(k=>LIGHT_CONES[k].rar==='green');
  return grantCone(d, pool[Math.floor(Math.random()*pool.length)]);
}
function rollCone(d, times){
  const cost = times===10?9:1;
  if(matHave('crystal')<cost){ toast('凝练晶体不足'); return null; }
  matAdd('crystal', -cost);
  const res=[];
  for(let i=0;i<times;i++) res.push(rollConeOnce(d));
  writeSaveData(currentSaveId(), d);
  return res;
}

const WEAPONS = {
  w_iron:   {nm:'铁刃剑',   ic:'🗡️', atk:0.06, crit:0.02, cost:{iron:4, wood:20},              ms:20*60000,
             desc:'攻击 +6% · 暴击率 +2%', fx:'追击', fxDesc:'技能放完后 25% 概率对最强敌人再补 45% 攻击伤害'},
  w_copper: {nm:'赤铜战斧', ic:'🪓', atk:0.10, critDmg:0.15, cost:{copper:5, wood:35},          ms:35*60000,
             desc:'攻击 +10% · 暴伤 +15%', fx:'破甲', fxDesc:'技能命中后给最强敌人挂破甲：受到伤害 +12%，持续 4 秒（防御塔也吃）'},
  w_mithril:{nm:'秘银长刀', ic:'⚔️', atk:0.16, critDmg:0.25, cost:{mithril:3, copper:8, wood:60}, ms:60*60000,
             desc:'攻击 +16% · 暴伤 +25%', fx:'裂空', fxDesc:'技能暴击时，对全场其他敌人范围伤害 35% 攻击伤害'},
  w_star:   {nm:'星陨弓',   ic:'🏹', atk:0.05, crit:0.10, critDmg:0.10, cost:{mithril:2, iron:6, wood:45}, ms:45*60000,
             desc:'攻击 +5% · 暴击 +10% · 暴伤 +10%', fx:'瞄心', fxDesc:'纯暴击流：把暴击率和暴伤一起拉满，打单体最痛'},
  w_dagger: {nm:'疾风匕首', ic:'🔪', atk:0.05, cd:0.12, cost:{iron:3, copper:3, wood:30},       ms:30*60000,
             desc:'攻击 +5% · 冷却 -12%', fx:'疾影', fxDesc:'技能转得更快，一局能多放好几次'},
  w_shield: {nm:'守誓巨盾', ic:'🛡️', atk:0, tower:0.12, cost:{stone:40, iron:6, wood:50},       ms:50*60000,
             desc:'塔伤害 +12%', fx:'壁垒', fxDesc:'在场时全塔伤害 +12%，不会自己打，专给塔流用'},
};
function mineInit(){
  if(!D.mine || typeof D.mine !== 'object' || !Array.isArray(D.mine.spots) || D.mine.spots.length !== MINE_SPOTS.length){
    D.mine = {spots: MINE_SPOTS.map(()=>({miner:null, t:0}))};
  }
  return D.mine;
}
function workshopInit(){
  if(!D.workshop || typeof D.workshop !== 'object') D.workshop = {helper:null, t:0};
  if(typeof D.forge === 'undefined') D.forge = null;
  if(!Array.isArray(D.weapons)) D.weapons = [];
  if(!D.equip || typeof D.equip !== 'object') D.equip = {};
  if(typeof D.weaponSeq !== 'number') D.weaponSeq = 0;
  return D.workshop;
}
function weaponByUid(u){ return (D.weapons||[]).find(w=>w.u === u) || null; }
function weaponOfHero(hid){
  const u = (D.equip||{})[hid];
  if(!u) return null;
  const w = weaponByUid(u);
  return w ? WEAPONS[w.def] : null;
}
function weaponOwnerOf(u){
  const eq = D.equip || {};
  const hid = Object.keys(eq).find(k=>eq[k] === u);
  return hid ? (HERO_MAP[hid] ? HERO_MAP[hid].name : hid) : '';
}
function wpnStat(hid, k){
  try{ const w = weaponOfHero(hid); return (w && typeof w[k]==='number') ? w[k] : 0; }
  catch(e){ return 0; }
}
function wpnTowerBuff(){
  try{
    if(typeof B === 'undefined' || !B || !Array.isArray(B.team)) return 0;
    let m = 0;
    B.team.forEach(h=>{ if(!h || !h.id) return; const w = weaponOfHero(h.id); if(w && w.tower) m = Math.max(m, w.tower); });
    return m;
  }catch(e){ return 0; }
}
function pickWeapon(hid){
  const list = (D.weapons||[]);
  if(!list.length){ toast('还没有武器，去家园工坊用矿石打一把'); return; }
  const h = HERO_MAP[hid];
  const ttl = h ? (h.name + '：') : '';
  modal(`<h2>${ttl}选一把武器</h2>
  <p class="small" style="margin:2px 0 8px">武器<b>不限类型</b>，谁都能装；同一把武器只能给一位英雄。</p>
  <div class="hpick">${list.map(w=>{
    const d = WEAPONS[w.def], own = weaponOwnerOf(w.u);
    const mine = (D.equip||{})[hid]===w.u;
    return `<button class="hpk" data-pickw="${w.u}" style="${mine?'border-color:#c2571f':''}">
      <div style="font-size:22px;line-height:1.2">${artBadge(d.nm)}</div><b>${d.nm}</b>
      <small style="white-space:normal;line-height:1.25">${d.desc}</small>
      <small style="color:${own?'#a08a6a':'#4a7b34'}">${mine?'当前装备':(own?('在'+own+'手里'):'空闲')}</small>
    </button>`;
  }).join('')}</div>
  <div class="row mt12"><button class="btn ghost" onclick="closeModal()">取消</button></div>`);
  document.querySelectorAll('[data-pickw]').forEach(b=>b.onclick=()=>{
    const u = +b.dataset.pickw; closeModal(); if(equipTo(hid, u)) renderHeroDetail(hid);
  });
}
function equipTo(hid, u){
  const w = weaponByUid(u); if(!w || !HERO_MAP[hid]) return false;
  const eq = D.equip || (D.equip = {});
  Object.keys(eq).forEach(k=>{ if(eq[k]===u) delete eq[k]; });
  eq[hid] = u;
  writeSaveData(currentSaveId(), D);
  toast(`${HERO_MAP[hid].name} 装备了 ${WEAPONS[w.def].nm}`);
  return true;
}
function pickHero(title, cb){
  const owned = (D.heroes||[]).slice();
  if(!owned.length){ toast('还没有英雄，先去商城抽卡'); return; }
  modal(`<h2>${title||'选一位英雄'}</h2>
  <div class="hpick">${owned.map(id=>{
    const h = HERO_MAP[id]; if(!h) return '';
    const w = weaponOfHero(id);
    return `<button class="hpk" data-pickhero="${id}">
      <img src="${heroThumbSrc(h)}" alt="">
      <b>${h.name}</b>
      <small>${RARITY_OF(h)} · Lv.${heroLvOf(h)}${w?` · ${w.nm}`:''}</small>
    </button>`;
  }).join('')}</div>
  <div class="row mt12"><button class="btn ghost" onclick="closeModal()">取消</button></div>`);
  document.querySelectorAll('[data-pickhero]').forEach(b=>b.onclick=()=>{
    const id = b.dataset.pickhero; closeModal(); cb(id);
  });
}
function mineSend(idx){
  pickHero('派谁去' + MINE_SPOTS[idx].nm, id=>{
    const m = mineInit();
    if(m.spots[idx].miner){ toast('这个人还在挖，先收回来'); return; }
    m.spots[idx] = {miner:id, t:Date.now()};
    homeRun('mine');
    writeSaveData(currentSaveId(), D); PAGES.farm();
    toast(`${HERO_MAP[id].name} 去了${MINE_SPOTS[idx].nm}`);
  });
}
function mineRecall(idx){
  const m = mineInit();
  if(!m.spots[idx].miner) return;
  const nm = HERO_MAP[m.spots[idx].miner] ? HERO_MAP[m.spots[idx].miner].name : '英雄';
  m.spots[idx] = {miner:null, t:0};
  writeSaveData(currentSaveId(), D); PAGES.farm();
  toast(`${nm} 提前回来了，这趟什么也没挖到`);
}
function mineFactor(hid){
  const h = HERO_MAP[hid];
  if(!h) return 1;
  return 1 + (h.star||3)*0.12 + heroLvOf(h)*0.004;
}
function mineCollect(idx){
  const m = mineInit(), s = m.spots[idx];
  if(!s.miner) return;
  if(Date.now() - s.t < MINE_SPOTS[idx].ms) return;
  const fac = mineFactor(s.miner);
  const out = {};
  Object.keys(MINE_SPOTS[idx].out).forEach(k=>{ out[k] = Math.max(1, Math.round(MINE_SPOTS[idx].out[k] * fac)); });
  farmGain(out);
  const nm = HERO_MAP[s.miner] ? HERO_MAP[s.miner].name : '英雄';
  m.spots[idx] = {miner:null, t:0};
  writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
  toast(`${nm} 回来了：${farmOutText(out)}`);
}
function workSend(){
  pickHero('派谁去工坊帮忙', id=>{
    const ws = workshopInit();
    if(ws.helper){ toast('已经有人在工坊里了'); return; }
    ws.helper = id; ws.t = Date.now();
    writeSaveData(currentSaveId(), D); PAGES.farm();
    toast(`${HERO_MAP[id].name} 进工坊帮忙了`);
  });
}
function workCollect(){
  const ws = workshopInit();
  if(!ws.helper) return;
  if(Date.now() - ws.t < 60*60000) return;
  const h = HERO_MAP[ws.helper];
  const exp = 80 + Math.round(heroLvOf(h || {id:''})*0.6);
  const nm = h ? h.name : '英雄';
  ws.helper = null; ws.t = 0;
  writeSaveData(currentSaveId(), D);
  addExp(D, exp); homeRun('work');
  writeSaveData(currentSaveId(), D);
  renderRes(); petFloatRender&&petFloatRender(); PAGES.farm();
  toast(`${nm} 干完活，将军经验 +${exp}`);
}
function forgeStart(def){
  const w = WEAPONS[def];
  if(!w) return;
  if(D.forge){ toast('炉子还占着，等这件出来'); return; }
  const fee = FORGE_FEE[def]||0;
  if(!matHaveAll(w.cost)){ toast('矿石不够：' + costText(w.cost)); return; }
  if(!jadeSpend(fee)){ toast(`加工费要 ${fee} 玉币`); return; }
  matSpend(w.cost);
  D.forge = {def, t: Date.now()};
  writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
  toast(`开始打造 ${w.nm}（加工费 ${fee} 玉币）`);
}
function forgeCollect(){
  const f = D.forge;
  if(!f) return;
  const w = WEAPONS[f.def];
  if(Date.now() - f.t < w.ms) return;
  D.weaponSeq = (D.weaponSeq||0) + 1;
  D.weapons.push({u: D.weaponSeq, def: f.def});
  D.forge = null; homeRun('forge');
  writeSaveData(currentSaveId(), D); PAGES.farm();
  toast(`打造完成：${w.nm}（${w.desc}）`);
}
function equipWeapon(u, hid){
  if(hid){ if(equipTo(hid, u)) PAGES.farm(); return; }
  pickHero('装备给哪位英雄', id=>{ if(equipTo(id, u)) PAGES.farm(); });
}
function unequipWeapon(u){
  const eq = D.equip || {};
  Object.keys(eq).forEach(k=>{ if(eq[k] === u) delete eq[k]; });
  writeSaveData(currentSaveId(), D); PAGES.farm(); toast('已卸下');
}
let __farmTimer = null;
let HOME_TAB = 'field';
const HOME_TABS = [['field','🌾 农田'],['pen','🐔 动物栏'],['mine','⛏️ 矿场'],['workshop','🏭 工坊']];

PAGES.farm = function(){
  renderTop('家园', true);
  const h = farmInit();
  const rh = homeRunInit();
  const p = petTick(D);
  const petName = p.type && PETS[p.type] ? PETS[p.type].name : '';
  const canHelp = petCanHelp();
  const ready = farmReadyCount();

  /* ---- 农田 ---- */
  const plotHtml = h.plots.map((pl,i)=>{
    if(!pl.c){
      return `<div class="fgplot empty">
        <div class="fgi">➕</div><div class="fgnm">空地</div>
        <button class="btn sm mt6" data-plant="${i}">播种</button>
      </div>`;
    }
    const c = CROPS[pl.c];
    const left = pl.t + c.ms - Date.now();
    const done = left <= 0;
    const pct = Math.min(100, Math.round((Date.now() - pl.t) / c.ms * 100));
    return `<div class="fgplot ${done?'ready':''}">
      <div class="fgi">${artIcon(HS_ART,pl.c,c.nm,'fgi')}</div><div class="fgnm">${c.nm}</div>
      ${done ? `<button class="btn orange sm mt6" data-hplot="${i}">收获</button>`
        : `<div class="fgbar"><i style="width:${pct}%"></i></div>
           <div class="fgleft" data-left="${pl.t + c.ms}">${farmFmt(left)}</div>`}
    </div>`;
  }).join('');
  const plowHtml = h.plots.length < 6
    ? `<button class="btn secondary sm" id="farmPlow">🌱 开第 ${h.plots.length+1} 块田 · <i class="jadecoin"></i> ${HOME_PLOW_COST[h.plots.length-3]}</button>`
    : `<span class="small">6 块田都开好了</span>`;

  /* ---- 动物栏 ---- */
  const penHtml = h.pens.map((pen,i)=>{
    if(!pen.a){
      return `<div class="fgplot empty">
        <div class="fgi">➕</div><div class="fgnm">空栏</div>
        <button class="btn sm mt6" data-buyanimal="${i}">买动物</button>
      </div>`;
    }
    const a = ANIMALS[pen.a];
    const left = pen.t + a.ms - Date.now();
    const done = left <= 0;
    const pct = Math.min(100, Math.round((Date.now() - pen.t) / a.ms * 100));
    return `<div class="fgplot ${done?'ready':''}">
      <div class="fgi">${artIcon(HS_ART,pen.a,a.nm,'fgi')}</div><div class="fgnm">${a.nm}</div>
      ${done ? `<button class="btn orange sm mt6" data-hpen="${i}">收取</button>`
        : `<div class="fgbar"><i style="width:${pct}%"></i></div>
           <div class="fgleft" data-left="${pen.t + a.ms}">${farmFmt(left)}</div>`}
    </div>`;
  }).join('');
  const penAddHtml = h.pens.length < 3
    ? `<button class="btn secondary sm" id="farmPen">🏚️ 建第 ${h.pens.length+1} 个动物栏 · <i class="jadecoin"></i> ${HOME_PEN_COST[h.pens.length-1]}</button>`
    : `<span class="small">3 个动物栏都建好了</span>`;

  /* ---- 矿场 ---- */
  const mhome = mineInit();
  const mineHtml = MINE_SPOTS.map((sp,i)=>{
    const s = mhome.spots[i];
    if(!s.miner){
      return `<div class="fgplot empty"><div class="fgi">${(sp.nm||'?').slice(0,1)}</div><div class="fgnm">${sp.nm}</div>
        <div class="fgleft" style="margin-top:2px">${sp.desc}</div>
        <button class="btn sm mt6" data-mine="${i}">派遣</button></div>`;
    }
    const left = s.t + sp.ms - Date.now();
    const done = left <= 0;
    const pct = Math.min(100, Math.round((Date.now() - s.t) / sp.ms * 100));
    const hn = HERO_MAP[s.miner] ? HERO_MAP[s.miner].name : '英雄';
    return `<div class="fgplot ${done?'ready':''}">
      <div class="fgi">${(sp.nm||'?').slice(0,1)}</div><div class="fgnm">${sp.nm}</div>
      <div class="fgleft" style="margin-top:0;color:#8B7A66">${hn}</div>
      ${done ? `<button class="btn orange sm mt6" data-mcollect="${i}">收取</button>`
        : `<div class="fgbar"><i style="width:${pct}%"></i></div>
           <div class="fgleft" data-left="${s.t + sp.ms}">${farmFmt(left)}</div>
           <button class="btn ghost sm mt6" data-mrecall="${i}">召回</button>`}
    </div>`;
  }).join('');

  /* ---- 工坊 ---- */
  const ws = workshopInit();
  let helperHtml;
  if(ws.helper){
    const left = ws.t + 60*60000 - Date.now();
    const done = left <= 0;
    const hh = HERO_MAP[ws.helper];
    const pct = Math.min(100, Math.round((Date.now() - ws.t) / (60*60000) * 100));
    helperHtml = `<div class="wsline"><span>${hh?hh.name:'英雄'} 正在帮忙</span></div>
      ${done ? `<button class="btn orange sm mt8" data-workcollect="1">领取将军经验</button>`
        : `<div class="fgbar mt8"><i style="width:${pct}%"></i></div>
           <div class="fgleft" data-left="${ws.t + 60*60000}">${farmFmt(left)}</div>`}`;
  } else {
    helperHtml = `<p class="small">派一位英雄在工坊干 1 小时，结算给将军经验（历练等级越高给得越多）。</p>
      <button class="btn secondary sm mt8" data-worksend="1">派英雄去帮忙</button>`;
  }
  let forgeHtml;
  if(D.forge){
    const fw = WEAPONS[D.forge.def];
    const left = D.forge.t + fw.ms - Date.now();
    const done = left <= 0;
    const pct = Math.min(100, Math.round((Date.now() - D.forge.t) / fw.ms * 100));
    forgeHtml = `<div class="wsline"><span>${fw.nm} 正在打造 ${fw.nm}</span></div>
      ${done ? `<button class="btn orange sm mt8" data-forgecollect="1">取出武器</button>`
        : `<div class="fgbar mt8"><i style="width:${pct}%"></i></div>
           <div class="fgleft" data-left="${D.forge.t + fw.ms}">${farmFmt(left)}</div>`}`;
  } else {
    forgeHtml = `<p class="small">用矿石和木材打一把武器，另付少量玉币加工费；打完可以装给任意英雄。</p>
      <div class="wplans">${Object.entries(WEAPONS).map(([k,w])=>{
        const ok = Object.keys(w.cost).every(c=>matHave(c) >= w.cost[c]);
        return `<button class="wplan" data-forge="${k}" ${ok?'':'disabled'}>
          <span class="wic">${artBadge(w.nm)}</span>
          <b>${w.nm}</b>
          <small>${w.desc}</small>
          <em style="color:#c2571f">「${w.fx}」</em>
          <em>矿石 ${Object.keys(w.cost).map(c=>ITEM_BY_KEY[c].name+' '+w.cost[c]).join(' · ')} · 加工 <i class="jadecoin"></i>${FORGE_FEE[k]}</em>
        </button>`;
      }).join('')}</div>`;
  }
  const weaponsHtml = (D.weapons||[]).length ? (D.weapons||[]).map(w=>{
    const def = WEAPONS[w.def], owner = weaponOwnerOf(w.u);
    return `<div class="wrow">
      <span class="wic">${artBadge(def.nm)}</span>
      <div class="wmain"><b>${def.nm}</b><small>${def.desc}</small><small style="color:#c2571f">「${def.fx}」${def.fxDesc}</small></div>
      ${owner ? `<span class="wown">${owner}</span><button class="btn ghost sm" data-wunequip="${w.u}">卸下</button>`
              : `<button class="btn secondary sm" data-wequip="${w.u}">装备</button>`}
    </div>`;
  }).join('') : `<div class="card small">还没有武器。选个图纸用矿石打一把。</div>`;

  /* ---- 委托卡片 ---- */
  const rebuildRow = rh.rebuildDone
    ? `<div class="taskrow"><div class="taskinfo"><b>🏠 重建家园</b><small>已完成：桌宠正式在你的家里安顿下来了 🐾</small></div><span class="done-tag">已领取</span></div>`
    : `<div class="taskrow">
        <div class="taskinfo"><b>🏠 重建家园</b><small>播种：${rh.rebuild.planted?'✓':'✗'} · 动物：${rh.rebuild.bought?'✓':'✗'}（奖 <i class="jadecoin"></i> 50）</small></div>
        <button class="taskclaim" data-rebuild>领取</button>
      </div>`;
  const taskRows = rh.tasks.map((t,i)=>{
    const def = homeTaskDef(t); const prog = homeTaskProgress(t); const done = prog >= def.need;
    return `<div class="taskrow">
      <div class="taskinfo"><b>${t.desc}</b><small>进度 ${prog}/${def.need} · 奖 <i class="jadecoin"></i> ${def.jade}</small></div>
      ${t.claim ? '<span class="done-tag">已领取</span>' : `<button class="taskclaim" data-task="${i}" ${done?'':'disabled'}>领取</button>`}
    </div>`;
  }).join('');

  const sections = {
    field: `
      <div class="secttitle">农田 <span class="accsmall">${h.plots.length}/6 块 · 成熟 ${h.plots.filter(plotReady).length}</span></div>
      <div class="fggrid">${plotHtml}</div>
      <div class="row mt8">${plowHtml}<button class="btn orange sm" id="farmAll">一键收获</button></div>`,
    pen: `
      <div class="secttitle">动物栏 <span class="accsmall">${h.pens.length}/3 个 · 可收 ${h.pens.filter(penReady).length}</span></div>
      <div class="fggrid">${penHtml}</div>
      <div class="row mt8">${penAddHtml}</div>`,
    mine: `
      <div class="secttitle">⛏️ 矿场 <span class="accsmall">派英雄去挖，星级和历练越高的挖得越多</span></div>
      <div class="fggrid">${mineHtml}</div>`,
    workshop: `
      <div class="secttitle">工坊 <span class="accsmall">帮忙换将军经验 · 打造武器</span></div>
      <div class="wscard"><div class="wshead">🔨 帮忙 · 将军经验</div>${helperHtml}</div>
      <div class="wscard"><div class="wshead">⚒️ 打造 · 武器</div>${forgeHtml}</div>
      <div class="secttitle">武器库 <span class="accsmall">${(D.weapons||[]).length} 把</span></div>
      ${weaponsHtml}`,
  };

  document.getElementById('page_farm').innerHTML = `
  <div class="petcard farmpet">
    <div class="fpava">${p.type?`<img src="${ART_PET[p.type]}" alt="">`:'🏠'}</div>
    <div class="fpinfo">
      <div class="fpnm">${p.type?petName:'还没领养桌宠'}</div>
      <div class="fpbars">
        <div class="fpbar"><span>🍚 吃饱</span>${petBar(p.full,'full')}</div>
        <div class="fpbar"><span>💗 心情</span>${petBar(p.mood,'mood')}</div>
      </div>
      <div class="fpbuff ${canHelp?'ok':''}">
        ${canHelp ? '战斗中：英雄技能伤害 +8% · 防御塔伤害 +5%（每场消耗 吃饱 8 / 心情 5）'
                  : '现在没精神，战斗里不帮忙（吃饱和心情都要 ≥30）'}
      </div>
    </div>
  </div>
  <div class="row mt8">
    <button class="btn secondary sm" data-pet-feed="1">🥣 喂食</button>
    <button class="btn secondary sm" data-pet-pat="1">✋ 摸摸</button>
    <button class="btn ghost sm" data-gofarmpet="1">更多状态 ›</button>
  </div>
  <div class="homecard">
    <div class="secttitle">桌宠任务 <span class="accsmall">每日刷新 · 玉币报酬</span></div>
    ${rebuildRow}
    ${taskRows}
  </div>
  <div class="htabs">${HOME_TABS.map(([k,t])=>`<button class="htab ${HOME_TAB===k?'on':''}" data-htab="${k}">${t}</button>`).join('')}</div>
  ${sections[HOME_TAB]}
  <div class="card small mt12">🌱 田里收木材和宠物食粮，动物栏主要出食粮，矿场出三种矿石，工坊换将军经验和武器。扩建、种子、幼崽、加工费只花玉币；武器加属性还带特效，装上就在推层里生效。</div>`;

  /* ---- 事件 ---- */
  document.querySelectorAll('[data-htab]').forEach(b=>b.onclick=()=>{ HOME_TAB = b.dataset.htab; PAGES.farm(); });
  document.querySelectorAll('[data-plant]').forEach(b=>b.onclick=()=>farmPlant(+b.dataset.plant));
  document.querySelectorAll('[data-hplot]').forEach(b=>b.onclick=()=>farmHarvestPlot(+b.dataset.hplot));
  document.querySelectorAll('[data-hpen]').forEach(b=>b.onclick=()=>farmHarvestPen(+b.dataset.hpen));
  document.querySelectorAll('[data-buyanimal]').forEach(b=>b.onclick=()=>farmBuyAnimal(+b.dataset.buyanimal));
  const allBtn = document.getElementById('farmAll');
  if(allBtn) allBtn.onclick = ()=>farmHarvestAll();
  const plowBtn = document.getElementById('farmPlow');
  if(plowBtn) plowBtn.onclick = ()=>{
    const c = HOME_PLOW_COST[h.plots.length-3];
    if(!jadeSpend(c)) return;
    farmInit().plots.push({c:null, t:0});
    writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm(); toast('开新田好了，可以多种一块');
  };
  const penBtn = document.getElementById('farmPen');
  if(penBtn) penBtn.onclick = ()=>{
    const c = HOME_PEN_COST[h.pens.length-1];
    if(!jadeSpend(c)) return;
    farmInit().pens.push({a:null, t:Date.now()});
    writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm(); toast('动物栏建好了');
  };
  document.querySelectorAll('[data-mine]').forEach(b=>b.onclick=()=>mineSend(+b.dataset.mine));
  document.querySelectorAll('[data-mrecall]').forEach(b=>b.onclick=()=>mineRecall(+b.dataset.mrecall));
  document.querySelectorAll('[data-mcollect]').forEach(b=>b.onclick=()=>mineCollect(+b.dataset.mcollect));
  const wsend = document.querySelector('[data-worksend]');
  if(wsend) wsend.onclick = ()=>workSend();
  const wcol = document.querySelector('[data-workcollect]');
  if(wcol) wcol.onclick = ()=>workCollect();
  const fcol = document.querySelector('[data-forgecollect]');
  if(fcol) fcol.onclick = ()=>forgeCollect();
  document.querySelectorAll('[data-forge]').forEach(b=>b.onclick=()=>forgeStart(b.dataset.forge));
  document.querySelectorAll('[data-wequip]').forEach(b=>b.onclick=()=>equipWeapon(+b.dataset.wequip));
  document.querySelectorAll('[data-wunequip]').forEach(b=>b.onclick=()=>unequipWeapon(+b.dataset.wunequip));
  document.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>{
    const t = rh.tasks[+b.dataset.task], def = homeTaskDef(t), prog = homeTaskProgress(t);
    if(prog < def.need){ toast('还没完成'); return; }
    t.done = true; t.claim = true; jadeGain(def.jade);
    writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
    toast(`委托完成，玉币 +${def.jade}`);
  });
  const rb = document.querySelector('[data-rebuild]');
  if(rb) rb.onclick = ()=>{
    if(!rh.rebuild.planted || !rh.rebuild.bought){ toast('先种下一块田、养上一头动物'); return; }
    rh.rebuildDone = true; jadeGain(50);
    writeSaveData(currentSaveId(), D); renderRes(); PAGES.farm();
    toast('重建家园完成，玉币 +50');
  };
  const gp = document.querySelector('[data-gofarmpet]');
  if(gp) gp.onclick = ()=>toast('桌宠在右下角，点它能看详细状态');

  document.getElementById('page_farm').dataset.ready = ready;
  if(__farmTimer) clearInterval(__farmTimer);
  __farmTimer = setInterval(()=>{
    const pg = document.getElementById('page_farm');
    if(!pg || !pg.classList.contains('active')) return;
    if(farmReadyCount() !== +pg.dataset.ready){ PAGES.farm(); return; }
    pg.querySelectorAll('[data-left]').forEach(el=>{
      const left = +el.dataset.left - Date.now();
      el.textContent = left > 0 ? farmFmt(left) : '可收获';
    });
  }, 1000);
};

/* ---------- 战斗逻辑（Canvas） ---------- */
let B = null; // battle state
let battleLoop = null;
/* ---------- 高难（突袭）规则：每关固定一种限制组合 ---------- */
const HARD_BAN_POOL = [
  {k:'arrow', n:'箭塔'}, {k:'cannon', n:'炮台'}, {k:'rune', n:'减速塔'}, {k:'hero', n:'英雄塔'}
];
const ENDLESS_AFFIX = [
  {ic:'🌊', nm:'狂潮', ds:'每波额外涌出 2 只敌人',            pack:2},
  {ic:'🩸', nm:'腐蚀', ds:'敌人每秒回复 0.6% 血量',            regen:0.006},
  {ic:'🥀', nm:'断粮', ds:'开局金币只有 70%',                  gold0:0.7},
  {ic:'🧱', nm:'窄地', ds:'可用塔位减少 15%',                  slotMul:0.85},
  {ic:'💨', nm:'迅影', ds:'敌人移速 +15%',                     eSpd:1.15},
  {ic:'🛡️', nm:'重甲', ds:'敌人血量 +18%',                     eHp:1.18},
  {ic:'🕸️', nm:'滞涩', ds:'所有机关冷却 +12%',                 tCd:1.12},
  {ic:'🌫️', nm:'迷雾', ds:'机关射程只有 90%',                  range:0.9},
];
function hardRuleOf(mapId){
  const idx = Math.max(0, MAPS.findIndex(m=>m.id===mapId));
  const ban = HARD_BAN_POOL[idx % HARD_BAN_POOL.length];
  const goldMul = (idx % 2 === 0) ? 0.55 : 1;
  const heartMinus = (idx % 3 === 1) ? 1 : 0;
  const slotCut = (idx % 3 === 2) ? 0.82 : 1;
  const parts = [`禁用${ban.n}`, goldMul<1?'开局金币减半':'开局金币 +60', heartMinus?'城墙少 1 心':'', slotCut<1?'可用塔位 −18%':''].filter(Boolean);
  return {ban:ban.k, banName:ban.n, goldMul, heartMinus, slotCut, text: parts.join(' · ')};
}
function startBattle(mapId, hard, endless){
  prefetchArt([ART_MAP[mapId], ART_BASE, ART_WALL]);
  try{
    if(typeof petBattleCost==='function' && D && D.pet && D.pet.type){
      const wasOk = petCanHelp();
      petBattleCost();
      if(!wasOk) setTimeout(()=>toast('桌宠没精神，这局不帮忙'), 900);
    }
  }catch(e){}
  const layer = endless ? Math.max(MAPS.length+1, D.endlessLv || (MAPS.length+1)) : Math.min(D.highestLayer, MAPS.length);
  const freeTutorial = !endless && !D.tutorialDone && layer <= 1;   // 教学层（第 1 层）只免一次体力
  if(!freeTutorial && !staminaSpend(STAMINA_COST.battle, endless ? '无尽层' : '推一层')) return;
  const team = D.team.map(id=>HERO_MAP[id]).filter(Boolean);   // 过滤掉已不存在的英雄 id，避免队伍出现空位导致报错
  if(!team.length) team.push(HERO_MAP['detective'] || HEROES[0]);
  // 玩家选定的地图优先；未选则按层数顺序推进（越往后越难），不再随机跳图
  const bmap = endless
    ? (MAPS.find(m=>m.id===mapId) || MAPS[Math.floor(Math.random()*MAPS.length)])
    : (MAPS.find(m=>m.id===(mapId||D.curMap)) || MAPS[(layer-1)%MAPS.length] || MAPS[0]);
  D.curMap = bmap.id;
  const mapIdx = Math.max(0, MAPS.findIndex(m=>m.id===bmap.id));
  initRoutes(bmap.id); syncCvSize();
  B = {
    layer, wave: 1, wavesPerLayer: 3,
    hearts: wallHearts(D.wallLv||1), heartsCap: wallHearts(D.wallLv||1),
    gold: 260 + Math.max(0, layer-1)*14 + (typeof techStartGold==='function'?techStartGold():0), mana: layer<=1?60:25, manaMax: 240,   // 开局金币随层数缓涨（实测末层盈余过多，25/层→14/层）
    monsters: [], towers: [], slots: makeSlots(), selectedSlot: null, towerLost: 0,
    warriors: [], projectiles: [], floats: [],
    marked: null,
    answerBurstUntil: 0, combo: 0, bestCombo: 0, rushed: 0, fireUntil: 15000,
    fx: [], sparks: [], pulses: [], banner: null, storms: [], shield: 0, goldWind: null, cdSpeed: null,
    stacks: {}, emberNext: 0,
    team, time: 0, lastSpawn: 0, waveSpawned: 0, waveTotal: 0,
    map: bmap, mapIdx, diff: endless ? 1.32 : (1 + mapIdx*0.03),
    endless: !!endless, hard: false,
    adult: isAdultMode(),   // 成年模式：免答题，机关常驻满火力、能量自回
    minor: isMinorMode(),   // 未成年模式：战斗很简单（敌人偏弱、随便摆塔），但答题才是关键，不答/乱答过不了
    running: true, paused: false,
    skillCd: {}, skillActive: {},
    kills: 0, correct: 0, wrong: 0, expGain: 0, goldGain: 0,
    selectedTower: null, zones: [], towerBuff: null,
  };
  if(B.team && B.team[0] && heroSkillLv(B.team[0])>=10) B.mana += 15;   // 主动 Lv10：开局多 15 能量
  (B.team||[]).forEach(x=>runEntrySkill(x));   // 入场技：战斗开始各触发一次
  try{ const _e = echoBest(); if(_e.pct) setTimeout(()=>toast(`⚡ 同属性回响：${ECHO_CN[_e.elem]} ×${_e.n}，${ECHO_CN[_e.elem]}英雄攻击 +${_e.pct}%`), 1400); }catch(e){}
  // 地图机制
  const _mod = (typeof MAP_MODS!=='undefined' && MAP_MODS[bmap.id]) || null;
  B.mod = _mod;
  B.tCdMul = 1;
  Object.keys(TOWER_RANGE_BASE).forEach(k=>{ TOWER_META[k].range = TOWER_RANGE_BASE[k]; });
  if(_mod){
    if(_mod.eHp)   B.eHpMul  = (B.eHpMul||1)  * _mod.eHp;
    if(_mod.eSpd)  B.eSpdMul = (B.eSpdMul||1) * _mod.eSpd;
    if(_mod.gold)  B.goldMul = (B.goldMul||1) * _mod.gold;
    if(_mod.gold0) B.gold = Math.round(B.gold * _mod.gold0);
    if(_mod.tCd)   B.tCdMul *= _mod.tCd;
    if(_mod.slotMul) B.slots = B.slots.slice(0, Math.max(6, Math.floor(B.slots.length*_mod.slotMul)));
    if(_mod.pack)   B.packAdd = (_mod.pack|0);
    if(_mod.regen)  B.regen = _mod.regen;
    if(_mod.range) Object.keys(TOWER_RANGE_BASE).forEach(k=>{ TOWER_META[k].range = TOWER_RANGE_BASE[k]*_mod.range; });
  }
  if(endless){
    const tier = Math.floor((layer - (MAPS.length+1))/10);   // 0 起，每 10 层一档
    const aff = ENDLESS_AFFIX[tier % ENDLESS_AFFIX.length];
    B.endlessTier = tier; B.endlessAffix = aff;
    B.eHpMul = (B.eHpMul||1) * (1 + 0.10*Math.min(12, tier));
    B.eSpdMul = (B.eSpdMul||1) * (1 + 0.03*Math.min(10, tier));
    B.goldMul = (B.goldMul||1) * (1 + 0.08*Math.min(10, tier));
    if(aff.eHp)   B.eHpMul  = (B.eHpMul||1)  * aff.eHp;
    if(aff.eSpd)  B.eSpdMul = (B.eSpdMul||1) * aff.eSpd;
    if(aff.gold0) B.gold = Math.round(B.gold * aff.gold0);
    if(aff.tCd)   B.tCdMul *= aff.tCd;
    if(aff.slotMul) B.slots = B.slots.slice(0, Math.max(6, Math.floor(B.slots.length*aff.slotMul)));
    if(aff.pack)  B.packAdd = (B.packAdd||0) + (aff.pack|0);
    if(aff.regen) B.regen = Math.max(B.regen||0, aff.regen);
    if(aff.range) Object.keys(TOWER_RANGE_BASE).forEach(k=>{ TOWER_META[k].range = TOWER_RANGE_BASE[k]*aff.range; });
    setTimeout(()=>{ if(B&&B.running) toast(`🌌 边境之外 第 ${layer} 层 · ${aff.nm}：${aff.ds}`, 3000); }, 700);
  }
  if(hard){
    const rule = hardRuleOf(bmap.id);
    B.hard = true; B.hardRule = rule;
    B.eHpMul = (B.eHpMul||1)*1.35; B.eSpdMul = (B.eSpdMul||1)*1.12; B.goldMul = (B.goldMul||1)*1.15;
    if(rule.goldMul < 1) B.gold = Math.round(B.gold * rule.goldMul);
    else B.gold += 60;   // 对应文案：开局金币 +60
    if(rule.heartMinus){ B.hearts = Math.max(1, B.hearts-1); B.heartsCap = B.hearts; }
    if(rule.slotCut < 1) B.slots = B.slots.slice(0, Math.max(6, Math.floor(B.slots.length*rule.slotCut)));
    setTimeout(()=>{ if(B&&B.running) toast('⚔ 高难模式：' + rule.text, 2600); }, 800);
  }
  renderBattleShell();
  go('battle');
  if(!B.adult){ pickQuestion(D); renderQuestion(); }
  if(layer<=1){   // 教学层：把最要紧的三件事按节奏说一遍
    setTimeout(()=>{ if(B&&B.running) toast('🎓 教学层：点路上带 ＋ 的空石台造机关塔'); }, 1400);
    setTimeout(()=>{ if(B&&B.running) toast('答对一题 → 全场火力全开 + 金币 + 能量；答错 → 只扣 2 金币'); }, 5200);
    setTimeout(()=>{ if(B&&B.running) toast('下方答题：塔才开火、金币和能量也靠它，攒够能量才能放英雄大招'); }, 9000);
  }
  if(battleLoop) cancelAnimationFrame(battleLoop);
  let last = performance.now();
  const loop = (now)=>{
    if(!B || !B.running){ battleLoop=null; return; }
    const dt = Math.min(50, now-last); last = now;
    if(!B.paused) updateBattle(dt, now);
    drawBattle();
    battleLoop = requestAnimationFrame(loop);
  };
  battleLoop = requestAnimationFrame(loop);
}
function stopBattle(){ if(battleLoop) cancelAnimationFrame(battleLoop); battleLoop=null; }

function renderBattleShell(){
  renderTop(B.rogue ? `乱斗 第 ${B.layer}/${ROGUE.MAX_LAYER} 层` : `第 ${B.layer} 层 · 守城`, true);
  const team = B.team;
  document.getElementById('page_battle').innerHTML = `
  ${B.rogue ? `<div class="rg-tip">⚠ 临时英雄 · 本局有效，不入库 · 本局已抽 ${ROGUE.drawn} 次</div>` : ''}
  <div class="battle-top">
    <span>第 <b>${B.layer}</b> 层 · 波次 <b>${B.wave}/${B.wavesPerLayer}</b></span>
    <span class="hearts">${'❤️'.repeat(B.hearts)}${'🖤'.repeat(Math.max(0,B.heartsCap-B.hearts))}</span>
    <span><img class="ico" src="${ART_UI.gold}"> <b id="bGold">${B.gold}</b></span>
    <span>⚡ <b id="bMana">${Math.floor(B.mana)}</b></span>
    <span class="combochip" id="bCombo">🔥 连对 0</span>
    <span class="firechip" id="bFire">🔥 火力全开</span>
  </div>
  <div class="battle-sub">
    <button class="rushbtn" id="rushBtn">⏩ 催战</button>
    <button class="rushbtn" id="svToggle">🎬 演出 ${D.opts&&D.opts.svBattle===0?'关':'开'}</button>
    <span id="waveLine"></span>
    <span class="bs-map">${B.map?.name||''} ${B.map?.buffName||''}</span>
  </div>
  <div class="battle-main">
    <div class="battle-field" id="battleField">
      <canvas id="battleCanvas"></canvas>
      <div class="towerpanel" id="towerPanel"></div>
      <div class="buildbar" id="buildbar"></div>
    </div>
    <div class="battle-panel">
      <div id="questionWrap">
        <div class="qtip" id="qTip">⏳ 读题保护 · 敌人减速 50%，答完题才恢复</div>
        <div class="qcard" id="qText">加载中…</div>
        <div class="qopts" id="qOpts"></div>
        <div class="small" id="qFeedback"></div>
      </div>
      <div class="skillbtns" id="skillBtns"></div>
      <button class="btn ghost" style="width:100%" id="quitBattle">${B.rogue?'结束本局':'撤退'}</button>
    </div>
  </div>`;
  // 成年模式：隐藏答题区，机关常驻火力、能量自回，直接靠战斗/机关塔推进
  const _qw = document.getElementById('questionWrap');
  if(_qw && B.adult) _qw.style.display = 'none';
  renderBuildbar();
  renderSkillBtns();
  document.getElementById('quitBattle').onclick = ()=>endBattle(false);
  document.getElementById('rushBtn').onclick = ()=>rushWave();
  const svt = document.getElementById('svToggle');
  if(svt) svt.onclick = ()=>{
    D.opts = D.opts || {};
    D.opts.svBattle = (D.opts.svBattle===0) ? 1 : 0;
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    svt.textContent = '🎬 演出 ' + (D.opts.svBattle===0?'关':'开');
    toast(D.opts.svBattle===0 ? '战斗内技能演出已关闭' : '战斗内技能演出已开启');
  };
  updateWaveLine();
  const cv = document.getElementById('battleCanvas');
  cv.addEventListener('click', onCanvasClick);
}

function renderBuildbar(){
  const bar = document.getElementById('buildbar'); if(!bar || !B) return;
  const total = B.slots.length, built = B.slots.filter(s=>s.tower).length, rub = B.slots.filter(s=>s.rubble).length;
  const avgLv = built ? (B.towers.reduce((a,t)=>a+t.level,0)/built).toFixed(1) : '0';
  bar.innerHTML = `<div style="font-size:12px;color:#5a4a36;line-height:1.5;text-align:center">
    🗺 ${B.map.name} · ${ROUTE_GEOM.length}路 · 难度 ×${(B.diff||1).toFixed(2)}${B.hard?` · <b style="color:#ff9c5a">⚔ 高难</b> <span style="opacity:.75;font-size:11px">${B.hardRule?B.hardRule.text:''}</span>`:''}　🏗 路旁塔位 <b>${built}/${total}</b>　平均等级 ${avgLv}${rub?`　<span style="color:#b4523a">废墟 ${rub}</span>`:''}<br>
    <span style="font-size:11px;opacity:.75">点空石台建造 · 点塔升级或回收 · 塔会被敌人拆掉</span></div>`;
}
const TOWER_KEYS = ['arrow','cannon','rune','hero'];
function buildTower(slot, k){
  const meta = TOWER_META[k]; if(!meta) return;
  if(B.hardRule && B.hardRule.ban === k){ toast(`高难限制：本关禁用${B.hardRule.banName}`); return; }
  const cost = Math.round(TOWER_COSTS[k].build * (slot.rubble ? REBUILD_RATE : 1) * (B.buildMul||1) * towerCostMul());
  if(B.gold < cost){ toast('金币不足'); return; }
  B.gold -= cost;
  const hp0 = Math.round((meta.hp + ((B.rogue?1:(D.wallLv||1))-1)*25) * (B.towerHpMul||1));   // 城墙等级越高，塔基越结实（乱斗固定 1 级）
  const t = {type:k, lane:slot.lane, slot, level:1, mode:'first', invested:cost, hp:hp0, maxHp:hp0, cd:0};
  // 出生朝向：先朝着自己那条路（真打起来会转向锁定的敌人）
  const nr0 = nearestRoute(slot.x, slot.y), tp0 = lanePos(nr0.lane, nr0.p);
  t.aim = Math.atan2((tp0.y-slot.y)*CH, (tp0.x-slot.x)*CW); t.aimAng = t.aim;
  slot.tower = t; slot.rubble = false;
  B.towers.push(t);
  statAdd('build',1);
  statAdd('build_'+k,1);   // 分塔型统计：收藏馆「四种机关都用过」用得上
  B.selectedTower = t; B.selectedSlot = null;
  toast(`${slot.rubble?'重建':'建造'}${meta.name}（第${slot.lane+1}路）`);
  renderTowerPanel(); renderBuildbar(); renderRes();
}
function upgradeTower(t){
  if(!t) return;
  const capLv = towerMaxLv(t.type);
  if(t.level >= capLv){
    toast(t.level >= TECH_MAX_LV ? '已经满级' : `满级了：到「防御工事」研究「${TOWER_META[t.type].name} · 解锁专精」才能升到专精 III`);
    return;
  }
  const cost = Math.round(TOWER_COSTS[t.type]['up'+t.level] * towerCostMul());
  if(B.gold < cost){ toast('金币不足'); return; }
  B.gold -= cost; t.level++; t.invested = (t.invested||0) + cost;
  t.maxHp += 40; t.hp = Math.min(t.maxHp, t.hp + 40);
  toast(`${TOWER_META[t.type].name} 升级至 ${['','','专精 I','专精 II','专精 III'][t.level]}`);
  renderTowerPanel(); renderBuildbar(); renderRes();
}

/* 催战（参考 KR 提前开波）：提前把下一波敌人叫来，立刻拿赏金，但压力更大 */
function rushWave(){
  if(!B || !B.running) return;
  if(B.rushUsedWave === B.wave){ toast('这一波已经催过了'); return; }
  if(B.wave >= B.wavesPerLayer){ toast('已经是本层最后一波'); return; }
  const nextWave = B.wave + 1;
  spawnEnemies(nextWave, GROUP_SIZE(nextWave));
  B.rushUsedWave = B.wave;
  B.gold += 20; B.goldGain += 20; B.rushed++;
  B.floats.push({text:'催战 +20💰', x:0.62, y:0.12, life:1.4, color:'#e08c1e', big:true});
  updateWaveLine(); renderRes();
}

function updateWaveLine(){
  const el = document.getElementById('waveLine'); if(!el || !B) return;
  const total = B.waveTotal || GROUP_SIZE(B.wave)*2;
  const left = Math.max(0, total - B.waveSpawned);
  const eliteWave = B.wave >= 2 && B.wave % 2 === 0;
  const nextElite = (B.wave+1) >= 2 && (B.wave+1) % 2 === 0;
  el.textContent = `本波待出场 ${left} 只${eliteWave?'（含精英1）':''} · 下一波 ${GROUP_SIZE(B.wave+1)*2} 只${nextElite?'含精英':''}`;
  const btn = document.getElementById('rushBtn');
  if(btn){
    const done = B.rushUsedWave === B.wave || B.wave >= B.wavesPerLayer;
    btn.disabled = done;
    btn.textContent = done ? '⏩ 已催战' : '⏩ 催战 +20';
  }
}

/* 自动锁定：固定打最靠近城门的敌人（progress 最大）。不做排序，O(n) 取最优，省算力 */
function sortTargets(t){
  const meta = TOWER_META[t.type] || TOWER_META.arrow;
  const R = CW * (meta.range || 0.3);
  let best = null, bp = -1;
  const ms = B.monsters;
  for(let i=0;i<ms.length;i++){
    const m = ms[i];
    if(!m || !m.alive || m.px==null || m.progress<=0.02) continue;
    if(pxDist(m.px, m.py, t.slot.x, t.slot.y) > R) continue;
    if(m.progress > bp){ bp = m.progress; best = m; }
  }
  return best ? [best] : [];
}
/* 开火表现：箭矢 / 炮弹 / 刀光 */
function addShot(t, m, kind){
  const sm = TOWER_META[t.type] || TOWER_META.arrow;
  if(!B.fx) B.fx = [];
  if(B.fx.length > 40) B.fx.shift();
  const MP = monsterPos(m);
  B.fx.push({
    kind, x0:t.slot.x, y0:t.slot.y,
    x1:MP.x, y1:MP.y,
    t0:B.time, dur: kind==='shell'?280:170,
    color: ELEM_COLOR[sm.element] || '#ffe6a8'
  });
  t.kick = B.time;
  t.aim = Math.atan2((MP.y - t.slot.y)*CH, (MP.x - t.slot.x)*CW);
}

/* 伤害结算：护甲特性 + 元素抗性（敌人图鉴里的防御百分比终于生效） */
const ELEM_COLOR = Object.assign({emotion:'#d94a3d', reason:'#3f7fd0', memory:'#d99a26'}, Object.fromEntries(Object.entries(ELEM_DEFS||{}).map(([k,v])=>[k,v.color])));
/* 答题火力系数：答对后续火，长时间不答一路衰减到 7%（教学层不衰减） */
function fireMulNow(){
  if(B && B.adult) return 1;   // 成年模式：机关常驻满火力，不因熄火衰减
  if(!B || B.layer<=1) return 1;
  const over = (B.time - (B.fireUntil||0))/1000;
  if(over <= 0) return 1;
  if(B.minor) return Math.max(0.07, 1 - over*0.02);   // 未成年：不答题一路压到 7% 火力，塔基本打不动
  return Math.max(0.34, 1 - over*0.012);
}
function teamElemMul(elem){
  let m = 1;
  const S = B.stacks || {};
  if(B.team) B.team.forEach(h=>{
    const L = (typeof stackLv==='function' ? stackLv(h) : (h.levels&&h.levels[0])) || {};
    if(h.id==='michael'){ if(B.hearts >= B.heartsCap) m += (L.michaelSkyPct||0)/100; }
    if(h.id==='moyaoshi') m += (L.myEmotionPct||0)/100;
    if(h.id==='palasha'){ const lost = Math.max(0, Math.min(3, (B.heartsCap||0) - B.hearts)); m += lost*(L.pashaPerHeartPct||0)/100; }
    if(h.id==='icarus') m += (S.light||0)*(L.icTeamPerLayerPct||0)/100;
    if(h.id==='muheng') m += (S.wood||0)*(L.mhAtkPerLayerPct||0)/100;
    if(h.id==='hengji' && elem==='memory') m += (S.star||0)*(L.hengStackPct||0)/100;
    if(h.id==='feixian' && elem==='emotion') m += (S.strings||0)*(L.fxStringPct||0)/100;
    if(h.id==='libai' && elem==='emotion') m += (S.wine||0)*(L.lbTeamPerPct||0)/100;
    if(h.id==='huayin' && elem==='emotion') m += (S.cheer||0)*(L.hyTeamPerPct||0)/100;
    if(h.id==='starknight' && elem==='emotion') m += (L.sknEmotionPct||0)/100;
    if(h.id==='magicalgirl' && elem==='memory') m += (L.mgMemoryPct||0)/100;
    if(h.id==='satan' && elem==='memory') m += (L.satMemBuffPct||0)/100;
    if(h.id==='qinglong' && elem==='memory') m += (L.qlMemBuffPct||0)/100;
    if(h.id==='cybergirl' && elem==='memory') m += (L.cyMemBuffPct||0)/100;
    if(h.id==='haiwang' && elem==='emotion') m += (L.hwEmotionPct||0)/100;
    if(h.id==='chixiao' && elem==='reason') m += (L.cxReasonPct||0)/100;
    if(h.id==='alice' && elem==='reason') m += (L.alReasonPct||0)/100;
    if(h.id==='kyogenshi' && elem==='emotion') m += (L.kyEmotionPct||0)/100;
    if(h.id==='binder' && elem==='memory') m += (L.bdMemBuffPct||0)/100;
    if(h.id==='ruibao' && elem==='memory') m += (L.rbMemBuffPct||0)/100;
    if(h.id==='longjun' && elem==='memory') m += (L.sljMemBuffPct||0)/100;
    if(h.id==='jiutail' && elem==='emotion') m += (L.jyEmotionPct||0)/100;
    if(h.id==='leiming' && elem==='reason') m += (L.lmReasonPct||0)/100;
    if(h.id==='canglong' && elem==='reason') m += (L.clReasonPct||0)/100;
    if(h.id==='weixiu' && elem==='reason') m += (L.wxReasonPct||0)/100;
    if(h.id==='cuifeng' && elem==='emotion') m += (L.cfEmotionPct||0)/100;
    if(h.id==='zhiyu' && elem==='memory') m += (L.zyMemBuffPct||0)/100;
  });
  if(B.elemBoost && B.time < B.elemBoost.until && B.elemBoost.elem === elem) m += (B.elemBoost.pct||0)/100;
  return m;
}
function towerSpeedMul(){
  let m = 1;
  if(B.team) B.team.forEach(h=>{
    const L = (typeof stackLv==='function' ? stackLv(h) : (h.levels&&h.levels[0])) || {};
    if(h.id==='luban') m *= 1 + ((B.stacks&&B.stacks.luban)||0)*(L.lubanLayerIntPct||0)/100;
    if(h.id==='lingpaoyuan'){ const p = Math.min(L.lpCapPct||10, (B.lpPoints||0)*(L.lpPerPointPct||2)); m *= 1 + p/100; }
  });
  return m;
}
function towerCostMul(){
  let m = 1;
  if(B.team) B.team.forEach(h=>{
    const L = (typeof stackLv==='function' ? stackLv(h) : (h.levels&&h.levels[0])) || {};
    if(h.id==='luban') m *= 1 - Math.min(0.5, ((B.stacks&&B.stacks.luban)||0)*(L.lubanLayerCostPct||0)/100);
  });
  return m;
}
function hitEnemy(m, amount, element, src){
  if(!m.alive) return 0;
  if(B.time < (m.dreamUntil||0)) return 0;
  if(B.time < (m.banishedUntil||0)) return 0;
  if(m.resonance){ amount *= 1 + m.resonance/100; m.resonance = 0; }
  const skillDmg = (src==='skill') || (!src && B.skillCtx);
  let d = amount;
  // 技能同样吃"答题火力"：熄火时放的技能大打折扣（答对题的全场齐射不受此限）
  if(skillDmg && !src && B.skillCtx && B.skillPower!=null) d *= B.skillPower;
  if(B.time < (m.freezeUntil||0)) d *= 1.2;                       // 冻结目标 +20% 伤害
  if(B.time < (m.stoneUntil||0)) d *= 1 + (m.stoneVsPct||35)/100;   // 美杜莎·石化目标易伤
  if(m.armorBreakUntil && B.time < m.armorBreakUntil) d *= 1 + (m.armorBreak||0);  // 破甲
  if(m.vulnUntil && B.time < m.vulnUntil) d *= 1 + (m.vulnPct||0)/100;             // 易伤
  if(m.starMarkUntil && B.time < m.starMarkUntil) d *= 1 + (m.starMarkAmp||0)/100;  // 星斗·星标
  if(m.weakenUntil && B.time < m.weakenUntil) d *= 0.85;                            // 拓印家·削弱
  d *= (typeof teamElemMul==='function') ? teamElemMul(element) : 1;                 // 全队属性增伤（新角色被动）
  d *= (typeof elemCounterMul==='function') ? elemCounterMul(normElem(element), normElem(m.def && m.def.element)) : 1;   // 八属性克制环
  if(m.circleUntil && B.time < m.circleUntil && element==='reason') d *= 1 + (m.circlePct||40)/100;  // 祖冲之·割圆
  if(skillDmg && m.silencedUntil && B.time < m.silencedUntil) d *= 1.15;             // 沉默目标更脆
  const ab = m.def.ability;
  if(ab==='armor' && !skillDmg) d *= (1 - (m.def.abilityValue||0.3));   // 护甲：只挡塔的物理，技能绕开
  if(skillDmg && m.wardPct) d *= (1 - m.wardPct/100);                   // 抗法伤：只挡技能
  // 技能盾：先吸技能伤害，破了才掉血
  if(skillDmg && m.shield>0){
    const abs = Math.min(m.shield, d);
    m.shield -= abs; d -= abs;
    if(abs > 0){
      m.shieldHitAt = B.time;
      const MP = monsterPos(m);
      B.floats.push({text:`盾 -${Math.round(abs)}`, absX:MP.x, absY:MP.y-0.05, life:0.6, color:'#5aa9e6', small:true});
    }
    if(m.shield <= 0.5){ m.shield = 0; const MP = monsterPos(m); burstSparks(m, '#8fd2ff', 8); B.floats.push({text:'护盾破碎', absX:MP.x, absY:MP.y-0.075, life:1, color:'#5aa9e6', small:true}); }
  }
  const df = (m.def.defense||[]).find(x=>normElem(x.element)===normElem(element));
  if(df) d *= (1 - Math.min(0.6, (df.pct||0)/100));
  m.hp -= d;
  m.hitAt = B.time;
  if(m.starMarkUntil && B.time < m.starMarkUntil){
    m.starEcho = (m.starEcho||0) + 1;
    if(m.starEcho >= (m.starNeed||10)){
      m.starEcho = 0;
      const _bd = (B.team&&B.team[0]?heroAtkOf(B.team[0]):100)*(m.starBurst||400)/100;
      m.hp -= _bd;
      const MPb = monsterPos(m);
      B.floats.push({text:`✨ 星痕引爆 ${Math.round(_bd)}`, absX:MPb.x, absY:MPb.y-0.07, life:1.1, color:'#8a5fe8', small:true});
      if(m.hp<=0) killMonster(m);
    }
  }
  if(Math.random() < 0.75) burstSparks(m, ELEM_COLOR[element] || '#ffe6a8', 2);
  if(d >= 40) showDamage(m, d, ELEM_COLOR[element] || '#fff');
  if(m.hp<=0) killMonster(m);
  return d;
}
function showDamage(m, d, color){
  if(B.floats.filter(f=>f.dmg).length > 14) return;
  const MP = monsterPos(m);
  B.floats.push({text:String(Math.round(d)), absX:MP.x, absY:MP.y-0.035, life:0.6, color, dmg:true, small:true});
}
function burstSparks(m, color, n){
  const MP = monsterPos(m); const x = MP.x, y = MP.y;
  for(let i=0;i<(n||4);i++){
    B.sparks.push({x, y, vx:(Math.random()-0.5)*0.14, vy:(Math.random()-0.5)*0.10-0.02, life:1, color});
  }
}
function renderTowerPanel(){
  const box = document.getElementById('towerPanel'); if(!box) return;
  const t = B.selectedTower;
  if(t && !B.towers.includes(t)) B.selectedTower = null;
  const sel = B.selectedTower, slot = B.selectedSlot;
  // 空槽位 / 废墟：选择塔种
  if(!sel && slot && !slot.tower){
    box.style.display='block';
    box.innerHTML = `
      <div class="tp-head"><b>${slot.rubble?'废墟 · 可重建':'空槽位'}</b><span class="tp-lv">第${slot.lane+1}路</span><button class="tp-x" data-tpclose="1">×</button></div>
      <div class="tp-meta">建在路旁，不挡行军${slot.rubble?` · 重建 ${Math.round(REBUILD_RATE*100)}% 价`:''}</div>
      <div class="tp-build">${TOWER_KEYS.map(k=>{
        const c = Math.round(TOWER_COSTS[k].build*(slot.rubble?REBUILD_RATE:1));
        return `<button class="bcell" data-tpbuild="${k}" ${B.gold<c?'disabled':''}>
          <img src="${ART_TOWER[towerArtKey(k)]}" alt=""><b>${TOWER_META[k].name}</b><span>${c}💰</span><i class="bdesc">${TOWER_META[k].desc}</i></button>`;
      }).join('')}</div>`;
    box.querySelector('[data-tpclose]').onclick = ()=>{ B.selectedSlot=null; renderTowerPanel(); };
    box.querySelectorAll('[data-tpbuild]').forEach(b=>b.onclick=()=>buildTower(slot, b.dataset.tpbuild));
    return;
  }
  if(!sel){ box.style.display='none'; box.innerHTML=''; return; }
  const meta = TOWER_META[sel.type];
  const refund = Math.round((sel.invested||0)*0.7);
  const T = {arrow:2.2, cannon:2.2, rune:2.6, hero:2.2}[sel.type];
  const capLv = towerMaxLv(sel.type);
  const upCost = sel.level<capLv ? TOWER_COSTS[sel.type]['up'+sel.level] : null;
  const hpPct = Math.max(0, Math.min(100, sel.hp/sel.maxHp*100));
  box.style.display='block';
  box.innerHTML = `
    <div class="tp-head"><b>${meta.name}</b><span class="tp-lv">${sel.level>=TECH_MAX_LV?'MAX':'Lv.'+sel.level}</span><button class="tp-x" data-tpclose="1">×</button></div>
    <div class="tp-meta">${ELEM_NAME[meta.element]}伤害 · 间隔 ${T}s · 第${sel.lane+1}路</div>
    <div class="tp-hp"><div class="tp-hpbar"><i class="${hpPct<40?'low':''}" style="width:${hpPct}%"></i></div><span>${Math.ceil(sel.hp)}/${sel.maxHp}</span></div>
    <button class="tp-up" data-tpup="1" ${upCost&&B.gold>=upCost?'':'disabled'}>${upCost?`升级 → ${['','','专精 I','专精 II','专精 III'][sel.level+1]} · ${upCost}💰`:(sel.level>=TECH_MAX_LV?'已满级':'🔒 需科技解锁专精 III')}</button>
    <button class="tp-sell" data-tpsell="1">回收 +${refund}💰</button>`;
  box.querySelector('[data-tpclose]').onclick = ()=>{ B.selectedTower=null; renderTowerPanel(); };
  const upBtn = box.querySelector('[data-tpup]');
  if(upBtn) upBtn.onclick = ()=>upgradeTower(sel);
  box.querySelector('[data-tpsell]').onclick = ()=>{
    const back = Math.round((sel.invested||0)*0.7);
    B.gold += back; B.goldGain += back;
    sel.slot.tower = null; sel.slot.rubble = false;
    B.towers = B.towers.filter(x=>x!==sel);
    B.selectedTower = null;
    renderTowerPanel(); renderBuildbar(); renderRes();
    toast(`已回收${meta.name}，返还 ${back} 金币`);
  };
}
function renderSkillBtns(){
  const box = document.getElementById('skillBtns'); if(!box) return;
  box.innerHTML = B.team.map(h=>{
    const cd = B.skillCd[h.id]||0;
    const isCap = B.team[0].id === h.id;
    const cost = Math.ceil(manaCostOf(h) * (isCap?1:1.25));
    const can = cd<=0 && B.mana>=cost;
    return `<button class="skillbtn" data-skill="${h.id}" ${can?'':'disabled'} title="${h.skillName} · ${skillTagOf(h)}">
      <span class="sb-name">${h.skillName}</span>
      <span class="sb-tag">${skillTagOf(h)}${STACK_META[h.id]?` · ${STACK_META[h.id].name}${stackOf(h)}`:''}${isCap?'':' ·1.25×'}</span>
      <span class="sb-cost${B.mana<cost?' low':''}">⚡${cost}</span>
      ${cd>0?`<i class="cd">${Math.ceil(cd)}s</i>`:''}
    </button>`;
  }).join('');
  box.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>castSkill(b.dataset.skill));
}
function manaCostOf(h){
  const cost = h.levels?.[0]?.cost||0;
  return Math.max(0, Math.min(120, Math.round(cost)));
}
function castSkill(id){
  const h = HERO_MAP[id]; if(!h || !B.team.some(x=>x.id===id)) return;
  const isCap = B.team[0].id === id;
  const cost = Math.ceil(manaCostOf(h) * (isCap?1:1.25));   // 非队长耗能量更多
  const cd = (h.levels?.[0]?.cd || 30) * (isCap?1:1.15) * (1 - cdCutOf(h));   // 主动 Lv5 + 「冷却」加点都在这里减
  if((B.skillCd[id]||0)>0 || B.mana<cost) return;
  B.mana -= cost; B.skillCd[id] = cd;
  // 技能威力 = 火力 × 连对攒力：连对 3 题才满额，熄火时再打折扣，杜绝"挂机放技能"通关
  B.skillPower = Math.pow(fireMulNow(), 1.35) * (0.18 + 0.82*Math.min(1, (B.combo||0)/3));
  B.skillActive[id] = {until: B.time + 8, hero: h};
  skillCinematic(h, h.skillName);
  battleSkillShow(h);
  B.flash = SKILL_TIER(h)===2 ? 0.14 : (SKILL_TIER(h)===1 ? 0.20 : 0.30);
  const _slv = heroSkillLv(h);
  let SK = skillPowerMul(h);   // 决战技等级 × 节点加成
  let c6 = 0;
  if(_slv>=6 && (B.combo||0)>=3){ SK *= 1.6; c6 = 1; }   // 六命·终焉：连对满 3 时爆发
  const L = (h.levels && h.levels[_slv>=8?2:_slv>=4?1:0]) || h.levels?.[0] || {};
  const plan = skillPlan(h, L);
  if(_slv>=8){          // 主动 Lv8：范围与持续拉大，命中定身
    if(plan.sec) plan.sec = plan.sec*1.2;
    if(plan.dur) plan.dur = plan.dur*1.2;
    if(plan.r) plan.r = Math.min(0.4, plan.r*1.2);
    plan.freeze = Math.max(plan.freeze||0, 1.2);
  }
  let tag;
  B.skillCtx = true;
  try { tag = runSkill(h, L, SK, plan); }
  finally { B.skillCtx = false; }
  // 卢米埃尔·胶片：记录本局伤害最高的一次技能
  if(plan.exec !== 'replay'){
    const _est = (plan.pct||0) + (plan.dps||0)*2 + (plan.perBarrier||0)*3 + (plan.burst||0);
    if(!B.lastBigSkill || _est >= (B.lastBigSkill.est||0)){
      B.lastBigSkill = {h, L, SK, plan, est:_est};
    }
  }
  // 双声·二重唱：概率立刻再释放一次（威力打折）
  if(h.id === 'shuangsheng' && Math.random() < (L.ssDoubleChance||30)/100){
    const _save2 = B.skillPower;
    try { runSkill(h, L, SK*((L.ssDoublePct||50)/100), plan); } finally { B.skillPower = _save2; }
    B.floats.push({text:'🎤 二重唱 · 追加一次', x:0.5, y:0.33, life:1.3, color:'#8a5fe8'});
  }
  // 连携技：同属性队友释放决战技时助战一次
  (B.team||[]).forEach(x=>{ if(x.id!==h.id && x.element===h.element) runLinkSkill(h, x); });
  if(c6){ B.mana = Math.min(B.manaMax, B.mana + 12); }   // 六命返还能量
  B.floats.push({text:`${h.skillName}${tag?' · '+tag:''}${c6?' · 终焉 ×1.6':''}`, x:0.5, y:0.30, life:1.5, color:'#8a5fe8', big:true});
  renderSkillBtns();
}

/* ---------- 技能效果：统一执行器（描述过长的按可玩性简化，但一定真的生效） ---------- */
function skillPlan(h, L){
  for(const [k, f] of SKILL_RULES){ if(L[k]!=null && L[k]!==0) return f(L); }
  const st = L.skillType;
  if(st==='frost') return {exec:'zone', kind:'frost', dps:L.dps||60, slow:L.slow||30, freeze:L.freeze||0, sec:L.dur||4, r:L.r||0.15};
  if(st==='fire')  return {exec:'zone', kind:'fire',  dps:L.dps||60, slow:L.slow||0,  freeze:0, sec:L.dur||4, r:L.r||0.16};
  if(st==='blast') return {exec:'zone', kind:'blast', dps:L.dps||120, slow:L.slow||0, freeze:0, sec:L.dur||2.5, r:L.r||0.13};
  if(st==='shred') return {exec:'zone', kind:'shred', dps:L.dps||50, slow:L.slow||20, freeze:0, sec:L.dur||6, r:L.r||0.18, armor:L.armor||0.3, buff:{atk:L.atk||1.15, spd:L.spd||0.85}};
  if(st==='aura')  return {exec:'buff', atk:L.atk||1.15, spd:L.spd||0.9, dur:L.dur||6, heal:0.3};
  return {exec:'global', pct:150};
}
const SKILL_RULES = [
  ['lbBasePct', L=>({exec:'global', pct:L.lbBasePct, per:L.lbPerWinePct, root:L.lbRootSec, vuln:L.lbVulnPct, vulnDur:L.lbVulnDur, buff:{atk:1+(L.lbBuffAtkPct||25)/100, spd:1-(L.lbBuffSpdPct||25)/100, dur:L.lbBuffDur||6}, exclude:L.lbExclude, hintN:L.lbHintN})],
  ['medusaStoneN', L=>({exec:'control', n:L.medusaStoneN, freeze:L.medusaStoneSec||3, stone:1, vuln:L.medusaVulnPct||40, stoneVs:L.medusaVsStonePct||35, burst:L.medusaBurstPct||180, dmgPct:90})],
  ['exclude', L=>({exec:'exclude', n:L.exclude||1})],
  ['reviveDur', L=>({exec:'heal', hearts:L.reviveHeal||2})],
  ['unicornIntervalMul', L=>({exec:'buff', atk:1+(L.unicornDmgPct||30)/100, spd:L.unicornIntervalMul||0.5, dur:L.unicornDur||10})],
  ['bomberDmg', L=>({exec:'multi', n:3, pct:L.bomberDmg, rand:true, splash:true})],
  ['magicianTrue', L=>({exec:'multi', n:2+Math.floor(Math.random()*8), pct:L.magicianDmg, rand:true, stunLast:3})],
  ['knockChance', L=>({exec:'control', knock:0.5, slow:L.knockSlowPct, sec:L.knockSlowSec, dmgPct:L.knockDmgBoostPct})],
  ['zhupaoshiCannonDmg', L=>({exec:'storm', sec:L.zhupaoshiDur||15, tick:3, pct:L.zhupaoshiCannonDmg, n:1, rand:true, buff:{atk:1+(L.zhupaoshiPowerPct||25)/100, spd:1}})],
  ['guanxingCdSpeedPct', L=>({exec:'buff', cdspeed:L.guanxingCdSpeedPct, dur:L.guanxingDur})],
  ['volleyDmg',  L=>({exec:'multi', n:3, pct:L.volleyDmg, pick:'front'})],
  ['shipDmg',    L=>({exec:'control', dmgPct:L.shipDmg, knock:1, slow:L.shipSlowPct||30, sec:L.shipSlowSec||3})],
  ['tsunamiDps', L=>({exec:'storm', sec:5, tick:1, pct:L.tsunamiDps, freeze:L.tsunamiFreeze||0})],
  ['mermaidFrozenVulnPct', L=>({exec:'storm', sec:4, tick:1, pct:120, freeze:L.freeze||5, knock:0.4})],
  ['drainPct',   L=>({exec:'nuke', pick:'strong', hpPct:L.drainPct, splash:true})],
  ['breathDmg',  L=>({exec:'breath', pct:L.breathDmg, bossPct:L.breathBossDmg, cap:L.breathCapMul})],
  ['duelBossDmg',L=>({exec:'nuke', pick:'strong', pct:L.duelBossDmg, slay:true})],
  ['meteorCount',L=>({exec:'multi', n:L.meteorCount, pct:L.meteorDmg, rand:true, splash:true})],
  ['diangongDmg',L=>({exec:'multi', n:5, pct:L.diangongDmg, rand:true, stunLast:L.diangongParalyzeSec||1})],
  ['verdictDurSec', L=>({exec:'control', pick:'strong', root:Math.max(2,L.verdictDurSec/3), slow:L.verdictSlowPct, sec:L.verdictDurSec, vuln:L.verdictLtngBoostPct, dmgPct:80})],
  ['xuenvDmg',   L=>({exec:'control', n:3, freeze:L.xuenvLockSec, dmgPct:L.xuenvDmg, splash:L.xuenvSplashPct})],
  ['archDmgPct', L=>({exec:'global', pct:L.archDmgPct, per:L.archPerStackDmgPct, root:L.archPullSec, barrier:L.archBarrierBack, pull:true, exclude:L.archExclude})],
  ['carnivalDmg',L=>({exec:'storm', sec:L.carnivalDur, tick:L.carnivalTickSec, pct:L.carnivalDmg, bossTrue:L.carnivalBossTrue, exclude:L.wanExclude, hintN:L.wanHintN})],
  ['zhezhiDmg',  L=>({exec:'storm', sec:L.zhezhiDur, tick:1, pct:L.zhezhiDmg, n:L.zhezhiTargets||2, slow:L.zhezhiSlowPct, exclude:L.zzExclude, hintN:L.zzHintN})],
  ['qinDmgPct',  L=>({exec:'global', pct:L.qinDmgPct, bonusPct:L.qinBonusPct})],
  ['shenghenDmgPerLayer', L=>({exec:'global', perBarrier:L.shenghenDmgPerLayer, root:L.shenghenRootSec, barrier:1})],
  ['aoePerStackPct', L=>({exec:'global', pct:L.aoeBasePct, perIntent:L.aoePerStackPct})],
  ['strikePct',  L=>({exec:'nuke', pick:'strong', pct:L.strikePct, execute:L.executePerTenPct})],
  ['coinDmgPct', L=>({exec:'multi', n:L.coinMax||6, pct:L.coinDmgPct, rand:true})],
  ['shiyirenDmgPct', L=>({exec:'multi', n:2, pct:L.shiyirenDmgPct, rand:true, cdSec:L.shiyirenCdSec})],
  ['fengineCannonDmg', L=>({exec:'storm', sec:L.fengineDur, tick:3, pct:L.fengineCannonDmg, n:1, rand:true, buff:{atk:1.15, spd:0.8}})],
  ['heiranLeaderCdSec', L=>({exec:'buff', cdcut:L.heiranLeaderCdSec})],
  ['genieRootSec', L=>({exec:'control', pick:'front', root:L.genieRootSec, atk:L.genieAtkPct, dur:L.genieAtkDurSec, gold:L.genieWishGold, sec:20})],
  ['shrineDpsPct', L=>({exec:'control', pick:'front', root:L.shrineRootSec, zone:{dps:L.shrineDpsPct, slow:L.shrineSlowPct, sec:L.shrineDurSec}, barrier:L.shrineBarrierBack, cdspeed:L.shrineCdSpeedPct})],
  ['suirenDetDmg', L=>({exec:'global', embers:L.suirenDetDmg, burn:{dps:40, sec:3}, vuln:L.suirenVulnPct})],
  ['mysticDotPct', L=>({exec:'storm', sec:8, tick:0.35, pct:L.mysticEnhancedDotPct, n:3, rand:true})],
  ['salvoDps', L=>({exec:'storm', sec:10, tick:1, pct:L.salvoDps, n:1, rand:true, buff:{spd:0.88}})],
  ['windDps', L=>({exec:'storm', sec:L.windDur, tick:1, pct:L.windDps, knock:L.windKnockPct})],
  ['alchemistDmg', L=>({exec:'global', pct:70, goldWind:{pct:L.alchemistDmg, sec:15, eff:L.goldEff}})],
  ['kingBarrier', L=>({exec:'global', pct:L.kingDmg? L.kingDmg*0.5:60, barrier:L.kingBarrier, buff:{atk:1.1, spd:1-0.01*L.kingIntervalPct, dur:L.kingFrenzyDur}})],
  ['emberBoostPct', L=>({exec:'global', pct:L.emberBoostPct*0.6, burn:{dps:50, sec:3}})],
  /* ===== 新角色（41 位） ===== */
  ['lubanFormDur', L=>({exec:'towerform', dur:L.lubanFormDur, dmgPct:L.lubanFormDmgPct, exclude:L.lubanExclude})],
  ['lumReplayPct', L=>({exec:'replay', pct:L.lumReplayPct, fullPct:L.lumReplayFullPct, frameCost:L.lumFrameCost, exclude:L.lumExclude, hintN:L.lumHintN})],
  ['pashaBuffPct', L=>({exec:'sacrifice', pct:L.pashaBuffPct, towerPct:L.pashaTowerPct, dur:L.pashaDur, extend:L.pashaExtend, extendMax:L.pashaExtendMax, barrier:L.pashaBarrier, exclude:L.pashaExclude})],
  ['michaelBreakPct', L=>({exec:'guard', barrier:L.michaelShieldLayer, reducePct:L.michaelReducePct, breakPct:L.michaelBreakPct})],
  ['hypDmgPct', L=>({exec:'global', pct:L.hypDmgPct, pull:true, vuln:L.hypResistPct, vulnDur:L.hypDur})],
  ['nightDmgPct', L=>({exec:'night', pct:L.nightDmgPct, sleep:L.nightSleepSec, slow:L.nightSlowPerStackPct, vuln:L.nightVulnPct})],
  ['hengVulnPct', L=>({exec:'predict', n:L.hengHintN, vuln:L.hengVulnPct})],
  ['dagBanishSec', L=>({exec:'banish', sec:L.dagBanishSec, returnPct:L.dagReturnPct, hpCut:L.dagHpCutPct})],
  ['starMarkN', L=>({exec:'mark', n:L.starMarkN, dur:L.starMarkDur, amp:L.starMarkAmpPct, need:L.starEchoNeed, burst:L.starBurstPct})],
  ['qdIgnitePct', L=>({exec:'ignite', pct:L.qdIgnitePct, fear:L.qdFearSec})],
  ['fxDmgPct', L=>({exec:'global', pct:L.fxDmgPct, resonance:L.fxResonancePct})],
  ['bhDodgePct', L=>({exec:'purify', dodge:L.bhDodgePct, dur:L.bhDur, barrier:2})],
  ['zcCirclePct', L=>({exec:'global', pct:120, circle:L.zcCirclePct, circleDur:L.zcCircleDur})],
  ['ssDmgPct', L=>({exec:'multi', n:2, pct:L.ssDmgPct, rand:true, adjPct:L.ssAdjacentPct})],
  ['jpDmgPct', L=>({exec:'storm', sec:L.jpDur, tick:L.jpTick, pct:L.jpDmgPct, n:1, rand:true})],
  ['hyDmgPct', L=>({exec:'storm', sec:L.hyDur, tick:L.hyTick, pct:L.hyDmgPct, n:L.hyN, rand:true, vuln:L.hyVulnPct, vulnDur:L.hyVulnDur, tag:'huayin', ext:(L.hyExtendSec||1)*1000, extMax:(L.hyExtendMaxSec||5)*1000, buff:{atk:1+(L.hyAtkPct||25)/100, spd:1-(L.hySpdPct||18)/100}})],
  ['layiCrashPct', L=>({exec:'global', pct:L.layiCrashPct, buff:{atk:1+L.layiSelfPct/100, spd:1, dur:L.layiDur}})],
  ['txDmgPct', L=>({exec:'zone', kind:'blast', dps:L.txDmgPct*2, slow:20, sec:2.5, r:0.17, armor:L.txArmorPct/100})],
  ['cmDreamSec', L=>({exec:'dream', n:2, sec:L.cmDreamSec, wakePct:L.cmWakePct})],
  ['icPerLayerPct', L=>({exec:'global', perLayer:L.icPerLayerPct})],
  ['paDmgPct', L=>({exec:'global', pct:L.paDmgPct, pull:true, gamble:L.paGambleUpPct, gambleDown:L.paGambleDownPct})],
  ['turLockSec', L=>({exec:'nuke', pick:'strong', pct:L.turDmgPct, lock:L.turLockSec})],
  ['tyWeakenPct', L=>({exec:'global', pct:90, weaken:L.tyWeakenPct, slow:L.tyWeakenPct, sec:L.tyDur})],
  ['yaoAtkPct', L=>({exec:'buff', atk:1+L.yaoAtkPct/100, spd:1, dur:L.yaoDur})],
  ['galDmgPct', L=>({exec:'multi', n:3, pct:L.galDmgPct, pick:'last', farBonus:L.galFarBonusPct})],
  ['zsCutPct', L=>({exec:'buff', cdcut:Math.max(3, L.zsCutPct*0.3), cdspeed:L.zsSpeedPct, dur:L.zsDur})],
  ['moSilenceSec', L=>({exec:'silence', sec:L.moSilenceSec, pct:L.moDmgPct})],
  ['mhGainLayer', L=>({exec:'buff', atk:1+L.mhAtkPerLayerPct*L.mhGainLayer/100, spd:1, dur:6, hearts:L.mhHealHearts})],
  ['cpBubbleN', L=>({exec:'control', n:L.cpBubbleN, freeze:L.cpBubbleSec, dmgPct:L.cpBreakPct})],
  ['jySummonN', L=>({exec:'summon', n:L.jySummonN, sec:L.jySummonSec, attrPct:L.jyGhostAttrPct})],
  ['kzBarrier', L=>({exec:'guard', barrier:L.kzBarrier})],
  ['myDmgPct', L=>({exec:'zone', kind:'fire', dps:L.myDmgPct*1.6, slow:10, sec:3.5, r:0.16, poison:L.myPoisonPct})],
  ['pjBigSec', L=>({exec:'control', pick:'front', root:L.pjBigSec, dmgPct:L.pjBigDmgPct, zone:{dps:60, slow:20, sec:L.pjBigSec}})],
  ['tzStopSec', L=>({exec:'traffic', stop:L.tzStopSec, cdcut:L.tzCdPct})],
  ['xcArmorPct', L=>({exec:'control', pick:'strong', armor:L.xcArmorPct/100, sec:L.xcArmorDur, slow:10})],
  ['xbRepairPct', L=>({exec:'repair', pct:L.xbRepairPct})],
  ['hqSealSec', L=>({exec:'control', pick:'strong', root:L.hqSealSec, vuln:L.hqVulnPct, sec:10})],
  ['zbCdPct', L=>({exec:'buff', cdspeed:L.zbCdPct, dur:L.zbDur})],
  ['lpSpdPct', L=>({exec:'buff', atk:1, spd:1-L.lpSpdPct/100, dur:L.lpDur})],
  ['zsjBurstPct', L=>({exec:'zone', kind:'fire', dps:L.zsjBurstPct*2, slow:0, sec:2.5, r:0.17, repair:1})],
  ['dyDmgPct', L=>({exec:'multi', n:L.dyLampMax, pct:L.dyDmgPct, rand:true, vuln:L.dyExposePct, vulnDur:L.dyExposeDur})],
  ['blRerollTimes', L=>({exec:'requestion', exclude:L.blExclude})],
  ['sknDmgPct', L=>({exec:'control', pick:'front', root:L.sknRootSec, dmgPct:L.sknDmgPct, barrier:L.sknBarrier})],
  ['mgDmgPct', L=>({exec:'global', pct:L.mgDmgPct, buff:{atk:1+L.mgAtkPct/100, spd:1-L.mgSpdPct/100, dur:L.mgDur}})],
  ['satDmgPct', L=>({exec:'global', pct:L.satDmgPct, vuln:L.satVulnPct, vulnDur:L.satVulnDur, burn:{sec:L.satBurnSec}})],
  ['qlDmgPct', L=>({exec:'storm', sec:L.qlDur, tick:1, pct:L.qlDmgPct, slow:L.qlSlowPct, rand:true})],
  ['cyDmgPct', L=>({exec:'multi', n:3, pct:L.cyDmgPct, rand:true, vuln:L.cyVulnPct, vulnDur:L.cyVulnDur})],
  ['hwAtkPct', L=>({exec:'buff', atk:1+L.hwAtkPct/100, spd:1, dur:L.hwDur, heal:L.hwHealPct})],
  ['cxDmgPct', L=>({exec:'control', pick:'front', root:L.cxRootSec, dmgPct:L.cxDmgPct, armor:L.cxArmorPct/100, sec:L.cxArmorDur})],
  ['alDmgPct', L=>({exec:'global', pct:L.alDmgPct, root:L.alRootSec, weaken:L.alSlowPct, slow:L.alSlowPct, sec:L.alSlowDur})],
  ['kyDmgPct', L=>({exec:'global', pct:L.kyDmgPct, vuln:L.kyVulnPct, vulnDur:L.kyVulnDur})],
  ['bdDmgPct', L=>({exec:'control', pick:'front', root:L.bdRootSec, slow:L.bdSlowPct, dmgPct:L.bdDmgPct, sec:L.bdSlowDur})],
  ['rbAtkPct', L=>({exec:'buff', atk:1+L.rbAtkPct/100, spd:1, dur:L.rbDur, hearts:L.rbHearts})],
  ['sljDmgPct', L=>({exec:'global', pct:L.sljDmgPct, barrier:L.sljBarrier, buff:{atk:1+(L.sljAtkPct||25)/100, spd:1, dur:L.sljDur||8}})],
  ['jyDmgPct',  L=>({exec:'control', pick:'front', root:L.jyRootSec, sec:L.jyVulnDur, vuln:L.jyVulnPct, dmgPct:L.jyDmgPct})],
  ['lmDmgPct',  L=>({exec:'nuke', pick:'strong', pct:L.lmDmgPct, lock:L.lmStunSec, splash:true})],
  ['clDmgPct', L=>({exec:'global', pct:L.clDmgPct, buff:{atk:1+(L.clAtkPct||25)/100, spd:1, dur:L.clDur||8}})]
];

/* —— 控制状态：冻结 / 定身(定住) / 减速 / 着火 / 击退 —— */
function ctrlImmune(m){
  if(!m || !hasAffix(m,'ctrlImm')) return false;
  return B.time < (m.ctrlImmuneUntil||0);
}
function ctrlRefused(m){
  if(B.time - (m.__immT||0) > 700){
    m.__immT = B.time;
    const MP = monsterPos(m);
    B.floats.push({text:'⛓ 免疫控制', absX:MP.x, absY:MP.y-0.06, life:0.8, color:'#c9a227', small:true});
    m.ctrlImmFlash = B.time + 500;
  }
}
function applyFreeze(m, sec){
  if(!m||!m.alive||!sec) return;
  if(ctrlImmune(m)){ ctrlRefused(m); return; }
  m.freezeUntil = Math.max(m.freezeUntil||0, B.time+sec*1000);
  if(hasAffix(m,'ctrlImm')) m.ctrlImmuneUntil = m.freezeUntil + 2500;
}
function applyStun(m, sec){
  if(!m||!m.alive||!sec) return;
  if(ctrlImmune(m)){ ctrlRefused(m); return; }
  m.stunUntil = Math.max(m.stunUntil||0, B.time+sec*1000);
  if(hasAffix(m,'ctrlImm')) m.ctrlImmuneUntil = m.stunUntil + 2500;
}
function applySlow(m, pct, sec){
  if(!m||!m.alive||!pct) return;
  if(ctrlImmune(m)){ /* 减速被免疫，但仍算一次"被控" */ }
  m.slowPct=Math.max(m.slowPct||0,Math.min(95,pct)); m.slowUntil=Math.max(m.slowUntil||0, B.time+(sec||3)*1000);
  if(hasAffix(m,'ctrlImm') && ctrlImmune(m)) m.slowUntil = B.time;
}
function applyBurn(m, dps, sec){ if(!m||!m.alive||!dps) return; m.burnDps=Math.max(m.burnDps||0,dps); m.burnUntil=Math.max(m.burnUntil||0, B.time+(sec||3)*1000); }
function knockBack(m, pct){ if(!m||!m.alive) return; const before=m.progress; m.progress=Math.max(0.02, m.progress-pct); m.faceDir = 1; m.knockAt=B.time; if(before-m.progress>0.01) B.sparks.push({x:0.96-m.progress*0.86, y:0.27+m.lane*0.28, vx:0.02, vy:-0.01, life:1, color:'#cfe4ff'}); }
function ctrlCount(){ return B.monsters.filter(m=>m.alive && (B.time<(m.freezeUntil||0) || B.time<(m.stunUntil||0))).length; }
function skillEffectText(h){
  const L = (h.levels && h.levels[0]) || {};
  const p = skillPlan(h, L);
  const pct = n => Math.round(n)+'%';
  const EXN = {
    towerform:'把一座防御塔改造成战术形态：连弩台 / 投石机 / 火油柜，期间大幅强化该塔',
    replay:'把最近一次伤害最高的技能原地重放，按比例结算（消耗胶片可满威力重演）',
    sacrifice:'自碎 1 心，短时间内全队情感伤害与机关威力大幅提升',
    guard:'给城墙套上圣盾，减伤并在碎裂时反震全场',
    night:'全场叠困倦并减速，对已睡眠的敌人打出重击',
    predict:'预判出题与来敌，高亮正确项并给敌人挂易伤',
    banish:'把最强的敌人拖离战场数秒，返回时按已损失生命结算伤害',
    mark:'标记数名敌人，期间其受到伤害提升，命中累积后引爆',
    ignite:'点燃场上全部鬼火，每盏造成伤害并使其倒退',
    purify:'清除敌方护盾增益，我方获得闪避与屏障',
    dream:'让敌人陷入梦境（无法行动也不受伤），醒来受创',
    silence:'全场沉默，敌人无法施放技能并受伤',
    repair:'修复全部防御塔，并免费升级一座',
    requestion:'立即更换当前题目并排除一个错误项',
    traffic:'随机红灯（全场停驻）或绿灯（全队冷却加快）',
    summon:'召唤影子单位自动攻击（不吃增益、不会被攻击）',
  };
  if(h.id==='libai') return `对全场造成 ${p.pct}% + 每层酒意 ${p.per}% 的情感伤害（满 ${p.vuln?'10 层':''}再 ×1.5），定身 ${p.root}s、挂 ${p.vuln}% 易伤，之后 6 秒机关提速增伤`;
  if(EXN[p.exec]) return EXN[p.exec];
  if(p.exec==='multi') return `同时打击 ${p.n||1} 个敌人，每个 ${pct(p.pct||150)} 攻击力${p.stunLast?'，最后一个定住 '+p.stunLast+'s':''}`;
  if(p.exec==='nuke') return p.hpPct? '对最强敌人抽取其最大生命，并范围伤害周围' : (p.execute? '狙击最强敌人，越残血伤害越高（斩杀线提前）' : '对场上最强敌人打出高倍单体爆发');
  if(p.exec==='global') return '对全场敌人造成一次伤害' + (p.root? '并定身 '+p.root+'s':'') + (p.barrier? '，同时给城墙加护盾':'');
  if(p.exec==='storm') return `开启 ${p.sec||5}s 领域，每 ${p.tick||1}s 结算一次${p.freeze?'，命中冻结 '+p.freeze+'s':''}${p.knock?'，持续击退':''}`;
  if(p.exec==='control' && p.stone) return `石化 ${p.n||1} 名敌人 ${p.freeze}s（石化中受伤 +${p.stoneVs||35}%，石像被打碎时爆裂范围伤害）`;
  if(p.exec==='control') return p.freeze? `冻结 ${p.n||1} 名敌人 ${p.freeze}s（冻结中受伤 +20%）` : (p.knock? '把敌人击退并减速' : '定身/减速最强敌人'+(p.vuln?'并挂易伤':''));
  if(p.exec==='buff') return p.cdcut? `立刻减少队长的技能冷却 ${p.cdcut}s` : '全塔增伤提速，并修复受损防御塔';
  if(p.exec==='zone') return `${ELEM_NAME[h.element]||''}区域持续伤害${p.freeze?'并冻结':''}${p.armor?'并破甲':''}${p.slow?'并减速':''}`;
  return '对全场敌人造成伤害';
}
function skillPowerMul(h){
  const a = heroSkillLv(h);
  let m = 1 + 0.055*(a-1);          // Lv10 基础 1.495
  if(a>=3) m *= 1.08;               // 主动 Lv3：威力额外 +8%
  if(a>=10) m *= 1.15;              // 主动 Lv10：威力再 +15%
  return m;
}
function skillTagOf(h){
  const L = (h.levels && h.levels[0]) || {};
  const p = skillPlan(h, L);
  if(h.id==='libai') return '谪仙';
  return p.stone ? '石化' : (({global:'全场', multi:'多目标', nuke:'单体', storm:'持续领域', control:'控制', buff:'强化', zone:'元素区域'})[p.exec] || '全场');
}
function aliveList(){ return B.monsters.filter(m=>m.alive && m.progress>0 && m.progress<1 && B.time >= (m.banishedUntil||0) && B.time >= (m.dreamUntil||0)); }
function pickTargets(list, n, pick, rand){
  if(!list.length) return [];
  let arr = list.slice();
  if(rand){ arr.sort(()=>Math.random()-0.5); }
  else if(pick==='strong'){ arr.sort((a,b)=>b.hp-a.hp); }
  else if(pick==='last'){ arr.sort((a,b)=>a.progress-b.progress); }
  else { arr.sort((a,b)=>b.progress-a.progress); }
  return arr.slice(0, n||1);
}
function runSkill(h, L, SK, plan){
  const atk = heroAtkOf(h), elem = h.element || 'reason';
  const _fac = factionMulOf(h);
  const _willCrit = Math.random() < critRateOf(h);
  const _aura = (typeof towerAuraOf === 'function') ? towerAuraOf(elem) : 0;
  const dmgOf = pct => atk*(pct/100)*SK*_fac*(1+_aura)*(1+petBuffAtk())*(_willCrit?critDmgOf(h):1);
  if(_willCrit && B && B.floats) B.floats.push({text:'💥 暴击', x:0.5, y:0.22, life:1.1, color:'#e2503f', big:true});
  let tag = '';
  // 答题辅助（UR 限定：情感→语文、理性→数学、记忆→英语；排错为主，高等级提示正确项）
  if(plan.exclude) B.excludeNext = Math.min(2, (B.excludeNext||0) + plan.exclude);
  if(plan.hintN) B.highlightNext = Math.max(B.highlightNext||0, plan.hintN);
  switch(plan.exec){
    case 'multi': {
      const list = aliveList();
      let wantN = plan.n||1;
      if(h.id==='diangong') wantN = Math.max(3, takeStacks(h));
      if(h.id==='shopkeeper') wantN = Math.max(2, takeStacks(h));
      const n = Math.min(wantN, Math.max(1,list.length));
      const ts = pickTargets(list, n, plan.pick, plan.rand);
      ts.forEach((m,i)=>{
        const d = dmgOf(plan.pct||150) * (1 + i*0.06) * (plan.farBonus? (1 + (1-m.progress)*plan.farBonus/100*5) : 1);
        const MP1 = monsterPos(m);
        hitEnemy(m, d, elem);
        B.sparks.push({x:MP1.x, y:MP1.y, vx:0, vy:-0.03, life:1, color:'#ffd76a'});
        pulse(MP1.x, MP1.y, '#ffe08a', 0.045);
        if(plan.stunLast && i===ts.length-1) applyStun(m, plan.stunLast);
        if(plan.vuln){ m.vulnPct = plan.vuln; m.vulnUntil = B.time + (plan.vulnDur||8)*1000; }
        if(plan.splash) B.monsters.forEach(o=>{ if(o!==m && o.alive && o.lane===m.lane && Math.abs(o.progress-m.progress)<0.05) hitEnemy(o, d*0.4, elem); });
        if(plan.adjPct) B.monsters.forEach(o=>{ if(o!==m && o.alive && Math.abs(o.progress-m.progress)<0.09) hitEnemy(o, d*(plan.adjPct/100), elem); });
      });
      tag = `${ts.length} 个目标`;
      break;
    }
    case 'nuke': {
      const t = pickTargets(aliveList(), 1, plan.pick||'strong')[0];
      if(t){
        let d;
        if(plan.hpPct) d = Math.min(atk*8, t.maxHp*(plan.hpPct/100)) + atk*SK;
        else if(plan.execute){
          const fe = L.featherPct ? takeStacks(h) * L.featherPct : 0;
          d = dmgOf((plan.pct||300) + fe) * (1 + Math.floor((1-t.hp/t.maxHp)/0.1)*(plan.execute/100));
        }
        else d = dmgOf(plan.pct||300);
        if(plan.slay && !t.def.isBoss && !t.elite) d = t.hp + 1;
        if(plan.lock){ applyStun(t, plan.lock); t.lockedUntil = B.time + plan.lock*1000; }
        const wasAlive = t.alive; const MPZ = monsterPos(t);
        hitEnemy(t, d, elem);
        if(plan.splash){
          B.monsters.forEach(o=>{ if(o.alive && o!==t && Math.abs(o.progress-t.progress)<0.12) hitEnemy(o, d*0.45, elem); });
        }
        pulse(MPZ.x, MPZ.y, '#ff8f5e', 0.075);
        tag = wasAlive && !t.alive ? '斩杀' : '狙击最强';
      }
      break;
    }
    case 'global': {
      let pct = plan.pct || 150;
      if(plan.perLayer) pct = Math.max(1, (B.stacks && B.stacks.light) || 0) * plan.perLayer;
      if(plan.gamble) pct *= (Math.random()<0.5 ? (1+plan.gamble/100) : (1-(plan.gambleDown||20)/100));
      if(h.id==='libai'){
        const _L = L || {};
        const _w = takeStacks(h);                       // 结算并清空酒意
        pct = (plan.pct||280) + (plan.per||0) * _w;
        if(_w >= (_L.lbFullAt||10)){
          pct *= (_L.lbFullMul||1.5);
          B.mana = Math.min(B.manaMax, B.mana + (_L.lbManaBack||30));
          if(B.skillCd) B.skillCd['libai'] = Math.max(0, (B.skillCd['libai']||0) - (_L.lbCdCutSec||15));
          B.floats.push({text:`🍶 酒意 ${_w} 层 · 谪仙一剑 ×${(_L.lbFullMul||1.5)}`, x:0.5, y:0.36, life:1.6, color:'#e2503f', big:true});
        } else {
          B.floats.push({text:`🍶 酒意 ${_w} 层 · 十步一剑`, x:0.5, y:0.36, life:1.4, color:'#e2503f', big:true});
        }
      }
      if(h.id==='archimedes') pct += (plan.per||0) * takeStacks(h);
      if(plan.perBarrier) pct = plan.perBarrier * Math.max(1, Math.min(5, (B.shield||1)));
      if(h.id==='swordsman') pct += (plan.perIntent||0) * takeStacks(h);
      if(h.id==='suiren') pct = plan.embers * Math.max(1, takeStacks(h) || 1);
      if(plan.bonusPct) pct += plan.bonusPct;
      const d = dmgOf(pct);
      B.monsters.forEach(m=>{
        if(!m.alive) return;
        hitEnemy(m, d, elem);
        if(plan.burn) applyBurn(m, atk*0.3, plan.burn.sec);
        if(plan.root) applyStun(m, plan.root);
        if(plan.pull){ m.progress = Math.max(0.08, m.progress - 0.25); m.knockAt=B.time; }
        if(plan.vuln){ m.vulnPct = plan.vuln; m.vulnUntil = B.time + (plan.vulnDur||8)*1000; }
        if(plan.resonance) m.resonance = Math.max(m.resonance||0, plan.resonance);
        if(plan.circle){ m.circlePct = plan.circle; m.circleUntil = B.time + (plan.circleDur||5)*1000; }
        if(plan.weaken){ m.slowPct = Math.max(m.slowPct||0, plan.slow||0); m.slowUntil = B.time + (plan.sec||8)*1000; m.weakenUntil = B.time + (plan.sec||8)*1000; }
      });
      if(plan.barrier){ addShield(plan.barrier); }
      if(plan.goldWind){ B.goldWind = {until:B.time+(plan.goldWind.sec||15)*1000, gold:plan.goldWind.eff||0, dmg:plan.goldWind.pct||0, hero:h}; }
      if(plan.buff) B.towerBuff = {atk:plan.buff.atk||1, spd:plan.buff.spd||1, until:B.time+(plan.buff.dur||8)*1000};
      B.flash = 0.45;
      B.monsters.forEach(m=>{ if(m.alive){ const PP = monsterPos(m); pulse(PP.x, PP.y, '#c9a6ff', 0.05);} });
      tag = `全场 ${Math.round(pct)}%`;
      break;
    }
    case 'storm': {
      const d = dmgOf(plan.pct||60);
      B.storms = B.storms || [];
      if(plan.vuln){ B.monsters.forEach(m=>{ if(m.alive){ m.vulnPct = Math.max(m.vulnPct||0, plan.vuln); m.vulnUntil = B.time + (plan.vulnDur||8)*1000; } }); }
      B.storms.push({until:B.time+(plan.sec||5)*1000, tick:(plan.tick||1)*1000, next:0,
        dmg:d*(B.skillPower==null?1:B.skillPower), n:plan.n||0, rand:plan.rand!==false, freeze:plan.freeze||0, slow:plan.slow||0,
        knock:plan.knock||0, bossTrue:plan.bossTrue||0, elem,
        vuln:plan.vuln||0, vulnDur:plan.vulnDur||8, tag:plan.tag||'',
        ext:plan.ext||0, extMax:plan.extMax||0, extUsed:0,
        color: plan.freeze? 'rgba(130,200,255,': 'rgba(255,180,90,'});
      if(plan.buff) B.towerBuff = {atk:plan.buff.atk||1, spd:plan.buff.spd||1, until:B.time+(plan.sec||5)*1000};
      tag = `${Math.round(plan.sec||5)}s 领域`;
      break;
    }
    case 'control': {
      const list = aliveList();
      if(plan.knock){
        list.forEach(m=>{ knockBack(m, plan.knock>=1?0.75:plan.knock); if(plan.slow) applySlow(m, plan.slow, plan.sec||3); if(plan.dmgPct) hitEnemy(m, dmgOf(plan.dmgPct), elem); });
        tag = '击退';
      } else if(plan.n){
        const ts = pickTargets(list, plan.n, 'first', true);
        ts.forEach(m=>{
          const MPZ = monsterPos(m);
          pulse(MPZ.x, MPZ.y, '#8fd4ff', 0.07);
          if(plan.freeze) applyFreeze(m, plan.freeze);
          if(plan.stone){
            m.stoneUntil = Math.max(m.stoneUntil||0, B.time + plan.freeze*1000);
            m.stoneVsPct = plan.stoneVs||35; m.stoneBurstPct = plan.burst||0; m.stoneSrcAtk = atk;
          }
          if(plan.dmgPct) hitEnemy(m, dmgOf(plan.dmgPct) * (B.time<(m.freezeUntil||0)?1.5:1), elem);
          if(plan.splash) B.monsters.forEach(o=>{ if(o.alive && o!==m && Math.abs(o.progress-m.progress)<0.08) hitEnemy(o, dmgOf(plan.dmgPct)*(plan.splash/100), elem); });
        });
        tag = plan.stone ? `石化 ${plan.freeze}s ×${ts.length}` : `冻结 ${plan.freeze}s ×${ts.length}`;
      } else {
        const t = pickTargets(list, 1, plan.pick||'front')[0];
        if(t){
          const MPZ = monsterPos(t);
          pulse(MPZ.x, MPZ.y, '#ffd24a', 0.07);
          if(plan.root) applyStun(t, plan.root);
          if(plan.slow) applySlow(t, plan.slow, plan.sec||5);
          if(plan.dmgPct) hitEnemy(t, dmgOf(plan.dmgPct), elem);
          if(plan.vuln){ t.vulnPct = plan.vuln; t.vulnUntil = B.time + (plan.sec||10)*1000; }
          if(plan.armor){ t.armorBreak = plan.armor; t.armorBreakUntil = B.time + (plan.sec||6)*1000; }
          if(plan.zone){
            B.zones.push({lane:t.lane, p:t.progress, x:MPZ.x, y:MPZ.y, r:plan.zone.r||0.19, until:B.time+plan.zone.sec*1000,
              dps:plan.zone.dps*SK*atk/100, slow:plan.zone.slow, freeze:0, color:'rgba(255,225,150,', born:B.time});
          }
          tag = plan.root ? `定身 ${plan.root}s` : '控制';
        }
      }
      if(plan.atk){ B.towerBuff = {atk:1+plan.atk/100, spd:1, until:B.time+(plan.dur||12)*1000}; }
      if(plan.gold){ B.goldWind = {until:B.time+(plan.sec||20)*1000, gold:plan.gold, dmg:0}; }
      if(plan.barrier) addShield(plan.barrier);
      if(plan.cdspeed){ B.cdSpeed = {mul:1+plan.cdspeed/100, until:B.time+10*1000}; }
      break;
    }
    case 'exclude': {
      B.excludeNext = Math.min(2, (B.excludeNext||0) + (plan.n||1));
      tag = `排除 ${B.excludeNext} 项`;
      break;
    }
    case 'heal': {
      B.hearts = Math.min(B.heartsCap, B.hearts + (plan.hearts||2));
      B.towers.forEach(t=>{ t.hp = Math.min(t.maxHp, t.hp + t.maxHp*0.35); pulse(t.slot.x, t.slot.y, '#7fd18f', 0.05); });
      tag = `城墙 +${plan.hearts||2} 心`;
      break;
    }
    case 'buff': {
      if(plan.cdspeed){
        B.cdSpeed = {mul:1+plan.cdspeed/100, until:B.time+(plan.dur||10)*1000};
        tag = `冷却加速 +${plan.cdspeed}%`;
      } else if(plan.cdcut){
        B.team.forEach((x,i)=>{ if(i===0) B.skillCd[x.id] = Math.max(0,(B.skillCd[x.id]||0)-plan.cdcut); });
        tag = `冷却 -${plan.cdcut}s`;
      } else {
        B.towerBuff = {atk:plan.atk||1.15, spd:plan.spd||0.9, until:B.time+(plan.dur||6)*1000};
        if(plan.hearts){ B.hearts = Math.min(B.heartsCap, B.hearts + plan.hearts); }
        if(plan.heal) B.towers.forEach(t=>{ t.hp = Math.min(t.maxHp, t.hp + t.maxHp*plan.heal); pulse(t.slot.x, t.slot.y, '#7fd18f', 0.06); });
        B.floats.push({text:`🛠 全塔强化${plan.heal?'并修复':''}`, x:0.5, y:0.5, life:1.2, color:'#5a9e6a'});
        tag = plan.heal? '增伤+修复' : '全塔增伤';
      }
      break;
    }
    case 'breath': {
      let killed = 0;
      B.monsters.forEach(m=>{
        if(!m.alive) return;
        if(!m.def.isBoss && !m.elite){ killMonster(m); killed++; return; }
        const d = dmgOf(plan.pct||350) + m.maxHp*((plan.bossPct||12)/100);
        hitEnemy(m, Math.min(d, atk*(plan.cap||8)), elem);
        applyBurn(m, atk*0.25, 3);
      });
      tag = killed? `吞掉 ${killed} 只` : '重创精英';
      break;
    }
    case 'zone': {
      // 落在敌人最多的车道上，避免"放了却打不到"
      let lane = 0, bestP = 0.55, bestN = -1;
      for(let l=0;l<3;l++){
        const arr = aliveList().filter(m=>m.lane===l);
        if(arr.length > bestN){ bestN = arr.length; lane = l; bestP = arr.length ? arr.reduce((a,m)=>a+m.progress,0)/arr.length : 0.55; }
      }
      const _zp = lanePos(lane, Math.max(0.10, Math.min(0.90, bestP)));
      B.zones.push({lane, p:Math.max(0.10, Math.min(0.90, bestP)), x:_zp.x, y:_zp.y, r:plan.r||0.15, until:B.time+(plan.sec||4)*1000,
        dps:(plan.dps||60)*SK*atk/100, slow:plan.slow||0, freeze:plan.freeze||0,
        armor:plan.armor||0, color: plan.kind==='frost'?'rgba(120,200,255,':plan.kind==='fire'?'rgba(240,140,60,':plan.kind==='blast'?'rgba(255,210,120,':'rgba(150,210,160,',
        born:B.time});
      if(plan.buff) B.towerBuff = {atk:plan.buff.atk, spd:plan.buff.spd, until:B.time+(plan.sec||6)*1000};
      const _zz = B.zones[B.zones.length-1];
      if(plan.poison && _zz) _zz.poison = plan.poison;
      if(plan.repair){ const _tt = B.towers.slice().sort((a,b)=>(a.hp/a.maxHp)-(b.hp/b.maxHp))[0]; if(_tt){ _tt.hp = _tt.maxHp; pulse(_tt.slot.x, _tt.slot.y, '#7fd18f', 0.06); } }
      tag = `${ELEM_NAME[elem]||''}区域 ${plan.sec}s`;
      break;
    }
    /* ===== 新角色专属执行器 ===== */
    case 'towerform': {
      const towers = B.towers.slice();
      if(!towers.length){ tag = '无塔可改'; break; }
      let t = (B.selectedTower && towers.includes(B.selectedTower)) ? B.selectedTower
              : towers.slice().sort((a,b)=>b.level-a.level)[0];
      const live0 = aliveList();
      const bossy = live0.some(m=>m.def.isBoss || m.elite);
      const dens = Math.max(0, ...[0,1,2].map(l=>live0.filter(m=>m.lane===l).length));
      const form = dens>=3 ? 'oil' : (bossy ? 'catapult' : 'crossbow');
      t.form = form; t.formUntil = B.time + (plan.dur||20)*1000; t.formDmg = 1 + (plan.dmgPct||40)/100;
      const FN = {crossbow:'连弩台', catapult:'投石机', oil:'火油柜'};
      B.floats.push({text:`🛠 ${FN[form]} · 改造 ${plan.dur||20}s`, x:t.slot.x, y:t.slot.y-0.06, life:1.8, color:'#c9a227', big:true});
      pulse(t.slot.x, t.slot.y, '#ffd76a', 0.09);
      tag = FN[form];
      break;
    }
    case 'replay': {
      const rec = B.lastBigSkill;
      if(!rec){ tag = '还没有可重放的影像'; break; }
      B.stacks = B.stacks || {};
      const useFrame = (B.stacks.frames||0) >= (plan.frameCost||6);
      if(useFrame) B.stacks.frames -= (plan.frameCost||6);
      const mul = (useFrame ? (plan.fullPct||100) : (plan.pct||70))/100;
      const _saveP = B.skillPower;
      B.skillPower = 1;
      let rt = '';
      try { rt = runSkill(rec.h, rec.L, rec.SK*mul, rec.plan); } finally { B.skillPower = _saveP; }
      B.floats.push({text:`🎬 影戏重演 ${rec.h.name} · ${Math.round(mul*100)}%`, x:0.5, y:0.36, life:1.7, color:'#8a5fe8', big:true});
      tag = `重演 ${rec.h.name} ${Math.round(mul*100)}%`;
      break;
    }
    case 'sacrifice': {
      if(B.hearts > 1) B.hearts -= 1;
      B.elemBoost = {elem:'emotion', pct:plan.pct||80, until:B.time+(plan.dur||12)*1000,
                     extend:(plan.extend||0)*1000, extendMax:(plan.extendMax||9)*1000, used:0};
      B.towerBuff = {atk:1+(plan.towerPct||50)/100, spd:1, until:B.time+(plan.dur||12)*1000};
      if(B.hearts <= 1) addShield(plan.barrier||2);
      B.flash = 0.4;
      tag = `碎心 · 全队情感 +${plan.pct||80}%`;
      break;
    }
    case 'guard': {
      if(plan.breakPct){
        B.wallGuard = {layers:plan.barrier||1, reduce:(plan.reducePct||0)/100, breakPct:plan.breakPct, breakDmg:dmgOf(plan.breakPct), elem, until:B.time+120000};
        tag = `圣盾 ${plan.barrier||1} 层`;
      } else {
        addShield(plan.barrier||1);
        tag = `城墙 +${plan.barrier||1} 盾`;
      }
      break;
    }
    case 'night': {
      const list = aliveList();
      list.forEach(m=>{ applySlow(m, (plan.slow||6)*2, 8); });
      let hitN = 0;
      list.forEach(m=>{
        const asleep = B.time < (m.stunUntil||0) || B.time < (m.sleepUntil||0);
        if(asleep){
          m.sleepUntil = B.time + (plan.sleep||2)*1000;
          applyStun(m, plan.sleep||2);
          hitEnemy(m, dmgOf(plan.pct||350), elem);
          if(plan.vuln){ m.vulnPct = plan.vuln; m.vulnUntil = B.time + 10000; }
          hitN++;
        }
      });
      if(!hitN){
        const tt = pickTargets(list, 1, 'front')[0];
        if(tt){ applyStun(tt, plan.sleep||2); hitEnemy(tt, dmgOf((plan.pct||350)*0.5), elem); }
        B.monsters.forEach(m=>{ if(m.alive) hitEnemy(m, dmgOf(70), elem); });
        tag = `全场困倦 · 沉睡 ${plan.sleep||2}s`;
      } else tag = `沉睡重击 ×${hitN}`;
      break;
    }
    case 'predict': {
      B.highlightNext = Math.max(B.highlightNext||0, plan.n||3);
      B.excludeNext = Math.min(2, (B.excludeNext||0) + 1);
      const tp0 = pickTargets(aliveList(), 1, 'strong')[0];
      if(tp0){ tp0.vulnPct = plan.vuln||30; tp0.vulnUntil = B.time + 20000; }
      tag = `预判 ${plan.n||3} 题 · 易伤 ${plan.vuln||30}%`;
      break;
    }
    case 'banish': {
      const t = pickTargets(aliveList(), 1, 'strong')[0];
      if(!t){ tag = '无可封印目标'; break; }
      t.banishedUntil = B.time + (plan.sec||3)*1000;
      t.banishReturnPct = plan.returnPct||40;
      t.banishHpCut = plan.hpCut||15;
      t.banishHp0 = t.hp; t.banishMax0 = t.maxHp;
      B.floats.push({text:'🌊 深海封印', x:0.5, y:0.40, life:1.5, color:'#4a9fe0', big:true});
      tag = `封印 ${plan.sec||3}s`;
      break;
    }
    case 'mark': {
      const ts = pickTargets(aliveList(), plan.n||3, 'strong');
      ts.forEach(m=>{ m.starMarkUntil = B.time + (plan.dur||10)*1000; m.starMarkAmp = plan.amp||30;
        m.starEcho = 0; m.starNeed = plan.need||10; m.starBurst = plan.burst||400; });
      tag = `星标 ${ts.length} 名 · 受伤 +${plan.amp||30}%`;
      break;
    }
    case 'ignite': {
      const gs = (B.minions||[]).filter(x=>x.kind==='ghost');
      if(!gs.length){
        const tt = pickTargets(aliveList(), 1, 'front')[0];
        if(tt) hitEnemy(tt, dmgOf(plan.pct||150), elem);
        tag = '无鬼火 · 直击';
        break;
      }
      gs.forEach(()=>{
        const tt = pickTargets(aliveList(), 1, 'first', true)[0];
        if(tt){ hitEnemy(tt, dmgOf(plan.pct||150), elem); knockBack(tt, 0.10); }
      });
      B.minions = (B.minions||[]).filter(x=>x.kind!=='ghost');
      tag = `点燃 ${gs.length} 盏鬼火`;
      break;
    }
    case 'purify': {
      B.monsters.forEach(m=>{ if(m.alive){ m.shield = 0; m.wardPct = 0; m.silencedUntil = 0; } });
      B.dodge = {pct:plan.dodge||35, until:B.time+(plan.dur||8)*1000, healLeft:3};
      addShield(plan.barrier||2);
      tag = `净化 · 闪避 ${plan.dodge||35}%`;
      break;
    }
    case 'dream': {
      const ts = pickTargets(aliveList(), plan.n||2, 'strong');
      ts.forEach(m=>{
        m.dreamUntil = B.time + (plan.sec||3)*1000;
        m.dreamWake = {dmg: dmgOf(plan.wakePct||250), elem};
        const MPd = monsterPos(m); pulse(MPd.x, MPd.y, '#9b6be8', 0.06);
      });
      tag = `入梦 ${ts.length} 名 · ${plan.sec||3}s`;
      break;
    }
    case 'silence': {
      B.monsters.forEach(m=>{
        if(!m.alive) return;
        m.silencedUntil = B.time + (plan.sec||4)*1000;
        hitEnemy(m, dmgOf(plan.pct||160), elem);
        applySlow(m, 30, plan.sec||4);
      });
      tag = `全场沉默 ${plan.sec||4}s`;
      break;
    }
    case 'repair': {
      let tag2 = '';
      B.towers.forEach(t=>{ t.hp = Math.min(t.maxHp, t.hp + t.maxHp*((plan.pct||25)/100)); pulse(t.slot.x, t.slot.y, '#7fd18f', 0.05); });
      B.freeUp = B.freeUp===undefined ? 2 : B.freeUp;
      if(B.freeUp > 0){
        const tt = B.towers.slice().sort((a,b)=>a.level-b.level)[0];
        if(tt && (typeof towerMaxLv==='function') && tt.level < towerMaxLv(tt.type)){
          tt.level++; tt.maxHp = Math.round(tt.maxHp*1.15); tt.hp = tt.maxHp; B.freeUp--; tag2 = ' · 免费升级';
        }
      }
      tag = `全塔 +${plan.pct||25}%${tag2}`;
      break;
    }
    case 'requestion': {
      if(B.rerollLeft==null) B.rerollLeft = 3;
      if(B.rerollLeft <= 0){ tag = '换题次数已用完'; break; }
      B.rerollLeft--;
      B.excludeNext = (B.excludeNext||0) + (plan.exclude||1);
      try{
        if(typeof pickQuestion==='function') pickQuestion(D);
        if(typeof renderQuestion==='function') renderQuestion();
      }catch(e){}
      tag = `换题 · 剩 ${B.rerollLeft} 次`;
      break;
    }
    case 'traffic': {
      if(Math.random() < 0.5){
        B.monsters.forEach(m=>{ if(m.alive){ applyStun(m, plan.stop||2); m.stopUntil = B.time+(plan.stop||2)*1000; } });
        tag = `🔴 红灯 · 停驻 ${plan.stop||2}s`;
      } else {
        (B.team||[]).forEach(h=>{ B.skillCd[h.id] = Math.max(0, (B.skillCd[h.id]||0)*0.85); });
        tag = `🟢 绿灯 · 全队冷却 -15%`;
      }
      break;
    }
    case 'summon': {
      B.minions = B.minions || [];
      const n = plan.n||3;
      for(let i=0;i<n;i++){
        B.minions.push({kind:'shadow', until:B.time+(plan.sec||6)*1000, dmg: dmgOf(plan.attrPct||30)*0.6, tick:1200, next:0});
      }
      B.floats.push({text:`👤 召唤 ${n} 个影子`, x:0.5, y:0.42, life:1.4, color:'#6b6b8a', big:true});
      tag = `影子 ×${n}`;
      break;
    }
    default: {
      const d = dmgOf(150);
      B.monsters.forEach(m=>{ if(m.alive) hitEnemy(m, d, elem); });
      tag = '全场';
    }
  }
  // 武器特效（追击 / 破甲 / 裂空）
  const _wpn = (typeof weaponOfHero === 'function') ? weaponOfHero(h.id) : null;
  if(_wpn && B && B.monsters){
    const _strong = ()=> pickTargets(aliveList(),1,'strong')[0];
    if(_wpn.fx==='追击' && Math.random() < 0.25){
      const t = _strong();
      if(t){
        const d = atk*0.45*SK*_fac*(1+_aura)*(1+petBuffAtk());
        const MPq = monsterPos(t);
        hitEnemy(t, d, elem);
        pulse(MPq.x, MPq.y, '#ffe08a', 0.05);
        if(B.floats) B.floats.push({text:'追击', x:MPq.x, y:Math.max(0.08,MPq.y-0.08), life:0.9, color:'#f0b95c'});
      }
    }
    if(_wpn.fx==='破甲'){
      const t = _strong();
      if(t){ t.armorBreakUntil = B.time + 4000; t.armorBreak = 0.12; }
    }
    if(_wpn.fx==='裂空' && _willCrit){
      aliveList().forEach(m=>{ hitEnemy(m, atk*0.35*SK*_fac, elem); });
    }
  }
  return tag;
}
function pulse(x, y, color, size){ (B.pulses = B.pulses || []).push({x, y, color, size:size||0.05, life:1}); }
const STACK_META = {
  archimedes:{k:'archStacks', maxKey:'archFulcrumMax', every:1, name:'支点'},
  swordsman:{k:'swordIntent', maxKey:'swordIntentMax', every:1, max:5, name:'剑意'},
  diangong:{k:'charge', maxKey:'diangongChargeMax', every:1, name:'电荷'},
  shopkeeper:{k:'coins', maxKey:'coinMax', every:2, name:'铜钱'},
  falconer:{k:'feathers', maxKey:'featherPct', every:1, max:5, name:'鹰羽'},
  luban:{k:'luban', maxKey:'lubanLayerMax', every:1, max:6, name:'榫卯'},
  lumiere:{k:'frames', maxKey:'lumFrameMax', every:1, max:12, name:'胶片'},
  hengji:{k:'star', maxKey:'hengStackMax', every:1, max:6, name:'星度'},
  feixian:{k:'strings', maxKey:'fxStringMax', every:1, max:5, name:'弦'},
  icarus:{k:'light', maxKey:'icLayerMax', every:1, max:10, name:'光'},
  turing:{k:'decode', maxKey:'turDecodeMax', every:1, max:5, name:'译码'},
  kezishi:{k:'words', maxKey:'kzWordMax', every:1, max:10, name:'刻字'},
  huoqishi:{k:'stamps', maxKey:'hqStampMax', every:1, max:5, name:'火漆'},
  biluzhe:{k:'notes', maxKey:'blWrongMem', every:1, max:3, name:'错题'},
  zuchongzhi:{k:'zc', maxKey:'zcCap', every:3, max:1, name:'密率'},
  libai:{k:'wine', maxKey:'lbWineMax', every:1, max:12, name:'酒意'},
  huayin:{k:'cheer', maxKey:'hyCheerMax', every:1, max:6, name:'应援'},
};
function stackLv(h){ const lv=heroSkillLv(h); return h.levels[lv>=8?2:lv>=4?1:0] || h.levels[0]; }
function stackMax(h){ const d=STACK_META[h.id]; if(!d) return 0; const L=stackLv(h); return L[d.maxKey] || d.max || 5; }
function stackOf(h){ return (B.stacks && B.stacks[STACK_META[h.id].k]) || 0; }
function gainAnswerStacks(){
  B.stacks = B.stacks || {};
  B.team.forEach(h=>{
    const d = STACK_META[h.id]; if(!d) return;
    if(d.every>1 && (B.correct % d.every)!==0) return;
    B.stacks[d.k] = Math.min(stackMax(h), (B.stacks[d.k]||0)+1);
  });
}
function takeStacks(h){ const d=STACK_META[h.id]; if(!d) return 0; B.stacks=B.stacks||{}; const v=B.stacks[d.k]||0; B.stacks[d.k]=0; return v; }
function addShield(n){ B.shield = Math.min(6, (B.shield||0) + n); B.heartsCap = Math.max(B.heartsCap, B.hearts); }
/* ---------- 敌人生成与波次 ---------- */
/* ---------- 敌人特性：给"只会走路+普攻"的敌人补上机制 ---------- */
const AFFIX = {
  shield:  {name:'技能盾',  icon:'🔷', mark:'盾', color:'#5aa9e6', desc:'护盾吸收技能伤害', tip:'技能先破盾·塔与普攻直接吃血'},
  ward:    {name:'抗法伤',  icon:'🔮', mark:'抗', color:'#9b6be8', desc:'受到的技能伤害 -45%', tip:'技能被削·换塔和普攻输出'},
  ctrlImm: {name:'硬皮甲',  icon:'⛓',  mark:'锁', color:'#c9a227', desc:'被控后 2.5 秒免疫控制', tip:'别指望冻到底·控一下就要立刻爆'},
  split:   {name:'分裂',  icon:'🧬', mark:'分', color:'#5bb98b', desc:'死亡裂成 2 只小体', tip:'单体点名没用·要范围清场'},
  drain:   {name:'吸能量',  icon:'🕳', mark:'吸', color:'#b45fd0', desc:'不停吸取我方能量', tip:'先集火它·否则技能转不起来'},
  summon:  {name:'叫帮手',  icon:'📣', mark:'召', color:'#e08a3c', desc:'半血时召唤 2 只随从', tip:'控住一波带走，别拖到半血'},
  revive:  {name:'死后复活',  icon:'💀', mark:'亡', color:'#8c8c8c', desc:'死亡后以 45% 血复生一次', tip:'留一手爆发收第二次'},
};
const AFFIX_KEYS = Object.keys(AFFIX);
function affixCountFor(layer, elite){
  const base = layer>=9 ? 2 : (layer>=5 ? 1 : 0);
  const bonus = elite && layer>=3 ? 1 : 0;   // 精英第 3 层起才多带一条，前期别劝退
  return Math.min(3, base + bonus);
}
function rollAffixes(layer, elite){
  const n = affixCountFor(layer, elite);
  if(!n) return [];
  const pool = AFFIX_KEYS.slice(), out = [];
  const w = k => (k==='shield'||k==='ward'||k==='drain') ? 1 + layer*0.14 : 1;
  for(let i=0;i<n && pool.length;i++){
    let total = pool.reduce((a,k)=>a+w(k),0), r = Math.random()*total, pick = pool[0];
    for(const k of pool){ r -= w(k); if(r<=0){ pick = k; break; } }
    out.push(pick); pool.splice(pool.indexOf(pick),1);
  }
  return out;
}
function applyAffixes(m){
  m.affixes = rollAffixes(B.layer||1, m.elite);
  m.shieldMax = 0; m.shield = 0; m.wardPct = 0; m.drain = 0;
  m.affixes.forEach(k=>{
    if(k==='shield'){ m.shieldMax = m.maxHp*0.55; m.shield = m.shieldMax; }
    if(k==='ward') m.wardPct = 45;
    if(k==='drain') m.drain = 1.5;
    if(k==='summon') m.summoned = false;
    if(k==='revive') m.revived = false;
  });
  if(m.affixes.length) m.affixGlow = B.time + 1100;
}
function hasAffix(m, k){ return !!(m && m.affixes && m.affixes.indexOf(k)>=0); }
function spawnChild(parent, hpPct, back){
  const c = {
    def: parent.def, elite: false, lane: parent.lane,
    progress: Math.max(0.02, parent.progress - (back||0.014) - Math.random()*0.02),
    yJit: (Math.random()-0.5)*0.02,
    hp: Math.max(20, parent.maxHp*hpPct), maxHp: Math.max(20, parent.maxHp*hpPct),
    speed: parent.speed*1.12, rate: parent.rate,
    alive: true, slowUntil:0, slowPct:0, isChild: true,
    affixes: [], shieldMax:0, shield:0, wardPct:0, drain:0,
  };
  const sp = lanePos(c.lane, c.progress);
  c.px = sp.x; c.py = sp.y; c.pang = sp.ang; c.faceDir = -1;
  B.monsters.push(c);
  return c;
}
function spawnEnemies(waveNo, size){
  const isEliteWave = waveNo >= 2 && waveNo % 2 === 0;
  const nR = Math.max(1, ROUTE_GEOM.length);
  const lane = Math.floor(Math.random()*nR);
  const _L = B.endless ? MAPS.length : layer();   // 无尽层不再叠层数血量，改由每 10 层词缀抬难度
  const layerMul = 1 + (_L-1)*0.06;   // 层数血量成长放缓：主线低养成也能通关
  for(let i=0;i<size;i++){
    const elite = isEliteWave && i===0;
    const defs = elite ? ENEMIES_ELITE : (ENEMIES_NORMAL.normal || ENEMIES_NORMAL);
    const def = defs[Math.floor(Math.random()*defs.length)];
    // 前 3 层更软：新手引导不劝退；未成年模式敌人血量再降 30%、速度再降 10%（随便摆塔也能压住）
    const minorHp = B.minor?0.7:1, minorSpd = B.minor?0.9:1;
    const hp = 235 * (_L<=1?0.42:layerMul) * (_L<=3?1.2:1) * def.hpMul * (1 + (waveNo-B.wave)*0.08) * (B.eHpMul||1) * (B.diff||1) * minorHp;
    if(elite) B.banner = {text:`⚠ 精英来袭 · ${def.name}`, life:1.6};
    else if(def.isBoss) B.banner = {text:`☠ BOSS · ${def.name}`, life:1.9};
    B.monsters.push({
      def, elite, lane,
      progress: -i*0.15 - Math.random()*0.02,
      yJit: (Math.random()-0.5)*0.02,
      hp, maxHp: hp,
      speed: (0.032 * def.speedMul * (0.96 + (B.mapIdx||0)*0.008) * (B.eSpdMul||1) * minorSpd) / 1000,   // 视觉速度：整条路约 38–42 秒走完
      rate: 0.86 / ((ROUTE_GEOM[lane] && ROUTE_GEOM[lane].len) || 0.86),
      alive: true, slowUntil: 0, slowPct: 0,
    });
    const _mm = B.monsters[B.monsters.length-1];
    applyAffixes(_mm); _mm.lblOff = (i%3)*9;
    const _sp = lanePos(lane, _mm.progress);
    _mm.px = _sp.x; _mm.py = _sp.y; _mm.pang = _sp.ang;
  }
}
function spawnGroup(){
  const size = GROUP_SIZE(B.wave);
  spawnEnemies(B.wave, size);
  B.waveSpawned += size;
}
function layer(){ return B.layer; }

function killMonster(m){
  if(!m.alive) return;
  /* 青灯夫人·引魂：死亡留鬼火 */
  if(B.team && B.team.some(h=>h.id==='qingdeng')){
    const _h = B.team.find(x=>x.id==='qingdeng');
    const _L = (typeof stackLv==='function'?stackLv(_h):_h.levels[0]) || {};
    B.minions = B.minions || [];
    if(B.minions.filter(x=>x.kind==='ghost').length < (_L.qdGhostMax||6)){
      const _atk = heroAtkOf(_h);
      B.minions.push({kind:'ghost', until:B.time+999999, dmg:_atk*((_L.qdGhostPct||60)/100), tick:2000, next:0});
    }
  }
  /* 剪影人·影子：概率留下影子 */
  if(B.team && B.team.some(h=>h.id==='jianyingren')){
    const _h = B.team.find(x=>x.id==='jianyingren');
    const _L = (typeof stackLv==='function'?stackLv(_h):_h.levels[0]) || {};
    if(Math.random() < (_L.jyGhostChance||20)/100){
      B.minions = B.minions || [];
      B.minions.push({kind:'shadow', until:B.time+8000, dmg: heroAtkOf(_h)*((_L.jyGhostAttrPct||30)/100)*0.8, tick:1500, next:0});
    }
  }
  // 死后复活：以 45% 血复生一次（不给金币，要打第二次）
  if(hasAffix(m,'revive') && !m.revived){
    m.revived = true; m.hp = m.maxHp*0.45; m.reviveAt = B.time;
    const RP = monsterPos(m);
    B.floats.push({text:'💀 死后复活·复生', absX:RP.x, absY:RP.y-0.07, life:1.3, color:'#8c8c8c', big:true});
    burstSparks(m, '#b9b3a6', 12);
    return;
  }
  // 分裂：裂成 2 只小体
  if(hasAffix(m,'split') && !m.isChild){
    spawnChild(m, 0.38, 0.010); spawnChild(m, 0.38, 0.030);
    const SP = monsterPos(m);
    B.floats.push({text:'🧬 分裂', absX:SP.x, absY:SP.y-0.07, life:1, color:'#5bb98b', small:true});
    burstSparks(m, '#7fe0b0', 10);
  }
  /* 美杜莎·石像爆裂：石化中被打碎 → 邻近敌人吃记忆范围伤害 */
  if(B.time < (m.stoneUntil||0) && m.stoneBurstPct){
    const _bd = (m.stoneSrcAtk||120)*(m.stoneBurstPct/100);
    m.stoneBurstPct = 0;                 // 防递归
    const _MPB = monsterPos(m);
    B.monsters.forEach(o=>{ if(o!==m && o.alive && Math.abs(o.progress-m.progress)<0.12) hitEnemy(o, _bd, 'memory'); });
    B.floats.push({text:'🪨 石像爆裂', absX:_MPB.x, absY:_MPB.y-0.066, life:1.1, color:'#d99a26'});
    burstSparks(m, '#d99a26', 14);
  }
  m.alive = false;
  B.kills++;
  // 收藏埋点：主线/高难才写图鉴，娱乐模式不污染正式收集
  if(!B.rogue && typeof D !== 'undefined' && D){
    try{
      D.codexKill = D.codexKill || {};
      const eid = (m.def && m.def.id) || '';
      if(eid && !D.codexKill[eid]) D.codexKill[eid] = Date.now();
      const ks = D.killStat = D.killStat || {normal:0, elite:0, boss:0};
      if(m.def && m.def.isBoss) ks.boss = (ks.boss||0) + 1;
      else if(m.elite) ks.elite = (ks.elite||0) + 1;
      else ks.normal = (ks.normal||0) + 1;
    }catch(e){}
  }
  const gold = Math.round((m.elite ? GOLD_PER_KILL.elite : GOLD_PER_KILL.normal) * (B.goldMul||1) * (B.killGoldMul||1));
  B.gold += gold; B.goldGain += gold;
  const KP = monsterPos(m);
  B.floats.push({text:`+${gold}💰`, absX:KP.x, absY:KP.y-0.045, life:0.8, color:'#e8a13c'});
  burstSparks(m, m.elite?'#ffd76a':'#e8e2d4', m.elite?10:5);
  renderBuildbar();
}

function updateBattle(dt, now){
  B.time += dt;
  syncCvSize();
  // 能量回复
  // 能量回复：成年模式能量自回（免答题也能攒大招）；未成年模式教学层照常回，其余层主要靠答题攒
  const manaRegen = B.adult ? 8 : ((B.layer<=1) ? MANA_REGEN_PER_SEC : MANA_REGEN_IDLE);
  B.mana = Math.min(B.manaMax, B.mana + (dt/1000)*manaRegen);
  // 技能冷却
  const cdm = (B.cdSpeed && B.time<B.cdSpeed.until) ? B.cdSpeed.mul : 1;
  const _lbH = (B.team && B.team.find(h=>h.id==='libai')) || null;
  const _lbWineMul = _lbH ? (1 + ((B.stacks&&B.stacks.wine)||0)*((stackLv(_lbH).lbCdPerWinePct||0)/100)) : 1;
  const _hyH = (B.team && B.team.find(h=>h.id==='huayin')) || null;
  const _hyCdMul = _hyH ? (1 + ((B.stacks&&B.stacks.cheer)||0)*((stackLv(_hyH).hyCdPerCheerPct||0)/100)) : 1;
  for(const k in B.skillCd){ if(B.skillCd[k]>0){ B.skillCd[k]=Math.max(0,B.skillCd[k]-dt/1000*cdm*_lbWineMul*_hyCdMul); } }
  /* 美杜莎·蛇瞳凝视（被动）：定时给最前方敌人叠注视，满 3 层石化 */
  if(!B.paused && B.team && B.team.some(h=>h.id==='medusa')){
    const _mh = B.team.find(h=>h.id==='medusa');
    const _L = (typeof stackLv==='function'?stackLv(_mh):_mh.levels[0]) || (_mh.levels&&_mh.levels[0]) || {};
    const _step = (_L.medusaGazeSec||3)*1000;
    if(!B.gazeAt) B.gazeAt = B.time + _step;
    if(B.time >= B.gazeAt){
      B.gazeAt = B.time + _step;
      const _t = pickTargets(aliveList(), 1, 'front')[0];
      if(_t && !ctrlImmune(_t)){
        _t.gaze = Math.min(3, (_t.gaze||0)+1);
        const _TP = monsterPos(_t);
        B.floats.push({text:`🐍 注视 ${_t.gaze}/3`, absX:_TP.x, absY:_TP.y-0.05, life:0.8, color:'#d99a26', small:true});
        if(_t.gaze>=3){
          _t.gaze = 0;
          const _sec = _L.medusaGazeStoneSec||1.5;
          applyFreeze(_t, _sec);
          if(B.time < (_t.freezeUntil||0)){
            _t.stoneUntil = Math.max(_t.stoneUntil||0, B.time + _sec*1000);
            _t.stoneVsPct = _L.medusaVsStonePct||35;
            _t.stoneBurstPct = (_L.medusaBurstPct||180)*0.6;
            _t.stoneSrcAtk = heroAtkOf(_mh);
          }
        }
      }
    }
  }
  // 波次生成
  if(B.waveSpawned === 0 || (B.waveSpawned < B.waveTotal && now - B.lastSpawn > 2500)){
    if(B.waveSpawned === 0){ B.waveTotal = GROUP_SIZE(B.wave) * 2 + (B.packAdd||0); B.waveStart = B.time; }
    spawnGroup(); B.lastSpawn = now;
  }
  // 敌人移动
  if(B.mod && B.mod.tide){
    if(!B.tide) B.tide = { next: 20000, until: 0 };
    if(B.time > B.tide.next){ B.tide.until = B.time + 6000; B.tide.next = B.time + 26000; B.banner = {text:'🌊 涨潮 · 敌人全线加速', life:1.6}; }
  }
  /* 【节奏】层数加成原来按 1+0.015L 线性爬，50 层就到 1.7 倍，再乘地图的移速机制和高难，
     叠加后敌人比题还快。改成带封顶的缓增（最高 1.40），再给一个总速度上限。 */
  const layerRamp = 1 + Math.min(0.40, Math.max(0, layer()-1)*0.009);
  /* 读题保护：新题出现的前 6 秒减速 50%；题还没答时一直保持 72%，
     答完才恢复正常节奏——学生边算边看，不会被"题没读完敌人到家"逼死。 */
  const readGrace = (B.time < (B.qGrace||0)) ? 0.50 : (B.qPending ? 0.72 : 1);
  let speedMul = layerRamp * readGrace
    * (B.layer>1 && !B.adult && B.time >= (B.fireUntil||0) ? 1.45 : 1)
    * (B.tide && B.time < B.tide.until ? (1+(B.mod.tide||0)) : 1);   // 机关熄火时敌人趁虚冲城（成年模式不熄火）
  speedMul = Math.min(speedMul, B.rogue ? 3.2 : 2.05);
  const waveStall = B.time - (B.waveStart||0);
  const stallRush = (B.layer>1 && waveStall > 150000) ? 3 : 1;   // 同一波超过 150 秒未清完，剩余敌人强行推进，避免僵局
  // 吸能量：全场吸取速率封顶 2.6/s，避免多只叠加直接把能量锁死
  let drainTotal = 0;
  B.monsters.forEach(m=>{ if(m.alive && m.drain && m.progress > 0.02) drainTotal += m.drain; });
  if(drainTotal > 0) B.mana = Math.max(0, B.mana - Math.min(2.6, drainTotal)*dt/1000);
  B.monsters.forEach(m=>{
    if(!m.alive) return;
    /* 达古琉璐·深海封印 */
    if(m.banishedUntil){
      if(B.time < m.banishedUntil) return;
      m.banishedUntil = 0;
      const _lost = Math.max(0, (m.banishMax0||m.maxHp) - m.hp);
      const _atk = B.team && B.team[0] ? heroAtkOf(B.team[0]) : 100;
      m.maxHp = Math.max(1, m.maxHp*(1-(m.banishHpCut||15)/100));
      const _d = Math.min(_atk*8, _lost*(m.banishReturnPct||40)/100) + _atk*0.5;
      m.hp -= _d;
      const _MP = monsterPos(m);
      B.floats.push({text:`🌊 回归 ${Math.round(_d)}`, absX:_MP.x, absY:_MP.y-0.06, life:1.2, color:'#4a9fe0', big:true});
      if(m.hp <= 0){ killMonster(m); return; }
    }
    /* 操梦师·梦境：完全离场，醒来结算 */
    if(m.dreamUntil){
      if(B.time < m.dreamUntil) return;
      m.dreamUntil = 0;
      if(m.dreamWake){ const dw = m.dreamWake; m.dreamWake = null; hitEnemy(m, dw.dmg, dw.elem); }
    }
    const ab = m.def.ability, av = m.def.abilityValue||0;
    if(ab==='regenerate') m.hp = Math.min(m.maxHp, m.hp + m.maxHp*av*dt/1000);
    if(B.regen) m.hp = Math.min(m.maxHp, m.hp + m.maxHp*B.regen*dt/1000);   // 地图机制：全场敌人缓慢自愈
    if(m.burnUntil && B.time < m.burnUntil && m.burnDps){
      m.hp -= m.burnDps*dt/1000;
      if(m.hp<=0){ killMonster(m); return; }
    }
    const frozen = B.time < (m.freezeUntil||0), stunned = B.time < (m.stunUntil||0);
    /* 夜未眠·困意：每移动 3 秒积 1 层 */
    if(B.team && B.team.some(h=>h.id==='nightwake') && !frozen && !stunned){
      m.drowsyAt = m.drowsyAt || (B.time + 3000);
      if(B.time >= m.drowsyAt){
        m.drowsyAt = B.time + 3000;
        const _h = B.team.find(x=>x.id==='nightwake');
        const _L = (typeof stackLv==='function'?stackLv(_h):_h.levels[0]) || {};
        m.drowsy = Math.min(5, (m.drowsy||0)+1);
        applySlow(m, (m.drowsy||0)*(_L.nightSlowPerStackPct||6), 99);
        if((m.drowsy||0) >= 5){
          applyStun(m, _L.nightSleepSec||2);
          m.sleepUntil = B.time + (_L.nightSleepSec||2)*1000;
          m.vulnPct = _L.nightVulnPct||25; m.vulnUntil = B.time + 10000;
          m.drowsy = 0;
        }
      }
    }
    const slowed = B.time < m.slowUntil ? (1-m.slowPct/100) : 1;
    const rage = (ab==='berserk' && m.hp < m.maxHp*0.5) ? 1+av : 1;
    const halt = (frozen || stunned) ? 0 : 1;
    // 战吼：附近同路敌人被带快
    let auraMul = 1;
    if(!ab){ for(const o of B.monsters){ if(o!==m && o.alive && o.def && o.def.ability==='roar' && o.lane===m.lane && Math.abs(o.progress-m.progress) < 0.12){ auraMul = 1.18; break; } } }
    // 吸能量：持续吸走我方能量
    if(m.drain && m.progress > 0.02) m.drainAt = B.time;
    // 叫帮手：半血召唤随从
    if(hasAffix(m,'summon') && !m.summoned && m.hp <= m.maxHp*0.5 && m.progress > 0.04){
      m.summoned = true;
      spawnChild(m, 0.30, 0.016); spawnChild(m, 0.30, 0.034);
      B.banner = {text:'📣 叫帮手 · 敌人呼叫增援', life:1.4};
      burstSparks(m, '#ffb066', 12);
    }
    const cineHold = (B.cineUntil && B.time < B.cineUntil) ? 0 : 1;
    if(B.mod){
      if(B.mod.burn && m.progress > 0.01){
        if(!m.burnTick || B.time >= m.burnTick){
          m.burnTick = B.time + 1000;
          m.hp -= m.maxHp*B.mod.burn;
          B.sparks.push({x:m.px, y:m.py, vx:(Math.random()-0.5)*0.03, vy:-0.05, life:1, color:'#ff9a3c'});
          if(m.hp <= 0){ killMonster(m); return; }
        }
      }
      if(B.mod.teleport && m.progress > 0.05 && m.progress < 0.82 && (!m.tpCd || B.time > m.tpCd) && Math.random() < B.mod.teleport*dt/1000){
        m.tpCd = B.time + 6000;
        m.progress = Math.min(0.86, m.progress + 0.06 + Math.random()*0.05);
        const _tp = lanePos(m.lane, m.progress); m.px=_tp.x; m.py=_tp.y; m.pang=_tp.ang;
        B.floats.push({text:'🌀 传送', absX:m.px, absY:m.py-0.06, life:0.9, color:'#7fd6ff', small:true});
      }
    }
    const _p0 = m.progress;
    /* 速度硬顶：不管层数/机制/高难怎么叠，单只敌人走完全程最快也要 ~18 秒
       （乱斗 16 秒），保证"读完一道题还来得及"，不至于眼睁睁看着它冲进城门。 */
    const stepRate = m.speed * m.rate * speedMul * stallRush * slowed * rage * auraMul * halt * cineHold * dt;
    const capStep = (B.rogue ? 1/16 : 1/18) * dt;
    m.progress += Math.min(stepRate, capStep);
    if(m.progress < _p0 - 1e-9) m.faceDir = 1; else if(m.progress > _p0 + 1e-9) m.faceDir = -1;
    const _pp = lanePos(m.lane, m.progress);
    m.px = _pp.x; m.py = _pp.y; m.pang = _pp.ang;
    // 攻城：走到路旁塔位附近就砸塔（普通兵骚扰、精英重击、Boss 直接拆）
    if(!m.atkCd || B.time - m.atkCd > 1400){
      let tp = null, tpd = 1e9;
      B.slots.forEach(sl=>{ if(!sl.tower) return; const d0 = pxDist(m.px, m.py, sl.x, sl.y); if(d0 < tpd){ tpd = d0; tp = sl; } });
      if(tp && tpd > CW*0.085) tp = null;
      if(tp && tp.lastBiteAt && B.time - tp.lastBiteAt < 620) tp = null;
      if(tp){
        m.atkCd = B.time; tp.lastBiteAt = B.time;
        const bite = m.def.isBoss ? 20 : (m.elite ? 8 : 3);
        tp.tower.hp -= bite;
        tp.hitAt = B.time;
        for(let i=0;i<3;i++) B.sparks.push({x:tp.x, y:tp.y-0.02, vx:(Math.random()-0.5)*0.10, vy:-Math.random()*0.06, life:1, color:'#e0704a'});
        B.floats.push({text:`-${bite}`, absX:tp.x, y:tp.y-0.05, life:0.5, color:'#e8623c', small:true});
        if(tp.tower.hp <= 0){
          const dead = tp.tower;
          B.towers = B.towers.filter(x=>x!==dead);
          tp.tower = null; tp.rubble = true;
          if(B.selectedTower===dead) B.selectedTower = null;
          B.towerLost = (B.towerLost||0) + 1;
          B.floats.push({text:'塔被攻陷', absX:tp.x, y:tp.y-0.10, life:1.6, color:'#e2483c', big:true});
          if(typeof renderTowerPanel==='function'){ renderTowerPanel(); renderBuildbar(); }
        }
      }
    }
    if(m.progress >= 1){
      m.alive = false;
      let hearts = m.elite?2:1;
      if(ab==='venom' || ab==='roar') hearts += av;
      if(ab==='steal'){
        const lost = Math.min(B.gold, av);
        B.gold -= lost;
        if(lost>0) B.floats.push({text:`偷走 ${lost}💰`, absX:0.10, absY:0.24, life:1.3, color:'#d05050'});
      }
      /* 米迦勒·圣盾 / 白鹤·闪避 / 鹤羽减伤 */
      let _heartLoss = hearts;
      if(B.bubbles > 0 && _heartLoss > 0){
        B.bubbles--;
        _heartLoss = 0;
        B.floats.push({text:'💧 泡泡挡下', absX:0.12, absY:0.16, life:1.2, color:'#8fd4ff', big:true});
      }
      if(_heartLoss > 0 && B.stacks && B.stacks.wax) _heartLoss += Math.min(2, B.stacks.wax);
      if(_heartLoss > 0 && B.stacks && B.stacks.feather) _heartLoss = Math.max(0, _heartLoss - Math.floor(B.stacks.feather/2));
      if(B.wallGuard && B.wallGuard.layers > 0 && B.time < B.wallGuard.until){
        _heartLoss = Math.max(0, _heartLoss - Math.floor(B.wallGuard.reduce*2));
        B.wallGuard.layers--;
        if(B.wallGuard.layers <= 0 && B.wallGuard.breakDmg){
          B.monsters.forEach(mm=>{ if(mm.alive) hitEnemy(mm, B.wallGuard.breakDmg, B.wallGuard.elem||'emotion'); });
          B.floats.push({text:'🛡 圣盾破碎', x:0.5, y:0.4, life:1.5, color:'#d9a227', big:true});
          B.wallGuard = null;
        }
      }
      if(B.dodge && B.time < B.dodge.until && Math.random() < B.dodge.pct/100){
        _heartLoss = 0;
        if(B.dodge.healLeft > 0 && B.hearts < B.heartsCap){ B.hearts = Math.min(B.heartsCap, B.hearts+1); B.dodge.healLeft--; }
        B.floats.push({text:'🕊 闪避', absX:0.12, absY:0.16, life:1.2, color:'#7fd18f', big:true});
      }
      /* 米迦勒·天军壁垒：城墙受伤反击来源 */
      if(B.team && B.team.some(h=>h.id==='michael') && (!B.michaelCounterAt || B.time-B.michaelCounterAt > 2000)){
        const _mh = B.team.find(h=>h.id==='michael');
        const _L = (typeof stackLv==='function'?stackLv(_mh):_mh.levels[0]) || {};
        B.michaelCounterAt = B.time;
        hitEnemy(m, heroAtkOf(_mh)*((_L.michaelCounterPct||120)/100), 'emotion');
      }
      B.hearts -= _heartLoss;
      if(_heartLoss>0){ try{ window.Sfx && Sfx.heart(); }catch(e){} }
      if(_heartLoss>0) B.floats.push({text:`-${_heartLoss}❤`, absX:0.12, absY:0.16, life:1.3, color:'#d05050'});
      if(B.hearts<=0){ endBattle(false); }
    }
  });
  B.monsters = B.monsters.filter(m=>m.alive || m.progress<1);
  // 技能区域结算
  if(B.zones && B.zones.length){
    B.zones.forEach(z=>{
      const active = B.time < z.until;
      B.monsters.forEach(m=>{
        if(!m.alive) return;
        if((z.x!=null) && pxDist(m.px, m.py, z.x, z.y) > CW*(z.r||0.15)*1.35) return;
        if((z.x==null) && (m.lane!==z.lane || Math.abs(m.progress - z.p) > z.r)) return;
        if(active){
          if(z.dps && m.alive){ hitEnemy(m, z.dps*dt/1000, z.element, 'skill'); if(!m.alive) return; }
          if(z.slow) applySlow(m, z.slow, 0.4);
          if(z.armor){ m.armorBreak = z.armor; m.armorBreakUntil = z.until; }
        } else if(z.freeze && !z.froze){
          applyFreeze(m, z.freeze);
        }
      });
      if(!active && z.freeze) z.froze = true;
    });
    B.zones = B.zones.filter(z=>B.time < z.until + 1200);
  }
  // 新角色被动：时间累积型 / 周期型
  if(B.team && B.team.length){
    B.ptNext = B.ptNext || {}; B.stacks = B.stacks || {};
    const _due = (k, ms) => {
      if(B.ptNext[k] === undefined){ B.ptNext[k] = B.time + ms; return false; }
      if(B.time >= B.ptNext[k]){ B.ptNext[k] = B.time + ms; return true; }
      return false;
    };
    const _has = id => B.team.some(h=>h.id===id);
    const _LV = id => { const h = B.team.find(x=>x.id===id); return (typeof stackLv==='function' ? stackLv(h) : (h&&h.levels&&h.levels[0])) || {}; };
    if(_has('muheng') && _due('wood', 10000)){
      const L = _LV('muheng');
      B.stacks.wood = Math.min(L.mhLayerMax||5, (B.stacks.wood||0)+1);
    }
    if(_has('dengyuzhe') && _due('lamp', 12000)){
      const L = _LV('dengyuzhe');
      B.stacks.lamp = Math.min(L.dyLampMax||4, (B.stacks.lamp||0)+1);
    }
    if(_has('zhushenjiang') && _due('plate', 20000)){
      const L = _LV('zhushenjiang');
      if((B.stacks.plate||0) < (L.zsjPlateMax||6)){
        B.stacks.plate = (B.stacks.plate||0)+1;
        B.towers.forEach(t=>{ t.maxHp = Math.round(t.maxHp*(1+(L.zsjPlatePct||2)/100)); });
      }
    }
    if(_has('chuipaoren') && _due('bubble', 12000)){
      const L = _LV('chuipaoren');
      B.bubbles = Math.min(L.cpBubbleMax||2, (B.bubbles||0)+1);
    }
    if(_has('layi') && _due('wax', 20000)){
      B.stacks.wax = Math.min(3, (B.stacks.wax||0)+1);
    }
    if(_has('yaolishi') && _due('herb', (_LV('yaolishi').yaoHeartSec||15)*1000)){
      if((B.herbCount||0) < 6 && B.hearts < B.heartsCap){
        B.herbCount = (B.herbCount||0)+1; B.hearts = Math.min(B.heartsCap, B.hearts+1);
        B.floats.push({text:'💊 调剂 +1❤', absX:0.12, absY:0.22, life:1.1, color:'#7fd18f', small:true});
      }
    }
    if(_has('zhongbiaojiang') && _due('clock', 10000)){
      const L = _LV('zhongbiaojiang');
      const mates = B.team.filter(h=>h.id!=='zhongbiaojiang');
      const h2 = mates[Math.floor(Math.random()*mates.length)];
      if(h2) B.skillCd[h2.id] = Math.max(0, (B.skillCd[h2.id]||0) - (L.zbTickCutSec||1.5));
    }
    if(_has('tingzhuzhe') && _due('trafficp', 20000)){
      const t0 = pickTargets(aliveList(),1,'front')[0];
      if(t0) applyStun(t0, _LV('tingzhuzhe').tzPassiveSec||1);
    }
    if(_has('penjingshi') && _due('tree', 15000)){
      const t0 = pickTargets(aliveList(),1,'front')[0];
      if(t0){ applyStun(t0, _LV('penjingshi').pjTreeSec||1.5); }
    }
    if(_has('xiubujiang') && _due('fix', 10000)){
      const L = _LV('xiubujiang');
      B.towers.forEach(t=>{ if(t.hp < t.maxHp*0.5) t.hp = Math.min(t.maxHp, t.hp + t.maxHp*(L.xbSelfRepairPct||15)/100); });
    }
    if(_has('baihe') && _due('feather', 10000)){
      const L = _LV('baihe');
      B.stacks.feather = Math.min(L.bhFeatherMax||3, (B.stacks.feather||0)+1);
    }
    if(_has('palasha') && B.hearts <= 1 && _due('pashaShield', 10000)){
      addShield(1);
    }
    if(_has('xiaocaifeng') && B.wave !== B._lastWave){
      B._lastWave = B.wave;
      const ev = _LV('xiaocaifeng').xcHealWave || 2;
      if(ev>0 && B.wave % ev === 0 && B.hearts < B.heartsCap){
        B.hearts = Math.min(B.heartsCap, B.hearts+1);
        B.floats.push({text:'🧵 缝合 +1❤', absX:0.12, absY:0.20, life:1.1, color:'#7fd18f', small:true});
      }
    }
    if(_has('michael')){ /* 反击败在城墙受击处 */ }
    // 帕拉莎·碎心延长期：答对延长
    if(B.elemBoost && B.elemBoost.extend && B.elemBoost.used < B.elemBoost.extendMax){
      // 由答题钩子推进
    }
  }
  // 燧人：余烬每 3 秒累积 1 层（上限 8）
  if(B.team && B.team.some(h=>h.id==='suiren')){
    const su = B.team.find(h=>h.id==='suiren'); const SL = stackLv(su);
    B.stacks = B.stacks || {};
    B.emberNext = B.emberNext || 0;
    if(B.time > B.emberNext){ B.emberNext = B.time + (SL.suirenEmberSec||3)*1000;
      B.stacks.embers = Math.min(SL.suirenEmberMax||8, (B.stacks.embers||0)+1); }
  }
  // 持续领域（技能风暴：以 tick 为单位结算）
  if(B.storms && B.storms.length){
    B.storms.forEach(st=>{
      if(B.time >= st.until || B.time < st.next) return;
      st.next = B.time + st.tick;
      const live = aliveList();
      const ts = st.n ? pickTargets(live, st.n, 'first', st.rand) : live;
      ts.forEach(m=>{
        hitEnemy(m, st.dmg, st.elem, 'skill');
        if(st.freeze) applyFreeze(m, st.freeze);
        if(st.slow) applySlow(m, st.slow, 1.2);
        if(st.knock) knockBack(m, st.knock/100*0.5);
        if(st.bossTrue && m.def.isBoss){ m.hp -= st.bossTrue; if(m.hp<=0) killMonster(m); }
        if(st.vuln){ m.vulnPct = Math.max(m.vulnPct||0, st.vuln); m.vulnUntil = B.time + (st.vulnDur||8)*1000; }
      });
    });
    B.storms = B.storms.filter(st=>B.time < st.until + 200);
  }
  // 召唤物：鬼火（青灯夫人）/ 影子（剪影人）
  if(B.minions && B.minions.length){
    B.minions.forEach(mn=>{
      if(B.time >= mn.until || B.time < (mn.next||0)) return;
      mn.next = B.time + (mn.tick||2000);
      const tt = pickTargets(aliveList(), 1, 'first', mn.kind==='shadow')[0];
      if(!tt) return;
      hitEnemy(tt, mn.dmg, 'memory');
      if(mn.kind==='ghost'){ const MPg = monsterPos(tt); pulse(MPg.x, MPg.y, '#ffd18a', 0.035); }
    });
    B.minions = B.minions.filter(mn=>B.time < mn.until);
  }
  // 塔攻击：按目标优先级自动锁定，元素伤害吃敌人抗性（BTD6 自动锁定 + 属性克制）
  B.towers.forEach(t=>{
    t.cd = (t.cd||0) - dt;
    if(t.cd > 0) return;
    const meta = TOWER_META[t.type] || TOWER_META.arrow;
    const buff = (B.towerBuff && B.time < B.towerBuff.until) ? B.towerBuff : null;
    /* 鲁班·百机变：改造中的塔走独立火力 */
    if(t.form && B.time < (t.formUntil||0)){
      const _tg = sortTargets(t);
      if(!_tg.length) return;
      const _fm = fireMulNow();
      const _bf = (158 + (B.team[0]?heroAtkOf(B.team[0]):100)*0.3) * ((B.layer||1)<=1?1.3:1)
                * (1 + Math.max(0,(B.layer||1)-1)*0.07) * _fm * (B.atkMul||1) * (t.formDmg||1) * (1+(t.level-1)*0.1);
      if(t.form==='crossbow'){
        t.cd = 1000;
        const _t0 = _tg[0];
        addShot(t, _t0, 'bolt');
        hitEnemy(_t0, _bf*0.9, 'reason');
        if(_t0.alive) hitEnemy(_t0, _bf*0.6, 'reason');
      } else if(t.form==='catapult'){
        t.cd = 3000;
        const _cnt = [0,1,2].map(l=>B.monsters.filter(m=>m.alive&&m.lane===l).length);
        let _lane = 0; for(let i=1;i<3;i++) if(_cnt[i]>_cnt[_lane]) _lane = i;
        const _t0 = _tg.filter(m=>m.lane===_lane)[0] || _tg[0];
        addShot(t, _t0, 'shell');
        B.monsters.forEach(o=>{ if(o.alive && o.lane===_t0.lane && Math.abs(o.progress-_t0.progress)<0.10) hitEnemy(o, _bf*2.0, 'reason'); });
        const _MPc = monsterPos(_t0); pulse(_MPc.x, _MPc.y, '#ffb066', 0.08);
      } else {
        t.cd = 1500;
        _tg.slice(0,3).forEach(o=>{
          hitEnemy(o, _bf*0.55, 'reason');
          if(o.alive){ applyBurn(o, _bf*0.08, 2); applySlow(o, 30, 2); }
        });
        const _MPo = monsterPos(_tg[0]); pulse(_MPo.x, _MPo.y, '#ff8f5e', 0.06);
      }
      return;
    }
    const burst = B.time < (B.answerBurstUntil||0);
    // 答题激励：只有答对题后一段时间里机关才满火力输出，挂机不答题会自动降火
    const fireMul = fireMulNow();   // 只有答对题后机关才满火力，挂机不答题会一路降到 7%
    const baseDmg = (158 + (B.team[0]?heroAtkOf(B.team[0]):100)*0.3) * ((B.layer||1)<=1?1.3:1) * (1 + Math.max(0,(B.layer||1)-1)*0.07) * (buff?buff.atk:1) * (burst?1.3:1) * fireMul * (B.atkMul||1);
    const lvBonus = 1 + (t.level-1)*0.1;
    let dmg = baseDmg * lvBonus * towerDmgMul(t.type) * (1 + petBuffTower()) * (1 + wpnTowerBuff());
    const targets = sortTargets(t);
    if(targets.length===0) return;
    t.cd = (t.type==='rune'?2600:2200) * (burst?0.65:1) * (buff?buff.spd:1) * (1 + (1-fireMul)*1.5) * towerCdMul(t.type) * (B.tCdMul||1) / Math.max(0.2, towerSpeedMul());
    if(t.type==='arrow'){
      let shots=1, crit=false, mark=false;
      if(t.level>=1){ dmg*=1.1; shots=2; }
      if(t.level>=2){ dmg*=1.2; shots=3; mark=true; }
      if(t.level>=3){ dmg*=1.4*(1+towerSpecBoost(t.type)); mark=true; crit=Math.random()<0.3; }
      for(let i=0;i<Math.min(shots, targets.length);i++){
        let d = dmg; if(crit && i===0) d*=1.5;
        if(mark) targets[i].marked = true;
        addShot(t, targets[i], 'bolt');
        hitEnemy(targets[i], d, meta.element);
      }
    } else if(t.type==='cannon'){
      if(t.level>=1) dmg*=1.1;
      if(t.level>=2) dmg*=1.2;
      if(t.level>=3) dmg*=1.4*(1+towerSpecBoost(t.type));
      if(targets[0]) addShot(t, targets[0], 'shell');
      targets.forEach(m=>hitEnemy(m, dmg, meta.element));
    } else if(t.type==='rune'){
      const inRange = B.monsters.filter(m=>m.alive && m.px!=null && pxDist(m.px, m.py, t.slot.x, t.slot.y) <= CW*meta.range);
      if(inRange.length===0) return;
      addShot(t, inRange[0], 'rune');
      inRange.forEach(m=>{
        m.slowUntil = B.time + 1400;
        m.slowPct = Math.max(m.slowPct, (45 + (t.level-1)*6) * (1 + (t.level>=3 ? towerSpecBoost(t.type) : 0)));
        hitEnemy(m, dmg*0.35, meta.element);
      });
      B.floats.push({text:'❄ 束缚', absX:t.slot.x, absY:t.slot.y-0.06, life:0.7, color:'#4a9fe0'});
    } else {
      const m = targets[0];
      addShot(t, m, 'slash');
      m.slowUntil = B.time + 900;
      m.slowPct = Math.max(m.slowPct, (40 + (t.level-1)*5) * (1 + (t.level>=3 ? towerSpecBoost(t.type) : 0)));
      hitEnemy(m, dmg*0.5, meta.element);
    }
  });
  // 波次结束判定
  if(B.waveSpawned >= B.waveTotal && B.monsters.filter(m=>m.alive).length===0){
    B.gold += 32;
    if(B.wave < B.wavesPerLayer){ B.wave++; B.waveSpawned = 0; B.waveTotal = 0; B.rushUsedWave = null; }
    else { endBattle(true); return; }
  }
  // UI 刷新
  const g = document.getElementById('bGold'), mn = document.getElementById('bMana');
  if(g) g.textContent = B.gold;
  if(mn) mn.textContent = `${Math.floor(B.mana)}/${B.manaMax}`;
  const cb2 = document.getElementById('bCombo');
  if(cb2) cb2.textContent = `🔥 连对 ${B.combo||0}`;
  const bf = document.getElementById('bFire');
  if(bf){
    if(B.adult){ bf.textContent = '⚔ 成年模式 · 常驻火力'; bf.classList.remove('idle'); }
    else if(B.layer<=1){ bf.textContent = '🎓 教学层'; bf.classList.remove('idle'); }
    else{
      const rem = Math.max(0, ((B.fireUntil||0)-B.time)/1000);
      bf.textContent = rem>0 ? `🔥 火力全开 ${Math.ceil(rem)}s` : '💤 火力衰减 · 答题恢复';
      bf.classList.toggle('idle', rem<=0);
    }
  }
  updateWaveLine();
  renderSkillBtns._t = (renderSkillBtns._t||0) + dt;
  if(renderSkillBtns._t > 500){ renderSkillBtns._t = 0; renderSkillBtns(); }
}

/* ---------- 答题 ---------- */
function renderQuestion(){
  if(typeof B==='object' && B && B.adult) return;   // 成年模式不渲染答题卡
  const q = currentQuestion;
  const qt = document.getElementById('qText'), qo = document.getElementById('qOpts'), fb = document.getElementById('qFeedback');
  if(!q){ qt.textContent = '该单元暂无题目，请回出题设定更换单元。'; qo.innerHTML=''; return; }
  qt.textContent = q['题干'];
  fb.textContent = '';
  // 读题保护：每题出现后给 4 秒减速窗口，避免"题还没看完敌人已经到城墙"
  if(typeof B==='object' && B && B.running && !B.paused){
    B.qPending = true;
    let _graceAdd = 0;
    if(B.team && B.team.some(h=>h.id==='turing')){
      const _th = B.team.find(h=>h.id==='turing');
      const _tl = (typeof stackLv==='function'?stackLv(_th):_th.levels[0]) || {};
      _graceAdd = ((B.stacks&&B.stacks.decode)||0)*(_tl.turExtraSec||1)*1000;
    }
    B.qGrace = (B.time||0) + 6000 + _graceAdd;
    const tip = document.getElementById('qTip');
    if(tip){ tip.style.opacity = 1; clearTimeout(tip._t); tip._t = setTimeout(()=>{ tip.style.opacity = 0; }, 6000); }
  }
  // 每次随机换选项位置，防背“选第几项”；data-k 仍是原始选项键
  const ord = ['A','B','C','D'];
  for(let i=ord.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=ord[i]; ord[i]=ord[j]; ord[j]=t; }
  qo.innerHTML = ord.map((k,i)=>`<button class="qopt" data-k="${k}">${'ABCD'[i]}. ${q['选项'+k]}</button>`).join('');
  // 侦探/阿基米德：排除若干错误选项（隐藏并显示"已被排除"）
  const ex = Math.min(2, B.excludeNext||0);
  if(ex){
    B.excludeNext = 0;
    const wrong = ['A','B','C','D'].filter(k=>k!==q['答案']).slice(0, ex);
    wrong.forEach(k=>{
      const b = qo.querySelector(`[data-k="${k}"]`);
      if(b){ b.disabled = true; b.classList.add('excluded'); b.innerHTML = `${k}. <s>${q['选项'+k]}</s> <span class="small">（已排除）</span>`; }
    });
  }
  const _hl = Math.min(5, B.highlightNext||0);
  if(_hl > 0){
    B.highlightNext = _hl - 1;
    const _bc = qo.querySelector(`[data-k="${q['答案']}"]`);
    if(_bc){ _bc.style.boxShadow = 'inset 0 0 0 3px #ffd76a'; _bc.style.background = 'rgba(255,215,106,.20)'; }
    const _tip = document.createElement('div');
    _tip.className = 'small';
    _tip.style.cssText = 'color:#a8892f;margin-top:6px';
    _tip.textContent = `⭐ 预判：正确项已高亮（剩 ${_hl-1} 题）`;
    qo.parentNode && qo.parentNode.appendChild(_tip);
  }
  qo.querySelectorAll('.qopt').forEach(b=>b.onclick=()=>answer(b.dataset.k, b));
}
function answer(k, btn){
  const q = currentQuestion; if(!q) return;
  B.qPending = false;   // 答完解除读题减速
  const correct = k === q['答案'];
  const qo = document.getElementById('qOpts'), fb = document.getElementById('qFeedback');
  qo.querySelectorAll('.qopt').forEach(b=>{ b.disabled = true; });
  if(correct){ const bc = qo.querySelector(`[data-k="${q['答案']}"]`); if(bc) bc.classList.add('correct'); }
  if(correct){
    B.correct++;
    statAdd('correct',1);
    B.combo = (B.combo||0) + 1;
    B.bestCombo = Math.max(B.bestCombo||0, B.combo);
    B.answerBurstUntil = B.time + 5000 + Math.min(4000, B.combo*200);
    if(B.adult){
      B.fireUntil = B.time + 999999999;   // 成年模式：火力常驻，不随答题续时
    } else {
      B.fireUntil = B.time + ((B.layer<=4?38000:30000) + Math.min(15000, (B.combo-1)*1500)) * (B.fireMul||1);   // 前期层更宽容，深层更吃答题   // 答题续火力，连对越长越持久
    }
    const bonus = Math.min(36, (B.combo-1)*4);
    B.gold += 26 + bonus; B.goldGain += 26 + bonus;
    B.expGain += 10;
    // 答对回能量：让"会答题"直接换成"能放技能"
    const manaGain = 10 + Math.min(6, Math.floor((B.combo-1)/2));   // 答对是唯一的能量来源，答得准才放得出大招
    B.mana = Math.min(B.manaMax, B.mana + manaGain);
    if(!B.adult && B.team && B.team.length) B.mana = Math.min(B.manaMax, B.mana + 4);   // 未成年模式：连对额外回蓝，纯答题也能持续放技能
    fb.innerHTML = `<span style="color:var(--ok)">✔ 答对了！连对 ×${B.combo}，火力全开，+${26+bonus} 金币</span>` + (q['解析']?`<br><span class="small" style="color:#8b8069">${q['解析']}</span>`:'');
    const qc = document.getElementById('qText');
    if(qc){ qc.classList.remove('ok'); void qc.offsetWidth; qc.classList.add('ok'); }
    // 答对齐射：对全场造成真实伤害（连对越高越猛）
    // 娱乐模式：齐射压到主线的一半左右，不然一层十几秒就刷完了
    // 未成年模式：强化齐射（答题直接清场），做到不放防御塔、纯答题也能过关
    const _volleyMul = (!B.adult && !B.rogue) ? 1.7 : 1;
    const volley = (B.rogue
      ? (110 + Math.max(0,(B.layer||1)-1)*14 + Math.min(160, (B.combo-1)*18))
      : (245 + Math.max(0,(B.layer||1)-1)*20 + Math.min(280, (B.combo-1)*26))) * (B.volleyMul||1) * _volleyMul;
    B.monsters.forEach(m=>{ if(m.alive) hitEnemy(m, volley, B.team[0]?B.team[0].element:'reason', 'skill'); });
    gainAnswerStacks();
    // 帕拉莎·碎心：答对延长增伤时间
    if(B.elemBoost && B.elemBoost.extend && B.elemBoost.used < B.elemBoost.extendMax){
      const add = Math.min(B.elemBoost.extend, B.elemBoost.extendMax - B.elemBoost.used);
      B.elemBoost.until += add; B.elemBoost.used += add;
    }
    // 偶像少女·全场应援：答对延长领域 1 秒（最多 +5 秒）
    if(B.storms && B.storms.length){
      B.storms.forEach(st=>{
        if(st.tag==='huayin' && st.ext && (st.extUsed||0) < (st.extMax||0)){
          const _a = Math.min(st.ext, st.extMax - (st.extUsed||0));
          st.until += _a; st.extUsed = (st.extUsed||0) + _a;
        }
      });
    }
    // 节拍·节拍器：答对减全队冷却
    if(B.team && B.team.some(h=>h.id==='jiepai')){
      const _jh = B.team.find(h=>h.id==='jiepai');
      const _jl = (typeof stackLv==='function'?stackLv(_jh):_jh.levels[0]) || {};
      B.team.forEach(h=>{ B.skillCd[h.id] = Math.max(0, (B.skillCd[h.id]||0) - (_jl.jpAnswerCdSec||0.4)); });
      if((B.combo||0) >= 3){ B.towerBuff = {atk:1+(_jl.jpAtkPct||12)/100, spd:1, until:B.time+6000}; }
    }
    // 火漆师：金币收益（用即时金币近似）
    if(B.team && B.team.some(h=>h.id==='huoqishi')){
      const _qL = (typeof stackLv==='function'?stackLv(B.team.find(h=>h.id==='huoqishi')):null) || {};
      B.gold += Math.round(26*((B.stacks&&B.stacks.stamps)||0)*(_qL.hqGoldPerPct||4)/100);
    }
    // 淘金热浪：答题期间金币效率与全场伤害加成
    if(B.goldWind && B.time < B.goldWind.until){
      const extra = Math.round(20*(B.goldWind.gold||0)/100);
      if(extra){ B.gold += extra; B.goldGain += extra; }
      if(B.goldWind.dmg && B.goldWind.hero){
        const d = heroAtkOf(B.goldWind.hero)*(B.goldWind.dmg/100);
        B.monsters.forEach(m=>{ if(m.alive) hitEnemy(m, d, B.goldWind.hero.element||'reason', 'skill'); });
      }
    }
    // ---- 技能命座：答题直接改写手感 ----
    if(B.team && B.team.length){
      B.team.forEach(h=>{                                   // 二命·疾咏：队里谁点出来，答对就给谁减 CD
        if(heroSkillLv(h)>=2 && B.skillCd){ B.skillCd[h.id] = Math.max(0, (B.skillCd[h.id]||0) - 1000); }
      });
      if(B.team.some(h=>heroPassiveLv(h)>=2)) B.mana = Math.min(B.manaMax, B.mana + 3);   // 被动二命·勤勉（不叠加）
      const _burst = B.team.find(h=>heroSkillLv(h)>=4 && B.skillActive && B.skillActive[h.id] && B.skillActive[h.id].until > B.time);
      if(_burst){                                            // 四命·共鸣：技能窗口内追加齐射（每人窗口独立生效）
        B.monsters.forEach(m=>{ if(m.alive) hitEnemy(m, volley, _burst.element||'reason', 'skill'); });
      }
    }
  } else {
    B.wrong++;
    const capD = B.team.find(h=>heroPassiveLv(h)>=4);
    let guarded = false;
    if(capD){                                    // 被动四命·默契：每局 2 次不断连对（队里谁点出来都算）
      if(B.comboGuard===undefined) B.comboGuard = 2;
      if(B.comboGuard>0 && (B.combo||0)>0){ B.comboGuard--; guarded = true; }
    }
    if(!guarded) B.combo = 0;
    if(!B.rogue) pushWrong(q, k);   // 错题原样记下来，结算后可以去「错题整理」听讲解（娱乐模式不写正式错题本）
    if(!B.rogue && B.wrong >= 3 && !B.wrongTip){ B.wrongTip = true; setTimeout(()=>toast('错题都收进「错题整理」了，打完去听讲解还能换养成素材'), 1200); }
    // 答错只小罚：熄火 4 秒 + 扣 2 金币，主要靠"不答就熄火"来驱动答题
    const lose = Math.min(2, B.gold);   // 答错只小扣金币、断连对；火力时间不倒退，别把人打崩
    B.gold -= lose; B.goldGain -= lose;
    if(B.minor && !guarded){ B.fireUntil = Math.min(B.fireUntil||0, B.time); }   // 未成年：答错立即停止续火，火力随即回落，乱答题守不住城
    btn.classList.add('wrong');
    fb.innerHTML = guarded
      ? `<span style="color:var(--bad)">✘ 答错了，但「默契」护住了连对 ×${B.combo}（本局还剩 ${B.comboGuard} 次）</span>`
      : `<span style="color:var(--bad)">✘ 答错了，连对清零、金币 -${lose}。看清楚再选，下一题继续。</span>`;
  }
  const cb = document.getElementById('bCombo');
  if(cb) cb.textContent = `🔥 连对 ${B.combo||0}`;
  // 娱乐模式放慢答题节奏：每题要真的看一眼，不能无脑连点
  setTimeout(()=>{ if(B&&B.running){ pickQuestion(D); renderQuestion(); } }, correct ? (B&&B.rogue?3000:1200) : (B&&B.rogue?3200:2600));
}

/* ---------- 错题整理：错题本 · 听讲解 · 换养成素材 ---------- */
const WRONG_CAP = 160;
const WRONG_REWARD_CAP = 20;   // 每天前 20 道「已学会」给养成素材，防刷
let WRONG_TAB = 'todo';
function todayKey(){ const d=new Date(); return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`; }
function wrongBook(){
  if(!Array.isArray(D.wrongBook)) D.wrongBook = [];
  const t = todayKey();
  if(D.wrongDay !== t){ D.wrongDay = t; D.wrongStudied = 0; }
  return D.wrongBook;
}
function wrongKey(q){ return [q['科目']||'', q['年级']||'', q['单元']||'', q['题干']||''].join('|').slice(0,120); }
function pushWrong(q, pick){
  if(!q || !q['题干']) return;
  statAdd('wrong',1);
  const bk = wrongBook(); const k = wrongKey(q);
  const it = bk.find(x=>x.k===k);
  if(it){ it.pick = pick; it.mastered = 0; it.n = (it.n||1)+1; it.at = Date.now(); }
  else {
    bk.unshift({k, pick, at:Date.now(), mastered:0, n:1, q:{
      '题干':q['题干'],'选项A':q['选项A'],'选项B':q['选项B'],'选项C':q['选项C'],'选项D':q['选项D'],
      '答案':q['答案'],'解析':q['解析']||'', '科目':q['科目']||'', '年级':q['年级']||'', '单元':q['单元']||''
    }});
    if(bk.length > WRONG_CAP) bk.length = WRONG_CAP;
  }
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
}
function speakWrong(q){
  if(!('speechSynthesis' in window)){ toast('这台设备不支持朗读，先看文字解析'); return; }
  const opts = ['A','B','C','D'].filter(k=>q['选项'+k]).map(k=>`${k}，${q['选项'+k]}`).join('；');
  const txt = `题目：${q['题干']}。${opts}。正确答案是 ${q['答案']}，${q['选项'+q['答案']]||''}。${q['解析']?'解析：'+q['解析']:''}`;
  try{
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'zh-CN'; u.rate = 0.95; u.pitch = 1.02;
    const vs = (speechSynthesis.getVoices()||[]).filter(v=>/zh|Chinese|中文/i.test((v.lang||'')+(v.name||'')));
    if(vs.length) u.voice = vs[0];
    speechSynthesis.speak(u);
    toast('🔊 正在讲解…');
  }catch(e){ toast('朗读失败，先看文字解析'); }
}
function markWrongMastered(k){
  const bk = wrongBook(); const it = bk.find(x=>x.k===k); if(!it) return;
  if(it.mastered){ toast('这道题已经掌握了'); return; }
  it.mastered = 1; it.mAt = Date.now();
  if((D.wrongStudied||0) < WRONG_REWARD_CAP){
    D.wrongStudied = (D.wrongStudied||0) + 1;
    matAdd('scroll', 1); matAdd('iron', 1);
    const bonus = D.wrongStudied % 5 === 0;
    if(bonus) matAdd('copper', 1);
    toast(`✅ 已学会 · 经验卷轴+1 铁矿+1${bonus?' 铜矿+1':''}`);
  } else {
    toast('✅ 已标记掌握（今日素材奖励已领满 20 道）');
  }
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes(); PAGES.wrong();
}
PAGES.wrong = function(){
  renderTop('错题整理', true);
  const bk = wrongBook();
  const todo = bk.filter(x=>!x.mastered);
  const done = bk.filter(x=>x.mastered);
  const list = (WRONG_TAB==='done'? done : todo);
  const left = Math.max(0, WRONG_REWARD_CAP - (D.wrongStudied||0));
  const cardHtml = (x)=>{
    const q = x.q;
    const optRow = ['A','B','C','D'].filter(k=>q['选项'+k]).map(k=>{
      const right = k===q['答案'], picked = k===x.pick;
      const color = right? '#2f8f57' : (picked? '#c9483c' : '#6b6152');
      const bg = right? 'rgba(47,143,87,.10)' : (picked? 'rgba(201,72,60,.10)' : 'transparent');
      const mark = right? ' ✅' : (picked? ' ❌ 你选的' : '');
      return `<div style="font-size:13.5px;line-height:1.5;padding:4px 9px;border-radius:9px;margin-top:4px;background:${bg};color:${color};font-weight:${(right||picked)?800:600}">${k}. ${q['选项'+k]}${mark}</div>`;
    }).join('');
    return `<div class="card mt8">
      <div class="small" style="color:#a89b84">${q['科目']||''} · ${q['年级']||''} · ${q['单元']||''} · 错过 ${x.n||1} 次${x.mastered?' · 已掌握':''}</div>
      <div style="font-weight:800;margin:6px 0 4px;line-height:1.5">${q['题干']}</div>
      ${optRow}
      ${q['解析']?`<div class="small mt8" style="background:#FBF6EC;border-radius:10px;padding:8px 10px;line-height:1.55">💡 ${q['解析']}</div>`:''}
      <div class="row mt8">
        <button class="btn sm secondary" data-wsp="${x.k}" style="flex:1">🔊 听讲解</button>
        ${x.mastered?'':`<button class="btn sm orange" data-wmd="${x.k}" style="flex:1">✅ 已学会</button>`}
      </div>
    </div>`;
  };
  document.getElementById('page_wrong').innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">📕 错题整理</div>
    <div class="small mt8">战斗中答错的题会自动收进来。点「🔊 听讲解」把题干、正确答案和解析听一遍，听懂了点「✅ 已学会」换<b>角色养成素材</b>：经验卷轴 + 铁矿，每 5 道再送铜矿。</div>
    <div class="small mt8" style="color:#8b8069">待复习 <b>${todo.length}</b> 道 · 已掌握 <b>${done.length}</b> 道 · 今日还可领 <b>${left}</b> 道奖励</div>
  </div>
  <div class="row mt8">
    <button class="btn sm ${WRONG_TAB==='todo'?'orange':'secondary'}" data-wtab="todo" style="flex:1">待复习 ${todo.length}</button>
    <button class="btn sm ${WRONG_TAB==='done'?'orange':'secondary'}" data-wtab="done" style="flex:1">已掌握 ${done.length}</button>
  </div>
  ${list.length ? list.map(cardHtml).join('') : `<div class="card mt8"><div class="small center">${WRONG_TAB==='done'?'还没有标记掌握的题':'还没有错题。战斗中答错会自动记录，这里随时能复习。'}</div></div>`}
  <div style="height:16px"></div>`;
  document.querySelectorAll('[data-wtab]').forEach(b=>b.onclick=()=>{ WRONG_TAB = b.dataset.wtab; PAGES.wrong(); });
  document.querySelectorAll('[data-wsp]').forEach(b=>b.onclick=()=>{ const it = bk.find(x=>x.k===b.dataset.wsp); if(it) speakWrong(it.q); });
  document.querySelectorAll('[data-wmd]').forEach(b=>b.onclick=()=>markWrongMastered(b.dataset.wmd));
};

/* ---------- 开始守城：模式选择 ---------- */
function openPlayMode(kind){
  const st = playStage(kind);
  if(playLeft(st.k) <= 0){ toast('这一关今天的次数用完了，明天再来'); return; }
  PLAY_VIEW = 'menu';
  go('play');
  startGameByStage(st.k);
}
let MODE_TAB = 'stage';
PAGES.modes = function(){ renderModes(); };
function renderModes(){
  renderTop('开始守城', true);
  playDayCheck();
  const q = D.question || {};
  const subjName = ({math:'数学', chinese:'语文', english:'英语'})[q.subject] || '数学';
  const uN = chosenUnits(q).length;
  const qN = uN ? unitQuestions({question:Object.assign({}, q)}).length : 0;
  const unWrong = (Array.isArray(D.wrongBook)?D.wrongBook:[]).filter(x=>!x.mastered).length;
  const tab = (k, label) => `<button class="tab ${MODE_TAB===k?'on':''}" data-mtab="${k}">${label}</button>`;

  let body = '';
  if(MODE_TAB === 'rogue'){
    body = funHubBody();
  } else if(MODE_TAB === 'learn'){
    body = `<div class="card learnhead">
      <div style="font-weight:800;font-size:15px">🎯 素材关 · 只养两样东西</div>
      <div class="small mt8"><b>经验卷轴关</b>（知识点）喂英雄历练等级；<b>属性结晶关</b>喂每 20 级的突破：语文出诗词成语换情感结晶、数学出口算换理性结晶、英语出单词换记忆结晶。</div>
      <div class="small mt8" style="color:#8b8069">每关每天 2 次 · 木材和矿石在「家园」种田挖矿拿 · 🎫 扫荡券可直接代刷</div>
    </div>
    <div class="secttitle mt8">经验卷轴关</div>
    ${PLAY_STAGES.filter(st=>st.grp==='scroll').map(playStageRow).join('')}
    <div class="secttitle mt8">属性结晶关</div>
    ${PLAY_STAGES.filter(st=>st.grp==='cry').map(playStageRow).join('')}`;
  } else if(MODE_TAB === 'wrong'){
    body = `<button class="card" id="goWrong" style="width:100%;text-align:left;padding:14px">
      <div class="row" style="align-items:center">
        <div style="font-size:26px;width:40px;text-align:center">📕</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:800;font-size:15px">错题整理</div>
          <div class="small" style="margin-top:2px">${unWrong? `待复习 ${unWrong} 道，听讲解点「已学会」换养成素材` : '还没有错题，打关答错会自动收进来'}</div>
        </div>
        <div style="color:#c8bda6;font-size:20px">›</div>
      </div>
    </button>
    <div class="small mt8" style="color:#8b8069;padding:0 6px">答错的题会自动进这里，听讲解、点「已学会」还会给经验卷轴和素材，错得多反而更划算。</div>`;
  } else {
    body = (D.highestLayer > MAPS.length)
      ? `<div class="card"><div style="font-weight:800;font-size:15px">🏁 主线 ${MAPS.length} 层已全部打穿</div>
          <div class="small mt8">主线只到第 ${MAPS.length} 层，再往后是「边境之外」无尽层；想回头刷素材、补图鉴，去「区域图鉴」点任意一张图重打。</div></div>`
      : `<button class="tile green main" id="goStage" style="width:100%">
      <span class="tico">⚔️</span>
      <span class="twide"><span class="tname">开始推层</span><span class="tsub">答题打怪 · 从第 ${D.highestLayer} 层往后推</span></span>
      <span class="tarrow">›</span>
    </button>
    <div class="card mt8">
      <div class="small">推层给<b>经验卷轴、属性结晶、宝物、点券</b>。木材和各种矿石不在这里掉，去「家园」种田、派英雄挖矿；英雄碎片只在抽卡时出（抽到重复角色自动转同名碎片）。答对越多、撑得越久，掉得越多。</div>
    </div>
    ${endlessCard()}`;
  }

  const _pgm = document.getElementById('page_modes');
  if(_pgm) _pgm.classList.toggle('duel-wide', MODE_TAB==='rogue' && FUN_TAB==='duel');
  if(_pgm) _pgm.classList.toggle('learn-grid', MODE_TAB==='learn');
  document.getElementById('page_modes').innerHTML = `
  <div class="card learnprog">
    <div style="font-weight:800;font-size:16px">当前进度：最高第 ${Math.min(D.highestLayer, MAPS.length)} / ${MAPS.length} 层${(D.endlessBest||0)>0?` · 边境之外最深 ${D.endlessBest} 层`:''}</div>
    <div class="small mt8">出题设定：${subjName} · ${GRADE_CN[q.grade]||''} · ${uN? uN+' 个单元（题库 '+qN+' 道 + 自动出题）':'还没选单元'}</div>
    <button class="btn secondary mt8" style="width:100%" id="editSetup">改出题设定（科目 / 年级 / 单元）</button>
  </div>

  <div class="tabs mt8">${tab('stage','⚔️ 推层守城')}${tab('rogue','🎲 娱乐模式')}${tab('learn','🎯 素材关')}${tab('wrong','📕 错题复习')}</div>
  ${body}
  <div style="height:16px"></div>`;

  document.getElementById('editSetup').onclick = ()=>go('setup');
  document.querySelectorAll('[data-mtab]').forEach(b=>b.onclick=()=>{ MODE_TAB = b.dataset.mtab; renderModes(); });
  document.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.play;
    if(playLeft(k)<=0){ toast('这一关今天的次数用完了，明天再来'); return; }
    openPlayMode(k);
  });
  document.querySelectorAll('[data-sweep]').forEach(b=>b.onclick=()=>sweepStage(b.dataset.sweep));
  if(MODE_TAB === 'rogue') funBind();
  if(MODE_TAB === 'rogue' && FUN_TAB === 'duel' && DUE){
    setTimeout(()=>{
      try{
        if(DUE.over){ const el=document.querySelector('.duel-over'); if(el) el.scrollIntoView({block:'center',behavior:'smooth'}); }
      }catch(e){}
    }, 60);
  }
  const gs = document.getElementById('goStage');
  if(gs) gs.onclick = ()=>go('setup');
  const rgs = document.getElementById('rgStartBtn');
  if(rgs) rgs.onclick = ()=>rogueStart();
  const gw = document.getElementById('goWrong');
  if(gw) gw.onclick = ()=>{ WRONG_TAB='todo'; go('wrong'); };
  const eg = document.getElementById('endlessGo');
  if(eg) eg.onclick = ()=>{
    if(!D.team || !D.team.length){ toast('先在编队里选好英雄'); return; }
    startBattle(null, false, true);
  };
}
function endlessCard(){
  if((D.highestLayer||1) <= MAPS.length) return '';
  const nxt = Math.max(MAPS.length+1, D.endlessLv||(MAPS.length+1));
  const tier = Math.max(0, Math.floor((nxt-MAPS.length-1)/10));
  const aff = ENDLESS_AFFIX[tier % ENDLESS_AFFIX.length];
  return `<div class="secttitle mt8">边境之外 · 无尽层</div>
  <div class="card small" style="border-color:#d9b067">
    <div><b>已打穿 ${MAPS.length} 层</b>，城门之外再没有地图，只有越来越不讲理的一波波敌人。</div>
    <div class="mt8">第 ${nxt} 层词缀：<b>${aff.nm}</b> · ${aff.ds}</div>
    <div class="mt8" style="color:#8b8069">每 10 层换一档词缀，敌人血量和速度同时继续爬；不计主线推进，只记你最深打到第几层。</div>
    <div class="mt8">历史最深：<b>${D.endlessBest||0} 层</b> · 用当前编队（${(D.team||[]).map(id=>HERO_MAP[id]?HERO_MAP[id].name:'').filter(Boolean).join('、')||'未编队'}）开打</div>
  </div>
  <button class="btn orange mt8" style="width:100%;padding:13px" id="endlessGo">🌌 挑战第 ${nxt} 层</button>`;
}
/* ---------- 轻松学：单词配对 / 知识点翻牌 / 口算冲刺（固定给经验卷轴） ---------- */
const WORDS = [
  ['apple','苹果'],['banana','香蕉'],['orange','橙子'],['water','水'],['milk','牛奶'],
  ['bread','面包'],['rice','米饭'],['egg','鸡蛋'],['cat','猫'],['dog','狗'],
  ['bird','鸟'],['fish','鱼'],['rabbit','兔子'],['tiger','老虎'],['monkey','猴子'],
  ['elephant','大象'],['red','红色的'],['blue','蓝色的'],['green','绿色的'],['yellow','黄色的'],
  ['teacher','老师'],['student','学生'],['doctor','医生'],['farmer','农民'],['driver','司机'],
  ['school','学校'],['library','图书馆'],['hospital','医院'],['park','公园'],['zoo','动物园'],
  ['spring','春天'],['summer','夏天'],['autumn','秋天'],['winter','冬天'],
  ['morning','早上'],['afternoon','下午'],['evening','傍晚'],['night','夜晚'],
  ['run','跑'],['jump','跳'],['swim','游泳'],['read','读'],['write','写'],
  ['sing','唱歌'],['dance','跳舞'],['draw','画画'],['happy','开心的'],['sad','难过的'],
  ['big','大的'],['small','小的'],['long','长的'],['short','短的'],['hot','热的'],['cold','冷的'],
  ['book','书'],['pencil','铅笔'],['ruler','尺子'],['eraser','橡皮'],['bag','书包'],
  ['window','窗户'],['door','门'],['table','桌子'],['chair','椅子'],['family','家庭'],
];
const KNOW = [
  ['数学','三角形内角和','任意一个三角形的三个内角加起来都是 180°。知道了两个角，第三个角用 180° 减掉就行。'],
  ['数学','面积单位换算','1 平方米 = 100 平方分米 = 10000 平方厘米；1 公顷 = 10000 平方米。'],
  ['数学','0 是什么数','0 既不是正数也不是负数，它是正数和负数的分界点。'],
  ['数学','圆周率','圆周长 ÷ 直径 = π ≈ 3.14。所以圆周长 = πd，圆面积 = πr²。'],
  ['数学','负数比大小','负数比大小看绝对值：绝对值大的反而小。所以 -19℃ 比 -8℃ 更冷。'],
  ['数学','除法与倒数','除以一个数，等于乘这个数的倒数。所以 ÷ 3/4 就是 × 4/3。'],
  ['数学','长方形周长面积','长方形：周长 = (长 + 宽) × 2，面积 = 长 × 宽；正方形：周长 = 边长 × 4，面积 = 边长 × 边长。'],
  ['数学','单位换算口诀','1 千米 = 1000 米，1 吨 = 1000 千克，1 时 = 60 分，1 分 = 60 秒。'],
  ['语文','的地得怎么用','定语后面用"的"（红红的花），状语后面用"地"（飞快地跑），补语前面用"得"（跑得飞快）。'],
  ['语文','比喻句三要素','比喻句要有本体、喻词、喻体，比如"月亮像一只小船"。'],
  ['语文','反问改陈述','反问句改陈述句：去掉"难道、怎么"这类词，把问号改成句号，意思不变、语气变平。'],
  ['语文','易错字','"再接再厉"不是"再接再励"；"迫不及待"不是"迫不急待"；"一如既往"不是"一如继往"。'],
  ['语文','古诗常识','《静夜思》《望庐山瀑布》作者是李白；《春晓》作者是孟浩然；《咏柳》作者是贺知章。'],
  ['语文','成语出处','"守株待兔"出自《韩非子》，"drawing snake"的故事告诉我们做事不要多此一举（画蛇添足）。'],
  ['英语','第三人称单数','一般现在时里，he / she / it 后面的动词要加 s 或 es：He likes apples. She goes to school.'],
  ['英语','be 动词搭配','I 用 am，he / she / it 用 is，you / we / they 用 are。'],
  ['英语','名词复数','一般加 s；以 s、x、ch、sh 结尾加 es（bus→buses, box→boxes）；辅音字母 + y 变 y 为 i 加 es（baby→babies）。'],
  ['英语','a 还是 an','看后面单词的第一个音素：辅音音素前用 a，元音音素前用 an。an apple，an hour，a university。'],
  ['英语','形容词位置','形容词放在名词前面：a red apple，two big dogs。'],
  ['科学','水的三态','标准大气压下，水 0℃ 结冰、100℃ 沸腾；水蒸气遇冷凝结成小水珠。'],
  ['科学','光的传播','光在同种均匀介质里沿直线传播，所以有影子、有小孔成像。'],
  ['科学','光合作用','植物在光照下，用二氧化碳和水制造养料，同时放出氧气。'],
  ['科学','昼夜交替','地球自转一周约 24 小时，向着太阳的一面是白天，背着太阳的一面是黑夜。'],
  ['科学','月相变化','月相从新月到满月再回到新月，一个周期约 29.5 天。'],
  ['科学','声音的传播','声音靠介质传播，真空不能传声；声音在固体中传得最快。'],
  ['科学','人体之最','人体最大的器官是皮肤，最长的骨头是大腿骨（股骨）。'],
  ['常识','长城','长城始建于春秋战国时期，秦朝把各国的城墙连起来，才有了"万里长城"。'],
  ['常识','一年有多少天','平年 365 天，闰年 366 天；能被 4 整除的年份一般是闰年，整百年要能被 400 整除。'],
  ['常识','中国之最','长江是我国最长的河流，黄河是含沙量最大的河流，珠穆朗玛峰是世界最高峰。'],
  ['常识','太阳系','太阳系有八大行星，从近到远是：水星、金星、地球、火星、木星、土星、天王星、海王星。'],
];
const PLAY_TIMES = 2;               // 每关每天可玩 2 次
/* 轻松学：三关（单词配对 / 知识点翻牌 / 口算冲刺），固定给经验卷轴
   每关每天 2 次、每次 6 张，打满 36 张/天：一个英雄满级要 99 张，约 3 天
   木材和各种矿石只从「家园」种田 / 挖矿来；英雄碎片只从抽卡与重复角色分解来 */
const PLAY_STAGES = [
  {k:'know', ic:'📚', nm:'知识点关', grp:'scroll', game:'cards', sub:'6 张知识卡，翻一张学一条，全翻完算记住', give:{scroll:6}},
  {k:'poem', ic:'🀄', nm:'诗词成语', grp:'cry', game:'poem',  ele:'emotion', sub:'90 秒 8 题：古诗接句 + 成语补字，答对 6 题达标', give:{cryE:3}},
  {k:'math', ic:'⚡', nm:'口算冲刺', grp:'cry', game:'math',  ele:'reason',  sub:'90 秒 12 题，答对 9 题达标，全对加五成', give:{cryR:3}},
  {k:'match',ic:'🔤', nm:'单词斩',   grp:'cry', game:'match', ele:'memory',  sub:'6 组英文和中文配成一对，全配完就过', give:{cryM:3}},
];
function playStage(k){ return PLAY_STAGES.find(s=>s.k===k) || PLAY_STAGES[0]; }
function playCryKey(){
  const lead = HERO_MAP[(D.team||[])[0]];
  const e = lead && lead.element ? lead.element : 'reason';
  return CRY_KEY[e] || 'cryR';
}
function playRewardTxt(k){
  const g = playStage(k).give; const p = [];
  Object.keys(g).forEach(key=>{
    const nm = (ITEM_BY_KEY[key]||{}).name || CRY_NAME[key] || key;
    p.push(nm+'×'+g[key]);
  });
  return p.join(' · ');
}
function playHaveTxt(k){
  const g = playStage(k).give; const key = Object.keys(g)[0];
  return '现有 ' + matHave(key) + ' ' + ((ITEM_BY_KEY[key]||{}).name||CRY_NAME[key]||'');
}
function playStageRow(st){
  const left = playLeft(st.k);
  return `<div class="card pstage mt8" style="padding:12px 14px">
    <div class="row" style="align-items:center;gap:10px">
      <div style="font-size:24px;width:34px;text-align:center;flex:0 0 34px">${artBadge(st.nm)}</div>
      <div style="flex:1;min-width:0">
        <div class="row" style="align-items:baseline;gap:6px">
          <div style="font-weight:800;font-size:15px">${st.nm}</div>
          <span class="grtag">${st.grp==='scroll'?'📜 经验':'💠 结晶'}</span>
          <div class="small" style="color:#a89b84;font-size:12px">剩 ${left} 次</div>
        </div>
        <div class="small" style="margin-top:1px;color:#8b8069">过关给 <b>${playRewardTxt(st.k)}</b> · ${playHaveTxt(st.k)}</div>
        <div class="small" style="color:#a89b84">${st.sub}</div>
      </div>
      <div style="flex:0 0 auto;display:flex;flex-direction:column;gap:6px">
        <button class="btn ${left?'orange':'secondary'}" style="padding:8px 14px;font-size:13px;white-space:nowrap" data-play="${st.k}" ${left?'':'disabled'}>${left? '开始' : '用完'}</button>
        <button class="btn secondary" style="padding:7px 10px;font-size:12px;white-space:nowrap;${(left&&matHave('sweep')>0)?'':'opacity:.5'}" data-sweep="${st.k}" ${(left&&matHave('sweep')>0)?'':'disabled'}>🎫 扫荡 ${matHave('sweep')}</button>
      </div>
    </div>
  </div>`;
}
function sweepStage(k){
  const st = playStage(k);
  if(playLeft(st.k) <= 0){ toast('这一关今天的次数用完了，明天再来'); return; }
  if(matHave('sweep') < 1){ toast('扫荡券不够：每天送 1 张，商城也能买（150 点券 / 1 张）'); return; }
  modal(`<h2>🎫 扫荡 · ${st.nm}</h2><div class="card mt8 small">
    <p>花 <b>1 张扫荡券</b>跳过小游戏，直接领这一关的奖励。</p>
    <p>获得：<b>${playRewardTxt(st.k)}</b></p>
    <p style="color:#8b8069">消耗：扫荡券 1 · 体力 ${STAMINA_COST.play} · 今日次数 1（这一关还剩 ${playLeft(st.k)} 次）</p>
  </div>
  <div class="row mt16">
    <button class="btn" style="flex:1" id="swGo">确认扫荡</button>
    <button class="btn secondary" style="flex:1" id="swNo">取消</button>
  </div>`);
  const g = document.getElementById('swGo'), no = document.getElementById('swNo');
  if(no) no.onclick = ()=>closeModal();
  if(g) g.onclick = ()=>{
    closeModal();
    if(!staminaSpend(STAMINA_COST.play, st.nm)) return;
    matAdd('sweep', -1);
    playUse(st.k);
    const txt = playGrant(st.k);
    renderRes();
    modal(`<h2>🎫 扫荡完成</h2><div class="card mt8 small">
      <p>${st.nm}：<b>${txt}</b></p>
      <p style="color:#8b8069">这一关今天还剩 ${playLeft(st.k)} 次 · 扫荡券剩 ${matHave('sweep')} 张</p>
    </div><div class="row mt16"><button class="btn" style="flex:1" id="swOk">好</button></div>`);
    const ok = document.getElementById('swOk');
    if(ok) ok.onclick = ()=>closeModal();
    const pv = document.getElementById('page_play');
    if(pv && pv.classList.contains('active')) renderPlayView(); else if(typeof renderModes==='function') renderModes();
  };
}
let PLAY_VIEW = 'menu', MATCH = null, CARDS = null, MATH = null, POEM = null;

function playCountInit(){ const o = {}; PLAY_STAGES.forEach(s=>{ o[s.k] = 0; }); return o; }
function playDayCheck(){
  const t = todayKey();
  if(!D.playDay || D.playDay !== t){
    D.playDay = t; D.playCount = playCountInit();
    if(D.sweepDay !== t){ D.sweepDay = t; matAdd('sweep', 1); }   // 每天送 1 张扫荡券
  }
  if(!D.playCount || typeof D.playCount !== 'object') D.playCount = playCountInit();
  PLAY_STAGES.forEach(s=>{ if(typeof D.playCount[s.k] !== 'number') D.playCount[s.k] = 0; });
}
function playLeft(k){ playDayCheck(); return Math.max(0, PLAY_TIMES - (D.playCount[k]||0)); }
function playUse(k){ playDayCheck(); D.playCount[k] = (D.playCount[k]||0)+1; try{ writeSaveData(currentSaveId(), D); }catch(e){} }
function shuffleArr(a){ const r=a.slice(); for(let i=r.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [r[i],r[j]]=[r[j],r[i]]; } return r; }
function playGrant(stageKey, extra){
  statAdd('play',1);
  const st = playStage(stageKey);
  const give = {};
  Object.keys(st.give).forEach(k=>{ give[k] = st.give[k]; });
  Object.keys(extra||{}).forEach(k=>{ give[k] = (give[k]||0) + extra[k]; });
  const rw = {}; let shardN = 0;
  Object.keys(give).forEach(k=>{
    if(!give[k]) return;
    if(k==='shard'){ shardN += give[k]; }
    else if(k==='cry'){ const ck = playCryKey(); rw[ck] = (rw[ck]||0) + give[k]; }
    else { rw[k] = (rw[k]||0) + give[k]; }
  });
  Object.keys(rw).forEach(k=>matAdd(k, rw[k]));
  if(shardN>0){ [...new Set(D.team||[])].forEach(id=>{ if(HERO_MAP[id]) shardAdd(id, shardN); }); }
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  renderRes();
  const parts = Object.keys(rw).map(k=>`${(ITEM_BY_KEY[k]||{}).name||k} ×${rw[k]}`);
  if(shardN>0) parts.push(`出战英雄碎片 ×${shardN}`);
  return parts.join(' · ');
}
function playStopTimer(){ if(window.__pt){ clearInterval(window.__pt); window.__pt = null; } }

PAGES.play = function(){
  renderTop('素材关', true);
  playStopTimer();
  renderPlayView();
};
let PLAY_STAGE = 'scroll';
function renderPlayView(){
  const host = document.getElementById('page_play');
  if(!host) return;
  playDayCheck();
  if(PLAY_VIEW==='match') return renderMatch();
  if(PLAY_VIEW==='cards') return renderCards();
  if(PLAY_VIEW==='poem') return renderPoem();
  if(PLAY_VIEW==='math') return renderMath();
  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">🎯 素材关 · 经验卷轴 + 属性结晶</div>
    <div class="small mt8">四关分两类：知识点关出<b>经验卷轴</b>，诗词成语 / 口算 / 单词斩分别出<b>情感 / 理性 / 记忆结晶</b>。不计输赢、不掉城墙。</div>
    <div class="small mt8" style="color:#8b8069">每关每天 2 次，第二天 0 点刷新 · 木材和矿石去「家园」种田挖矿 · 碎片只从抽卡和重复角色分解来</div>
  </div>
  <div class="secttitle mt8">经验卷轴关</div>
  ${PLAY_STAGES.filter(st=>st.grp==='scroll').map(playStageRow).join('')}
  <div class="secttitle mt8">属性结晶关</div>
  ${PLAY_STAGES.filter(st=>st.grp==='cry').map(playStageRow).join('')}
  <div style="height:16px"></div>`;
  bindPlayRows(host);
}
function bindPlayRows(host){
  host.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.play;
    if(playLeft(k)<=0){ toast('这一关今天的次数用完了，明天再来'); return; }
    openPlayMode(k);
  });
  host.querySelectorAll('[data-sweep]').forEach(b=>b.onclick=()=>sweepStage(b.dataset.sweep));
}
function startGameByStage(k){
  const st = playStage(k);
  if(playLeft(st.k) <= 0){ toast('这一关今天的次数用完了，明天再来'); return; }
  if(!staminaSpend(STAMINA_COST.play, st.nm)) return;
  PLAY_STAGE = st.k;
  if(st.game==='match') startMatch();
  else if(st.game==='cards') startCards();
  else if(st.game==='poem') startPoem();
  else startMath();
}
function startMatch(){
  const pool = shuffleArr(WORDS).slice(0,6);
  const cards = [];
  pool.forEach((w,i)=>{
    cards.push({pair:i, text:w[0], lang:'en', open:false, done:false});
    cards.push({pair:i, text:w[1], lang:'cn', open:false, done:false});
  });
  MATCH = {cards: shuffleArr(cards), picked: [], done: 0, lock: false, used: false};
  PLAY_VIEW='match'; renderMatch();
}
function renderMatch(){
  const host = document.getElementById('page_play');
  const m = MATCH; const ST = playStage(PLAY_STAGE);
  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">${ST.nm} · 单词配对</div>
    <div class="small mt8">点两张卡配对：一张英文、一张中文。配对成功会变绿，全部 6 对配完就过关。</div>
    <div class="small mt8" style="color:#8b8069">已配对 ${m.done}/6 · 过关给 ${playRewardTxt(PLAY_STAGE)}</div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px">
    ${m.cards.map((c,i)=>`<button data-mc="${i}" style="height:86px;border-radius:16px;border:2px solid ${c.done?'#9ed0ae':'#e7dcc6'};background:${c.done?'#eaf7ee':(c.open?'#fff':'#FBF6EC')};font-size:${c.lang==='en'?'15px':'16px'};font-weight:800;color:${c.done?'#2f8f57':'#4a4136'};padding:6px;line-height:1.25">${(c.open||c.done)? c.text : '?'}</button>`).join('')}
  </div>
  <div id="matchFoot" class="mt8">
    <button class="btn secondary" style="width:100%" id="mBack">← 回轻松学</button>
  </div>`;
  host.querySelectorAll('[data-mc]').forEach(b=>b.onclick=()=>matchPick(Number(b.dataset.mc)));
  const mb = document.getElementById('mBack');
  if(mb) mb.onclick = ()=>{ PLAY_VIEW='menu'; renderPlayView(); };
  if(m.done>=6 && !m.used){ matchFinish(); }
}
function matchPick(i){
  const m = MATCH; if(!m || m.lock) return;
  const c = m.cards[i]; if(c.done || c.open) return;
  c.open = true;
  m.picked.push(i);
  if(m.picked.length===2){
    const [a,b] = m.picked.map(x=>m.cards[x]);
    if(a.pair===b.pair){
      a.done=b.done=true; m.done++; m.picked=[];
      m.pairTimes = (m.pairTimes||0);
      renderMatch();
      if(m.done>=6 && !m.used) matchFinish();
    } else {
      m.lock = true;
      renderMatch();
      setTimeout(()=>{ a.open=false; b.open=false; m.picked=[]; m.lock=false; renderMatch(); }, 480);
    }
  } else renderMatch();
}
function matchFinish(){
  const m = MATCH; m.used = true;
  playUse(PLAY_STAGE);
  const txt = playGrant(PLAY_STAGE);
  setTimeout(()=>{
    modal(`<h2>🔤 配对完成</h2><div class="card mt8 small"><p>6 组单词全部配对成功。</p><p>获得素材：<b>${txt}</b></p><p>这些卷轴去英雄页点「历练升级」就能用，每升一级花 1 张。</p></div>
    <div class="row mt16"><button class="btn secondary" style="flex:1" id="pmAgain">再来一局</button><button class="btn" style="flex:1" id="pmBack">回轻松学</button></div>`);
    document.getElementById('pmAgain').onclick = ()=>{ closeModal(); if(playLeft(PLAY_STAGE)>0) startGameByStage(PLAY_STAGE); else { PLAY_VIEW='menu'; renderPlayView(); toast('这一关今天的次数用完了'); } };
    document.getElementById('pmBack').onclick = ()=>{ closeModal(); PLAY_VIEW='menu'; renderPlayView(); };
  }, 260);
}

/* —— 知识点翻牌 —— */
function startCards(){
  const pool = shuffleArr(KNOW).slice(0,6).map((k,i)=>({subj:k[0], title:k[1], body:k[2], open:false}));
  CARDS = {list: pool, opened:0, used:false};
  PLAY_VIEW='cards'; renderCards();
}
function renderCards(){
  const host = document.getElementById('page_play');
  const c = CARDS; const ST = playStage(PLAY_STAGE);
  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">${ST.nm} · 知识点翻牌</div>
    <div class="small mt8">一张一张翻开看，看完 6 张就记住了。翻牌不考核、不限时，随便看。</div>
    <div class="small mt8" style="color:#8b8069">已翻 ${c.opened}/6 · 过关给 ${playRewardTxt(PLAY_STAGE)}</div>
  </div>
  ${c.list.map((k,i)=>`<div class="card mt8" data-kc="${i}" style="cursor:pointer;border:2px solid ${k.open?'#e7dcc6':'#efe6d3'}">
      ${k.open
        ? `<div class="small" style="color:#a89b84">${k.subj}</div><div style="font-weight:800;margin:4px 0 6px">${k.title}</div><div style="font-size:14px;line-height:1.6">${k.body}</div>`
        : `<div class="row" style="justify-content:space-between;align-items:center"><span class="small" style="color:#a89b84">${k.subj}</span><span style="font-weight:800">点开看这条知识 →</span></div>`}
    </div>`).join('')}
  <div id="cardsFoot" class="mt8">
    <button class="btn secondary" style="width:100%" id="cBack">← 回轻松学</button>
  </div>`;
  host.querySelectorAll('[data-kc]').forEach(d=>d.onclick=()=>{
    const k = c.list[Number(d.dataset.kc)];
    if(!k.open){ k.open = true; c.opened++; renderCards(); if(c.opened>=6) cardsFinish(); }
  });
  const cb = document.getElementById('cBack');
  if(cb) cb.onclick = ()=>{ PLAY_VIEW='menu'; renderPlayView(); };
}
function cardsFinish(){
  const c = CARDS; if(c.used) return; c.used = true;
  playUse(PLAY_STAGE);
  const txt = playGrant(PLAY_STAGE);
  setTimeout(()=>{
    modal(`<h2>都看完了</h2><div class="card mt8 small"><p>6 条知识点已经翻完，下次遇到就是送分题。</p><p>获得素材：<b>${txt}</b></p></div>
    <div class="row mt16"><button class="btn secondary" style="flex:1" id="pcAgain">再看一组</button><button class="btn" style="flex:1" id="pcBack">回轻松学</button></div>`);
    document.getElementById('pcAgain').onclick = ()=>{ closeModal(); if(playLeft(PLAY_STAGE)>0) startGameByStage(PLAY_STAGE); else { PLAY_VIEW='menu'; renderPlayView(); toast('这一关今天的次数用完了'); } };
    document.getElementById('pcBack').onclick = ()=>{ closeModal(); PLAY_VIEW='menu'; renderPlayView(); };
  }, 300);
}

/* —— 口算冲刺 —— */
function genMathQ(){
  const r = Math.random();
  const int = n => Math.floor(Math.random()*n);
  if(r < 0.28){ const a=11+int(80), b=11+int(80); return {q:`${a} + ${b} = ?`, a:a+b}; }
  if(r < 0.50){ let a=31+int(60), b=11+int(28); return {q:`${a} − ${b} = ?`, a:a-b}; }
  if(r < 0.70){ const a=3+int(9), b=3+int(9); return {q:`${a} × ${b} = ?`, a:a*b}; }
  if(r < 0.86){ const b=3+int(9), q2=3+int(12), a=b*q2; return {q:`${a} ÷ ${b} = ?`, a:q2}; }
  if(r < 0.93){ const a=1+int(9); return {q:`${a} 米 = ? 厘米`, a:a*100}; }
  const p=[10,20,25,50][int(4)], base=[40,60,80,120][int(4)]; return {q:`${base} 的 ${p}% = ?`, a:base*p/100};
}
function makeOptions(ans){
  const set = new Set([ans]);
  let guard = 0;
  let fill = 1;
  while(set.size < 4 && guard++ < 60){
    const delta = [1,-1,2,-2,3,-3,5,-5,10,-10, ans>50?20:-20][Math.floor(Math.random()*12)];
    const v = ans + delta;
    if(Number.isFinite(v) && v !== ans) set.add(v);
  }
  while(set.size < 4){ set.add(ans + fill + 7); fill++; }
  return shuffleArr([...set]);
}
function startMath(){
  MATH = {left: 90, idx: 0, total: 12, right: 0, q: null, opts: [], over: false, used: false, tip: false};
  PLAY_VIEW='math';
  nextMathQ();
  renderMath();
  playStopTimer();
  window.__pt = setInterval(()=>{
    if(!MATH || MATH.over) { playStopTimer(); return; }
    if(!document.getElementById('pmWrap')){ playStopTimer(); return; }
    MATH.left--;
    const el = document.getElementById('pmTime');
    if(el) el.textContent = MATH.left;
    if(MATH.left<=0){ mathFinish(); }
  }, 1000);
}
function nextMathQ(){
  const g = genMathQ();
  MATH.q = g.q; MATH.ans = g.a; MATH.opts = makeOptions(g.a);
  MATH.idx++;
}
function renderMath(){
  const host = document.getElementById('page_play');
  const m = MATH; if(!m) return;
  if(m.over) return;
  const ST = playStage(PLAY_STAGE);
  host.innerHTML = `
  <div id="pmWrap">
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div style="font-weight:800;font-size:16px">${ST.nm} · 口算冲刺</div>
        <div class="small">⏱ <b id="pmTime">${m.left}</b>s</div>
      </div>
      <div class="small mt8">第 ${m.idx} 题 / ${m.total} · 已答对 <b>${m.right}</b> 道 · 答对 9 道达标</div>
      <div class="small mt8" style="color:#8b8069">达标给 ${playRewardTxt(PLAY_STAGE)}，全对再加五成</div>
    </div>
    <div class="card mt8" style="text-align:center">
      <div style="font-size:24px;font-weight:800;letter-spacing:1px;padding:14px 0">${m.q}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      ${m.opts.map(v=>`<button class="btn secondary" data-pm="${v}" style="height:56px;font-size:19px;font-weight:800">${v}</button>`).join('')}
    </div>
  </div>`;
  host.querySelectorAll('[data-pm]').forEach(b=>b.onclick=()=>{
    if(!MATH || MATH.over) return;
    if(Number(b.dataset.pm)===MATH.ans){ MATH.right++; }
    if(MATH.right>=9 && !MATH.tip){ MATH.tip = true; toast('已达标 9 道！继续答对还有全对加奖'); }
    if(MATH.idx >= MATH.total) return mathFinish();
    nextMathQ(); renderMath();
  });
}
function mathFinish(){
  const m = MATH; if(!m || m.over) return;
  m.over = true; playStopTimer();
  const host = document.getElementById('page_play');
  const pass = m.right >= 9;
  let txt = '';
  if(pass && !m.used){
    m.used = true; playUse(PLAY_STAGE);
    const g0 = playStage(PLAY_STAGE).give; const mainKey = Object.keys(g0)[0];
    const bonus = Math.ceil((g0[mainKey]||0) * 0.5);
    const extra = m.right >= 12 ? { [mainKey]: bonus } : {};
    txt = playGrant(PLAY_STAGE, extra);
    if(m.right >= 12) txt += `（全对加奖 +${bonus}）`;
  }
  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">⚡ 本轮结果</div>
    <div class="small mt8">答对 <b>${m.right}</b> / ${m.total} 道 · ${pass? '达标 ✅':'差一点，再练一轮'}</div>
    ${pass? `<div class="small mt8">获得素材：<b>${txt||'今日奖励已领过'}</b></div>` : `<div class="small mt8" style="color:#8b8069">答对 9 道就有素材，慢一点、别急，口算是能练出来的。</div>`}
  </div>
  <button class="btn ${playLeft(PLAY_STAGE)>0?'orange':'secondary'} mt8" style="width:100%" id="pmRestart">${playLeft(PLAY_STAGE)>0? '再来一轮':'今天的次数用完了'}</button>
  <button class="btn secondary mt8" style="width:100%" id="pmHome">回轻松学</button>`;
  const r = document.getElementById('pmRestart');
  if(r) r.onclick = ()=>{ if(playLeft(PLAY_STAGE)>0) startGameByStage(PLAY_STAGE); };
  document.getElementById('pmHome').onclick = ()=>{ PLAY_VIEW='menu'; renderPlayView(); };
}

/* —— 诗词成语（语文 → 情感结晶） —— */
const POEM_PAIRS = [
  ['床前明月光','疑是地上霜'],['举头望明月','低头思故乡'],['白日依山尽','黄河入海流'],
  ['欲穷千里目','更上一层楼'],['春眠不觉晓','处处闻啼鸟'],['夜来风雨声','花落知多少'],
  ['锄禾日当午','汗滴禾下土'],['谁知盘中餐','粒粒皆辛苦'],['碧玉妆成一树高','万条垂下绿丝绦'],
  ['不知细叶谁裁出','二月春风似剪刀'],['两个黄鹂鸣翠柳','一行白鹭上青天'],['窗含西岭千秋雪','门泊东吴万里船'],
  ['迟日江山丽','春风花草香'],['泥融飞燕子','沙暖睡鸳鸯'],['千山鸟飞绝','万径人踪灭'],
  ['孤舟蓑笠翁','独钓寒江雪'],['离离原上草','一岁一枯荣'],['野火烧不尽','春风吹又生'],
  ['好雨知时节','当春乃发生'],['随风潜入夜','润物细无声'],['独在异乡为异客','每逢佳节倍思亲'],
  ['遥知兄弟登高处','遍插茱萸少一人'],['日照香炉生紫烟','遥看瀑布挂前川'],['飞流直下三千尺','疑是银河落九天'],
  ['停车坐爱枫林晚','霜叶红于二月花'],['远上寒山石径斜','白云生处有人家'],['月落乌啼霜满天','江枫渔火对愁眠'],
  ['故人西辞黄鹤楼','烟花三月下扬州'],['孤帆远影碧空尽','唯见长江天际流'],['横看成岭侧成峰','远近高低各不同'],
  ['不识庐山真面目','只缘身在此山中'],['天门中断楚江开','碧水东流至此回'],['两岸青山相对出','孤帆一片日边来'],
];
const IDIOM_WORDS = ['守株待兔','画蛇添足','亡羊补牢','掩耳盗铃','刻舟求剑','井底之蛙','拔苗助长','一诺千金',
  '专心致志','再接再厉','迫不及待','一如既往','兴高采烈','目不转睛','聚精会神','全神贯注',
  '一丝不苟','锲而不舍','孜孜不倦','完璧归赵','负荆请罪','卧薪尝胆','三顾茅庐','草船借箭','望梅止渴',
  '杯弓蛇影','邯郸学步','南辕北辙','滥竽充数','悬梁刺股','程门立雪','胸有成竹','画龙点睛','朝三暮四'];
const IDIOM_CLEAN = IDIOM_WORDS.filter(w=>w.length===4);
function genPoemQ(){
  if(Math.random() < 0.55){
    const p = POEM_PAIRS[Math.floor(Math.random()*POEM_PAIRS.length)];
    const others = POEM_PAIRS.filter(x=>x[1]!==p[1]);
    const opts = new Set([p[1]]);
    while(opts.size < 4){ opts.add(others[Math.floor(Math.random()*others.length)][1]); }
    return {q:`「${p[0]}」的下一句是（　）。`, ans:p[1], opts:shuffleArr([...opts]),
            why:`「${p[0]}，${p[1]}」，这两句本来就是连在一起的。`};
  }
  const w = IDIOM_CLEAN[Math.floor(Math.random()*IDIOM_CLEAN.length)];
  const i = Math.floor(Math.random()*4);
  const ans = w[i];
  const shown = w.slice(0,i)+'□'+w.slice(i+1);
  const pool = '天地人和心手目口山水风云日月星光明亮正大明';
  const opts = new Set([ans]);
  let g=0;
  while(opts.size<4 && g++<80){
    const ch = IDIOM_CLEAN[Math.floor(Math.random()*IDIOM_CLEAN.length)][Math.floor(Math.random()*4)];
    if(ch && ch!==ans) opts.add(ch);
  }
  while(opts.size<4){ opts.add(pool[Math.floor(Math.random()*pool.length)]); }
  return {q:`把成语补完整：${shown}（　）`, ans, opts:shuffleArr([...opts]), why:`完整成语是「${w}」。`};
}
function startPoem(){
  POEM = {left:90, idx:0, total:8, right:0, q:null, ans:null, opts:[], over:false, used:false, tip:false};
  PLAY_VIEW='poem';
  nextPoemQ(); renderPoem(); playStopTimer();
  window.__pt = setInterval(()=>{
    if(!POEM || POEM.over){ playStopTimer(); return; }
    if(!document.getElementById('ppWrap')){ playStopTimer(); return; }
    POEM.left--;
    const el = document.getElementById('ppTime');
    if(el) el.textContent = POEM.left;
    if(POEM.left<=0) poemFinish();
  }, 1000);
}
function nextPoemQ(){ const g = genPoemQ(); POEM.q=g.q; POEM.ans=g.ans; POEM.opts=g.opts; POEM.why=g.why; POEM.idx++; }
function renderPoem(){
  const host = document.getElementById('page_play');
  const m = POEM; if(!m || m.over) return;
  const ST = playStage('poem');
  host.innerHTML = `
  <div id="ppWrap">
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:center">
        <div style="font-weight:800;font-size:16px">🀄 诗词成语 · 情感结晶</div>
        <div class="small">⏱ <b id="ppTime">${m.left}</b>s</div>
      </div>
      <div class="small mt8">第 ${m.idx} 题 / ${m.total} · 已答对 <b>${m.right}</b> 道 · 答对 6 道达标</div>
      <div class="small mt8" style="color:#8b8069">达标给 ${playRewardTxt('poem')}，全对再加五成</div>
    </div>
    <div class="card mt8" style="text-align:center">
      <div style="font-size:19px;font-weight:800;line-height:1.6;padding:12px 6px">${m.q}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      ${m.opts.map(v=>`<button class="btn secondary" data-pp="${v}" style="min-height:52px;font-size:15px;font-weight:700;line-height:1.35;padding:8px 10px">${v}</button>`).join('')}
    </div>
  </div>`;
  host.querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>{
    if(!POEM || POEM.over) return;
    const ok = b.dataset.pp === POEM.ans;
    const isLast = POEM.idx >= POEM.total;
    if(ok) POEM.right++;
    if(!isLast) toast(ok? `答对了 ·${POEM.why}` : `答案是「${POEM.ans}」·${POEM.why}`);
    if(isLast) return poemFinish();
    nextPoemQ(); renderPoem();
  });
}
function poemFinish(){
  const m = POEM; if(!m || m.over) return;
  m.over = true; playStopTimer();
  const host = document.getElementById('page_play');
  const pass = m.right >= 6;
  let txt = '';
  if(pass && !m.used){
    m.used = true; playUse('poem');
    const g0 = playStage('poem').give;
    const bonus = Math.ceil((g0.cryE||0) * 0.5);
    const extra = m.right >= m.total ? {cryE: bonus} : {};
    txt = playGrant('poem', extra);
    if(m.right >= m.total) txt += `（全对加奖 +${bonus}）`;
  }
  host.innerHTML = `
  <div class="card">
    <div style="font-weight:800;font-size:16px">🀄 本轮结果</div>
    <div class="small mt8">答对 <b>${m.right}</b> / ${m.total} 道 · ${pass? '达标 ✅':'差一点，再练一轮'}</div>
    ${pass? `<div class="small mt8">获得素材：<b>${txt||'今日奖励已领过'}</b></div>` : `<div class="small mt8" style="color:#8b8069">答对 6 道就有结晶，古诗接句和成语都能练，慢慢来。</div>`}
  </div>
  <button class="btn ${playLeft('poem')>0?'orange':'secondary'} mt8" style="width:100%" id="ppRestart">${playLeft('poem')>0? '再来一轮':'今天的次数用完了'}</button>
  <button class="btn secondary mt8" style="width:100%" id="ppHome">回素材关</button>`;
  const r = document.getElementById('ppRestart');
  if(r) r.onclick = ()=>{ if(playLeft('poem')>0) startGameByStage('poem'); };
  const h = document.getElementById('ppHome');
  if(h) h.onclick = ()=>{ PLAY_VIEW='menu'; renderPlayView(); };
}
/* ---------- 卡池轮播（左右切换 / 圆点 / 滑动） ---------- */
function poolNav(step){
  const n = window.__poolN||0;
  if(n<2) return;
  SHOP_POOL = ((SHOP_POOL + step) % n + n) % n;
  if(typeof PAGES.shop==='function') PAGES.shop();
}
document.addEventListener('click', e=>{
  const nav = e.target.closest('[data-pnav]');
  if(nav){ e.preventDefault(); poolNav(+nav.dataset.pnav); return; }
  const go = e.target.closest('[data-pgo]');
  if(go){ e.preventDefault(); SHOP_POOL = +go.dataset.pgo; PAGES.shop(); return; }
});
document.addEventListener('touchstart', e=>{
  const st = e.target.closest('.poolstage');
  if(st){ st.__x0 = e.touches[0].clientX; }
}, {passive:true});
document.addEventListener('touchend', e=>{
  const st = e.target.closest('.poolstage');
  if(!st || st.__x0==null) return;
  const dx = e.changedTouches[0].clientX - st.__x0; st.__x0 = null;
  if(Math.abs(dx) > 45) poolNav(dx<0 ? 1 : -1);
}, {passive:true});

/* ---------- Canvas 绘制 ---------- */
function onCanvasClick(e){
  const rect = e.target.getBoundingClientRect();
  const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height;
  // 先点已建的塔
  let hit = null;
  B.slots.forEach(sl=>{
    if(!sl.tower) return;
    if(Math.hypot(x-sl.x, (y-sl.y)*1.35) < 0.10) hit = sl;
  });
  if(hit){
    B.selectedTower = hit.tower; B.selectedSlot = null; renderTowerPanel(); return;
  }
  // 再点空槽位 / 废墟
  let free = null;
  B.slots.forEach(sl=>{
    if(sl.tower) return;
    if(Math.hypot(x-sl.x, (y-sl.y)*1.7) < 0.075) free = sl;
  });
  B.selectedTower = null; B.selectedSlot = free;
  renderTowerPanel();
}
function towerPos(t){ return {x:t.slot.x, y:t.slot.y}; }

function onCanvasClick(e){
  const rect = e.target.getBoundingClientRect();
  const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height;
  // 先点已建的塔
  let hit = null;
  B.slots.forEach(sl=>{
    if(!sl.tower) return;
    if(Math.hypot(x-sl.x, (y-sl.y)*1.35) < 0.10) hit = sl;
  });
  if(hit){
    B.selectedTower = hit.tower; B.selectedSlot = null; renderTowerPanel(); return;
  }
  // 再点空槽位 / 废墟
  let free = null;
  B.slots.forEach(sl=>{
    if(sl.tower) return;
    if(Math.hypot(x-sl.x, (y-sl.y)*1.7) < 0.075) free = sl;
  });
  B.selectedTower = null; B.selectedSlot = free;
  renderTowerPanel();
}
function towerPos(t){ return {x:t.slot.x, y:t.slot.y}; }
function drawRouteHints(ctx, W, H){
  ROUTE_GEOM.forEach((g, l)=>{
    const pts = g.pts.map(p=>[W*p[0], H*p[1]]);
    const outer = Math.max(22, W*0.048), r = outer*0.85;
    const trace = ()=>{   // 折线圆角化：转弯处不再出现生硬直角
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for(let i=1;i<pts.length-1;i++){
        const a=pts[i-1], b=pts[i], c=pts[i+1];
        const l1=Math.hypot(b[0]-a[0], b[1]-a[1])||1e-6, l2=Math.hypot(c[0]-b[0], c[1]-b[1])||1e-6;
        const rr=Math.min(r, l1*0.45, l2*0.45);
        ctx.arcTo(b[0], b[1], c[0], c[1], rr);
      }
      ctx.lineTo(pts[pts.length-1][0], pts[pts.length-1][1]);
    };
    ctx.lineJoin='round'; ctx.lineCap='round';
    // 通路：暗影压出沟槽 + 两层淡白，像被踩出来的土路（亮背景上也看得清）
    trace(); ctx.strokeStyle='rgba(26,20,14,.22)'; ctx.lineWidth=outer*1.10; ctx.stroke();
    trace(); ctx.strokeStyle='rgba(255,248,232,.10)'; ctx.lineWidth=outer; ctx.stroke();
    trace(); ctx.strokeStyle='rgba(255,248,232,.13)'; ctx.lineWidth=outer*0.55; ctx.stroke();
    trace(); ctx.strokeStyle='rgba(255,248,232,.20)'; ctx.lineWidth=1.2; ctx.stroke();
    // 中心虚线：随时间向城墙方向流动
    ctx.save();
    ctx.setLineDash([11, 9]); ctx.lineDashOffset = -((B.time/22) % 20);
    trace(); ctx.strokeStyle='rgba(255,246,214,.62)'; ctx.lineWidth=2.2; ctx.stroke();
    ctx.restore();
    // 行进箭头：沿路线均匀铺开，缓慢流动，明确"敌人从哪来、往哪走"
    const N = Math.max(3, Math.round(g.len*7));
    for(let i=0;i<N;i++){
      const ph = ((i/N) + (B.time/9000)) % 1;
      const p0 = 0.02 + ph*0.94;
      const a = lanePos(l, p0), b = lanePos(l, Math.min(0.995, p0+0.012));
      const ax = W*a.x, ay = H*a.y;
      const ang = Math.atan2((b.y-a.y)*H, (b.x-a.x)*W);
      const sz = Math.max(5.5, W*0.0105);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.globalAlpha = 0.42 + 0.30*Math.sin(ph*Math.PI);
      ctx.beginPath(); ctx.moveTo(sz, 0); ctx.lineTo(-sz*0.75, sz*0.78); ctx.lineTo(-sz*0.35, 0); ctx.lineTo(-sz*0.75, -sz*0.78);
      ctx.closePath(); ctx.fillStyle='rgba(255,246,214,.9)'; ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // 出怪口：本路线的起点做一个发光的门口
    const st = lanePos(l, 0), e0 = lanePos(l, 0.02);
    const sx = Math.min(W*0.955, Math.max(W*0.045, W*st.x)), sy = Math.min(H*0.94, Math.max(H*0.07, H*st.y));
    const pulse = 0.5 + 0.5*Math.sin(B.time/420 + l*1.7);
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(15, W*0.024), 0, Math.PI*2);
    ctx.fillStyle = `rgba(255,196,90,${(0.12+0.10*pulse).toFixed(2)})`; ctx.fill();
    ctx.strokeStyle = `rgba(255,214,130,${(0.55+0.35*pulse).toFixed(2)})`; ctx.lineWidth=2; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(6, W*0.010), 0, Math.PI*2);
    ctx.fillStyle='rgba(255,232,170,.9)'; ctx.fill();
    // 入口小旗：出怪
    const dirA = Math.atan2((e0.y-st.y)*H, (e0.x-st.x)*W);
    const labX = sx < W*0.5 ? sx + Math.max(24, W*0.030) : sx - Math.max(24, W*0.030);
    const labY = Math.min(H*0.955, Math.max(H*0.05, sy + Math.max(18, H*0.030)));
    ctx.save(); ctx.translate(labX, labY);
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='rgba(20,26,34,.55)'; ctx.fillText('出怪', 1, 1);
    ctx.fillStyle='rgba(255,246,226,.95)'; ctx.fillText('出怪', 0, 0);
    ctx.restore();
  });
  ctx.textBaseline='alphabetic';
}
function drawBattle(){
  const cv = document.getElementById('battleCanvas'); if(!cv) return;
  const W = cv.clientWidth, H = cv.clientHeight;
  CW = W; CH = H;
  if(cv.width !== W*2){ cv.width = W*2; cv.height = H*2; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(2,0,0,2,0,0);
  if(B.shake && B.time >= (B.shake.from||0) && B.time < B.shake.until){
    const a = B.shake.amp * Math.min(1,(B.shake.until-B.time)/380);
    ctx.translate((Math.random()-.5)*2*a, (Math.random()-.5)*2*a);
  }
  // 背景：地图贴图（cover 铺满）+ 兜底色
  ctx.fillStyle = '#dcebf5'; ctx.fillRect(0,0,W,H);
  const mi = B.map ? mapImage(B.map.id) : null;
  if(mi && mi.complete && mi.naturalWidth){
    const ir = mi.naturalWidth/mi.naturalHeight, cr = W/H;
    let dw,dh,dx,dy;
    if(cr > ir){ dw=W; dh=W/ir; dx=0; dy=(H-dh)/2; }
    else { dh=H; dw=H*ir; dx=(W-dw)/2; dy=0; }
    ctx.drawImage(mi, dx, dy, dw, dh);
    ctx.fillStyle='rgba(10,22,36,.18)'; ctx.fillRect(0,0,W,H);
  }
  // 暗角：把视线聚焦到中路，避免写实地图抢戏
  const vt = ctx.createLinearGradient(0,0,0,H*0.15);
  vt.addColorStop(0,'rgba(8,14,22,.38)'); vt.addColorStop(1,'rgba(8,14,22,0)');
  ctx.fillStyle = vt; ctx.fillRect(0,0,W,H*0.15);
  const vb = ctx.createLinearGradient(0,H,0,H*0.85);
  vb.addColorStop(0,'rgba(8,14,22,.38)'); vb.addColorStop(1,'rgba(8,14,22,0)');
  ctx.fillStyle = vb; ctx.fillRect(0,H*0.85,W,H*0.15);
  // 本图行军路线：通路 + 流动虚线 + 行进箭头 + 出怪口（每张地图的路线都不一样）
  drawRouteHints(ctx, W, H);
  // 终点基地地标：整张图只放一座，所有路线最终都汇到这一个终点
  const bim = baseImage();
  const _ds = Math.max(1, Math.min(1.4, W/700));
  const _base = Math.max(40, Math.min(168, Math.min(W*0.185, H*0.155)) * _ds);
  const ksize = _base*1.18;
  let _ys = 0; ROUTE_GEOM.forEach((g,l)=>{ _ys += lanePos(l,1).y; });
  const _ey0 = ROUTE_GEOM.length ? _ys/ROUTE_GEOM.length : 0.5;
  const ex = W*0.125;
  const ey = Math.max(ksize*0.46, Math.min(H-ksize*0.12, H*_ey0));
  ctx.beginPath(); ctx.ellipse(ex, ey+ksize*0.05, ksize*0.34, ksize*0.09, 0, 0, Math.PI*2);
  ctx.fillStyle='rgba(0,0,0,.22)'; ctx.fill();
  if(bim && bim.complete && bim.naturalWidth){
    ctx.drawImage(bim, ex-ksize/2, ey-ksize*0.92, ksize, ksize);
  } else {
    ctx.beginPath(); ctx.arc(ex, ey, ksize*0.22, 0, Math.PI*2);
    ctx.fillStyle='rgba(46,60,78,.62)'; ctx.fill();
  }
  // 槽位石台（空位 / 废墟）——先画在地面层
  const dscale = Math.max(1, Math.min(1.4, W/700));
  const base = Math.max(40, Math.min(168, Math.min(W*0.185, H*0.155)) * dscale);
  B.slots.forEach(sl=>{
    const x = W*sl.x, y = H*sl.y;
    const pw = base*(sl.tower?0.66:0.56), ph = pw*0.30;
    ctx.beginPath(); ctx.ellipse(x, y, pw/2, ph/2, 0, 0, Math.PI*2);
    if(sl.tower){
      // 等距建筑自带走台基座，这里只留两层柔和落影，避免"白瓷盘"割裂
      ctx.beginPath(); ctx.ellipse(x, y+ph*0.34, pw*0.58, ph*0.62, 0, 0, Math.PI*2);
      ctx.fillStyle='rgba(18,14,10,.20)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y+ph*0.18, pw*0.46, ph*0.46, 0, 0, Math.PI*2);
      ctx.fillStyle='rgba(18,14,10,.16)'; ctx.fill();
    } else if(sl.rubble){
      ctx.fillStyle='rgba(24,20,16,.62)'; ctx.fill();
      ctx.strokeStyle='rgba(150,124,96,.70)'; ctx.lineWidth=1.4; ctx.stroke();
      // 碎石堆
      const rr = Math.max(4, base*0.082);
      [[-0.20,0.02,1.0],[0.02,-0.02,1.35],[0.24,0.03,0.85],[-0.04,0.09,0.7]].forEach(([dx,dy,sc])=>{
        ctx.beginPath(); ctx.ellipse(x+pw*dx, y+ph*dy, rr*sc, rr*0.62*sc, 0, 0, Math.PI*2);
        ctx.fillStyle='rgba(158,148,132,.96)'; ctx.fill();
        ctx.strokeStyle='rgba(58,50,42,.55)'; ctx.lineWidth=0.8; ctx.stroke();
      });
      // 断梁
      ctx.save(); ctx.translate(x, y - ph*0.10); ctx.rotate(-0.45);
      ctx.fillStyle='rgba(96,74,52,.9)'; ctx.fillRect(-pw*0.16, -rr*0.28, pw*0.32, rr*0.56);
      ctx.restore();
    } else {
      // 空槽位：一条虚线牵到路边，避免"石台飘在半空"的错觉
      const nr = nearestRoute(sl.x, sl.y);
      const rp = lanePos(nr.lane, nr.p);
      ctx.save(); ctx.setLineDash([3,4]);
      ctx.strokeStyle='rgba(255,246,226,.30)'; ctx.lineWidth=1.1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(W*rp.x, H*rp.y); ctx.stroke();
      ctx.restore();
      const pulse = 0.5 + 0.5*Math.sin(B.time/430 + sl.x*9);
      ctx.fillStyle = 'rgba(255,246,226,0.09)'; ctx.fill();
      ctx.save(); ctx.setLineDash([5,4]);
      ctx.strokeStyle = `rgba(255,240,206,${(0.42+0.3*pulse).toFixed(2)})`; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
      ctx.font = 'bold ' + Math.max(11, base*0.24|0) + 'px sans-serif'; ctx.textAlign='center';
      ctx.fillStyle = 'rgba(255,246,228,.85)'; ctx.fillText('+', x, y + ph*0.42);
    }
    if(B.selectedSlot===sl && !sl.tower){
      ctx.beginPath(); ctx.ellipse(x, y, pw*0.66, ph*0.72, 0, 0, Math.PI*2);
      ctx.strokeStyle='rgba(255,196,90,.95)'; ctx.lineWidth=2.4; ctx.stroke();
    }
  });
  // 选中塔的射程圈
  const selT = B.selectedTower;
  if(selT && B.towers.includes(selT)){
    const meta = TOWER_META[selT.type] || TOWER_META.arrow;
    ctx.save();
    ctx.fillStyle = 'rgba(255,205,110,.12)';
    ctx.strokeStyle = 'rgba(240,168,30,.9)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W*selT.slot.x, H*selT.slot.y, Math.max(28, W*meta.range), Math.max(24, H*meta.range*0.95), 0, 0, Math.PI*2);
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // 塔
  B.towers.forEach(t=>{
    const x = W*t.slot.x, y = H*t.slot.y;
    const meta = TOWER_META[t.type] || TOWER_META.arrow;
    const tim = towerImage(towerArtKey(t.type));
    const size = base * (1 + 0.10*(t.level-1));
    ctx.beginPath(); ctx.ellipse(x, y+size*0.06, size*0.30, size*0.075, 0, 0, Math.PI*2);
    ctx.fillStyle='rgba(0,0,0,.20)'; ctx.fill();
    const kick = (t.kick && B.time - t.kick < 110) ? 2.5 : 0;
    if(tim && tim.complete && tim.naturalWidth){
      const key = towerArtKey(t.type);
      if(towerMirrorOf(key)){
        ctx.save(); ctx.translate(x, y + size*0.0);
        ctx.scale(-1, 1);
        ctx.drawImage(tim, -size/2, -size*0.9 + kick, size, size);
        ctx.restore();
      } else {
        ctx.drawImage(tim, x-size/2, y-size*0.9 + kick, size, size);
      }
    } else {
      ctx.font='22px sans-serif'; ctx.textAlign='center'; ctx.fillText('🏯', x, y);
    }
    // 朝向：塔顶指向当前目标的炮口/灵环（建筑立绘是等轴图，不能整体旋转，用这个说明"面朝哪边"）
    if(t.aim!=null){
      const want = t.aim;
      if(t.aimAng==null) t.aimAng = want;
      else { let d0 = ((want - t.aimAng + Math.PI*3) % (Math.PI*2)) - Math.PI; t.aimAng += d0*0.25; }
      const ac = ELEM_COLOR[meta.element] || '#ffd76a';
      const ax = x + Math.cos(t.aimAng)*size*0.10, ay = y - size*0.46 + Math.sin(t.aimAng)*size*0.10;
      ctx.save();
      ctx.translate(ax, ay); ctx.rotate(t.aimAng);
      // 炮口/枪管：一段朝目标的短管 + 管口光点，说明"这座塔此刻瞄向哪"
      const bl = size*0.17, bwid = size*0.026;
      ctx.beginPath();
      ctx.moveTo(0, -bwid); ctx.lineTo(bl-bwid, -bwid); ctx.quadraticCurveTo(bl, -bwid, bl, 0);
      ctx.quadraticCurveTo(bl, bwid, bl-bwid, bwid); ctx.lineTo(0, bwid); ctx.closePath();
      ctx.fillStyle='rgba(62,54,44,.86)'; ctx.fill();
      ctx.strokeStyle='rgba(246,238,214,.5)'; ctx.lineWidth=1; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, bwid*1.5, 0, Math.PI*2);
      ctx.fillStyle='rgba(38,34,28,.9)'; ctx.fill();
      const gl = ctx.createRadialGradient(bl, 0, 0, bl, 0, size*0.05);
      gl.addColorStop(0, ac); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); ctx.arc(bl, 0, size*0.05, 0, Math.PI*2); ctx.fillStyle=gl; ctx.fill();
      ctx.beginPath(); ctx.arc(bl, 0, size*0.016, 0, Math.PI*2); ctx.fillStyle=ac; ctx.fill();
      ctx.restore();
    }
    if(t.slot.hitAt && B.time - t.slot.hitAt < 160){
      ctx.globalAlpha = 0.30 * (1 - (B.time-t.slot.hitAt)/160);
      ctx.fillStyle = '#ff4d3d';
      ctx.beginPath(); ctx.ellipse(x, y-size*0.42, size*0.34, size*0.42, 0, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    const lvTxt = t.level>=4 ? 'MAX' : (['','I','II','III'][t.level-1]||'');
    if(t.level<=1){ /* 1 级不挂牌，避免出现像石子的空牌 */ }
    else {
    ctx.font = 'bold 9px sans-serif'; ctx.textAlign='center';
    const bw = ctx.measureText(lvTxt).width + 10, bh = 13;
    const bx = x + size*0.315, by = y + size*0.055;
    ctx.beginPath();
    const rr = bh/2;
    ctx.moveTo(bx-bw/2+rr, by); ctx.lineTo(bx+bw/2-rr, by);
    ctx.quadraticCurveTo(bx+bw/2, by, bx+bw/2, by+rr);
    ctx.lineTo(bx+bw/2, by+bh-rr);
    ctx.quadraticCurveTo(bx+bw/2, by+bh, bx+bw/2-rr, by+bh);
    ctx.lineTo(bx-bw/2+rr, by+bh);
    ctx.quadraticCurveTo(bx-bw/2, by+bh, bx-bw/2, by+bh-rr);
    ctx.lineTo(bx-bw/2, by+rr);
    ctx.quadraticCurveTo(bx-bw/2, by, bx-bw/2+rr, by);
    ctx.closePath();
    ctx.fillStyle = t.level>=4 ? 'rgba(240,168,30,.96)' : 'rgba(248,242,228,.94)';
    ctx.fill();
    ctx.strokeStyle = t.level>=4 ? 'rgba(120,80,10,.5)' : 'rgba(150,132,104,.6)'; ctx.lineWidth=1; ctx.stroke();
    ctx.fillStyle = t.level>=4 ? '#3d2a05' : '#4a4032';
    ctx.fillText(lvTxt, bx, by+9.5);
    }
    if(t.hp < t.maxHp){
      const hw = size*0.56, hh = 4.5, hx = x-hw/2, hy = y + size*0.145;
      ctx.fillStyle='rgba(12,16,22,.62)';
      if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(hx,hy,hw,hh,2.5); ctx.fill(); }
      else ctx.fillRect(hx,hy,hw,hh);
      const pct = Math.max(0, t.hp/t.maxHp);
      ctx.fillStyle = pct>0.4 ? '#6cc46c' : '#e0704a';
      if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(hx,hy,hw*pct,hh,2.5); ctx.fill(); }
      else ctx.fillRect(hx,hy,hw*pct,hh);
    }
  });
  // 技能区域
  if(B.zones){
    B.zones.forEach(z=>{
      const _zp2 = (z.x!=null) ? {x:z.x, y:z.y} : lanePos(z.lane, z.p);
      const cx = W*_zp2.x, cy = H*_zp2.y;
      const rx = Math.max(24, W*0.55*z.r), ry = Math.max(18, H*0.42*z.r);
      const live = B.time < z.until;
      const pulse = 0.55 + 0.25*Math.sin(B.time/180);
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI*2);
      ctx.fillStyle = z.color + (live ? (0.34*pulse).toFixed(2) : '0.12') + ')';
      ctx.fill();
      ctx.strokeStyle = z.color + (live ? '0.95)' : '0.35)');
      ctx.lineWidth = 2.5; ctx.stroke();
      if(live){
        ctx.beginPath(); ctx.ellipse(cx, cy, rx*0.62, ry*0.62, 0, 0, Math.PI*2);
        ctx.strokeStyle = z.color + '0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    });
  }
  // 敌人（朝左）
  B.monsters.forEach(m=>{
    if(!m.alive) return;
    const MPd = monsterPos(m);
    const x = W*MPd.x;
    const bob = Math.sin((B.time + m.progress*600)/220) * 1.2;
    const y = H*(MPd.y + (m.yJit||0)) + bob;
    if(m.progress < -0.02) return;
    const col = ELEM_COLOR[m.def.element] || '#9aa4b2';
    const es = Math.max(1, Math.min(1.4, W/700));
    const r = (m.def.isBoss ? 19 : (m.elite ? 17 : 14)) * es;
    // 棋子底座：圆牌 + 属性色环（统一 emoji 与写实贴图的风格割裂）
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(14,20,30,.58)'; ctx.fill();
    ctx.lineWidth = m.def.isBoss ? 3 : 2;
    ctx.strokeStyle = m.def.isBoss ? '#e0483c' : (m.elite ? '#ffd76a' : col);
    ctx.stroke();
    ctx.font = ((m.elite || m.def.isBoss ? 17 : 14) * es | 0) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.def.emoji, x, y+5.5);
    // 朝向标记：沿路线切线的小箭头（转折路线上也永远指向前进方向）
    const pA = lanePos(m.lane, Math.max(0, m.progress-0.006)), pB = lanePos(m.lane, m.progress+0.006);
    let fx = (pB.x-pA.x)*W, fy = (pB.y-pA.y)*H;
    const fl = Math.hypot(fx, fy) || 1; fx/=fl; fy/=fl;
    if(m.faceDir === 1){ fx=-fx; fy=-fy; }           // 被击退时箭头翻向
    const nx = x + fx*(r+5.5), ny = y + fy*(r+5.5);
    const cw = Math.max(4.4, r*0.44);
    ctx.save(); ctx.translate(nx, ny); ctx.rotate(Math.atan2(fy, fx));
    ctx.beginPath();
    ctx.moveTo(-cw, -cw*0.95); ctx.lineTo(0, 0); ctx.lineTo(-cw, cw*0.95);
    ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.strokeStyle='rgba(40,34,28,.5)'; ctx.lineWidth=4.6; ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.95)'; ctx.lineWidth=2.3; ctx.stroke();
    ctx.restore();
    // 身后尘土：方向感 + 速度感
    if(!((m.frozenUntil||0)>B.time) && !((m.stunUntil||0)>B.time)){
      for(let d0=1; d0<=2; d0++){
        const ph = ((B.time/260 + m.progress*6 + d0*0.5) % 1);
        const gx = x - fx*(r + 5 + ph*13), gy = y - fy*(r + 5 + ph*13) + 2;
        ctx.beginPath(); ctx.arc(gx, gy, 2.2*(1-ph)+0.7, 0, Math.PI*2);
        ctx.fillStyle = `rgba(232,222,200,${(0.36*(1-ph)).toFixed(2)})`; ctx.fill();
      }
    }
    // 受击闪白
    if(B.time - (m.hitAt||-9999) < 80){
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
    }
    // 控制状态可视化（冻结 / 定身 / 着火 / 减速）
    const nowT = B.time;
    const stoned = nowT < (m.stoneUntil||0);
    const frz = nowT < (m.freezeUntil||0), stn = nowT < (m.stunUntil||0), brn = nowT < (m.burnUntil||0);
    const slw = !frz && !stn && nowT < (m.slowUntil||0) && (m.slowPct||0) >= 20;
    function badge(bx, by, txt, bg){
      ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, Math.PI*2);
      ctx.fillStyle = bg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText(txt, bx, by + 3.6);
    }
    if(stoned){
      // 石化：灰白石壳 + 金色裂纹
      ctx.save();
      ctx.beginPath();
      const _sides = 8;
      for(let i=0;i<_sides;i++){ const a = Math.PI*2/_sides*i - Math.PI/2; const px = x + Math.cos(a)*(r+1.5), py = y + Math.sin(a)*(r+1.5); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }
      ctx.closePath();
      ctx.fillStyle = 'rgba(206,198,182,.82)'; ctx.fill();
      ctx.strokeStyle = 'rgba(120,110,96,.95)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(217,154,38,.9)'; ctx.lineWidth = 1.6;
      for(let i=0;i<3;i++){
        const a0 = Math.PI*2/3*i + 0.4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a0)*(r*0.2), y + Math.sin(a0)*(r*0.2));
        ctx.lineTo(x + Math.cos(a0)*(r+1), y + Math.sin(a0)*(r+1));
        ctx.stroke();
      }
      ctx.restore();
      badge(x + r*0.78, y - r*0.78, '石', '#b08a3c');
    } else if(frz){
      // 冰壳：六边冰晶罩住棋子
      ctx.save();
      ctx.beginPath();
      for(let i=0;i<6;i++){ const a = Math.PI/3*i - Math.PI/2; const px = x + Math.cos(a)*(r+1), py = y + Math.sin(a)*(r+1); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }
      ctx.closePath();
      ctx.fillStyle = 'rgba(200,238,255,.22)'; ctx.fill();
      ctx.strokeStyle = '#e8f7ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6;
      for(let i=0;i<3;i++){
        const a0 = Math.PI/3*i*2 - Math.PI/2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a0)*(r*0.35), y + Math.sin(a0)*(r*0.35));
        ctx.lineTo(x + Math.cos(a0)*(r+1), y + Math.sin(a0)*(r+1));
        ctx.stroke();
      }
      ctx.restore();
      badge(x + r*0.78, y - r*0.78, '❄', '#4aa8e8');
    } else if(stn){
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r+4, 0, Math.PI*2);
      ctx.setLineDash([4,4]); ctx.lineDashOffset = -(nowT/70)%8;
      ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.4; ctx.globalAlpha = .95; ctx.stroke(); ctx.restore();
      badge(x + r*0.78, y - r*0.78, '⚡', '#e8a91c');
    } else if(slw){
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r+3, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(122,196,255,.75)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
      badge(x + r*0.78, y - r*0.78, '🐢', '#5b93c9');
    }
    if(brn){
      const ph = (nowT/130)%1;
      ctx.globalAlpha = 0.9*(1-ph);
      ctx.beginPath(); ctx.arc(x + r*0.45, y + r*0.3 - 16*ph, 3.4, 0, Math.PI*2);
      ctx.fillStyle = '#ff8a3d'; ctx.fill(); ctx.globalAlpha = 1;
      badge(x - r*0.82, y - r*0.82, '🔥', '#e2653a');
    }
    // 血条（+ 技能盾合并成一条：青色段紧接血量之后，少一行就少一团乱）
    const hasBar = (m.hp < m.maxHp - 0.5) || m.elite || m.def.isBoss || (m.affixes && m.affixes.length);
    const bw2 = r*1.9, bx2 = x - r*0.95, by2 = y - r - 7 - (m.lblOff||0);
    if(hasBar){
      const hpPct = Math.max(0, Math.min(1, m.hp/m.maxHp));
      const shPct = m.shieldMax>0 ? Math.max(0, Math.min(1-hpPct, m.shield/m.maxHp)) : 0;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(bx2-1, by2-1, bw2+2, 5);
      ctx.fillStyle = '#e9e3d6'; ctx.fillRect(bx2, by2, bw2, 3);
      ctx.fillStyle = m.def.isBoss ? '#e0483c' : (m.elite?'#f0a81e':'#43b06a');
      ctx.fillRect(bx2, by2, bw2*hpPct, 3);
      if(shPct > 0.002){
        const hit = (m.shieldHitAt && B.time - m.shieldHitAt < 200);
        ctx.fillStyle = hit ? '#bfe8ff' : '#5aa9e6';
        ctx.fillRect(bx2 + bw2*hpPct, by2, bw2*shPct, 3);
        ctx.fillStyle = 'rgba(90,169,230,.9)';
        ctx.fillRect(bx2 + bw2*(hpPct+shPct) - 1, by2-1, 1.4, 5);
      }
    }
    // 特性图标：血条右侧一排小徽记
    const afs = (m.affixes||[]).slice(0,3);
    if(afs.length){
      ctx.font='bold 8px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
      afs.forEach((k,i)=>{
        const a = AFFIX[k]; if(!a) return;
        const cx0 = bx2 + bw2 + 6.5 + i*11, cy0 = by2 + 1.3;
        ctx.beginPath(); ctx.arc(cx0, cy0, 4.6, 0, Math.PI*2);
        ctx.fillStyle = 'rgba(10,14,20,.78)'; ctx.fill();
        ctx.strokeStyle = a.color; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = a.color; ctx.fillText(a.mark||'?', cx0, cy0+0.4);
      });
      ctx.textAlign='left'; ctx.textBaseline='alphabetic';
    }
    // 复生闪光
    if(m.reviveAt && B.time - m.reviveAt < 420){
      ctx.save(); ctx.globalAlpha = 0.55*(1-(B.time-m.reviveAt)/420);
      ctx.fillStyle='#cfc8ba'; ctx.beginPath(); ctx.arc(x, y, r*1.9, 0, Math.PI*2); ctx.fill(); ctx.restore();
    }
  });
  // 开火特效（箭矢 / 抛物线炮弹 / 刀光）
  if(B.fx && B.fx.length){
    B.fx = B.fx.filter(f=>{
      const k = Math.min(1, (B.time - f.t0)/f.dur);
      if(k>=1) return false;
      const x0 = W*f.x0, y0 = H*f.y0, x1 = W*f.x1, y1 = H*f.y1;
      const x = x0 + (x1-x0)*k;
      let y = y0 + (y1-y0)*k;
      if(f.kind==='shell') y -= Math.sin(Math.PI*k) * H*0.07;
      if(f.kind==='bolt'){
        ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.moveTo(x0+(x1-x0)*Math.max(0,k-0.22), y0+(y1-y0)*Math.max(0,k-0.22));
        ctx.lineTo(x, y); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI*2); ctx.fillStyle = f.color; ctx.fill();
        ctx.globalAlpha = 1;
      } else if(f.kind==='shell'){
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI*2);
        ctx.fillStyle = '#ffd27a'; ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,20,.5)'; ctx.lineWidth = 1; ctx.stroke();
      } else if(f.kind==='slash'){
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x1, y1, 14, -0.9, 0.9); ctx.stroke();
      } else if(f.kind==='rune'){
        ctx.strokeStyle = f.color; ctx.globalAlpha = 0.7*(1-k);
        ctx.beginPath(); ctx.ellipse(x1, y1, 18+26*k, 12+18*k, 0, 0, Math.PI*2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      return true;
    });
  }
  // 技能风暴：车道波纹 + 落雨/飘落粒子（不再整屏压色块）
  if(B.storms && B.storms.length){
    B.storms.forEach(st=>{
      if(B.time >= st.until) return;
      ROUTE_GEOM.forEach((g, ln)=>{
        ctx.beginPath();
        const steps = 46;
        for(let i=0;i<=steps;i++){
          const pp = lanePos(ln, i/steps);
          const off = Math.sin(i*0.9 + B.time/220 + ln)*5;
          const px = W*pp.x, yy = H*pp.y + off;
          if(i) ctx.lineTo(px, yy); else ctx.moveTo(px, yy);
        }
        ctx.strokeStyle = st.color + '0.34)'; ctx.lineWidth = 2; ctx.stroke();
      });
      ctx.strokeStyle = st.color + '0.45)'; ctx.lineWidth = 1.4;
      for(let i=0;i<24;i++){
        const px = ((i*137 + ((B.time/9)|0)*23) % 1000)/1000*W;
        const py = H*0.20 + ((i*211 + ((B.time/7)|0)*37) % 700)/1000*H*0.62;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px-3, py+11); ctx.stroke();
      }
    });
  }
  // 技能冲击波（UR/SSR 专属）
  if(B.ripples && B.ripples.length){
    B.ripples = B.ripples.filter(rp=>{
      const k = (B.time - rp.t0)/rp.dur; if(k<0) return true; if(k>1) return false;
      rp.ys.forEach(y=>{
        ctx.globalAlpha = Math.pow(1-k,1.4)*0.8;
        ctx.strokeStyle = rp.color; ctx.lineWidth = Math.max(1, 5*(1-k)*(rp.hot||1));
        ctx.beginPath(); ctx.ellipse(W*0.58, H*y*0.98, W*(0.05+1.02*k), H*(0.008+0.09*k), 0, 0, Math.PI*2); ctx.stroke();
        ctx.globalAlpha = Math.pow(1-k,2.2)*0.5;
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(.6,2*(1-k));
        ctx.beginPath(); ctx.ellipse(W*0.58, H*y*0.98, W*(0.05+1.02*k), H*(0.008+0.09*k), 0, 0, Math.PI*2); ctx.stroke();
      });
      ctx.globalAlpha = 1; return true;
    });
  }
  // 技能脉冲环（命中/控制/修复的直观反馈）
  if(B.pulses && B.pulses.length){
    B.pulses = B.pulses.filter(pl=>{
      pl.life -= 0.05; if(pl.life<=0) return false;
      const r0 = (1-pl.life)*pl.size*2.6 + pl.size*0.3;
      ctx.globalAlpha = pl.life*0.85;
      ctx.strokeStyle = pl.color; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(W*pl.x, H*pl.y, W*r0, 0, Math.PI*2); ctx.stroke();
      ctx.globalAlpha = 1; return true;
    });
  }
  // 火花
  if(B.sparks && B.sparks.length){
    B.sparks = B.sparks.filter(s=>{
      s.life -= 0.06; if(s.life<=0) return false;
      s.x += s.vx*0.06; s.y += s.vy*0.06; s.vy += 0.0016;
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(W*s.x, H*s.y, 2*s.life+0.6, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha = 1;
      return true;
    });
  }
  // 来袭横幅
  if(B.banner && B.banner.life>0){
    B.banner.life -= 0.012;
    const a = Math.min(1, B.banner.life*1.6);
    ctx.globalAlpha = a;
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    const txt = B.banner.text;
    const tw = ctx.measureText(txt).width + 26;
    ctx.fillStyle = 'rgba(14,20,30,.76)';
    ctx.beginPath();
    const bx0 = W/2-tw/2, by0 = H*0.035;
    ctx.moveTo(bx0+9, by0); ctx.lineTo(bx0+tw-9, by0);
    ctx.quadraticCurveTo(bx0+tw, by0, bx0+tw, by0+9);
    ctx.lineTo(bx0+tw, by0+27); ctx.quadraticCurveTo(bx0+tw, by0+36, bx0+tw-9, by0+36);
    ctx.lineTo(bx0+9, by0+36); ctx.quadraticCurveTo(bx0, by0+36, bx0, by0+27);
    ctx.lineTo(bx0, by0+9); ctx.quadraticCurveTo(bx0, by0, bx0+9, by0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(txt, W/2, by0+24);
    ctx.globalAlpha = 1;
  }
  // 飘字
  B.floats = B.floats.filter(f=>(f.life-=0.02)>0);
  B.floats.forEach(f=>{
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color||'#333';
    ctx.font = (f.big?'20px':(f.small?'11px':'13px'))+' sans-serif';
    ctx.textAlign='center';
    ctx.fillText(f.text, W*(f.absX!=null ? f.absX : (0.2+(f.x||0)*0.6)), H*((f.absY!=null?f.absY:(f.y||0.3)) - (1.6-f.life)*0.05));
    ctx.globalAlpha = 1;
  });
  // 技能闪光
  if(B.flash>0){ ctx.fillStyle = `rgba(255,255,255,${B.flash})`; ctx.fillRect(0,0,W,H); B.flash -= 0.03; }
}

/* ---------- 结算 ---------- */
function endBattle(win){
  if(B && B.rogue){ rogueEndBattle(win); return; }
  B.running = false;
  stopBattle();
  addExp(D, B.expGain + (win?30:10));
  statAdd('battle',1);
  try{ if(typeof cloudReady==='function' && cloudReady() && cloudCfg().auto) cloudSync(true); }catch(e){}
  // 局内金币只用于本局造塔，不结算到局外；局外统一用点券
  const _mapId = B.map ? B.map.id : 'desert';
  const isHard = !!B.hard;
  const isEndless = !!B.endless;
  const hardFirst = isHard && !(D.hardCleared && D.hardCleared[_mapId]);
  const firstClear = win && !isEndless && B.layer >= (D.highestLayer || 1);   // 本层第一次打通
  // 抽卡资源限制：首通给全额，重复刷同一层只给 25%（防空刷点券换抽卡券）
  const baseGem = 12 + Math.min(48, B.layer*6);
  let gemReward, gemNote;
  if(isEndless){
    const eBase = 16 + 4*Math.min(25, Math.floor((B.layer-MAPS.length-1)/5));
    gemReward = win ? eBase : 4;
    gemNote = win ? `边境之外 第 ${B.layer} 层` : '无尽层失败，只给安慰奖';
  }
  else if(!win){ gemReward = 3; gemNote = '失败安慰奖'; }
  else if(firstClear){ gemReward = baseGem + (hardFirst ? 80 : 0); gemNote = isHard ? '首通全额 + 高难首通奖励 80' : '本层首通全额'; }
  else { gemReward = Math.max(2, Math.round(baseGem * 0.25)); gemNote = '重复刷本，只给 25%'; }
  D.gems += gemReward;
  // 抽卡券只从「首次推进」和「高难首通」产出：每层首通 1 瓶啤酒，高难首通再 +1 瓶
  let beerGain = 0;
  if(win && firstClear && !isHard && !isEndless) beerGain = 1;
  if(win && hardFirst) beerGain += 1;
  if(beerGain && isAdultMode()){ matAdd('beer', beerGain); }   // 未成年抽卡用点券，不再产啤酒
  let minorGrant = null;   // 未成年模式：首通一层随机赠 SR/R 英雄卡
  let dropTxt = '';
  if(win && isEndless){
    D.endlessBest = Math.max(D.endlessBest||0, B.layer);
    D.endlessLv = Math.max(D.endlessLv||51, B.layer+1);
    renderRes();
  }
  if(win && !isEndless){
    D.highestLayer = Math.max(D.highestLayer, B.layer+1);
    // 未成年模式：每打通一层（首通）随机赠一张 SR/R 英雄卡，SR:R = 1:4，重复转碎片
    if(isMinorMode() && !isHard && firstClear){
      const srPool=HEROES.filter(h=>h.star===4), rPool=HEROES.filter(h=>h.star===3);
      const isSR=Math.random()<0.2;
      const pool=(isSR?srPool:rPool).filter(Boolean);
      if(pool.length){ const h=pool[Math.floor(Math.random()*pool.length)]; minorGrant=grantHero(D,h.id); }
    }
    // 收藏埋点：区域通关计数 + 高难标记
    try{
      D.codexMap = D.codexMap || {};
      const cm = D.codexMap[_mapId] || {n:0, hard:0};
      cm.n = (cm.n||0) + 1;
      if(isHard) cm.hard = 1;
      D.codexMap[_mapId] = cm;
    }catch(e){}
    if(Math.random() < 0.55){
      const roll = Math.random();
      const rarity = roll < 0.05 ? '传说' : roll < 0.18 ? '珍贵' : roll < 0.45 ? '稀有' : '普通';
      const pool = TREASURES.filter(t=>t.rarity===rarity);
      const t = pool[Math.floor(Math.random()*pool.length)];
      D.treasures = D.treasures || {};
      D.treasures[t.id] = (D.treasures[t.id]||0) + 1;
      dropTxt = `<p>拾得宝物：<b>${t.name}</b>（${t.rarity}）×1</p>`;
    }
    D.tutorialDone = true;
    if(isHard){ D.hardCleared = D.hardCleared || {}; D.hardCleared[_mapId] = 1; }
    if(!isHard && !(D.hardCleared && D.hardCleared[_mapId])) D.hardUnlocked = _mapId;
    (B.team||[]).forEach(t=>{ if(t && t.id) heroUseAdd(t.id); });
    const cryN = win ? (1 + Math.floor(B.layer/8)) : 0;
    const cryKeys = ['cryE','cryR','cryM'];
    const gotCry = {};
    if(cryN>0){ const k = cryKeys[Math.floor(Math.random()*3)]; gotCry[k] = cryN; matAdd(k, cryN); }
    const scrollN2 = 1 + Math.floor(B.layer/8);
    const rw = {scroll:scrollN2};
    Object.keys(rw).forEach(k=>matAdd(k,rw[k]));
    dropTxt += `<p>材料收获：${Object.keys(rw).filter(k=>rw[k]>0).map(k=>ITEM_BY_KEY[k].name+'×'+rw[k]).join('、')}${Object.keys(gotCry).map(k=>' · '+CRY_NAME[k]+'×'+gotCry[k]).join('')}</p>`;
    renderRes();
  }
  writeSaveData(currentSaveId(), D);
  modal(`<h2>${win?'守城成功':'城墙失守'}</h2>
  <div class="card mt8 small">
    <p>击杀敌人：${B.kills}</p><p>答对 ${B.correct} 题 / 答错 ${B.wrong} 题 · 最高连对 ×${B.bestCombo||0}</p>
    <p>催战次数：${B.rushed||0}${B.towerLost?` · 被攻陷塔 ${B.towerLost}`:''}</p>
    <p>本局造塔金币：${B.goldGain}（局内用，不带走）</p><p>获得 ${itemIc('02','💎')}点券：+${gemReward} <span style="color:#8b8069">（${gemNote}）</span> · 经验：${B.expGain + (win?30:10)}</p>
    ${beerGain && isAdultMode()?`<p>抽卡券：${itemIc('09','🍺')}<b>啤酒 ×${beerGain}</b>（首通奖励）</p>`:''}
    ${minorGrant?`<p>🎁 通关赠卡：<b>${minorGrant.text}</b></p>`:''}
    ${win && !firstClear?`<p class="small" style="color:#8b8069">重复刷同一层不再产抽卡券；点券也只有 25%。想攒券就往后推新层、打高难、做题</p>`:''}
    ${isEndless?`<p>🌌 边境之外 · 第 ${B.layer} 层 ${win?'通关':'失守'} · 历史最深 ${D.endlessBest||Math.max(0,(D.endlessLv||51)-1)} 层</p>
      <p class="small" style="color:#8b8069">本层词缀：${B.endlessAffix?B.endlessAffix.nm+' · '+B.endlessAffix.ds:''}（每 10 层换一档，同时敌人血量/速度继续爬）</p>`:''}
    ${win && !isEndless?`<p>推进至第 ${Math.min(D.highestLayer, MAPS.length)} / ${MAPS.length} 层</p>`:''}
    ${win && !isEndless && B.layer>=MAPS.length?`<p style="color:#c07a1e"><b>🎉 全部 ${MAPS.length} 层通关</b>：后面还能重复推层刷材料、打各关高难，图鉴里能补收没打过的区域。</p>`:''}
    ${isHard?`<p style="color:#ff9c5a"><b>⚔ 高难模式通关</b> · ${B.hardRule?B.hardRule.text:''}</p><p>高难首通奖励：点券 +80 · <b>自选英雄碎片 ×1</b></p>`:''}
    ${dropTxt}
  </div>
  ${B.wrong>0?`<p class="small" style="color:#c9483c">📕 本局 ${B.wrong} 道错题已收进「错题整理」，去听讲解能换养成素材</p>`:''}
  ${win && isHard ? `<button class="btn orange mt12" style="width:100%" id="pickShard">🎁 领取自选英雄碎片 ×1</button>`:''}
  ${win && !isEndless && B.layer < MAPS.length ? `<button class="btn orange mt12" style="width:100%" id="nextStage">▶ 进入下一关 · 第 ${B.layer+1} 层</button>`:''}
  ${win && !isEndless && B.layer >= MAPS.length ? `<button class="btn orange mt12" style="width:100%" id="toEndless">🌌 进入边境之外 · 第 ${MAPS.length+1} 层起（无尽挑战）</button>`:''}
  ${win && !isHard && !(D.hardCleared && D.hardCleared[_mapId]) ? `<button class="btn secondary mt8" style="width:100%" id="challengeHard">⚔ 可选：挑战本关高难模式（敌人更强 · 关卡受限 · 点券 +80 · 自选英雄碎片 ×1）</button>`:''}
  ${win && !isHard && !isEndless && (D.hardCleared && D.hardCleared[_mapId]) ? `<p class="small mt8" style="color:#7fb6e8">✔ 本关高难模式已通关</p>`:''}
  ${win && isEndless ? `<button class="btn orange mt12" style="width:100%" id="endlessNext">🌌 继续下一层 · 第 ${B.layer+1} 层${((B.layer+1-MAPS.length-1)%10===0)?`（新词缀：${ENDLESS_AFFIX[Math.floor((B.layer+1-MAPS.length-1)/10)%ENDLESS_AFFIX.length].nm}）`:''}</button>`:''}
  <div class="row mt16">
    ${B.wrong>0?`<button class="btn secondary" style="flex:1" id="goWrong">📕 错题整理</button>`:''}
    <button class="btn secondary" style="flex:1" id="againBattle">再来一局</button><button class="btn" style="flex:1" id="backHome">回首页</button>
  </div>`);
  const gw = document.getElementById('goWrong');
  if(gw) gw.onclick = ()=>{ closeModal(); WRONG_TAB='todo'; go('wrong'); };
  const ns = document.getElementById('nextStage');
  if(ns) ns.onclick = ()=>{ closeModal(); D.curMap=''; try{ writeSaveData(currentSaveId(), D); }catch(e){} startBattle(null, false, false); };
  const te = document.getElementById('toEndless');
  if(te) te.onclick = ()=>{ closeModal(); startBattle(null, false, true); };
  const ck = document.getElementById('challengeHard');
  if(ck) ck.onclick = ()=>{ closeModal(); startBattle(_mapId, true); };
  const pks = document.getElementById('pickShard');
  if(pks) pks.onclick = ()=>{ pickShardForHard(); };
  const en = document.getElementById('endlessNext');
  if(en) en.onclick = ()=>{ closeModal(); startBattle(null, false, true); };
  document.getElementById('againBattle').onclick = ()=>{ closeModal(); startBattle(isEndless?null:_mapId, isHard, isEndless); };
  document.getElementById('backHome').onclick = ()=>{ closeModal(); go('home'); };
}

function shardPickLater(){
  try{
    D.shardTickets = (D.shardTickets||0) + 1;
    writeSaveData(currentSaveId(), D);
  }catch(e){}
  closeModal();
  try{ renderRes(); }catch(e){}
  toast('已存入背包，随时可以选');
}
window.shardPickLater = shardPickLater;

function pickShardForHard(fromBag){
  if(typeof D==='undefined' || !D) return;
  const owned = HEROES.filter(h=>D.heroes && D.heroes[h.id]);
  const list = (owned.length?owned:HEROES);
  const renderPick = ()=>{
    modal(`<h2>自选英雄碎片</h2><p class="small mt8">选一位英雄，获得碎片 ×1（技能升级只吃碎片）</p>
    <div class="hgrid mt12">${list.map(h=>`<div class="hcard" data-pick="${h.id}">
      <img src="${heroThumbSrc(h)}" alt="${h.name}"><div class="hinfo"><div class="hname">${h.name}</div>
      <div class="hrar"><span class="tag">${RARITY_OF(h)}</span> <span class="hlv">碎片 ${shardOf(h.id)}</span></div></div></div>`).join('')}</div>
    <button class="btn ghost mt12" style="width:100%" onclick="shardPickLater()">稍后再说（存进背包）</button>`);
    document.querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{
      const id = el.dataset.pick, h = HERO_MAP[id];
      if(!h) return;
      modal(`<h2>确认选择</h2>
        <p class="small mt8">确定把这张自选碎片给 <b>「${h.name}」</b> 吗？</p>
        <p class="small" style="color:#c2571f">碎片发出去就不能改了</p>
        <div class="row mt12"><button class="btn secondary" style="flex:1" id="pkNo">返回重选</button><button class="btn orange" style="flex:1" id="pkYes">确定</button></div>`);
      document.getElementById('pkNo').onclick = ()=>renderPick();
      document.getElementById('pkYes').onclick = ()=>{
        const n = shardAdd(id, 1);
        if(fromBag) D.shardTickets = Math.max(0, (D.shardTickets||0) - 1);
        writeSaveData(currentSaveId(), D);
        try{ renderRes(); }catch(e){}
        toast(`获得 ${h.name} 碎片 ×1（现有 ${n}）`);
        closeModal();
      };
    });
  };
  renderPick();
}

/* ================= 娱乐模式：🎲 乱斗（模拟抽卡 · 临时英雄 · 不入库） ================= */
var ROGUE = {
  MAX_LAYER: 40, TEAM_MAX: 3, SLOT_CAP: 8, RES_MAX: 5,
  active: false, layer: 1, team: [], res: {}, drawn: 0, started: 0, bag: [], curMap: '',
  buffs: {}, luck: 0,
};
/* 局内增益（每过一层三选一，可叠加） */
const RG_BUFFS = [
  {id:'atk',    nm:'机关淬火', ch:'攻', c:'#F06A3A', ds:'所有塔伤害 +12%'},
  {id:'rng',    nm:'视野开拓', ch:'程', c:'#3E7CB1', ds:'所有塔射程 +8%'},
  {id:'hp',     nm:'工事加固', ch:'血', c:'#8A6D3B', ds:'塔的血量 +20%'},
  {id:'gold',   nm:'金币调拨', ch:'金', c:'#C99A2E', ds:'每层开局金币 +60'},
  {id:'kill',   nm:'战场缴获', ch:'赏', c:'#C99A2E', ds:'击杀金币 +25%'},
  {id:'mana',   nm:'能量储备', ch:'能', c:'#8B5CF6', ds:'开局能量 +30'},
  {id:'volley', nm:'齐射强化', ch:'射', c:'#3E7CB1', ds:'答对齐射伤害 +25%'},
  {id:'fire',   nm:'士气高涨', ch:'火', c:'#E2553A', ds:'答对火力时长 +25%'},
  {id:'heart',  nm:'城墙加固', ch:'墙', c:'#5FA866', ds:'城墙 +1 心（最多 +2）', max:2},
  {id:'build',  nm:'廉价工事', ch:'造', c:'#6B7B8C', ds:'造塔费用 -12%（最多 -36%）', max:3},
  {id:'luck',   nm:'欧气附体', ch:'运', c:'#5FA866', ds:'下一次抽卡必出 4★ 以上（一次性）'},
  {id:'res',    nm:'共鸣回响', ch:'鸣', c:'#8B5CF6', ds:'随机一位在队英雄共鸣 +1（一次性）'},
];
function rgBuffCount(id){ return (ROGUE.buffs && ROGUE.buffs[id]) || 0; }
function rgBuffById(id){ return RG_BUFFS.find(b=>b.id===id); }
function rgBuffMax(b){ return b.max || 99; }
function rgBuffPick3(){
  const pool = RG_BUFFS.filter(b=>rgBuffCount(b.id) < rgBuffMax(b));
  const out = [];
  while(out.length < 3 && pool.length){
    const i = Math.floor(Math.random()*pool.length);
    out.push(pool.splice(i,1)[0]);
  }
  return out;
}
function rgBuffApplyInstant(b){
  if(b.id==='luck') ROGUE.luck = 1;
  if(b.id==='res' && ROGUE.team.length){
    const id = ROGUE.team[Math.floor(Math.random()*ROGUE.team.length)];
    ROGUE.res[id] = Math.min(ROGUE.RES_MAX, (ROGUE.res[id]||0) + 1);
    return `${(HERO_MAP[id]||{}).name||id} 共鸣 → ${ROGUE.res[id]} 层`;
  }
  return '';
}
function rgBuffListHtml(){
  const keys = RG_BUFFS.filter(b=>rgBuffCount(b.id)>0);
  if(!keys.length) return `<div class="small" style="color:#8b8069">还没有增益，每过一层都能三选一</div>`;
  return `<div class="rg-quick">${keys.map(b=>`<span><b>${b.ch}</b> ${b.nm}${rgBuffCount(b.id)>1?' ×'+rgBuffCount(b.id):''}</span>`).join('')}</div>`;
}
function rogueOn(){ return !!(typeof ROGUE!=='undefined' && ROGUE && ROGUE.active); }
function rogueSkillBonus(id){ return rogueOn() ? (ROGUE.res[id]||0) : 0; }
function rogueReset(){
  ROGUE.active = true; ROGUE.layer = 1; ROGUE.team = []; ROGUE.res = {};
  ROGUE.drawn = 0; ROGUE.started = 0; ROGUE.curMap = '';
  ROGUE.buffs = {}; ROGUE.luck = 0;
  ROGUE.bag = MAPS.map(m=>m.id);
  for(let i=ROGUE.bag.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [ROGUE.bag[i],ROGUE.bag[j]]=[ROGUE.bag[j],ROGUE.bag[i]]; }
}
function rogueNextMap(){
  // 地图纯随机：每层独立抽，允许重复
  const list = (typeof MAPS!=='undefined' && MAPS.length) ? MAPS : [];
  if(!list.length) return '';
  return list[Math.floor(Math.random()*list.length)].id;
}
function rogueHeroObj(id){
  const h = HERO_MAP[id]; if(!h) return null;
  const res = ROGUE.res[id]||0;
  return Object.assign({}, h, {baseAtk: Math.round((h.baseAtk||0)*Math.pow(1.12, res)), __rogue:true});
}
function rogueTeamObjs(){ return ROGUE.team.map(rogueHeroObj).filter(Boolean); }
function rogueRollId(){
  if(ROGUE.luck){   // 欧气：下一次抽卡必出 4★ 以上
    ROGUE.luck = 0;
    const pool = HEROES.filter(h=>h.star>=4);
    if(pool.length) return pool[Math.floor(Math.random()*pool.length)].id;
  }
  const r = Math.random();
  const star = r < 0.15 ? 5 : (r < 0.50 ? 4 : 3);
  let pool = HEROES.filter(h=>h.star===star);
  if(!pool.length) pool = HEROES.filter(h=>h.star===3);
  if(!pool.length) pool = HEROES.slice();
  return pool[Math.floor(Math.random()*pool.length)].id;
}
function rogueCard(h, note, extraCls){
  return `<div class="rg-card ${h.limited?'ur':''} ${extraCls||''}">
    <img src="${heroThumbSrc(h)}" alt="${h.name}">
    <div class="rg-card-mask">
      <div class="rg-name">${h.name}</div>
      <div class="rg-rar">${RARITY_OF(h)}</div>
      <div class="rg-note">${note||'临时 · 仅本局'}</div>
    </div>
  </div>`;
}
function rogueTeamRow(){
  if(!ROGUE.team.length) return `<div class="small center mt8" style="color:#8b8069">还没有临时英雄</div>`;
  return `<div class="rg-team-row">${ROGUE.team.map(id=>{
    const h = HERO_MAP[id]; if(!h) return '';
    return `<div class="rg-mini"><img src="${heroThumbSrc(h)}" alt="${h.name}">
      <div class="rgn">${h.name}</div><div class="rgs">共鸣 ${ROGUE.res[id]||0}</div></div>`;
  }).join('')}</div>`;
}

/* ================= 娱乐中心 · 英雄对战（3v3 简化版，参考七圣召唤） ================= */
const DUEL_HP = 14, DUEL_AP = 6, DUEL_AP_AI = 5, DUEL_AP_MAX = 10;
const DUEL_ELEM = {
  reason:{ icon:'🧠', label:'理性', beat:'emotion' },
  emotion:{ icon:'❤️', label:'情感', beat:'memory' },
  memory:{ icon:'🕳️', label:'记忆', beat:'reason' }
};
let FUN_TAB = 'pick';
let DUE = null;
let DUEL_PICK = [];
let DUEL_BUSY = false;
let DUE_Q = null;            // 本回合待答的题
let DUE_QF = '';             // 答题反馈

function duelStat(h){
  const st = h.star || 3;
  return { hp: DUEL_HP, atk: 2 + (st>=5?2:st>=4?1:0), sk: 4 + (st>=5?2:st>=4?1:0) };
}
function duelMake(id){
  const h = HERO_MAP[id]; if(!h) return null;
  const st = duelStat(h);
  return { id:h.id, name:h.name, elem:h.element||'reason', star:h.star||3,
           hp:st.hp, maxHp:st.hp, atk:st.atk, sk:st.sk, cd:0 };
}
function duelIcon(h){ return elemIco(h.elem,'ets'); }
function duelBeats(a,b){ return (DUEL_ELEM[a.elem]||{}).beat === b.elem; }
function duelArt(id){
  const h = HERO_MAP[id]; if(!h) return '';
  return heroArtSrc(h) || heroThumbSrc(h) || '';
}
function duelLog(t){
  if(!DUE) return;
  DUE.log.push(t);
  if(DUE.log.length > 4) DUE.log.shift();
}

/* ---------- 选人 ---------- */
function duelPickBody(){
  const own = (D.heroes||[]).filter(id=>HERO_MAP[id]);
  const pool = own.length >= 3 ? own : ['detective','archer','alchemist'];
  const picked = DUEL_PICK.filter(id=>pool.includes(id));
  DUEL_PICK = picked;
  const enough = picked.length === 3;
  const card = id => {
    const h = HERO_MAP[id];
    const on = picked.includes(id);
    return `<button class="duel-pick-card ${on?'on':''}" data-pick="${id}">
      <img src="${heroThumbSrc(h)}" alt="${h.name}">
      <div class="dpc-n">${on?(picked.indexOf(id)+1)+'. ':''}${h.name}</div>
      <div class="dpc-e">${duelIcon(h)} ${RARITY_OF(h)}</div>
    </button>`;
  };
  return `<div class="duel-wrap">
  <div class="card">
    <div style="font-weight:900;font-size:16px">🃏 英雄对战 · 3 对 3</div>
    <div class="small mt8" style="line-height:1.75">带 <b>3 名英雄</b>上场，一个个打；<b>🧠理性 克 ❤️情感 克 🕳️记忆 克 🧠理性</b>，克制关系伤害 +2。每个英雄 14 点血，血打完换下一个，谁先打光对方 3 个谁赢。</div>
    <div class="small mt8" style="color:#8b8069">纯娱乐：不耗体力，不产点券/材料，只记胜负场次。</div>
  </div>
  <div class="card mt8">
    <div class="row" style="justify-content:space-between;align-items:center">
      <div style="font-weight:800;font-size:14px">选 3 个英雄出场</div>
      <div class="small" style="color:#8b8069">已选 ${picked.length}/3</div>
    </div>
    <div class="duel-pick-grid mt8">${pool.map(card).join('')}</div>
  </div>
  <button class="btn orange mt8 ${enough?'':'dimm'}" style="width:100%" id="duelStart" ${enough?'':'disabled'}>${enough?'开始对战':'再选 '+(3-picked.length)+' 个'}</button>
  <button class="btn secondary mt8" style="width:100%" id="funBack">← 返回娱乐中心</button>
  </div>`;
}

/* ---------- 开局 ---------- */
function duelStart(){
  const me = DUEL_PICK.slice(0,3).map(duelMake).filter(Boolean);
  if(me.length<3){ toast('先选满 3 个英雄'); return; }
  const used = {}; me.forEach(h=>used[h.id]=1);
  // 对手按你的强度配：星级差不超过 1，避免新手 R 队撞上 SSR
  const myAvg = me.reduce((n,h)=>n+(h.star||3),0)/3;
  let pool = HEROES.filter(h=>!used[h.id] && Math.abs((h.star||3)-myAvg)<=1);
  if(pool.length<3) pool = HEROES.filter(h=>!used[h.id] && Math.abs((h.star||3)-myAvg)<=2);
  if(pool.length<3) pool = HEROES.filter(h=>!used[h.id]);
  const foe = [];
  while(foe.length<3 && pool.length){
    const i = Math.floor(Math.random()*pool.length);
    const fh = duelMake(pool.splice(i,1)[0].id);
    if(fh){ fh.hp = fh.maxHp = 12; foe.push(fh); }
  }
  DUE = { me, foe, mi:0, fi:0, ap:DUEL_AP, turn:'me', over:0, round:1, log:[], fap:DUEL_AP_AI, us:[], fx:null };
  duelLog('对战开始！你的「'+me[0].name+'」对上了「'+foe[0].name+'」');
  duelQuiz();
  renderModes();
  setTimeout(()=>{ try{ const w=document.querySelector('.duel-wrap'); if(w) w.scrollIntoView({block:'start',behavior:'smooth'}); }catch(e){} }, 80);
}

/* ---------- 伤害 ---------- */
function duelHit(from, to, base){
  let dmg = base;
  let tag = '';
  if(duelBeats(from,to)){ dmg += 2; tag = '（克制 +2）'; }
  to.hp = Math.max(0, to.hp - dmg);
  if(DUE) DUE.fx = { side:(DUE.me && DUE.me.indexOf(to)>=0)?'me':'foe', dmg:dmg, crit:!!tag, ts:Date.now() };
  duelLog(`${from.name} → ${to.name} 造成 ${dmg} 点${tag}`);
  return to.hp <= 0;
}
function duelCheckDown(side){
  const arr = side==='me' ? DUE.me : DUE.foe;
  const idx = side==='me' ? DUE.mi : DUE.fi;
  if(arr[idx].hp > 0) return false;
  duelLog(`${arr[idx].name} 倒下了`);
  const alive = arr.findIndex(h=>h.hp>0);
  if(alive < 0){
    DUE.over = side==='me' ? 2 : 1;
    if(DUE.over===1){ D.duelWin = (D.duelWin||0)+1; }
    else { D.duelLose = (D.duelLose||0)+1; }
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    duelLog(DUE.over===1 ? '你赢了！' : '你输了，再来一局');
    return true;
  }
  if(side==='me') DUE.mi = alive; else DUE.fi = alive;
  return true;
}

/* ---------- 玩家行动 ---------- */
function duelAct(kind, arg){
  if(!DUE || DUE.over || DUE.turn!=='me' || DUEL_BUSY) return;
  if(DUE_Q){ toast('先把题答了'); return; }
  const me = DUE.me[DUE.mi], foe = DUE.foe[DUE.fi];
  if(kind==='atk'){
    if(DUE.ap < 1){ toast('行动点不够了，结束回合'); return; }
    DUE.ap -= 1;
    duelHit(me, foe, me.atk);
    duelCheckDown('foe');
  } else if(kind==='sk'){
    if(DUE.ap < 3){ toast('战技要 3 点行动点'); return; }
    if(me.cd > 0){ toast('战技还在冷却（还要 '+me.cd+' 回合）'); return; }
    DUE.ap -= 3; me.cd = 2;
    duelHit(me, foe, me.sk);
    duelCheckDown('foe');
  } else if(kind==='switch'){
    const i = +arg;
    if(i === DUE.mi) return;
    if(DUE.me[i].hp <= 0){ toast('这位已经倒下了'); return; }
    if(DUE.ap < 1){ toast('换人要 1 点行动点'); return; }
    DUE.ap -= 1; DUE.mi = i;
    duelLog(`换成「${DUE.me[i].name}」上场`);
  }
  renderModes();
}

/* ---------- 回合切换 ---------- */
function duelEndTurn(){
  if(!DUE || DUE.over || DUE.turn!=='me' || DUEL_BUSY) return;
  if(DUE_Q){ toast('先把题答了'); return; }
  DUE.me.forEach(h=>{ if(h.cd>0) h.cd--; });
  DUE.turn = 'foe';
  DUE.fap = DUEL_AP_AI;
  DUEL_BUSY = true;
  renderModes();
  duelAiStep();
}
function duelAiStep(){
  if(!DUE || DUE.over){ DUEL_BUSY = false; return; }
  const foe = DUE.foe[DUE.fi], me = DUE.me[DUE.mi];
  let did = false;
  if(DUE.fap >= 3 && foe.cd <= 0 && Math.random() < 0.45){ DUE.fap -= 3; foe.cd = 2; duelHit(foe, me, foe.sk); did = true; }
  else if(DUE.fap >= 1){ DUE.fap -= 1; duelHit(foe, me, foe.atk); did = true; }
  if(did){
    duelCheckDown('me');
    renderModes();
    if(DUE.over){ DUEL_BUSY = false; renderModes(); return; }
  }
  if(DUE.fap > 0 && did){
    setTimeout(duelAiStep, 560);
  } else {
    setTimeout(()=>{
      if(!DUE || DUE.over){ DUEL_BUSY = false; return; }
      DUE.foe.forEach(h=>{ if(h.cd>0) h.cd--; });
      DUE.turn = 'me'; DUE.ap = DUEL_AP; DUE.round++;
      duelQuiz();
      DUEL_BUSY = false;
      renderModes();
    }, 430);
  }
}

/* ---------- 棋盘 ---------- */
function duelChip(h, i, side){
  const cur = side==='me' ? DUE.mi : DUE.fi;
  const dead = h.hp <= 0;
  const p = Math.round(h.hp/h.maxHp*100);
  return `<button class="duel-chip ${i===cur?'on':''} ${dead?'dead':''}" ${side==='me'?`data-sw="${i}"`:''}>
    <img class="dc-img" src="${heroThumbSrc(HERO_MAP[h.id])}" alt="${h.name}">
    <div class="dc-hp"><i style="width:${p}%"></i></div>
    <div class="dc-n">${h.name}</div>
  </button>`;
}
function duelSide(h, side){
  const cls = side==='me' ? 'me' : 'foe';
  const cdTxt = h.cd>0 ? `<span class="ds-cd">战技冷却 ${h.cd}</span>` : '';
  const p = Math.round(h.hp/h.maxHp*100);
  const fx = (DUE && DUE.fx && DUE.fx.side===side && (Date.now()-DUE.fx.ts) < 1300)
    ? `<b class="ds-dmg">-${DUE.fx.dmg}${DUE.fx.crit?' 克制!':''}</b>` : '';
  return `<div class="duel-side ${cls}">
    <img class="ds-art" src="${duelArt(h.id)}" alt="${h.name}">
    <div class="ds-info">
      <div class="ds-name">${duelIcon(h)} ${h.name}${cdTxt}${fx}</div>
      <div class="ds-hprow"><div class="ds-hpnum">${h.hp}/${h.maxHp}</div><div class="ds-track"><div class="ds-fill ${cls}" style="width:${p}%"></div></div></div>
    </div>
  </div>`;
}
function duelQuiz(){
  DUE_Q = null; DUE_QF = '';
  try{
    if(!DUE) return;
    if(!DUE.us) DUE.us = [];
    let q = null;
    for(let i=0;i<8;i++){
      const cand = pickQuestion(D);
      if(!cand) break;
      q = cand;
      const key = String(cand['题干']||'').slice(0,30) + '|' + String(cand['答案']||'');
      if(DUE.us.indexOf(key) < 0){ DUE.us.push(key); break; }
    }
    if(q) DUE_Q = q;
  }catch(e){}
}
function duelQuizPanel(){
  if(DUE_Q){
    const q = DUE_Q;
    const keys = ['A','B','C','D'].filter(k=>q['选项'+k]);
    return `<div class="dq-box">
      <div class="dq-tag">📝 先答一道题：答对行动点 +2，答错 -2（错题会自动进错题本）</div>
      <div class="dq-txt">${escT(q['题干']||'')}</div>
      <div class="dq-opts">${keys.map(k=>`<button class="dq-opt" data-ans="${k}">${k}. ${escT(q['选项'+k])}</button>`).join('')}</div>
    </div>`;
  }
  if(DUE && DUE.over) return '';
  return DUE_QF ? `<div class="dq-fb ${DUE_QF.ok?'ok':'no'}">${DUE_QF.t}</div>` : '';
}
function duelAnswer(k){
  if(!DUE || !DUE_Q || DUE.over) return;
  const q = DUE_Q;
  const right = (k === q['答案']);
  if(right){
    DUE.ap = Math.min(10, DUE.ap + 2);
    DUE_QF = { ok:1, t:'✅ 答对了！本回合行动点 +2' };
  } else {
    DUE.ap = Math.max(2, DUE.ap - 2);
    try{ pushWrong(q, k); }catch(e){}
    DUE_QF = { ok:0, t:`❌ 答错了，行动点 -2。正确答案 ${q['答案']}. ${escT(q['选项'+q['答案']]||'')}` };
  }
  DUE_Q = null;
  renderModes();
}
function duelBoard(){
  const me = DUE.me[DUE.mi], foe = DUE.foe[DUE.fi];
  const over = DUE.over;
  const win = over===1;
  const apDots = Array.from({length:DUEL_AP_MAX}, (_,i)=>`<i class="${i<DUE.ap?'on':''}"></i>`).join('');
  const critA = duelBeats(me, foe);
  return `<div class="duel-wrap">
  <div class="duel-head">
    <button class="duel-quit" id="duelQuit">‹ 退出</button>
    <div class="duel-round">第 ${DUE.round} 回合 · ${over?'结束':(DUE.turn==='me'?'你的回合':'对手行动中…')}</div>
  </div>
  <div class="duel-strip">${DUE.foe.map((h,i)=>duelChip(h,i,'foe')).join('')}</div>
  <div class="duel-arena">
    ${duelSide(foe,'foe')}
    <div class="duel-acts">
      ${duelQuizPanel()}
      <div class="duel-ap">${apDots}<span>${DUE.ap} / ${DUEL_AP_MAX}</span></div>
      <div class="duel-btns">
        <button class="db" data-duel="atk" ${over||DUE_Q||DUE.turn!=='me'||DUE.ap<1?'disabled':''}>⚔️ 普攻<span>1 点${critA?' · 克制 +2':''}</span></button>
        <button class="db sk" data-duel="sk" ${over||DUE_Q||DUE.turn!=='me'||me.cd>0||DUE.ap<3?'disabled':''}>${me.cd>0?'战技 冷却 '+me.cd:'✨ 战技'}<span>3 点${critA?' · 克制 +2':''}</span></button>
        <button class="db end" data-duel="end" ${over||DUE_Q||DUE.turn!=='me'?'disabled':''}>结束回合${(!over&&!DUE_Q&&DUE.turn==='me'&&DUE.ap>0)?`<span>还剩 ${DUE.ap} 点</span>`:''}</button>
      </div>
    </div>
    ${duelSide(me,'me')}
  </div>
  <div class="duel-strip mine">${DUE.me.map((h,i)=>duelChip(h,i,'me')).join('')}</div>
  <div class="duel-hint">点头像换人（1 点） · 血条归零自动换下一个</div>
  <div class="duel-logbox">${DUE.log.slice(-3).map(t=>`<div>${t}</div>`).join('')}</div>
  ${over?`<div class="duel-over ${win?'win':''}">
    <div class="do-t">${win?'🏆 赢了！':'💀 输了'}</div>
    <div class="do-s">战绩：${D.duelWin||0} 胜 ${D.duelLose||0} 负 · 本局打了 ${DUE.round} 回合</div>
    <div class="row mt8"><button class="btn secondary" style="flex:1" id="duelAgain">再来一局</button><button class="btn" style="flex:1" id="duelHome">返回</button></div>
  </div>`:''}
</div>`;
}

/* ---------- 娱乐中心 ---------- */
function funHubBody(){
  if(FUN_TAB==='rogue'){
    return `<button class="btn secondary" id="funBack" style="width:100%">‹ 返回娱乐中心</button>` + rogueTabBody();
  }
  if(FUN_TAB==='duel') return duelBody();
  return `<div class="card">
    <div style="font-weight:900;font-size:17px">🎮 娱乐模式</div>
    <div class="small mt8" style="color:#8b8069">两个都是纯娱乐：不耗体力、不产材料，随便玩。</div>
  </div>
  <div class="fun-two">
    <button class="fun-card rogue" data-fun="rogue">
      <div class="fc-ico">🎲</div>
      <div class="fc-body">
        <div class="fc-t">乱斗模式</div>
        <div class="fc-s">模拟抽卡 · 40 层爬塔。每层抽临时英雄，再三选一拿增益。</div>
        <div class="fc-tag">历史最高 第 ${D.rogueBest||0} 层</div>
      </div>
    </button>
    <button class="fun-card duel" data-fun="duel">
      <div class="fc-ico">🃏</div>
      <div class="fc-body">
        <div class="fc-t">英雄对战</div>
        <div class="fc-s">3 对 3 · 元素克制。带自己的英雄上场，跟对手一个个打。</div>
        <div class="fc-tag">战绩 ${D.duelWin||0} 胜 ${D.duelLose||0} 负</div>
      </div>
    </button>
  </div>`;
}
function funBind(){
  const fb = document.getElementById('funBack');
  if(fb) fb.onclick = ()=>{ FUN_TAB = 'pick'; renderModes(); };
  document.querySelectorAll('[data-fun]').forEach(b=>b.onclick=()=>{ FUN_TAB = b.dataset.fun; renderModes(); });
  document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    const id = b.dataset.pick;
    const i = DUEL_PICK.indexOf(id);
    if(i>=0) DUEL_PICK.splice(i,1);
    else { if(DUEL_PICK.length>=3){ toast('最多 3 个，先点掉一个'); return; } DUEL_PICK.push(id); }
    renderModes();
  });
  const ds = document.getElementById('duelStart');
  if(ds) ds.onclick = ()=>duelStart();
  document.querySelectorAll('[data-sw]').forEach(b=>b.onclick=()=>duelAct('switch', b.dataset.sw));
  document.querySelectorAll('[data-ans]').forEach(b=>b.onclick=()=>duelAnswer(b.dataset.ans));
  document.querySelectorAll('[data-duel]').forEach(b=>b.onclick=()=>{
    const k = b.dataset.duel;
    if(k==='end') duelEndTurn(); else duelAct(k);
  });
  const dq = document.getElementById('duelQuit');
  if(dq) dq.onclick = ()=>{
    if(DUE && !DUE.over && !dq.dataset.armed){
      dq.dataset.armed='1'; dq.textContent='再点一次退出';
      setTimeout(()=>{ if(dq){ dq.removeAttribute('data-armed'); dq.textContent='‹ 退出'; } }, 3000);
      return;
    }
    const mid = DUE && !DUE.over; DUE=null; DUEL_BUSY=false; FUN_TAB='duel'; renderModes();
    if(mid) toast('退出这一局，本局不算战绩');
  };
  const da = document.getElementById('duelAgain');
  if(da) da.onclick = ()=>duelStart();
  const dh = document.getElementById('duelHome');
  if(dh) dh.onclick = ()=>{ DUE=null; FUN_TAB='pick'; renderModes(); };
}
function duelBody(){
  if(!DUE) return duelPickBody();
  return duelBoard();
}

/* --- 入口：开始守城 → 🎲 娱乐乱斗 --- */
function rogueTabBody(){
  const best = D.rogueBest||0, runs = D.rogueRuns||0;
  const cont = rogueOn() && ROGUE.started;
  return `
  <div class="card">
    <div style="font-weight:900;font-size:16px">🎲 乱斗模式 · 模拟抽卡</div>
    <div class="rg-warn">⚠ 本模式抽到的英雄只在这一局有效，不会进入你的英雄库和图鉴；打完就没了，也不产点券/啤酒/材料。</div>
    <div class="small mt8">40 层爬塔 · 地图每层纯随机 · 每过一层免费抽 1 张临时英雄 + 三选一增益 · 队伍最多 3 人 · 抽到重复转「共鸣」（攻击 +12%、技能 +1，最多 5 层）</div>
    <div class="rg-quick"><span>5★ 15%</span><span>4★ 35%</span><span>3★ 50%</span><span>不耗体力</span><span>答题照旧</span></div>
  </div>
  <div class="card mt8">
    <div class="row">
      <div style="flex:1"><div class="small">历史最高</div><div style="font-weight:900;font-size:20px">第 ${best} 层</div></div>
      <div style="flex:1"><div class="small">累计场次</div><div style="font-weight:900;font-size:20px">${runs} 局</div></div>
    </div>
  </div>
  ${cont?`<div class="card mt8">
    <div style="font-weight:800;font-size:14px">本局临时队伍 · 第 ${ROGUE.layer} 层</div>
    ${rogueTeamRow()}
    <div class="small mt8" style="color:#8b8069">已抽 ${ROGUE.drawn} 次 · 这些英雄不入库，退出即清空</div>
    <div style="font-weight:800;font-size:13px;margin-top:8px">本局增益</div>
    ${rgBuffListHtml()}
  </div>`:''}
  <button class="btn orange mt8" style="width:100%" id="rgStartBtn">${cont?`继续本局 · 第 ${ROGUE.layer} 层`:'开始乱斗（不耗体力）'}</button>
  <div class="card mt8">
    <div style="font-weight:800;font-size:14px">规则</div>
    <div class="small mt8" style="line-height:1.75">
      · 每层 1 张随机地图（纯随机，可能重复）+ 3 波敌人，每 5 层是精英层<br>
      · 开局送 1 次抽卡，之后<b>每打赢一层抽 1 次</b>，再<b>三选一增益</b><br>
      · 每层开局 300 金币，之后每层 +80；塔位 6~8 个（按地图路数）<br>
      · 答题照旧：答对火力全开、加金币加能量；答错只扣 2 金币<br>
      · 城墙 5 心（增益可加），心掉光本局结束；只记最高层数，不给任何可消耗资源
    </div>
  </div>`;
}
function rogueIntro(){
  modal(`<h2>乱斗模式 · 开始前先说清楚</h2>
  <div class="rg-warn">本模式是<b>模拟抽卡</b>，和正式抽卡完全分开，抽到什么都不影响你的账号。</div>
  <div class="card mt8 small" style="line-height:1.8">
    · 抽到的英雄<b>只在这一局有效</b>，不会进入你的英雄库、图鉴，也不会变成碎片<br>
    · 打完或退出这一局，这些英雄<b>全部消失</b><br>
    · 本模式<b>不耗体力</b>，也<b>不产点券、啤酒、材料</b>，只记录你打到第几层<br>
    · 答题照旧：答对 → 火力全开 + 金币 + 能量；答错 → 只扣 2 金币
  </div>
  <label class="row mt12" style="align-items:flex-start;gap:9px;font-size:13.5px;font-weight:800;line-height:1.5">
    <input type="checkbox" id="rgAckBox" style="width:18px;height:18px;margin-top:2px">
    <span>我已知晓：抽到的英雄不会被保存</span>
  </label>
  <div class="row mt16">
    <button class="btn secondary" style="flex:1" onclick="closeModal()">先不玩</button>
    <button class="btn orange" style="flex:1" id="rgAckGo" disabled>开始乱斗</button>
  </div>`);
  const box = document.getElementById('rgAckBox'), goBtn = document.getElementById('rgAckGo');
  goBtn.style.opacity = .45;
  box.onchange = ()=>{ goBtn.disabled = !box.checked; goBtn.style.opacity = box.checked?1:.45; };
  goBtn.onclick = ()=>{
    if(!box.checked) return;
    D.rogueAck = 1; try{ writeSaveData(currentSaveId(), D); }catch(e){}
    closeModal(); rogueStart();
  };
}
function rogueStart(){
  if(!D.rogueAck){ rogueIntro(); return; }
  if(rogueOn() && ROGUE.started){ closeModal(); rogueEnterLayer(); return; }
  rogueReset();
  rogueAskDraw('开局赠送 1 次抽卡：先抽一位临时英雄，再进第 1 层');
}
function rogueAskDraw(note){
  modal(`<h2>抽 1 张临时英雄</h2>
  <div class="rg-warn">这张卡只在本局生效，退出后消失，不会进入你的英雄库。</div>
  ${note?`<p class="small mt8">${note}</p>`:''}
  <p class="small mt8" style="color:#8b8069">娱乐专用概率：5★ 15% · 4★ 35% · 3★ 50%（与正式抽卡互不影响）</p>
  <div class="row mt16">
    <button class="btn secondary" style="flex:1" id="rgLater">等会儿再抽</button>
    <button class="btn orange" style="flex:1" id="rgDo">抽</button>
  </div>`);
  document.getElementById('rgDo').onclick = ()=>rogueReveal();
  document.getElementById('rgLater').onclick = ()=>{ closeModal(); MODE_TAB='rogue'; go('modes'); };
}
function rogueReveal(){
  const id = rogueRollId();
  ROGUE.drawn++;
  const h = HERO_MAP[id];
  const res = ROGUE.res[id]||0;
  const inTeam = ROGUE.team.includes(id);
  const full = ROGUE.team.length >= ROGUE.TEAM_MAX;
  let title, tip, acts;
  if(inTeam){
    const capped = res >= ROGUE.RES_MAX;
    title = `又抽到 ${h.name}`;
    tip = capped
      ? `<p class="small mt8" style="color:#c9483c">已经共鸣满 ${ROGUE.RES_MAX} 层了，这张卡只能白给</p>`
      : `<p class="small mt8">共鸣 ${res} → <b>${res+1}</b>：攻击再 +12%、技能等级 +1（仅本局）</p>`;
    acts = capped
      ? `<button class="btn mt12" style="width:100%" id="rgOk">知道了</button>`
      : `<button class="btn orange mt12" style="width:100%" id="rgOk">共鸣强化 · 仅本局</button>`;
  } else if(!full){
    title = `抽到 ${h.name}`;
    tip = `<p class="small mt8">队伍 ${ROGUE.team.length}/${ROGUE.TEAM_MAX}，直接入编</p>`;
    acts = `<button class="btn orange mt12" style="width:100%" id="rgOk">确认入编 · 仅本局</button>`;
  } else {
    title = `抽到 ${h.name}`;
    tip = `<p class="small mt8">队伍已满（${ROGUE.TEAM_MAX} 人），换下谁？换下来的英雄本局就没了。</p>`;
    acts = ROGUE.team.map(tid=>{
      const th = HERO_MAP[tid];
      return `<button class="btn secondary mt8" style="width:100%" data-rgswap="${tid}">换下 ${th?th.name:tid}</button>`;
    }).join('') + `<button class="btn ghost mt8" style="width:100%" id="rgDrop">放弃这张卡</button>`;
  }
  modal(`<h2>${title}</h2>
  <div class="center mt8">${rogueCard(h, inTeam ? (res>=ROGUE.RES_MAX?'共鸣已满 · 仅本局':'共鸣 +1 · 仅本局') : '临时 · 仅本局', 'pop')}</div>
  ${tip}
  <div class="rg-warn">⚠ 临时英雄：不入库、不出碎片，本局结束即清空</div>
  ${acts}`);
  const ok = document.getElementById('rgOk');
  if(ok) ok.onclick = ()=>{
    if(inTeam && res < ROGUE.RES_MAX){ ROGUE.res[id] = res + 1; toast(`${h.name} 共鸣 ${res+1} 层：攻击 +12%`); }
    else if(!inTeam) { ROGUE.team.push(id); toast(`${h.name} 加入临时队伍（仅本局）`); }
    rogueAfterDraw();
  };
  document.querySelectorAll('[data-rgswap]').forEach(b=>b.onclick=()=>{
    const outId = b.dataset.rgswap;
    const idx = ROGUE.team.indexOf(outId);
    if(idx>=0){ ROGUE.team.splice(idx,1); ROGUE.team.push(id); }
    toast(`临时队伍：${(HERO_MAP[outId]||{}).name||''} → ${h.name}（仅本局）`);
    rogueAfterDraw();
  });
  const dr = document.getElementById('rgDrop');
  if(dr) dr.onclick = ()=>rogueAfterDraw();
}
function rogueAfterDraw(){
  closeModal();
  ROGUE.started = 1;
  if(ROGUE.layer > 1) rogueBuffOffer();
  else rogueEnterLayer();
}
/* 局内增益：每过一层三选一 */
function rogueBuffOffer(){
  const opts = rgBuffPick3();
  if(!opts.length){ rogueEnterLayer(); return; }
  const card = (b)=>{
    const cnt = rgBuffCount(b.id);
    return `<button class="card mt8" data-buff="${b.id}" style="width:100%;text-align:left;padding:12px 13px">
      <div class="row" style="align-items:center">
        <div class="rgbi" style="color:${b.c};background:${b.c}1f">${b.ch}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:900;font-size:14.5px">${b.nm}${cnt?` <span class="small" style="color:#b06a1e">已有 ×${cnt}</span>`:''}</div>
          <div class="small" style="margin-top:2px">${b.ds}</div>
        </div>
        <div style="color:#c8bda6;font-size:18px">›</div>
      </div>
    </button>`;
  };
  modal(`<h2>第 ${ROGUE.layer} 层 · 选一个增益</h2>
  <p class="small mt8">每过一层都能白拿一个，增益在本局内一直叠加，退出即清空。</p>
  ${opts.map(card).join('')}
  <button class="btn ghost mt12" style="width:100%" id="rgSkipBuff">这次不要，直接开打</button>`);
  document.querySelectorAll('[data-buff]').forEach(el=>el.onclick=()=>{
    const b = rgBuffById(el.dataset.buff);
    if(!b) return;
    ROGUE.buffs[b.id] = rgBuffCount(b.id) + 1;
    const extra = rgBuffApplyInstant(b);
    toast(`✨ ${b.nm}：${b.ds}${extra?` · ${extra}`:''}`);
    closeModal();
    rogueEnterLayer();
  });
  document.getElementById('rgSkipBuff').onclick = ()=>{ closeModal(); rogueEnterLayer(); };
}
function rogueEnterLayer(){
  if(!rogueOn()){ MODE_TAB='rogue'; go('modes'); return; }
  if(ROGUE.layer > ROGUE.MAX_LAYER){ rogueFinishAll(); return; }
  if(!ROGUE.team.length && ROGUE.drawn===0){ rogueAskDraw('开局赠送 1 次抽卡'); return; }
  const mapId = rogueNextMap();
  ROGUE.curMap = mapId;
  const map = MAPS.find(m=>m.id===mapId) || MAPS[0];
  modal(`<h2>第 ${ROGUE.layer}/${ROGUE.MAX_LAYER} 层</h2>
  <div class="card mt8">
    <div class="row"><div style="flex:1"><div class="small">地图</div><div style="font-weight:800">${map.name}${map.buffName?` <span class="small">${map.buffName}</span>`:''}</div></div>
    <div style="flex:1"><div class="small">敌人强度</div><div style="font-weight:800">×${(1+0.20*ROGUE.layer+0.012*ROGUE.layer*ROGUE.layer).toFixed(2)}</div></div></div>
    <div class="small mt8">${ROGUE.layer%5===0?'⚠ 精英层：敌人更强（血量 +20%、移速 +5%）':`3 波敌人 · 城墙 ${5+Math.min(2,rgBuffCount('heart'))} 心`}</div>
  </div>
  <div style="font-weight:800;font-size:13.5px;margin-top:10px">临时队伍</div>
  ${rogueTeamRow()}
  <div style="font-weight:800;font-size:13.5px;margin-top:10px">本局增益</div>
  ${rgBuffListHtml()}
  <div class="rg-warn">⚠ 本局英雄是临时卡，不入库；退出即清空</div>
  <div class="row mt16">
    <button class="btn secondary" style="flex:1" id="rgQuitRun">结束本局</button>
    <button class="btn orange" style="flex:1" id="rgGoLayer">进入战场</button>
  </div>`);
  document.getElementById('rgGoLayer').onclick = ()=>{ closeModal(); startRogueBattle(mapId); };
  document.getElementById('rgQuitRun').onclick = ()=>{ closeModal(); rogueAbort(); };
}
function rogueAbort(msg){
  const wasStarted = ROGUE.started;
  ROGUE.active = false; ROGUE.started = 0;
  if(wasStarted){ D.rogueRuns = (D.rogueRuns||0) + 1; try{ writeSaveData(currentSaveId(), D); }catch(e){} }
  toast(msg || '本局结束，临时英雄已全部清空');
  MODE_TAB = 'rogue'; go('modes');
}
function startRogueBattle(mapId){
  const L = Math.max(1, Math.min(ROGUE.MAX_LAYER, ROGUE.layer|0));
  const bmap = MAPS.find(m=>m.id===mapId) || MAPS.find(m=>m.id===ROGUE.curMap) || MAPS[0];
  const team = rogueTeamObjs();
  const bf = ROGUE.buffs || {};
  const heartAdd = Math.min(2, bf.heart||0);
  initRoutes(bmap.id); syncCvSize();
  B = {
    rogue: true, layer: L, wave: 1, wavesPerLayer: 3,
    hearts: 5 + heartAdd, heartsCap: 5 + heartAdd,
    gold: 300 + (L-1)*80 + 60*(bf.gold||0), mana: 25 + 30*(bf.mana||0), manaMax: 240,
    monsters: [], towers: [], slots: makeSlots().slice(0, ROGUE.SLOT_CAP), selectedSlot: null, towerLost: 0,
    warriors: [], projectiles: [], floats: [],
    marked: null,
    answerBurstUntil: 0, combo: 0, bestCombo: 0, rushed: 0, fireUntil: 15000,
    fx: [], sparks: [], pulses: [], banner: null, storms: [], shield: 0, goldWind: null, cdSpeed: null,
    stacks: {}, emberNext: 0,
    team, time: 0, lastSpawn: 0, waveSpawned: 0, waveTotal: 0,
    map: bmap, mapIdx: Math.max(0, MAPS.findIndex(m=>m.id===bmap.id)),
    diff: 1, tCdMul: 1,
    adult: isAdultMode(),   // 成年模式：乱斗同样常驻火力、能量自回
    running: true, paused: false,
    skillCd: {}, skillActive: {},
    kills: 0, correct: 0, wrong: 0, expGain: 0, goldGain: 0,
    selectedTower: null, zones: [], towerBuff: null,
  };
  // 乱斗难度：40 层二次曲线成长（前段温和、后段陡），换算成引擎里的层数系数
  const lm = 1 + (L-1)*0.06;
  const rgHp = 1 + 0.20*L + 0.012*L*L;
  B.eHpMul = rgHp / lm;
  B.eSpdMul = 1 + 0.02*(L-1);
  if(L % 5 === 0){ B.eHpMul *= 1.2; B.eSpdMul *= 1.05; }   // 每 5 层精英层：敌人更硬更快
  // 局内增益（三选一叠出来的强度）
  B.atkMul = 1 + 0.12*(bf.atk||0);
  B.rangeMul = 1 + 0.08*(bf.rng||0);
  B.towerHpMul = 1 + 0.20*(bf.hp||0);
  B.killGoldMul = 1 + 0.25*(bf.kill||0);
  B.volleyMul = 1 + 0.25*(bf.volley||0);
  B.fireMul = 1 + 0.25*(bf.fire||0);
  B.buildMul = Math.max(0.55, 1 - 0.12*(bf.build||0));
  Object.keys(TOWER_RANGE_BASE).forEach(k=>{ TOWER_META[k].range = TOWER_RANGE_BASE[k] * (B.rangeMul||1); });
  const _mod = (typeof MAP_MODS!=='undefined' && MAP_MODS[bmap.id]) || null;
  B.mod = _mod;
  if(_mod){
    if(_mod.eHp)  B.eHpMul *= _mod.eHp;
    if(_mod.eSpd) B.eSpdMul *= _mod.eSpd;
    if(_mod.gold) B.goldMul = _mod.gold;
    if(_mod.gold0) B.gold = Math.round(B.gold * _mod.gold0);
    if(_mod.tCd)  B.tCdMul *= _mod.tCd;
    if(_mod.slotMul) B.slots = B.slots.slice(0, Math.max(6, Math.floor(B.slots.length*_mod.slotMul)));
    if(_mod.range) Object.keys(TOWER_RANGE_BASE).forEach(k=>{ TOWER_META[k].range = TOWER_RANGE_BASE[k]*_mod.range; });
  }
  renderBattleShell();
  go('battle');
  if(!B.adult){ pickQuestion(D); renderQuestion(); }
  setTimeout(()=>{ if(B && B.running) toast('🎲 本局英雄是临时卡，退出即消失，不入库'); }, 1300);
  if(battleLoop) cancelAnimationFrame(battleLoop);
  let last = performance.now();
  const loop = (now)=>{
    if(!B || !B.running){ battleLoop=null; return; }
    const dt = Math.min(50, now-last); last = now;
    if(!B.paused) updateBattle(dt, now);
    drawBattle();
    battleLoop = requestAnimationFrame(loop);
  };
  battleLoop = requestAnimationFrame(loop);
}
function rogueEndBattle(win){
  B.running = false; stopBattle();
  const L = ROGUE.layer;
  if(win){
    D.rogueBest = Math.max(D.rogueBest||0, L);
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    if(L >= ROGUE.MAX_LAYER){ rogueFinishAll(); return; }
    ROGUE.layer = L + 1;
    modal(`<h2>第 ${L} 层通关</h2>
    <div class="card mt8 small">
      <p>击杀 ${B.kills} · 答对 ${B.correct} 题 / 答错 ${B.wrong} 题 · 最高连对 ×${B.bestCombo||0}</p>
      <p>本层奖励：<b>免费抽卡 ×1</b> + <b>三选一增益</b>（娱乐模式不产点券/材料）</p>
    </div>
    <div class="rg-warn">⚠ 接下来的抽卡依旧是临时英雄，不入库</div>
    <div class="row mt16">
      <button class="btn secondary" style="flex:1" id="rgStopHere">结束本局</button>
      <button class="btn orange" style="flex:1" id="rgToDraw">抽英雄 + 选增益</button>
    </div>`);
    document.getElementById('rgToDraw').onclick = ()=>rogueAskDraw(`第 ${L} 层通关奖励 · 免费抽 1 次`);
    document.getElementById('rgStopHere').onclick = ()=>{ closeModal(); rogueAbort(); };
  } else {
    D.rogueRuns = (D.rogueRuns||0) + 1;
    try{ writeSaveData(currentSaveId(), D); }catch(e){}
    const reached = Math.max(0, L);
    const best = D.rogueBest||0;
    ROGUE.active = false; ROGUE.started = 0;
    modal(`<h2>本局结束</h2>
    <div class="card mt8 small">
      <p>在第 <b>${reached}</b> 层失守 · 历史最高第 <b>${best}</b> 层</p>
      <p>本局抽卡 ${ROGUE.drawn} 次 · 击杀 ${B.kills} · 答对 ${B.correct} / 答错 ${B.wrong}</p>
    </div>
    <div class="rg-warn">本局 ${ROGUE.team.length} 张临时英雄已全部清空，没有进入你的英雄库。娱乐模式不产资源。</div>
    <div class="row mt16">
      <button class="btn secondary" style="flex:1" id="rgHome">回首页</button>
      <button class="btn orange" style="flex:1" id="rgAgain">再来一局</button>
    </div>`);
    document.getElementById('rgHome').onclick = ()=>{ closeModal(); go('home'); };
    document.getElementById('rgAgain').onclick = ()=>{ closeModal(); rogueReset(); rogueAskDraw('新的一局：先抽 1 张临时英雄'); };
  }
}
function rogueFinishAll(){
  D.rogueBest = ROGUE.MAX_LAYER;
  D.rogueRuns = (D.rogueRuns||0) + 1;
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  ROGUE.active = false; ROGUE.started = 0;
  modal(`<h2>🎉 乱斗通关 · ${ROGUE.MAX_LAYER}/${ROGUE.MAX_LAYER} 层</h2>
  <div class="card mt8 small">
    <p>本局抽卡 ${ROGUE.drawn} 次、增益 ${Object.values(ROGUE.buffs).reduce((a,b)=>a+b,0)} 个，用临时队伍打穿了 ${ROGUE.MAX_LAYER} 层。</p>
    <p>娱乐模式不发资源，只记战绩：<b>最高 ${ROGUE.MAX_LAYER} 层</b></p>
  </div>
  <div class="rg-warn">临时英雄已全部清空，没有进入英雄库。</div>
  <div class="row mt16">
    <button class="btn secondary" style="flex:1" id="rgHome2">回首页</button>
    <button class="btn orange" style="flex:1" id="rgAgain2">再来一局</button>
  </div>`);
  document.getElementById('rgHome2').onclick = ()=>{ closeModal(); go('home'); };
  document.getElementById('rgAgain2').onclick = ()=>{ closeModal(); rogueReset(); rogueAskDraw('新的一局：先抽 1 张临时英雄'); };
}

/* ---------- 启动 ---------- */
ensureTeacherAccount();
const savedId = currentSaveId();
function migrateSave(d){ // 旧档金币折点券（金币改为纯局内货币）
  if(d && d.coins>0){ d.gems = (d.gems||0) + Math.floor(d.coins/10); d.coins = 0; }
  if(d){
    if(!Array.isArray(d.wrongBook)) d.wrongBook = [];
    if(typeof d.wrongStudied!=='number') d.wrongStudied = 0;
    if(!d.wrongDay) d.wrongDay='';
    if(!d.shards || typeof d.shards!=='object') d.shards = {};
    ['skillLv','heroLv','heroLvExp','heroLvBreak','attrPts'].forEach(k=>{ if(!d[k] || typeof d[k]!=='object') d[k] = {}; });
    if(d.heroLevels && typeof d.heroLevels==='object'){   // 旧的 0~6 命座 → 折算成决战/被动技能等级
      for(const id in d.heroLevels){
        const lv = Math.max(0, Math.min(6, d.heroLevels[id]||0));
        if(!HERO_MAP[id]) continue;
        d.skillLv[id] = d.skillLv[id] || {};
        d.skillLv[id].ult = Math.min(SKILL_LV_MAX, Math.max(d.skillLv[id].ult ?? d.skillLv[id].a ?? 1, 1+lv));
        d.skillLv[id].passive = Math.min(SKILL_LV_MAX, Math.max(d.skillLv[id].passive ?? d.skillLv[id].p ?? 1, 1+lv));
      }
    }
    // 旧档技能键规整：a→ult(决战)，p→passive(被动)，入场/连携默认 1
    for(const id in d.skillLv){
      const s = d.skillLv[id]; if(!s || typeof s!=='object') continue;
      if(s.ult==null) s.ult = s.a??1;
      if(s.passive==null) s.passive = s.p??1;
      s.entry = s.entry??1; s.link = s.link??1;
      delete s.a; delete s.p;
    }
  }
  return d;
}
if(savedId && saveData(savedId)){
  D = migrateSave(saveData(savedId));
  try{ if(typeof hsState==='function') hsState(D); }catch(e){}
  try{ if(typeof mailInit==='function') mailInit(D); }catch(e){}
  try{ if(typeof ensureInvitedPool==='function') ensureInvitedPool(D); }catch(e){}
  writeSaveData(savedId, D);
  PAGES.saves();
  setTimeout(()=>{ try{ cloudBootPrompt(); }catch(e){} }, 700);
}
else { PAGES.saves(); }
/* 定时自动保存 + 离开页面前落盘，避免重开丢档 */
(function(){
  function autosave(){ try{ if(typeof D!=='undefined' && D && currentSaveId()) writeSaveData(currentSaveId(), D); }catch(e){} }
  setInterval(autosave, 30000);
  window.addEventListener('pagehide', autosave);
  window.addEventListener('beforeunload', autosave);
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='hidden') autosave(); });
})();
window.closeModal = closeModal;
;
/* ---------- 横竖版自适应：宽屏切横版布局 ---------- */
(function(){
  function applyLayout(){
    var w = window.innerWidth, h = window.innerHeight;
    var wide = w >= 830 && (w / h) >= 1.10;
    document.body.classList.toggle('land', wide);
    document.documentElement.classList.toggle('land', wide);
    if(window.petApplyPos) { try{ petApplyPos(); }catch(e){} }
  }
  applyLayout();
  window.addEventListener('resize', applyLayout);
  window.addEventListener('orientationchange', function(){ setTimeout(applyLayout, 120); });
})();
;
const HS_ART={"wheat":"@@A154@@","wheat_1":"@@A155@@","wheat_2":"@@A156@@","wheat_3":"@@A157@@","wheat_4":"@@A158@@","cabbage":"@@A159@@","cabbage_1":"@@A160@@","cabbage_2":"@@A161@@","cabbage_3":"@@A162@@","cabbage_4":"@@A163@@","carrot":"@@A164@@","carrot_1":"@@A165@@","carrot_2":"@@A166@@","carrot_3":"@@A167@@","carrot_4":"@@A168@@","strawberry":"@@A169@@","strawberry_1":"@@A170@@","strawberry_2":"@@A171@@","strawberry_3":"@@A172@@","strawberry_4":"@@A173@@","pumpkin":"@@A174@@","pumpkin_1":"@@A175@@","pumpkin_2":"@@A176@@","pumpkin_3":"@@A177@@","pumpkin_4":"@@A178@@","corn":"@@A179@@","corn_1":"@@A180@@","corn_2":"@@A181@@","corn_3":"@@A182@@","corn_4":"@@A183@@","hen":"@@A184@@","hen_1":"@@A185@@","hen_2":"@@A186@@","duck":"@@A187@@","duck_1":"@@A188@@","duck_2":"@@A189@@","sheep":"@@A190@@","sheep_1":"@@A191@@","sheep_2":"@@A192@@","cow":"@@A193@@","cow_1":"@@A194@@","cow_2":"@@A195@@","workshop":"@@A196@@","barn":"@@A197@@","tree":"@@A198@@","bush":"@@A199@@","flowers":"@@A200@@","hay":"@@A201@@","well":"@@A202@@","scarecrow":"@@A203@@","trough":"@@A204@@","rocks":"@@A205@@","pond":"@@A206@@","egg":"@@A207@@","duckegg":"@@A208@@","wool":"@@A209@@","milk":"@@A210@@","flour":"@@A211@@","bread":"@@A212@@","jam":"@@A213@@","yarn":"@@A214@@","feed":"@@A253@@"};
/* ================= 家园 v2：农场 / 牧场 / 工坊 / 偷菜 ================= */
/* 设计坐标 1280x760，整体按 min 缩放居中；所有交互用 hsPick 反算 */
const HS_DESIGN = { W: 1280, H: 760 };
const HS = { raf:null, view:null };
const HS_TW = 168, HS_TH = 88;          // 等距瓦片宽高
const HS_COLS = 4, HS_ROWS = 4;

const HS_CROPS = {
  wheat:      { nm:'小麦',  ms: 90e3,  seed: 1, out: 3, val: 1, art:'wheat' },
  cabbage:    { nm:'白菜',  ms: 150e3, seed: 1, out: 2, val: 2, art:'cabbage' },
  carrot:     { nm:'胡萝卜',ms: 200e3, seed: 2, out: 3, val: 2, art:'carrot' },
  strawberry: { nm:'草莓',  ms: 300e3, seed: 2, out: 2, val: 4, art:'strawberry' },
  corn:       { nm:'玉米',  ms: 420e3, seed: 2, out: 3, val: 3, art:'corn' },
  pumpkin:    { nm:'南瓜',  ms: 600e3, seed: 3, out: 2, val: 6, art:'pumpkin' },
};
/* 动物收获期独立美术：成熟且可收获时的产出态 */
Object.assign(ART,{"hen_3":"@@A216@@","duck_3":"@@A217@@","sheep_3":"@@A218@@","cow_3":"@@A219@@"});
const HS_ANIMALS = {
  hen:   { nm:'母鸡', prod:'egg',    ms:120e3, price:20, art:'hen',   sz:0.62, feedOut:2 },
  duck:  { nm:'白鸭', prod:'duckegg',ms:150e3, price:26, art:'duck',  sz:0.60, feedOut:2 },
  sheep: { nm:'绵羊', prod:'wool',   ms:240e3, price:40, art:'sheep', sz:0.70, feedOut:2 },
  cow:   { nm:'奶牛', prod:'milk',   ms:300e3, price:60, art:'cow',   sz:0.78, feedOut:2 },
};
const HS_ITEMS = {
  wheat:{nm:'小麦',ic:'🌾',val:1}, cabbage:{nm:'白菜',ic:'🥬',val:2}, carrot:{nm:'胡萝卜',ic:'🥕',val:2},
  strawberry:{nm:'草莓',ic:'🍓',val:4}, corn:{nm:'玉米',ic:'🌽',val:3}, pumpkin:{nm:'南瓜',ic:'🎃',val:6},
  egg:{nm:'鸡蛋',ic:'🥚',val:3}, duckegg:{nm:'鸭蛋',ic:'🥚',val:4}, wool:{nm:'羊毛',ic:'🧶',val:5}, milk:{nm:'牛奶',ic:'🥛',val:7},
  feed:{nm:'饲料',ic:'🌰',val:2}, flour:{nm:'面粉',ic:'🥣',val:6}, bread:{nm:'面包',ic:'🍞',val:14},
  jam:{nm:'果酱',ic:'🍯',val:22}, yarn:{nm:'毛线',ic:'🧵',val:16},
};
const HS_RECIPES = {
  feed:  { nm:'配饲料', need:{corn:2,cabbage:1}, out:{feed:3},  ms:45e3,  ic:'🌰' },
  flour: { nm:'磨面粉', need:{wheat:3},          out:{flour:1}, ms:60e3,  ic:'🥣' },
  bread: { nm:'烤面包', need:{flour:2,egg:1},    out:{bread:2}, ms:120e3, ic:'🍞' },
  jam:   { nm:'熬果酱', need:{strawberry:2,pumpkin:1}, out:{jam:1}, ms:180e3, ic:'🍯' },
  yarn:  { nm:'纺毛线', need:{wool:2},           out:{yarn:1},  ms:150e3, ic:'🧵' },
};

/* ---------- 家园商店：富余玉币换素材（只在家园里开） ----------
   玉币的主用途是扩建家园；这里只收"多余出来的那部分"，所以每周限量、不卖抽卡券，
   避免绕过"抽卡资源靠打关"的限制。 */
const HS_SHOP = [
  {id:'wood',    nm:'木材',     ic:'🪵', qty:30, price:8,  cap:6, ds:'城墙强化 / 英雄突破，长期刚需'},
  {id:'stone',   nm:'石矿',     ic:'🪨', qty:30, price:8,  cap:6, ds:'城墙强化的主料'},
  {id:'iron',    nm:'铁矿',     ic:'⚙️', qty:12, price:10, cap:5, ds:'1~2 阶位突破'},
  {id:'copper',  nm:'铜矿',     ic:'🔶', qty:10, price:12, cap:4, ds:'3~4 阶位突破'},
  {id:'mithril', nm:'秘银矿',   ic:'💠', qty:3,  price:20, cap:2, ds:'5 阶满阶突破'},
  {id:'scroll',  nm:'经验卷轴', ic:'📜', qty:5,  price:14, cap:3, ds:'英雄历练升级，每级 1 张'},
  {id:'cryE',    nm:'情感结晶', ic:'💗', qty:2,  price:16, cap:2, ds:'情感阵营英雄突破'},
  {id:'cryR',    nm:'理性结晶', ic:'🔷', qty:2,  price:16, cap:2, ds:'理性阵营英雄突破'},
  {id:'cryM',    nm:'记忆结晶', ic:'🟣', qty:2,  price:16, cap:2, ds:'记忆阵营英雄突破'},
];
function hsShopState(){
  const s = hsState(), wk = weekKey();
  if(!s.shop || typeof s.shop!=='object' || s.shop.wk !== wk) s.shop = { wk:wk, n:{} };
  if(!s.shop.n || typeof s.shop.n!=='object') s.shop.n = {};
  return s.shop;
}
function hsShopLeft(it){ const st = hsShopState(); return Math.max(0, it.cap - (st.n[it.id]||0)); }
function hsShopBuy(id){
  const it = HS_SHOP.find(x=>x.id===id); if(!it) return;
  const left = hsShopLeft(it);
  if(left <= 0){ toast('本周这一项已经换完了'); return; }
  if((D.jade||0) < it.price){ toast('玉币不够，去收获作物 / 完成庄园委托攒一些'); return; }
  D.jade -= it.price;
  matAdd(it.id, it.qty);
  const st = hsShopState(); st.n[it.id] = (st.n[it.id]||0)+1;
  hsSave();
  try{ writeSaveData(currentSaveId(), D); }catch(e){}
  try{ renderRes(); }catch(e){}
  hsRenderPanel();
  toast(`换到 ${it.nm}×${it.qty}，花 ${it.price} 玉币`);
}
const HS_PLOW_COST = [3,4,6,8,10,12,15,18,22,26,30,35];   // 开新田第 5..16 块
const HS_PEN_COST  = { 1:12, 2:22, 3:36 };                // 修第 2/3/4 个动物栏（玉币）
const HS_STEAL_MAX = 5;                                    // 每日偷菜次数

/* ---------- 图集 ---------- */
const ART_HS = HS_ART;   // 构建期注入 {wheat:dataURL, ...}
const HS_IMG = {};
function hsIco(k, sz){
  const a = ART_HS[k];
  const z = sz || 22;
  if(a) return `<img class="hsico" src="${a}" style="width:${z}px;height:${z}px" alt="">`;
  const nm = (HS_ITEMS[k]&&HS_ITEMS[k].nm)||(HS_CROPS[k]&&HS_CROPS[k].nm)||(k||'?');
  return `<span style="display:inline-flex;align-items:center;justify-content:center;font-weight:900;width:${z}px;height:${z}px;border-radius:8px;background:rgba(120,90,40,.12);color:#6b4f26;font-size:${Math.round(z*0.6)}px">${String(nm).slice(0,1)}</span>`;
}
function hsImg(k){
  if(!ART_HS[k]) return null;
  if(!HS_IMG[k]){ const im = new Image(); im.src = ART_HS[k]; HS_IMG[k] = im; }
  return HS_IMG[k];
}

/* ---------- 存档 ---------- */
function hsState(d){
  d = d || D;
  if(!d.hs || typeof d.hs !== 'object') d.hs = {};
  const s = d.hs;
  if(!Array.isArray(s.plots) || s.plots.length !== HS_COLS*HS_ROWS){
    const old = Array.isArray(s.plots) ? s.plots : [];
    s.plots = [];
    for(let i=0;i<HS_COLS*HS_ROWS;i++) s.plots.push({ st: i<4 ? 1 : 0, c:null, t:0, w:0 });
    // 迁移旧 farm 数据：老地块按顺序落到前几块
    try{
      const oh = d.home && d.home.plots;
      if(Array.isArray(oh)) oh.slice(0,4).forEach((pl,i)=>{ if(pl && pl.c && HS_CROPS[pl.c]){ s.plots[i].st=2; s.plots[i].c=pl.c; s.plots[i].t=pl.t||Date.now(); } });
    }catch(e){}
  }
  if(!Array.isArray(s.pens) || s.pens.length !== 4){
    s.pens = [{a:'hen',t:Date.now(),fed:1},{a:null,t:0,fed:0},{a:null,t:0,fed:0},{a:null,t:0,fed:0}];
  }
  if(!Array.isArray(s.craft)) s.craft = [];
  if(!s.inv) s.inv = {};
  if(!s.steal) s.steal = { day:'', n:0 };
  if(!s.pet) s.pet = { mood: 60 };
  if(!s.stat) s.stat = { harvest:0, steal:0, craft:0 };
  if(typeof s.coin !== 'number') s.coin = 60;
  if(!s.today || typeof s.today !== 'object') s.today = {};
  if(!s.quest || typeof s.quest !== 'object') s.quest = {};
  hsQuestEnsure(s);
  return s;
}
function hsSave(){ try{ writeSaveData(currentSaveId(), D); }catch(e){} }
function hsCoin(){ return hsState().coin || 0; }
function hsCoinAdd(n){ const s=hsState(); s.coin = Math.max(0,(s.coin||0)+n); return s.coin; }
function hsCoinSpend(n){ const s=hsState(); if((s.coin||0) < n) return false; s.coin -= n; return true; }

/* ---- 每日委托 ---- */
const HS_QUESTS = [
  { id:'harvest', nm:'收成一回', ic:'🧺', need:1,  coin:12, tip:'收割任意成熟作物' },
  { id:'water',   nm:'浇三块地', ic:'💧', need:3,  coin:8,  tip:'给生长中的作物浇水' },
  { id:'plant',   nm:'播两次种', ic:'🌱', need:2,  coin:8,  tip:'在空地里种下种子' },
  { id:'collect', nm:'收两次畜产', ic:'🥚', need:2, coin:10, tip:'收取鸡蛋/羊毛/牛奶等' },
  { id:'craft',   nm:'工坊出一锅', ic:'🍞', need:1, coin:12, tip:'在工坊加工任意配方' },
  { id:'steal',   nm:'去邻居家摘菜', ic:'🤫', need:1, coin:15, tip:'到邻居家摘一次成熟作物' },
  { id:'pet',     nm:'摸摸动物', ic:'❤️', need:2, coin:6,  tip:'点动物摸两下' },
];
function hsTodayKey(){
  const d = new Date();
  return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
}
function hsQuestEnsure(s){
  s = s || hsState();
  const day = hsTodayKey();
  if(!s.today || s.today.day !== day){
    s.today = { day, harvest:0, water:0, plant:0, collect:0, craft:0, steal:0, pet:0, plow:0 };
  }
  if(!s.quest || s.quest.day !== day){
    // 每天抽 4 条（保证收获类一定在）
    const rest = HS_QUESTS.filter(q=>q.id!=='harvest').sort(()=>Math.random()-0.5).slice(0,3);
    s.quest = { day, claimed:{}, ids:['harvest'].concat(rest.map(q=>q.id)) };
  }
  return s;
}
function hsQuestDef(id){ return HS_QUESTS.find(q=>q.id===id); }
function hsQuestProg(id){ const s=hsQuestEnsure(); return Math.min((s.today||{})[id]||0, hsQuestDef(id).need); }
function hsQuestReady(id){ const q=hsQuestDef(id); return hsQuestProg(id) >= q.need; }
function hsQuestClaimable(){
  const s=hsQuestEnsure();
  return s.quest.ids.filter(id=>!s.quest.claimed[id] && hsQuestReady(id)).length;
}
function hsQuestClaim(id){
  const s=hsQuestEnsure(), q=hsQuestDef(id);
  if(!q || s.quest.claimed[id]) return;
  if(!hsQuestReady(id)){ toast('委托还没完成'); return; }
  s.quest.claimed[id]=1;
  hsCoinAdd(q.coin);
  hsSave();
  toast('委托完成 · +'+q.coin+' 玉币');
  hsRenderPanel(); hsRenderHud();
}
function hsTickRev(k, n){
  const s=hsQuestEnsure();
  s.today[k] = (s.today[k]||0) + (n||1);
}
function hsToday(){ const d=new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }
function hsInv(k){ const s=hsState(); return s.inv[k]||0; }
function hsInvAdd(k,n){ const s=hsState(); s.inv[k]=(s.inv[k]||0)+n; }
function hsInvTake(k,n){ const s=hsState(); if((s.inv[k]||0)<n) return false; s.inv[k]-=n; if(!s.inv[k]) delete s.inv[k]; return true; }

function hsPlowCostAt(idx){
  const plots = hsState().plots;
  const unlocked = plots.filter(p=>p.st>0).length;
  let order = 0;
  for(let k=0;k<idx;k++) if(plots[k].st===0) order++;
  const c = HS_PLOW_COST[unlocked-4+order];
  return c==null? null : c;
}
function hsPlotCrop(pl){ return pl.c ? HS_CROPS[pl.c] : null; }
function hsPlotLeft(pl){ const c=hsPlotCrop(pl); if(!c) return 0; return Math.max(0, pl.t + c.ms - Date.now()); }
function hsPlotPct(pl){ const c=hsPlotCrop(pl); if(!c) return 0; return Math.max(0, Math.min(1, (Date.now()-pl.t)/c.ms)); }
function hsPlotReady(pl){ return pl.st===2 && hsPlotLeft(pl)<=0; }
function hsReadyCount(){ return hsState().plots.filter(hsPlotReady).length; }
function hsPenReady(pen){ const a=HS_ANIMALS[pen.a]; if(!a) return false; return Date.now() >= pen.t + a.ms; }
function hsPenLeft(pen){ const a=HS_ANIMALS[pen.a]; if(!a) return 0; return Math.max(0, pen.t + a.ms - Date.now()); }

function hsUnlocked(){ return hsState().plots.filter(p=>p.st>0).length; }
function hsNextPlowCost(){ const n=hsUnlocked(); return n>=16 ? null : HS_PLOW_COST[n-4]; }

/* ---------- 操作 ---------- */
function hsPlant(idx, cropKey){
  const s=hsState(), pl=s.plots[idx], c=HS_CROPS[cropKey];
  if(!pl||!c||pl.st!==1) return false;
  if(!hsCoinSpend(c.seed)){ toast('玉币不够，种子要 '+c.seed); return false; }
  pl.st=2; pl.c=cropKey; pl.t=Date.now(); pl.w=0;
  hsTickRev('plant',1);
  hsSave(); hsFloat(idx,'-'+c.seed+' 🪙','#c2571f'); return true;
}
function hsHarvest(idx, silent){
  const s=hsState(), pl=s.plots[idx];
  if(!hsPlotReady(pl)) return 0;
  const c=HS_CROPS[pl.c], key=pl.c, nm=HS_ITEMS[key].nm;
  const n=c.out + (pl.w?1:0) + (Math.random()<0.12?1:0);
  hsInvAdd(key, n); s.stat.harvest += n;
  try{ D.codexFarm = D.codexFarm || {}; D.codexFarm[key] = (D.codexFarm[key]||0) + 1; }catch(e){}
  const coinGain = 1 + Math.floor((HS_ITEMS[key].val||1)/2);
  hsCoinAdd(coinGain); hsTickRev('harvest',1);
  pl.st=1; pl.c=null; pl.t=0; pl.w=0;
  hsSave();
  if(!silent){ hsFloat(idx, '+'+n+' '+nm, '#2e7d32'); toast('收获 '+n+' 个'+nm+(pl.w?'（浇水加成）':'')); }
  return n;
}
function hsWater(idx){
  const s=hsState(), pl=s.plots[idx];
  if(!pl||pl.st!==2||hsPlotReady(pl)||pl.w>=1) return false;
  const c=HS_CROPS[pl.c];
  pl.w=1; pl.t = pl.t - Math.round(c.ms*0.12);   // 浇水催熟 12%
  hsTickRev('water',1);
  hsSave(); hsFloat(idx,'浇水 +12%','#2f7fd0'); return true;
}
function hsHarvestAll(){
  const s=hsState(); let n=0, kinds={};
  s.plots.forEach((pl,i)=>{ if(hsPlotReady(pl)){ const c=HS_CROPS[pl.c]; const k=hsHarvest(i,true); if(k){ n+=k; kinds[c.nm]=(kinds[c.nm]||0)+k; } } });
  if(!n){ toast('还没有成熟的作物'); return; }
  hsSave();
  toast('收获 '+Object.entries(kinds).map(([k,v])=>k+'×'+v).join(' · '));
}
function hsWaterAll(){
  const s=hsState(); let n=0;
  s.plots.forEach((pl,i)=>{ if(pl.st===2 && !hsPlotReady(pl) && pl.w<1){ hsWater(i); n++; } });
  toast(n? ('给 '+n+' 块地浇了水，各催熟 12%') : '没有需要浇水的地');
}
function hsPlow(idx){
  const s=hsState(), pl=s.plots[idx];
  const cost = s.plots.filter(p=>p.st>0).length>=16 ? null : HS_PLOW_COST[s.plots.filter(p=>p.st>0).length-4];
  if(cost==null) return;
  if(hsCoin() < cost){ toast('开新田要 '+cost+' 玉币，现在只有 '+hsCoin()); return; }
  modal(`<h2>🧱 开新田荒地</h2>
    <p class="small">这块地杂草丛生，清出来就能种东西。</p>
    <div class="hs-cost">花费 🪙 <b>${cost}</b> 玉币 · 当前 ${hsCoin()}</div>
    <div class="row mt16"><button class="btn secondary" onclick="closeModal()">再看看</button><button class="btn" id="hsDoPlow">开工</button></div>`);
  document.getElementById('hsDoPlow').onclick = ()=>{
    if(!hsCoinSpend(cost)){ toast('玉币不够'); return; }
    pl.st=1; pl.c=null; pl.t=0; pl.w=0; hsTickRev('plow',1);
    hsSave(); closeModal(); hsFloat(idx,'开新田完成','#7a5a2f'); toast('多了一块地可以种了');
  };
}
function hsCollectPen(i){
  const s=hsState(), pen=s.pens[i], a=HS_ANIMALS[pen.a];
  if(!a || !hsPenReady(pen)) return;
  const n = pen.fed ? a.feedOut : 1;
  hsInvAdd(a.prod, n);
  try{ D.codexFarm = D.codexFarm || {}; const ak='pen_'+pen.a; D.codexFarm[ak] = (D.codexFarm[ak]||0) + 1; }catch(e){}
  pen.t = Date.now(); pen.fed = 0;
  hsTickRev('collect',1);
  hsSave(); hsFloatPen(i, '+'+n+' '+HS_ITEMS[a.prod].nm, '#2e7d32');
  toast('收到 '+n+' 份'+HS_ITEMS[a.prod].nm);
}
function hsFeedPen(i){
  const s=hsState(), pen=s.pens[i], a=HS_ANIMALS[pen.a];
  if(!a) return;
  if(!hsInvTake('feed',1)){ toast('没有饲料了，去工坊用玉米+白菜配'); return; }
  pen.fed = 1;
  if(hsPenReady(pen)) pen.t = Date.now() - Math.floor(a.ms*0.25); // 喂饱直接推进 25%
  hsSave(); toast(a.nm+' 吃饱了，产量翻倍');
}
function hsBuyAnimal(i, kind){
  const s=hsState(), pen=s.pens[i], a=HS_ANIMALS[kind];
  if(!a||pen.a) return;
  if(!hsCoinSpend(a.price)){ toast('玉币不够，'+a.nm+' 要 '+a.price); return; }
  pen.a=kind; pen.t=Date.now(); pen.fed=0; hsSave();
  closeModal(); toast(a.nm+' 住进动物栏了');
}
function hsBuildPen(i){
  const cost = HS_PEN_COST[i];
  if(cost==null) return;
  if(!hsCoinSpend(cost)){ toast('修动物栏要 '+cost+' 玉币'); return; }
  hsSave(); closeModal(); toast('动物栏修好了');
}

/* 工坊 */
function hsCraftStart(rk){
  const s=hsState(), r=HS_RECIPES[rk];
  if(!r) return;
  if(s.craft.length>=2){ toast('工坊只有两口锅，等一个做完'); return; }
  for(const k in r.need) if(hsInv(k) < r.need[k]){ toast('缺 '+HS_ITEMS[k].nm+'（要 '+r.need[k]+'，有 '+(hsInv(k))+'）'); return; }
  for(const k in r.need) hsInvTake(k, r.need[k]);
  s.craft.push({ r:rk, t0:Date.now() });
  s.stat.craft++;
  hsSave(); toast('开始'+r.nm); hsRenderPanel();
}
function hsCraftTake(i){
  const s=hsState(), job=s.craft[i]; if(!job) return;
  const r=HS_RECIPES[job.r];
  if(Date.now() < job.t0 + r.ms){ toast('还没做好'); return; }
  for(const k in r.out) hsInvAdd(k, r.out[k]);
  hsTickRev('craft',1);
  s.craft.splice(i,1); hsSave(); toast('取到 '+Object.entries(r.out).map(([k,v])=>HS_ITEMS[k].nm+'×'+v).join(' ')); hsRenderPanel();
}

/* 偷菜邻居 */
const HS_NEIGHBORS = [
  { id:'unicorn',  nm:'独角兽', tag:'一片彩虹牧草田' },
  { id:'fairy',    nm:'小仙子', tag:'花田里全是浆果' },
  { id:'mermaid',  nm:'美人鱼', tag:'海边沙地上种菜' },
  { id:'detective',nm:'侦探',   tag:'井井有条的实验田' },
];
function hsHash(str){ let h=2166136261; for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); } return (h>>>0); }
function hsNeighborFarm(nid){
  const day = hsToday(), hh = new Date().getHours();
  const keys = Object.keys(HS_CROPS);
  const s = hsState();
  s.nb = s.nb || {};
  const rec = s.nb[nid] = s.nb[nid] || { seed:0, plots:[] };
  if(rec.seed !== day+':'+hh || rec.plots.length!==6){
    rec.seed = day+':'+hh; rec.plots=[];
    for(let i=0;i<6;i++){
      const h = hsHash(nid+':'+rec.seed+':'+i);
      const ck = keys[h % keys.length];
      const c = HS_CROPS[ck];
      // 让一部分刚好成熟，一部分在长
      const age = (h>>>4) % Math.round(c.ms*1.05);
      rec.plots.push({ c:ck, t: Date.now() - age, got:false });
    }
    // 保证每次来至少两块能摘，别让人空跑
    let ripeN = rec.plots.filter(p=>Date.now()>=p.t+HS_CROPS[p.c].ms).length;
    for(let i=0; ripeN<2 && i<rec.plots.length; i++){
      const p = rec.plots[i];
      if(Date.now() >= p.t + HS_CROPS[p.c].ms) continue;
      p.t = Date.now() - HS_CROPS[p.c].ms - 5000; ripeN++;
    }
  }
  return rec;
}
function hsStealLeft(){
  const s=hsState();
  if(s.steal.day!==hsToday()){ s.steal.day=hsToday(); s.steal.n=0; }
  return HS_STEAL_MAX - s.steal.n;
}
function hsSteal(nid, i){
  const s=hsState(), rec=hsNeighborFarm(nid), pl=rec.plots[i];
  const c=HS_CROPS[pl.c];
  if(pl.got){ toast('这块已经被摘过了'); return; }
  if(Date.now() < pl.t + c.ms){ toast('还没熟'); return; }
  if(hsStealLeft()<=0){ toast('今天偷菜次数用完了（每天 '+HS_STEAL_MAX+' 次）'); return; }
  const h = hsHash(nid+i+hsToday());
  if(h%100 < 18){  // 被看家狗发现
    s.steal.n++; hsSave(); toast('被看家狗发现了，空手而归 🐕'); hsRenderPanel(); return;
  }
  const n = 1 + (h%2);
  pl.got = true;
  hsInvAdd(pl.c, n); s.steal.n++; s.stat.steal += n; hsCoinAdd(2); hsTickRev('steal',1);
  hsSave(); toast('从 '+HS_NEIGHBORS.find(x=>x.id===nid).nm+' 家摘走 '+n+' 个'+c.nm+' 🤫');
  hsRenderPanel();
}
function hsNeighborBack(){
  // 邻居回访：偶尔会留下礼物，也可能顺手摘走你一颗熟菜
  const s=hsState();
  const d=new Date();
  if(s.backDay === hsToday()) return;
  s.backDay = hsToday();
  const ripe = s.plots.filter(hsPlotReady);
  if(ripe.length && Math.random()<0.5){
    const pl = ripe[Math.floor(Math.random()*ripe.length)];
    const c = HS_CROPS[pl.c];
    pl.st=1; pl.c=null; pl.t=0; pl.w=0;
  } else {
    hsInvAdd('feed', 2);
  }
  hsSave();
}

/* ---------- 浮动提示（DOM） ---------- */
function hsFloat(idx, txt, color){
  const st = HS.view; if(!st) return;
  const p = hsPlotCenter(idx);
  hsPopText(p.x, p.y - 26, txt, color||'#333');
}
function hsFloatPen(i, txt, color){
  const st = HS.view; if(!st) return;
  const p = hsPenSpot(i);
  hsPopText(p.x, p.y - 34, txt, color||'#333');
}
function hsPopText(x, y, txt, color){
  const wrap = document.getElementById('hsWrap'); if(!wrap) return;
  const v = HS.view; if(!v) return;
  const el = document.createElement('div');
  el.className='hs-pop'; el.textContent = txt;
  el.style.left = (v.ox + x*v.scale)+'px';
  el.style.top  = (v.oy + y*v.scale)+'px';
  el.style.color = color;
  wrap.appendChild(el);
  setTimeout(()=>el.remove(), 1100);
}

/* ---------- 布局 ---------- */
function hsOpts(active){
  const wrap = document.getElementById('hsWrap');
  if(!wrap) return;
  const r = wrap.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio||1);
  const cv = document.getElementById('hsCv');
  cv.width = Math.round(r.width*dpr); cv.height = Math.round(r.height*dpr);
  cv.style.width = r.width+'px'; cv.style.height = r.height+'px';
  HS.dpr = dpr;
  HS.dw = r.width; HS.dh = r.height;
  HS.CW = r.width; HS.CH = r.height;
}
function hsLayout(){
  const W = HS.dw, H = HS.dh;
  const land = W/H > 1.05;
  const DW = land ? 1280 : 760, DH = land ? 760 : 1200;
  const scale = Math.min(W/DW, H/DH, land ? 1.5 : 1.6);
  const ox = (W - DW*scale)/2, oy = (H - DH*scale)/2;
  HS.view = { scale, ox, oy, W:DW, H:DH, land, tw: land?168:126, th: land?88:66 };
  const v = HS.view;
  if(land){
    v.field = { x: 452, y: 268 };
    v.barn = { x: 1062, y: 330, s: 0.58 };
    v.shop = { x: 748, y: 300, s: 0.46 };
    v.pen  = { x: 852, y: 460, w: 396, h: 286 };
    v.pond = { x: 176, y: 648, rx: 108, ry: 50 };
    v.skyH = 0;
    v.props = {
      back: [
        { k:'tree', x: 96,   y: 372, s: 0.72, anim:'sway' },
        { k:'tree', x: 1212, y: 452, s: 0.60, anim:'sway' },
        { k:'well', x: 236,  y: 424, s: 0.48 },
        { k:'scarecrow', x: 742, y: 606, s: 0.54, anim:'bob' },
      ],
      front: [
        { k:'bush',    x: 344, y: 738, s: 0.92 },
        { k:'rocks',   x: 316, y: 676, s: 0.78 },
        { k:'flowers', x: 632, y: 744, s: 1.0, anim:'sway' },
        { k:'hay',     x: 1222, y: 716, s: 0.9 },
      ]
    };
  } else {
    v.field = { x: 380, y: 408 };
    v.barn = { x: 600, y: 292, s: 0.40 };
    v.shop = { x: 170, y: 288, s: 0.38 };
    v.pen  = { x: 130, y: 800, w: 496, h: 306 };
    v.pond = { x: 596, y: 1108, rx: 88, ry: 38 };
    v.skyH = 0;
    v.props = {
      back: [
        { k:'tree', x: 30,  y: 392, s: 0.42, anim:'sway' },
        { k:'tree', x: 738, y: 508, s: 0.36, anim:'sway' },
        { k:'well', x: 48,  y: 700, s: 0.44 },
        { k:'scarecrow', x: 706, y: 672, s: 0.40, anim:'bob' },
      ],
      front: [
        { k:'bush',    x: 58,  y: 800, s: 0.76 },
        { k:'flowers', x: 706, y: 780, s: 0.68, anim:'sway' },
        { k:'hay',     x: 700, y: 974, s: 0.6 },
        { k:'rocks',   x: 62,  y: 1150, s: 0.62 },
      ]
    };
  }
  return v;
}
function hsPlotPos(col,row){
  const v = HS.view, f = v.field;
  const tw = v.tw||HS_TW, th = v.th||HS_TH;
  return { x: f.x + (col-row)*tw/2, y: f.y + (col+row)*th/2 + th/2 };
}
function hsPlotCenter(i){ return hsPlotPos(i%HS_COLS, Math.floor(i/HS_COLS)); }
function hsPenSpot(i){
  const v=HS.view, p=v.pen;
  return { x: p.x + 70 + (i%2)*180, y: p.y + 120 + Math.floor(i/2)*90 };
}
function hsScreenToDesign(mx, my){
  const v=HS.view;
  return { x:(mx - v.ox)/v.scale, y:(my - v.oy)/v.scale };
}
function hsPick(mx, my){
  const p = hsScreenToDesign(mx,my);
  // 农田：反算等距坐标
  const f = HS.view.field;
  const dx = (p.x - f.x)/(HS_TW/2), dy = (p.y - f.y - HS_TH/2)/(HS_TH/2);
  const col = Math.round((dx + dy)/2), row = Math.round((dy - dx)/2);
  if(col>=0&&col<HS_COLS&&row>=0&&row<HS_ROWS){
    const c0 = hsPlotPos(col,row);
    // 落在菱形内（容差 0.55~0.62 之间算边缘）
    if(Math.abs(p.x-c0.x)/(HS_TW/2) + Math.abs(p.y-c0.y)/(HS_TH/2) <= 1.02) return { t:'plot', i: row*HS_COLS+col };
  }
  // 建筑
  const v = HS.view;
  if(hsInBox(p, v.barn.x-120, v.barn.y-110, 240, 210)) return { t:'barn' };
  if(hsInBox(p, v.shop.x-120, v.shop.y-100, 240, 190)) return { t:'shop' };
  // 动物栏动物
  const s = hsState();
  for(let i=0;i<4;i++){
    const pen = s.pens[i]; if(!pen.a) continue;
    const sp = hsPenSpot(i);
    if(Math.hypot(p.x-sp.x, p.y-sp.y) < 64) return { t:'animal', i };
  }
  if(hsInBox(p, v.pen.x, v.pen.y, v.pen.w, v.pen.h)) return { t:'pen' };
  return null;
}
function hsInBox(p,x,y,w,h){ return p.x>=x && p.x<=x+w && p.y>=y && p.y<=y+h; }

/* ---------- 绘制 ---------- */
const HS_ANIM = {};   // 每只动物的漫步状态
function hsAnimalState(i){
  let a = HS_ANIM[i];
  if(!a){
    const sx = [0.18, 0.62, 0.30, 0.70][i%4], sy = [0.34, 0.42, 0.68, 0.66][i%4];
    a = HS_ANIM[i] = { x: sx, y: sy, vx: (i%2? -1:1)*0.07, vy: (i%2?0.04:-0.03), dir: 1, t: Math.random()*10 };
  }
  return a;
}

/* 生长阶段：0 播种 / 1 发芽 / 2 生长 / 3 开花结果前段 / 4 成熟（用原成熟图） */
function hsCropStage(pct){
  if(pct < 0.14) return { i:1, s: 0.34 + (pct/0.14)*0.12 };
  if(pct < 0.38) return { i:2, s: 0.46 + ((pct-0.14)/0.24)*0.14 };
  if(pct < 0.72) return { i:3, s: 0.60 + ((pct-0.38)/0.34)*0.24 };
  return { i:4, s: 0.84 + ((pct-0.72)/0.28)*0.16 };
}

function hsFieldGeom(v){
  const f=v.field;
  const TW=v.tw||HS_TW, TH=v.th||HS_TH;
  const gridH=((HS_COLS-1)+(HS_ROWS-1))*TH/2 + TH;
  const gridW=((HS_COLS-1)+(HS_ROWS-1))*TW/2 + TW;
  return { cx:f.x, cy:f.y+gridH/2, hw:gridW/2+20, hh:gridH/2+12 };
}
function hsProp(ctx,k,x,y,s,alpha){
  const im=hsImg(k); if(!im||!im.complete||!im.naturalWidth) return;
  const w=im.width*s, h=im.height*s;
  ctx.save(); if(alpha!=null) ctx.globalAlpha=alpha;
  ctx.drawImage(im, x-w/2, y-h, w, h); ctx.restore();
}
function hsDiamond(ctx,cx,cy,hw,hh){
  ctx.beginPath();
  ctx.moveTo(cx, cy-hh); ctx.lineTo(cx+hw, cy); ctx.lineTo(cx, cy+hh); ctx.lineTo(cx-hw, cy); ctx.closePath();
}
function hsDrawProps(ctx, v, now, layer){
  const list = (v.props && v.props[layer]) || [];
  list.forEach(function(o, idx){
    if(o.anim==='sway'){
      const sw = Math.sin(now*1.1 + idx)*0.012;
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(sw); hsProp(ctx, o.k, 0, 0, o.s); ctx.restore();
    } else if(o.anim==='bob'){
      hsProp(ctx, o.k, o.x, o.y + Math.sin(now*1.6+idx)*1.6, o.s);
    } else {
      hsProp(ctx, o.k, o.x, o.y, o.s);
    }
  });
}
function hsDrawButterflies(ctx, v, now){
  const base = v.land ? {x:600,y:520} : {x:380,y:700};
  for(let i=0;i<3;i++){
    const t = now*(0.35+i*0.08) + i*2.1;
    const x = base.x + Math.sin(t*1.3)*180 + Math.cos(t*0.7+i)*70;
    const y = base.y + Math.cos(t*1.7+i)*60 + Math.sin(t*0.9)*30;
    const flap = Math.abs(Math.sin(now*14+i));
    ctx.save();
    ctx.translate(x,y);
    const col = ['#ffd25e','#ff9ec4','#c4a6ff'][i];
    ctx.fillStyle=col;
    ctx.beginPath(); ctx.ellipse(-3*flap-1, -1, 5*flap+1.5, 3.6, -0.5, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3*flap+1, -1, 5*flap+1.5, 3.6, 0.5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='rgba(80,60,40,.7)'; ctx.fillRect(-0.8,-2,1.6,4);
    ctx.restore();
  }
}
function hsDraw(){
  const cv = document.getElementById('hsCv'); if(!cv) return;
  const ctx = cv.getContext('2d');
  const v = HS.view; if(!v) return;
  const dpr = HS.dpr||1;
  const now = performance.now()/1000;
  ctx.setTransform(1,0,0,1,0,0);
  const edge = ctx.createLinearGradient(0,0,0,cv.height);
  edge.addColorStop(0,'#7fc058'); edge.addColorStop(1,'#5d9c40');
  ctx.fillStyle = edge; ctx.fillRect(0,0,cv.width,cv.height);
  ctx.save();
  ctx.setTransform(dpr*v.scale,0,0,dpr*v.scale, dpr*v.ox, dpr*v.oy);
  hsDrawGround(ctx, v, now);
  hsDrawPond(ctx, v, now);
  hsDrawProps(ctx, v, now, 'back');
  hsDrawBuildings(ctx, v, now);
  hsDrawField(ctx, v, now);
  hsDrawPen(ctx, v, now);
  hsDrawAnimals(ctx, v, now);
  hsDrawProps(ctx, v, now, 'front');
  hsDrawButterflies(ctx, v, now);
  ctx.restore();
}
function hsDrawGround(ctx, v, now){
  const W = v.W, H = v.H;
  // 草地底图
  const im = hsImg('grass');
  const g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#8ecb64'); g.addColorStop(0.5,'#7fc058'); g.addColorStop(1,'#66a746');
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  if(im && im.complete && im.naturalWidth){
    if(!HS._grassTile){
      const T = document.createElement('canvas'); const S = im.naturalWidth||640;
      T.width = T.height = S*2; const tc = T.getContext('2d');
      tc.drawImage(im,0,0,S,S);                       // 左上
      tc.save(); tc.translate(S*2,0); tc.scale(-1,1); tc.drawImage(im,0,0,S,S); tc.restore(); // 右上镜像
      tc.save(); tc.translate(0,S*2); tc.scale(1,-1); tc.drawImage(im,0,0,S,S); tc.restore(); // 左下镜像
      tc.save(); tc.translate(S*2,S*2); tc.scale(-1,-1); tc.drawImage(im,0,0,S,S); tc.restore(); // 右下
      HS._grassTile = T;
    }
    const pat = ctx.createPattern(HS._grassTile, 'repeat');
    if(pat){
      ctx.save(); ctx.globalAlpha = 0.88;
      const sc = 1.35; pat.setTransform && pat.setTransform(new DOMMatrix([sc,0,0,sc,0,0]));
      ctx.fillStyle = pat; ctx.fillRect(0,0,W,H); ctx.restore();
    }
  }
  // 四周柔和的暗角，让画面不那么"平"
  const vg = ctx.createRadialGradient(W*0.5, H*0.45, Math.min(W,H)*0.32, W*0.5, H*0.5, Math.max(W,H)*0.78);
  vg.addColorStop(0,'rgba(30,54,20,0)'); vg.addColorStop(1,'rgba(28,50,18,.30)');
  ctx.fillStyle = vg; ctx.fillRect(0,0,W,H);
  // 割草条纹
  ctx.save(); ctx.globalAlpha = 0.028; ctx.fillStyle = '#ffffff';
  for(let i=-4;i<16;i++){ ctx.beginPath(); ctx.moveTo(i*130,0); ctx.lineTo(i*130+70,0); ctx.lineTo(i*130+70+170,H); ctx.lineTo(i*130+170,H); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  // 草斑
  for(let i=0;i<90;i++){
    const h = hsHash('gp'+i);
    const x = (h%(W-20))+10, y = ((h>>>9)%(H-20))+10;
    const r = 26 + (h%48);
    ctx.fillStyle = i%3? 'rgba(190,232,150,.10)' : 'rgba(86,146,58,.09)';
    ctx.beginPath(); ctx.ellipse(x,y,r,r*0.42,0,0,Math.PI*2); ctx.fill();
  }
  // 草叶
  ctx.strokeStyle='rgba(72,132,50,.45)'; ctx.lineWidth=1.6; ctx.lineCap='round';
  for(let i=0;i<170;i++){
    const h = hsHash('bl'+i);
    const x = (h%(W-16))+8, y = 16 + ((h>>>11)%(H-30));
    const d = (h%7)-3;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo(x+d*0.6, y-5, x+d, y-10-(h%5)); ctx.stroke();
  }
  // 小白花
  for(let i=0;i<40;i++){
    const h=hsHash('fl'+i);
    const x=(h%(W-30))+15, y=24+((h>>>8)%(H-40));
    ctx.fillStyle= i%4? 'rgba(255,255,255,.72)':'rgba(255,226,120,.8)';
    ctx.beginPath(); ctx.arc(x,y,1.8,0,Math.PI*2); ctx.fill();
  }
}
function hsDrawPond(ctx, v, now){
  const p = v.pond;
  const im = hsImg('pond');
  const w = p.rx*2.42, h = im && im.naturalWidth ? w*im.height/im.width : p.ry*2.4;
  // 落地阴影（贴在草地上的软影，不跟水面一起动）
  ctx.save();
  ctx.fillStyle='rgba(46,66,28,.15)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + h*0.34, w*0.40, h*0.10, 0, 0, Math.PI*2); ctx.fill();
  ctx.restore();
  if(im && im.complete && im.naturalWidth){
    ctx.drawImage(im, p.x - w/2, p.y - h*0.52, w, h);
    /* ---- 水面动效：三层同心波纹 + 浮动波光 + 缓慢流过的柔光 ---- */
    const cx = p.x, cy = p.y - h*0.02, rw = w*0.30, rh = h*0.235;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI*2); ctx.clip();
    // 同心圆波纹：从池心不断扩散淡出，看起来水是活的
    for(let k=0;k<3;k++){
      const t = ((now*0.30 + k/3) % 1);
      ctx.globalAlpha = 0.30*(1-t);
      ctx.strokeStyle='rgba(255,255,255,.95)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw*(0.22 + 0.78*t), rh*(0.22 + 0.78*t)*0.9, 0, 0, Math.PI*2);
      ctx.stroke();
    }
    // 波光闪点
    for(let k=0;k<8;k++){
      const ph = now*0.9 + k*1.7;
      const px2 = cx + Math.sin(ph*0.8 + k)*rw*0.74;
      const py2 = cy + Math.cos(ph*1.1 + k*2.1)*rh*0.62;
      const s2 = 0.5 + 0.5*Math.sin(ph*2.3 + k*1.3);
      ctx.globalAlpha = 0.34*s2 + 0.06;
      ctx.fillStyle='rgba(255,255,255,.95)';
      ctx.beginPath(); ctx.ellipse(px2, py2, 5.5*s2 + 1.4, 1.4*s2 + 0.7, 0, 0, Math.PI*2); ctx.fill();
    }
    // 缓慢扫过的水面柔光
    ctx.globalAlpha = 0.13;
    const lg = ctx.createLinearGradient(cx - rw, cy - rh, cx + rw, cy + rh);
    const mid = 0.42 + 0.16*Math.sin(now*0.5);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(Math.max(0.05, Math.min(0.9, mid)), 'rgba(255,255,255,.9)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(cx - rw, cy - rh, rw*2, rh*2);
    ctx.restore();
    return;
  }
  // 兜底：素材没加载出来时画个简单水面
  const g = ctx.createRadialGradient(p.x-p.rx*0.28, p.y-p.ry*0.32, 8, p.x, p.y, p.rx);
  g.addColorStop(0,'#b6eefb'); g.addColorStop(0.55,'#63c0e0'); g.addColorStop(1,'#3a8fb8');
  ctx.fillStyle='rgba(226,210,170,.92)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx+14, p.ry+11, 0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=g;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0,0,Math.PI*2); ctx.fill();
}
function hsDrawPen(ctx, v, now){
  const p = v.pen, w = p.w, h = p.h;
  const A = { x:p.x,           y:p.y + h*0.30 };
  const B = { x:p.x + w*0.78,  y:p.y };
  const C = { x:p.x + w,       y:p.y + h*0.66 };
  const D = { x:p.x + w*0.22,  y:p.y + h };
  ctx.save();
  const g = ctx.createLinearGradient(A.x, A.y, D.x, D.y+h*0.2);
  g.addColorStop(0,'#cfbd8b'); g.addColorStop(0.5,'#bda578'); g.addColorStop(1,'#a68d63');
  ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); ctx.lineTo(C.x,C.y); ctx.lineTo(D.x,D.y); ctx.closePath();
  ctx.fillStyle=g; ctx.fill();
  ctx.strokeStyle='rgba(90,68,40,.26)'; ctx.lineWidth=2; ctx.stroke();
  ctx.strokeStyle='rgba(160,134,86,.5)'; ctx.lineWidth=1.4;
  for(let i=0;i<130;i++){
    const hh=hsHash('straw'+i), t=(hh%100)/100, u=((hh>>>7)%100)/100;
    const px = A.x + (B.x-A.x)*t + (D.x-A.x)*u;
    const py = A.y + (B.y-A.y)*t + (D.y-A.y)*u;
    ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(px+4,py-3); ctx.stroke();
  }
  for(let i=0;i<12;i++){
    const hh = hsHash('penfloor'+i), tt=(hh%100)/100, uu=((hh>>>7)%100)/100;
    const px = A.x + (B.x-A.x)*tt + (D.x-A.x)*uu;
    const py = A.y + (B.y-A.y)*tt + (D.y-A.y)*uu;
    ctx.fillStyle= i%3? 'rgba(150,126,80,.3)' : 'rgba(236,220,170,.5)';
    ctx.beginPath(); ctx.ellipse(px, py, 5+(hh%4), 3, 0,0,Math.PI*2); ctx.fill();
  }
  const edges = [[A,B],[B,C],[C,D],[D,A]];
  edges.forEach(function(e){
    const s0=e[0], s1=e[1];
    ctx.strokeStyle='rgba(90,66,40,.2)'; ctx.lineWidth=10;
    ctx.beginPath(); ctx.moveTo(s0.x, s0.y+6); ctx.lineTo(s1.x, s1.y+6); ctx.stroke();
    [[-9,'#c8955a'],[-16,'#b8834a']].forEach(function(d){
      const dy=d[0], col=d[1];
      ctx.strokeStyle='rgba(70,50,30,.28)'; ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y+dy+2); ctx.lineTo(s1.x, s1.y+dy+2); ctx.stroke();
      ctx.strokeStyle=col; ctx.lineWidth=5.5;
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y+dy); ctx.lineTo(s1.x, s1.y+dy); ctx.stroke();
      ctx.strokeStyle='rgba(255,232,192,.5)'; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(s0.x, s0.y+dy-1.5); ctx.lineTo(s1.x, s1.y+dy-1.5); ctx.stroke();
    });
  });
  edges.forEach(function(e){
    const s0=e[0], s1=e[1];
    const n = Math.max(3, Math.round(Math.hypot(s1.x-s0.x, s1.y-s0.y)/56));
    for(let i=0;i<=n;i++){
      const t=i/n, x=s0.x+(s1.x-s0.x)*t, y=s0.y+(s1.y-s0.y)*t;
      ctx.fillStyle='rgba(70,50,30,.2)'; ctx.fillRect(x-4, y-21, 9, 26);
      ctx.fillStyle='#a97c46'; ctx.fillRect(x-4, y-25, 8, 26);
      ctx.fillStyle='rgba(255,230,190,.5)'; ctx.fillRect(x-4, y-25, 2.4, 26);
      ctx.fillStyle='rgba(90,60,30,.35)'; ctx.fillRect(x-4, y-25, 8, 3);
    }
  });
  // 木槽 + 草堆
  hsProp(ctx,'trough', A.x + w*0.30, A.y + h*0.30, 0.85);
  hsProp(ctx,'hay', C.x - w*0.10, C.y - h*0.02, 0.72);
  hsProp(ctx,'hay', B.x + w*0.06, B.y + h*0.30, 0.46);
  hsProp(ctx,'rocks', C.x - w*0.30, C.y + h*0.10, 0.44);
  // 院里草簇
  ctx.strokeStyle='rgba(96,146,62,.5)'; ctx.lineWidth=1.6;
  for(let i=0;i<18;i++){
    const hh=hsHash('peng'+i), tt=0.12+((hh%100)/100)*0.72, uu=0.12+((hh>>>7)%100)/100*0.62;
    const px = A.x + (B.x-A.x)*tt + (D.x-A.x)*uu;
    const py = A.y + (B.y-A.y)*tt + (D.y-A.y)*uu;
    ctx.beginPath(); ctx.moveTo(px,py);
    ctx.quadraticCurveTo(px+1,py-4, px+((hh%5)-2), py-8); ctx.stroke();
  }
  ctx.restore();
}
function hsDrawBuildings(ctx, v, now){
  const barn = hsImg('barn'), shop = hsImg('workshop');
  if(barn && barn.complete && barn.naturalWidth){
    const w = barn.width*v.barn.s, h = barn.height*v.barn.s;
    ctx.save();
    ctx.fillStyle='rgba(44,60,26,.16)';
    ctx.beginPath(); ctx.ellipse(v.barn.x, v.barn.y + h*0.26, w*0.46, h*0.1, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
    ctx.drawImage(barn, v.barn.x - w/2, v.barn.y - h*0.72, w, h);
  } else if(shop && shop.complete){
    // 占位
  }
  if(shop && shop.complete && shop.naturalWidth){
    const w = shop.width*v.shop.s, h = shop.height*v.shop.s;
    ctx.save();
    ctx.fillStyle='rgba(44,60,26,.16)';
    ctx.beginPath(); ctx.ellipse(v.shop.x, v.shop.y + h*0.26, w*0.46, h*0.1, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
    ctx.drawImage(shop, v.shop.x - w/2, v.shop.y - h*0.72, w, h);
    // 烟
    ctx.save(); ctx.fillStyle='rgba(255,255,255,.35)';
    for(let i=0;i<3;i++){
      const t = (now*0.35 + i*0.33)%1;
      ctx.beginPath(); ctx.arc(v.shop.x - w*0.18 + Math.sin(t*6)*6, v.shop.y - h*0.66 - t*54, 8+t*14, 0, Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }
  // 谷仓招牌
  ctx.save();
  ctx.font='bold 15px system-ui,sans-serif'; ctx.textAlign='center';
  ctx.lineWidth=4; ctx.lineJoin='round'; ctx.strokeStyle='rgba(255,255,255,.9)';
  ctx.fillStyle='rgba(60,40,20,.55)';
  ctx.strokeText('粮仓 · 点开看库存', v.barn.x, v.barn.y + 96);
  ctx.strokeText('工坊 · 点开加工', v.shop.x, v.shop.y + 82);
  ctx.fillStyle='#5c4326';
  ctx.fillText('粮仓 · 点开看库存', v.barn.x, v.barn.y + 96);
  ctx.fillText('工坊 · 点开加工', v.shop.x, v.shop.y + 82);
  ctx.restore();
}
function hsDrawField(ctx, v, now){
  const s = hsState();
  const G = hsFieldGeom(v);
  const T = Math.max(10, Math.round(((v.th||HS_TH))*0.2));
  ctx.save();
  ctx.fillStyle='#6b4a2c';
  ctx.beginPath();
  ctx.moveTo(G.cx-G.hw, G.cy); ctx.lineTo(G.cx, G.cy+G.hh);
  ctx.lineTo(G.cx, G.cy+G.hh+T); ctx.lineTo(G.cx-G.hw, G.cy+T); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#5a3d24';
  ctx.beginPath();
  ctx.moveTo(G.cx, G.cy+G.hh); ctx.lineTo(G.cx+G.hw, G.cy);
  ctx.lineTo(G.cx+G.hw, G.cy+T); ctx.lineTo(G.cx, G.cy+G.hh+T); ctx.closePath(); ctx.fill();
  for(let i=0;i<16;i++){
    const hh=hsHash('ts'+i);
    const t=((hh%100)/100)*0.9+0.05;
    ctx.fillStyle='rgba(120,92,58,.5)';
    ctx.beginPath(); ctx.ellipse(G.cx-G.hw*t, G.cy+G.hh*t+T*0.45, 7, 4, 0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(G.cx+G.hw*t, G.cy+G.hh*(1-t)+T*0.45, 7, 4, 0,0,Math.PI*2); ctx.fill();
  }
  const soil = ctx.createLinearGradient(G.cx, G.cy-G.hh, G.cx, G.cy+G.hh);
  soil.addColorStop(0,'#9a7550'); soil.addColorStop(0.5,'#83603e'); soil.addColorStop(1,'#6d4c2f');
  hsDiamond(ctx, G.cx, G.cy, G.hw, G.hh);
  ctx.fillStyle=soil; ctx.fill();
  for(let i=0;i<90;i++){
    const hh=hsHash('soil'+i);
    const a=((hh%100)/100), b=((hh>>>9)%100)/100;
    const px=G.cx + (a-b)*G.hw, py=G.cy + (a+b)*G.hh;
    ctx.fillStyle= i%2? 'rgba(170,138,96,.28)':'rgba(70,48,28,.2)';
    ctx.beginPath(); ctx.ellipse(px, py, 3+(hh%3), 1.8, 0,0,Math.PI*2); ctx.fill();
  }
  ctx.strokeStyle='rgba(96,150,64,.8)'; ctx.lineWidth=7; ctx.lineJoin='round';
  hsDiamond(ctx, G.cx, G.cy-2, G.hw*0.985, G.hh*0.985); ctx.stroke();
  [[-1,0],[1,0],[0,1]].forEach(function(a){
    const x=G.cx+a[0]*G.hw*0.96, y=G.cy+a[1]*G.hh*0.96;
    ctx.fillStyle='#8a6438'; ctx.fillRect(x-4, y-6, 8, 20);
    ctx.fillStyle='rgba(255,220,170,.4)'; ctx.fillRect(x-4, y-6, 2.4, 20);
  });
  ctx.restore();

  for(let i=0;i<s.plots.length;i++){
    const pl = s.plots[i], p = hsPlotCenter(i);
    const hw2 = ((v.tw||HS_TW)-8)/2;
    hsDrawTile(ctx, p, pl, i, now);
    if(pl.st===2){
      const c = HS_CROPS[pl.c];
      const pct = hsPlotPct(pl);
      const ready = pct>=1;
      const stg = hsCropStage(pct);
      const im = hsImg(ready ? c.art : c.art + '_' + stg.i);
      const grow = ready ? 1 : stg.s;
      const bob = ready ? Math.sin(now*2.6 + i)*2.6 : Math.sin(now*1.8 + i*1.7)*0.9;
      const stageIn = ready ? 1 : 1;
      const ch = ((HS.view&&HS.view.th)||HS_TH)*1.30*grow;
      if(im && im.complete && im.naturalWidth){
        const baseH = ((HS.view&&HS.view.th)||HS_TH)*1.30;
        const h = baseH*grow, w = im.width/im.height*h;
        ctx.save();
        ctx.globalAlpha = 0.74 + 0.26*Math.min(1, pct*1.8);
        ctx.fillStyle='rgba(40,60,20,.2)';
        ctx.beginPath(); ctx.ellipse(p.x, p.y+5, w*0.34, 8, 0, 0, Math.PI*2); ctx.fill();
        ctx.drawImage(im, p.x-w/2, p.y+((HS.view&&HS.view.th)||HS_TH)*0.12-h+bob, w, h);
        ctx.restore();
      }
      if(ready){
        const pulse = 0.86 + 0.14*Math.sin(now*4+i);
        const bx = p.x + hw2*0.52, by = p.y - ch*0.9;
        ctx.save(); ctx.globalAlpha = pulse;
        ctx.beginPath(); ctx.arc(bx, by, 9.5, 0, Math.PI*2);
        ctx.fillStyle='rgba(255,255,255,.95)'; ctx.fill();
        ctx.strokeStyle='rgba(255,186,52,1)'; ctx.lineWidth=2; ctx.stroke();
        ctx.fillStyle='#f0a215'; ctx.font='11px system-ui'; ctx.textAlign='center';
        ctx.fillText('✦', bx, by+4);
        ctx.restore();
      }
    }
  }
}
function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y); ctx.closePath();
}
function hsDrawTile(ctx, p, pl, i, now){
  const vv = HS.view || {};
  const w = (vv.tw||HS_TW) - 8, h = (vv.th||HS_TH) - 6;
  const hw = w/2, hh = h/2, T = Math.max(5, Math.round(h*0.09));
  const locked = pl.st===0;
  ctx.save();
  ctx.fillStyle='rgba(50,64,26,.18)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y+7, hw*0.96, hh*0.9, 0,0,Math.PI*2); ctx.fill();
  if(!locked){
    ctx.fillStyle='#5a3d22';
    ctx.beginPath(); ctx.moveTo(p.x-hw, p.y); ctx.lineTo(p.x, p.y+hh);
    ctx.lineTo(p.x, p.y+hh+T); ctx.lineTo(p.x-hw, p.y+T); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#4a3119';
    ctx.beginPath(); ctx.moveTo(p.x, p.y+hh); ctx.lineTo(p.x+hw, p.y);
    ctx.lineTo(p.x+hw, p.y+T); ctx.lineTo(p.x, p.y+hh+T); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(p.x, p.y-hh); ctx.lineTo(p.x+hw, p.y); ctx.lineTo(p.x, p.y+hh); ctx.lineTo(p.x-hw, p.y); ctx.closePath();
  if(locked){
    const lg = ctx.createLinearGradient(p.x,p.y-hh,p.x,p.y+hh);
    lg.addColorStop(0,'#8cbb62'); lg.addColorStop(1,'#6d9c47');
    ctx.fillStyle=lg; ctx.fill();
    ctx.strokeStyle='rgba(70,100,50,.45)'; ctx.lineWidth=1.4; ctx.stroke();
    for(let k=0;k<6;k++){
      const hh2 = hsHash('weed'+i+k);
      const wx = p.x + ((hh2%44)-22), wy = p.y + ((hh2>>>6)%20)-10;
      ctx.strokeStyle='rgba(56,92,40,.85)'; ctx.lineWidth=1.8;
      ctx.beginPath(); ctx.moveTo(wx,wy); ctx.quadraticCurveTo(wx+2,wy-6, wx+((hh2%5)-2), wy-11); ctx.stroke();
    }
    ctx.fillStyle='rgba(186,186,176,.95)';
    ctx.beginPath(); ctx.ellipse(p.x+18, p.y+7, 7, 4.4, 0,0,Math.PI*2); ctx.fill();
    const cost = hsPlowCostAt(i);
    const label = '开新田 '+(cost==null?'—':cost);
    ctx.font='bold 11px system-ui,sans-serif'; ctx.textAlign='center';
    const tw = ctx.measureText(label).width+18;
    roundRect(ctx, p.x-tw/2, p.y-9, tw, 18, 9);
    ctx.fillStyle='rgba(238,232,214,.92)'; ctx.fill();
    ctx.fillStyle='#7a5a2f'; ctx.fillText(label, p.x, p.y+4);
  } else {
    const ready = hsPlotReady(pl);
    const g = ctx.createLinearGradient(p.x, p.y-hh, p.x, p.y+hh);
    if(pl.st===2){ g.addColorStop(0,'#7b5735'); g.addColorStop(1,'#543a24'); }
    else { g.addColorStop(0,'#9a7048'); g.addColorStop(1,'#6b4c2c'); }
    ctx.fillStyle=g; ctx.fill();
    ctx.strokeStyle='rgba(50,34,20,.5)'; ctx.lineWidth=1.4; ctx.stroke();
    ctx.strokeStyle='rgba(40,26,14,.26)'; ctx.lineWidth=1.6;
    for(let k=-1;k<=1;k++){
      ctx.beginPath();
      ctx.moveTo(p.x + k*hw*0.34 - hw*0.5, p.y + k*hh*0.34);
      ctx.lineTo(p.x + k*hw*0.34 + hw*0.5, p.y + k*hh*0.34);
      ctx.stroke();
    }
    for(let k=0;k<8;k++){
      const hh2=hsHash('tb'+i+k);
      ctx.fillStyle= k%2?'rgba(176,144,102,.4)':'rgba(60,40,24,.26)';
      ctx.beginPath(); ctx.ellipse(p.x+((hh2%w)-hw*0.7), p.y+((hh2>>>7)%(h-10))-hh*0.5, 2.6, 1.6, 0,0,Math.PI*2); ctx.fill();
    }
    if(pl.w){
      ctx.fillStyle='rgba(40,30,20,.24)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y-hh+3); ctx.lineTo(p.x+hw-4, p.y); ctx.lineTo(p.x, p.y+hh-3); ctx.lineTo(p.x-hw+4, p.y); ctx.closePath(); ctx.fill();
    }
    if(pl.st===1){
      ctx.font='bold 22px system-ui'; ctx.textAlign='center';
      ctx.fillStyle='rgba(255,240,210,.55)';
      ctx.fillText('+', p.x, p.y+8);
    } else if(!ready){
      const pct = hsPlotPct(pl);
      const bw = 62;
      roundRect(ctx, p.x-bw/2, p.y+15, bw, 7, 3.5);
      ctx.fillStyle='rgba(0,0,0,.3)'; ctx.fill();
      roundRect(ctx, p.x-bw/2, p.y+15, Math.max(3,bw*pct), 7, 3.5);
      ctx.fillStyle='#9ade68'; ctx.fill();
    }
  }
  ctx.restore();
}
function hsDrawAnimals(ctx, v, now){
  const s = hsState();
  const p = v.pen;
  const order = [0,1,2,3].filter(i=>s.pens[i].a);
  order.sort((a,b)=>{
    const A=hsAnimalState(a), B=hsAnimalState(b);
    return (A.y + (A.x*0.2)) - (B.y + (B.x*0.2));
  });
  for(const i of order){
    const pen = s.pens[i]; if(!pen.a) continue;
    const a = HS_ANIMALS[pen.a];
    if(!pen.b) pen.b = pen.t || Date.now();
    const age = Date.now() - pen.b;
    const stg = age < a.ms*0.9 ? 1 : (age < a.ms*2.2 ? 2 : 0);
    const readyNow = hsPenReady(pen);
    // 四个阶段：幼崽(_1)/生长(_2)/成熟(原图)/收获(_3 产出态)
    const im = (readyNow && hsImg(a.art + '_3')) ? hsImg(a.art + '_3') : hsImg(stg ? a.art + '_' + stg : a.art);
    const growS = readyNow ? 1 : (stg===1 ? 0.62 : (stg===2 ? 0.84 : 1));
    const st = hsAnimalState(i);
    // 游走：在栅栏椭圆内
    st.t += 0.016;
    if(st.t > 2.4 + (i%3)){
      st.t = 0;
      st.vx = (Math.random()-0.5)*0.22; st.vy = (Math.random()-0.5)*0.12;
      st.dir = st.vx >= 0 ? 1 : -1;
    }
    st.x = Math.max(0.18, Math.min(0.80, st.x + st.vx*0.016));
    st.y = Math.max(0.26, Math.min(0.74, st.y + st.vy*0.016));
    if(st.x<=0.19||st.x>=0.79) st.vx *= -1;
    const cx = p.x + 0.06*p.w + st.x*0.82*p.w;
    const cy = p.y + 0.16*p.h + st.y*0.80*p.h;
    const ready = hsPenReady(pen);
    const hop = Math.abs(Math.sin(now*3 + i*2))*3.2;
    if(im && im.complete && im.naturalWidth){
      const h = 124*a.sz*growS, w = im.width/im.height*h;
      ctx.save();
      ctx.fillStyle='rgba(40,60,25,.18)';
      ctx.beginPath(); ctx.ellipse(cx, cy+4, w*0.33, 7, 0, 0, Math.PI*2); ctx.fill();
      ctx.translate(cx, cy - hop);
      ctx.scale(st.dir, 1);
      if(!pen.fed){
        // 饿了：稍微暗淡
        ctx.globalAlpha = 0.85;
      }
      ctx.drawImage(im, -w/2, -h, w, h);
      ctx.restore();
    }
    // 产出气泡
    if(ready){
      const bob = Math.sin(now*3+i)*3;
      ctx.save();
      roundRect(ctx, cx-24, cy-104+bob, 48, 30, 14);
      ctx.fillStyle='rgba(255,255,255,.95)'; ctx.fill();
      ctx.strokeStyle='rgba(255,190,60,.9)'; ctx.lineWidth=1.6; ctx.stroke();
      const pim = hsImg(a.prod);
      if(pim && pim.complete && pim.naturalWidth){
        const ih = 20, iw = pim.width/pim.height*ih;
        ctx.drawImage(pim, cx-iw/2, cy-91+bob, iw, ih);
      } else {
        ctx.font='16px system-ui'; ctx.textAlign='center';
        ctx.fillText((HS_ITEMS[a.prod].nm||'?').slice(0,1), cx, cy-83+bob);
      }
      ctx.restore();
    } else if(!pen.fed){
      ctx.save(); ctx.font='13px system-ui'; ctx.textAlign='center';
      ctx.fillStyle='rgba(255,255,255,.9)'; ctx.fillText('🍽️', cx+22, cy-86); ctx.restore();
    }
  }
}
function hsDrawSigns(ctx, v, now){
  // 现在提示都放在 HUD 上，这里留空（保留函数便于以后加指示牌）
}

/* ---------- 面板（HTML） ---------- */
function hsRenderHud(){
  const s = hsState();
  const ripe = s.plots.filter(hsPlotReady).length;
  const pens = s.pens.filter(hsPenReady).length;
  const left = hsStealLeft();
  const hud = document.getElementById('hsHud');
  if(!hud) return;
  hud.innerHTML = `
    <div class="hs-hud-left">
      <div class="hs-title">我的农场</div>
      <div class="hs-pill hs-coin"><i class="jadecoin"></i>${s.coin||0}</div>
      <div class="hs-pill">可摘 ${ripe}</div>
      <div class="hs-pill">可收 ${pens}</div>
      <div class="hs-pill">偷菜 ${left}/${HS_STEAL_MAX}</div>
    </div>
    <div class="hs-hud-right">
      <button class="hs-btn ${hsQuestClaimable()?'hot':''}" data-hs="quest">委托${hsQuestClaimable()?(' '+hsQuestClaimable()):''}</button>
      <button class="hs-btn" data-hs="neighbor">邻居家</button>
      <button class="hs-btn" data-hs="craft">工坊</button>
      <button class="hs-btn" data-hs="ranch">牧场</button>
      <button class="hs-btn" data-hs="bag">仓库</button>
      <button class="hs-btn" data-hs="shop">商店</button>
    </div>`;
}
function hsRenderBar(){
  const bar = document.getElementById('hsBar'); if(!bar) return;
  bar.innerHTML = `
    <button class="hs-act" data-hs="seed">播种</button>
    <button class="hs-act" data-hs="water">一键浇水</button>
    <button class="hs-act orange" data-hs="harvest">一键收获</button>
    <button class="hs-act" data-hs="plow">开新田</button>
    <button class="hs-act" data-hs="help">玩法</button>`;
}
function hsRenderPanel(){
  hsRenderHud();
  const p = document.getElementById('hsPanel');
  if(p && p.dataset.open) hsOpenPanel(p.dataset.open);
}

function hsOpenPanel(kind, extra){
  const p = document.getElementById('hsPanel'); if(!p) return;
  const keepSame = (p.dataset.open === kind) && p.classList.contains('show');
  const keepScroll = keepSame ? p.scrollTop : 0;
  p.dataset.open = kind; p.classList.add('show');
  const s = hsState();
  let html = '';
  if(kind==='seed'){
    html = `<div class="hs-p-head"><b>种子袋</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-p-sub">点一种种子，再点空地播种；直接点也能自动找第一块空地。</div>
      <div class="hs-seeds">${Object.entries(HS_CROPS).map(([k,c])=>`
        <button class="hs-seed" data-hsseed="${k}" ${hsCoin()<c.seed?'disabled':''}>
          <span class="ic">${hsIco(k,26)}</span>
          <b>${c.nm}</b>
          <small>${Math.round(c.ms/60000*10)/10} 分钟 · 产 ${c.out}</small>
          <em>玉币 ${c.seed}</em>
        </button>`).join('')}</div>`;
  } else if(kind==='bag'){
    const keys = Object.keys(s.inv).filter(k=>s.inv[k]>0);
    html = `<div class="hs-p-head"><b>粮仓</b><button class="hs-x" data-hsclose="1">✕</button></div>
      ${keys.length? `<div class="hs-grid2">${keys.map(k=>`<div class="hs-item"><span>${HS_ITEMS[k]?hsIco(k,26):'?'}</span><b>${HS_ITEMS[k]?HS_ITEMS[k].nm:k}</b><em>×${s.inv[k]}</em></div>`).join('')}</div>`
        : `<div class="hs-empty">还什么都没有，去种点东西吧</div>`}
      <div class="hs-p-foot">
        <button class="btn sm" data-hssell="all" ${keys.length?'':'disabled'}>全部卖成玉币</button>
        <span class="small">卖出后无法撤回，留够工坊用料才好</span>
      </div>`;
  } else if(kind==='shop'){
    const st = hsShopState();
    html = `<div class="hs-p-head"><b>家园商店</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-p-sub">用富余的玉币换素材：<b>玉币的主用途仍是扩建家园</b>，这里只消化多出来的部分。每周一 0 点刷新。</div>
      <div class="hs-shopbar"><span class="jade-pill"><i class="jadecoin"></i><b>${D.jade||0}</b></span>
        <span class="small">本周已换 ${Object.keys(st.n).reduce((a,k)=>a+st.n[k],0)} 次</span></div>
      <div class="hs-shoplist">${HS_SHOP.map(it=>{
        const left = hsShopLeft(it), can = left>0 && (D.jade||0) >= it.price;
        const _iid = (typeof ITEM_BY_KEY!=='undefined' && ITEM_BY_KEY[it.id] ? ITEM_BY_KEY[it.id].id : '');
        const _src = (typeof ART_ITEM!=='undefined' && _iid && ART_ITEM[_iid]) ? ART_ITEM[_iid] : '';
        return `<div class="hs-shoprow ${left?'':'out'}">
          <span class="ic">${_src?`<img class="hsico" src="${_src}" style="width:26px;height:26px" alt="">`:`<b style="font-size:16px">${it.nm.slice(0,1)}</b>`}</span>
          <div class="st"><b>${it.nm} ×${it.qty}</b><small>${it.ds}</small>
            <em>本周还可换 ${left}/${it.cap}</em></div>
          <button class="hs-buy2" data-hsshopbuy="${it.id}" ${can?'':'disabled'}>
            <i class="jadecoin"></i>${it.price}</button>
        </div>`;}).join('')}</div>
      <div class="hs-p-foot"><span class="small">换来的素材直接进背包，不进家园仓库；抽卡券不在本店售卖。</span></div>`;
  } else if(kind==='craft'){
    html = `<div class="hs-p-head"><b>工坊</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-p-sub">两口锅同时开工，离线也算时间。</div>
      <div class="hs-jobs">${s.craft.length? s.craft.map((j,i)=>{
        const r=HS_RECIPES[j.r], left=j.t0+r.ms-Date.now(), done=left<=0;
        return `<div class="hs-job ${done?'done':''}">
          <span class="ic">${hsIco(j.r,26)}</span>
          <div class="jt"><b>${r.nm}</b><small>${done?'可以取了':'还要 '+fmtMs(left)}</small>
            <div class="hs-bar"><i style="width:${Math.min(100,Math.round((Date.now()-j.t0)/r.ms*100))}%"></i></div></div>
          <button class="btn sm ${done?'orange':'ghost'}" data-hstake="${i}" ${done?'':'disabled'}>取出</button>
        </div>`;}).join('') : `<div class="hs-empty">锅是空的</div>`}</div>
      <div class="hs-recipes">${Object.entries(HS_RECIPES).map(([k,r])=>{
        const can = Object.keys(r.need).every(x=>hsInv(x)>=r.need[x]);
        return `<button class="hs-recipe" data-hscraft="${k}" ${can?'':'disabled'}>
          <span class="ic">${hsIco(k,26)}</span><b>${r.nm}</b>
          <small>${Object.entries(r.need).map(([x,n])=>`${HS_ITEMS[x].nm}×${n}`).join(' + ')}</small>
          <em>→ ${Object.entries(r.out).map(([x,n])=>`${HS_ITEMS[x].nm}×${n}`).join(' ')} · ${fmtMs(r.ms)}</em>
        </button>`;}).join('')}</div>`;
  } else if(kind==='ranch'){
    html = `<div class="hs-p-head"><b>牧场</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-p-sub">喂饱了产量翻倍；点动物也能摸摸它。</div>
      <div class="hs-pens">${s.pens.map((pen,i)=>{
        const a=HS_ANIMALS[pen.a];
        if(!a){
          const cost = HS_PEN_COST[i];
          return `<div class="hs-pen empty">
            <div class="pe-t">动物栏 ${i+1}</div>
            <div class="pe-s">${cost? ('修好要 玉币 '+cost) : '空着'}</div>
            <div class="pe-b">
              ${cost? `<button class="btn ghost sm" data-hspen="${i}">修动物栏</button>`:''}
              ${i===0||s.pens[i-1].a? Object.keys(HS_ANIMALS).map(k=>`<button class="hs-buy" data-hsanimal="${i}:${k}">${hsIco(HS_ANIMALS[k].prod,18)}${HS_ANIMALS[k].nm} 玉币${HS_ANIMALS[k].price}</button>`).join('') : '<span class="small">先养上前一栏</span>'}
            </div>
          </div>`;
        }
        const ready = hsPenReady(pen), left = hsPenLeft(pen);
        return `<div class="hs-pen">
          <div class="pe-t">${a.nm} ${pen.fed?'（吃饱了）':'（饿着）'}</div>
          <div class="pe-s">${ready? '有东西可以收了' : ('还要 '+fmtMs(left))}</div>
          <div class="hs-bar"><i style="width:${ready?100:Math.min(100,Math.round((Date.now()-pen.t)/a.ms*100))}%"></i></div>
          <div class="pe-b">
            <button class="btn sm ${ready?'orange':''}" data-hscollect="${i}" ${ready?'':'disabled'}>收 ${HS_ITEMS[a.prod].nm}</button>
            <button class="btn ghost sm" data-hsfeed="${i}">喂饲料</button>
          </div>
        </div>`;
      }).join('')}</div>`;
  } else if(kind==='neighbor'){
    const nid = extra;
    if(!nid){
      html = `<div class="hs-p-head"><b>邻居家</b><button class="hs-x" data-hsclose="1">✕</button></div>
        <div class="hs-p-sub">每天能摘 ${HS_STEAL_MAX} 次别人的菜，摘到的东西直接进你粮仓。</div>
        <div class="hs-nbs">${HS_NEIGHBORS.map(nb=>{
          const rec = hsNeighborFarm(nb.id);
          const ripe = rec.plots.filter(p=>!p.got && Date.now()>=p.t+HS_CROPS[p.c].ms).length;
          return `<button class="hs-nb" data-hsnb="${nb.id}">
            <span class="nb-ava">${heroFace((HERO_MAP[nb.id]||{}), 'sm') || '邻居'}</span>
            <span class="nb-main"><b>${nb.nm}</b><small>${nb.tag}</small></span>
            <span class="nb-tag">${ripe? ('可摘 '+ripe) : '都在长'}</span>
          </button>`;}).join('')}</div>
        <div class="hs-p-foot small">偷菜有概率被看家狗发现；被偷的邻居也会来你家转一圈</div>`;
    } else {
      const nb = HS_NEIGHBORS.find(x=>x.id===nid) || HS_NEIGHBORS[0];
      const rec = hsNeighborFarm(nid);
      html = `<div class="hs-p-head"><b>${nb.nm} 的农场</b><button class="hs-x" data-hsclose="1">✕</button></div>
        <div class="hs-p-sub">${nb.tag} · 今天还能摘 ${hsStealLeft()} 次</div>
        <div class="hs-nbgrid">${rec.plots.map((pl,i)=>{
          const c=HS_CROPS[pl.c], left=pl.t+c.ms-Date.now(), ready=left<=0;
          return `<button class="hs-nbc ${ready&&!pl.got?'ready':''}" ${(!ready||pl.got)?'disabled':''} data-hssteal="${nid}:${i}">
            <span class="ic">${hsIco(pl.c,26)}</span><b>${c.nm}</b>
            <small>${pl.got? '已摘过' : ready? '可以摘' : fmtMs(left)}</small>
          </button>`;}).join('')}</div>
        <div class="hs-p-foot"><button class="btn sm ghost" data-hsnb="1">← 换一家</button></div>`;
    }
  } else if(kind==='quest'){
    const qs = s.quest.ids.map(id=>hsQuestDef(id));
    const doneN = s.quest.ids.filter(id=>s.quest.claimed[id]).length;
    html = `<div class="hs-p-head"><b>家园委托</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-p-sub">每天 ${qs.length} 件，做完领玉币；玉币用来开荒、买种子、买动物、修动物栏。</div>
      <div class="hs-quests">${qs.map(q=>{
        const prog = hsQuestProg(q.id), ok = prog>=q.need, got = s.quest.claimed[q.id];
        return `<div class="hs-q ${got?'got':(ok?'done':'')}">
          <span class="q-ic">${artBadge(q.nm)}</span>
          <div class="q-main">
            <b>${q.nm}</b><small>${q.tip}</small>
            <div class="hs-bar"><i style="width:${Math.min(100,Math.round(prog/q.need*100))}%"></i></div>
            <small class="q-prog">${prog}/${q.need} · 奖 玉币 ${q.coin}</small>
          </div>
          ${got? '<span class="q-tag">已领</span>' : `<button class="btn sm ${ok?'orange':'ghost'}" data-hsq="${q.id}" ${ok?'':'disabled'}>领取</button>`}
        </div>`;}).join('')}</div>
      <div class="hs-p-foot small">今日已领 ${doneN}/${qs.length} · 明天 0 点刷新 · 现有的 ${s.coin||0} 玉币</div>`;
  } else if(kind==='help'){
    html = `<div class="hs-p-head"><b>家园玩法</b><button class="hs-x" data-hsclose="1">✕</button></div>
      <div class="hs-help">
        <p><b>农田</b>：荒地花玉币开新田；点空地选种子；作物会从幼苗长到成熟，熟了头上冒「可摘」。浇一次水催熟 12%，收成还会多给。</p>
        <p><b>牧场</b>：动物栏养鸡鸭羊牛，它们会在圈里溜达。喂饲料产量翻倍；点动物能摸一摸。</p>
        <p><b>工坊</b>：玉米+白菜配饲料；麦子磨面粉、面粉+蛋烤面包；草莓+南瓜熬果酱；羊毛纺线。做好的东西在「仓库」里卖玉币。</p>
        <p><b>邻居</b>：每天 5 次去邻居家摘熟菜，18% 概率被狗发现。邻居也会来回访，可能留下饲料，也可能顺手摘你一颗。</p>
        <p><b>玉币</b>：收获作物、摘邻居的菜会掉一点；主要靠「委托」每天领。开荒、种子、动物、动物栏都花玉币，不用动你的玉币。</p>
        <p class="small">所有计时都按真实时间走，关掉游戏也在长。</p>
      </div>`;
  }
  p.innerHTML = html;
  if(keepSame) p.scrollTop = keepScroll;
}
function fmtMs(ms){
  ms = Math.max(0, ms);
  const s = Math.ceil(ms/1000);
  if(s < 60) return s+' 秒';
  const m = Math.floor(s/60), ss = s%60;
  if(m < 60) return m+' 分'+(ss?(' '+ss+' 秒'):'');
  return Math.floor(m/60)+' 时 '+(m%60)+' 分';
}

/* ---------- 事件 ---------- */
function hsBind(){
  const wrap = document.getElementById('hsWrap'); if(!wrap || wrap.dataset.bound) return;
  wrap.dataset.bound = '1';
  wrap.addEventListener('click', e=>{
    const t = e.target.closest('[data-hs],[data-hsclose],[data-hsseed],[data-hscraft],[data-hstake],[data-hscollect],[data-hsfeed],[data-hsanimal],[data-hspen],[data-hsnb],[data-hssteal],[data-hssell],[data-hsq],[data-hsshopbuy]');
    if(!t) return;
    const d = t.dataset;
    if(d.hsclose){ const p=document.getElementById('hsPanel'); p.classList.remove('show'); p.dataset.open=''; return; }
    if(d.hsq){ hsQuestClaim(d.hsq); return; }
    if(d.hsshopbuy){ hsShopBuy(d.hsshopbuy); return; }
    if(d.hs==='seed'||d.hs==='water'||d.hs==='harvest'||d.hs==='plow'||d.hs==='help'||d.hs==='bag'||d.hs==='craft'||d.hs==='ranch'||d.hs==='neighbor'||d.hs==='quest'||d.hs==='shop'){
      const k = d.hs;
      if(k==='water'){ hsWaterAll(); hsRenderHud(); return; }
      if(k==='harvest'){ hsHarvestAll(); hsRenderHud(); return; }
      if(k==='plow'){
        const idx = hsState().plots.findIndex(p=>p.st===0);
        if(idx<0){ toast('地都开新田完了'); return; }
        hsPlow(idx); return;
      }
      hsOpenPanel(k); return;
    }
    if(d.hsnb){ if(d.hsnb==='1') hsOpenPanel('neighbor'); else hsOpenPanel('neighbor', d.hsnb); return; }
    if(d.hsseed){ hsPlantAuto(d.hsseed); hsRenderHud(); return; }
    if(d.hscraft){ hsCraftStart(d.hscraft); return; }
    if(d.hstake){ hsCraftTake(+d.hstake); return; }
    if(d.hscollect){ hsCollectPen(+d.hscollect); hsRenderPanel(); return; }
    if(d.hsfeed){ hsFeedPen(+d.hsfeed); hsRenderPanel(); return; }
    if(d.hspen){ hsBuildPen(+d.hspen); hsRenderPanel(); return; }
    if(d.hsanimal){ const [i,k]=d.hsanimal.split(':'); hsBuyAnimal(+i,k); hsRenderPanel(); return; }
    if(d.hssteal){ const [nid,i]=d.hssteal.split(':'); hsSteal(nid,+i); hsOpenPanel('neighbor', nid); return; }
    if(d.hssell){
      const s=hsState(); let sum=0, n=0;
      Object.keys(s.inv).forEach(k=>{ const it=HS_ITEMS[k]; if(!it) return; sum += it.val*s.inv[k]; n+=s.inv[k]; });
      if(!sum){ toast('没有可卖的'); return; }
      D.gems += sum; s.inv = {}; hsSave(); hsRenderPanel(); toast('卖了 '+n+' 份，得 '+sum+' 玉币');
      return;
    }
  });
  const cv = document.getElementById('hsCv');
  cv.addEventListener('click', e=>{
    const r = cv.getBoundingClientRect();
    const hit = hsPick(e.clientX-r.left, e.clientY-r.top);
    if(!hit){ hsCloseIfOpen(); return; }
    if(hit.t==='plot') hsTapPlot(hit.i);
    else if(hit.t==='animal') hsTapAnimal(hit.i);
    else if(hit.t==='barn') hsOpenPanel('bag');
    else if(hit.t==='shop') hsOpenPanel('craft');
    else if(hit.t==='pen') hsOpenPanel('ranch');
  });
  // 长按/右键：地块详情
  cv.addEventListener('contextmenu', e=>{ e.preventDefault(); });
  window.addEventListener('resize', ()=>{ if(document.getElementById('hsWrap')){ hsOpts(); hsLayout(); } });
}
function hsCloseIfOpen(){ const p=document.getElementById('hsPanel'); if(p){ p.classList.remove('show'); p.dataset.open=''; } }
function hsTapPlot(i){
  const s=hsState(), pl=s.plots[i];
  if(pl.st===0){ hsPlow(i); return; }
  if(pl.st===1){ hsOpenPanel('seed', i); hsState().selPlot = i; return; }
  if(hsPlotReady(pl)){ hsHarvest(i); hsRenderHud(); return; }
  // 生长中：详情
  const c=HS_CROPS[pl.c], left=hsPlotLeft(pl), pct=Math.round(hsPlotPct(pl)*100);
  modal(`<h2>${hsIco(pl.c,26)} ${c.nm}</h2>
    <div class="hs-cost">成熟度 <b>${pct}%</b> · 还要 <b>${fmtMs(left)}</b></div>
    <div class="hs-bar big"><i style="width:${pct}%"></i></div>
    <p class="small">${pl.w? '已经浇过水（催熟 12%，收成 +1）':'浇一次水：催熟 12%，收成多 1 个'}</p>
    <div class="row mt16">
      <button class="btn secondary" onclick="closeModal()">关闭</button>
      ${pl.w?'':`<button class="btn" id="hsWaterOne">浇水</button>`}
      <button class="btn orange" id="hsRipenAll">立刻成熟</button>
    </div>`);
  const wb = document.getElementById('hsWaterOne');
  if(wb) wb.onclick = ()=>{ hsWater(i); closeModal(); };
  const rb = document.getElementById('hsRipenAll');
  if(rb) rb.onclick = ()=>{
    const cost = 4;
    if(D.gems < cost){ toast('催熟要 '+cost+' 玉币（点券体系的玉币）'); return; }
    D.gems -= cost; pl.t = Date.now() - c.ms + 1; hsSave(); closeModal(); toast('作物立刻成熟了');
  };
}
function hsTapAnimal(i){
  const s=hsState(), pen=s.pens[i], a=HS_ANIMALS[pen.a];
  if(!a) return;
  const st = HS_ANIMALS[pen.a];
  if(hsPenReady(pen)){ hsCollectPen(i); hsRenderHud(); return; }
  hsPopText(hsPenSpot(i).x, hsPenSpot(i).y-40, '摸摸', '#e0567a');
  hsTickRev('pet',1);
  st.pet = (st.pet||0)+1;
  if(Math.random()<0.2){ hsInvAdd('feed',1); toast(a.nm+' 蹭了蹭你，掉了一点饲料'); }
}
function hsPlantAuto(k){
  const s = hsState();
  const target = (typeof s.selPlot === 'number' && s.plots[s.selPlot] && s.plots[s.selPlot].st===1) ? s.selPlot : s.plots.findIndex(p=>p.st===1);
  if(target < 0){ toast('没有空地，先开新田'); return; }
  if(hsPlant(target, k)){ s.selPlot = null; hsRenderHud(); }
}

/* ---------- 页面 ---------- */
PAGES.hs = function(){
  renderTop('家园 · 农场', true);
  const pg = document.getElementById('page_hs');
  const s = hsState();
  hsNeighborBack();
  pg.innerHTML = `
    <div class="hs-wrap" id="hsWrap">
      <canvas id="hsCv"></canvas>
      <div class="hs-hud" id="hsHud"></div>
      <div class="hs-bar-bottom" id="hsBar"></div>
      <div class="hs-panel" id="hsPanel"></div>
    </div>`;
  hsBind();
  hsOpts();
  hsLayout();
  hsRenderHud(); hsRenderBar();
  hsStartLoop();
};
function hsStartLoop(){
  if(HS.raf) cancelAnimationFrame(HS.raf);
  let lastHud = 0;
  const tick = (t)=>{
    const pg = document.getElementById('page_hs');
    if(!pg || !pg.classList.contains('active')){ HS.raf=null; return; }
    hsDraw();
    if(t - lastHud > 700){ hsRenderHud(); lastHud = t; }
    HS.raf = requestAnimationFrame(tick);
  };
  HS.raf = requestAnimationFrame(tick);
}
;
/* 美术包延迟注入：首屏先出界面，图片随后补齐（不压缩任何美术，只是把解析推迟） */
window.ART_VER = 0;
window.RES_VER = '4';   // 资源版本指纹：发版递增，强制破旧缓存
(function(){
  var t0 = performance.now();
  var RES = window.RES_VER;
  var URIS = new Array(900);
  var PNG = {};
  for(var i=0;i<900;i++){ URIS[i] = 'art/' + i + (PNG[i] ? '.png' : '.webp') + '?v=' + RES; }

  var TOK = /^@@A(\d+)@@$/;
  var n = 0;
  function setStr(obj, key){
    var v = obj[key];
    if(typeof v === 'string'){ var m = TOK.exec(v); if(m){ obj[key] = URIS[+m[1]]; n++; } }
  }
  function walk(o, depth, seen){
    if(!o || typeof o !== 'object' || depth > 4) return;
    if(seen.indexOf(o) >= 0) return; seen.push(o);
    for(var k in o){
      var v = o[k];
      if(typeof v === 'string'){ var m = TOK.exec(v); if(m){ o[k] = URIS[+m[1]]; n++; } }
      else if(v && typeof v === 'object'){ walk(v, depth+1, seen); }
    }
  }
  var seen = [];
  try{ walk(ART,0,seen); }catch(e){}
  try{ walk(ART_MAP,0,seen); }catch(e){}
  try{ walk(ART_UI,0,seen); }catch(e){}
  try{ walk(ART_TOWER,0,seen); }catch(e){}
  try{ walk(ART_ITEM,0,seen); }catch(e){}
  try{ walk(ART_ELEM,0,seen); }catch(e){}
  try{ walk(ART_TRE,0,seen); }catch(e){}
  try{ walk(HS_ART,0,seen); }catch(e){}
  try{ walk(ART_PET,0,seen); }catch(e){}
  try{ walk(ART_THUMB,0,seen); }catch(e){}
  try{ walk(AV_ART,0,seen); }catch(e){}
  try{ walk(CD_ART,0,seen); }catch(e){}
  try{ walk(CD_THUMB,0,seen); }catch(e){}
  try{ if(typeof SEAL_ART!=='undefined') walk(SEAL_ART,0,seen); }catch(e){}
  try{ if(typeof FRAMES!=='undefined') walk(FRAMES,0,seen); }catch(e){}
  try{
    if(typeof ART_BASE === 'string'){ var m=TOK.exec(ART_BASE); if(m){ ART_BASE = URIS[+m[1]]; n++; } }
    if(typeof ART_WALL === 'string'){ var m2=TOK.exec(ART_WALL); if(m2){ ART_WALL = URIS[+m2[1]]; n++; } }
  }catch(e){}
  window.ART_VER = 1;
  n = n;
  document.documentElement.classList.add('art-ready');
  /* 首屏早于本脚本渲染的元素，这里按 token 补图（不重绘页面，弹窗不受影响） */
  try{
    var __p=/^@@A(\d+)@@$/;
    var __els=document.querySelectorAll('img[src^="@@A"], img[src*="/@@A"]');
    for(var __i=0;__i<__els.length;__i++){ var __attr=__els[__i].getAttribute('src')||''; var __m=__p.exec(__attr); if(__m){ __els[__i].setAttribute('src', URIS[+__m[1]]); } }
    var __ss=document.querySelectorAll('[style*="@@A"]');
    for(var __j=0;__j<__ss.length;__j++){ var __st=__ss[__j].getAttribute('style')||''; var __rd=__st.replace(/@@A(\d+)@@/g, function(_,d){ return URIS[+d]; }); if(__rd!==__st){ __ss[__j].setAttribute('style', __rd); } }
  }catch(e){}
  /* 收集首屏高频资源：UI / 桌宠 / 头像 / 英雄缩略图；宽幅立绘、地图、塔防与道具仍按需懒载 */
  function _collectArtSrc(o, out, skip){
    if(!o) return;
    for(var k in o){ var v=o[k];
      if(typeof v==='string'){ if(v && v.indexOf('art/')===0 && out.indexOf(v)<0) out.push(v); }
      else if(v && typeof v==='object'){ if(!skip || !skip[k]) _collectArtSrc(v,out,skip); }
    }
  }
  var preSrc=[];
  try{ _collectArtSrc(ART_UI, preSrc, {heroWide:1}); }catch(e){}
  try{ _collectArtSrc(ART_PET, preSrc); }catch(e){}
  try{ _collectArtSrc(AV_ART, preSrc); }catch(e){}
  try{ _collectArtSrc(ART_THUMB, preSrc); }catch(e){}
  try{ _collectArtSrc(ART_TOWER, preSrc); }catch(e){}
  try{ _collectArtSrc(ART_ITEM, preSrc); }catch(e){}
  try{ _collectArtSrc(ART_ELEM, preSrc); }catch(e){}
  try{ _collectArtSrc(ART_TRE, preSrc); }catch(e){}

  var bsBar=document.getElementById('bsBar'), bsPct=document.getElementById('bsPct'), bsTip=document.getElementById('bsTip');
  function finishBoot(){
    try{ if(typeof IMG_TOWER!=='undefined'){ for(var k in IMG_TOWER) delete IMG_TOWER[k]; } }catch(e){}
    try{ if(typeof IMG_TOWER_WALL!=='undefined'){ for(var kw in IMG_TOWER_WALL) delete IMG_TOWER_WALL[kw]; } }catch(e){}
    try{ if(typeof IMG_MAP!=='undefined'){ for(var k2 in IMG_MAP) delete IMG_MAP[k2]; } }catch(e){}
    try{ if(typeof IMG_BASE!=='undefined'){ IMG_BASE.im=null; } }catch(e){}
    try{ if(typeof HS_IMG!=='undefined'){ for(var k3 in HS_IMG) delete HS_IMG[k3]; } }catch(e){}
    try{ if(typeof IMG_CACHE!=='undefined'){ for(var k4 in IMG_CACHE) delete IMG_CACHE[k4]; if(typeof IMG_ORDER!=='undefined') IMG_ORDER.length=0; } }catch(e){}
    try{ if(typeof NAV_CURRENT!=='undefined' && NAV_CURRENT && NAV_CURRENT!=='battle' && typeof showPage==='function') showPage(NAV_CURRENT); }catch(e){}
    try{ if(typeof renderRes==='function') renderRes(); }catch(e){}
    window.__ART_MS = Math.round(performance.now() - t0);
    window.__ART_N = n;
    try{
      var bs = document.getElementById('bootScreen');
      if(bs){ bs.classList.add('gone'); setTimeout(function(){ try{ bs.remove(); }catch(e){} }, 500); }
    }catch(e){}
  }
  (function runPreload(){
    var total=preSrc.length, done=0, i=0, CONC=6;
    function bump(){
      done++; var p=total?done/total:1;
      if(bsBar) bsBar.style.width=Math.round(p*100)+'%';
      if(bsPct) bsPct.textContent=Math.round(p*100)+'%';
      if(bsTip) bsTip.textContent = p<0.5?'正在载入界面资源…':'正在准备角色与头像…';
      next();
      if(done>=total) finishBoot();
    }
    function next(){ if(i>=total) return; var s=preSrc[i++]; var im=new Image(); im.onload=bump; im.onerror=bump; im.src=s; }
    if(!total){ finishBoot(); return; }
    for(var c=0;c<CONC;c++) next();
  })();
})();
;
/* ============ 音效引擎（全部现场合成，不占体积、不需要音频文件） ============ */
(function(){
  if(window.__SFX_ON) return; window.__SFX_ON = 1;
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null;
  var pref = { on:true, vol:0.55 };
  try{
    var raw = localStorage.getItem('sfxPref');
    if(raw){ var p = JSON.parse(raw); if(p && typeof p.on === 'boolean') pref.on = p.on; if(p && p.vol) pref.vol = +p.vol; }
  }catch(e){}

  function save(){ try{ localStorage.setItem('sfxPref', JSON.stringify(pref)); }catch(e){} }
  function boot(){
    if(!AC) return null;
    if(!ctx){
      try{
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = pref.on ? pref.vol * 0.42 : 0;
        master.connect(ctx.destination);
      }catch(e){ ctx = null; }
    }
    if(ctx && ctx.state === 'suspended'){ try{ ctx.resume(); }catch(e){} }
    return ctx;
  }
  function live(){ return pref.on && ctx && ctx.state === 'running'; }

  var last = {};
  function gate(k, ms){ var n = Date.now(); if(last[k] && n - last[k] < ms) return false; last[k] = n; return true; }

  function tone(f, dur, type, g, delay, glide){
    if(!live()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if(glide) o.frequency.exponentialRampToValueAtTime(Math.max(30, glide), t + dur * 0.95);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0004, g), t + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }
  var NOISE = null;
  function noiseBuf(){
    if(NOISE) return NOISE;
    var len = Math.floor(ctx.sampleRate * 0.4);
    var b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for(var i=0;i<len;i++) d[i] = (Math.random()*2-1) * Math.pow(1 - i/len, 1.7);
    NOISE = b; return b;
  }
  function noise(freq, g, dur, delay, q){
    if(!live()) return;
    var t = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource(); src.buffer = noiseBuf();
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1400; f.Q.value = q || 0.8;
    var gn = ctx.createGain(); gn.gain.value = g;
    src.connect(f); f.connect(gn); gn.connect(master);
    src.start(t); src.stop(t + (dur || 0.12));
  }

  window.Sfx = {
    enabled: function(){ return pref.on; },
    toggle: function(){ pref.on = !pref.on; if(master) master.gain.value = pref.on ? pref.vol*0.42 : 0; if(pref.on) boot(); save(); return pref.on; },
    volume: function(v){ pref.vol = Math.min(1, Math.max(0.05, v)); if(master) master.gain.value = pref.on ? pref.vol*0.42 : 0; save(); },
    vol: function(){ return pref.vol; },
    click:   function(){ if(!gate('c',50)) return; tone(760, 0.05, 'triangle', 0.05); },
    correct: function(){ tone(659, 0.09, 'sine', 0.11); tone(880, 0.09, 'sine', 0.09, 0.07); tone(1319, 0.16, 'sine', 0.08, 0.14); },
    wrong:   function(){ tone(196, 0.22, 'sawtooth', 0.075, 0, 110); noise(420, 0.045, 0.13); },
    shoot:   function(){ if(!gate('sh',55)) return; noise(1900, 0.042, 0.05, 0, 1.2); },
    hit:     function(){ if(!gate('ht',45)) return; noise(880, 0.03, 0.05, 0, 0.9); },
    kill:    function(){ if(!gate('kl',95)) return; tone(330, 0.09, 'triangle', 0.04, 0, 170); },
    heart:   function(){ if(!gate('hr',140)) return; tone(150, 0.34, 'sine', 0.2, 0, 54); noise(300, 0.05, 0.2, 0, 0.7); },
    build:   function(){ tone(392, 0.06, 'square', 0.055); tone(587, 0.09, 'square', 0.045, 0.05); },
    coin:    function(){ if(!gate('cn',30)) return; tone(1760, 0.05, 'square', 0.032); },
    win:     function(){ if(!gate('wn',1200)) return; [523,659,784,1047].forEach(function(f,i){ tone(f, 0.22, 'sine', 0.095, i*0.12); }); },
    lose:    function(){ if(!gate('ls',1200)) return; [392,330,262,196].forEach(function(f,i){ tone(f, 0.3, 'triangle', 0.085, i*0.14); }); },
    gacha:   function(r){
      if(!gate('gc',180)) return;
      var seq = r === 'UR' ? [523,659,784,1047,1319,1568]
              : r === 'SSR' ? [523,659,784,1047]
              : r === 'SR' ? [523,659] : [440];
      seq.forEach(function(f,i){ tone(f, 0.19, 'sine', 0.09, i*0.085); });
      if(r === 'UR' || r === 'SSR') noise(2600, 0.05, 0.36, 0.1, 1.5);
    },
    /* 技能演出配音（演出视频是纯画面没有音轨，这三声现场合成） */
    skillShow: function(){
      tone(72, 0.55, 'sine', 0.16, 0, 44);
      noise(300, 0.055, 0.4, 0, 0.6);
      tone(392, 0.2, 'triangle', 0.05, 0.12, 784);
      tone(784, 0.34, 'sine', 0.042, 0.3, 1568);
    },
    skillPulse: function(){
      noise(1500, 0.042, 0.14, 0, 1.1);
      tone(880, 0.13, 'triangle', 0.038, 0, 1280);
    },
    skillEnd: function(){
      tone(110, 0.8, 'sine', 0.145, 0, 52);
      noise(520, 0.055, 0.55, 0, 0.8);
      tone(1568, 0.28, 'sine', 0.032, 0, 2093);
    }
  };

  ['pointerdown','touchstart','keydown'].forEach(function(ev){
    window.addEventListener(ev, function(){ boot(); }, { passive:true });
  });

  /* ---- 接管关键动作 ---- */
  function wrap(name, after){
    var o = window[name];
    if(typeof o !== 'function') return;
    window[name] = function(){
      var r = o.apply(this, arguments);
      try{ after && after(r, arguments); }catch(e){}
      return r;
    };
  }

  (function(){
    var o = window.answer;
    if(typeof o !== 'function') return;
    window.answer = function(){
      var hasB = (typeof B !== 'undefined' && B);
      var c0 = (hasB && B.correct) || 0, w0 = (hasB && B.wrong) || 0;
      var r = o.apply(this, arguments);
      try{
        if(typeof B !== 'undefined' && B){
          if((B.correct||0) > c0) Sfx.correct();
          else if((B.wrong||0) > w0) Sfx.wrong();
        }
      }catch(e){}
      return r;
    };
  })();

  (function(){
    var o = window.hitEnemy;
    if(typeof o !== 'function') return;
    window.hitEnemy = function(m, amount, element, src){
      var r = o.apply(this, arguments);
      try{ if(typeof B !== 'undefined' && B && B.running){ if(src === 'skill') Sfx.hit(); else Sfx.shoot(); } }catch(e){}
      return r;
    };
  })();

  wrap('buildTower', function(r){ if(r !== false) Sfx.build(); });
  wrap('endBattle', function(r, args){ try{ if(args && args[0]) Sfx.win(); else Sfx.lose(); }catch(e){} });
  wrap('upgradeTower', function(r){ if(r !== false) Sfx.build(); });

  (function(){
    var o = window.rollOnce;
    if(typeof o !== 'function') return;
    window.rollOnce = function(){
      var r = o.apply(this, arguments);
      try{
        if(r && r.kind === 'hero' && r.heroId && typeof HERO_MAP !== 'undefined' && typeof RARITY_OF === 'function'){
          var h = HERO_MAP[r.heroId];
          if(h) Sfx.gacha(RARITY_OF(h));
        }else if(r && (r.kind === 'dupe' || r.kind === 'frag' || r.kind === 'item')){
          Sfx.coin(); Sfx.coin();
        }
      }catch(e){}
      return r;
    };
  })();

  document.addEventListener('click', function(e){
    var t = e.target;
    if(!t || !t.closest) return;
    if(t.closest('.qopt')) return;
    if(t.closest('button,.btn,[data-act],[data-go],.tab,.fchip,.hcard,.savecard,.poollock')) { try{ Sfx.click(); }catch(err){} }
  }, true);
})();
;
(function(){
  var TM={ans:true, skill:true, ready:false};
  var tmOn=null, tmTimers=[];
  function tmSync(){
    var on = IS_TEACHER() && !!D && NAV_CURRENT!=='saves';
    if(on===tmOn) return;
    tmOn=on;
    ['tmBagPane','tmBar'].forEach(function(id){ var e=document.getElementById(id); if(e) e.style.display=on?'':'none'; });
    if(on){
      fill();
      tmTimers=[setInterval(fill,500),setInterval(autoAnswer,3000),setInterval(autoSkill,3200)];
    }else{
      tmTimers.forEach(clearInterval); tmTimers=[];
    }
  }

  function allHeroIds(){
    try{ return Object.keys(HERO_MAP); }catch(e){ return []; }
  }

  function fill(){
    if(typeof D==='undefined' || !D) return;
    /* 从班级备份还原出来的学生存档不参与“测试号拉满”，保住真实进度 */
    if(D.classNo) return;
    var ids = allHeroIds();
    if(!ids.length) return;
    try{
      /* 1) 全英雄 + 满养成 */
      if(!Array.isArray(D.heroes)) D.heroes=[];
      var heroChanged = (D.heroes.length !== ids.length);
      D.heroes = ids.slice();
      D.heroLv = D.heroLv || {}; D.heroLvExp = D.heroLvExp || {};
      D.heroLvBreak = D.heroLvBreak || {}; D.skillLv = D.skillLv || {};
      D.shard = D.shard || {}; D.breaks = D.breaks || {};
      ids.forEach(function(id){
        D.heroLv[id]=100; D.heroLvBreak[id]=4; D.heroLvExp[id]=0;
        D.skillLv[id]={entry:10,passive:10,ult:10,link:10}; D.shard[id]=9999; D.breaks[id]=5;
      });

      /* 2) 宝物 / 名片 / 头像框全解锁 */
      if(typeof TREASURES!=='undefined'){
        D.treasures = D.treasures || {};
        TREASURES.forEach(function(t){ D.treasures[t.id]=1; });
      }
      if(typeof cardList==='function' && !cardList.__tm){
        var _cl = cardList;
        cardList = function(){ return _cl().map(function(c){ return Object.assign({}, c, {ok:function(){return true;}}); }); };
        cardList.__tm = 1;
      }
      if(typeof FRAMES!=='undefined') FRAMES.forEach(function(f){ f.ok=function(){return true;}; });
      if(typeof AV_UNLOCK!=='undefined') AV_UNLOCK.forEach(function(a){ a.ok=function(){return true;}; });

      /* 3) 货币 / 素材 / 体力 / 等级 / 城墙 / 科技 拉满 */
      D.gems = 999999;
      D.jade = 999999;
      D.level = Math.max(D.level||1, 60);
      D.highestLayer = Math.max(D.highestLayer||1, 100);
      D.guideSeen = 1;
      D.wallLv = 10;
      D.mats = D.mats || {};
      ['wood','stone','iron','copper','mithril'].forEach(function(k){ D.mats[k]=99999; });
      ['scroll','beer','wine','forget','sweep','tea','feed','cryE','cryR','cryM'].forEach(function(k){ D.mats[k]=9999; });
      D.tech = D.tech || {};
      try{ Object.keys(TECH_TREES).forEach(function(tp){ TECH_TREES[tp].nodes.forEach(function(nd){ D.tech[nd.id]=1; }); }); }catch(e){}
      D.techPts = 999; D.techPtsUsed = 0;
      D.stamina = D.stamina || {}; D.stamina.cur = 100; D.stamina.t = Date.now();

      /* 4) 武器全给 */
      D.weapons = D.weapons || [];
      try{
        var defs = Object.keys(WEAPONS);
        if(D.weapons.length < defs.length){
          D.weaponSeq = D.weaponSeq || 0;
          defs.forEach(function(d){ D.weaponSeq++; D.weapons.push({u:D.weaponSeq, def:d}); });
        }
      }catch(e){}

      /* 4.5) 题库兜底：没选出单元就自动挂一个有题的单元 */
      try{
        if(typeof QUESTIONS!=='undefined' && QUESTIONS.length && typeof unitQuestions==='function'){
          if(unitQuestions(D).length === 0){
            var first = QUESTIONS[0];
            var subj = 'math';
            Object.keys(SUBJ_CN).forEach(function(k){ if(SUBJ_CN[k]===first['科目']) subj=k; });
            var grade = 4;
            Object.keys(GRADE_CN).forEach(function(k){ if(GRADE_CN[k]===first['年级']) grade=+k; });
            D.question = Object.assign({vol:'上册'}, D.question||{});
            D.question.subject = subj;
            D.question.grade = grade;
            D.question.edition = first['版本'] || D.question.edition;
            D.question.units = [first['单元']];
          }
        }
      }catch(e){}

      /* 5) 编队兜底 */
      if(!Array.isArray(D.team) || !D.team.length) D.team = ids.slice(0,3);

      /* 6) 局内金币（造塔测试） */
      if(typeof B!=='undefined' && B && typeof B.gold==='number' && B.gold < 5000) B.gold = 99999;

      /* 第一次应用后重画一次，让图鉴/建筑立即可见 */
      if(!TM.ready){
        TM.ready = true;
        try{ if(currentSaveId()) writeSaveData(currentSaveId(), D); }catch(e){}
        try{ if(typeof renderRes==='function') renderRes(); }catch(e){}
        try{ if(typeof go==='function' && document.querySelector('#page_home.active')) go('home'); }catch(e){}
      }
    }catch(err){}
  }

  function autoAnswer(){
    if(!TM.ans) return;
    try{
      if(typeof currentQuestion!=='undefined' && currentQuestion){
        var box = document.getElementById('qOpts');
        if(box && box.children.length){
          var key = currentQuestion['答案'];
          var btns = box.querySelectorAll('.qopt');
          for(var i=0;i<btns.length;i++){ if(btns[i].dataset.k === key){ btns[i].click(); return; } }
        }
      }
      if(typeof MATH!=='undefined' && MATH && !MATH.over && document.querySelector('[data-pm]')){
        var mb = [].slice.call(document.querySelectorAll('[data-pm]')).filter(function(x){ return String(x.dataset.pm)===String(MATH.ans); })[0];
        if(mb){ mb.click(); return; }
      }
      if(typeof POEM!=='undefined' && POEM && !POEM.over && document.querySelector('[data-pp]')){
        var pb = [].slice.call(document.querySelectorAll('[data-pp]')).filter(function(x){ return String(x.dataset.pp)===String(POEM.ans); })[0];
        if(pb){ pb.click(); return; }
      }
      if(typeof MATCH!=='undefined' && MATCH && !MATCH.over && document.querySelector('[data-mc]')){
        var cs = MATCH.cards, a1 = -1, a2 = -1;
        for(var i2=0;i2<cs.length && a1<0;i2++){
          if(cs[i2].done) continue;
          for(var j=i2+1;j<cs.length;j++){ if(!cs[j].done && cs[j].text===cs[i2].text){ a1=i2; a2=j; break; } }
        }
        if(a1>=0){
          var e1 = document.querySelector('[data-mc="'+a1+'"]'); if(e1) e1.click();
          setTimeout(function(){ var e2 = document.querySelector('[data-mc="'+a2+'"]'); if(e2) e2.click(); }, 280);
          return;
        }
      }
    }catch(e){}
  }

  function autoSkill(){
    if(!TM.skill) return;
    try{
      var btns = document.querySelectorAll('.battle-panel [data-skill], #skillBar [data-skill]');
      btns.forEach(function(b){ if(!b.disabled) b.click(); });
    }catch(e){}
  }

  setInterval(tmSync, 500);
  tmSync();

  var tg = document.getElementById('tmToggle'), bar = document.getElementById('tmBar');
  var drag = {on:false, moved:false, sx:0, sy:0, ox:0, oy:0};
  function barRect(){
    var r = bar.getBoundingClientRect();
    bar.style.left = r.left+'px'; bar.style.top = r.top+'px';
    bar.style.right = 'auto'; bar.style.bottom = 'auto';
    return r;
  }
  if(tg){
    tg.addEventListener('pointerdown', function(e){
      var r = barRect();
      drag.on = true; drag.moved = false; drag.sx = e.clientX; drag.sy = e.clientY; drag.ox = r.left; drag.oy = r.top;
      tg.setPointerCapture && tg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    tg.addEventListener('pointermove', function(e){
      if(!drag.on) return;
      var dx = e.clientX-drag.sx, dy = e.clientY-drag.sy;
      if(Math.abs(dx)>4 || Math.abs(dy)>4) drag.moved = true;
      var w = Math.max(bar.offsetWidth, 132), h = bar.offsetHeight;
      var nx = Math.min(Math.max(2, drag.ox+dx), window.innerWidth-w-2);
      var ny = Math.min(Math.max(2, drag.oy+dy), window.innerHeight-h-2);
      bar.style.left = nx+'px'; bar.style.top = ny+'px';
    });
    function placeBtns(){
      var p=bar.querySelector('.tmbtns'); if(!p) return;
      p.classList.remove('up');
      var r=p.getBoundingClientRect();
      if(r.bottom > window.innerHeight-8){ p.classList.add('up'); r=p.getBoundingClientRect(); }
      /* 面板比按钮宽：右边缘对齐按钮右侧，若左边出屏就把整条往右推 */
      if(r.left < 6){
        var nx = parseFloat(bar.style.left||'0') + (6 - r.left);
        bar.style.left = Math.round(nx)+'px';
      }
    }
    tg.addEventListener('pointerup', function(e){
      if(drag.on && !drag.moved){
        bar.classList.toggle('open');
        if(bar.classList.contains('open')) placeBtns();
      }
      drag.on = false;
    });
    tg.addEventListener('pointercancel', function(){ drag.on = false; });
  }
  var a = document.getElementById('tmAns'), k = document.getElementById('tmSkill');
  if(a) a.onclick = function(){ TM.ans = !TM.ans; a.classList.toggle('on', TM.ans); a.textContent = '自动答题 · 3s' + (TM.ans?'':'（关）'); };
  if(k) k.onclick = function(){ TM.skill = !TM.skill; k.classList.toggle('on', TM.skill); k.textContent = '自动放技能' + (TM.skill?'':'（关）'); };

  /* ================= 班级存档柜 ================= */
  var BAGK = 'tmBagV1';
  function bagLoad(){ try{ return JSON.parse(localStorage.getItem(BAGK)||'[]')||[]; }catch(e){ return []; } }
  function bagStore(a){ try{ localStorage.setItem(BAGK, JSON.stringify(a)); return true; }catch(e){ alert('这台电脑的浏览器存不下了，先导出备份再清空一些'); return false; } }
  function bagCodeSplit(t){
    var re=/BSC[12]:[A-Za-z0-9+/=_\-]+/g;
    return String(t||'').match(re)||[];
  }
  function bagTime(ts){
    var d=new Date(ts); function p(n){ return (n<10?'0':'')+n; }
    return (d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());
  }
  function bagDownload(text, filename, mime){
    var blob=new Blob([text],{type:mime||'application/json'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download=filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 8000);
  }
  function bagRender(){
    var box=document.getElementById('bgList'); if(!box) return;
    var bag=bagLoad();
    if(!bag.length){ box.innerHTML='<div class="bEmpty">柜子还是空的。让学生把存档文件发你，点上面「📂 选文件」收进来。</div>'; return; }
    box.innerHTML='';
    bag.forEach(function(rec, i){
      var d=document.createElement('div'); d.className='bItem';
      d.innerHTML='<div class="bName">'+rec.name+'</div>'+
        '<div class="bMeta">最高 '+rec.layer+' 层 · '+(rec.heroes||0)+' 位英雄 · 收录 '+bagTime(rec.ts)+'</div>'+
        '<div class="bActs"><button data-a="file">⬇ 发文件</button><button data-a="code">📋 复制码</button><button class="del" data-a="del">删除</button></div>';
      d.querySelector('[data-a="file"]').onclick=function(){
        bagDownload(JSON.stringify(rec.data), '存档_'+rec.name+'_'+rec.layer+'层_'+bagTime(rec.ts).replace(/[ :]/g,'')+'.json');
      };
      d.querySelector('[data-a="code"]').onclick=async function(){
        var code=await saveCodeOf(rec.data);
        try{ await navigator.clipboard.writeText(code); alert('复制好了（'+code.length+' 字符），微信粘贴发给 '+rec.name); }
        catch(e){
          var ta=document.createElement('textarea'); ta.value=code; document.body.appendChild(ta); ta.select();
          try{ document.execCommand('copy'); alert('复制好了'); }catch(e2){ alert('复制失败，改用「⬇ 发文件」'); }
          ta.remove();
        }
      };
      d.querySelector('[data-a="del"]').onclick=function(){
        if(!confirm('确定把 '+rec.name+' 的存档从柜子里删掉？')) return;
        var b=bagLoad(); b.splice(i,1); bagStore(b); bagRender();
      };
      box.appendChild(d);
    });
  }
  async function bagAddData(d){
    if(!d || typeof d!=='object') return false;
    var bag=bagLoad();
    var name=String(d.name||'未命名').slice(0,12);
    var rec={ name:name, layer:d.highestLayer||0, heroes:(d.heroes||[]).length, ts:Date.now(), data:d };
    var idx=-1;
    for(var i=0;i<bag.length;i++){ if(bag[i].name===name){ idx=i; break; } }
    if(idx>=0) bag[idx]=rec; else bag.push(rec);
    bag.sort(function(a,b){ return b.ts-a.ts; });
    if(!bagStore(bag)) return false;
    bagRender(); return true;
  }
  async function bagAddCode(txt){
    try{ var d=await parseSaveCode(txt); return await bagAddData(d); }
    catch(e){ return false; }
  }
  function bagReadFile(f){
    return new Promise(function(res){
      var rd=new FileReader();
      rd.onload=function(){ res(String(rd.result||'')); };
      rd.onerror=function(){ res(''); };
      rd.readAsText(f);
    });
  }
  (function bindBag(){
    var pane=document.getElementById('tmBagPane');
    var openBtn=document.getElementById('tmBag');
    if(!pane || !openBtn) return;
    openBtn.onclick=function(){ pane.classList.add('on'); bagRender(); };
    document.getElementById('bpClose').onclick=function(){ pane.classList.remove('on'); };

    var fIn=document.getElementById('bgFile');
    document.getElementById('bgPick').onclick=function(){ fIn.click(); };
    fIn.onchange=async function(){
      var fs=fIn.files||[]; var ok=0, bad=0;
      for(var i=0;i<fs.length;i++){
        var t=(await bagReadFile(fs[i])).trim();
        if(!t){ bad++; continue; }
        var codes=bagCodeSplit(t);
        var done=false;
        if(codes.length===1 && t.replace(codes[0],'').trim()===''){
          done=await bagAddCode(codes[0]);
        }else{
          try{ done=await bagAddData(sanitizeSave(JSON.parse(t))); }catch(e){ done=false; }
          if(!done && codes.length){ for(var j=0;j<codes.length;j++){ if(await bagAddCode(codes[j])) ok++; } done=true; }
        }
        if(done) ok++; else bad++;
      }
      fIn.value='';
      alert('收了 '+ok+' 份'+(bad?('，'+bad+' 个文件读不出来'):''));
    };

    document.getElementById('bgAdd').onclick=async function(){
      var ta=document.getElementById('bgTa');
      var codes=bagCodeSplit(ta.value);
      if(!codes.length){ alert('没找到换机码，码要以 BSC1: 或 BSC2: 开头'); return; }
      var ok=0;
      for(var i=0;i<codes.length;i++){ if(await bagAddCode(codes[i])) ok++; }
      ta.value='';
      alert('收录 '+ok+' / '+codes.length+' 份');
    };

    document.getElementById('bgExportAll').onclick=function(){
      var bag=bagLoad();
      if(!bag.length){ alert('柜子是空的'); return; }
      var tail=new Date().toISOString().slice(0,10);
      bagDownload(JSON.stringify({type:'bscBAG', version:1, exported:Date.now(), items:bag}), '班级存档柜_'+tail+'.json');
    };

    var bIn=document.getElementById('bgBagFile');
    document.getElementById('bgImportBag').onclick=function(){ bIn.click(); };
    bIn.onchange=async function(){
      var f=(bIn.files||[])[0]; if(!f) return;
      var t=(await bagReadFile(f)).trim(); bIn.value='';
      var arr=null;
      try{ var o=JSON.parse(t); arr=Array.isArray(o)?o:(o.items||null); }catch(e){}
      if(!arr){ alert('这不是存档柜的备份文件'); return; }
      var ok=0;
      for(var i=0;i<arr.length;i++){ if(arr[i] && arr[i].data && await bagAddData(arr[i].data)) ok++; }
      alert('合并 '+ok+' 份');
    };

    document.getElementById('bgClear').onclick=function(){
      if(!confirm('清空整个存档柜？建议先「导出全部备份」。')) return;
      bagStore([]); bagRender();
    };
  })();
})();
