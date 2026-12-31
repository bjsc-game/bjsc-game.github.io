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

/* 女鬼是飘的：课桌、长椅这类矮家具她从上面过去，不再被挡住穿模；
   书架、立柜、黑板这些比她高的还是实心。 */
var tallGrid = new Uint8Array(W * H);
(function buildTall(){
  var LOW = { desk:1, bench:1, plant:1 };
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(!f.s) continue;
    if(LOW[f.t]) continue;
    for(var y = f.y; y < f.y + f.h; y++){
      for(var x = f.x; x < f.x + f.w; x++){ tallGrid[y * W + x] = 1; }
    }
  }
})();
function ghostBlocked(tx, ty){
  var ch = charAt(tx, ty);
  if(ch === '#') return true;
  if(ch === 'L' && !G.doorOpen) return true;
  return !!tallGrid[ty * W + tx];
}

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
  state:'menu',      /* menu | play | paused | exec | win | lose */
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
  climbing:false,
  exec:null,
  touchHiddenAt:0
};
var P = {x:0, y:0, face:-Math.PI/2, light:true, bat:70, sta:100, noise:0, moving:false, run:false, stepAcc:0, hideSpot:null};
var AI = {x:0, y:0, face:Math.PI, state:'patrol', path:[], target:null, think:0, sight:0, lastSeen:null, lostT:0, waitT:0, patrolI:0, hearT:0};
var items = [];
var puffs = [];
var figure = null;
var cam = {x:0, y:0};

var lastT = 0, dpr = 1, vw = 0, vh = 0;
/* ---- 真 3D 渲染层（assets/engine3d.js）----
   3D 打开时画面由 WebGL 画，2D canvas 只负责暗角/调色/处决动画这些覆盖层。
   URL 加 ?r=2d 可以退回旧的俯视伪 3D。 */
var use3D = false, glCanvas = null;
var cam3 = {x:3.5, z:2.5, look:null, yaw:Math.PI - 0.22, pitch:0.45, dist:2.90};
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
      var m = c.createGain(); m.gain.value = 0.62; this.master = m;
      /* 干声 + 走廊混响：一句 impulse 响应的噪声尾巴，让所有声音都像在空教室里 */
      var dry = c.createGain(); dry.gain.value = 0.88; m.connect(dry); dry.connect(c.destination);
      var conv = c.createConvolver();
      try{ conv.buffer = this.makeIR(c, 3.2, 2.4); }catch(e){}
      var wet = c.createGain(); wet.gain.value = 0.26; m.connect(conv); conv.connect(wet); wet.connect(c.destination);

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

      /* 鬼老师那句台词：真语音（assets/ghost_line.mp3），串进主链路才能被低通染色、也能被录下来 */
      try{
        var le = new Audio('assets/ghost_line.mp3');
        le.preload = 'auto'; le.volume = 1;
        var src0 = c.createMediaElementSource(le);
        var lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 3600; lf.Q.value = 0.9;
        var lg0 = c.createGain(); lg0.gain.value = 1.05;
        src0.connect(lf); lf.connect(lg0); lg0.connect(m);
        this.lineEl = le;
      }catch(e){ this.lineEl = null; }

      var an = c.createBufferSource(); an.buffer = buf; an.loop = true;
      var af = c.createBiquadFilter(); af.type = 'bandpass'; af.frequency.value = 480; af.Q.value = 0.7;
      var ag = c.createGain(); ag.gain.value = 0.014;
      an.connect(af); af.connect(ag); ag.connect(m); an.start();

      this.ready = true;
    }catch(e){ /* 没声也能玩 */ }
  },
  makeIR:function(c, dur, decay){
    var len = Math.floor(c.sampleRate * dur);
    var ir = c.createBuffer(2, len, c.sampleRate);
    for(var ch = 0; ch < 2; ch++){
      var d = ir.getChannelData(ch);
      for(var i = 0; i < len; i++){
        var k = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, decay) * (k < 0.004 ? k / 0.004 : 1);
      }
    }
    return ir;
  },
  /* ---------------- 环境 BGM：阴森那一套 ----------------
     五层叠在一起：地底的低鸣、走调的合唱团、耳鸣、呼吸、心跳；
     再随机撒音乐盒（小二度，走调）、下课铃、椅子拖地、耳语、门轴。
     全走 master（含走廊混响），所以听起来像在空教学楼里。 */
  ambient:function(on){
    if(!this.ready) return;
    var self = this, c = this.ctx, t0 = c.currentTime;
    if(on){
      if(this.ambOn) return;
      this.ambOn = true;
      var nodes = [];
      try{
        /* —— 总轨：一个慢速的音量起伏，像整栋楼在喘 —— */
        var bus = c.createGain(); bus.gain.value = 0.0001; bus.connect(this.master);
        var busLfo = c.createOscillator(); busLfo.type = 'sine'; busLfo.frequency.value = 0.037;
        var busLfoG = c.createGain(); busLfoG.gain.value = 0.028;
        busLfo.connect(busLfoG); busLfoG.connect(bus.gain); busLfo.start();
        nodes.push(busLfo);

        /* 1) 地底：36.7Hz + 55Hz，过低通，慢慢涌上来 */
        var subF = c.createBiquadFilter(); subF.type = 'lowpass'; subF.frequency.value = 165; subF.Q.value = 2.2;
        subF.connect(bus);
        [[36.71, 0.055, 'sawtooth'], [55, 0.030, 'triangle'], [36.95, 0.045, 'sawtooth']].forEach(function(o){
          var os = c.createOscillator(); os.type = o[2]; os.frequency.value = o[0];
          var g = c.createGain(); g.gain.value = o[1];
          os.connect(g); g.connect(subF); os.start(); nodes.push(os);
        });
        var subLfo = c.createOscillator(); subLfo.type = 'sine'; subLfo.frequency.value = 0.061;
        var subLfoG = c.createGain(); subLfoG.gain.value = 42;
        subLfo.connect(subLfoG); subLfoG.connect(subF.frequency); subLfo.start(); nodes.push(subLfo);

        /* 2) 走调的合唱：小三度 + 增四度，两个滤波器像元音一样缓慢开合 */
        var choir = c.createGain(); choir.gain.value = 0.020; choir.connect(bus);
        var formant = c.createBiquadFilter(); formant.type = 'bandpass'; formant.frequency.value = 470; formant.Q.value = 3.2;
        formant.connect(choir);
        [146.83, 155.56, 207.65, 220.0, 233.08].forEach(function(fr, i){
          var os = c.createOscillator(); os.type = i % 2 ? 'triangle' : 'sine';
          os.frequency.value = fr; os.detune.value = (i % 2 ? 11 : -9) + i * 2;
          var g = c.createGain(); g.gain.value = i < 2 ? 0.5 : 0.28;
          os.connect(g); g.connect(formant); os.start(); nodes.push(os);
        });
        var fLfo = c.createOscillator(); fLfo.type = 'sine'; fLfo.frequency.value = 0.048;
        var fLfoG = c.createGain(); fLfoG.gain.value = 210;
        fLfo.connect(fLfoG); fLfoG.connect(formant.frequency); fLfo.start(); nodes.push(fLfo);

        /* 3) 耳鸣：极轻的一根 7.4kHz，偶尔抖一下 */
        var tin = c.createOscillator(); tin.type = 'sine'; tin.frequency.value = 7420;
        var tinG = c.createGain(); tinG.gain.value = 0.0035;
        var tinLfo = c.createOscillator(); tinLfo.type = 'sine'; tinLfo.frequency.value = 0.19;
        var tinLfoG = c.createGain(); tinLfoG.gain.value = 0.0022;
        tinLfo.connect(tinLfoG); tinLfoG.connect(tinG.gain); tinLfo.start();
        tin.connect(tinG); tinG.connect(this.master); tin.start();
        nodes.push(tin, tinLfo);

        /* 4) 呼吸：白噪过 420Hz 带通，被 0.055Hz 推着走 */
        var brN = c.createBufferSource(); brN.buffer = this.noiseBuf; brN.loop = true;
        var brF = c.createBiquadFilter(); brF.type = 'bandpass'; brF.frequency.value = 380; brF.Q.value = 0.9;
        var brG = c.createGain(); brG.gain.value = 0.0001;
        brN.connect(brF); brF.connect(brG); brG.connect(bus); brN.start();
        var brL = c.createOscillator(); brL.type = 'sine'; brL.frequency.value = 0.055;
        var brLG = c.createGain(); brLG.gain.value = 0.017;
        brL.connect(brLG); brLG.connect(brG.gain); brL.start();
        nodes.push(brN, brL);

        this.pad = { bus: bus, subF: subF, formant: formant, brG: brG, tinG: tinG, nodes: nodes };
        bus.gain.setTargetAtTime(0.095, t0, 3.0);
        brG.gain.setTargetAtTime(0.018, t0, 3.4);
      }catch(e){}

      /* 心跳：一开始慢，被追的时候才急 */
      var beat = function(){
        if(!self.ambOn) return;
        var tens = (typeof G !== 'undefined' && G.tension) ? G.tension : 0;
        self.thump(0.22 + 0.55 * tens);
        setTimeout(function(){ if(self.ambOn) self.thump(0.10 + 0.30 * tens); }, 240);
        self.beatTimer = setTimeout(beat, 1900 - 900 * tens + Math.random() * 260);
      };
      this.beatTimer = setTimeout(beat, 2600);

      /* 随机事件：远处的学校 + 偶尔一段走调的音乐盒 */
      var tick = function(){
        if(!self.ambOn) return;
        var r = Math.random();
        if(r < 0.16) self.musicBox();
        else if(r < 0.30) self.bell();
        else if(r < 0.46) self.chairScrape();
        else if(r < 0.60) self.paper();
        else if(r < 0.72) self.pipe();
        else if(r < 0.86) self.whisper();
        else self.creak();
        self.ambTimer = setTimeout(tick, 6000 + Math.random() * 12000);
      };
      this.ambTimer = setTimeout(tick, 3200);
    }else{
      this.ambOn = false;
      clearTimeout(this.ambTimer); clearTimeout(this.beatTimer);
      try{
        if(this.pad){
          var pad = this.pad;
          pad.bus.gain.setTargetAtTime(0.0001, c.currentTime, 0.6);
          setTimeout(function(){
            pad.nodes.forEach(function(nd){ try{ nd.stop(); }catch(e){} });
            try{ pad.bus.disconnect(); }catch(e){}
          }, 1800);
          this.pad = null;
        }
      }catch(e){}
    }
  },
  /* 走调的音乐盒：一个四音动机，小节间换，最后一个音永远差半度 */
  musicBox:function(){
    if(!this.ready) return;
    var self = this, c = this.ctx;
    var scales = [[587.33, 698.46, 622.25, 554.37], [523.25, 466.16, 554.37, 493.88],
                  [659.25, 587.33, 698.46, 622.25]];
    var seq = scales[Math.floor(Math.random() * scales.length)];
    var t = c.currentTime + 0.05, step = 0.52 + Math.random() * 0.22;
    seq.forEach(function(f, i){
      var when = t + i * step;
      try{
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f * (1 + (Math.random() - 0.5) * 0.004), when);
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(0.028, when + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0006, when + 1.5);
        o.connect(g); g.connect(self.master);
        o.start(when); o.stop(when + 1.6);
      }catch(e){}
    });
  },

  /* 下课铃（远处的、走调的） */
  bell:function(){
    if(!this.ready) return;
    var self = this;
    [0, 300].forEach(function(d, i){
      setTimeout(function(){
        self.tone(i ? 523 : 659, 2.6, 'sine', 0.035, i ? 494 : 622);
        self.tone(i ? 263 : 330, 2.2, 'triangle', 0.018);
      }, d);
    });
  },
  chairScrape:function(){ this.noise(0.55, 'bandpass', 1250, 1.1, 0.045, 620); },
  paper:function(){ this.noise(0.42, 'highpass', 2600, 0.6, 0.035, 3800); },
  pipe:function(){ this.tone(96, 0.5, 'square', 0.030, 62); this.noise(0.3, 'lowpass', 380, 0.8, 0.02); },
  wrongBuzz:function(){ this.tone(148, 0.34, 'square', 0.055, 96); this.noise(0.2, 'bandpass', 900, 2, 0.03); },
  lockClick:function(){ this.tone(1800, 0.05, 'square', 0.05); this.tone(720, 0.12, 'triangle', 0.035, 300); },
  setTension:function(v){
    if(!this.ready) return;
    try{
      var c = this.ctx, now = c.currentTime;
      this.droneGain.gain.setTargetAtTime(0.02 + 0.11 * v, now, 0.5);
      /* 越紧张：合唱的元音更尖、地底更低、耳鸣更亮 */
      if(this.pad){
        this.pad.formant.frequency.setTargetAtTime(470 + 560 * v, now, 0.7);
        this.pad.subF.frequency.setTargetAtTime(165 - 60 * v, now, 0.9);
        /* 她越近，耳鸣越尖、呼吸越粗：这两层是"贴着后颈"的感觉来源 */
        if(this.pad.tinG) this.pad.tinG.gain.setTargetAtTime(0.0035 + 0.011 * v, now, 0.8);
        if(this.pad.brG)  this.pad.brG.gain.setTargetAtTime(0.018 + 0.072 * v, now, 0.7);
      }
    }catch(e){}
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
  /* 她的脚：不是走路，是鞋底拖着地。方位走 StereoPanner，音量按距离平方衰减，
     所以闭着眼也能听出她在左还是右、还有多远。 */
  ghostStep:function(dist, pan, run){
    if(!this.ready) return;
    try{
      var c = this.ctx, t = c.currentTime;
      var near = Math.max(0, 1 - dist / 9.0);
      var vol = (run ? 0.22 : 0.14) * (0.05 + 0.95 * near * near);
      if(vol < 0.004) return;
      var s = c.createBufferSource(); s.buffer = this.noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(run ? 640 : 420, t);
      f.frequency.exponentialRampToValueAtTime(150, t + 0.30);
      f.Q.value = 1.15;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (run ? 0.26 : 0.44));
      var pn = c.createStereoPanner ? c.createStereoPanner() : null;
      s.connect(f); f.connect(g);
      if(pn){ pn.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(pn); pn.connect(this.master); }
      else g.connect(this.master);
      s.start(t); s.stop(t + 0.55);
      /* 拖地的低频摩擦：让它听着重，不是飘 */
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(66, t); o.frequency.exponentialRampToValueAtTime(41, t + 0.3);
      var og = c.createGain(); og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(vol * 0.5, t + 0.03);
      og.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
      o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.42);
    }catch(e){}
  },
  /* 她注意到你：一口被咽回去的吸气 */
  huff:function(){
    this.noise(0.30, 'bandpass', 1500, 2.6, 0.075, 2700);
    this.tone(190, 0.22, 'sine', 0.05, 120);
  },
  /* 走廊另一头的声音：跟你没关系，但会把你吓一跳。
     kind: 'door' 关门 / 'scrape' 拖桌椅 / 'whisper' 低语 */
  farEvent:function(kind, pan){
    if(!this.ready) return;
    try{
      var c = this.ctx, t = c.currentTime;
      var pn = c.createStereoPanner ? c.createStereoPanner() : null;
      if(pn) pn.pan.value = Math.max(-1, Math.min(1, pan || 0));
      var out = pn || this.master;
      if(pn) pn.connect(this.master);
      if(kind === 'door'){
        var o = c.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.28);
        var g = c.createGain(); g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.075, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.5);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.55);
        var sh = c.createBufferSource(); sh.buffer = this.noiseBuf;
        var sf = c.createBiquadFilter(); sf.type = 'bandpass';
        sf.frequency.value = 1800; sf.Q.value = 3;
        var sg = c.createGain(); sg.gain.setValueAtTime(0, t);
        sg.gain.linearRampToValueAtTime(0.045, t + 0.01);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
        sh.connect(sf); sf.connect(sg); sg.connect(out); sh.start(t); sh.stop(t + 0.2);
      }else if(kind === 'scrape'){
        var s2 = c.createBufferSource(); s2.buffer = this.noiseBuf;
        var f2 = c.createBiquadFilter(); f2.type = 'bandpass';
        f2.frequency.setValueAtTime(820, t); f2.frequency.linearRampToValueAtTime(430, t + 0.55);
        f2.Q.value = 2.2;
        var g2 = c.createGain(); g2.gain.setValueAtTime(0, t);
        g2.gain.linearRampToValueAtTime(0.055, t + 0.08);
        g2.gain.linearRampToValueAtTime(0.03, t + 0.45);
        g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
        s2.connect(f2); f2.connect(g2); g2.connect(out); s2.start(t); s2.stop(t + 0.75);
      }else{
        var s3 = c.createBufferSource(); s3.buffer = this.noiseBuf;
        var f3 = c.createBiquadFilter(); f3.type = 'bandpass';
        f3.frequency.setValueAtTime(620, t); f3.frequency.linearRampToValueAtTime(1500, t + 0.9);
        f3.Q.value = 5;
        var g3 = c.createGain(); g3.gain.setValueAtTime(0, t);
        g3.gain.linearRampToValueAtTime(0.05, t + 0.15);
        g3.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
        s3.connect(f3); f3.connect(g3); g3.connect(out); s3.start(t); s3.stop(t + 1.15);
      }
    }catch(e){}
  },
  /* 手电快没电时的接触不良：一声极轻的电流轻响 */
  zzt:function(v){
    this.tone(2100 + Math.random() * 900, 0.025, 'square', 0.010 + 0.018 * (v || 0), 900);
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
  lose:function(){ this.tone(190, 1.6, 'sine', 0.12, 52); this.noise(1.2, 'lowpass', 400, 0.7, 0.08); },
  /* 戒尺抽下来 */
  whip:function(v){
    this.noise(0.13, 'bandpass', 3000, 1.5, 0.20 * (v || 1), 600);
    this.tone(140, 0.11, 'square', 0.06, 52);
  },
  /* 极低频的胸腔震动 */
  growl:function(){
    if(!this.ready) return;
    try{
      var c = this.ctx, t = c.currentTime;
      var o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(58, t); o.frequency.exponentialRampToValueAtTime(36, t + 2.6);
      var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 15;
      var lg = c.createGain(); lg.gain.value = 14;
      lfo.connect(lg); lg.connect(o.frequency);
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 6;
      var g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.20, t + 0.25);
      g.gain.setValueAtTime(0.20, t + 2.0);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 3.0);
      o.connect(f); f.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 3.1); lfo.start(t); lfo.stop(t + 3.1);
    }catch(e){}
  },
  /* 「做不完试卷，不准回家」：九个音节的共振峰 + 系统语音压低两个八度 */
  voice:function(){
    if(!this.ready) return;
    var self = this;
    /* 真语音：放慢到 0.86 倍 = 低约两个半音，配合 3.6kHz 低通，像人被压着嗓子 */
    if(this.lineEl){
      try{
        this.lineEl.pause();
        this.lineEl.currentTime = 0;
        this.lineEl.playbackRate = 0.86;
        var pr = this.lineEl.play();
        if(pr && pr.catch) pr.catch(function(){});
      }catch(e){}
    }
    this.growl();
    try{
      var c = this.ctx, t0 = c.currentTime + 0.05;
      /* 喉音：锯齿波 + 共振峰滤波，模拟非人声带 */
      var syl = [0, 0.26, 0.52, 0.80, 1.06, 1.34, 1.62, 1.92, 2.20];
      var vow = [[700, 1180, 2450], [520, 900, 2300], [780, 1250, 2500], [420, 760, 2100],
                 [640, 1050, 2400], [560, 980, 2350], [760, 1200, 2550], [500, 880, 2200], [420, 700, 2050]];
      syl.forEach(function(off, i){
        var tt = t0 + off;
        var o = c.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(96 - i * 2, tt);
        o.frequency.exponentialRampToValueAtTime(74 - i * 2, tt + 0.22);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.linearRampToValueAtTime(0.032, tt + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0006, tt + 0.24);
        vow[i % vow.length].forEach(function(fq, k2){
          var f = c.createBiquadFilter();
          f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = 7 + k2 * 3;
          var fg = c.createGain(); fg.gain.value = k2 === 0 ? 1.6 : 0.9;
          o.connect(f); f.connect(fg); fg.connect(g);
        });
        var dl = c.createDelay(0.4); dl.delayTime.value = 0.13;
        var dg2 = c.createGain(); dg2.gain.value = 0.28;
        g.connect(self.master); g.connect(dl); dl.connect(dg2); dg2.connect(self.master);
        o.start(tt); o.stop(tt + 0.3);
      });
    }catch(e){}
    /* 能用的系统语音就叠一层：极低音调 */
    try{
      if(window.speechSynthesis && window.SpeechSynthesisUtterance){
        var u = new SpeechSynthesisUtterance('做不完试卷，不准回家');
        u.lang = 'zh-CN'; u.pitch = 0.1; u.rate = 0.66; u.volume = 0.95;
        try{ window.speechSynthesis.cancel(); }catch(e){}
        window.speechSynthesis.speak(u);
      }
    }catch(e){}
  }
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
  glCanvas = $('gl');
  ['hud','touch','chipCard','chipKey','clock','barBat','barSta','chalkNum','hint','toast','flash',
   'joy','joyKnob','bChalk','bLight','bAct','bRun','bCrouch','bCrawl','btnBack','btnHelp','btnStart','btnAgain',
   'btnHomeWin','btnRetry','btnHomeLose','btnResume','btnQuit','btnHelpClose','winStats','loseStats',
   'loseLine','ovStart','ovWin','ovLose','ovPause','ovHelp','ovQuiz','qLock','qBar','qCount','qText',
   'qOpts','qFeed','poolInfo','btnRules','btnMute','rotate'].forEach(function(k){ el[k] = $(k); });

  resize();
  buildWorld();
  init3D();
  loadScareFace();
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
  dpr = Math.min(1.5, window.devicePixelRatio || 1);   /* 上限压到 1.5：暗场遮罩是逐像素的重活，2 倍画布在手机上白烧一半像素 */
  el.canvas.width = Math.floor(vw * dpr);
  el.canvas.height = Math.floor(vh * dpr);
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if(use3D && glCanvas){
    var r3 = Math.min(1.25, dpr);
    ENG3D.resize(vw, vh, r3);
  }
  lightCv = lightCv || document.createElement('canvas');
  lightCv.width = Math.floor(vw * dpr); lightCv.height = Math.floor(vh * dpr);
  lightCx = lightCv.getContext('2d');

  /* 触屏设备才显示虚拟摇杆，桌面用键盘 */
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  el.touch.hidden = !coarse;
  /* 手机竖着就拿不到操作空间：直接挡住，让人横过来（桌面窗口竖着不算） */
  var portrait = vh > vw;
  document.body.classList.toggle('rot', !!coarse && portrait);
}

/* ================= 预渲染整栋楼（俯视伪 3D） =================
   画法：地面平铺并压暗墙根（AO），墙做成"顶面斜边 + 砖缝 + 南面"的砖块；
   家具先离屏画成"顶面 + 朝南立面"的精灵，绘制时整体上抬 H 像素——从上面看就有厚度；
   角色不画平面圆点，改成带投影、带腿、带头发高光的直立小人，再按脚底 y 排序互相遮挡。 */
var FLOOR_TINT = {
  '自习室 A':'#18222C', '自习室 B':'#18222C', '教导处':'#1E242B',
  '主走廊':'#151F29', '储物间':'#111922', '楼梯间':'#121B24',
  '卫生间':'#161E26', '门卫室':'#161F27', '门厅':'#161D25'
};
/* 每类家具"立起来"的高度（px）；按"人 48px ≈ 1.7m"折算，课桌约 20px */
var FURN_H = { desk:20, board:34, locker:34, shelf:28, counter:24, bench:15, plant:14 };
var furnSprites = [], furnDraw = [];
var grainCv = null, grainPat = null, gradeCv = null, gradeW = 0, gradeH = 0;

function hash2(a, b, k){
  var v = (a * 374761393 + b * 668265263 + k * 1274126177) % 2147483647;
  if(v < 0) v = -v;
  return ((v >> 9) % 1000) / 1000;
}
function roundRectPath(c, x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function drawShadow(ctx, x, y, rx, ry, a){
  var g = ctx.createRadialGradient(x, y, 1, x, y, rx);
  g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
  g.addColorStop(0.5, 'rgba(0,0,0,' + (a * 0.55) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fill();
}

function buildWorld(){
  worldCv = document.createElement('canvas');
  worldCv.width = WW; worldCv.height = WH;
  var c = worldCv.getContext('2d');

  c.fillStyle = '#05080c'; c.fillRect(0, 0, WW, WH);

  /* ---------- 一、地面 ---------- */
  for(var ty = 0; ty < H; ty++){
    for(var tx = 0; tx < W; tx++){
      var ch = charAt(tx, ty), x = tx * TILE, y = ty * TILE;
      if(ch === '#') continue;
      var room = roomAt(tx, ty);
      c.fillStyle = FLOOR_TINT[room] || '#141C24';
      c.fillRect(x, y, TILE, TILE);
      c.strokeStyle = 'rgba(150,185,215,.05)'; c.lineWidth = 1;
      c.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      var n = hash2(tx, ty, 1);
      c.fillStyle = 'rgba(255,255,255,' + (0.004 + n * 0.016) + ')';
      c.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      if(n > 0.7){
        c.fillStyle = 'rgba(0,0,0,.16)';
        c.beginPath();
        c.ellipse(x + 8 + hash2(tx, ty, 2) * 22, y + 8 + hash2(tx, ty, 3) * 22,
                  2.5 + n * 3, 1.6 + n * 2, hash2(tx, ty, 4) * 3, 0, 6.3);
        c.fill();
      }
    }
  }

  /* ---------- 二、地面杂物：散落卷子、粉笔痕、裂缝 ---------- */
  for(var dy2 = 0; dy2 < H; dy2++){
    for(var dx2 = 0; dx2 < W; dx2++){
      if(!isFloorChar(charAt(dx2, dy2))) continue;
      var hv = hash2(dx2, dy2, 21), gx0 = dx2 * TILE, gy0 = dy2 * TILE;
      if(hv > 0.955){
        c.save();
        c.translate(gx0 + 8 + hash2(dx2, dy2, 22) * 22, gy0 + 8 + hash2(dx2, dy2, 23) * 22);
        c.rotate((hash2(dx2, dy2, 24) - 0.5) * 1.4);
        c.fillStyle = 'rgba(214,214,200,.34)';
        c.fillRect(-8, -10, 17, 21);
        c.strokeStyle = 'rgba(90,96,106,.3)'; c.lineWidth = 0.9;
        for(var ln = 1; ln < 5; ln++){ c.beginPath(); c.moveTo(-5, -10 + ln * 4); c.lineTo(6, -10 + ln * 4); c.stroke(); }
        c.restore();
      }else if(hv > 0.93){
        c.strokeStyle = 'rgba(226,232,224,.16)'; c.lineWidth = 1.3; c.lineCap = 'round';
        c.beginPath();
        c.moveTo(gx0 + 6, gy0 + 10 + hash2(dx2, dy2, 25) * 18);
        c.quadraticCurveTo(gx0 + 18, gy0 + 4 + hash2(dx2, dy2, 26) * 26, gx0 + 34, gy0 + 14 + hash2(dx2, dy2, 27) * 16);
        c.stroke();
      }else if(hv > 0.905){
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1;
        var cxx = gx0 + hash2(dx2, dy2, 28) * 26, cyy = gy0 + 4;
        c.beginPath(); c.moveTo(cxx, cyy);
        for(var st = 1; st < 4; st++){ c.lineTo(cxx + (hash2(dx2, dy2, 29 + st) - 0.5) * 12, cyy + st * 9); }
        c.stroke();
      }
    }
  }

  /* ---------- 三、墙体 ---------- */
  for(var ty2 = 0; ty2 < H; ty2++){
    for(var tx2 = 0; tx2 < W; tx2++){
      if(charAt(tx2, ty2) !== '#') continue;
      var wx = tx2 * TILE, wy = ty2 * TILE;
      var up = charAt(tx2, ty2 - 1) === '#', down = charAt(tx2, ty2 + 1) === '#';
      var left = charAt(tx2 - 1, ty2) === '#', right = charAt(tx2 + 1, ty2) === '#';

      c.fillStyle = '#171F29'; c.fillRect(wx, wy, TILE, TILE);
      var vg = c.createLinearGradient(0, wy, 0, wy + TILE);
      vg.addColorStop(0, 'rgba(255,255,255,.075)');
      vg.addColorStop(0.65, 'rgba(0,0,0,.06)');
      vg.addColorStop(1, 'rgba(0,0,0,.26)');
      c.fillStyle = vg; c.fillRect(wx, wy, TILE, TILE);

      if(!up){
        var tg = c.createLinearGradient(0, wy, 0, wy + 16);
        tg.addColorStop(0, '#54697F'); tg.addColorStop(0.45, '#3A4C60'); tg.addColorStop(1, '#212C39');
        c.fillStyle = tg; c.fillRect(wx, wy, TILE, 16);
        c.fillStyle = 'rgba(210,230,250,.22)'; c.fillRect(wx, wy, TILE, 1.8);
      }
      if(!down){
        c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1;
        for(var row = 0; row < 3; row++){
          var ly = wy + 16 + row * 8;
          c.beginPath(); c.moveTo(wx, ly); c.lineTo(wx + TILE, ly); c.stroke();
        }
        c.strokeStyle = 'rgba(160,190,215,.05)';
        c.beginPath(); c.moveTo(wx + (tx2 % 2 ? 12 : 26), wy + 16); c.lineTo(wx + (tx2 % 2 ? 12 : 26), wy + TILE); c.stroke();
        /* 墙上贴的告示 */
        var ph = hash2(tx2, ty2, 31);
        if(ph > 0.82 && ph < 0.94){
          c.save();
          c.translate(wx + 6, wy + 7);
          c.rotate((hash2(tx2, ty2, 32) - 0.5) * 0.06);
          c.fillStyle = 'rgba(198,196,180,.5)';
          c.fillRect(0, 0, 26, 22);
          c.fillStyle = 'rgba(122,46,40,.55)';
          c.fillRect(0, 0, 26, 4);
          c.strokeStyle = 'rgba(70,74,82,.4)'; c.lineWidth = 0.9;
          for(var pl = 1; pl <= 4; pl++){
            c.beginPath(); c.moveTo(3, 7 + pl * 3.4); c.lineTo(19 - (pl % 2) * 5, 7 + pl * 3.4); c.stroke();
          }
          c.restore();
        }
        /* 踢脚线 + 墙脚投影 */
        c.fillStyle = 'rgba(78,96,116,.55)'; c.fillRect(wx, wy + TILE - 9, TILE, 4);
        c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(wx, wy + TILE - 5, TILE, 5);
      }
      if(!left){ c.fillStyle = 'rgba(180,210,235,.09)'; c.fillRect(wx, wy, 2, TILE); }
      if(!right){ c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(wx + TILE - 2, wy, 2, TILE); }
    }
  }

  /* ---------- 四、墙根 AO ---------- */
  for(var ty3 = 0; ty3 < H; ty3++){
    for(var tx3 = 0; tx3 < W; tx3++){
      if(charAt(tx3, ty3) === '#') continue;
      var ax = tx3 * TILE, ay = ty3 * TILE, gg;
      if(charAt(tx3, ty3 - 1) === '#'){
        gg = c.createLinearGradient(0, ay, 0, ay + 16);
        gg.addColorStop(0, 'rgba(0,0,0,.5)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg; c.fillRect(ax, ay, TILE, 16);
      }
      if(charAt(tx3, ty3 + 1) === '#'){
        gg = c.createLinearGradient(0, ay + TILE - 10, 0, ay + TILE);
        gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,.34)');
        c.fillStyle = gg; c.fillRect(ax, ay + TILE - 10, TILE, 10);
      }
      if(charAt(tx3 - 1, ty3) === '#'){
        gg = c.createLinearGradient(ax, 0, ax + 12, 0);
        gg.addColorStop(0, 'rgba(0,0,0,.34)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg; c.fillRect(ax, ay, 12, TILE);
      }
      if(charAt(tx3 + 1, ty3) === '#'){
        gg = c.createLinearGradient(ax + TILE - 12, 0, ax + TILE, 0);
        gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,.3)');
        c.fillStyle = gg; c.fillRect(ax + TILE - 12, ay, 12, TILE);
      }
    }
  }

  /* ---------- 五、门 / 校门 / 平面家具 ---------- */
  for(var ty4 = 0; ty4 < H; ty4++){
    for(var tx4 = 0; tx4 < W; tx4++){
      var ch4 = charAt(tx4, ty4);
      if(ch4 === 'D') drawDoor(c, tx4 * TILE, ty4 * TILE, false);
      if(ch4 === 'L') drawDoor(c, tx4 * TILE, ty4 * TILE, true);
      if(ch4 === 'E') drawGate(c, tx4 * TILE, ty4 * TILE);
    }
  }
  for(var i = 0; i < FURN.length; i++){
    if(FURN_H[FURN[i].t]) continue;
    drawFlatFurn(c, FURN[i]);
  }

  /* ---------- 六、家具精灵 + 排序表 + 椅子 ---------- */
  furnSprites = FURN.map(function(f){ return FURN_H[f.t] ? makeFurnSprite(f) : null; });
  furnDraw = [];
  for(var k = 0; k < FURN.length; k++){
    if(!furnSprites[k]) continue;
    furnDraw.push({ kind:'furn', f:FURN[k], sp:furnSprites[k], base:FURN[k].y * TILE + FURN[k].h * TILE });
  }
  buildChairProp();
  buildGrain();
}

/* ---------- 整屏叠色贴图：噪点 + 冷影暖光（只在尺寸变化时重建） ---------- */
function buildGrade(){
  gradeCv = document.createElement('canvas');
  gradeW = gradeCv.width = Math.max(1, Math.round(vw));
  gradeH = gradeCv.height = Math.max(1, Math.round(vh));
  var g = gradeCv.getContext('2d');
  var gr = g.createLinearGradient(0, 0, 0, gradeH);
  gr.addColorStop(0, 'rgba(72,104,138,.16)');
  gr.addColorStop(0.55, 'rgba(58,72,88,.06)');
  gr.addColorStop(1, 'rgba(146,104,52,.12)');
  g.fillStyle = gr; g.fillRect(0, 0, gradeW, gradeH);
  if(grainCv){
    var pat = g.createPattern(grainCv, 'repeat');
    g.globalAlpha = 0.16;
    g.fillStyle = pat;
    g.fillRect(0, 0, gradeW, gradeH);
    g.globalAlpha = 1;
  }
}
function drawGrade(ctx){
  if(!gradeCv || gradeW !== Math.round(vw) || gradeH !== Math.round(vh)) buildGrade();
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.drawImage(gradeCv, 0, 0);
  ctx.restore();
}

/* ---------- 噪点底图 ---------- */
function buildGrain(){
  if(grainCv) return;
  grainCv = document.createElement('canvas');
  grainCv.width = grainCv.height = 128;
  var g = grainCv.getContext('2d');
  var im = g.createImageData(128, 128);
  for(var i = 0; i < im.data.length; i += 4){
    var v = 90 + Math.random() * 150;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  grainPat = mainCtx.createPattern(grainCv, 'repeat');
  buildGrade();
}

/* ---------- 椅子：给课桌配座，参与排序，桌子才不是孤零零一块板 ---------- */
var chairSp = null, propDraw = [];

function chairSprite(){
  var w = 26, fh = 22, Ht = 17;
  var cv = document.createElement('canvas');
  cv.width = w; cv.height = fh + Ht;
  var c = cv.getContext('2d');
  var bg2 = c.createLinearGradient(0, 0, 0, 9);
  bg2.addColorStop(0, '#7B6450'); bg2.addColorStop(1, '#4A3B2C');
  c.fillStyle = bg2; c.fillRect(1, 0, w - 2, 9);
  c.fillStyle = 'rgba(255,238,205,.22)'; c.fillRect(1, 0, w - 2, 1.4);
  c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(1, 8, w - 2, 1.6);
  var sg = c.createLinearGradient(0, 9, 0, fh);
  sg.addColorStop(0, '#5C4B3A'); sg.addColorStop(1, '#3A2D22');
  c.fillStyle = sg;
  roundRectPath(c, 2, 9, w - 4, fh - 11, 3); c.fill();
  c.fillStyle = 'rgba(255,238,205,.12)'; c.fillRect(3, 9.6, w - 6, 1.2);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, fh - 2, w, Ht + 2);
  c.fillStyle = '#241C15';
  c.fillRect(3, fh - 2, 3.4, Ht); c.fillRect(w - 6.4, fh - 2, 3.4, Ht);
  c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 1;
  c.strokeRect(0.6, 0.6, w - 1.2, fh + Ht - 1.2);
  return { cv:cv, w:w, h:fh, H:Ht };
}

function buildChairProp(){
  chairSp = chairSprite();
  propDraw = [];
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== 'desk') continue;
    for(var c2 = 0; c2 < f.w; c2++){
      var txq = f.x + c2, tyq = f.y + f.h;
      if(charAt(txq, tyq) !== '.') continue;
      var busy = false;
      for(var z = 0; z < FURN.length; z++){
        var fz = FURN[z];
        if(txq >= fz.x && txq < fz.x + fz.w && tyq >= fz.y && tyq < fz.y + fz.h){ busy = true; break; }
      }
      if(busy) continue;
      propDraw.push({
        kind:'prop', sp:chairSp,
        x:txq * TILE + TILE / 2 + (c2 % 2 ? 3 : -3),
        y:tyq * TILE + TILE * 0.66,
        base:tyq * TILE + TILE * 0.66
      });
    }
  }
}

function drawDoor(c, x, y, locked){
  c.fillStyle = '#0A0E13'; c.fillRect(x, y, TILE, TILE);
  var g = c.createLinearGradient(0, y, 0, y + TILE);
  g.addColorStop(0, '#2E3946'); g.addColorStop(1, '#10161D');
  c.fillStyle = g; c.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
  var dg = c.createLinearGradient(x, 0, x + TILE, 0);
  dg.addColorStop(0, locked ? '#2B3038' : '#2A2118');
  dg.addColorStop(0.5, locked ? '#3A414B' : '#4B3A2A');
  dg.addColorStop(1, locked ? '#20262E' : '#241C14');
  c.fillStyle = dg; c.fillRect(x + 4, y + 3, TILE - 8, TILE - 6);
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1; c.strokeRect(x + 4.5, y + 3.5, TILE - 9, TILE - 7);
  c.fillStyle = 'rgba(230,220,200,.55)'; c.fillRect(x + TILE - 13, y + TILE / 2 - 1, 4, 4);
  c.fillStyle = 'rgba(255,245,225,.45)'; c.fillRect(x + TILE - 13, y + TILE / 2 - 1, 4, 1.4);
  c.fillStyle = 'rgba(255,214,150,.1)'; c.fillRect(x + 4, y + TILE - 5, TILE - 8, 3);
  if(locked){
    c.fillStyle = '#161D25'; c.fillRect(x + 6, y + 8, 11, 14);
    c.fillStyle = 'rgba(224,90,69,.85)'; c.fillRect(x + 9, y + 12, 5, 3);
    c.fillStyle = 'rgba(120,200,235,.5)'; c.fillRect(x + 9, y + 17, 5, 2);
  }else{
    c.strokeStyle = 'rgba(242,169,59,.28)'; c.lineWidth = 1.5;
    c.strokeRect(x + 5.5, y + 4.5, TILE - 11, TILE - 9);
  }
}

function drawGate(c, x, y){
  /* 门外的夜：铁栅后面是一片发绿的夜光，这是"出口"最直接的视觉信号 */
  c.fillStyle = '#060B09'; c.fillRect(x, y, TILE, TILE);
  var og = c.createLinearGradient(0, y, 0, y + TILE);
  og.addColorStop(0, 'rgba(96,214,168,.10)');
  og.addColorStop(0.45, 'rgba(120,224,178,.26)');
  og.addColorStop(1, 'rgba(140,232,190,.34)');
  c.fillStyle = og; c.fillRect(x, y, TILE, TILE);
  for(var i = 0; i < 4; i++){
    var bx = x + 5 + i * 9.2;
    var bg = c.createLinearGradient(bx, 0, bx + 4, 0);
    bg.addColorStop(0, '#22302A'); bg.addColorStop(0.35, '#8FA79A'); bg.addColorStop(0.7, '#3E4F46'); bg.addColorStop(1, '#161E1A');
    c.fillStyle = bg;
    c.fillRect(bx, y + 4, 4, TILE - 6);
    c.fillStyle = '#CFE0D6';
    c.beginPath(); c.moveTo(bx, y + 4); c.lineTo(bx + 2, y); c.lineTo(bx + 4, y + 4); c.closePath(); c.fill();
  }
  for(var r = 0; r < 2; r++){
    var ry = y + (r ? TILE - 15 : 12);
    var rg = c.createLinearGradient(0, ry, 0, ry + 5);
    rg.addColorStop(0, '#7E948A'); rg.addColorStop(1, '#1C2621');
    c.fillStyle = rg; c.fillRect(x + 2, ry, TILE - 4, 5);
  }
  var spill = c.createLinearGradient(0, y + TILE - 3, 0, y + TILE + 10);
  spill.addColorStop(0, 'rgba(150,236,196,.28)');
  spill.addColorStop(1, 'rgba(150,236,196,0)');
  c.fillStyle = spill; c.fillRect(x, y + TILE - 3, TILE, 13);
}

/* 平面类家具：不参与排序，直接烘进底图 */
function drawFlatFurn(c, f){
  var x = f.x * TILE, y = f.y * TILE, w = f.w * TILE, h = f.h * TILE;
  if(f.t === 'puddle'){
    var g = c.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 0.5);
    g.addColorStop(0, 'rgba(130,178,215,.22)');
    g.addColorStop(0.7, 'rgba(90,140,185,.12)');
    g.addColorStop(1, 'rgba(60,100,140,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.46, h * 0.44, 0, 0, 6.3); c.fill();
    c.save();
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.4, 0, 0, 6.3); c.clip();
    c.fillStyle = 'rgba(190,225,250,.12)';
    c.fillRect(x + w * 0.18, y + h * 0.24, w * 0.2, h * 0.16);
    c.restore();
  }else if(f.t === 'stairs'){
    c.fillStyle = '#0C1319'; c.fillRect(x, y, w, h);
    var steps = Math.floor(h / 12);
    for(var s2 = 0; s2 < steps; s2++){
      var sy = y + s2 * 12;
      var sg = c.createLinearGradient(0, sy, 0, sy + 12);
      sg.addColorStop(0, 'rgba(150,180,205,.13)');
      sg.addColorStop(0.35, 'rgba(60,80,100,.10)');
      sg.addColorStop(1, 'rgba(0,0,0,.35)');
      c.fillStyle = sg; c.fillRect(x + 4, sy + 2, w - 8, 10);
    }
    c.fillStyle = 'rgba(120,145,170,.18)'; c.fillRect(x + 3, y, 2.5, h);
  }
}

/* ---------- 家具精灵：顶面 [0,h] + 朝南立面 [h,h+H] ---------- */
function makeFurnSprite(f){
  var w = f.w * TILE, h = f.h * TILE, Ht = FURN_H[f.t] || 0;
  var cv = document.createElement('canvas');
  cv.width = w; cv.height = h + Ht;
  var c = cv.getContext('2d');
  /* 用格子坐标当种子：同一张桌子上的东西按位置不同，教室才不会像复制粘贴 */
  drawFurnArt(c, f.t, w, h, Ht, (f.x * 7 + f.y * 13) % 97);
  return { cv:cv, w:w, h:h, H:Ht };
}

function drawFurnArt(c, t, w, h, Ht, seed){
  seed = seed || 0;
  var b = h;
  if(t === 'desk'){
    var g = c.createLinearGradient(0, 0, 0, b);
    g.addColorStop(0, '#6E5B49'); g.addColorStop(0.55, '#584838'); g.addColorStop(1, '#40332A');
    c.fillStyle = g; c.fillRect(0, 0, w, b);
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1;
    for(var i = 1; i <= 5; i++){
      c.beginPath();
      var gx2 = w * i / 6;
      c.moveTo(gx2, 4); c.quadraticCurveTo(gx2 + 2, b * 0.5, gx2 - 1, b - 4);
      c.stroke();
    }
    c.fillStyle = 'rgba(255,222,176,.17)'; c.fillRect(0, 0, w, 2);
    c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(0, b - 3, w, 3);
    /* 桌面厚度：北缘内阴影 + 西缘受光 */
    var ng = c.createLinearGradient(0, 0, 0, 7);
    ng.addColorStop(0, 'rgba(0,0,0,.4)'); ng.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = ng; c.fillRect(0, 0, w, 7);
    c.fillStyle = 'rgba(255,240,205,.22)'; c.fillRect(0, 0, 2, b);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(w - 2, 0, 2, b);

    /* 桌面上的东西：按种子变化 */
    var kind = seed % 4;
    if(kind === 0 || kind === 1){
      c.save(); c.translate(w * (0.14 + (seed % 3) * 0.05), b * 0.2);
      c.rotate((seed % 5 - 2) * 0.04);
      c.fillStyle = 'rgba(232,230,212,.86)'; c.fillRect(0, 0, w * 0.34, b * 0.32);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, b * 0.32 - 1.6, w * 0.34, 1.6);
      c.strokeStyle = 'rgba(70,78,90,.45)'; c.lineWidth = 1;
      for(var l = 1; l < 4; l++){ c.beginPath(); c.moveTo(4, b * 0.32 * l / 4); c.lineTo(w * 0.34 - 4, b * 0.32 * l / 4); c.stroke(); }
      c.restore();
    }else if(kind === 2){
      c.fillStyle = '#C9C3AE'; c.fillRect(w * 0.18, b * 0.22, w * 0.42, b * 0.3);
      c.fillStyle = 'rgba(60,50,38,.5)'; c.fillRect(w * 0.38, b * 0.22, 2, b * 0.3);
      c.strokeStyle = 'rgba(90,90,96,.4)'; c.lineWidth = 0.9;
      for(var bl = 1; bl <= 3; bl++){
        c.beginPath(); c.moveTo(w * 0.2, b * 0.22 + bl * b * 0.07); c.lineTo(w * 0.36, b * 0.22 + bl * b * 0.07); c.stroke();
        c.beginPath(); c.moveTo(w * 0.41, b * 0.22 + bl * b * 0.07); c.lineTo(w * 0.58, b * 0.22 + bl * b * 0.07); c.stroke();
      }
    }
    if(kind !== 3){
      c.fillStyle = '#7A3B34'; c.fillRect(w * 0.6, b * 0.18, w * 0.26, b * 0.1);
      c.fillStyle = '#3E5A74'; c.fillRect(w * 0.62, b * 0.27, w * 0.24, b * 0.09);
      c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(w * 0.6, b * 0.18, w * 0.26, 1.4);
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(w * 0.6, b * 0.28 - 1.4, w * 0.26, 1.4);
    }else{
      c.fillStyle = 'rgba(0,0,0,.16)';
      c.beginPath(); c.ellipse(w * 0.5, b * 0.42, w * 0.24, b * 0.16, 0, 0, 6.3); c.fill();
    }
    c.fillStyle = '#C9C2B4'; c.fillRect(w * 0.58, b * 0.56, w * 0.16, 2.4);
    c.fillStyle = '#7A5E4A'; c.fillRect(w * 0.72, b * 0.56, 3, 2.4);
    c.fillStyle = 'rgba(52,70,88,.8)';
    roundRectPath(c, w * 0.16, b * 0.62, w * 0.2, b * 0.1, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,.16)';
    c.fillRect(w * 0.17, b * 0.63, w * 0.18, 1.4);
    if(seed % 3 === 1){
      c.strokeStyle = 'rgba(30,22,16,.4)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(w * 0.68, b * 0.72); c.lineTo(w * 0.84, b * 0.7);
      c.moveTo(w * 0.7, b * 0.78); c.lineTo(w * 0.8, b * 0.76); c.stroke();
    }
    /* 前立面：桌面木沿 + 桌斗暗口 + 四条桌腿（看得见腿，才不会读成柜子） */
    var apron = Math.max(6, Ht * 0.5);
    var fg = c.createLinearGradient(0, b, 0, b + apron);
    fg.addColorStop(0, '#4A3B2E'); fg.addColorStop(1, '#241C15');
    c.fillStyle = fg; c.fillRect(0, b, w, apron);
    c.fillStyle = 'rgba(255,232,190,.2)'; c.fillRect(0, b, w, 1.4);
    c.fillStyle = 'rgba(0,0,0,.55)';
    c.fillRect(w * 0.12, b + apron, w * 0.76, Ht - apron);
    c.fillStyle = '#2B2119';
    c.fillRect(2, b + apron, 6, Ht - apron);
    c.fillRect(w - 8, b + apron, 6, Ht - apron);
    c.fillStyle = 'rgba(255,232,190,.1)';
    c.fillRect(2, b + apron, 2, Ht - apron);
    c.fillRect(w - 8, b + apron, 2, Ht - apron);

  }else if(t === 'board'){
    c.fillStyle = '#0B120E'; c.fillRect(0, 0, w, h);
    var bg2 = c.createLinearGradient(0, 0, 0, h);
    bg2.addColorStop(0, '#1A2A20'); bg2.addColorStop(0.5, '#13201A'); bg2.addColorStop(1, '#0A110D');
    c.fillStyle = bg2; c.fillRect(2, 2, w - 4, h - 4);
    c.strokeStyle = 'rgba(226,238,228,.42)'; c.lineWidth = 1.3;
    for(var r2 = 0; r2 < 3; r2++){
      var ly2 = 8 + r2 * 9;
      c.beginPath(); c.moveTo(10, ly2);
      for(var sx = 10; sx < w * 0.62; sx += 6){ c.lineTo(sx, ly2 + Math.sin(sx * 0.7 + r2) * 1.2); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(226,238,228,.22)';
    c.beginPath(); c.moveTo(w * 0.72, 5); c.lineTo(w * 0.78, h - 8); c.stroke();
    c.fillStyle = 'rgba(226,238,228,.1)'; c.fillRect(2, h - 7, w - 4, 5);
    var fg2 = c.createLinearGradient(0, h, 0, h + Ht);
    fg2.addColorStop(0, '#2E3B33'); fg2.addColorStop(1, '#0B100D');
    c.fillStyle = fg2; c.fillRect(0, h, w, Ht);
    c.fillStyle = 'rgba(230,240,232,.14)'; c.fillRect(0, h + 2, w, 2);
    c.strokeStyle = 'rgba(180,205,190,.16)'; c.lineWidth = 1.2;
    c.strokeRect(1.5, 1.5, w - 3, h - 2);

  }else if(t === 'locker'){
    var g3 = c.createLinearGradient(0, 0, 0, h);
    g3.addColorStop(0, '#3E4A58'); g3.addColorStop(0.6, '#2A333E'); g3.addColorStop(1, '#1E2630');
    c.fillStyle = g3; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,.34)';
    for(var v = 0; v < 3; v++) c.fillRect(6, 6 + v * 5, w - 12, 2);
    c.fillStyle = 'rgba(190,215,240,.12)'; c.fillRect(0, 0, w, 1.6);
    var fg3 = c.createLinearGradient(0, h, 0, h + Ht);
    fg3.addColorStop(0, '#3C4753'); fg3.addColorStop(1, '#10161C');
    c.fillStyle = fg3; c.fillRect(0, h, w, Ht);
    c.strokeStyle = 'rgba(0,0,0,.42)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(w / 2, h + 2); c.lineTo(w / 2, h + Ht - 1); c.stroke();
    c.fillStyle = 'rgba(200,220,240,.34)';
    c.fillRect(w / 2 - 7, h + Ht * 0.42, 3, Ht * 0.22);
    c.fillRect(w / 2 + 4, h + Ht * 0.42, 3, Ht * 0.22);
    c.fillStyle = 'rgba(140,96,60,.18)'; c.fillRect(2, h + 1, w - 4, 3);

  }else if(t === 'shelf'){
    c.fillStyle = '#2A2119'; c.fillRect(0, 0, w, h);
    var g4 = c.createLinearGradient(0, 0, 0, h);
    g4.addColorStop(0, '#3C3024'); g4.addColorStop(1, '#231A13');
    c.fillStyle = g4; c.fillRect(2, 2, w - 4, h - 4);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(5, 7, w - 10, h - 15);
    var cols = ['#7A3B34', '#3E5A74', '#6B5B34', '#445C46', '#5B4A6B', '#8A6A3A'];
    var bn = Math.max(4, Math.floor((w - 16) / 7));
    for(var b2 = 0; b2 < bn; b2++){
      var bx2 = 8 + b2 * (w - 16) / bn;
      var bh = (h - 26) * (0.55 + hash2(b2, 5, 9) * 0.42);
      c.fillStyle = cols[b2 % cols.length];
      c.fillRect(bx2, h - 15 - bh, (w - 16) / bn - 1.6, bh);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fillRect(bx2, h - 15 - bh, (w - 16) / bn - 1.6, 1.6);
    }
    c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(6, h - 15, w - 12, 2);
    var fg4 = c.createLinearGradient(0, h, 0, h + Ht);
    fg4.addColorStop(0, '#3C3024'); fg4.addColorStop(1, '#130F0A');
    c.fillStyle = fg4; c.fillRect(0, h, w, Ht);
    c.fillStyle = 'rgba(255,222,176,.1)'; c.fillRect(0, h, w, 1.6);

  }else if(t === 'counter'){
    var g5 = c.createLinearGradient(0, 0, 0, h);
    g5.addColorStop(0, '#4A4234'); g5.addColorStop(0.6, '#373026'); g5.addColorStop(1, '#282219');
    c.fillStyle = g5; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,228,180,.16)'; c.fillRect(0, 0, w, 2);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, h - 3, w, 3);
    c.fillStyle = 'rgba(226,220,200,.72)'; c.fillRect(w * 0.12, h * 0.3, w * 0.18, h * 0.3);
    c.fillStyle = 'rgba(90,110,130,.55)'; c.beginPath(); c.arc(w * 0.72, h * 0.45, 6, 0, 6.3); c.fill();
    c.fillStyle = 'rgba(220,232,240,.3)'; c.beginPath(); c.arc(w * 0.72, h * 0.42, 4.4, 0, 6.3); c.fill();
    var fg5 = c.createLinearGradient(0, h, 0, h + Ht);
    fg5.addColorStop(0, '#3B3327'); fg5.addColorStop(1, '#16120D');
    c.fillStyle = fg5; c.fillRect(0, h, w, Ht);
    c.strokeStyle = 'rgba(0,0,0,.34)'; c.lineWidth = 1;
    var seg = Math.max(2, Math.floor(w / 40));
    for(var q = 1; q < seg; q++){ c.beginPath(); c.moveTo(w * q / seg, h + 1); c.lineTo(w * q / seg, h + Ht); c.stroke(); }
    c.fillStyle = 'rgba(198,204,214,.22)'; c.fillRect(w * 0.3, h + Ht * 0.4, 14, 2);

  }else if(t === 'bench'){
    var g6 = c.createLinearGradient(0, 0, 0, h);
    g6.addColorStop(0, '#4C3F31'); g6.addColorStop(1, '#2C231A');
    c.fillStyle = g6; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0,0,0,.32)'; c.lineWidth = 1;
    for(var sl = 1; sl <= 2; sl++){ c.beginPath(); c.moveTo(2, h * sl / 3); c.lineTo(w - 2, h * sl / 3); c.stroke(); }
    c.fillStyle = 'rgba(255,222,176,.12)'; c.fillRect(0, 0, w, 1.6);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, h, w, Ht);
    c.fillStyle = '#2A2118';
    c.fillRect(4, h, 7, Ht); c.fillRect(w - 11, h, 7, Ht);
    c.fillStyle = 'rgba(255,222,176,.08)'; c.fillRect(4, h, 7, 1.4);

  }else if(t === 'plant'){
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.beginPath(); c.ellipse(w / 2, h * 0.62, w * 0.34, h * 0.26, 0, 0, 6.3); c.fill();
    for(var lf = 0; lf < 7; lf++){
      var ang = lf / 7 * 6.28 + 0.4;
      var lx = w / 2 + Math.cos(ang) * w * 0.26;
      var ly = h * 0.44 + Math.sin(ang) * h * 0.2;
      var lg = c.createRadialGradient(lx - 2, ly - 2, 1, lx, ly, 9);
      lg.addColorStop(0, '#3C6B4C'); lg.addColorStop(1, '#16301F');
      c.fillStyle = lg;
      c.beginPath(); c.ellipse(lx, ly, 8, 5, ang, 0, 6.3); c.fill();
    }
    var fg6 = c.createLinearGradient(0, h, 0, h + Ht);
    fg6.addColorStop(0, '#5A4736'); fg6.addColorStop(1, '#1A140F');
    c.fillStyle = fg6; c.fillRect(w * 0.2, h, w * 0.6, Ht);
  }

  /* 统一剪影：暗轮廓 + 上缘受光，黑暗里也立得住 */
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1.3;
  c.strokeRect(0.65, 0.65, w - 1.3, h + Ht - 1.3);
  c.fillStyle = 'rgba(255,244,222,.1)'; c.fillRect(1, 1, w - 2, 1.2);
}

function drawProp(ctx, e){
  var sp = e.sp;
  drawShadow(ctx, e.x + 1, e.y + 4, sp.w * 0.5, 6, 0.4);
  ctx.drawImage(sp.cv, e.x - sp.w / 2, e.y - sp.H);
}

/* 家具：先落影子，再把精灵整体上抬 H 像素画出来 */
function drawFurn(ctx, e){
  var f = e.f, sp = e.sp;
  var x = f.x * TILE, y = f.y * TILE;
  var shY = y + f.h * TILE - 6;
  drawShadow(ctx, x + sp.w / 2 + 2, shY + 4, sp.w * 0.58, Math.max(9, f.h * TILE * 0.32), 0.42);
  ctx.drawImage(sp.cv, x, y - sp.H);
}

/* 走廊应急灯：地面暖光 + 过曝的灯芯 */
function drawLampGlow(ctx){
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var x = (L.x + 0.5) * TILE, y = (L.y + 0.5) * TILE;
    if(x < cam.x - 200 || y < cam.y - 200 || x > cam.x + vw + 200 || y > cam.y + vh + 200) continue;
    var flick = 0.85 + Math.sin(G.elapsed * (1.6 + i * 0.5) + i) * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 4, x, y, 132);
    g.addColorStop(0, 'rgba(255,214,150,' + (0.16 * flick) + ')');
    g.addColorStop(0.45, 'rgba(255,200,130,' + (0.07 * flick) + ')');
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y + 6, 132, 100, 0, 0, 6.3); ctx.fill();
    var core = ctx.createRadialGradient(x, y, 1, x, y, 26);
    core.addColorStop(0, 'rgba(255,246,222,' + (0.5 * flick) + ')');
    core.addColorStop(0.35, 'rgba(255,222,170,' + (0.22 * flick) + ')');
    core.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(x, y, 26, 18, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}

/* 地面动态：水渍反光 */
function drawFloorFx(ctx){
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== 'puddle') continue;
    var x = f.x * TILE, y = f.y * TILE, w = f.w * TILE, h = f.h * TILE;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var a = 0.07 + Math.sin(G.elapsed * 1.3 + i) * 0.03;
    var g = ctx.createLinearGradient(x, y + h * 0.2, x + w, y + h * 0.8);
    g.addColorStop(0, 'rgba(150,200,240,0)');
    g.addColorStop(0.5, 'rgba(150,200,240,' + a + ')');
    g.addColorStop(1, 'rgba(150,200,240,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.4, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}

/* ================= 重开 ================= */
function resetGame(){
  P.x = (START.x + 0.5) * TILE; P.y = (START.y + 0.5) * TILE;
  P.face = Math.PI / 2; P.light = true; P.bat = 70; P.sta = 100;
  P.noise = 0; P.moving = false; P.run = false; P.stepAcc = 0; P.hideSpot = null;
  P.act = null; P.stairs = 0; P.upStairs = false; P.backing = false;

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
  G.hallucT = 24; G.tripCool = 0; G.grabT = 0;
  G.exec = null;

  /* 探索记忆：一张透明画布，走亮过的地方往上叠白，叠得越多越"记得"，用于把黑暗抬亮一档 */
  exploredCv = document.createElement('canvas');
  exploredCv.width = WW; exploredCv.height = WH;
  exploredCx = exploredCv.getContext('2d');
  exploredCx.clearRect(0, 0, WW, WH);
  exploredCx.globalCompositeOperation = 'source-over';

  updateHud();
}

/* ================= 输入 ================= */
var input = {up:0, down:0, left:0, right:0, run:false, crouch:false, crawl:false, jx:0, jy:0, joyActive:false};

function bindInput(){
  window.addEventListener('keydown', function(e){
    var k = e.key;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].indexOf(k) >= 0) e.preventDefault();
    if(k === 'w' || k === 'W' || k === 'ArrowUp') input.up = 1;
    if(k === 's' || k === 'S' || k === 'ArrowDown') input.down = 1;
    if(k === 'a' || k === 'A' || k === 'ArrowLeft') input.left = 1;
    if(k === 'd' || k === 'D' || k === 'ArrowRight') input.right = 1;
    if(k === 'Shift') input.run = true;
    if(k === 'c' || k === 'C' || k === 'Control') input.crouch = true;
    if(k === 'x' || k === 'X') input.crawl = true;
    if(k === 'f' || k === 'F') toggleLight();
    if(k === 'e' || k === 'E' || k === ' ') interact();
    if(k === 'q' || k === 'Q') throwChalk();
    if(k === 'k' || k === 'K') dodgeNow();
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
    if(k === 'c' || k === 'C' || k === 'Control') input.crouch = false;
    if(k === 'x' || k === 'X') input.crawl = false;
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
  /* 手机端也要能蹲能爬：蹲是切换，爬是按住，两个互斥 */
  if(el.bCrouch) el.bCrouch.addEventListener('click', function(e){
    e.preventDefault(); input.crouch = !input.crouch; if(input.crouch) input.crawl = false;
    el.bCrouch.classList.toggle('on', input.crouch);
    if(el.bCrawl) el.bCrawl.classList.remove('on');
  });
  if(el.bCrawl) el.bCrawl.addEventListener('click', function(e){
    e.preventDefault(); input.crawl = !input.crawl; if(input.crawl) input.crouch = false;
    el.bCrawl.classList.toggle('on', input.crawl);
    if(el.bCrouch) el.bCrouch.classList.remove('on');
  });
  el.bLight.addEventListener('click', function(e){ e.preventDefault(); toggleLight(); });
  el.bAct.addEventListener('click', function(e){ e.preventDefault(); interact(); });
  el.bChalk.addEventListener('click', function(e){ e.preventDefault(); throwChalk(); });
}

function bindDom(){
  if(el.btnMute){
    el.btnMute.addEventListener('click', function(){
      SND.init();
      SND.muted = !SND.muted;
      try{ SND.master.gain.setTargetAtTime(SND.muted ? 0.0001 : 0.62, SND.ctx.currentTime, 0.12); }catch(e){}
      el.btnMute.textContent = SND.muted ? '\u2715' : '\u266a';
      el.btnMute.classList.toggle('off', !!SND.muted);
      if(!SND.muted && !SND.ambOn && G.state === 'play') SND.ambient(true);
    });
  }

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
/* 手机横屏：全屏 + 方向锁。锁不上就算了，至少把提示挡住 */
function lockLandscape(){
  try{
    var d = document.documentElement;
    if(!document.fullscreenElement && d.requestFullscreen){
      var p = d.requestFullscreen({ navigationUI: 'hide' });
      if(p && p.catch) p.catch(function(){});
    }
  }catch(e){}
  try{
    if(screen.orientation && screen.orientation.lock){
      var q = screen.orientation.lock('landscape');
      if(q && q.catch) q.catch(function(){});
    }
  }catch(e){}
}

function startGame(){
  lockLandscape();
  resetGame();
  if(!QUIZ.pool.length){ buildPool(); refreshSetup(); }
  showOverlay(null);
  el.hud.hidden = false;
  el.touch.hidden = !coarsePointer();
  G.state = 'play';
  SND.init(); SND.setTension(0); SND.ambient(true);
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
  SND.ambient(false);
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

function loseGame(force){
  if(G.state !== 'play' && !force) return;
  SND.ambient(false);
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
      G.doorOpen = true; playAct('open'); SND.click(); SND.creak();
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

/* ---------- 一次性动作：播一段、锁一下、到点自动回走路 ----------
   dur 是游戏里实际占用的秒数，rate 是把原生片段压到这么久的速度倍率。 */
var ACT_DEF = {
  throw:{dur:0.92, rate:2.40, lock:1},  open:{dur:1.70, rate:3.80, lock:1},
  hit:{dur:1.25, rate:2.10, lock:1},    fall:{dur:1.55, rate:1.60, lock:1},
  dodge:{dur:1.00, rate:1.43, lock:1},  slide:{dur:1.20, rate:1.28, lock:1},
  stun:{dur:1.40, rate:1.52, lock:1},   react:{dur:0.90, rate:1.11, lock:0},
  react_s:{dur:0.70, rate:1.16, lock:0},trip:{dur:1.70, rate:1.63, lock:1},
  crouch_in:{dur:0.55, rate:1.00, lock:0}, crouch_out:{dur:0.45, rate:1.00, lock:0}
};
function playAct(name, dur){
  var d = ACT_DEF[name];
  if(!d) return false;
  if(P.act && P.act.lock && P.act.t < P.act.dur * 0.65) return false;   /* 手上的动作没做完，别硬切 */
  P.act = {mode:name, t:0, dur:dur || d.dur, rate:d.rate, lock:d.lock};
  return true;
}
function actLock(){ return !!(P.act && P.act.lock); }
function tickAct(dt){
  if(!P.act) return;
  P.act.t += dt;
  if(P.act.t >= P.act.dur) P.act = null;
}
/* 站/走/跑/蹲/爬/上楼/后退/一次性动作 → 引擎要的姿态名 */
function playerMode(){
  if(P.act) return P.act.mode;
  if(P.stance === 'crawl') return 'crawl';
  if(P.stance === 'crouch') return 'crouch';
  if(P.stairs && P.moving) return P.upStairs ? 'stairs_up' : 'stairs_down';
  if(P.backing && P.moving) return 'back';
  if(P.moving) return P.run ? 'run' : 'walk';
  return 'idle';
}
function inFeat(kind){
  var tx = Math.floor(P.x / TILE), ty = Math.floor(P.y / TILE);
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== kind) continue;
    if(tx >= f.x && tx < f.x + f.w && ty >= f.y && ty < f.y + f.h) return true;
  }
  return false;
}
function onStairs(up){
  P.stairs = inFeat('stairs') ? 1 : 0;
  if(P.stairs) P.upStairs = !!up;
  return P.stairs;
}
/* 闪避：跑动时是滑铲，站着是侧闪，都往右手边挪一小步 */
function dodgeNow(){
  if(G.state !== 'play' || G.hiding || G.grabT) return;
  if(actLock()) return;
  var run = P.run;
  if(!playAct(run ? 'slide' : 'dodge')) return;
  var side = P.face + Math.PI / 2, step = run ? 46 : 30;
  slide(P, Math.cos(side) * step, Math.sin(side) * step);
  P.sta = Math.max(0, P.sta - 8);
  SND.step(true);
  SND.noise(0.2, 'bandpass', 900, 1.6, 0.05, 400);
}
/* 被追上：跑着被扑倒，站着被掐住——先播 3D 动作，再进第一人称处决 */
function grabPlayer(){
  if(G.grabT) return;
  var run = P.run;
  G.grabT = 1;
  playAct(run ? 'fall' : 'hit', run ? 1.50 : 1.20);
  P.moving = false; P.run = false;
  SND.stinger(); SND.growl();
  setTimeout(function(){
    if(G.state === 'play' || G.state === 'winning') startExec();
  }, run ? 1500 : 1200);
}

function throwChalk(){
  if(G.state !== 'play') return;
  if(G.chalk <= 0){ toast('口袋里没有粉笔了。', 1.6); return; }
  G.chalk--;
  playAct('throw');                    /* 抬手把粉笔甩出去 */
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
  var matchS = function(q){ return QUIZ.s === 'all' || q.s === QUIZ.s; };
  var matchG = function(q){ return QUIZ.g === 'all' || q.g.indexOf(QUIZ.g) === 0; };
  var pool = all.filter(function(q){ return matchS(q) && matchG(q); });
  if(QUIZ.lv !== 'all'){
    var t = pool.filter(function(q){ return q.lv === QUIZ.lv; });
    if(t.length >= 20) pool = t;
  }
  /* 题量不够就一层层放宽：先放年级，再放科目，最后整本题库 */
  if(pool.length < 20) pool = all.filter(matchS);
  if(pool.length < 20) pool = all;
  QUIZ.pool = pool;
  return pool.length;
}

/* 出题选项按题库真实内容生成：题库里多一个年级或科目，开局页就多一个按钮 */
function buildSetupOptions(){
  var all = window.ESCAPE_QUESTIONS || [];
  var subs = [], grds = [];
  for(var i = 0; i < all.length; i++){
    var q = all[i];
    if(q.s && subs.indexOf(q.s) < 0) subs.push(q.s);
    if(q.g){
      var gi = q.g.indexOf('年级');
      var gn = gi > 0 ? q.g.slice(0, gi + 2) : q.g;
      if(grds.indexOf(gn) < 0) grds.push(gn);
    }
  }
  /* 排序按人熟悉的顺序，不按字符码：语文/数学/英语，四→五→六年级 */
  var SUNIT = ['语文', '数学', '英语'];
  var GUNIT = { '一':1, '二':2, '三':3, '四':4, '五':5, '六':6, '七':7, '八':8, '九':9 };
  var gRank = function(n){ return GUNIT[n.charAt(0)] || 99; };
  subs.sort(function(a, b){
    var ia = SUNIT.indexOf(a), ib = SUNIT.indexOf(b);
    if(ia < 0) ia = 90; if(ib < 0) ib = 90;
    return ia - ib || (a < b ? -1 : 1);
  });
  grds.sort(function(a, b){ return gRank(a) - gRank(b); });
  function fill(field, list, attr, title){
    var row = document.querySelector('.srow[data-field="' + field + '"]');
    if(!row) return;
    var lab = document.createElement('span');
    lab.className = 'slabel'; lab.textContent = title;
    row.innerHTML = '';
    row.appendChild(lab);
    var mk = function(v, txt){
      var b = document.createElement('button');
      b.className = 'pick'; b.textContent = txt;
      b.setAttribute(attr, v);
      row.appendChild(b);
    };
    mk('all', '不限');
    for(var j = 0; j < list.length; j++) mk(list[j], list[j]);
  }
  fill('s', subs, 'data-s', '科目');
  fill('g', grds, 'data-g', '年级');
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
    SND.wrongBuzz();
    SND.paper();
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
  buildSetupOptions();
  buildPool();
  if(!QUIZ.pool.length){ QUIZ.s = 'all'; QUIZ.g = 'all'; buildPool(); }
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
    var scope = (QUIZ.s === 'all' ? '全科目' : QUIZ.s) + ' · ' + (QUIZ.g === 'all' ? '全年级' : QUIZ.g);
    el.poolInfo.textContent = scope + ' 共 ' + QUIZ.pool.length + ' 道 · 每道锁 ' + QUIZ.n + ' 题';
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
  else if(G.state === 'exec') updateExec(dt);
  if(SCARE.t >= 0){ SCARE.t += dt; if(SCARE.t > SCARE.len) SCARE.t = -1; }
  if(SCARE.cool > 0) SCARE.cool = Math.max(0, SCARE.cool - dt);
  render();
  requestAnimationFrame(loop);
}

function update(dt){
  G.elapsed += dt;
  /* 贴脸惊吓：追到 0.35 米以内先闪一张脸，40 秒内只来一次 */
  if(JUMPSCARE && AI.state === 'chase' && !G.hiding && SCARE.cool <= 0 && SCARE.t < 0 &&
     Math.hypot(AI.x - P.x, AI.y - P.y) < 0.95 * TILE) startScare();
  /* 闪脸这 0.36 秒里时间停住：她被自己的脸定住，你也动不了。
     不然 26px 的抓人判定会先把这段动画切掉，只剩两帧。 */
  if(SCARE.t >= 0 && SCARE.t < 0.36) return;
  for(var jk in G.jam){ if(G.jam[jk] > 0) G.jam[jk] = Math.max(0, G.jam[jk] - dt); }
  G.probeShake = Math.max(0, (G.probeShake || 0) - dt * 2.6);
  updatePlayer(dt);
  updateHunter(dt);
  updateAmbientEvents(dt);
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
  var ix = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.jx;
  var iy = (input.down ? 1 : 0) - (input.up ? 1 : 0) + input.jy;
  var ilen = Math.hypot(ix, iy);
  if(ilen > 1){ ix /= ilen; iy /= ilen; ilen = 1; }

  /* 屏幕方向 → 世界方向：镜头转到哪，按键就跟着转，按上永远是"往屏幕里走" */
  var ax = ix, ay = iy;
  if(use3D){
    var cy = cam3.yawS || 0, c1 = Math.cos(cy), s1 = Math.sin(cy);
    var up = -iy, rt = ix;
    ax = up * s1 + rt * c1;
    ay = up * c1 - rt * s1;
  }
  var len = ilen;

  P.moving = len > 0.14 && !G.hiding;
  if(P.moving) P.face = Math.atan2(ay, ax);

  var nst = input.crawl ? 'crawl' : (input.crouch ? 'crouch' : 'stand');
  if(nst !== P.stance){
    if(nst === 'crouch' && P.stance === 'stand') playAct('crouch_in');
    else if(P.stance === 'crouch' && nst === 'stand') playAct('crouch_out');
    tickAct(0);                          /* 让蹲下的过渡立刻接管这一帧 */
    P.stance = nst;
  }
  tickAct(dt);
  P.backing = !!(input.down && !input.up && P.stance === 'stand' && !P.run && P.moving);
  onStairs(ay < 0);
  P.run = input.run && P.sta > 2 && P.moving && P.stance === 'stand' && !actLock();
  var speed = (G.hiding || actLock()) ? 0 : (P.run ? 176 : (P.stance === 'crawl' ? 46 : (P.stance === 'crouch' ? 62 : 100)));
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

  P.noise = G.hiding ? 0 : (P.moving ? (P.run ? 300 : (P.stance === 'crawl' ? 26 : (P.stance === 'crouch' ? 58 : 120))) : 0);

  /* 地面积水的房间：冲刺时踩上去会打滑摔一跤，动静很大 */
  G.tripCool = Math.max(0, (G.tripCool || 0) - dt);
  if(P.run && !P.act && G.tripCool <= 0 && inFeat('puddle') && Math.random() < dt * 1.1){
    if(playAct('trip')){
      G.tripCool = 15;
      noiseAt(P.x, P.y, 330);
      SND.step(true);
      toast('鞋底在水上打了个滑。', 1.6);
    }
  }

  if(P.light && P.bat > 0) P.bat = Math.max(0, P.bat - 1.05 * dt);
  if(P.bat <= 0 && P.light){ P.light = false; toast('手电灭了。', 1.8); }
  if(P.light && P.bat < 20){
    G.zztT = (G.zztT || 0) - dt;
    if(G.zztT <= 0){ G.zztT = 0.9 + Math.random() * 2.6; SND.zzt(1 - P.bat / 20); }
  }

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
  if(ghostBlocked(to.tx, to.ty)) return [];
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
      if(seen[ni] || ghostBlocked(nx, ny)) continue;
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

/* 远处走廊的动静：不指向危险，只让你确定这栋楼还有别的东西在动 */
function updateAmbientEvents(dt){
  G.ambT = (G.ambT || 0) - dt;
  if(G.ambT > 0) return;
  G.ambT = 18 + Math.random() * 26;
  var a = Math.random() * 6.283, r = (7 + Math.random() * 9) * TILE;
  var sx = P.x + Math.cos(a) * r, sy = P.y + Math.sin(a) * r;
  var pick = Math.random();
  SND.farEvent(pick < 0.42 ? 'door' : (pick < 0.78 ? 'scrape' : 'whisper'), ghostPan(sx, sy));
}

/* 目标在听者的左还是右：投影到镜头右向量，归一化到 [-1,1] */
function ghostPan(ax, az){
  var rxv = Math.cos(cam3.yaw), rzv = -Math.sin(cam3.yaw);
  var dx = ax - P.x, dz = az - P.y, l = Math.hypot(dx, dz) || 1;
  var c = (dx * rxv + dz * rzv) / l;          /* 与镜头右向的夹角余弦 */
  var amp = 1 / (1 + l / 420);                 /* 越远越听不出左右，只剩一层闷响 */
  return Math.max(-1, Math.min(1, c * amp * 1.7));
}

function updateHunter(dt){
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);
  var lit = P.light && P.bat > 0;
  var range = G.hiding ? (G.hideSafe || 30) : (lit ? 470 : 150);

  /* 躲在里面也会被掀开：它贴到这个距离就完了 */
  if(G.hiding && d < (G.hideSafe || 30)){
    G.hiddenCaught = true;
    G.touchHiddenAt = 1;
    startExec();
    return;
  }
  var ang = Math.abs(angDiff(Math.atan2(P.y - AI.y, P.x - AI.x), AI.face));
  var inAngle = ang < 1.15 || d < 92;
  var sees = d < range && inAngle && hasLOS(AI.x, AI.y, P.x, P.y);

  if(sees){
    AI.sight += dt * (2.4 - 1.2 * Math.min(1, d / 520)) * (G.hiding ? 0.5 : 1);
    /* 锁定之前的那一两秒：她先停住、头转过来对着你，吸气声一下一下的 */
    if(AI.state !== 'chase' && AI.sight > 0.22){
      AI.face = Math.atan2(P.y - AI.y, P.x - AI.x);
      AI.noticeT = (AI.noticeT || 0) - dt;
      if(AI.noticeT <= 0){ AI.noticeT = 0.5; SND.huff(); }
    }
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
  if(AI.state !== 'chase' && AI.sight > 0.22) speed = 34;   /* 盯着你的时候反而慢下来 */
  if(AI.state === 'chase'){
    speed = 168;
    if(sees){ AI.lostT = 0; AI.lastSeen = {x:P.x, y:P.y}; AI.sight = 1.2; }
    else { AI.lostT += dt; }
    if(AI.lostT > 2.3){
      AI.state = 'search'; AI.target = AI.lastSeen ? {x:AI.lastSeen.x, y:AI.lastSeen.y} : {x:P.x, y:P.y}; AI.path = []; AI.waitT = 1.1; AI.probes = null;
    }
    AI.think -= dt;
    if(AI.think <= 0 && AI.lastSeen){
      AI.think = 0.3;
      AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.lastSeen.x / TILE), ty:Math.floor(AI.lastSeen.y / TILE)});
    }
  }else if(AI.state === 'investigate'){
    speed = 126;
    if(!AI.path.length && AI.target) AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.target.x / TILE), ty:Math.floor(AI.target.y / TILE)});
    if(AI.target && Math.hypot(AI.x - AI.target.x, AI.y - AI.target.y) < 26){ AI.state = 'search'; AI.waitT = 1.1; AI.path = []; AI.probes = null; }
  }else if(AI.state === 'search'){
    /* 搜索：她不会一站没找到就回去。先在你最后被看见的地方周围撒三个点，
       一个一个走过去、站住、转头扫，顺手把附近的柜门拉开看一眼。 */
    speed = 112;
    if(!AI.probes || !AI.probes.length){
      AI.probes = [];
      var bx = AI.lastSeen ? AI.lastSeen.x : P.x, by = AI.lastSeen ? AI.lastSeen.y : P.y;
      for(var pi = 0; pi < 3; pi++){
        /* 撒点得落在能站的地方：抽到墙里/家具里就重抽，最多八次 */
        for(var ta = 0; ta < 8; ta++){
          var pa = Math.random() * 6.283, pr2 = (0.8 + Math.random() * 2.4) * TILE;
          var px2 = bx + Math.cos(pa) * pr2, py2 = by + Math.sin(pa) * pr2;
          var tx3 = Math.floor(px2 / TILE), ty3 = Math.floor(py2 / TILE);
          if(!ghostBlocked(tx3, ty3)){
            AI.probes.push({ x: px2, y: py2, tx: tx3, ty: ty3, pulled: false });
            break;
          }
        }
      }
      AI.probeI = 0; AI.path = []; AI.waitT = 1.1;
    }
    var pv = AI.probes[AI.probeI];
    if(pv){
      var pd = Math.hypot(pv.x - AI.x, pv.y - AI.y);
      if(pd > 26 && !AI.path.length){
        AI.path = findPath(tileOf(AI), { tx: pv.tx, ty: pv.ty });
        if(!AI.path.length) AI.probeI++;          /* 那个点进不去，换下一个 */
        AI.waitT = 1.1;
      }else if(pd <= 26){
        /* 站住转头扫视 */
        AI.waitT -= dt;
        AI.face += dt * 2.6 * Math.sin(G.elapsed * 1.9 + AI.probeI * 1.7);
        if(!pv.pulled){
          pv.pulled = true;
          /* 她离你藏的地方够近：拉一下门/掀一下桌板，你就藏在里面 */
          if(d < 3.4 * TILE){
            SND.creak();
            G.probeShake = 1;
            if(d < 2.2 * TILE) SND.whisper();
            if(G.hiding) G.hideSafe = Math.max(18, (G.hideSafe || 30) - 6);
          }
        }
        if(AI.waitT <= 0){ AI.probeI++; AI.waitT = 1.1; AI.path = []; }
      }
    }
    if(AI.probeI >= AI.probes.length){
      AI.state = 'patrol'; AI.probes = null; AI.path = []; AI.sight = 0; AI.target = null; AI.noticeT = 0;
    }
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
    AI.stepAcc = (AI.stepAcc || 0);
    var node = AI.path[0];
    var tx2 = (node[0] + 0.5) * TILE, ty2 = (node[1] + 0.5) * TILE;
    var vx = tx2 - AI.x, vy = ty2 - AI.y, l = Math.hypot(vx, vy) || 1;
    var stepLen = Math.min(l, speed * dt);
    AI.x += vx / l * stepLen; AI.y += vy / l * stepLen;
    AI.face = Math.atan2(vy, vx);
    /* 她每挪一段就出一声拖地的响，按左右声道分开：关灯闭眼也能听方位 */
    AI.stepAcc += stepLen;
    if(AI.stepAcc > (AI.state === 'chase' ? 24 : 32)){
      AI.stepAcc = 0;
      SND.ghostStep(Math.hypot(P.x - AI.x, P.y - AI.y) / TILE, ghostPan(AI.x, AI.y), AI.state === 'chase');
    }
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
  if(d2 < 26 && !G.climbing && G.state === 'play') grabPlayer();
}

function onSpotted(){
  playAct('react_s');                   /* 眼角扫到她的那一激灵 */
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


/* 3D 起不来（老浏览器 / 关了硬件加速 / 显卡被拒）就退回 2D 俯视角。
   以前是静默降级：所有 3D 美术（阴影、体积光、第三人称）全没了，玩家还以为是"就长这样"。
   这里给一次性说明，localStorage 记账，同一个人同一种原因只提醒一次。 */
function fallbackNote(reason){
  try{
    var key = 'esc2d_' + reason;
    if(localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  }catch(e){}
  var txt = reason === 'fail'
    ? '这台设备没跑起 WebGL，已切到俯视角 2D 模式。画面会比 3D 简单，玩法一样。'
    : '当前是俯视角 2D 模式（地址里带了 r=2d）。去掉参数可回到 3D。';
  setTimeout(function(){ try{ toast(txt, 6.5); }catch(e){} }, 600);
}

/* ================= 绘制 ================= */

/* ================= 真 3D 渲染层 ================= */
function init3D(){
  var q = (location.search + '').toLowerCase();
  if(q.indexOf('r=2d') >= 0 || !glCanvas){ use3D = false; fallbackNote('r2d'); return; }
  use3D = ENG3D.init(glCanvas);
  if(!use3D){ fallbackNote('fail'); return; }
  var doors = [], gate = null;
  for(var z = 0; z < H; z++){
    for(var x = 0; x < W; x++){
      var ch = MAP[z].charAt(x);
      if(ch === 'D' || ch === 'L') doors.push({ x:x, z:z, t:ch });
      if(ch === 'E'){
        if(!gate) gate = { x0:x, x1:x, z:z };
        else gate.x1 = Math.max(gate.x1, x);
      }
    }
  }
  ENG3D.buildWorld({ W:W, H:H, MAP:MAP, FURN:FURN, ROOMS:ROOMS, DOORS:doors, GATE:gate, solid:solidGrid });
  ENG3D.resize(vw, vh, Math.min(1.25, dpr));
}

/* 只把墙当相机障碍：桌子柜子都矮，镜头在天花板高度不会被它们挡住 */
function isSolidTile(tx, tz){
  if(tx < 0 || tz < 0 || tx >= W || tz >= H) return true;
  return charAt(tx, tz) === '#';
}

/* 第三人称相机：吊在人物后上方，跟着走；镜头撞墙就自动收短，避免糊在墙里 */
/* 一条射线能走多远（撞墙就停）：给镜头判断背后还有多少空间 */
function freeAlong(cx, cz, ux, uz, maxD){
  var steps = 10;
  for(var i = 1; i <= steps; i++){
    var d = maxD * i / steps;
    if(isSolidTile(Math.floor(cx + ux * d), Math.floor(cz + uz * d))) return Math.max(0.55, maxD * (i - 1) / steps - 0.05);
  }
  return maxD;
}

/* 第三人称：镜头在人物背后，方向会自动挑"背后最空"的那一面旋转过去；
   输入是屏幕相对的（按上就是往屏幕里走），所以镜头转了手感也不变。 */
function updateCam3(dt){

  var px = P.x / TILE, pz = P.y / TILE;
  if(cam3.look === null){ cam3.x = px; cam3.z = pz; cam3.yawS = cam3.yaw; }
  var k = 1 - Math.pow(0.0016, dt);         /* 帧率无关的跟随插值 */
  cam3.x += (px - cam3.x) * k;
  cam3.z += (pz - cam3.z) * k;
  cam3.yawS = cam3.yaw;

  /* 固定的第三人称吊臂：身后 2.3 格、高出头顶约 1.3 格，朝北俯角 34°。
     方向固定 = 按键方向永远跟屏幕一致；躲进柜子时镜头拉近、视野收窄。 */
  var yaw = cam3.yaw, pitch = cam3.pitch;
  var want = G.hiding ? 1.55 : cam3.dist;
  var ux = Math.sin(yaw), uz = Math.cos(yaw);
  /* 背后贴着墙时：镜头不缩到墙里，而是抬到墙顶上方，从墙头上俯看过来 */
  var free = freeAlong(cam3.x, cam3.z, -ux, -uz, want);
  var dist = want;
  var eyeY = 0.58 + Math.sin(pitch) * dist + (G.hiding ? 0.30 : 0);
  if(free < want - 0.08){
    eyeY = Math.max(eyeY, Math.min(2.75, 1.98 + (want - free) * 0.22));
  }
  var ex = cam3.x - ux * Math.cos(pitch) * dist;
  var ez = cam3.z - uz * Math.cos(pitch) * dist;

  /* 被追时的轻微手持感 */
  var sh = (AI.state === 'chase' ? 0.014 : 0) + G.tension * 0.006 + (G.probeShake || 0) * 0.024;
  if(sh > 0.001){
    ex += (Math.random() - 0.5) * sh; ez += (Math.random() - 0.5) * sh;
    eyeY += (Math.random() - 0.5) * sh;
  }
  cam3.dbg = { dist: dist, free: free, eyeY: eyeY };
  return {
    dbg: cam3.dbg,
    eye:[ex, eyeY, ez],
    /* 对准人物上半身：镜头再近也不会把人顶出画面下沿 */
    target:[cam3.x + ux * (dist > 1.6 ? 0.22 : 0), 0.56, cam3.z + uz * (dist > 1.6 ? 0.22 : 0)],
    /* 贴脸那一瞬间视野收到 40°，脸才显得"占满屏" */
    fov: (SCARE.t >= 0 && SCARE.t < 0.30) ? 0.70 : (G.hiding ? 0.95 : (1.06 + (AI.state === 'chase' ? 0.05 : 0)))
  };
}

function buildLights(){
  var out = [];
  var px = P.x / TILE, pz = P.y / TILE;
  /* 手电（或摸黑时的一点微光） */
  if(P.light && P.bat > 0.5 && !G.hiding){
    var b = 0.42 + 0.58 * Math.min(1, P.bat / 45);
    /* 灯泡的呼吸 + 电量见底时的接触不良式抖动 */
    var breathe = 0.94 + Math.sin(G.elapsed * 2.3) * 0.035 + Math.sin(G.elapsed * 11.7) * 0.02;
    var brown = P.bat < 22 ? (0.45 + Math.random() * 0.55) : 1;
    b *= breathe * brown;
    out.push({ x:px + Math.sin(-P.face) * 0.5, y:0.62, z:pz + Math.cos(-P.face) * 0.5,
      r:1.55 * b, g:1.26 * b, b:0.94 * b, range:4.9 + 3.1 * b });
  }else{
    out.push({ x:px, y:0.55, z:pz, r:0.16, g:0.20, b:0.28, range:1.7 });
  }
  /* 躲起来时也留一线光：柜门缝/桌板底下那点可怜的亮 */
  if(G.hiding){
    out.push({ x:px, y:0.45, z:pz, r:0.26, g:0.30, b:0.40, range:2.2 });
  }
  /* 走廊灯：只有靠近的几盏进场 */
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var d = Math.hypot(L.x - px, L.y - pz);
    if(d > 11) continue;
    var flick = 0.82 + Math.sin(G.elapsed * 7.3 + i * 2.1) * 0.10 + Math.sin(G.elapsed * 23 + i) * 0.05;
    out.push({ x:L.x + 0.5, y:1.14, z:L.y + 0.5, r:0.42 * flick, g:0.55 * flick, b:0.80 * flick, range:5.0 });
  }
  /* 鬼身上的一盏冷光：让惨白的脸和红裙在黑暗里立起来 */
  out.push({ x:AI.x / TILE, y:0.80, z:AI.y / TILE, r:0.55, g:0.58, b:0.72, range:2.1 });
  /* 鬼自带的一点红光，让黑暗里先看到一团红 */
  if(AI.state === 'chase' || AI.state === 'search' || true){
    out.push({ x:AI.x / TILE, y:0.72, z:AI.y / TILE, r:0.42, g:0.05, b:0.04, range:1.7 });
  }
  return out;
}

function buildAmbientLights(camObj){
  /* 贴在镜头上的弱补光：不照亮地面，只把墙的转折勾出来 */
  return { x:camObj.eye[0], y:camObj.eye[1], z:camObj.eye[2], r:0.17, g:0.20, b:0.30, range:3.6 };
}

/* ---------- 胶片颗粒：每帧换一张噪点、随机位移，画面就一直"在抖" ---------- */
var grainTiles = [], grainPats = [];
function buildGrainTiles(){
  if(grainTiles.length) return;
  for(var k = 0; k < 3; k++){
    var cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    var g = cv.getContext('2d');
    var im = g.createImageData(128, 128);
    for(var i = 0; i < im.data.length; i += 4){
      var v = 96 + Math.random() * 128;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    grainTiles.push(cv);
  }
}
function drawFilmGrain(ctx){
  buildGrainTiles();
  if(!grainPats.length){
    for(var k = 0; k < grainTiles.length; k++) grainPats.push(ctx.createPattern(grainTiles[k], 'repeat'));
  }
  var idx = (G.elapsed * 11 | 0) % grainPats.length;
  var ox = (Math.random() * 128) | 0, oy = (Math.random() * 128) | 0;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.10;
  ctx.translate(-ox, -oy);
  ctx.fillStyle = grainPats[idx];
  ctx.fillRect(0, 0, vw + 128, vh + 128);
  ctx.restore();
}

/* ---------- 浮尘：只有手电亮着才看得见的空气颗粒 ---------- */
var dustPts = null;
function drawDust(ctx){
  if(!dustPts){
    dustPts = [];
    for(var i = 0; i < 36; i++){
      dustPts.push({ x:Math.random(), y:Math.random(), z:0.3 + Math.random() * 0.7,
                     sp:0.35 + Math.random() * 0.8, ph:Math.random() * 6.283 });
    }
  }
  if(!(P.light && P.bat > 0.5) || G.hiding) return;
  var t = G.elapsed;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for(var d, i2 = 0; i2 < dustPts.length; i2++){
    d = dustPts[i2];
    var x = ((d.x + t * 0.012 * d.sp) % 1) * vw;
    var y = ((d.y + Math.sin(t * d.sp * 0.7 + d.ph) * 0.03 + t * 0.005) % 1) * vh;
    var a = 0.09 * d.z * (0.55 + 0.45 * Math.sin(t * 2.6 + d.ph));
    ctx.fillStyle = 'rgba(226,220,204,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, 0.7 + d.z * 1.5, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function render3D(){
  var ctx = mainCtx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);

  var camObj = updateCam3(1 / 60);
  var scene = {
    cam: camObj,
    lights: buildLights().concat([buildAmbientLights(camObj)]),
    time: G.elapsed,
    amb: [0.052, 0.056, 0.052],
    /* 雾色比环境亮一截：墙越远越发灰，走廊尽头就是一片雾 */
    fogCol: [0.052, 0.057, 0.049],
    fogNear: G.hiding ? 1.4 : 2.30, fogFar: G.hiding ? 5.6 : 12.0,
    player: G.hiding ? null : { x:P.x / TILE, z:P.y / TILE, ang:Math.PI / 2 - P.face, moving:P.moving,
                                run:P.run, mode:playerMode(),
                                once:(P.act ? {mode:P.act.mode, t:P.act.t, rate:P.act.rate} : null) },
    ghost: (AI.state === 'patrol' && Math.hypot(AI.x - P.x, AI.y - P.y) > 15 * TILE) ? null :
           { x:AI.x / TILE, z:AI.y / TILE, ang:Math.PI / 2 - AI.face, chase:AI.state === 'chase' },
    items: []
  };
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it.taken) continue;
    scene.items.push({ x:it.x / TILE, z:it.y / TILE, t:it.t });
  }
  if(window.__esc && window.__dbgLight){ for(var dk in window.__dbgLight) scene[dk] = window.__dbgLight[dk]; }
  var anchors = ENG3D.draw(scene);
  if(window.__esc){ window.__last3d = anchors; window.__lastScene = scene; }

  /* 覆盖层：暗角 / 冷调 / 躲藏时收窄的视野 / 被发现的红色 */
  /* 冷调：一层很轻的蓝，用来把 3D 的灰压到夜色里；暗角再收一次边 */
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(86,96,84,0.26)';
  ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
  drawVignette(ctx);
  drawFilmGrain(ctx);
  drawDust(ctx);
  if(G.hiding){
    var g2 = ctx.createLinearGradient(0, 0, 0, vh);
    g2.addColorStop(0, 'rgba(0,0,0,.92)');
    g2.addColorStop(0.32, 'rgba(0,0,0,.35)');
    g2.addColorStop(0.68, 'rgba(0,0,0,.35)');
    g2.addColorStop(1, 'rgba(0,0,0,.92)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, vw, vh);
    ctx.fillStyle = 'rgba(4,6,8,.55)';
    ctx.fillRect(vw * 0.5 - Math.min(150, vw * 0.2), 0, Math.min(300, vw * 0.4), vh * 0.14);
    ctx.fillRect(vw * 0.5 - Math.min(190, vw * 0.26), vh * 0.86, Math.min(380, vw * 0.52), vh * 0.14);
  }
}

function render(){
  var ctx = mainCtx;
  if(G.state === 'exec'){
    if(glCanvas) glCanvas.style.display = 'none';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    drawExec(ctx);
    drawScare(ctx);
    return;
  }
  if(use3D){
    if(glCanvas && glCanvas.style.display === 'none') glCanvas.style.display = 'block';
    render3D();
    drawScare(ctx);
    return;
  }
  /* 允许相机略微越界：地图边缘的房间（尤其校门）不会顶到屏幕最底、被触屏按钮挡住 */
  var OVER = Math.min(150, vh * 0.18);
  var cx = (WW <= vw) ? (WW - vw) / 2 : clamp(P.x - vw / 2, -OVER, WW - vw + OVER);
  var cy = (WH <= vh) ? (WH - vh) / 2 : clamp(P.y - vh / 2, -OVER, WH - vh + OVER);
  cam.x = cx; cam.y = cy;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-cx, -cy);

  ctx.drawImage(worldCv, 0, 0);
  drawLampGlow(ctx);
  drawFloorFx(ctx);
  drawPuffs(ctx);

  /* 伪 3D 的核心：按"脚底"的 y 从远到近画，前面的东西盖住后面的 */
  var list = [];
  for(var i = 0; i < furnDraw.length; i++) list.push(furnDraw[i]);
  for(var pi = 0; pi < propDraw.length; pi++) list.push(propDraw[pi]);
  for(var j = 0; j < items.length; j++){
    var it = items[j];
    if(!it.taken) list.push({ kind:'item', ref:it, base:it.y + 2 });
  }
  list.push({ kind:'player', base:P.y + 9 });
  list.push({ kind:'hunter', base:AI.y + 10 });
  list.sort(function(x1, x2){ return x1.base - x2.base; });

  for(var k = 0; k < list.length; k++){
    var e = list[k];
    if(e.kind === 'prop') drawProp(ctx, e);
    else if(e.kind === 'item') drawItem(ctx, e.ref);
    else if(e.kind === 'player') drawPlayer(ctx);
    else if(e.kind === 'hunter') drawHunter(ctx);
    else drawFurn(ctx, e);
  }

  drawBeam(ctx);
  drawPuzzles(ctx);
  ctx.restore();

  drawDarkness(ctx);
  drawWarm(ctx, cx, cy);
  drawFigure(ctx, cx, cy);
  drawVignette(ctx);
  drawGrade(ctx);
  drawGateProgress(ctx);
}

function drawItem(ctx, it){
  var bob = Math.sin(G.elapsed * 2 + it.ph) * 1.4;
  drawShadow(ctx, it.x, it.y + 6, 11, 4.2, 0.4);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var pulse = 0.5 + Math.sin(G.elapsed * 2.4 + it.ph) * 0.3;
  var col = it.t === 'keycard' ? '120,200,235'
    : it.t === 'key' ? '242,200,90'
    : it.t === 'battery' ? '120,235,170' : '238,238,232';
  var g = ctx.createRadialGradient(it.x, it.y, 1, it.x, it.y, 28);
  g.addColorStop(0, 'rgba(' + col + ',' + (0.2 * pulse) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(it.x, it.y, 28, 0, 6.3); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(it.x, it.y - 4 + bob);
  if(it.t === 'keycard'){
    ctx.rotate(-0.22);
    var cg = ctx.createLinearGradient(-9, -6, 9, 6);
    cg.addColorStop(0, '#BFE7F5'); cg.addColorStop(0.55, '#7EC3DF'); cg.addColorStop(1, '#3E7E97');
    ctx.fillStyle = cg;
    roundRectPath(ctx, -9, -6, 18, 12, 2); ctx.fill();
    ctx.fillStyle = 'rgba(12,26,34,.8)'; ctx.fillRect(-6.5, -4, 4, 3);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(-8, -5.5, 16, 1.2);
  }else if(it.t === 'key'){
    var kg = ctx.createLinearGradient(-8, -4, 8, 4);
    kg.addColorStop(0, '#FFE6A8'); kg.addColorStop(0.5, '#E2B44E'); kg.addColorStop(1, '#8A6420');
    ctx.strokeStyle = kg; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-5, 0, 4, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(6, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(8, 3.4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(-6.4, -1.6, 1, 0, 6.3); ctx.fill();
  }else if(it.t === 'battery'){
    var bg = ctx.createLinearGradient(-5, 0, 5, 0);
    bg.addColorStop(0, '#9BEBC0'); bg.addColorStop(0.45, '#5FCF95'); bg.addColorStop(1, '#1E6B4A');
    ctx.fillStyle = bg;
    roundRectPath(ctx, -4.5, -7, 9, 14, 2.2); ctx.fill();
    ctx.fillStyle = '#CFE9DC'; ctx.fillRect(-4.5, -7, 9, 2.4);
    ctx.fillStyle = '#2E3A34'; ctx.fillRect(-2, -9, 4, 2.6);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(-3.4, -5, 1.6, 10);
  }else{
    ctx.rotate(0.5);
    var chg = ctx.createLinearGradient(0, -3, 0, 3);
    chg.addColorStop(0, '#FFFDF6'); chg.addColorStop(1, '#B9B6AC');
    ctx.fillStyle = chg;
    roundRectPath(ctx, -8, -3, 16, 6, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-7, -2.4, 14, 1.2);
  }
  ctx.restore();
}

function drawPlayer(ctx){
  var moving = P.moving && !G.hiding;
  var spd = P.run ? 13 : 9;
  var swing = moving ? Math.sin(G.elapsed * spd) : 0;
  var bob = moving ? Math.abs(Math.sin(G.elapsed * spd)) * 1.6 : Math.sin(G.elapsed * 1.5) * 0.5;
  var fx = Math.cos(P.face), fy = Math.sin(P.face);

  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.scale(1.2, 1.2);

  if(G.hiding){
    /* 缩成一团：抱着膝盖蹲下，从上面只看得到背和头顶 */
    drawShadow(ctx, 0, 1, 12, 5, 0.5);
    var cg = ctx.createLinearGradient(-10, -22, 10, 0);
    cg.addColorStop(0, '#4C6176'); cg.addColorStop(0.5, '#2B3B4A'); cg.addColorStop(1, '#0F161D');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(0, -9, 11.5, 12, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(150,190,225,.16)';
    ctx.beginPath(); ctx.ellipse(-3.6, -12, 3.4, 7, -0.3, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#22303C';
    ctx.beginPath(); ctx.ellipse(0, -4.6, 10.4, 4.4, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, -9, 11.5, 12, 0, 0, 6.3); ctx.stroke();
    var hg0 = ctx.createRadialGradient(-1.6, -15.4, 0.8, 0, -13.6, 6.4);
    hg0.addColorStop(0, '#39434F'); hg0.addColorStop(1, '#0E1319');
    ctx.fillStyle = hg0;
    ctx.beginPath(); ctx.arc(0, -13.6, 5.2, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(160,190,220,.14)';
    ctx.beginPath(); ctx.ellipse(-1.6, -15.6, 1.8, 1.1, -0.4, 0, 6.3); ctx.fill();
    ctx.restore();
    return;
  }

  drawShadow(ctx, 0, 1.5, 12.5, 5.2, 0.55);

  var hipY = -14 - bob;
  var shY = -33 - bob;
  var headY = shY - 7;

  /* 腿：交替迈步（颜色别太黑，不然暗场里人就只剩一个头） */
  for(var s2 = 0; s2 < 2; s2++){
    var off = (s2 ? 1 : -1) * swing * 2.6;
    var lx = s2 ? 1.2 : -6.2;
    ctx.fillStyle = s2 ? '#33404F' : '#2A3542';
    ctx.beginPath();
    ctx.moveTo(lx, hipY);
    ctx.lineTo(lx + 5, hipY);
    ctx.lineTo(lx + 5 + off * 0.5, -2 + off);
    ctx.lineTo(lx + off * 0.5, -2 + off);
    ctx.closePath(); ctx.fill();
  }
  /* 腿缝 */
  ctx.strokeStyle = 'rgba(10,14,18,.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, hipY + 1); ctx.lineTo(0, -1.6); ctx.stroke();
  /* 鞋 */
  ctx.fillStyle = '#1B222A';
  roundRectPath(ctx, -7.5 + swing * 1.8, -2.6 + swing * 0.3, 6.4, 3.4, 1.5); ctx.fill();
  roundRectPath(ctx, 1.1 - swing * 1.8, -2.6 - swing * 0.3, 6.4, 3.4, 1.5); ctx.fill();
  ctx.fillStyle = 'rgba(190,210,230,.2)';
  ctx.fillRect(-7.5 + swing * 1.8, 0.2 + swing * 0.3, 6.4, 0.9);

  /* 躯干：上宽下窄的锥形，左侧受光 */
  var bg = ctx.createLinearGradient(-10, 0, 10, 0);
  bg.addColorStop(0, '#7996B0'); bg.addColorStop(0.32, '#50697F'); bg.addColorStop(0.72, '#2E3F4D'); bg.addColorStop(1, '#1A242E');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-6.6, hipY + 0.5);
  ctx.quadraticCurveTo(-9.6, shY + 9, -8.8, shY);
  ctx.quadraticCurveTo(-4, shY - 2.6, 0, shY - 2.6);
  ctx.quadraticCurveTo(4, shY - 2.6, 8.8, shY);
  ctx.quadraticCurveTo(9.6, shY + 9, 6.6, hipY + 0.5);
  ctx.quadraticCurveTo(0, hipY + 3, -6.6, hipY + 0.5);
  ctx.closePath();
  ctx.fill();
  /* 剪影描边：人从暗背景里"抠"出来 */
  ctx.strokeStyle = 'rgba(170,202,230,.34)'; ctx.lineWidth = 1.1; ctx.stroke();
  /* 衣摆与腰带 */
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(0, hipY + 1.4, 7.2, 2.6, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(16,20,26,.55)';
  ctx.fillRect(-7, hipY - 1.6, 14, 2);
  /* 校服领口 */
  ctx.fillStyle = 'rgba(232,240,248,.62)';
  ctx.beginPath(); ctx.moveTo(-4.6, shY - 1.8); ctx.lineTo(0, shY + 4.2); ctx.lineTo(4.6, shY - 1.8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(12,16,22,.45)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, shY + 4); ctx.lineTo(0, hipY - 1); ctx.stroke();

  /* 手臂 */
  var armSw = swing * 2;
  ctx.fillStyle = '#3A4E61';
  roundRectPath(ctx, -12.6 - fx * 1.2, shY + 2.5 + armSw, 4.6, 14, 2.2); ctx.fill();
  ctx.strokeStyle = 'rgba(170,202,230,.2)'; ctx.lineWidth = 1;
  roundRectPath(ctx, -12.6 - fx * 1.2, shY + 2.5 + armSw, 4.6, 14, 2.2); ctx.stroke();
  ctx.fillStyle = '#425A70';
  roundRectPath(ctx, 8 + fx * 1.2, shY + 2.5 - armSw, 4.6, 14, 2.2); ctx.fill();
  ctx.fillStyle = '#C8A17D';
  ctx.beginPath(); ctx.arc(-10.3 - fx * 1.2, shY + 17 + armSw, 1.9, 0, 6.3); ctx.fill();

  /* 脖子 */
  ctx.fillStyle = '#96704F'; ctx.fillRect(-2.3, headY + 3.4, 4.6, 3.6);

  /* 头：球体 */
  var hg = ctx.createRadialGradient(-2.2, headY - 2.6, 1.2, 0, headY, 8.4);
  hg.addColorStop(0, '#F7DFC4'); hg.addColorStop(0.5, '#CBA17C'); hg.addColorStop(1, '#6E5138');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(0, headY, 6.2, 0, 6.3); ctx.fill();
  /* 头发：只盖住上半个头 */
  var hair = ctx.createLinearGradient(0, headY - 7, 0, headY + 2);
  hair.addColorStop(0, '#414C59'); hair.addColorStop(1, '#12171D');
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(0, headY - 0.6, 6.4, Math.PI * 1.08, Math.PI * 2.02);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#161C23';
  ctx.beginPath(); ctx.ellipse(-5.4, headY - 1.4, 1.3, 2.2, 0.2, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5.4, headY - 1.4, 1.3, 2.2, -0.2, 0, 6.3); ctx.fill();
  /* 眼睛朝向 */
  var ey = headY + fy * 1 + 1.2;
  ctx.fillStyle = 'rgba(26,19,14,.9)';
  ctx.beginPath(); ctx.ellipse(fx * 2.1 - 1.9, ey, 0.85, 1.1, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(fx * 2.1 + 1.9, ey, 0.85, 1.1, 0, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,242,216,.22)';
  ctx.beginPath(); ctx.ellipse(-2, headY - 4, 2.2, 1.3, -0.4, 0, 6.3); ctx.fill();
  /* 头与身体的轮廓光 */
  ctx.strokeStyle = 'rgba(160,198,228,.3)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, headY, 6.3, -0.6, 0.7); ctx.stroke();

  /* 手电 + 自身暖光 */
  if(P.light && P.bat > 0){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fl = ctx.createRadialGradient(0, 2, 2, 0, 2, 32);
    fl.addColorStop(0, 'rgba(255,224,172,.13)');
    fl.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.ellipse(0, 2, 32, 18, 0, 0, 6.3); ctx.fill();
    ctx.restore();
    var hx2 = 9.4 + fx * 4.8 + fy * 3, hy2 = shY + 14 - fy * 3 + fx * 1.2;
    ctx.fillStyle = '#1A222C';
    roundRectPath(ctx, hx2 - 2.4, hy2 - 2, 5.4, 4.4, 1.6); ctx.fill();
    ctx.fillStyle = '#C8A17D';
    ctx.beginPath(); ctx.arc(hx2 - 3.4 * fx, hy2 + 1.8, 1.9, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,247,216,.95)';
    ctx.beginPath(); ctx.arc(hx2 + fx * 2.6, hy2 + fy * 1.6, 2.1, 0, 6.3); ctx.fill();
  }
  ctx.restore();
}

function drawBeam(ctx){
  if(!P.light || P.bat <= 0) return;
  var layers = [[0.70, 0.9, 0.075], [0.56, 0.62, 0.11], [0.36, 0.34, 0.14]];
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
  var hx = P.x + Math.cos(P.face) * 14, hy = P.y + Math.sin(P.face) * 14;
  var hot = ctx.createRadialGradient(hx, hy, 1, hx, hy, 46 * hideA);
  hot.addColorStop(0, 'rgba(255,242,214,' + (0.16 * hideA) + ')');
  hot.addColorStop(1, 'rgba(255,230,180,0)');
  ctx.fillStyle = hot;
  ctx.beginPath(); ctx.arc(hx, hy, 46 * hideA, 0, 6.3); ctx.fill();
  ctx.restore();
}

/* ---------- 鬼老师：黑发、红裙、一手试卷一手戒尺 ---------- */
function drawGhost(ctx, k, o){
  o = o || {};
  var t = o.t || 0, ch = o.chase, sw = o.sway || 0;
  var st = (o.strike == null) ? -1 : o.strike;
  ctx.save();
  ctx.scale(k, k);

  /* 身后拖到腰下的长发 */
  var hs = Math.sin(t * 1.9) * 1.8 + (ch ? Math.sin(t * 8.5) * 1.2 : 0);
  var gb = ctx.createLinearGradient(-14, -62, 8, 0);
  gb.addColorStop(0, '#0B1016'); gb.addColorStop(0.55, '#05070B'); gb.addColorStop(1, '#010203');
  ctx.fillStyle = gb;
  ctx.beginPath();
  ctx.moveTo(-9 + hs * 0.2, -59.5);
  ctx.bezierCurveTo(-14.6 + hs * 0.5, -50, -15.4 + hs, -32, -13.8 + hs * 1.1, -14);
  ctx.quadraticCurveTo(-15 + hs * 1.4, -7, -9 + hs * 1.2, -2.5);
  ctx.quadraticCurveTo(-6, -7, -4, -4.5);
  ctx.quadraticCurveTo(-1.5, -1.5, 1, -5.5);
  ctx.quadraticCurveTo(4, -1.5, 6, -6);
  ctx.quadraticCurveTo(9.5, -2.5, 11.5 + hs * 0.9, -8);
  ctx.quadraticCurveTo(13.6 + hs * 0.7, -16, 13.2 + hs * 0.4, -32);
  ctx.bezierCurveTo(13.6, -46, 12.6, -54, 8.6 + hs * 0.2, -59.5);
  ctx.bezierCurveTo(5.6, -65.4, -5.6, -65.4, -9 + hs * 0.2, -59.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,180,.16)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-11, -56); ctx.quadraticCurveTo(-13 + hs, -34, -11 + hs, -14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, -57); ctx.quadraticCurveTo(11, -36, 9.5 + hs * 0.6, -16); ctx.stroke();

  /* 红裙（裙摆带波纹） */
  var hemY = 4 + Math.sin(t * 1.5) * 1.1 + sw * 0.25;
  var dg = ctx.createLinearGradient(-16, -42, 15, 6);
  dg.addColorStop(0, '#C02633'); dg.addColorStop(0.3, '#951723');
  dg.addColorStop(0.66, '#5E0B14'); dg.addColorStop(1, '#280308');
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.moveTo(-8.6, -40.5);
  ctx.quadraticCurveTo(-8.2, -29, -6.3, -22.5);
  ctx.quadraticCurveTo(-11.5 - sw * 0.3, -12, -16 + sw * 0.45, hemY - 3);
  ctx.quadraticCurveTo(-12, hemY + 1.4, -8.5, hemY - 2);
  ctx.quadraticCurveTo(-5.5, hemY + 1.8, -2.5, hemY - 2.6);
  ctx.quadraticCurveTo(0.5, hemY + 1.5, 3.5, hemY - 2.2);
  ctx.quadraticCurveTo(6.5, hemY + 1.3, 9.5, hemY - 2.5);
  ctx.quadraticCurveTo(13, hemY + 0.9, 16 + sw * 0.45, hemY - 3.6);
  ctx.quadraticCurveTo(11.5 + sw * 0.3, -12, 6.3, -22.5);
  ctx.quadraticCurveTo(8.2, -29, 8.6, -40.5);
  ctx.quadraticCurveTo(0, -44, -8.6, -40.5);
  ctx.closePath(); ctx.fill();

  /* 裙褶 + 受光 */
  ctx.strokeStyle = 'rgba(255,150,140,.14)'; ctx.lineWidth = 0.9;
  var folds = [-9, -3.5, 2, 8];
  for(var fi = 0; fi < folds.length; fi++){
    var fx0 = folds[fi];
    ctx.beginPath();
    ctx.moveTo(fx0 * 0.55, -22.6);
    ctx.quadraticCurveTo(fx0 * 1.05 + sw * 0.25, -8, fx0 * 1.55 + sw * 0.45, hemY - 3.2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,205,195,.20)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-8.4, -40); ctx.quadraticCurveTo(-7.7, -29, -6.1, -22.6); ctx.stroke();
  /* 领口 */
  ctx.fillStyle = 'rgba(12,7,9,.9)';
  ctx.beginPath(); ctx.moveTo(-3.5, -40.6); ctx.lineTo(0, -35); ctx.lineTo(3.5, -40.6); ctx.closePath(); ctx.fill();

  /* 细长手臂 */
  function limb(sx, sy, ex, ey, hx, hy, wdt){
    ctx.strokeStyle = '#B6BAB7'; ctx.lineCap = 'round'; ctx.lineWidth = wdt || 3.1;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx, sy - 0.7); ctx.quadraticCurveTo(ex, ey - 0.8, hx, hy - 0.5); ctx.stroke();
  }
  /* 左臂：抱着一沓卷子 */
  limb(-7.8, -38, -13.8, -32.5, -13.2, -26.4);
  /* 右臂：执戒尺（strike 控制抬起/落下） */
  var armS = (st < 0) ? 0.16 : st;
  var elbowX = 12.6 + armS * 1.8, elbowY = -32 + armS * 5.5;
  var handX = 13.6 + armS * 2.4, handY = -25.6 + armS * 9.4;
  limb(7.8, -38, elbowX, elbowY, handX, handY);

  /* 试卷（三张，错位，红笔批注） */
  ctx.save();
  ctx.translate(-13.2, -27.4);
  ctx.rotate(-0.22 + sw * 0.02);
  for(var pi = 2; pi >= 0; pi--){
    ctx.save();
    ctx.translate(pi * 0.9 - 1.6, -pi * 1.4);
    ctx.rotate(pi * 0.055);
    ctx.fillStyle = pi === 0 ? '#F2EEE2' : (pi === 1 ? '#DCD7C9' : '#C9C4B5');
    ctx.fillRect(-6.4, -7.6, 12.8, 17);
    ctx.strokeStyle = 'rgba(60,55,45,.28)'; ctx.lineWidth = 0.5; ctx.strokeRect(-6.4, -7.6, 12.8, 17);
    if(pi === 0){
      ctx.strokeStyle = 'rgba(70,70,80,.5)'; ctx.lineWidth = 0.55;
      for(var li = 0; li < 4; li++){
        ctx.beginPath(); ctx.moveTo(-4.4, -4.6 + li * 3.1); ctx.lineTo(4.2, -4.6 + li * 3.1); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(186,32,28,.95)'; ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(-4.6, -3.2); ctx.lineTo(-1.4, -0.4); ctx.moveTo(-1.4, -3.2); ctx.lineTo(-4.6, -0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1.2, 3.2); ctx.lineTo(4.4, 6); ctx.moveTo(4.4, 3.2); ctx.lineTo(1.2, 6); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  /* 抱卷子的手压在卷子前面 */
  ctx.fillStyle = '#CFD2CE';
  ctx.beginPath(); ctx.ellipse(-13.4, -26.2, 2.7, 3.2, 0.26, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(90,95,95,.6)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-15.4, -25.2); ctx.lineTo(-11.6, -27.2); ctx.stroke();

  /* 戒尺 */
  var a = (st < 0) ? -1.05 : (-2.3 + 2.85 * st);
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(a);
  if(o.smear){
    for(var s2 = 1; s2 <= 2; s2++){
      ctx.save();
      ctx.rotate(-0.1 * s2);
      ctx.strokeStyle = 'rgba(255,226,180,' + (0.13 / s2) + ')';
      ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(20, s2 * 1.2); ctx.stroke();
      ctx.restore();
    }
  }
  var rg = ctx.createLinearGradient(0, -1.6, 0, 1.6);
  rg.addColorStop(0, '#6B4A28'); rg.addColorStop(0.5, '#3B2614'); rg.addColorStop(1, '#1B1108');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(0, -1.5); ctx.lineTo(24, -2.1); ctx.quadraticCurveTo(26.4, 0, 24, 2.1); ctx.lineTo(0, 1.5); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,150,.24)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(0, -1.2); ctx.lineTo(24.4, -1.7); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,14,8,.6)'; ctx.lineWidth = 0.6;
  for(var mi = 1; mi <= 4; mi++){
    var mx = 5 + mi * 4.4;
    ctx.beginPath(); ctx.moveTo(mx, -1.9); ctx.lineTo(mx, -0.3); ctx.stroke();
  }
  ctx.restore();
  /* 执尺的手 */
  ctx.fillStyle = '#CDD1CD';
  ctx.beginPath(); ctx.ellipse(handX, handY, 2.8, 3.3, -0.3, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(70,74,74,.55)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(handX - 1.2, handY - 2.6); ctx.lineTo(handX + 1.6, handY - 2.2); ctx.stroke();

  /* 脖子（细、发青） + 领口 */
  var ng = ctx.createLinearGradient(-2, -48, 2, -42);
  ng.addColorStop(0, '#A7ACA8'); ng.addColorStop(1, '#5E6462');
  ctx.fillStyle = ng;
  ctx.fillRect(-1.5, -47.8, 3, 6.4);
  ctx.fillStyle = 'rgba(24,14,16,.92)';
  ctx.beginPath();
  ctx.moveTo(-4.6, -41.2); ctx.lineTo(-1.6, -41.6); ctx.lineTo(0, -38.2);
  ctx.lineTo(1.6, -41.6); ctx.lineTo(4.6, -41.2); ctx.lineTo(0, -44.6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(240,228,220,.28)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-4.4, -41.4); ctx.lineTo(0, -44.2); ctx.lineTo(4.4, -41.4); ctx.stroke();
  var hy2 = -55.6;
  var fgr = ctx.createRadialGradient(-2.6, hy2 - 3.2, 1.5, 0, hy2, 12);
  fgr.addColorStop(0, '#F4F1E8'); fgr.addColorStop(0.5, '#CFD0C9');
  fgr.addColorStop(0.85, '#8B8F8E'); fgr.addColorStop(1, '#4E5454');
  ctx.fillStyle = fgr;
  ctx.beginPath(); ctx.ellipse(0, hy2, 8.4, 9.8, 0, 0, 6.3); ctx.fill();
  /* 下颌与颧骨的阴影，脸不至于一块白 */
  var sg = ctx.createRadialGradient(-2.4, hy2 + 3.4, 1.5, 0, hy2 + 2.4, 9.4);
  sg.addColorStop(0, 'rgba(255,255,255,.10)');
  sg.addColorStop(0.55, 'rgba(40,54,64,0)');
  sg.addColorStop(1, 'rgba(24,36,44,.55)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(0, hy2, 8.4, 9.8, 0, 0, 6.3); ctx.fill();
  /* 头发压下来的那一片 */
  var hg2 = ctx.createLinearGradient(0, hy2 - 9.4, 0, hy2 - 1.6);
  hg2.addColorStop(0, 'rgba(2,3,5,.96)'); hg2.addColorStop(1, 'rgba(2,3,5,0)');
  ctx.fillStyle = hg2;
  ctx.beginPath(); ctx.ellipse(0, hy2 - 3.2, 8.2, 6.4, 0, 0, 6.3); ctx.fill();
  /* 鼻梁一线 + 法令纹 */
  ctx.strokeStyle = 'rgba(60,72,80,.35)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-0.4, hy2 - 1.2); ctx.lineTo(-0.2, hy2 + 2.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4.2, hy2 + 2.6); ctx.quadraticCurveTo(-3.4, hy2 + 4.6, -4.6, hy2 + 5.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4.2, hy2 + 2.6); ctx.quadraticCurveTo(3.4, hy2 + 4.6, 4.6, hy2 + 5.6); ctx.stroke();

  /* 眼窝：两个斜开的黑洞 */
  function socket(ax, ay, dir){
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(0.16 * dir);
    ctx.fillStyle = 'rgba(3,4,6,.96)';
    ctx.beginPath();
    ctx.moveTo(-2.7, 0.2);
    ctx.quadraticCurveTo(-0.6, -2.2, 2.5, -0.5);
    ctx.quadraticCurveTo(0.6, 2.3, -2.7, 0.2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(150,36,26,.42)'; ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.restore();
  }
  socket(-3.4, hy2 - 0.7, -1);
  socket(3.4, hy2 - 0.7, 1);
  ctx.fillStyle = ch ? 'rgba(255,52,36,.92)' : 'rgba(196,44,32,.75)';
  ctx.beginPath(); ctx.arc(-3.1, hy2 - 0.4, 0.95, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(3.1, hy2 - 0.4, 0.95, 0, 6.3); ctx.fill();
  /* 眼下青黑 */
  ctx.fillStyle = 'rgba(40,58,70,.30)';
  ctx.beginPath(); ctx.ellipse(-3.4, hy2 + 2.2, 2.6, 1.3, 0.2, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3.4, hy2 + 2.2, 2.6, 1.3, -0.2, 0, 6.3); ctx.fill();

  /* 咧到耳根的嘴：黑口 + 锯齿牙 */
  var my = hy2 + 4.6;
  var mg = ctx.createLinearGradient(0, my - 1, 0, my + 5);
  mg.addColorStop(0, '#180708'); mg.addColorStop(1, '#020203');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(-8.8, my - 2.6);
  ctx.quadraticCurveTo(0, my + 7.2, 8.8, my - 3.1);
  ctx.quadraticCurveTo(0, my + 1.2, -8.8, my - 2.6);
  ctx.closePath(); ctx.fill();
  /* 裂口两端的黑线，撕到颊上 */
  ctx.strokeStyle = 'rgba(4,4,6,.85)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-8.6, my - 2.4); ctx.lineTo(-8.2, my - 4.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8.6, my - 2.9); ctx.lineTo(8.1, my - 5.1); ctx.stroke();
  ctx.fillStyle = '#E4E7DC';
  for(var ti = 0; ti < 7; ti++){
    var tx = -6.2 + ti * 2.05;
    ctx.beginPath();
    ctx.moveTo(tx, my - 0.9);
    ctx.lineTo(tx + 1.55, my - 0.6);
    ctx.lineTo(tx + 0.65, my + 2.4 + Math.abs(ti - 3) * 0.32);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(210,214,200,.85)';
  ctx.beginPath();
  ctx.moveTo(-3.4, my + 4.2); ctx.lineTo(-1.6, my + 3.2); ctx.lineTo(0, my + 4.6);
  ctx.lineTo(1.6, my + 3.2); ctx.lineTo(3.4, my + 4.2);
  ctx.quadraticCurveTo(0, my + 5.6, -3.4, my + 4.2);
  ctx.closePath(); ctx.fill();

  /* 额上的青筋 */
  ctx.strokeStyle = 'rgba(84,104,116,.42)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(-3.6, hy2 - 6.2); ctx.quadraticCurveTo(-4.4, hy2 - 3.4, -3.2, hy2 - 1.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.4, hy2 - 6.6); ctx.quadraticCurveTo(4.6, hy2 - 3.8, 3.4, hy2 - 1.2); ctx.stroke();

  /* 前额垂下来的发丝 */
  var strand = 'rgba(3,4,6,.96)';
  ctx.strokeStyle = strand;
  var strands = [[-6.4, 1.9, 0.0], [-3.2, 1.4, 1.2], [0.6, 1.7, 2.4], [4.0, 1.3, 3.6], [6.6, 1.9, 4.8]];
  for(var si = 0; si < strands.length; si++){
    var sx0 = strands[si][0], wdx = strands[si][1], php = strands[si][2];
    var swy = Math.sin(t * 2.0 + php) * (1.1 + wdx * 0.4);
    ctx.lineWidth = wdx;
    ctx.beginPath();
    ctx.moveTo(sx0 * 1.02, -62.6);
    ctx.bezierCurveTo(sx0 * 1.05 + swy * 0.6, -60.5, sx0 * 0.88 - swy, -57, sx0 * 0.96 - swy * 0.6, -51.4 - (si % 3) * 1.8);
    ctx.stroke();
  }
  /* 头顶压着的黑发 */
  ctx.fillStyle = '#05070A';
  ctx.beginPath();
  ctx.moveTo(-8.8, hy2 + 1.2);
  ctx.bezierCurveTo(-9.6, -62, -5.4, -66.5, 0, -66.5);
  ctx.bezierCurveTo(5.4, -66.5, 9.6, -62, 8.8, hy2 + 1.2);
  ctx.quadraticCurveTo(4.6, hy2 - 4.2, 0, hy2 - 4.6);
  ctx.quadraticCurveTo(-4.6, hy2 - 4.2, -8.8, hy2 + 1.2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,180,.20)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-3.4, -64.2); ctx.quadraticCurveTo(0, -65.4, 3.6, -64); ctx.stroke();

  ctx.restore();
}

function drawHunter(ctx){
  var chase = AI.state === 'chase';
  var t = G.elapsed * (chase ? 7 : 2.6);
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);

  ctx.save();
  ctx.translate(AI.x, AI.y + Math.sin(t * 0.8) * 1.4);
  drawShadow(ctx, 0, 6.5, 17, 6.8, chase ? 0.6 : 0.44);
  drawGhost(ctx, 1.05, {t:t, chase:chase, sway:Math.sin(t) * (chase ? 2.6 : 1.2)});
  ctx.restore();

  if(d < 520){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var rg = ctx.createRadialGradient(AI.x, AI.y - 16, 4, AI.x, AI.y - 16, 58);
    rg.addColorStop(0, 'rgba(190,36,32,' + (chase ? 0.22 : 0.12) + ')');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(AI.x, AI.y - 16, 58, 0, 6.3); ctx.fill();
    ctx.restore();
  }
  drawScare(ctx);
}

/* ---------- 贴脸惊吓：全屏 2D billboard ----------
   ｜  0→0.12s  推近（1.55→1.0）+ 视野收到 40°
   ｜  0.12→0.30s 定格抖动 ±3px、scale 1.0→1.06、RGB 色差 2px、四倍暗角
   ｜  0.30→0.36s 闪黑两帧
   ｜  0.36→0.45s 抽回、留残影
   素材是深底的鬼脸，用 screen 混合画上去，黑色的底自然就消失了，
   不用抠图也不会看到一块"照片"。 */
/* 贴脸惊吓：用户明确说太吓人、不要跳脸，这里关掉。想恢复改成 true。 */
var JUMPSCARE = false;
var SCARE = { t:-1, len:0.45, cool:0, img:null, red:null, cyan:null, tried:false };

function loadScareFace(){
  if(SCARE.tried) return;
  SCARE.tried = true;
  var im = new Image();
  im.onload = function(){
    SCARE.img = im;
    /* 色差用的两张染色副本：一次做完，触发时不用现生成 */
    function tint(col){
      var c = document.createElement('canvas');
      c.width = 1024; c.height = 1024;
      var g = c.getContext('2d');
      g.drawImage(im, 0, 0, 1024, 1024);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = col; g.fillRect(0, 0, 1024, 1024);
      return c;
    }
    SCARE.red = tint('#ff4038');
    SCARE.cyan = tint('#38e0ff');
  };
  im.src = 'art/scare_face.webp';
}

function startScare(){
  if(SCARE.t >= 0) return;
  SCARE.t = 0; SCARE.cool = 40;
  SND.stinger(); SND.growl();
}

function drawScare(ctx){
  var t = SCARE.t;
  if(t < 0 || !SCARE.img) return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'screen';

  var sc = 1, alpha = 1, sh = 0, ab = 0;
  if(t < 0.12){                          /* 推近：脸从小往画面上撞 */
    sc = 0.88 + 0.12 * (t / 0.12);
  }else if(t < 0.30){                    /* 定格、抖动、胀、色差 */
    var p2 = (t - 0.12) / 0.18;
    sc = 1.0 + 0.06 * p2;
    sh = 3; ab = 2;
  }else if(t < 0.36){                    /* 闪黑两帧 */
    ctx.restore();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, vw, vh);
    return;
  }else{                                 /* 抽回，留残影 */
    var p3 = (t - 0.36) / 0.09;
    sc = 1.06 - 0.22 * p3;
    alpha = 1 - p3;
    ab = 2 * (1 - p3);
  }

  /* 先把世界压黑：手机横屏是 2.16:1，一张方脸铺满是看不全的，
     压黑之后脸在中间、四周是黑，才是"她挡住了所有光" */
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.90 * alpha;
  ctx.fillStyle = '#050406';
  ctx.fillRect(0, 0, vw, vh);

  ctx.globalCompositeOperation = 'screen';
  /* 脸按高度取基准（宽屏上略过一点，正好裁掉头顶和下巴，只剩眼睛和嘴） */
  var S = Math.max(vw * 0.80, vh * 1.18) * sc;
  var x = (vw - S) / 2 + (sh ? (Math.random() - 0.5) * 2 * sh : 0);
  var y = (vh - S) / 2 + (sh ? (Math.random() - 0.5) * 2 * sh : 0);

  if(ab > 0 && SCARE.red && SCARE.cyan){
    ctx.globalAlpha = 0.55 * alpha;
    ctx.drawImage(SCARE.red, x - ab, y, S, S);
    ctx.drawImage(SCARE.cyan, x + ab, y, S, S);
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(SCARE.img, x, y, S, S);

  /* 四倍暗角：只留中间那张脸 */
  ctx.globalCompositeOperation = 'source-over';
  var vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.16,
                                    vw / 2, vh / 2, Math.max(vw, vh) * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  vg.addColorStop(1, 'rgba(0,0,0,0.95)');
  ctx.globalAlpha = Math.min(1, alpha + 0.15);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
}

/* ---------- 处决：第一人称，她按住你，戒尺一下一下落下来 ---------- */
function startExec(){
  if(G.state === 'exec' || G.state === 'lose') return;
  G.state = 'exec';
  G.exec = {t:0, strikes:0, next:1.45, shake:0, marks:[], said:false, flash:0};
  G.hiding = false;
  P.moving = false;
  SND.stinger();
  SND.growl();
  /* 贴脸已经关掉（JUMPSCARE=false），处决直接从戒尺那一段开始 */
  if(JUMPSCARE){ SCARE.t = 0; SCARE.cool = 40; }
  try{ showOverlay(null); }catch(e){}        /* 被抓的一瞬间，答题面板也要收掉 */
  try{ el.hud.hidden = true; }catch(e){}
  try{ el.touch.hidden = true; }catch(e){}
  try{ el.toast.classList.remove('show'); el.toast.textContent = ''; }catch(e){}
  setTimeout(function(){
    if(G.state === 'exec'){
      SND.voice();
      G.exec.said = true;
    }
  }, 900);
}

function updateExec(dt){
  var x = G.exec;
  if(!x) return;
  x.t += dt;
  if(x.t > x.next && x.strikes < 8){
    x.strikes++;
    x.next += 0.42;
    x.shake = 1;
    x.flash = 1;
    SND.whip(0.55 + 0.05 * x.strikes);
    var ang = Math.random() * 6.28, rad = 60 + Math.random() * 150;
    x.marks.push({x:Math.cos(ang) * rad, y:Math.sin(ang) * rad * 0.6 - 40, r:(Math.random() - 0.5) * 0.9, a:0});
  }
  for(var i = 0; i < x.marks.length; i++) x.marks[i].a = Math.min(1, x.marks[i].a + dt * 5);
  x.shake = Math.max(0, x.shake - dt * 3.4);
  x.flash = Math.max(0, x.flash - dt * 3.6);
  if(x.t > 5.9) finishExec();
}

function finishExec(){
  if(G.state !== 'exec') return;
  loseGame(true);
}

function drawExec(ctx){
  var w = vw, h = vh, x = G.exec, t = x.t;
  var shk = x.shake * 7;
  var shx = Math.sin(t * 93) * shk, shy = Math.cos(t * 77) * shk;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  /* 贴着你的呼吸：画面跟着她的喘气一涨一缩 */
  var br = 1 + Math.sin(t * 1.9) * 0.006 + Math.sin(t * 0.7) * 0.004;
  ctx.scale(br, br);
  ctx.translate(-w * 0.5 + shx, -h * 0.5 + shy);

  /* 教室，从地板上看过去 */
  var bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#05080C'); bg.addColorStop(0.45, '#0A1017'); bg.addColorStop(1, '#04070A');
  ctx.fillStyle = bg;
  ctx.fillRect(-40, -40, w + 80, h + 80);

  /* 黑板 */
  var bx = w * 0.16, by = h * 0.08, bw = w * 0.68, bh = h * 0.19;
  ctx.fillStyle = '#0C1714'; roundRectPath(ctx, bx, by, bw, bh, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(150,180,160,.16)'; ctx.lineWidth = 1.5;
  roundRectPath(ctx, bx, by, bw, bh, 4); ctx.stroke();
  ctx.strokeStyle = 'rgba(210,225,215,.20)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.10, by + bh * 0.30); ctx.lineTo(bx + bw * 0.46, by + bh * 0.33);
  ctx.moveTo(bx + bw * 0.10, by + bh * 0.52); ctx.lineTo(bx + bw * 0.34, by + bh * 0.55);
  ctx.moveTo(bx + bw * 0.62, by + bh * 0.58); ctx.lineTo(bx + bw * 0.90, by + bh * 0.56);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,60,50,.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx + bw * 0.78, by + bh * 0.30, 9, 0, 6.3); ctx.stroke();

  /* 墙裙 + 地板透视 */
  ctx.strokeStyle = 'rgba(120,150,175,.20)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, h * 0.40); ctx.lineTo(w, h * 0.40); ctx.stroke();
  var vpx = w * 0.5, vpy = h * 0.40;
  ctx.strokeStyle = 'rgba(120,150,175,.16)';
  for(var i = -6; i <= 6; i++){
    ctx.beginPath();
    ctx.moveTo(vpx + i * w * 0.02, vpy);
    ctx.lineTo(vpx + i * w * 0.30, h);
    ctx.stroke();
  }
  for(var r = 1; r <= 6; r++){
    var yy = vpy + (h - vpy) * Math.pow(r / 6, 1.8);
    ctx.strokeStyle = 'rgba(120,150,175,' + (0.05 + r * 0.02) + ')';
    ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
  }

  /* 远处课桌剪影 */
  ctx.fillStyle = 'rgba(6,9,13,.86)';
  for(var d = 0; d < 3; d++){
    var dx = w * (0.10 + d * 0.33), dy = h * (0.34 + d * 0.03), dw = w * 0.17, dh = h * 0.055;
    ctx.fillRect(dx, dy, dw, dh);
    ctx.fillRect(dx + dw * 0.06, dy + dh, dw * 0.06, h * 0.10);
    ctx.fillRect(dx + dw * 0.86, dy + dh, dw * 0.06, h * 0.10);
  }

  /* 她是主角：从走廊那头扑到镜头前 */
  var ap = clamp((t - 0.1) / 1.1, 0, 1);
  var ez = 1 - Math.pow(1 - ap, 3);
  /* 舞台高度不同，人也要跟着缩：横屏时不然她的脸会糊满整块屏幕 */
  var kScale = Math.max(0.46, Math.min(1.0, h / 780));
  var k = (2.55 + 4.35 * ez + (x.strikes >= 4 ? 0.55 : 0)) * kScale;
  var feetY = h * (0.86 - 0.05 * ez) + Math.sin(t * 2.1) * 3;
  /* 每一鞭的摆动 */
  var since = t - (x.next - 0.42);
  var ph = clamp(since / 0.42, 0, 1);
  var strike = ph < 0.22 ? -0.18 + ph / 0.22 * 0.18 : (ph < 0.34 ? 0 : (ph < 0.52 ? (ph - 0.34) / 0.18 : 1 - (ph - 0.52) / 0.34 * 0.4));
  if(x.strikes === 0) strike = 0.1;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.ellipse(w * 0.5, feetY + 2, 26 * k / 2.6, 7 * k / 2.6, 0, 0, 6.3); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(w * 0.5 + Math.sin(t * 1.7) * 6 - shx * 1.6, feetY);
  drawGhost(ctx, k, {t:t * 1.6, chase:true, sway:Math.sin(t * 4) * 2, strike:strike, smear:ph > 0.34 && ph < 0.62});
  ctx.restore();

  /* 第一人称：你自己的两只手撑着桌面 */
  var dkg = ctx.createLinearGradient(0, h * 0.80, 0, h);
  dkg.addColorStop(0, '#5C4B3D'); dkg.addColorStop(0.35, '#46372C'); dkg.addColorStop(1, '#241A14');
  ctx.fillStyle = dkg;
  roundRectPath(ctx, -20, h * 0.80, w + 40, h * 0.24, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(214,190,160,.22)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-20, h * 0.803); ctx.lineTo(w + 20, h * 0.803); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
  for(var gi3 = 1; gi3 < 7; gi3++){
    var gy3 = h * 0.80 + (h * 0.22) * (gi3 / 7);
    ctx.beginPath();
    ctx.moveTo(-20, gy3);
    ctx.bezierCurveTo(w * 0.3, gy3 - 3, w * 0.7, gy3 + 3, w + 20, gy3);
    ctx.stroke();
  }
  ctx.save();
  function hand(hx, dir){
    var top = h * 0.855;
    /* 手背 */
    var hg = ctx.createLinearGradient(hx, top, hx, h);
    hg.addColorStop(0, '#EBD8C6'); hg.addColorStop(0.45, '#CDB7A4'); hg.addColorStop(1, '#7E6A5C');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(hx - 0.085 * w, top + h * 0.045);
    ctx.quadraticCurveTo(hx - 0.075 * w, top - h * 0.004, hx - 0.03 * w * dir, top);
    ctx.quadraticCurveTo(hx + 0.05 * w * dir, top + h * 0.012, hx + 0.082 * w, top + h * 0.055);
    ctx.lineTo(hx + 0.075 * w, h + 10);
    ctx.lineTo(hx - 0.085 * w, h + 10);
    ctx.closePath(); ctx.fill();
    /* 指缝：三道暗线把手指分开，不再是几只小虫 */
    ctx.strokeStyle = 'rgba(96,72,58,.45)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for(var f = 0; f < 3; f++){
      var fx0 = hx - 0.045 * w + f * 0.032 * w;
      ctx.beginPath();
      ctx.moveTo(fx0, top + h * 0.004);
      ctx.quadraticCurveTo(fx0 + 4 * dir, top + h * 0.030, fx0 - 2 * dir, top + h * 0.062);
      ctx.stroke();
    }
    /* 指节与指甲的亮点 */
    ctx.fillStyle = 'rgba(255,246,238,.30)';
    ctx.beginPath(); ctx.ellipse(hx - 0.005 * w * dir, top + h * 0.028, 0.06 * w, 0.012 * h, -0.06, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(60,42,34,.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx - 0.07 * w, top + h * 0.06); ctx.quadraticCurveTo(hx, top + h * 0.075, hx + 0.07 * w, top + h * 0.058); ctx.stroke();
  }
  hand(w * 0.19, 1);
  hand(w * 0.81, -1);
  ctx.restore();

  /* 那张卷子：白纸一角被推到镜头边 */
  ctx.save();
  ctx.translate(w * 0.20, h * 0.90); ctx.rotate(-0.12);
  ctx.fillStyle = 'rgba(238,234,222,.92)';
  ctx.fillRect(0, 0, w * 0.30, h * 0.13);
  ctx.strokeStyle = 'rgba(80,75,65,.4)'; ctx.lineWidth = 1;
  for(var ql = 0; ql < 4; ql++){
    ctx.beginPath(); ctx.moveTo(10, 12 + ql * 12); ctx.lineTo(w * 0.30 - 14, 12 + ql * 12); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,30,26,.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.02); ctx.lineTo(w * 0.24, h * 0.09);
  ctx.moveTo(w * 0.24, h * 0.02); ctx.lineTo(w * 0.16, h * 0.09); ctx.stroke();
  ctx.restore();

  /* 打击的白色裂痕 + 红闪 */
  if(x.flash > 0.02){
    ctx.globalCompositeOperation = 'lighter';
    var fg = ctx.createRadialGradient(w * 0.5, h * 0.52, 10, w * 0.5, h * 0.52, w * 0.9);
    fg.addColorStop(0, 'rgba(255,235,215,' + (0.16 * x.flash) + ')');
    fg.addColorStop(0.5, 'rgba(210,40,30,' + (0.14 * x.flash) + ')');
    fg.addColorStop(1, 'rgba(90,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w, h);
    /* 戒尺扫过的白痕 */
    ctx.strokeStyle = 'rgba(255,246,232,' + (0.22 * x.flash) + ')';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    var sxx = w * (0.16 + 0.12 * Math.sin(t * 7)), syy = h * (0.30 + 0.06 * Math.cos(t * 5));
    ctx.beginPath(); ctx.moveTo(sxx, syy); ctx.lineTo(sxx + w * 0.40, syy + h * 0.20); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,225,' + (0.10 * x.flash) + ')';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(sxx - 6, syy - 4); ctx.lineTo(sxx + w * 0.58, syy + h * 0.28); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  /* 记下的红叉：像批卷子 */
  for(var mi = 0; mi < x.marks.length; mi++){
    var m = x.marks[mi];
    ctx.save();
    ctx.translate(w * 0.5 + m.x * (w / 420), h * 0.52 + m.y * (h / 900));
    ctx.rotate(m.r);
    ctx.globalAlpha = 0.30 + 0.45 * m.a;
    ctx.strokeStyle = 'rgba(198,32,28,.92)';
    ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(11, 11); ctx.moveTo(11, -11); ctx.lineTo(-11, 11); ctx.stroke();
    ctx.restore();
  }

  /* 扑面而来的粉笔灰 */
  ctx.fillStyle = 'rgba(226,232,236,.05)';
  for(var gi2 = 0; gi2 < 26; gi2++){
    var gx = (Math.sin(gi2 * 37.7 + t * 1.4) * 0.5 + 0.5) * w;
    var gy = ((gi2 * 61.3 + t * 40) % (h + 40)) - 20;
    ctx.beginPath(); ctx.arc(gx, gy, 1 + (gi2 % 3), 0, 6.3); ctx.fill();
  }

  /* 那句台词 */
  if(x.said || t > 1.0){
    var said = clamp((t - 1.0) / 0.25, 0, 1);
    var jit = x.shake * 6;
    ctx.save();
    ctx.globalAlpha = said * (0.86 + 0.14 * Math.sin(t * 22));
    ctx.textAlign = 'center';
    var fs = Math.round(Math.min(w * 0.108, h * 0.108, 42));
    ctx.font = '900 ' + fs + 'px -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif';
    var ty = h * (h < 560 ? 0.60 : 0.665);
    var l1 = '做不完试卷，', l2 = '不准回家！';
    ctx.fillStyle = 'rgba(110,8,8,.6)';
    ctx.fillText(l1, w * 0.5 + 3 + jit * 0.4, ty + 3);
    ctx.fillText(l2, w * 0.5 + 3 + jit * 0.4, ty + fs * 1.12);
    ctx.fillStyle = '#F6EAE1';
    ctx.shadowColor = 'rgba(190,24,20,.65)'; ctx.shadowBlur = 12;
    ctx.fillText(l1, w * 0.5 + (Math.random() - 0.5) * jit, ty);
    ctx.fillText(l2, w * 0.5 + (Math.random() - 0.5) * jit, ty + fs * 1.12);
    ctx.shadowBlur = 0;
    ctx.font = '700 11.5px -apple-system,"PingFang SC",sans-serif';
    ctx.fillStyle = 'rgba(238,196,186,.62)';
    ctx.fillText('——是你班主任的声音，但比人低了两个八度', w * 0.5, ty + fs * 1.12 + 28);
    ctx.restore();
  }

  /* 边缘压黑 + 红晕 */
  var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.16, w * 0.5, h * 0.5, h * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,3,5,.94)');
  ctx.fillStyle = vg;
  ctx.fillRect(-40, -40, w + 80, h + 80);
  if(x.shake > 0.05){
    ctx.fillStyle = 'rgba(150,12,10,' + (0.10 * x.shake) + ')';
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }
  ctx.restore();

  /* 最后 0.6 秒她的脸从正中胀满画面，然后一刀黑掉 */
  if(SCARE.img && t > 4.9){
    var zk = clamp((t - 4.9) / 0.7, 0, 1);
    var S2 = Math.max(w, h) * (0.34 + 3.4 * zk * zk);
    ctx.save();
    /* 先把底下那间教室压进黑里，再用 screen 把脸叠上去：
       这张图的底是纯黑，滤色之后黑边自动消失，额发边缘还留着锯齿的糙劲 */
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(2,3,4,' + (0.92 * zk) + ')';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(SCARE.img, w * 0.5 - S2 / 2, h * 0.5 - S2 / 2, S2, S2);
    ctx.restore();
  }

  /* 结尾压暗，交给结算面板 */
  if(t > 5.4){
    ctx.fillStyle = 'rgba(0,0,0,' + clamp((t - 5.4) / 0.5, 0, 0.92) + ')';
    ctx.fillRect(0, 0, w, h);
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
  lx.fillStyle = 'rgba(3,6,10,0.90)';
  lx.fillRect(0, 0, vw, vh);
  lx.globalCompositeOperation = 'destination-out';

  /* 走过的记忆：暗，但不是全黑 */
  lx.globalAlpha = 0.80;
  lx.drawImage(exploredCv, -cam.x, -cam.y);
  lx.globalAlpha = 1;

  /* 手电：近身一小圈 + 朝向前方的一束 */
  var lit = P.light && P.bat > 0;
  var px = P.x - cam.x, py = P.y - cam.y;

  /* 眼睛适应：身周永远留一圈能看清的余地，不然伪 3D 全被黑吃掉 */
  var amb = lx.createRadialGradient(px, py, 12, px, py, 196);
  amb.addColorStop(0, 'rgba(0,0,0,.52)');
  amb.addColorStop(0.55, 'rgba(0,0,0,.32)');
  amb.addColorStop(1, 'rgba(0,0,0,0)');
  lx.fillStyle = amb;
  lx.beginPath(); lx.arc(px, py, 196, 0, 6.3); lx.fill();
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
    var gg = lx.createRadialGradient(lxp, lyp, 2, lxp, lyp, 132);
    gg.addColorStop(0, 'rgba(0,0,0,' + clamp(flick, 0, 1) * 0.9 + ')');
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
  var g = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.22, vw / 2, vh / 2, Math.max(vw, vh) * 0.70);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.76)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  /* 一层极淡的灰绿雾膜，把画面压成老录像带的颜色 */
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(96,105,86,.04)';
  ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
  /* 熄灯之后你呼出的白气：一团一团往上飘，跟着喘气的节奏 */
  if(!(P.light && P.bat > 0) && G.state === 'play'){
    var lit2 = 0;
    for(var pi2 = 0; pi2 < 2; pi2++){
      var ph2 = (G.elapsed * 0.42 + pi2 * 0.55) % 1;         /* 一团飘完再来一团 */
      var pa2 = (0.10 + 0.09 * G.tension) * Math.sin(ph2 * Math.PI);
      if(pa2 <= 0.001) continue;
      var cxp = vw * (0.46 + 0.10 * (pi2 ? 1 : -1) + 0.03 * Math.sin(G.elapsed * 0.8 + pi2));
      var cyp = vh * (0.92 - 0.34 * ph2);
      var rr2 = Math.min(vw, vh) * (0.16 + 0.22 * ph2);
      var pg2 = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, rr2);
      pg2.addColorStop(0, 'rgba(190,206,214,' + pa2 + ')');
      pg2.addColorStop(0.55, 'rgba(176,194,204,' + (pa2 * 0.45) + ')');
      pg2.addColorStop(1, 'rgba(176,194,204,0)');
      ctx.fillStyle = pg2; ctx.fillRect(0, 0, vw, vh);
      lit2 = 1;
    }
  }
  if(G.tension > 0.18){
    var tg = Math.min(1, (G.tension - 0.18) / 0.62);
    /* 视野被挤成一条缝：暗角内径收、外径收，四周先黑掉 */
    var g2 = ctx.createRadialGradient(vw / 2, vh / 2,
                 Math.min(vw, vh) * (0.30 - 0.17 * tg), vw / 2, vh / 2,
                 Math.max(vw, vh) * (0.74 - 0.24 * tg));
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(1, 'rgba(0,0,0,' + (0.52 + 0.34 * tg) + ')');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, vw, vh);
    /* 粗噪点：像老录像带被磁头刮过，越近越密 */
    ctx.save();
    ctx.globalAlpha = 0.05 + 0.15 * tg;
    var lines = 24 + Math.floor(54 * tg);
    for(var i2 = 0; i2 < lines; i2++){
      var yy = Math.random() * vh;
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)';
      ctx.fillRect(0, yy, vw, 1 + Math.random() * 1.6);
    }
    ctx.restore();
  }
  if(G.tension > 0.35){
    ctx.fillStyle = 'rgba(120,24,16,' + (G.tension - 0.35) * 0.26 + ')';
    ctx.fillRect(0, 0, vw, vh);
    /* 心跳的搏动：红光跟着一下一下压上来 */
    var beat = (Math.sin(G.elapsed * (5.4 + 4.2 * G.tension)) * 0.5 + 0.5);
    ctx.fillStyle = 'rgba(96,10,6,' + (0.05 + 0.10 * G.tension) * beat + ')';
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
    G:G, P:P, AI:AI, QUIZ:QUIZ, PUZZLES:PUZZLES, HIDE:HIDE, SND:SND,
    grid:solidGrid, eng:typeof ENG3D !== 'undefined' ? ENG3D : null, SCARE:SCARE, use3D:function(){ return use3D; }, cam3:cam3,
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
    start:startGame,
    act:playAct, pmode:playerMode, grab:grabPlayer,
    exec:startExec
  };
}
})();
