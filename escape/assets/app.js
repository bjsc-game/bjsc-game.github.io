/* 逃离自习室 · 潜行逃脱（单文件原生 JS）
   v3：在 v2 的可玩骨架上加了「解密＝做题」——抽屉 / 保险柜 / 校门三道锁都要答对一组题，
       开局前可选出题设定（科目 / 年级 / 难度 / 每道锁题量），题库直接复用《边境守城》的 478 道题
       （assets/questions.js，由 tools/export_questions.py 从 bjsc/assets/app.js 原样导出）。
       躲藏点从「课桌下」扩展到六种：课桌下 / 黑板后 / 储物柜里 / 书架后 / 柜台下 / 长椅下，
       每种被发现的距离不同（柜子最安全，桌下最容易被掀开）。
   叙事基调：微恐、无血腥，全靠黑暗、脚步、心跳和几句墙上的话。
   存档只写 localStorage('escape_v1_saves')；出题设定存 localStorage('escape_v1_quiz')；
   返回大厅走 location.href="../"。版本指纹在 index.html 里：assets/app.js?v=3。 */
(function(){
"use strict";

var VERSION = "3";
var SAVE_KEY = "escape_v1_saves";
var TILE = 40;

/* ================= 地图数据 ================= */
var MAP=[
  "########################################",
  "#............##............##..........#",
  "#............##............##..........#",
  "#............##............##..........#",
  "#............##............##..........#",
  "#............##............##..........#",
  "#............##............##..........#",
  "#............##............##..........#",
  "##########D#############D########D######",
  "#......................................#",
  "#......................................#",
  "#......................................#",
  "####D######D#######D#######L######D#####",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "#.......#......#........#......#.......#",
  "##################################EEE###"
];
var ROOMS=[
  {name:'自习室 A',x:1,y:1,w:12,h:7},
  {name:'自习室 B',x:15,y:1,w:12,h:7},
  {name:'教导处',x:29,y:1,w:10,h:7},
  {name:'主走廊',x:1,y:9,w:38,h:3},
  {name:'储物间',x:1,y:13,w:7,h:12},
  {name:'楼梯间',x:9,y:13,w:6,h:12},
  {name:'卫生间',x:16,y:13,w:8,h:12},
  {name:'门卫室',x:25,y:13,w:6,h:12},
  {name:'门厅',x:32,y:13,w:7,h:12}
];
var FURN=[
  {t:'board',x:2,y:1,w:10,h:1,s:true},
  {t:'desk',x:2,y:3,w:2,h:2,s:true},{t:'desk',x:5,y:3,w:2,h:2,s:true},{t:'desk',x:8,y:3,w:2,h:2,s:true},
  {t:'desk',x:2,y:6,w:2,h:2,s:true},{t:'desk',x:5,y:6,w:2,h:2,s:true},{t:'desk',x:8,y:6,w:2,h:2,s:true},
  {t:'locker',x:11,y:3,w:1,h:1,s:true},{t:'locker',x:11,y:4,w:1,h:1,s:true},{t:'locker',x:11,y:5,w:1,h:1,s:true},
  {t:'board',x:16,y:1,w:10,h:1,s:true},
  {t:'desk',x:16,y:3,w:2,h:2,s:true},{t:'desk',x:19,y:3,w:2,h:2,s:true},{t:'desk',x:22,y:3,w:2,h:2,s:true},
  {t:'desk',x:16,y:6,w:2,h:2,s:true},{t:'desk',x:19,y:6,w:2,h:2,s:true},{t:'desk',x:22,y:6,w:2,h:2,s:true},
  {t:'locker',x:25,y:3,w:1,h:1,s:true},{t:'locker',x:25,y:4,w:1,h:1,s:true},
  {t:'shelf',x:30,y:2,w:2,h:1,s:true},{t:'shelf',x:33,y:2,w:2,h:1,s:true},{t:'shelf',x:36,y:2,w:2,h:1,s:true},
  {t:'counter',x:29,y:6,w:3,h:1,s:true},
  {t:'plant',x:37,y:6,w:1,h:1,s:false},
  {t:'shelf',x:1,y:14,w:2,h:1,s:true},{t:'shelf',x:1,y:16,w:2,h:1,s:true},
  {t:'shelf',x:5,y:20,w:2,h:1,s:true},{t:'shelf',x:4,y:23,w:2,h:1,s:true},
  {t:'stairs',x:10,y:15,w:4,h:7,s:false},
  {t:'puddle',x:18,y:16,w:2,h:1,s:false},{t:'puddle',x:20,y:21,w:2,h:1,s:false},
  {t:'counter',x:25,y:14,w:4,h:1,s:true},
  {t:'plant',x:25,y:23,w:1,h:1,s:false},
  {t:'bench',x:33,y:16,w:2,h:1,s:true},{t:'bench',x:36,y:19,w:2,h:1,s:true},
  {t:'plant',x:37,y:22,w:1,h:1,s:false}
];
/* 门禁卡和校门钥匙不再散在地上：它们是两道解密锁的奖励（见 PUZZLES）。地上只留电池和粉笔 */
var ITEMS=[
  {t:'battery',x:5,y:22},
  {t:'battery',x:13,y:10},
  {t:'battery',x:37,y:14},
  {t:'chalk',x:11,y:2},
  {t:'chalk',x:34,y:22}
];
/* 躲藏点：贴在家具边上就能钻。safe = 它离多近会发现你（越小越安全） */
var HIDE = {
  locker:{label:'储物柜里', safe:24, line:'柜门从里面轻轻合上，只留一条缝。外面的声音一下子变得很近。'},
  shelf:{label:'书架后', safe:30, line:'你贴在书架背后，书脊的灰尘味直往鼻子里钻。'},
  desk:{label:'课桌下', safe:34, line:'你缩进课桌底下，膝盖顶着桌板，把呼吸压到最轻。'},
  counter:{label:'柜台下', safe:36, line:'你蹲进柜台底下，台面的影子把你整个人盖住。'},
  bench:{label:'长椅下', safe:38, line:'你滚到长椅底下，脸贴着冰凉的地砖，能听见自己的牙在抖。'},
  board:{label:'黑板后', safe:42, line:'黑板和墙之间有一道缝。你侧身挤进去，粉笔灰落在肩上。'}
};
var LAMPS=[{x:4,y:10},{x:12,y:10},{x:20,y:10},{x:28,y:10},{x:36,y:10},{x:35,y:23}];
var START={x:3,y:2}, HUNTER_START={x:30,y:10};

/* ================= 解密锁（三道，全部是做题） ================= */
var PUZZLES = [
  { id:'drawer', name:'教导处抽屉', sub:'数字密码锁', tx:30, ty:6, r:82, reward:'card',
    ask:'抽屉拉着锁。锁舌上贴了一张便签：解出这组题，锁自己会开。',
    done:'「嗒。」抽屉弹开一条缝——门禁卡就躺在里面，背面用铅笔写着「快跑」。' },
  { id:'safe', name:'门卫室保险柜', sub:'转盘密码锁', tx:26, ty:14, r:86, reward:'key',
    ask:'保险柜的转盘转不动，旁边粘着一张卷边的题卡。',
    done:'柜门松开了。里面只有一串钥匙，齿缝里卡着粉笔灰。' },
  { id:'gate', name:'校门门禁', sub:'门锁密码', gate:true, tx:35, ty:24, r:0,
    ask:'铁栅栏落着，门内侧有一个小小的密码键盘，绿色的灯在闪。',
    done:'门闩弹开了。' }
];
(function(){ for(var i=0;i<PUZZLES.length;i++){ var p=PUZZLES[i]; p.px=(p.tx+0.5)*TILE; p.py=(p.ty+0.5)*TILE; } })();
function puzzleById(id){ for(var i=0;i<PUZZLES.length;i++) if(PUZZLES[i].id===id) return PUZZLES[i]; return null; }

var W = MAP[0].length, H = MAP.length;
var WW = W * TILE, WH = H * TILE;

/* ================= 网格 ================= */
var solidGrid = new Uint8Array(W * H);
(function buildSolid(){
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(!f.s) continue;
    for(var y = f.y; y < f.y + f.h; y++){
      for(var x = f.x; x < f.x + f.w; x++){ solidGrid[y * W + x] = 1; }
    }
  }
})();

function charAt(tx, ty){
  if(tx < 0 || ty < 0 || tx >= W || ty >= H) return '#';
  return MAP[ty].charAt(tx);
}
function isFloorChar(ch){ return ch === '.' || ch === 'D' || ch === 'E'; }
function roomAt(tx, ty){
  for(var i = 0; i < ROOMS.length; i++){
    var r = ROOMS[i];
    if(tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return r.name;
  }
  return '';
}
/* 碰撞：墙、家具；门卫室的门要有门禁卡并开过锁；校门（E）可站上去 */
function blocked(tx, ty){
  var ch = charAt(tx, ty);
  if(ch === '#') return true;
  if(ch === 'L' && !G.doorOpen) return true;
  if(solidGrid[ty * W + tx]) return true;
  return false;
}

/* ================= 状态 ================= */
var G = {
  state:'menu',      /* menu | play | paused | win | lose */
  elapsed:0,
  hasCard:false,
  hasKey:false,
  doorOpen:false,
  chalk:0,
  hiding:false,
  hideKind:'',
  hideSafe:30,
  seen:{},
  solved:{},         /* 哪几道锁解开了 */
  jam:{},            /* 锁被按死的冷却秒数 */
  usedQ:{},          /* 本局出过的题干，避免重复 */
  hiddenCaught:false,
  tension:0,
  hint:'',
  toastT:0,
  hallucT:22,
  climbing:false
};
var P = {x:0, y:0, face:-Math.PI/2, light:true, bat:70, sta:100, noise:0, moving:false, run:false, stepAcc:0, hideSpot:null};
var AI = {x:0, y:0, face:Math.PI, state:'patrol', path:[], target:null, think:0, sight:0, lastSeen:null, lostT:0, waitT:0, patrolI:0, hearT:0};
var items = [];
var puffs = [];
var figure = null;
var cam = {x:0, y:0};

var lastT = 0, dpr = 1, vw = 0, vh = 0;
var worldCv = null, exploredCv = null, exploredCx = null, lightCv = null, lightCx = null;
var mainCtx = null;

/* ================= DOM ================= */
var $ = function(id){ return document.getElementById(id); };
var el = {};

/* ================= 音频（全部合成，不加载音频文件） ================= */
var SND = {
  ctx:null, master:null, droneGain:null, noiseBuf:null, ready:false,
  init:function(){
    if(this.ctx){
      if(this.ctx.state === 'suspended'){ try{ this.ctx.resume(); }catch(e){} }
      return;
    }
    try{
      var AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      var c = new AC(); this.ctx = c;
      var m = c.createGain(); m.gain.value = 0.6; m.connect(c.destination); this.master = m;

      var len = Math.floor(c.sampleRate * 2);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for(var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      var g = c.createGain(); g.gain.value = 0.03; g.connect(m);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.connect(g);
      [41, 61.5].forEach(function(fr){
        var o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr;
        o.connect(f); o.start();
      });
      this.droneGain = g;

      var an = c.createBufferSource(); an.buffer = buf; an.loop = true;
      var af = c.createBiquadFilter(); af.type = 'bandpass'; af.frequency.value = 480; af.Q.value = 0.7;
      var ag = c.createGain(); ag.gain.value = 0.014;
      an.connect(af); af.connect(ag); ag.connect(m); an.start();

      this.ready = true;
    }catch(e){ /* 没声也能玩 */ }
  },
  setTension:function(v){
    if(!this.ready) return;
    try{ this.droneGain.gain.setTargetAtTime(0.02 + 0.11 * v, this.ctx.currentTime, 0.5); }catch(e){}
  },
  tone:function(freq, dur, type, vol, slideTo){
    if(!this.ready) return;
    try{
      var c = this.ctx, t = c.currentTime;
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol || 0.08, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    }catch(e){}
  },
  noise:function(dur, type, freq, q, vol, freqTo){
    if(!this.ready) return;
    try{
      var c = this.ctx, t = c.currentTime;
      var s = c.createBufferSource(); s.buffer = this.noiseBuf;
      var f = c.createBiquadFilter(); f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 900, t);
      if(freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
      f.Q.value = q || 1;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol || 0.05, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master);
      s.start(t); s.stop(t + dur + 0.05);
    }catch(e){}
  },
  step:function(run){
    this.noise(run ? 0.09 : 0.07, 'lowpass', run ? 1100 : 780, 0.8, run ? 0.10 : 0.055);
  },
  thump:function(v){
    this.tone(44, 0.20, 'sine', 0.10 + 0.12 * v);
  },
  whisper:function(){ this.noise(0.9, 'bandpass', 780, 4, 0.09, 1900); },
  creak:function(){ this.tone(210, 0.5, 'sawtooth', 0.05, 64); },
  click:function(){ this.tone(1200, 0.06, 'square', 0.05); },
  stinger:function(){ this.noise(0.4, 'highpass', 2400, 0.7, 0.16); this.tone(320, 0.7, 'sawtooth', 0.09, 82); },
  win:function(){
    var self = this;
    [523, 659, 784, 1047].forEach(function(f, i){
      setTimeout(function(){ self.tone(f, 0.5, 'triangle', 0.10); }, i * 150);
    });
  },
  lose:function(){ this.tone(190, 1.6, 'sine', 0.12, 52); this.noise(1.2, 'lowpass', 400, 0.7, 0.08); }
};

/* ================= 存档 ================= */
var Save = {
  load:function(){
    try{ var raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; }catch(e){ return null; }
  },
  save:function(v){
    try{ localStorage.setItem(SAVE_KEY, JSON.stringify(v)); return true; }catch(e){ return false; }
  }
};
function record(kind){
  var s = Save.load() || {};
  s.visits = (s.visits || 0) + 1;
  s.lastAt = Date.now();
  if(kind === 'win'){
    s.escapes = (s.escapes || 0) + 1;
    s.bestTime = s.bestTime ? Math.min(s.bestTime, G.elapsed) : G.elapsed;
  }else{
    s.left = (s.left || 0) + 1;
  }
  Save.save(s);
  return s;
}

/* ================= 初始化 ================= */
function boot(){
  el.canvas = $('game');
  mainCtx = el.canvas.getContext('2d');
  ['hud','touch','chipCard','chipKey','clock','barBat','barSta','chalkNum','hint','toast','flash',
   'joy','joyKnob','bChalk','bLight','bAct','bRun','btnBack','btnHelp','btnStart','btnAgain',
   'btnHomeWin','btnRetry','btnHomeLose','btnResume','btnQuit','btnHelpClose','winStats','loseStats',
   'loseLine','ovStart','ovWin','ovLose','ovPause','ovHelp','ovQuiz','qLock','qBar','qCount','qText',
   'qOpts','qFeed','poolInfo','btnRules'].forEach(function(k){ el[k] = $(k); });

  resize();
  buildWorld();
  resetGame();
  bindInput();
  bindDom();
  bindSetup();

  window.addEventListener('resize', function(){ resize(); });
  window.addEventListener('orientationchange', function(){ setTimeout(resize, 120); });
  document.addEventListener('visibilitychange', function(){
    if(document.hidden && G.state === 'play') pauseGame();
  });

  requestAnimationFrame(loop);
}

function resize(){
  vw = window.innerWidth; vh = window.innerHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  el.canvas.width = Math.floor(vw * dpr);
  el.canvas.height = Math.floor(vh * dpr);
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  lightCv = lightCv || document.createElement('canvas');
  lightCv.width = Math.floor(vw * dpr); lightCv.height = Math.floor(vh * dpr);
  lightCx = lightCv.getContext('2d');

  /* 触屏设备才显示虚拟摇杆，桌面用键盘 */
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  el.touch.hidden = !coarse;
}

/* ================= 预渲染整栋楼 ================= */
var FLOOR_TINT = {
  '自习室 A':'#151e27', '自习室 B':'#151e27', '教导处':'#191d22',
  '主走廊':'#111a23', '储物间':'#0e151c', '楼梯间':'#101820',
  '卫生间':'#131a21', '门卫室':'#131c23', '门厅':'#141a21'
};

function buildWorld(){
  worldCv = document.createElement('canvas');
  worldCv.width = WW; worldCv.height = WH;
  var c = worldCv.getContext('2d');

  c.fillStyle = '#05080c'; c.fillRect(0, 0, WW, WH);

  for(var ty = 0; ty < H; ty++){
    for(var tx = 0; tx < W; tx++){
      var ch = charAt(tx, ty), x = tx * TILE, y = ty * TILE;
      if(ch === '#'){
        c.fillStyle = '#1a2330'; c.fillRect(x, y, TILE, TILE);
        c.fillStyle = '#212c3a'; c.fillRect(x, y, TILE, 3);
        c.fillStyle = 'rgba(6,9,13,.55)'; c.fillRect(x, y + TILE - 5, TILE, 5);
        c.strokeStyle = 'rgba(8,12,17,.6)'; c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      }else{
        var room = roomAt(tx, ty);
        c.fillStyle = FLOOR_TINT[room] || '#131b23';
        c.fillRect(x, y, TILE, TILE);
        c.strokeStyle = 'rgba(140,175,205,.045)'; c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
        /* 每块地砖一点点脏 */
        if(((tx * 7 + ty * 13) % 5) === 0){
          c.fillStyle = 'rgba(0,0,0,.18)';
          c.fillRect(x + ((tx * 11) % 26), y + ((ty * 17) % 26), 7, 5);
        }
      }
      if(ch === 'D'){ drawDoor(c, x, y, false); }
      if(ch === 'L'){ drawDoor(c, x, y, true); }
      if(ch === 'E'){ drawGate(c, x, y); }
    }
  }

  for(var i = 0; i < FURN.length; i++) drawFurn(c, FURN[i]);
}

function drawDoor(c, x, y, locked){
  c.fillStyle = locked ? '#2a2f36' : '#241f1a';
  c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  c.strokeStyle = locked ? 'rgba(200,120,90,.45)' : 'rgba(242,169,59,.35)';
  c.lineWidth = 2; c.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
  c.fillStyle = 'rgba(255,220,170,.20)';
  c.fillRect(x + TILE - 12, y + TILE / 2 - 2, 4, 4);
  if(locked){
    c.fillStyle = 'rgba(224,90,69,.55)';
    c.fillRect(x + TILE / 2 - 4, y + 12, 8, 7);
  }
}
function drawGate(c, x, y){
  c.fillStyle = '#0d1a12'; c.fillRect(x, y, TILE, TILE);
  c.fillStyle = 'rgba(61,201,138,.16)'; c.fillRect(x, y, TILE, TILE);
  c.strokeStyle = 'rgba(61,201,138,.55)'; c.lineWidth = 2;
  for(var i = 0; i < 4; i++){ c.beginPath(); c.moveTo(x + 6 + i * 9, y + 2); c.lineTo(x + 6 + i * 9, y + TILE - 2); c.stroke(); }
}

function drawFurn(c, f){
  var x = f.x * TILE, y = f.y * TILE, w = f.w * TILE, h = f.h * TILE;
  c.save();
  switch(f.t){
    case 'desk':
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + 3, y + 5, w - 6, h - 6);
      c.fillStyle = '#3b3027'; c.fillRect(x + 2, y + 2, w - 4, h - 6);
      c.fillStyle = '#4a3c30'; c.fillRect(x + 4, y + 4, w - 8, h - 12);
      c.fillStyle = 'rgba(255,225,180,.10)'; c.fillRect(x + 4, y + 4, w - 8, 3);
      break;
    case 'board':
      c.fillStyle = '#141d18'; c.fillRect(x + 2, y + 2, w - 4, h - 4);
      c.strokeStyle = 'rgba(180,200,190,.16)'; c.lineWidth = 1;
      for(var i = 0; i < f.w; i++){
        var cx = x + 8 + i * 34, cy = y + 12 + (i % 3) * 6;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 22, cy + 2); c.stroke();
      }
      c.strokeStyle = 'rgba(242,169,59,.28)'; c.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
      break;
    case 'locker':
      c.fillStyle = '#252d36'; c.fillRect(x + 1, y + 1, w - 2, h - 3);
      c.strokeStyle = 'rgba(150,175,200,.18)'; c.strokeRect(x + 2.5, y + 2.5, w - 5, h - 6);
      c.fillStyle = 'rgba(200,220,240,.22)'; c.fillRect(x + w - 8, y + h / 2, 3, 3);
      break;
    case 'shelf':
      c.fillStyle = '#2e2a24'; c.fillRect(x + 1, y + 1, w - 2, h - 2);
      c.fillStyle = '#3a352c'; c.fillRect(x + 3, y + 3, w - 6, h - 8);
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.moveTo(x + 3, y + h - 10); c.lineTo(x + w - 3, y + h - 10); c.stroke();
      break;
    case 'counter':
      c.fillStyle = '#3a342c'; c.fillRect(x + 1, y + 2, w - 2, h - 4);
      c.fillStyle = 'rgba(255,225,180,.10)'; c.fillRect(x + 1, y + 2, w - 2, 4);
      break;
    case 'bench':
      c.fillStyle = '#332c26'; c.fillRect(x + 2, y + 4, w - 4, h - 8);
      c.fillStyle = 'rgba(255,225,180,.07)'; c.fillRect(x + 2, y + 4, w - 4, 3);
      break;
    case 'plant':
      c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + w / 2, y + h - 6, w * 0.3, 5, 0, 0, 6.3); c.fill();
      c.fillStyle = '#1e3327'; c.beginPath(); c.arc(x + w / 2, y + h * 0.48, w * 0.26, 0, 6.3); c.fill();
      break;
    case 'puddle':
      c.fillStyle = 'rgba(120,170,210,.09)';
      c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.4, 0, 0, 6.3); c.fill();
      break;
    case 'stairs':
      c.fillStyle = '#0d141b'; c.fillRect(x, y, w, h);
      c.strokeStyle = 'rgba(150,180,205,.10)'; c.lineWidth = 1;
      for(var s = 0; s < h / 12; s++){
        c.beginPath(); c.moveTo(x + 4, y + 6 + s * 12); c.lineTo(x + w - 4, y + 6 + s * 12); c.stroke();
      }
      break;
  }
  c.restore();
}

/* ================= 重开 ================= */
function resetGame(){
  P.x = (START.x + 0.5) * TILE; P.y = (START.y + 0.5) * TILE;
  P.face = Math.PI / 2; P.light = true; P.bat = 70; P.sta = 100;
  P.noise = 0; P.moving = false; P.run = false; P.stepAcc = 0; P.hideSpot = null;

  AI.x = (HUNTER_START.x + 0.5) * TILE; AI.y = (HUNTER_START.y + 0.5) * TILE;
  AI.face = Math.PI; AI.state = 'patrol'; AI.path = []; AI.target = null;
  AI.think = 0; AI.sight = 0; AI.lastSeen = null; AI.lostT = 0; AI.waitT = 0;
  AI.patrolI = 0; AI.hearT = 0;

  items = ITEMS.map(function(it){
    return {t:it.t, x:(it.x + 0.5) * TILE, y:(it.y + 0.5) * TILE, taken:false, ph:Math.random() * 6.3};
  });
  puffs = []; figure = null;

  G.elapsed = 0; G.hasCard = false; G.hasKey = false; G.doorOpen = false;
  G.chalk = 0; G.hiding = false; G.seen = {}; G.tension = 0; G.hint = ''; G.climbing = false;
  G.hideKind = ''; G.hideSafe = 30; G.solved = {}; G.jam = {}; G.usedQ = {}; G.hiddenCaught = false;
  G.hallucT = 24;

  /* 探索记忆：一张透明画布，走亮过的地方往上叠白，叠得越多越"记得"，用于把黑暗抬亮一档 */
  exploredCv = document.createElement('canvas');
  exploredCv.width = WW; exploredCv.height = WH;
  exploredCx = exploredCv.getContext('2d');
  exploredCx.clearRect(0, 0, WW, WH);
  exploredCx.globalCompositeOperation = 'source-over';

  updateHud();
}

/* ================= 输入 ================= */
var input = {up:0, down:0, left:0, right:0, run:false, jx:0, jy:0, joyActive:false};

function bindInput(){
  window.addEventListener('keydown', function(e){
    var k = e.key;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].indexOf(k) >= 0) e.preventDefault();
    if(k === 'w' || k === 'W' || k === 'ArrowUp') input.up = 1;
    if(k === 's' || k === 'S' || k === 'ArrowDown') input.down = 1;
    if(k === 'a' || k === 'A' || k === 'ArrowLeft') input.left = 1;
    if(k === 'd' || k === 'D' || k === 'ArrowRight') input.right = 1;
    if(k === 'Shift') input.run = true;
    if(k === 'f' || k === 'F') toggleLight();
    if(k === 'e' || k === 'E' || k === ' ') interact();
    if(k === 'q' || k === 'Q') throwChalk();
    if(k === 'Escape'){ if(G.state === 'play') pauseGame(); else if(G.state === 'paused') resumeGame(); }
    if(G.state === 'quiz'){
      if(k === '1' || k === '2' || k === '3' || k === '4'){
        answerQ(['A','B','C','D'][parseInt(k, 10) - 1]);
      }
    }
  }, {passive:false});

  window.addEventListener('keyup', function(e){
    var k = e.key;
    if(k === 'w' || k === 'W' || k === 'ArrowUp') input.up = 0;
    if(k === 's' || k === 'S' || k === 'ArrowDown') input.down = 0;
    if(k === 'a' || k === 'A' || k === 'ArrowLeft') input.left = 0;
    if(k === 'd' || k === 'D' || k === 'ArrowRight') input.right = 0;
    if(k === 'Shift') input.run = false;
  });

  /* 虚拟摇杆：按下即以按下点为中心 */
  var joy = el.joy, knob = el.joyKnob, joyId = null, ox = 0, oy = 0;
  function joyStart(e){
    var p = e.changedTouches ? e.changedTouches[0] : e;
    joyId = p.identifier !== undefined ? p.identifier : 'm';
    var r = joy.getBoundingClientRect();
    ox = r.left + r.width / 2; oy = r.top + r.height / 2;
    input.joyActive = true;
    joyMove(e);
    e.preventDefault();
  }
  function joyMove(e){
    if(!input.joyActive) return;
    var p = null;
    if(e.changedTouches){
      for(var i = 0; i < e.changedTouches.length; i++) if(e.changedTouches[i].identifier === joyId) p = e.changedTouches[i];
      if(!p) return;
    }else{ p = e; }
    var dx = p.clientX - ox, dy = p.clientY - oy;
    var max = 52, d = Math.hypot(dx, dy) || 1;
    var k = Math.min(1, d / max);
    input.jx = dx / d * k; input.jy = dy / d * k;
    knob.style.transform = 'translate(' + (dx / d * k * 34) + 'px,' + (dy / d * k * 34) + 'px)';
    e.preventDefault();
  }
  function joyEnd(e){
    input.joyActive = false; input.jx = 0; input.jy = 0;
    knob.style.transform = 'translate(0,0)';
  }
  joy.addEventListener('touchstart', joyStart, {passive:false});
  joy.addEventListener('touchmove', joyMove, {passive:false});
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  /* 触屏按钮 */
  function hold(btn, on){
    btn.addEventListener('touchstart', function(e){ on(true); btn.classList.add('down'); e.preventDefault(); }, {passive:false});
    btn.addEventListener('touchend', function(e){ on(false); btn.classList.remove('down'); e.preventDefault(); }, {passive:false});
    btn.addEventListener('touchcancel', function(){ on(false); btn.classList.remove('down'); });
  }
  hold(el.bRun, function(v){ input.run = v; });
  el.bLight.addEventListener('click', function(e){ e.preventDefault(); toggleLight(); });
  el.bAct.addEventListener('click', function(e){ e.preventDefault(); interact(); });
  el.bChalk.addEventListener('click', function(e){ e.preventDefault(); throwChalk(); });
}

function bindDom(){
  el.btnBack.addEventListener('click', function(){ location.href = '../'; });
  el.btnStart.addEventListener('click', startGame);
  el.btnHelp.addEventListener('click', function(){ G.state === 'play' ? (pauseGame(), showOverlay('ovHelp')) : showOverlay('ovHelp'); });
  el.btnHelpClose.addEventListener('click', function(){ showOverlay(G.state === 'paused' ? 'ovPause' : G.state === 'play' ? null : 'ovStart'); });
  el.btnRules.addEventListener('click', function(){ showOverlay('ovHelp'); });
  el.btnResume.addEventListener('click', resumeGame);
  el.btnQuit.addEventListener('click', function(){ showOverlay('ovStart'); G.state = 'menu'; el.hud.hidden = true; });
  el.btnAgain.addEventListener('click', startGame);
  el.btnRetry.addEventListener('click', startGame);
  el.btnHomeWin.addEventListener('click', function(){ location.href = '../'; });
  el.btnHomeLose.addEventListener('click', function(){ location.href = '../'; });
}

function showOverlay(id){
  ['ovStart','ovWin','ovLose','ovPause','ovHelp','ovQuiz'].forEach(function(k){
    if(el[k]) el[k].classList.toggle('show', k === id);
  });
}

/* ================= 开局 / 暂停 / 结算 ================= */
function startGame(){
  resetGame();
  if(!QUIZ.pool.length){ buildPool(); refreshSetup(); }
  showOverlay(null);
  el.hud.hidden = false;
  G.state = 'play';
  SND.init(); SND.setTension(0);
  toast('熄灯了。走廊尽头有人在等你抬头。', 4.2);
  if(window.__esc) window.__esc.state = G;
}

function pauseGame(){
  if(G.state !== 'play') return;
  G.state = 'paused';
  showOverlay('ovPause');
}
function resumeGame(){
  showOverlay(null);
  G.state = 'play';
  SND.init();
}

function winGame(){
  if(G.state === 'win' || G.state === 'lose') return;
  G.state = 'win';
  SND.win();
  var s = record('win');
  el.winStats.innerHTML =
    '<div><b>' + fmtTime(G.elapsed) + '</b>这一趟用时</div>' +
    '<div><b>' + (s.escapes || 1) + '</b>累计逃出</div>' +
    '<div><b>' + fmtTime(s.bestTime || G.elapsed) + '</b>最快一次</div>';
  el.hud.hidden = true;
  showOverlay('ovWin');
}

function loseGame(){
  if(G.state !== 'play') return;
  G.state = 'lose';
  SND.lose();
  var s = record('lose');
  var lines = G.hiddenCaught ? [
    '柜门被从外面拉开了一条缝。它弯下腰，看了你很久。',
    '你听见有人在你藏身的地方站住了，然后开始一下一下地敲。',
    '你屏住呼吸，直到肺里发疼——然后它掀开了你头顶的桌面。',
    '它没有掀开你。它只是隔着门板，很轻地叫了一声你的名字。'
  ] : [
    '走廊的灯闪了一下，然后就没有然后了。',
    '它没有碰你。它只是站在门口，把门轻轻带上。',
    '你听见自己的名字被念了一遍，语速很慢。',
    '你想喊，喉咙里有粉笔灰的味道。'
  ];
  el.loseLine.textContent = lines[Math.floor(Math.random() * lines.length)];
  el.loseStats.innerHTML =
    '<div><b>' + fmtTime(G.elapsed) + '</b>坚持了</div>' +
    '<div><b>' + (s.left || 1) + '</b>被留下</div>' +
    '<div><b>' + (s.escapes || 0) + '</b>逃出过</div>';
  el.hud.hidden = true;
  showOverlay('ovLose');
}

function fmtTime(t){
  var m = Math.floor(t / 60), s = Math.floor(t % 60);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

/* ================= 交互 ================= */
function nearPoint(px, py, r){
  return Math.hypot(P.x - px, P.y - py) < r;
}
function nearestItem(){
  var best = null, bd = 44;
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it.taken) continue;
    var d = Math.hypot(P.x - it.x, P.y - it.y);
    if(d < bd){ bd = d; best = it; }
  }
  return best;
}
function hideSpot(){
  /* 离家具边缘 30px 以内就能钻进去；取最近的那件，按家具类型决定安全度 */
  var best = null, bd = 1e9;
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(!f.s || !HIDE[f.t]) continue;
    var x0 = f.x * TILE, y0 = f.y * TILE, x1 = x0 + f.w * TILE, y1 = y0 + f.h * TILE;
    var dx = Math.max(x0 - P.x, 0, P.x - x1);
    var dy = Math.max(y0 - P.y, 0, P.y - y1);
    var d = Math.hypot(dx, dy);
    if(d >= 30) continue;
    /* 距离差在 14px 内时，优先更安全的（HIDE[kind].safe 越小越安全）：站在柜子边上就不会被判成桌下 */
    if(!best || d < bd - 14 || (Math.abs(d - bd) <= 14 && HIDE[f.t].safe < HIDE[best.kind].safe)){
      bd = Math.min(bd, d);
      best = {kind:f.t, x:(x0 + x1) / 2, y:(y0 + y1) / 2, d:d};
    }
  }
  return best;
}
function puzzleNear(){
  for(var i = 0; i < PUZZLES.length; i++){
    var pz = PUZZLES[i];
    if(pz.gate || G.solved[pz.id]) continue;
    if(Math.hypot(P.x - pz.px, P.y - pz.py) < pz.r) return pz;
  }
  return null;
}
function onGate(){
  var tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE);
  if(charAt(tx, ty) === 'E') return true;
  var gx = 35.5 * TILE, gy = 25.5 * TILE;
  return Math.hypot(P.x - gx, P.y - gy) < 62;
}
function nearLockedDoor(){
  var dx = (27 + 0.5) * TILE, dy = (12 + 0.5) * TILE;
  return Math.hypot(P.x - dx, P.y - dy) < 64;
}

function interact(){
  if(G.state !== 'play') return;

  if(G.hiding){
    var wasKind = G.hideKind;
    G.hiding = false; G.hideKind = '';
    toast((HIDE[wasKind] ? HIDE[wasKind].label : '藏身处') + '——你慢慢挪了出来。', 2);
    return;
  }

  if(onGate()){
    if(!G.hasKey){ toast('铁栅栏落着。门内侧的密码键盘亮绿灯——要钥匙，也要题。', 3.4); SND.creak(); return; }
    openQuiz('gate');
    return;
  }

  var pz = puzzleNear();
  if(pz){ openQuiz(pz.id); return; }
  if(nearLockedDoor() && !G.doorOpen){
    if(G.hasCard){
      G.doorOpen = true; SND.click(); SND.creak();
      toast('「咔哒。」门开了。声音在走廊里传得有点远。', 3);
      noiseAt(P.x, P.y, 280);
    }else{
      toast('门上有读卡器。红灯一闪一闪的——得先有卡。', 3);
    }
    return;
  }
  var it = nearestItem();
  if(it){ pickItem(it); return; }

  var spot = hideSpot();
  if(spot){
    G.hiding = true; G.hideKind = spot.kind; G.hideSafe = HIDE[spot.kind].safe;
    SND.creak();
    toast(HIDE[spot.kind].line, 2.6);
    return;
  }
  toast('这里没什么可动的。', 1.4);
}

function pickItem(it){
  it.taken = true;
  SND.click();
  if(it.t === 'keycard'){
    G.hasCard = true;
    toast('门禁卡。背面用铅笔写着两个字：快跑。', 3.6);
  }else if(it.t === 'key'){
    G.hasKey = true;
    toast('钥匙串上多了一把没见过的钥匙。校门那把。', 3.6);
  }else if(it.t === 'battery'){
    P.bat = Math.min(100, P.bat + 35);
    toast('手电又亮了一点。', 2);
  }else if(it.t === 'chalk'){
    G.chalk++;
    toast('半截粉笔。扔出去能出声，声音能替你走一段路。', 2.8);
  }
  updateHud();
}

function toggleLight(){
  if(G.state !== 'play') return;
  if(P.bat <= 0 && !P.light){ toast('手电没电了。摸摸抽屉，找电池。', 2.4); return; }
  P.light = !P.light;
  SND.click();
}

function throwChalk(){
  if(G.state !== 'play') return;
  if(G.chalk <= 0){ toast('口袋里没有粉笔了。', 1.6); return; }
  G.chalk--;
  var tx = P.x + Math.cos(P.face) * 150, ty = P.y + Math.sin(P.face) * 150;
  puffs.push({x:tx, y:ty, t:0, life:1.6});
  noiseAt(tx, ty, 340);
  SND.noise(0.18, 'bandpass', 1600, 2, 0.09, 700);
  updateHud();
}

function noiseAt(x, y, r){
  if(AI.state === 'chase') return;
  if(Math.hypot(AI.x - x, AI.y - y) < r){
    AI.state = 'investigate';
    AI.target = {x:x + (Math.random() - 0.5) * 50, y:y + (Math.random() - 0.5) * 50};
    AI.path = [];
  }
}

/* ================= 出题设定（复用守城题库） ================= */
var QUIZ_KEY = 'escape_v1_quiz';
var QUIZ = { s:'数学', g:'五年级', lv:'all', n:3, pool:[], run:null };

function loadQuiz(){
  try{
    var o = JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}');
    if(o.s) QUIZ.s = o.s;
    if(o.g) QUIZ.g = o.g;
    if(o.lv) QUIZ.lv = o.lv;
    if(o.n) QUIZ.n = o.n;
  }catch(e){}
}
function saveQuiz(){
  try{ localStorage.setItem(QUIZ_KEY, JSON.stringify({s:QUIZ.s, g:QUIZ.g, lv:QUIZ.lv, n:QUIZ.n})); }catch(e){}
}
/* 题库筛选：同科目 + 同年级；难度不够就退回整个年级，再不够退回整个科目 */
function buildPool(){
  var all = window.ESCAPE_QUESTIONS || [];
  var pool = all.filter(function(q){ return q.s === QUIZ.s && q.g.indexOf(QUIZ.g) === 0; });
  if(QUIZ.lv !== 'all'){
    var t = pool.filter(function(q){ return q.lv === QUIZ.lv; });
    if(t.length >= 20) pool = t;
  }
  if(pool.length < 20) pool = all.filter(function(q){ return q.s === QUIZ.s; });
  QUIZ.pool = pool;
  return pool.length;
}
function drawQuestions(n){
  var out = [], guard = 0;
  while(out.length < n && guard++ < 800 && QUIZ.pool.length){
    var q = QUIZ.pool[Math.floor(Math.random() * QUIZ.pool.length)];
    if(!q || G.usedQ[q.q]) continue;
    G.usedQ[q.q] = 1;
    out.push(q);
  }
  while(out.length < n && QUIZ.pool.length){
    out.push(QUIZ.pool[Math.floor(Math.random() * QUIZ.pool.length)]);
  }
  return out;
}
function esc(t){
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function openQuiz(pid){
  var pz = puzzleById(pid);
  if(!pz || G.solved[pid]) return;
  if((G.jam[pid] || 0) > 0){ toast('这道锁被你按死了，再等 ' + Math.ceil(G.jam[pid]) + ' 秒。', 2.2); SND.click(); return; }
  if(!QUIZ.pool.length) buildPool();
  if(!QUIZ.pool.length){ toast('题库没载进来。刷新一下页面再试。', 2.6); return; }
  QUIZ.run = { pid:pid, need:QUIZ.n, done:0, strikes:0, i:0, busy:false,
               qs:drawQuestions(Math.max(QUIZ.n, QUIZ.n + 2)) };
  G.state = 'quiz';
  el.hud.hidden = true;
  el.touch.hidden = true;
  renderQ();
  showOverlay('ovQuiz');
  SND.click();
}

function renderQ(){
  var run = QUIZ.run;
  if(!run) return;
  var pz = puzzleById(run.pid), q = run.qs[run.i];
  if(!q){ endQuiz(true); return; }
  el.qLock.textContent = pz.name + ' · ' + pz.sub;
  el.qBar.style.transform = 'scaleX(' + (run.done / run.need) + ')';
  el.qCount.textContent = '已答对 ' + run.done + ' / ' + run.need + (run.strikes ? ' · 答错 ' + run.strikes + ' 次' : '');
  el.qText.textContent = q.q;
  el.qFeed.textContent = ''; el.qFeed.className = 'qfeed';
  var opts = [['A', q.a], ['B', q.b], ['C', q.c], ['D', q.d]];
  var html = '';
  for(var i = 0; i < 4; i++){
    html += '<button class="opt" data-o="' + opts[i][0] + '"><i>' + opts[i][0] + '</i><span>' + esc(opts[i][1]) + '</span></button>';
  }
  el.qOpts.innerHTML = html;
  for(var j = 0; j < el.qOpts.children.length; j++){
    (function(b){ b.onclick = function(){ answerQ(b.dataset.o); }; })(el.qOpts.children[j]);
  }
}

function answerQ(letter){
  var run = QUIZ.run;
  if(!run || run.busy) return;
  run.busy = true;
  var q = run.qs[run.i];
  var right = letter === q.k;
  var btns = el.qOpts.children;
  for(var i = 0; i < btns.length; i++){
    var L = btns[i].dataset.o;
    if(L === q.k) btns[i].classList.add('ok');
    else if(L === letter) btns[i].classList.add('bad');
    else btns[i].classList.add('dim');
  }
  if(right){
    run.done++;
    SND.click();
    el.qFeed.className = 'qfeed ok';
    el.qFeed.textContent = '对了。' + (q.e ? ' ' + q.e : '');
  }else{
    run.strikes++;
    SND.noise(0.3, 'bandpass', 900, 1.6, 0.16, 500);
    el.qFeed.className = 'qfeed bad';
    el.qFeed.textContent = '错了，正确的是 ' + q.k + '。' + (q.e ? ' ' + q.e : '') + '（声音已经出去了。）';
  }
  el.qBar.style.transform = 'scaleX(' + (run.done / run.need) + ')';
  el.qCount.textContent = '已答对 ' + run.done + ' / ' + run.need + (run.strikes ? ' · 答错 ' + run.strikes + ' 次' : '');

  setTimeout(function(){
    if(QUIZ.run !== run) return;
    run.busy = false;
    if(run.strikes >= 3){ jamQuiz(); return; }
    if(run.done >= run.need){ endQuiz(true); return; }
    run.i++;
    if(run.i >= run.qs.length) run.qs = run.qs.concat(drawQuestions(1));
    renderQ();
  }, right ? 780 : 1500);
}

/* 按错三次：锁自己锁死，冷却 15 秒，响声很大 */
function jamQuiz(){
  var run = QUIZ.run;
  if(!run) return;
  G.jam[run.pid] = 15;
  QUIZ.run = null;
  showOverlay(null);
  el.hud.hidden = false;
  el.touch.hidden = !coarsePointer();
  G.state = 'play';
  noiseAt(P.x, P.y, 620);
  SND.stinger();
  toast('你按错了太多次，锁自己锁死了。这次声音很大——它在往这边走。', 5);
  updateHud();
}

function endQuiz(ok){
  var run = QUIZ.run;
  if(!run) return;
  var pz = puzzleById(run.pid);
  QUIZ.run = null;
  showOverlay(null);
  el.hud.hidden = false;
  el.touch.hidden = !coarsePointer();
  G.state = 'play';
  if(run.strikes > 0) noiseAt(P.x, P.y, Math.min(600, 220 + run.strikes * 170));
  if(ok && pz){
    G.solved[pz.id] = true;
    SND.click(); SND.creak();
    if(pz.reward === 'card') G.hasCard = true;
    if(pz.reward === 'key') G.hasKey = true;
    toast(pz.done, 4.2);
    if(pz.gate){ G.state = 'winning'; startGateOpen(); }
  }
  updateHud();
}

/* 出题设定面板的按钮 */
function bindSetup(){
  loadQuiz();
  buildPool();
  var picks = document.querySelectorAll('.pick');
  Array.prototype.forEach.call(picks, function(b){
    b.addEventListener('click', function(){
      if(b.dataset.s) QUIZ.s = b.dataset.s;
      else if(b.dataset.g) QUIZ.g = b.dataset.g;
      else if(b.dataset.lv) QUIZ.lv = b.dataset.lv;
      else if(b.dataset.n) QUIZ.n = parseInt(b.dataset.n, 10) || 3;
      saveQuiz(); buildPool(); refreshSetup();
      SND.click();
    });
  });
  refreshSetup();
}
function refreshSetup(){
  Array.prototype.forEach.call(document.querySelectorAll('.pick'), function(b){
    var on = false;
    if(b.dataset.s) on = b.dataset.s === QUIZ.s;
    else if(b.dataset.g) on = b.dataset.g === QUIZ.g;
    else if(b.dataset.lv) on = b.dataset.lv === QUIZ.lv;
    else if(b.dataset.n) on = parseInt(b.dataset.n, 10) === QUIZ.n;
    b.classList.toggle('on', on);
  });
  if(el.poolInfo){
    el.poolInfo.textContent = '题库 ' + QUIZ.pool.length + ' 道 · 每道锁 ' + QUIZ.n + ' 题';
  }
}

/* ================= 遇袭 / 逃出 ================= */
function startGateOpen(){
  G.climbing = true;
  G.hint = '正在拉开门闩……';
  SND.creak();
  setTimeout(function(){
    if(G.state === 'winning' || G.state === 'play'){
      G.climbing = false;
      winGame();
    }
  }, 1400);
}

/* ================= 主循环 ================= */
function loop(ts){
  var dt = Math.min(0.05, (ts - lastT) / 1000 || 0);
  lastT = ts;
  if(G.state === 'play' || G.state === 'winning') update(dt);
  render();
  requestAnimationFrame(loop);
}

function update(dt){
  G.elapsed += dt;
  for(var jk in G.jam){ if(G.jam[jk] > 0) G.jam[jk] = Math.max(0, G.jam[jk] - dt); }
  updatePlayer(dt);
  updateHunter(dt);
  updatePuffs(dt);
  updateTriggers();
  updateHorror(dt);
  updateTension(dt);
  updateHud();
}

/* ---------- 玩家 ---------- */
function canBeAt(x, y){
  var r = 13;
  var x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  var y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for(var ty = y0; ty <= y1; ty++){
    for(var tx = x0; tx <= x1; tx++){ if(blocked(tx, ty)) return false; }
  }
  return true;
}
function slide(e, dx, dy){
  var steps = Math.max(1, Math.ceil((Math.abs(dx) + Math.abs(dy)) / 7));
  for(var i = 0; i < steps; i++){
    var sx = dx / steps, sy = dy / steps;
    if(canBeAt(e.x + sx, e.y)) e.x += sx;
    if(canBeAt(e.x, e.y + sy)) e.y += sy;
  }
}

function updatePlayer(dt){
  if(G.climbing) return;
  var ax = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.jx;
  var ay = (input.down ? 1 : 0) - (input.up ? 1 : 0) + input.jy;
  var len = Math.hypot(ax, ay);
  if(len > 1){ ax /= len; ay /= len; len = 1; }

  P.moving = len > 0.14 && !G.hiding;
  if(P.moving) P.face = Math.atan2(ay, ax);

  P.run = input.run && P.sta > 2 && P.moving;
  var speed = G.hiding ? 0 : (P.run ? 176 : 100);
  if(P.moving && speed > 0){
    slide(P, ax * speed * dt, ay * speed * dt);
    P.stepAcc += speed * dt;
    var stride = P.run ? 30 : 36;
    if(P.stepAcc > stride){ P.stepAcc = 0; SND.step(P.run); }
  }else{
    P.stepAcc = 0;
  }

  if(P.run) P.sta = Math.max(0, P.sta - 27 * dt);
  else P.sta = Math.min(100, P.sta + (P.moving ? 9 : 20) * dt);

  P.noise = G.hiding ? 0 : (P.moving ? (P.run ? 300 : 120) : 0);

  if(P.light && P.bat > 0) P.bat = Math.max(0, P.bat - 1.05 * dt);
  if(P.bat <= 0 && P.light){ P.light = false; toast('手电灭了。', 1.8); }

  /* 记忆光：把走过的地方烤进探索图——暗，但不是纯黑。限频，否则几帧就全亮 */
  G.markT = (G.markT || 0) - dt;
  if(P.light && P.bat > 0 && P.moving && G.markT <= 0){ G.markT = 0.14; markExplored(); }
}

function markExplored(){
  var r = 230 + Math.sin(G.elapsed * 4.3) * 6;
  var g = exploredCx.createRadialGradient(P.x, P.y, 10, P.x, P.y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.075)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  exploredCx.fillStyle = g;
  exploredCx.beginPath(); exploredCx.arc(P.x, P.y, r, 0, 6.3); exploredCx.fill();
}

/* ---------- 追捕者：AI罪 ---------- */
var PATROL = [[4,10],[12,10],[20,10],[28,10],[33,10],[36,14],[36,22],[33,17],[24,10],[16,10]];

function tileOf(e){ return {tx:Math.floor(e.x / TILE), ty:Math.floor(e.y / TILE)}; }

function findPath(from, to){
  if(!from || !to) return [];
  var start = from.ty * W + from.tx, goal = to.ty * W + to.tx;
  if(blocked(to.tx, to.ty)) return [];
  if(start === goal) return [];
  var prev = new Int32Array(W * H).fill(-1);
  var seen = new Uint8Array(W * H);
  var q = new Int32Array(W * H), qh = 0, qt = 0;
  seen[start] = 1; q[qt++] = start;
  while(qh < qt){
    var cur = q[qh++];
    if(cur === goal) break;
    var cx = cur % W, cy = (cur / W) | 0;
    for(var d = 0; d < 4; d++){
      var nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0);
      var ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if(nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      var ni = ny * W + nx;
      if(seen[ni] || blocked(nx, ny)) continue;
      seen[ni] = 1; prev[ni] = cur; q[qt++] = ni;
    }
  }
  if(!seen[goal]) return [];
  var out = [], c = goal;
  while(c !== start && c >= 0){ out.push([c % W, (c / W) | 0]); c = prev[c]; }
  out.reverse();
  return out;
}

function hasLOS(ax, ay, bx, by){
  var dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d / 12);
  for(var i = 1; i < n; i++){
    var x = ax + dx * i / n, y = ay + dy * i / n;
    var tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if(charAt(tx, ty) === '#') return false;
    if(solidGrid[ty * W + tx]) return false;
  }
  return true;
}

function updateHunter(dt){
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);
  var lit = P.light && P.bat > 0;
  var range = G.hiding ? (G.hideSafe || 30) : (lit ? 470 : 235);

  /* 躲在里面也会被掀开：它贴到这个距离就完了 */
  if(G.hiding && d < (G.hideSafe || 30)){
    G.hiddenCaught = true;
    loseGame();
    return;
  }
  var ang = Math.abs(angDiff(Math.atan2(P.y - AI.y, P.x - AI.x), AI.face));
  var inAngle = ang < 1.15 || d < 92;
  var sees = d < range && inAngle && hasLOS(AI.x, AI.y, P.x, P.y);

  if(sees){
    AI.sight += dt * (2.4 - 1.2 * Math.min(1, d / 520)) * (G.hiding ? 0.5 : 1);
  }else{
    AI.sight -= dt * 0.9;
  }
  AI.sight = clamp(AI.sight, 0, 1.5);

  if(AI.sight >= 1 && AI.state !== 'chase'){
    AI.state = 'chase'; AI.lostT = 0; AI.path = [];
    AI.lastSeen = {x:P.x, y:P.y};
    onSpotted();
  }

  /* 听觉：墙那边的脚步 */
  AI.hearT -= dt;
  if(AI.hearT <= 0 && P.noise > 0 && AI.state !== 'chase'){
    AI.hearT = 0.42;
    if(d < P.noise * 1.1){
      AI.state = 'investigate';
      AI.target = {x:P.x + (Math.random() - 0.5) * 60, y:P.y + (Math.random() - 0.5) * 60};
      AI.path = [];
    }
  }

  var speed = 92;
  if(AI.state === 'chase'){
    speed = 168;
    if(sees){ AI.lostT = 0; AI.lastSeen = {x:P.x, y:P.y}; AI.sight = 1.2; }
    else { AI.lostT += dt; }
    if(AI.lostT > 2.3){
      AI.state = 'search'; AI.target = AI.lastSeen ? {x:AI.lastSeen.x, y:AI.lastSeen.y} : {x:P.x, y:P.y}; AI.path = []; AI.waitT = 3.5;
    }
    AI.think -= dt;
    if(AI.think <= 0 && AI.lastSeen){
      AI.think = 0.3;
      AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.lastSeen.x / TILE), ty:Math.floor(AI.lastSeen.y / TILE)});
    }
  }else if(AI.state === 'investigate'){
    speed = 126;
    if(!AI.path.length && AI.target) AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.target.x / TILE), ty:Math.floor(AI.target.y / TILE)});
    if(AI.target && Math.hypot(AI.x - AI.target.x, AI.y - AI.target.y) < 26){ AI.state = 'search'; AI.waitT = 2.6; AI.path = []; }
  }else if(AI.state === 'search'){
    speed = 118;
    AI.waitT -= dt;
    if(AI.waitT <= 0){ AI.state = 'patrol'; AI.path = []; AI.sight = 0; AI.target = null; }
    AI.face += dt * 1.5 * Math.sin(G.elapsed * 1.7);
  }else{
    /* 巡逻：沿走廊来回，到点停一下，原地转头看 */
    if(AI.path.length){
      /* 移动在下面统一处理 */
    }else if(AI.waitT > 0){
      AI.waitT -= dt;
      AI.face += dt * 1.15;
    }else{
      var wp = PATROL[AI.patrolI % PATROL.length];
      var np = findPath(tileOf(AI), {tx:wp[0], ty:wp[1]});
      if(np.length){ AI.path = np; }
      else { AI.patrolI++; AI.waitT = 0.5; }
    }
  }

  /* 沿路径走 */
  if(AI.path.length){
    var node = AI.path[0];
    var tx2 = (node[0] + 0.5) * TILE, ty2 = (node[1] + 0.5) * TILE;
    var vx = tx2 - AI.x, vy = ty2 - AI.y, l = Math.hypot(vx, vy) || 1;
    var stepLen = Math.min(l, speed * dt);
    AI.x += vx / l * stepLen; AI.y += vy / l * stepLen;
    AI.face = Math.atan2(vy, vx);
    if(l < 5){
      AI.path.shift();
      if(!AI.path.length){
        if(AI.state === 'patrol'){ AI.waitT = 1.5; AI.patrolI++; }
        else if(AI.state === 'search'){ AI.waitT = Math.max(AI.waitT, 1.5); }
      }
    }
  }

  /* 抓到你 */
  var d2 = Math.hypot(P.x - AI.x, P.y - AI.y);
  if(d2 < 24 && !G.climbing) loseGame();
}

function onSpotted(){
  SND.stinger();
  el.flash.classList.remove('hit');
  void el.flash.offsetWidth;
  el.flash.classList.add('hit');
  if(!G.seen.spotted){
    G.seen.spotted = 1;
    toast('它开始跑了。别回头。', 3);
  }
}

/* ---------- 粉笔烟 ---------- */
function updatePuffs(dt){
  for(var i = puffs.length - 1; i >= 0; i--){
    puffs[i].t += dt;
    if(puffs[i].t > puffs[i].life) puffs.splice(i, 1);
  }
}

/* ---------- 墙上的话 ---------- */
var ZONES = [
  {x:1,y:9,w:38,h:3,k:'corr',text:'走廊比记忆里长。灯只亮一半，另一半是它走出来的。'},
  {x:29,y:1,w:10,h:7,k:'office',text:'红榜还贴在这儿。第一名那张脸被人抠掉了。'},
  {x:9,y:13,w:6,h:12,k:'stairs',text:'楼上的灯全灭着。别上去——它喜欢有人先上去。'},
  {x:16,y:13,w:8,h:12,k:'wc',text:'最里面那格门反锁着，里面有人在咳嗽。你没敢应。'},
  {x:1,y:13,w:7,h:12,k:'storeroom',text:'粉笔灰被扫成一堆，摆成箭头，指着门卫室。'},
  {x:25,y:13,w:6,h:12,k:'guard',text:'值班表上今天没有人。茶杯还是温的。'},
  {x:32,y:13,w:7,h:12,k:'hall',text:'大门就在前面。玻璃上有一排掌印——是从外面按的。'}
];
function updateTriggers(){
  var tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE);
  for(var i = 0; i < ZONES.length; i++){
    var z = ZONES[i];
    if(G.seen[z.k]) continue;
    if(tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h){
      G.seen[z.k] = 1;
      toast(z.text, 4.6);
      if(z.k === 'hall') SND.whisper();
    }
  }
}

/* ---------- 心理恐怖：幻觉、呼吸 ---------- */
function updateHorror(dt){
  G.hallucT -= dt;
  if(G.hallucT <= 0){
    G.hallucT = 26 + Math.random() * 26;
    if(G.tension < 0.4){
      spawnFigure();
      SND.whisper();
      var lines = ['有人在你背后，很轻地念了一遍你的名字。', '你数过走廊有 9 扇门。刚才好像是 10 扇。',
                   '楼梯口多了一双鞋。你确认过，刚才没有。', '有人在笑，声音像粉笔在黑板上断掉。'];
      toast(lines[Math.floor(Math.random() * lines.length)], 3.4);
    }
  }
  if(figure){
    figure.t += dt;
    if(figure.t > figure.life) figure = null;
  }
}

function spawnFigure(){
  var side = Math.random();
  var x = P.x + (side < 0.5 ? -1 : 1) * (160 + Math.random() * 120);
  var y = P.y + (Math.random() - 0.5) * 180;
  x = clamp(x, 40, WW - 40); y = clamp(y, 40, WH - 40);
  figure = {x:x, y:y, t:0, life:1.5};
}

function updateTension(dt){
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);
  var near = clamp(1 - (d - 70) / 420, 0, 1);
  var v = near * 0.8;
  if(AI.state === 'chase') v = Math.max(v, 0.85);
  G.tension = G.tension * 0.9 + v * 0.1;
  SND.setTension(G.tension);
  /* 心跳 */
  if(G.tension > 0.14){
    G.beatT = (G.beatT || 0) - dt;
    if(G.beatT <= 0){
      G.beatT = 1.15 - 0.75 * G.tension;
      SND.thump(G.tension);
      setTimeout(function(){ SND.thump(G.tension * 0.7); }, 150);
    }
  }
}

/* ================= 绘制 ================= */
function render(){
  var ctx = mainCtx;
  var cx = (WW <= vw) ? (WW - vw) / 2 : clamp(P.x - vw / 2, 0, WW - vw);
  var cy = (WH <= vh) ? (WH - vh) / 2 : clamp(P.y - vh / 2, 0, WH - vh);
  cam.x = cx; cam.y = cy;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-cx, -cy);

  ctx.drawImage(worldCv, 0, 0);
  drawItems(ctx);
  drawPuzzles(ctx);
  drawPuffs(ctx);
  drawHunter(ctx);
  drawPlayer(ctx);
  drawBeam(ctx);
  ctx.restore();

  drawDarkness(ctx);
  drawWarm(ctx, cx, cy);
  drawFigure(ctx, cx, cy);
  drawVignette(ctx);
  drawGateProgress(ctx);
}

function drawItems(ctx){
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it.taken) continue;
    var pulse = 0.62 + Math.sin(G.elapsed * 2.4 + it.ph) * 0.3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(it.x, it.y, 1, it.x, it.y, 30);
    g.addColorStop(0, it.t === 'keycard' ? 'rgba(120,200,235,' + (0.32 * pulse) + ')'
      : it.t === 'key' ? 'rgba(242,200,90,' + (0.34 * pulse) + ')'
      : it.t === 'battery' ? 'rgba(120,235,170,' + (0.28 * pulse) + ')'
      : 'rgba(240,240,235,' + (0.26 * pulse) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(it.x, it.y, 30, 0, 6.3); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(it.x, it.y);
    if(it.t === 'keycard'){
      ctx.fillStyle = '#8FD3EC'; ctx.fillRect(-7, -5, 14, 10);
      ctx.fillStyle = '#0C1A22'; ctx.fillRect(-5, -3, 6, 2);
    }else if(it.t === 'key'){
      ctx.strokeStyle = '#F2C85A'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-4, 0, 4, 0, 6.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(8, 0); ctx.moveTo(6, 0); ctx.lineTo(6, 4); ctx.stroke();
    }else if(it.t === 'battery'){
      ctx.fillStyle = '#7BE3A8'; ctx.fillRect(-4, -7, 8, 14);
      ctx.fillStyle = '#0B1116'; ctx.fillRect(-2, -9, 4, 3);
    }else{
      ctx.fillStyle = '#EDEAE2'; ctx.fillRect(-8, -2, 16, 4);
    }
    ctx.restore();
  }
}

function drawPuffs(ctx){
  for(var i = 0; i < puffs.length; i++){
    var p = puffs[i], k = p.t / p.life;
    ctx.save();
    ctx.strokeStyle = 'rgba(230,236,242,' + (0.30 * (1 - k)) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 8 + k * 34, 0, 6.3); ctx.stroke();
    ctx.restore();
  }
}

function drawPlayer(ctx){
  var k = G.hiding ? 0.62 : 1;
  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(0, 8, 15 * k, 7 * k, 0, 0, 6.3); ctx.fill();

  ctx.rotate(P.face + Math.PI / 2);
  /* 肩膀和背：一个有点驼的人 */
  ctx.fillStyle = '#2C3A48';
  ctx.beginPath(); ctx.ellipse(0, 2 * k, 12 * k, 16 * k, 0, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(150,180,205,.30)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#3A4B5C';
  ctx.beginPath(); ctx.ellipse(0, -4 * k, 10 * k, 8 * k, 0, 0, 6.3); ctx.fill();
  /* 头 */
  ctx.fillStyle = '#9C8B78';
  ctx.beginPath(); ctx.arc(0, -9 * k, 6.5 * k, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(20,16,14,.55)';
  ctx.beginPath(); ctx.arc(0, -11 * k, 5.2 * k, Math.PI * 0.05, Math.PI * 0.95, true); ctx.fill();
  ctx.restore();
}

function drawBeam(ctx){
  if(!P.light || P.bat <= 0) return;
  var layers = [[0.70, 0.9, 0.055], [0.56, 0.62, 0.075], [0.36, 0.34, 0.09]];
  /* 躲在柜子/桌下时，光被挡住大半：只留膝盖前一小片 */
  var hideK = G.hiding ? 0.34 : 1, hideA = G.hiding ? 0.45 : 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for(var i = 0; i < layers.length; i++){
    var reach = 320 * layers[i][1] * hideK, spread = layers[i][0] * (G.hiding ? 0.7 : 1);
    var g = ctx.createRadialGradient(P.x, P.y, 12, P.x, P.y, reach);
    g.addColorStop(0, 'rgba(255,236,198,' + (layers[i][2] * hideA) + ')');
    g.addColorStop(0.6, 'rgba(255,230,185,' + (layers[i][2] * 0.45 * hideA) + ')');
    g.addColorStop(1, 'rgba(255,225,175,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(P.x, P.y);
    ctx.arc(P.x, P.y, reach, P.face - spread, P.face + spread);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawHunter(ctx){
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);
  var chase = AI.state === 'chase';
  ctx.save();
  ctx.translate(AI.x, AI.y);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.ellipse(0, 10, 17, 8, 0, 0, 6.3); ctx.fill();

  ctx.rotate(AI.face + Math.PI / 2);
  /* 太长的一件外套，下摆是破的 */
  ctx.fillStyle = '#080B10';
  ctx.beginPath();
  ctx.moveTo(-14, 4); ctx.quadraticCurveTo(-16, 26, -8, 30);
  ctx.lineTo(-4, 25); ctx.lineTo(0, 31); ctx.lineTo(4, 25); ctx.lineTo(8, 30);
  ctx.quadraticCurveTo(16, 26, 14, 4);
  ctx.quadraticCurveTo(0, -8, -14, 4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = chase ? 'rgba(224,90,69,.6)' : 'rgba(120,150,175,.22)';
  ctx.lineWidth = 1.4; ctx.stroke();
  /* 肩、白脸、两只眼 */
  ctx.fillStyle = '#111821';
  ctx.beginPath(); ctx.ellipse(0, -2, 11, 7, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = '#D2DCE6';
  ctx.beginPath(); ctx.ellipse(0, -11, 8, 10, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(15,10,12,.9)';
  ctx.beginPath(); ctx.ellipse(-3.2, -13, 1.7, 2.2, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3.2, -13, 1.7, 2.2, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  /* 极淡的红晕，说明它在附近 */
  if(d < 520){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(AI.x, AI.y, 4, AI.x, AI.y, 46);
    g.addColorStop(0, 'rgba(180,50,40,.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(AI.x, AI.y, 46, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}

function drawPuzzles(ctx){
  var sp = (G.state === 'play' && !G.hiding) ? hideSpot() : null;
  if(sp){
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(130,190,215,.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 27 + Math.sin(G.elapsed * 3) * 2, 0, 6.3); ctx.stroke();
    ctx.restore();
  }
  for(var i = 0; i < PUZZLES.length; i++){
    var pz = PUZZLES[i];
    if(G.solved[pz.id]) continue;
    if(pz.gate && !G.hasKey && Math.hypot(P.x - (35.5 * TILE), P.y - (24.6 * TILE)) > 220) continue;
    var x = pz.gate ? 35.5 * TILE : pz.px;
    var y = pz.gate ? 24.85 * TILE : pz.py;
    var jamming = (G.jam[pz.id] || 0) > 0;
    var col = jamming ? '224,90,69' : '242,169,59';
    var pulse = 0.55 + Math.sin(G.elapsed * 2.2 + i * 1.7) * 0.28;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 2, x, y, pz.gate ? 78 : 50);
    g.addColorStop(0, 'rgba(' + col + ',' + (0.2 * pulse) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, pz.gate ? 78 : 50, 0, 6.3); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(' + col + ',.92)';
    ctx.fillStyle = 'rgba(' + col + ',.92)';
    ctx.lineWidth = 1.8;
    if(pz.gate){
      ctx.strokeRect(-11, -14, 22, 26);
      ctx.fillRect(-7, -10, 14, 4);
      ctx.beginPath(); ctx.arc(-4, 2, 1.5, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 2, 1.5, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(4, 2, 1.5, 0, 6.3); ctx.fill();
    }else if(pz.id === 'safe'){
      ctx.strokeRect(-12, -13, 24, 24);
      ctx.beginPath(); ctx.arc(0, -1, 6, 0, 6.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(0, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(4, 1); ctx.stroke();
    }else{
      ctx.strokeRect(-14, -8, 28, 16);
      ctx.beginPath(); ctx.arc(0, -2, 3, Math.PI, 0); ctx.stroke();
    }
    ctx.font = 'bold 9px -apple-system,"PingFang SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(jamming ? '锁死' : (QUIZ.n + '题'), 0, pz.id === 'safe' ? 24 : 23);
    ctx.restore();
  }
}

function drawDarkness(ctx){
  var lx = lightCx;
  lx.setTransform(dpr, 0, 0, dpr, 0, 0);
  lx.clearRect(0, 0, vw, vh);
  lx.fillStyle = 'rgba(2,5,9,0.965)';
  lx.fillRect(0, 0, vw, vh);
  lx.globalCompositeOperation = 'destination-out';

  /* 走过的记忆：暗，但不是全黑 */
  lx.globalAlpha = 0.62;
  lx.drawImage(exploredCv, -cam.x, -cam.y);
  lx.globalAlpha = 1;

  /* 手电：近身一小圈 + 朝向前方的一束 */
  var lit = P.light && P.bat > 0;
  var px = P.x - cam.x, py = P.y - cam.y;
  var hideK = G.hiding ? 0.42 : 1;   /* 躲进去以后，能看见的那一小块也缩掉 */
  var R = (lit ? 118 : 78) * hideK;
  var g = lx.createRadialGradient(px, py, 6, px, py, R);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.6, 'rgba(0,0,0,.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lx.fillStyle = g;
  lx.beginPath(); lx.arc(px, py, R, 0, 6.3); lx.fill();

  if(lit){
    var reach = 315 * hideK, sp = 0.56 * (G.hiding ? 0.62 : 1);
    var gc = lx.createRadialGradient(px, py, 24, px, py, reach);
    gc.addColorStop(0, 'rgba(0,0,0,.96)');
    gc.addColorStop(0.5, 'rgba(0,0,0,.80)');
    gc.addColorStop(0.82, 'rgba(0,0,0,.38)');
    gc.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = gc;
    lx.beginPath(); lx.moveTo(px, py); lx.arc(px, py, reach, P.face - sp, P.face + sp); lx.closePath(); lx.fill();
  }

  /* 走廊应急灯 */
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var flick = 0.7 + Math.sin(G.elapsed * (1.7 + i * 0.4) + i) * 0.22 + (Math.random() < 0.03 ? -0.35 : 0);
    var lxp = (L.x + 0.5) * TILE - cam.x, lyp = (L.y + 0.5) * TILE - cam.y;
    if(lxp < -140 || lyp < -140 || lxp > vw + 140 || lyp > vh + 140) continue;
    var gg = lx.createRadialGradient(lxp, lyp, 2, lxp, lyp, 110);
    gg.addColorStop(0, 'rgba(0,0,0,' + clamp(flick, 0, 1) * 0.85 + ')');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = gg;
    lx.beginPath(); lx.arc(lxp, lyp, 110, 0, 6.3); lx.fill();
  }

  /* 它自带一小圈光，你才能在黑里认出它 */
  var hx = AI.x - cam.x, hy = AI.y - cam.y;
  if(hx > -80 && hy > -80 && hx < vw + 80 && hy < vh + 80){
    var hg = lx.createRadialGradient(hx, hy, 2, hx, hy, 68);
    hg.addColorStop(0, 'rgba(0,0,0,.55)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = hg;
    lx.beginPath(); lx.arc(hx, hy, 68, 0, 6.3); lx.fill();
  }

  lx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(lightCv, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawWarm(ctx, cxx, cyy){
  var px = P.x - cxx, py = P.y - cyy;
  var lit = P.light && P.bat > 0;
  var g = ctx.createRadialGradient(px, py, 6, px, py, lit ? 250 : 90);
  g.addColorStop(0, lit ? 'rgba(255,222,168,.055)' : 'rgba(150,175,200,.03)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
}

function drawFigure(ctx, cxx, cyy){
  if(!figure) return;
  var k = figure.t / figure.life;
  var a = k < 0.25 ? k / 0.25 : (1 - (k - 0.25) / 0.75);
  var x = figure.x - cxx, y = figure.y - cyy;
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1) * 0.55;
  ctx.fillStyle = '#05080c';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 10, 26, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 20, 7, 0, 6.3); ctx.fill();
  ctx.restore();
}

function drawVignette(ctx){
  var g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.28, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  if(G.tension > 0.35){
    ctx.fillStyle = 'rgba(120,24,16,' + (G.tension - 0.35) * 0.22 + ')';
    ctx.fillRect(0, 0, vw, vh);
  }
}

function drawGateProgress(ctx){
  if(!G.climbing) return;
  var w = Math.min(240, vw * 0.6), h = 6, x = (vw - w) / 2, y = vh - 76;
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,22,.85)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#3DC98A'; ctx.fillRect(x, y, w * 0.85, h);
  ctx.restore();
}

/* ================= HUD ================= */
function updateHud(){
  if(!el.barBat) return;
  el.barBat.style.transform = 'scaleX(' + (P.bat / 100) + ')';
  el.barSta.style.transform = 'scaleX(' + (P.sta / 100) + ')';
  el.chalkNum.textContent = '粉笔 ×' + G.chalk;
  el.chipCard.classList.toggle('on', G.hasCard);
  el.chipKey.classList.toggle('on', G.hasKey);
  el.clock.textContent = fmtTime(G.elapsed);

  var h = '', pz = null, sp = null;
  if(G.state === 'play' || G.state === 'winning'){
    if(G.hiding) h = 'E 起身（' + (HIDE[G.hideKind] ? HIDE[G.hideKind].label : '藏着') + '）';
    else if(G.climbing) h = '正在拉开门闩……';
    else if(onGate()){
      if(!G.hasKey) h = '门锁着：先拿校门钥匙';
      else if((G.jam.gate || 0) > 0) h = '门禁锁死了，' + Math.ceil(G.jam.gate) + ' 秒后才能按';
      else h = 'E 解 ' + QUIZ.n + ' 题，开门出去';
    }
    if(!h){
      pz = puzzleNear();
      if(pz){
        h = (G.jam[pz.id] || 0) > 0
          ? ('锁死了，' + Math.ceil(G.jam[pz.id]) + ' 秒后才能再按')
          : ('E 解 ' + QUIZ.n + ' 题开锁 · ' + pz.name);
        if(!G.seen['ask:' + pz.id]){ G.seen['ask:' + pz.id] = 1; toast(pz.ask, 4.4); }
      }
    }
    if(!h && nearLockedDoor() && !G.doorOpen) h = G.hasCard ? 'E 刷卡开门' : '门锁着，先找门禁卡';
    if(!h){
      var it = nearestItem();
      if(it) h = 'E 拾取' + (it.t === 'battery' ? '电池' : '粉笔');
    }
    if(!h){
      sp = hideSpot();
      if(sp) h = 'E 躲进' + HIDE[sp.kind].label;
    }
  }
  if(!h && G.state === 'play'){
    h = !G.hasCard ? '目标：教导处抽屉（答题取门禁卡）'
      : (!G.hasKey ? '目标：门卫室保险柜（答题取钥匙）' : '目标：校门（答题开锁，出去）');
  }
  if(el.hint.textContent !== h){
    el.hint.textContent = h;
    el.hint.classList.toggle('show', !!h);
  }
}

var toastTimer = null;
function toast(text, secs){
  if(!el.toast) return;
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ el.toast.classList.remove('show'); }, (secs || 3) * 1000);
}

/* ================= 小工具 ================= */
function coarsePointer(){ return window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }
function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
function angDiff(a, b){
  var d = a - b;
  while(d > Math.PI) d -= Math.PI * 2;
  while(d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* ================= 启动 ================= */
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', boot);
}else{
  boot();
}

/* 调试口子：?dev=1 时暴露给别人手动验流程用（线上正常玩不会触发） */
if(/[?&]dev/.test(location.search)){
  window.__esc = {
    G:G, P:P, AI:AI, QUIZ:QUIZ, PUZZLES:PUZZLES, HIDE:HIDE,
    tp:function(tx, ty){ P.x = (tx + 0.5) * TILE; P.y = (ty + 0.5) * TILE; },
    card:function(){ G.hasCard = true; G.doorOpen = true; updateHud(); },
    key:function(){ G.hasKey = true; updateHud(); },
    give:function(t, n){ for(var i = 0; i < (n || 1); i++){ var it = {t:t, x:P.x, y:P.y, taken:false, ph:0}; items.push(it); } },
    quiz:function(pid){ G.state = 'play'; openQuiz(pid || 'drawer'); },
    /* 自动化测试用：直接点当前题的正确项 / 错误项 */
    answerRight:function(){ var run = QUIZ.run; if(!run) return false; answerQ(run.qs[run.i].k); return true; },
    answerWrong:function(){ var run = QUIZ.run; if(!run) return false;
      var q = run.qs[run.i], ks = ['A','B','C','D'];
      for(var i = 0; i < 4; i++){ if(ks[i] !== q.k){ answerQ(ks[i]); return true; } }
      return false; },
    gate:function(){ G.state = 'play'; G.hasKey = true; P.x = 35.5 * TILE; P.y = 24.6 * TILE; openQuiz('gate'); },
    start:startGame
  };
}
})();
