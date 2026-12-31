/* 逃离自习室 · 真 3D 渲染层（原生 WebGL，无第三方库）
   ------------------------------------------------------------------
   和 app.js 的分工：
     app.js 只管"游戏"（碰撞、AI、答题、状态机），它把地图 / 家具 / 门 / 灯 / 角色状态
     交给这里，这里负责"画面"：透视相机 + 深度缓冲 + 点光源 + 雾 + 低多边形场景与人。
   坐标：世界 1 格 = 1 单位（TILE=40px → /40），y 轴向上，墙高 1.0（约三层楼高的人视角）。
   角色用低多边形：盒子拼的人 + 锥形红裙的鬼，真的会被墙挡住、真的会随镜头转向。 */
var ENG3D = (function(){
  'use strict';

  var gl = null, prog = null, ok = false;
  var canvas = null;
  var W3 = 40, H3 = 26;                     /* 地图格数，build 时被覆盖 */
  var worldMesh = null, worldBuf = null, worldIdx = null, worldCount = 0;
  var progD = null, shTex = null, shFbo = null, shSize = 1024, shOK = false, SH_ON = true, EXT_DERIV = null, NRM_ON = true, NRM_STR = 0.55;
  var POST_OK = false, shaftProg = null, postProg = null, quadBuf = null;
  var sceneFBO = null, sceneTex = null, sceneDepth = null;
  var shaftFBO = null, shaftTex = null, shaftW = 1, shaftH = 1;
  var VOL_ON = true, VOL_STR = 0.095;

  /* 1024 深度图：WebGL1 的 OES_depth_texture，Chromium 都支持；失败就自动退回无阴影 */
  function initShadow(){
    shOK = false;
    try{
      /* WebGL1 的深度纹理要显式拿扩展，拿不到就整个阴影关掉 */
      if(!gl.getExtension('WEBGL_depth_texture') && !gl.getExtension('OES_depth_texture')) return;
      shTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, shTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, shSize, shSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      shFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0);
      shOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }catch(e){ shOK = false; }
  }
  var dynBuffers = null;
  var atlasTex = null;
  var CHARTEX = {}, CHARFILE = {}, CHARNOW = null;   /* 角色自己的 512 贴图，按 id 缓存 */
  var camMat = new Float32Array(16), projMat = new Float32Array(16);
  var camPos = [0, 0, 0];
  var dpr = 1;

  /* ---------------- 纹理图集：24 格，每格 128px ----------------
     0–16 是代码现画的程序纹理；17–20 是 AI 生成的贴图（皮肤 / 红布 / 白衬衫 / 头发），
     启动时异步载入并盖进对应格子里，所以 uv 不变，只换像素。 */
  /* 曲面细分倍率：1.0 是 v9 的密度，调大变细腻、变慢 */
  /* v22：外部 glb 转出来的网格默认接管人物（tools/glb2char.py）
     ?raw=0 退回手捏人物；模型脚本没加载成功时也自动退回 */
  var RAWON = (function(){
    if(typeof location === 'undefined') return false;
    if(typeof window.GLBMESH !== 'object') return false;
    return !/(?:^|[?&])raw=0(?:&|$)/.test(location.search);
  })();
  var RAWKEY = { ghost: 'ghost', player: 'student' };
  var TESS = 1.0;          /* 世界默认 1.0；建人物时临时拉到 CHAR_TESS */
  var CHAR_TESS = 1.62;    /* 人物专用细分：用户要的多边形密度 */
  var CELL = 128, COLS = 4, ROWS = 6, CELLPX = 2;   /* 绘制坐标按 128 写，画布按 2 倍出像素 */
  var NRM_TEX = null, nrmCanvas = null;
  var CELLS = {};                            /* 名称 → 索引 */
  var cnames = ['floor','wainscot','plaster','wood','metal','blackboard','cloth','paper',
                'skin','hair','door','iron','tile','concrete','chalk','noise','shadow',
                'tskin','tdress','tshirt','thair','tface','tfacep','white'];
  var atlasCanvas = null, atlasCtx = null;
  var TEXDIR = 'assets/tex/';
  for(var ci = 0; ci < cnames.length; ci++) CELLS[cnames[ci]] = ci;

  var UV_CELL = -1, LAST_Q = null, FACE_UV = null;   /* 平面投影：头部专用，见 vert() */
  function uv(cell){                          /* 取图集某格的中心安全区 */
    var x = (cell % COLS) / COLS, y = Math.floor(cell / COLS) / ROWS;
    UV_CELL = cell;
    LAST_Q = { u0: x + 0.006, v0: y + 0.006, u1: x + 1 / COLS - 0.006, v1: y + 1 / ROWS - 0.006 };
    return LAST_Q;
  }

  function noiseFill(c, x, y, w, h, base, amp, n){
    c.fillStyle = base; c.fillRect(x, y, w, h);
    for(var i = 0; i < n; i++){
      var a = Math.random() * amp;
      c.fillStyle = (Math.random() < 0.5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + a.toFixed(3) + ')';
      var s = 1 + Math.random() * 5;
      c.fillRect(x + Math.random() * w, y + Math.random() * h, s, s);
    }
  }

  function makeAtlas(){
    var cv = document.createElement('canvas');
    cv.width = CELL * COLS * CELLPX; cv.height = CELL * ROWS * CELLPX;
    var c = cv.getContext('2d');
    c.setTransform(CELLPX, 0, 0, CELLPX, 0, 0);   /* 只动这一处，所有程序纹理代码照旧 */
    c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    function cellRect(i){ return { x: (i % COLS) * CELL, y: Math.floor(i / COLS) * CELL }; }
    function pad(i){ var r = cellRect(i); return r; }

    /* 0 地砖：水磨石地 + 缝 */
    (function(){
      var r = pad(0);
      noiseFill(c, r.x, r.y, CELL, CELL, '#4a5158', 0.10, 900);
      c.strokeStyle = 'rgba(20,26,32,0.85)'; c.lineWidth = 3;
      c.strokeRect(r.x + 1.5, r.y + 1.5, CELL - 3, CELL - 3);
      c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1;
      c.strokeRect(r.x + 5.5, r.y + 5.5, CELL - 11, CELL - 11);
      c.fillStyle = 'rgba(0,0,0,0.13)';
      for(var i = 0; i < 8; i++) c.fillRect(r.x + Math.random()*CELL, r.y + Math.random()*CELL, 4+Math.random()*22, 3+Math.random()*16);
    })();
    /* 1 墙裙：墨绿油漆，掉漆、水渍、霉斑 */
    (function(){
      var r = pad(1);
      noiseFill(c, r.x, r.y, CELL, CELL, '#22343a', 0.09, 700);
      c.fillStyle = 'rgba(255,255,255,0.05)';
      for(var i = 0; i < 26; i++) c.fillRect(r.x + Math.random()*CELL, r.y, 1, CELL);
      /* 从上沿流下来的水痕 */
      for(var w0 = 0; w0 < 9; w0++){
        var sx = r.x + Math.random() * CELL, ww = 1 + Math.random() * 5;
        var gr = c.createLinearGradient(0, r.y, 0, r.y + CELL);
        gr.addColorStop(0, 'rgba(12,18,20,0.55)');
        gr.addColorStop(0.55, 'rgba(12,18,20,0.22)');
        gr.addColorStop(1, 'rgba(12,18,20,0)');
        c.fillStyle = gr; c.fillRect(sx, r.y, ww, CELL);
      }
      /* 霉斑 */
      for(var m0 = 0; m0 < 12; m0++){
        c.fillStyle = 'rgba(40,54,34,' + (0.10 + Math.random() * 0.22).toFixed(2) + ')';
        c.beginPath();
        c.arc(r.x + Math.random()*CELL, r.y + CELL * 0.55 + Math.random()*CELL*0.4, 2 + Math.random()*9, 0, 6.28);
        c.fill();
      }
      /* 掉漆：露出底下更黑的一层 */
      for(var pz0 = 0; pz0 < 7; pz0++){
        c.fillStyle = 'rgba(10,12,12,0.5)';
        c.fillRect(r.x + Math.random()*CELL, r.y + Math.random()*CELL, 3 + Math.random()*14, 2 + Math.random()*7);
      }
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(r.x, r.y + CELL - 10, CELL, 10);
    })();
    /* 2 上部墙面：发黄的白灰，脏得发黑，有裂纹和成片的水渍 */
    (function(){
      var r = pad(2);
      noiseFill(c, r.x, r.y, CELL, CELL, '#6d685c', 0.10, 900);
      /* 大片竖向水渍：越靠下越淡 */
      for(var w1 = 0; w1 < 7; w1++){
        var sx1 = r.x + Math.random() * CELL, ww1 = 4 + Math.random() * 16;
        var gr1 = c.createLinearGradient(0, r.y, 0, r.y + CELL);
        gr1.addColorStop(0, 'rgba(28,24,20,0.42)');
        gr1.addColorStop(0.7, 'rgba(28,24,20,0.12)');
        gr1.addColorStop(1, 'rgba(28,24,20,0)');
        c.fillStyle = gr1; c.fillRect(sx1, r.y, ww1, CELL);
      }
      /* 发黑的霉边 */
      for(var m1 = 0; m1 < 9; m1++){
        c.fillStyle = 'rgba(34,40,30,' + (0.10 + Math.random() * 0.20).toFixed(2) + ')';
        c.beginPath();
        c.arc(r.x + Math.random()*CELL, r.y + Math.random()*CELL, 3 + Math.random()*12, 0, 6.28);
        c.fill();
      }
      /* 裂纹 */
      c.strokeStyle = 'rgba(26,22,18,0.55)'; c.lineWidth = 1;
      for(var ck2 = 0; ck2 < 3; ck2++){
        var cx2 = r.x + Math.random()*CELL, cy2 = r.y;
        c.beginPath(); c.moveTo(cx2, cy2);
        for(var st2 = 0; st2 < 5; st2++){
          cx2 += (Math.random() - 0.5) * 10; cy2 += CELL / 5;
          c.lineTo(cx2, cy2);
        }
        c.stroke();
      }
      /* 剥落的墙皮：露出底下的水泥 */
      for(var pl = 0; pl < 5; pl++){
        c.fillStyle = 'rgba(56,54,50,0.55)';
        var px0 = r.x + Math.random()*CELL, py0 = r.y + Math.random()*CELL;
        c.beginPath();
        c.moveTo(px0, py0);
        c.lineTo(px0 + 6 + Math.random()*16, py0 + 2 + Math.random()*8);
        c.lineTo(px0 + 4 + Math.random()*12, py0 + 8 + Math.random()*14);
        c.closePath(); c.fill();
      }
      c.fillStyle = 'rgba(40,32,26,0.35)'; c.fillRect(r.x, r.y + CELL - 12, CELL, 12);
    })();
    /* 3 木头 */
    (function(){
      var r = pad(3);
      noiseFill(c, r.x, r.y, CELL, CELL, '#6b4a2e', 0.09, 500);
      c.strokeStyle = 'rgba(40,24,12,0.5)'; c.lineWidth = 2;
      for(var i = 0; i < 9; i++){
        var y = r.y + 6 + i * 14;
        c.beginPath(); c.moveTo(r.x, y);
        c.bezierCurveTo(r.x + 40, y - 4, r.x + 80, y + 4, r.x + CELL, y - 2); c.stroke();
      }
    })();
    /* 4 金属（储物柜） */
    (function(){
      var r = pad(4);
      var g = c.createLinearGradient(r.x, 0, r.x + CELL, 0);
      g.addColorStop(0, '#4a5a63'); g.addColorStop(0.4, '#728790'); g.addColorStop(0.75, '#56676f'); g.addColorStop(1, '#3d4b53');
      c.fillStyle = g; c.fillRect(r.x, r.y, CELL, CELL);
      noiseFill(c, r.x, r.y, CELL, CELL, 'rgba(0,0,0,0)', 0, 0);
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(r.x + CELL - 6, r.y, 6, CELL);
      c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(r.x + 16, r.y + 54, 96, 4);
    })();
    /* 5 黑板 */
    (function(){
      var r = pad(5);
      noiseFill(c, r.x, r.y, CELL, CELL, '#1c2a26', 0.07, 600);
      c.strokeStyle = 'rgba(230,240,235,0.30)'; c.lineWidth = 3; c.lineCap = 'round';
      for(var i = 0; i < 4; i++){
        c.beginPath();
        var y = r.y + 30 + i * 22;
        c.moveTo(r.x + 14, y);
        c.lineTo(r.x + 40 + Math.random() * 60, y + (Math.random() * 6 - 3));
        c.stroke();
      }
      c.strokeStyle = 'rgba(230,240,235,0.18)'; c.beginPath();
      c.arc(r.x + 92, r.y + 78, 26, 0, 6.28); c.stroke();
    })();
    /* 6 红布（鬼的裙子） */
    (function(){
      var r = pad(6);
      var g = c.createLinearGradient(r.x, r.y, r.x, r.y + CELL);
      g.addColorStop(0, '#8e1220'); g.addColorStop(0.5, '#6d0d19'); g.addColorStop(1, '#4a0910');
      c.fillStyle = g; c.fillRect(r.x, r.y, CELL, CELL);
      noiseFill(c, r.x, r.y, CELL, CELL, 'rgba(0,0,0,0)', 0.07, 500);
      c.fillStyle = 'rgba(255,190,190,0.06)';
      for(var i = 0; i < 6; i++) c.fillRect(r.x + i * 21, r.y, 6, CELL);
    })();
    /* 7 纸 */
    (function(){
      var r = pad(7);
      noiseFill(c, r.x, r.y, CELL, CELL, '#cfc8b6', 0.08, 700);
      c.strokeStyle = 'rgba(90,80,66,0.55)'; c.lineWidth = 2;
      for(var i = 1; i < 8; i++){
        var y = r.y + i * 15;
        c.beginPath(); c.moveTo(r.x + 12, y); c.lineTo(r.x + CELL - 12, y); c.stroke();
      }
      c.strokeStyle = 'rgba(170,30,30,0.65)'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(r.x + 74, r.y + 60); c.lineTo(r.x + 106, r.y + 92); c.stroke();
      c.beginPath(); c.moveTo(r.x + 106, r.y + 60); c.lineTo(r.x + 74, r.y + 92); c.stroke();
    })();
    /* 8 皮肤（惨白） */
    (function(){
      var r = pad(8);
      var g = c.createLinearGradient(r.x, r.y, r.x + CELL, r.y + CELL);
      g.addColorStop(0, '#d7d2c9'); g.addColorStop(0.5, '#b9b2a8'); g.addColorStop(1, '#9c948c');
      c.fillStyle = g; c.fillRect(r.x, r.y, CELL, CELL);
      noiseFill(c, r.x, r.y, CELL, CELL, 'rgba(0,0,0,0)', 0.05, 400);
    })();
    /* 9 黑发 */
    (function(){
      var r = pad(9);
      noiseFill(c, r.x, r.y, CELL, CELL, '#0b0b0e', 0.12, 600);
      c.strokeStyle = 'rgba(90,95,110,0.20)'; c.lineWidth = 1;
      for(var i = 0; i < 30; i++){
        var x = r.x + Math.random() * CELL;
        c.beginPath(); c.moveTo(x, r.y); c.lineTo(x + (Math.random()*8-4), r.y + CELL); c.stroke();
      }
    })();
    /* 10 深色木门：木纹 + 磕碰 + 手摸出来的油光 */
    (function(){
      var r = pad(10);
      noiseFill(c, r.x, r.y, CELL, CELL, '#33221a', 0.09, 700);
      /* 木纹：几道深浅不一的横线 */
      for(var i = 0; i < 14; i++){
        var yy = r.y + Math.random() * CELL;
        c.strokeStyle = 'rgba(' + (Math.random() < 0.5 ? '16,10,6' : '96,70,48') + ',' + (0.10 + Math.random()*0.22).toFixed(2) + ')';
        c.lineWidth = 1 + Math.random() * 2;
        c.beginPath(); c.moveTo(r.x, yy);
        c.bezierCurveTo(r.x + CELL*0.3, yy + 3, r.x + CELL*0.7, yy - 3, r.x + CELL, yy + 1);
        c.stroke();
      }
      /* 门槛下沿的脏 */
      var gd = c.createLinearGradient(0, r.y + CELL * 0.6, 0, r.y + CELL);
      gd.addColorStop(0, 'rgba(10,8,6,0)'); gd.addColorStop(1, 'rgba(10,8,6,0.55)');
      c.fillStyle = gd; c.fillRect(r.x, r.y + CELL * 0.6, CELL, CELL * 0.4);
      /* 磕掉漆的地方 */
      for(var k = 0; k < 6; k++){
        c.fillStyle = 'rgba(120,104,86,0.35)';
        c.fillRect(r.x + Math.random()*CELL, r.y + Math.random()*CELL, 2 + Math.random()*6, 1 + Math.random()*4);
      }
    })();
    /* 11 铁（校门栅栏） */
    (function(){
      var r = pad(11);
      noiseFill(c, r.x, r.y, CELL, CELL, '#2b3138', 0.10, 500);
      c.fillStyle = 'rgba(160,175,190,0.20)'; c.fillRect(r.x + 40, r.y, 10, CELL);
    })();
    /* 12 白瓷砖（卫生间） */
    (function(){
      var r = pad(12);
      noiseFill(c, r.x, r.y, CELL, CELL, '#7d8a90', 0.07, 400);
      c.strokeStyle = 'rgba(30,40,46,0.55)'; c.lineWidth = 2;
      for(var i = 1; i < 4; i++){
        c.beginPath(); c.moveTo(r.x, r.y + i * 32); c.lineTo(r.x + CELL, r.y + i * 32); c.stroke();
        c.beginPath(); c.moveTo(r.x + i * 32, r.y); c.lineTo(r.x + i * 32, r.y + CELL); c.stroke();
      }
    })();
    /* 13 水泥 */
    (function(){ var r = pad(13); noiseFill(c, r.x, r.y, CELL, CELL, '#4b4f52', 0.11, 900); })();
    /* 14 粉笔白 */
    (function(){ var r = pad(14); noiseFill(c, r.x, r.y, CELL, CELL, '#e6e9ea', 0.05, 300); })();
    /* 15 纯噪点（备用） */
    (function(){ var r = pad(15); noiseFill(c, r.x, r.y, CELL, CELL, '#101418', 0.13, 1200); })();
    /* 16 影子：透明底上的软黑圆 */
    (function(){
      var r = pad(16);
      c.clearRect(r.x, r.y, CELL, CELL);
      var g = c.createRadialGradient(r.x + 64, r.y + 64, 2, r.x + 64, r.y + 64, 60);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.62)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(r.x + 64, r.y + 64, 60, 0, 6.28); c.fill();
    })();

    c.setTransform(1, 0, 0, 1, 0, 0);
    atlasCanvas = cv; atlasCtx = c;

    /* 图集内自铺：一格 256px 铺 1 米墙 = 256px/米，凑近就是一坨马赛克。
       把格里的纹理缩到 1/2 再铺 2×2（或 2×1），等效密度直接翻倍，
       几何面数和贴图张数都不用加，法线图也是从铺完的图上重算的，跟着一起变细。 */
    (function tileCells(){
      function tileCell(i, nx, ny){
        var o = cellOrigin(i), S = CELL * CELLPX;
        var t = document.createElement('canvas'); t.width = S; t.height = S;
        var tc = t.getContext('2d');
        tc.drawImage(cv, o.x, o.y, S, S, 0, 0, S, S);
        c.clearRect(o.x, o.y, S, S);
        var sw = S / nx, sh = S / ny;
        for(var ty = 0; ty < ny; ty++){
          for(var tx = 0; tx < nx; tx++){
            c.drawImage(t, 0, 0, S, S, o.x + tx * sw, o.y + ty * sh, sw, sh);
          }
        }
      }
      tileCell(CELLS.floor, 2, 2);      /* 地砖 0.5 米一块，缝也翻倍，近看有颗粒了 */
      tileCell(CELLS.tile, 2, 2);       /* 卫生间小瓷砖 */
      tileCell(CELLS.plaster, 2, 1);    /* 墙只横向铺：竖向水渍要保持连续 */
      tileCell(CELLS.wainscot, 2, 1);
      tileCell(CELLS.concrete, 2, 1);
    })();

    buildNormalMap();
    return uploadAtlas();
  }

  function cellOrigin(i){
    return { x: (i % COLS) * CELL * CELLPX, y: Math.floor(i / COLS) * CELL * CELLPX };
  }

  /* ---- 由漫反射图现场推一张法线图：亮度当高度，Sobel 求斜率 ----
     砖缝、木纹、抹灰的坑洼就是这么"长"出来的，不需要另画一套贴图。 */
  function buildNormalMap(){
    if(!atlasCanvas) return;
    var W = atlasCanvas.width, H = atlasCanvas.height;
    var src;
    try{ src = atlasCtx.getImageData(0, 0, W, H).data; }catch(e){ return; }
    var w2 = W >> 1, h2 = H >> 1;
    if(!nrmCanvas){ nrmCanvas = document.createElement('canvas'); }
    nrmCanvas.width = w2; nrmCanvas.height = h2;
    var nc = nrmCanvas.getContext('2d');
    var img = nc.createImageData(w2, h2), d = img.data;
    var Hg = new Float32Array(w2 * h2);
    for(var y = 0; y < h2; y++){
      var sy = y * 2 * W;
      for(var x = 0; x < w2; x++){
        var si = (sy + x * 2) * 4;
        Hg[y * w2 + x] = (src[si] * 0.30 + src[si + 1] * 0.59 + src[si + 2] * 0.11) * (1 / 255);
      }
    }
    var STR = 2.0;
    for(var y2 = 0; y2 < h2; y2++){
      var y0 = (y2 > 0 ? y2 - 1 : 0) * w2, y1 = (y2 < h2 - 1 ? y2 + 1 : h2 - 1) * w2, yr = y2 * w2;
      for(var x2 = 0; x2 < w2; x2++){
        var xl = (x2 > 0 ? x2 - 1 : 0), xr = (x2 < w2 - 1 ? x2 + 1 : w2 - 1);
        var nx = (Hg[yr + xl] - Hg[yr + xr]) * STR;
        var ny = (Hg[y0 + x2] - Hg[y1 + x2]) * STR;
        var inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        var o = (yr + x2) * 4;
        d[o] = (nx * inv * 0.5 + 0.5) * 255;
        d[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
        d[o + 2] = (inv * 0.5 + 0.5) * 255;
        d[o + 3] = 255;
      }
    }
    nc.putImageData(img, 0, 0);
    if(!NRM_TEX){
      NRM_TEX = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, NRM_TEX);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, NRM_TEX);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nrmCanvas);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex || null);
  }

  /* 把画布当前内容推到 GPU（首次创建、以及 AI 贴图到货时复用） */
  function uploadAtlas(){
    if(!atlasCanvas) return null;
    if(!atlasTex){
      atlasTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    return atlasTex;
  }

  /* AI 贴图：一张 256 的正方形平铺图，缩到 128 盖进对应格子 */
  /* 角色贴图：glb2char 从模型自带的 baseColor 压出来的 512×512 webp。
     顶点色只当色调（vT），纹理细节全靠它——这是"糊"和"不糊"的分界线。 */
  function charTex(m){
    var id = m.id || 'm';
    CHARFILE[id] = m.tex || CHARFILE[id] || '';
    if(CHARTEX[id]) return CHARTEX[id];
    var t = gl.createTexture();
    CHARTEX[id] = t;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if(m.tex){
      var img = new Image();
      img.onload = function(){
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        try{ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }catch(e){ }
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      };
      /* 页面上是 escape/，模型和贴图都在 assets/ 下 */
      /* 贴图文件名固定，浏览器会一直用旧图，必须带版本号冲缓存 */
      img.src = (m.tex.indexOf('/') >= 0 ? '' : 'assets/models/tex/') + m.tex +
                '?v=' + (window.CHARTEX_V || 1);
    }
    return t;
  }

  function paintCell(i, img, tile){
    var r = cellOrigin(i), c = atlasCtx, n = tile || 1, s = (CELL * CELLPX) / n;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    c.beginPath(); c.rect(r.x, r.y, CELL * CELLPX, CELL * CELLPX); c.clip();
    c.imageSmoothingEnabled = true;
    /* 皮肤那几张图的颗粒用低通压掉，而不是用颜色盖掉——盖掉的是细节，柔化的是噪点 */
    c.filter = (i === CELLS.tskin || i === CELLS.tface) ? 'blur(2.5px)'
              : (i === CELLS.tfacep ? 'blur(1.1px)' : 'none');
    for(var ty = 0; ty < n; ty++) for(var tx = 0; tx < n; tx++){
      c.drawImage(img, r.x + tx * s, r.y + ty * s, s, s);
    }
    c.filter = 'none';
    /* 蒙一层本色：AI 图本身颗粒很粗，直接铺上去会变成一脸"麻子" */
    var MT = MUTE[i];
    if(MT){
      c.globalAlpha = MT[3];
      c.fillStyle = 'rgb(' + MT[0] + ',' + MT[1] + ',' + MT[2] + ')';
      c.fillRect(r.x, r.y, CELL * CELLPX, CELL * CELLPX);
      c.globalAlpha = 1;
    }
    c.restore();
    uploadAtlas();
    if(texReady + 1 >= texTotal) buildNormalMap();
  }

  var MUTE = {};
  /* 盖色只压饱和、不覆盖：原来皮肤盖 84%，等于把整张贴图盖死成一块纯色 */
  MUTE[CELLS.tskin]  = [214, 199, 194, 0.30];
  MUTE[CELLS.tshirt] = [228, 230, 234, 0.22];
  MUTE[CELLS.tdress] = [118, 24, 26, 0.20];
  MUTE[CELLS.thair]  = [14, 12, 15, 0.16];
  var TEXSET = [['tskin', 'skin.jpg', 1], ['tdress', 'dress.jpg', 3], ['tshirt', 'shirt.jpg', 2],
                ['thair', 'hair.jpg', 1], ['tface', 'face2.jpg', 1],
                ['tfacep', 'face_p.jpg', 1]];
  var texReady = 0, texTotal = TEXSET.length;
  function paintWhiteCell(){
    var r = cellOrigin(CELLS.white);
    atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
    atlasCtx.fillStyle = '#ffffff';
    atlasCtx.fillRect(r.x, r.y, CELL * CELLPX, CELL * CELLPX);
    uploadAtlas();
  }
  function loadCharTextures(){
    paintWhiteCell();
    for(var i = 0; i < TEXSET.length; i++){
      (function(name, file, tile){
        var img = new Image();
        img.onload = function(){
          try{ paintCell(CELLS[name], img, tile); texReady++; }catch(e){}
        };
        img.onerror = function(){ texReady++; };       /* 载不到就退回程序纹理，不报错 */
        img.src = TEXDIR + file;
      })(TEXSET[i][0], TEXSET[i][1], TEXSET[i][2]);
    }
  }


  /* 环境材质：ambientCG 的 PBR 漫反射图直接盖进图集格子，替代程序画的墙/地/木/铁。
     只盖漫反射，法线由 buildNormalMap 从亮度现推——省一张贴图，砖缝木纹自己就长出来了。 */
  var ENVSET = [
    ['plaster', 'assets/mat/PaintedPlaster016_2k/PaintedPlaster016_2k_color.jpg', 2, [120, 122, 116, 0.55]],
    ['floor',   'assets/mat/wood_cabinet_worn_long_1k/wood_cabinet_worn_long_1k_color.jpg', 3, [104, 92, 80, 0.50]],
    ['wood',    'assets/mat/wood_peeling_paint_weathered_1k/wood_peeling_paint_weathered_1k_color.jpg', 2, [110, 100, 88, 0.46]],
    ['metal',   'assets/mat/rusty_metal_04_1k/rusty_metal_04_1k_color.jpg', 2, [96, 92, 86, 0.50]],
    ['iron',    'assets/mat/rusty_metal_04_1k/rusty_metal_04_1k_color.jpg', 2, [84, 82, 78, 0.54]]
  ];
  function loadEnvTextures(){
    for(var i = 0; i < ENVSET.length; i++){
      (function(name, url, tile, mute){
        var img = new Image();
        img.onload = function(){
          try{
            var cell = CELLS[name];
            /* 半透明盖色压不暗，直接对图做 multiply 压黑：新木地板要先变旧 */
            var k = mute ? mute[3] : 0.45;
            var dk = 255 * (1 - Math.min(0.92, k));
            var c2 = document.createElement('canvas');
            c2.width = img.width; c2.height = img.height;
            var g2 = c2.getContext('2d');
            g2.drawImage(img, 0, 0);
            g2.globalCompositeOperation = 'multiply';
            g2.fillStyle = 'rgb(' + (mute ? mute[0] : dk) + ',' + (mute ? mute[1] : dk) + ',' + (mute ? mute[2] : dk) + ')';
            g2.fillRect(0, 0, c2.width, c2.height);
            g2.globalCompositeOperation = 'source-over';
            paintCell(cell, c2, tile);
          }catch(e){}
        };
        img.onerror = function(){};
        img.src = url + '?v=' + (window.ENV_V || 1);
      })(ENVSET[i][0], ENVSET[i][1], ENVSET[i][2], ENVSET[i][3]);
    }
  }

  /* ---------------- 网格构造器 ---------------- */
  function Mesh(){ this.v = []; this.i = []; this.n = 0; this.texId = null; }
  Mesh.prototype.vert = function(x, y, z, nx, ny, nz, u, v, r, g, b, glow){
    /* 头部的平面投影：面前这一片顶点按角色朝向投到脸的平面上，一堆球就能拼出
       一张完整的脸（球面 UV 每段都把整格走一遍，脸会被复制二十份，没法用）。
       背面和侧面的顶点按法线朝前程度淡回贴图上左缘那块均匀肤色。 */
    if(FACE_UV && (UV_CELL === CELLS.tface || UV_CELL === CELLS.tfacep) && LAST_Q){
      var q = LAST_Q, du = q.u1 - q.u0, dv = q.v1 - q.v0, FU = FACE_UV;
      var dx = x - FU.x, dz = z - FU.z;
      var pu = 0.5 + (dx * FU.ca + dz * FU.sa) / FU.w;
      var pv = 0.5 - (y - FU.y) / FU.h;
      pu = pu < 0 ? 0 : (pu > 1 ? 1 : pu);
      pv = pv < 0 ? 0 : (pv > 1 ? 1 : pv);
      var fz = nx * (-FU.sa) + nz * FU.ca;
      var k = (fz - 0.02) / 0.45;
      k = k < 0 ? 0 : (k > 1 ? 1 : k);
      u = q.u0 + du * (pu * k + 0.030 * (1 - k));
      v = q.v0 + dv * (pv * k + 0.500 * (1 - k));
    }
    var vv = this.v;
    vv.push(x, y, z, nx, ny, nz, u, v, r, g, b, glow || 0);
    return this.n++;
  };
  /* 开/关头部平面投影；x/z/y 是脸的投影中心，w/h 是投影平面宽高（米），ang 是角色朝向 */
  Mesh.prototype.faceUV = function(on, x, y, z, w, h, ang){
    FACE_UV = on ? { x: x, y: y, z: z, w: w, h: h, ca: Math.cos(ang), sa: Math.sin(ang) } : null;
    return this;
  };
  Mesh.prototype.quad = function(p0, p1, p2, p3, uvq, col, glow){
    var i0 = this.n;
    this.vert(p0[0],p0[1],p0[2], p0[3],p0[4],p0[5], uvq.u0, uvq.v0, col[0],col[1],col[2], glow);
    this.vert(p1[0],p1[1],p1[2], p1[3],p1[4],p1[5], uvq.u1, uvq.v0, col[0],col[1],col[2], glow);
    this.vert(p2[0],p2[1],p2[2], p2[3],p2[4],p2[5], uvq.u1, uvq.v1, col[0],col[1],col[2], glow);
    this.vert(p3[0],p3[1],p3[2], p3[3],p3[4],p3[5], uvq.u0, uvq.v1, col[0],col[1],col[2], glow);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  };
  /* 轴对齐盒子：x,z 最小角，y 底部，w/h/d 尺寸；skip 用 {px:1,nx:1,pz:1,nz:1,top:1,bottom:1} 省面 */
  Mesh.prototype.box = function(x, y, z, w, h, d, cell, col, skip, glow, noTop){
    var q = uv(cell), X = x + w, Y = y + h, Z = z + d;
    var s = skip || {};
    if(!s.nx) this.quad([x,y,Z, -1,0,0],[x,y,z, -1,0,0],[x,Y,z, -1,0,0],[x,Y,Z, -1,0,0], q, col, glow);
    if(!s.px) this.quad([X,y,z, 1,0,0],[X,y,Z, 1,0,0],[X,Y,Z, 1,0,0],[X,Y,z, 1,0,0], q, col, glow);
    if(!s.nz) this.quad([X,y,z, 0,0,-1],[x,y,z, 0,0,-1],[x,Y,z, 0,0,-1],[X,Y,z, 0,0,-1], q, col, glow);
    if(!s.pz) this.quad([x,y,Z, 0,0,1],[X,y,Z, 0,0,1],[X,Y,Z, 0,0,1],[x,Y,Z, 0,0,1], q, col, glow);
    if(!noTop && !s.top) this.quad([x,Y,Z, 0,1,0],[X,Y,Z, 0,1,0],[X,Y,z, 0,1,0],[x,Y,z, 0,1,0], q, col, glow);
    if(!s.bottom) this.quad([x,y,z, 0,-1,0],[X,y,z, 0,-1,0],[X,y,Z, 0,-1,0],[x,y,Z, 0,-1,0], q, col, glow);
    return this;
  };
  Mesh.prototype.floorQuad = function(x, z, cell, col){
    var q = uv(cell), X = x + 1, Z = z + 1;
    this.quad([x,0,Z, 0,1,0],[X,0,Z, 0,1,0],[X,0,z, 0,1,0],[x,0,z, 0,1,0], q, col, 0);
    return this;
  };
  /* 剖面加密：车削体的光照是按顶点算的，剖面点稀就会出现一圈一圈的色带。
     在相邻剖面点之间线性插值，把点铺密，色带就没了。 */
  function densifyProf(prof, n){
    var out = [], m = prof.length;
    for(var k = 0; k < n; k++){
      var u = k / (n - 1) * (m - 1), i = Math.min(m - 2, Math.floor(u)), f = u - i;
      out.push([prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f,
                prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f]);
    }
    return out;
  }

  /* 锥/裙：底半径 r0、顶半径 r1 的圆台 */
  Mesh.prototype.cone = function(cx, cz, y0, y1, r0, r1, seg, cell, col, glow){
    var q = uv(cell);
    for(var k = 0; k < seg; k++){
      var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      var nx0 = Math.cos((a0 + a1) / 2), nz0 = Math.sin((a0 + a1) / 2);
      var p0 = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0, nx0, 0.1, nz0];
      var p1 = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0, nx0, 0.1, nz0];
      var p2 = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1, nx0, 0.1, nz0];
      var p3 = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1, nx0, 0.1, nz0];
      var i0 = this.n;
      var uk0 = q.u0 + (q.u1 - q.u0) * (k / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((k + 1) / seg);
      this.vert(p0[0],p0[1],p0[2],p0[3],p0[4],p0[5], uk0, q.v0, col[0],col[1],col[2], glow);
      this.vert(p1[0],p1[1],p1[2],p1[3],p1[4],p1[5], uk1, q.v0, col[0],col[1],col[2], glow);
      this.vert(p2[0],p2[1],p2[2],p2[3],p2[4],p2[5], uk1, q.v1, col[0],col[1],col[2], glow);
      this.vert(p3[0],p3[1],p3[2],p3[3],p3[4],p3[5], uk0, q.v1, col[0],col[1],col[2], glow);
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    return this;
  };

  /* ---------------- 圆滑图元：圆柱 / 椭球 / 车削体 / 旋转盒 ----------------
     人物不再用方块拼：腿是带膝盖的圆柱、躯干和头是椭球、裙子是车削体，
     法线按曲面算，灯扫过去有明暗过渡，就不是"一堆盒子"了。 */

  Mesh.prototype.cyl = function(cx, cz, y0, y1, r0, r1, seg, cell, col, glow, noCaps){
    var q = uv(cell);
    seg = Math.max(6, Math.round((seg || 14) * TESS));
    var h = y1 - y0, dr = r1 - r0;
    var L = Math.sqrt(h * h + dr * dr) || 1;
    var ny = -dr / L;
    for(var k = 0; k < seg; k++){
      var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      var i0 = this.n;
      var uk0 = q.u0 + (q.u1 - q.u0) * (k / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((k + 1) / seg);
      this.vert(cx + c0 * r0, y0, cz + s0 * r0, c0 * h / L, ny, s0 * h / L, uk0, q.v0, col[0],col[1],col[2], glow);
      this.vert(cx + c1 * r0, y0, cz + s1 * r0, c1 * h / L, ny, s1 * h / L, uk1, q.v0, col[0],col[1],col[2], glow);
      this.vert(cx + c1 * r1, y1, cz + s1 * r1, c1 * h / L, ny, s1 * h / L, uk1, q.v1, col[0],col[1],col[2], glow);
      this.vert(cx + c0 * r1, y1, cz + s0 * r1, c0 * h / L, ny, s0 * h / L, uk0, q.v1, col[0],col[1],col[2], glow);
      this.i.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
    }
    if(!noCaps){
      for(var k2 = 0; k2 < seg; k2++){
        var b0 = k2 / seg * Math.PI * 2, b1 = (k2 + 1) / seg * Math.PI * 2;
        var t0 = this.n;
        this.vert(cx, y1, cz, 0,1,0, q.u0, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(b1) * r1, y1, cz + Math.sin(b1) * r1, 0,1,0, q.u1, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(b0) * r1, y1, cz + Math.sin(b0) * r1, 0,1,0, q.u0, q.v1, col[0],col[1],col[2], glow);
        this.i.push(t0, t0 + 2, t0 + 1);
        var d0 = this.n;
        this.vert(cx, y0, cz, 0,-1,0, q.u0, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(b0) * r0, y0, cz + Math.sin(b0) * r0, 0,-1,0, q.u1, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(b1) * r0, y0, cz + Math.sin(b1) * r0, 0,-1,0, q.u0, q.v1, col[0],col[1],col[2], glow);
        this.i.push(d0, d0 + 2, d0 + 1);
      }
    }
    return this;
  };

  /* 贴着脸的圆片：眼窝、瞳仁、脸上的暗斑这种"画上去"的东西。
     球体贴上去会鼓成两个黑球，盘才像凹进去的洞。 */
  Mesh.prototype.disc = function(cx, cy, cz, rx, seg, cell, col, glow, ang, ry){
    var q = uv(cell), ca = Math.cos(ang || 0), sa = Math.sin(ang || 0);
    seg = Math.max(8, Math.round((seg || 12) * TESS));
    ry = ry || rx;
    var c0 = this.n;
    this.vert(cx, cy, cz, sa, 0, ca, (q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2, col[0], col[1], col[2], glow);
    for(var j = 0; j < seg; j++){
      var a = j / seg * Math.PI * 2, ox = Math.cos(a) * rx, oy = Math.sin(a) * ry;
      this.vert(cx + ox * ca, cy + oy, cz - ox * sa, sa, 0, ca,
                q.u0 + (q.u1 - q.u0) * (0.5 + 0.5 * Math.cos(a)),
                q.v0 + (q.v1 - q.v0) * (0.5 - 0.5 * Math.sin(a)),
                col[0], col[1], col[2], glow);
    }
    for(var k = 0; k < seg; k++) this.i.push(c0, c0 + 1 + (k + 1) % seg, c0 + 1 + k);
    return this;
  };

  var RAWCACHE = {};
  var PARENT_OF = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 13, 16];   /* 17/18 = 左右脚趾 */
  function rawData(m){
    var k = m.id || 'm';
    if(RAWCACHE[k]) return RAWCACHE[k];
    function f32(b64){
      var s = atob(b64), n = s.length / 4, u = new Uint8Array(n * 4);
      for(var i = 0; i < n * 4; i++) u[i] = s.charCodeAt(i);
      return new Float32Array(u.buffer);
    }
    function u8(b64){
      var s = atob(b64), u = new Uint8Array(s.length);
      for(var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u;
    }
    function u32(b64){
      var s = atob(b64), n = s.length / 4, u = new Uint8Array(n * 4);
      for(var i = 0; i < n * 4; i++) u[i] = s.charCodeAt(i);
      return new Uint32Array(u.buffer);
    }
    var d = { pos: f32(m.pos), nrm: f32(m.nrm), col: u8(m.col), idx: u32(m.idx) };
    if(m.uv) d.uv = f32(m.uv);
    if(m.sk) d.sk = u8(m.sk);
    d.bones = m.bones || null;
    if(d.bones && m.anim) d.bones.anim = m.anim;   /* 自带动画片段挂在骨架上 */
    if(m.bdir){                                  /* JSON 里是 17×3 数组，摊平给引擎用 */
      var bf = new Float32Array(m.bdir.length * 3);
      for(var bi = 0; bi < m.bdir.length; bi++){
        bf[bi*3] = m.bdir[bi][0]; bf[bi*3+1] = m.bdir[bi][1]; bf[bi*3+2] = m.bdir[bi][2];
      }
      d.bdir = bf;
    }else d.bdir = null;
    RAWCACHE[k] = d;
    return d;
  }
  /* 骨骼矩阵：17 根绝对旋转（每根绕自己的枢轴转），
     顶点 = Σ w·(R·(p-P)+P)。CPU 上做，人物才几千顶点，比往 shader 里塞骨骼纹理省事。 */
  /* 骨架 = 层级。每根骨的角度是「相对父骨」的局部角，世界变换按父子链累积：
     Wb = Wp ∘ Lb（Lb 是绕自己枢轴 p_b 的旋转）。
     膝一弯，小腿和脚整段跟着走，脚不会被撕成尖楔；臂只在肩/肘各折一次，不绕世界轴卷成扇面。 */
  /* 四元数 [w,x,y,z] → 3x3 行主序；slerp 走最短弧，帧间不会扫过 360° */
  function q2m(q){
    var w = q[0], x = q[1], y = q[2], z = q[3];
    return [1 - 2*(y*y + z*z), 2*(x*y - z*w),     2*(x*z + y*w),
            2*(x*y + z*w),     1 - 2*(x*x + z*z), 2*(y*z - x*w),
            2*(x*z - y*w),     2*(y*z + x*w),     1 - 2*(x*x + y*y)];
  }
  function slerp(a, b, u){
    var d = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
    var sg = 1;
    if(d < 0){ d = -d; sg = -1; }
    if(d > 0.9995){
      var o = [a[0] + (sg*b[0]-a[0])*u, a[1] + (sg*b[1]-a[1])*u,
               a[2] + (sg*b[2]-a[2])*u, a[3] + (sg*b[3]-a[3])*u];
    }else{
      var th = Math.acos(d), s = Math.sin(th);
      var w0 = Math.sin((1-u)*th)/s, w1 = Math.sin(u*th)/s;
      var o = [a[0]*w0 + sg*b[0]*w1, a[1]*w0 + sg*b[1]*w1,
               a[2]*w0 + sg*b[2]*w1, a[3]*w0 + sg*b[3]*w1];
    }
    var n = Math.sqrt(o[0]*o[0] + o[1]*o[1] + o[2]*o[2] + o[3]*o[3]) || 1;
    return [o[0]/n, o[1]/n, o[2]/n, o[3]/n];
  }

  function skinMats(bones, pose){
    if(!bones || !pose || !pose.ang) return null;
    var n = bones.length, M = new Float32Array(n * 12), loc = [], dirs = pose.bdir || null;
    for(var b = 0; b < n; b++){
      var a = pose.ang[b] || [0, 0, 0];
      if(a.length === 9){ loc[b] = a; continue; }   /* 直接给矩阵，跳过欧拉 */
      if(a.length === 4){ loc[b] = q2m(a); continue; }   /* 四元数：帧间 slerp，跨 ±180° 不会乱翻 */

      var rx = a[0] || 0, ry = a[1] || 0, rz = a[2] || 0;
      var cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
      var m0 = cy * cz + sy * sx * sz, m1 = -cy * sz + sy * sx * cz, m2 = sy * cx;
      var m3 = cx * sz, m4 = cx * cz, m5 = -sx;
      var m6 = -sy * cz + cy * sx * sz, m7 = sy * sz + cy * sx * cz, m8 = cy * cx;
      loc[b] = [m0, m1, m2, m3, m4, m5, m6, m7, m8];
    }
    for(var b3 = 0; b3 < n; b3++){
      var R = loc[b3], P = bones[b3], px = P[0], py = P[1], pz = P[2];
      var lx = px - (R[0]*px + R[1]*py + R[2]*pz);
      var ly = py - (R[3]*px + R[4]*py + R[5]*pz);
      var lz = pz - (R[6]*px + R[7]*py + R[8]*pz);
      var pr = PARENT_OF[b3], o = b3 * 12;
      if(pr >= 0){
        var W0 = M[pr*12], W1 = M[pr*12+1], W2 = M[pr*12+2];
        var W3 = M[pr*12+3], W4 = M[pr*12+4], W5 = M[pr*12+5];
        var W6 = M[pr*12+6], W7 = M[pr*12+7], W8 = M[pr*12+8];
        var qx = M[pr*12+9], qy = M[pr*12+10], qz = M[pr*12+11];
        var a0 = W0*R[0] + W1*R[3] + W2*R[6], a1 = W0*R[1] + W1*R[4] + W2*R[7], a2 = W0*R[2] + W1*R[5] + W2*R[8];
        var a3 = W3*R[0] + W4*R[3] + W5*R[6], a4 = W3*R[1] + W4*R[4] + W5*R[7], a5 = W3*R[2] + W4*R[5] + W5*R[8];
        var a6 = W6*R[0] + W7*R[3] + W8*R[6], a7 = W6*R[1] + W7*R[4] + W8*R[7], a8 = W6*R[2] + W7*R[5] + W8*R[8];
        M[o] = a0; M[o+1] = a1; M[o+2] = a2;
        M[o+3] = a3; M[o+4] = a4; M[o+5] = a5;
        M[o+6] = a6; M[o+7] = a7; M[o+8] = a8;
        M[o+9]  = W0*lx + W1*ly + W2*lz + qx;
        M[o+10] = W3*lx + W4*ly + W5*lz + qy;
        M[o+11] = W6*lx + W7*ly + W8*lz + qz;
      }else{
        M[o] = R[0]; M[o+1] = R[1]; M[o+2] = R[2];
        M[o+3] = R[3]; M[o+4] = R[4]; M[o+5] = R[5];
        M[o+6] = R[6]; M[o+7] = R[7]; M[o+8] = R[8];
        M[o+9] = lx; M[o+10] = ly; M[o+11] = lz;
      }
    }
    return M;
  }

  /* 外来网格：贴图走角色自己的 512 图，顶点色当色调；有骨架就现场蒙皮 */
  Mesh.prototype.model = function(m, ox, oy, oz, ry, sc, glow, pose){
    if(!m) return this;
    var d = rawData(m), q = uv(CELLS.white);
    var ca = Math.cos(ry || 0), sa = Math.sin(ry || 0), base = this.n;
    if(pose && !pose.bdir && d.bdir) pose.bdir = d.bdir;
    var nv = m.verts, uvOn = !!d.uv, sk = d.sk, M = skinMats(d.bones, pose);
    var gx = pose && pose.gx ? pose.gx : 0, gy = pose && pose.gy ? pose.gy : 0;
    var gca = Math.cos(gx), gsa = Math.sin(gx), dy = (pose && pose.dy) || 0;
    var mid = d.uv ? (q.u0 + q.u1) / 2 : (q.u0 + q.u1) / 2;
    if(m.tex){ this.texId = m.id; charTex(m); }   /* 光记 texId 不注册纹理会退回图集 */
    for(var i = 0; i < nv; i++){
      var x = d.pos[i * 3], y = d.pos[i * 3 + 1], z = d.pos[i * 3 + 2];
      var nx = d.nrm[i * 3], ny = d.nrm[i * 3 + 1], nz = d.nrm[i * 3 + 2];
      if(M){
        var o8 = i * 8, sX = 0, sY = 0, sZ = 0, wsum = 0, best = -1, bestW = -1;
        for(var k = 0; k < 4; k++){
          var w = sk[o8 + 4 + k];
          if(!w) continue;
          var b = sk[o8 + k], o = b * 12, f = w / 255;
          sX += f * (M[o] * x + M[o + 1] * y + M[o + 2] * z + M[o + 9]);
          sY += f * (M[o + 3] * x + M[o + 4] * y + M[o + 5] * z + M[o + 10]);
          sZ += f * (M[o + 6] * x + M[o + 7] * y + M[o + 8] * z + M[o + 11]);
          wsum += f;
          if(w > bestW){ bestW = w; best = b; }
        }
        if(wsum > 0.001 && Math.abs(wsum - 1) > 0.01){ sX /= wsum; sY /= wsum; sZ /= wsum; }
        x = sX; y = sY; z = sZ;
        if(best >= 0){
          var ob = best * 12;
          var nnx = M[ob] * nx + M[ob + 1] * ny + M[ob + 2] * nz;
          var nny = M[ob + 3] * nx + M[ob + 4] * ny + M[ob + 5] * nz;
          var nnz = M[ob + 6] * nx + M[ob + 7] * ny + M[ob + 8] * nz;
          nx = nnx; ny = nny; nz = nnz;
        }
      }
      if(gx){
        var ry0 = y - gy, rz0 = z;
        y = gy + ry0 * gca - rz0 * gsa;
        z = ry0 * gsa + rz0 * gca;
        var tny = ny * gca - nz * gsa, tnz = ny * gsa + nz * gca;
        ny = tny; nz = tnz;
      }
      var X = x * sc, Y = (y + dy) * sc, Z = z * sc;
      this.vert(ox + X * ca + Z * sa, oy + Y, oz - X * sa + Z * ca,
                nx * ca + nz * sa, ny, -nx * sa + nz * ca,
                uvOn ? d.uv[i * 2] : mid, uvOn ? d.uv[i * 2 + 1] : mid,
                d.col[i * 3] / 255, d.col[i * 3 + 1] / 255, d.col[i * 3 + 2] / 255,
                glow || 0);
    }
    for(var t = 0; t < m.tris; t++){
      this.i.push(base + d.idx[t * 3], base + d.idx[t * 3 + 2], base + d.idx[t * 3 + 1]);
    }
    return this;
  };

  /* 沿一条折线扫出来的管子：每个点一个半径，环与环之间顶点连续，法线按径向给。
     四肢用它做就是一整根带关节的曲面，不再是"两截锥 + 一个球"接起来的
     （两截锥在肘/膝处法线是断的，转身时能看到一圈折痕）。 */
  Mesh.prototype.loft = function(path, radii, seg, cell, col, glow, cap, ao){
    var q = uv(cell), n = path.length;
    seg = Math.max(6, Math.round((seg || 10) * TESS));
    var fr = [];
    for(var i = 0; i < n; i++){
      var p0 = path[Math.max(0, i - 1)], p1 = path[Math.min(n - 1, i + 1)];
      var tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      var rx = 0, ry = 0, rz = 1;
      if(Math.abs(tz) > 0.9){ rx = 1; ry = 0; rz = 0; }
      var ux = ty * rz - tz * ry, uy = tz * rx - tx * rz, uz = tx * ry - ty * rx;
      var ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      var vx = uy * tz - uz * ty, vy = uz * tx - ux * tz, vz = ux * ty - uy * tx;
      fr.push([ux, uy, uz, vx, vy, vz, tx, ty, tz]);
    }
    var start = this.n;
    for(var i2 = 0; i2 < n; i2++){
      var P0 = path[i2], R = radii[i2], F = fr[i2];
      for(var k = 0; k < seg; k++){
        var a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        var nx = F[0] * ca + F[3] * sa, ny = F[1] * ca + F[4] * sa, nz = F[2] * ca + F[5] * sa;
        var u = q.u0 + (q.u1 - q.u0) * (k / seg);
        var v = q.v0 + (q.v1 - q.v0) * (i2 / (n - 1));
        var sh = 1;
        if(ao){
          if(ao.ring) sh *= ao.ring[i2] === undefined ? 1 : ao.ring[i2];
          if(ao.dir){
            var dp = nx * ao.dir[0] + ny * ao.dir[1] + nz * ao.dir[2];
            if(dp > 0) sh *= 1 - (ao.depth || 0.30) * Math.min(1, dp);
          }
        }
        this.vert(P0[0] + nx * R, P0[1] + ny * R, P0[2] + nz * R, nx, ny, nz,
                  u, v, col[0] * sh, col[1] * sh, col[2] * sh, glow);
      }
    }
    for(var i3 = 0; i3 < n - 1; i3++){
      for(var k2 = 0; k2 < seg; k2++){
        var A = start + i3 * seg + k2;
        var B = start + i3 * seg + (k2 + 1) % seg;
        var C = start + (i3 + 1) * seg + (k2 + 1) % seg;
        var D = start + (i3 + 1) * seg + k2;
        this.i.push(A, C, B, A, D, C);
      }
    }
    if(cap !== false){
      [-1, 1].forEach(function(side){
        var idx = side < 0 ? 0 : n - 1;
        var Pt = path[idx], F = fr[idx], R = radii[idx];
        var c0 = this.n;
        var nyy = F[1] * side, nxx = F[0] * side, nzz = F[2] * side;
        this.vert(Pt[0], Pt[1], Pt[2], nxx, nyy, nzz, (q.u0 + q.u1) / 2, side < 0 ? q.v0 : q.v1,
                  col[0], col[1], col[2], glow);
        for(var k3 = 0; k3 < seg; k3++){
          var a3 = k3 / seg * Math.PI * 2 * side, c3 = Math.cos(a3), s3 = Math.sin(a3);
          this.vert(Pt[0] + (F[0] * c3 + F[3] * s3) * R, Pt[1] + (F[1] * c3 + F[4] * s3) * R,
                    Pt[2] + (F[2] * c3 + F[5] * s3) * R, nxx, nyy, nzz,
                    q.u0 + (q.u1 - q.u0) * (k3 / seg), side < 0 ? q.v0 : q.v1,
                    col[0], col[1], col[2], glow);
        }
        for(var k4 = 0; k4 < seg; k4++){
          var n1 = c0 + 1 + k4, n2 = c0 + 1 + (k4 + 1) % seg;
          if(side < 0) this.i.push(c0, n1, n2); else this.i.push(c0, n2, n1);
        }
      }, this);
    }
    return this;
  };

  /* 三点的二次贝塞尔 + 半径插值，用来把"肩-肘-腕""踝-膝-髋"变成一条光滑的管线 */
  function limb(a, b, c, r0, r1, r2, n){
    var pts = [], rads = [];
    n = n || 9;
    for(var i = 0; i < n; i++){
      var t = i / (n - 1), it = 1 - t;
      pts.push([it * it * a[0] + 2 * it * t * b[0] + t * t * c[0],
                it * it * a[1] + 2 * it * t * b[1] + t * t * c[1],
                it * it * a[2] + 2 * it * t * b[2] + t * t * c[2]]);
      rads.push(it * it * r0 + 2 * it * t * r1 + t * t * r2);
    }
    return [pts, rads];
  }

  /* 椭球，cut<1 只留上半（做头发、帽子） */
  Mesh.prototype.sphere = function(cx, cy, cz, rx, ry, rz, seg, rings, cell, col, glow, cut){
    var q = uv(cell);
    seg = Math.max(8, Math.round((seg || 12) * TESS));
    rings = Math.max(4, Math.round((rings || 6) * TESS));
    cut = (cut === undefined) ? 1 : cut;
    var vStart = Math.acos(1 - 2 * cut), vEnd = 0;   /* cut=1 整颗，cut=0.5 只留上半 */

    for(var i = 0; i < rings; i++){
      var v0 = vStart + (vEnd - vStart) * (i / rings);
      var v1 = vStart + (vEnd - vStart) * ((i + 1) / rings);
      for(var j = 0; j < seg; j++){
        var u0 = j / seg * Math.PI * 2, u1 = (j + 1) / seg * Math.PI * 2;
        var pts = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        var i0 = this.n;
        /* 经纬 UV：u 绕一圈连续、v 从顶到底连续，换成贴图只贴一次，不再是每段复制一整张 */
        var uk0 = q.u0 + (q.u1 - q.u0) * (j / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((j + 1) / seg);
        var vk0 = q.v0 + (q.v1 - q.v0) * (i / rings), vk1 = q.v0 + (q.v1 - q.v0) * ((i + 1) / rings);
        for(var m = 0; m < 4; m++){
          var uu = pts[m][0], vv = pts[m][1];
          var nx = Math.cos(uu) * Math.sin(vv), ny = Math.cos(vv), nz = Math.sin(uu) * Math.sin(vv);
          this.vert(cx + nx * rx, cy + ny * ry, cz + nz * rz,
                    nx / rx, ny / ry, nz / rz,
                    m === 0 || m === 3 ? uk0 : uk1,
                    m < 2 ? vk0 : vk1,
                    col[0], col[1], col[2], glow);
        }
        this.i.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
      }
    }
    return this;
  };

  /* 头：一整张连续曲面（椭球 + 位移场），不是一堆球叠起来。
     以前颅骨、面中、下颌、颧骨、眉弓、太阳穴各是一颗独立球，每颗球边界上的法线是断的，
     近看是一块块"贴片"，侧看还会从轮廓上戳出尖。现在眉骨、眼窝、鼻梁、颧骨、下巴
     都是这张面自己鼓出来/凹进去的，法线由相邻顶点差分求，过渡天然连续。 */
  Mesh.prototype.headShell = function(cx, cy, cz, rx, ry, rz, seg, rings, cell, col, glow, shape, ang, mod){
    var q = uv(cell), ca = Math.cos(ang || 0), sa = Math.sin(ang || 0);
    seg = Math.max(16, Math.round((seg || 24) * TESS));
    rings = Math.max(10, Math.round((rings || 14) * TESS));
    var self = this;
    function P(uu, vv){
      var nx = Math.cos(uu) * Math.sin(vv), ny = Math.cos(vv), nz = Math.sin(uu) * Math.sin(vv);
      var x = nx * rx, y = ny * ry, z = nz * rz;
      if(shape){ var d = shape(nx, ny, nz); if(d){ x += d[0]; y += d[1]; z += d[2]; } }
      return [x, y, z];
    }
    var du = Math.PI * 2 / seg, dv = Math.PI / rings;
    for(var i = 0; i < rings; i++){
      var v0 = i * dv, v1 = (i + 1) * dv;
      var vk0 = q.v0 + (q.v1 - q.v0) * (i / rings), vk1 = q.v0 + (q.v1 - q.v0) * ((i + 1) / rings);
      for(var j = 0; j < seg; j++){
        var u0 = j * du, u1 = (j + 1) * du;
        var uk0 = q.u0 + (q.u1 - q.u0) * (j / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((j + 1) / seg);
        var i0 = this.n;
        var cn = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        for(var m = 0; m < 4; m++){
          var uu = cn[m][0], vv = cn[m][1];
          var p = P(uu, vv);
          /* 法线：参数空间差分（位移场的高低会直接体现在明暗上） */
          var a = P(uu + du * 0.30, vv), b = P(uu - du * 0.30, vv);
          var c = P(uu, Math.min(Math.PI - 0.002, vv + dv * 0.30)), d2 = P(uu, Math.max(0.002, vv - dv * 0.30));
          var tx = a[0] - b[0], ty = a[1] - b[1], tz = a[2] - b[2];
          var sx = c[0] - d2[0], sy = c[1] - d2[1], sz = c[2] - d2[2];
          var nX = ty * sz - tz * sy, nY = tz * sx - tx * sz, nZ = tx * sy - ty * sx;
          var nl = Math.sqrt(nX * nX + nY * nY + nZ * nZ) || 1;
          nX /= nl; nY /= nl; nZ /= nl;
          if(p[0] * nX + p[1] * nY + p[2] * nZ < 0){ nX = -nX; nY = -nY; nZ = -nZ; }
          /* 跟着人物朝向转：以前五官全钉在 +z 上，人一转身，眼珠子转了鼻子没转 */
          var mc = mod ? mod(+((Math.cos(uu) * Math.sin(vv)).toFixed(4)), +(Math.cos(vv).toFixed(4)), +((Math.sin(uu) * Math.sin(vv)).toFixed(4))) : null;
          this.vert(cx + p[0] * ca - p[2] * sa, cy + p[1], cz + p[0] * sa + p[2] * ca,
                    nX * ca - nZ * sa, nY, nX * sa + nZ * ca,
                    m === 0 || m === 3 ? uk0 : uk1, m < 2 ? vk0 : vk1,
                    mc ? col[0] * mc[0] : col[0], mc ? col[1] * mc[1] : col[1], mc ? col[2] * mc[2] : col[2], glow);
        }
        this.i.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
      }
    }
    return this;
  };

  /* 脸的位移场：全部用高斯团，叠加出来是连续起伏，不会出硬边 */
  function headShape(rx, ry, rz, opt){
    var ghost = opt.eyeball === false;
    function g(x, s){ var t = x / s; return Math.exp(-t * t); }
    return function(nx, ny, nz){
      var f = nz * nz;                       /* 只在前半面，转到后脑自然消失 */
      if(f < 0.0005) return null;
      var dz = 0;
      dz += 0.012 * g(ny - 0.24, 0.13) * g(nx, 0.44);                      /* 眉弓 */
      dz -= (ghost ? 0.030 : 0.021) * (g(nx - 0.34, 0.145) + g(nx + 0.34, 0.145)) * g(ny - 0.08, 0.130); /* 眼窝 */
      dz += 0.020 * g(nx, 0.135) * g(ny + 0.04, 0.125);                    /* 鼻梁 */
      dz += 0.017 * g(nx, 0.19) * g(ny + 0.30, 0.10);                      /* 鼻头 */
      dz += 0.011 * (g(nx - 0.50, 0.19) + g(nx + 0.50, 0.19)) * g(ny + 0.09, 0.17); /* 颧骨 */
      dz -= 0.010 * (g(nx - 0.58, 0.16) + g(nx + 0.58, 0.16)) * g(ny + 0.36, 0.15); /* 颊窝 */
      dz -= 0.011 * g(nx, 0.27) * g(ny + 0.52, 0.10);                      /* 嘴 */
      dz += 0.013 * g(nx, 0.22) * g(ny + 0.74, 0.13);                      /* 下巴 */
      var k = dz * f;
      /* 下颌收窄：往下把脸收成下巴。不收的话整颗头就是个蛋，直接卡在领子上，看着没下巴 */
      var t = Math.max(0, (-ny - 0.26) / 0.74);
      var sh = 1 - 0.50 * t * t;
      return [nx * (rx * (sh - 1) + k * 0.55), ny * k * 0.25, nz * (rz * (sh - 1)) + k];
    };
  }

  /* 车削体：prof = [[y, r], ...] 自下而上。
     mod(a, t) 可选：按角度 a（弧度）和轮廓进度 t（0..1）给半径乘一个系数，用来做裙褶、发丝起伏 */
  Mesh.prototype.lathe = function(cx, cz, prof, seg, cell, col, glow, mod){
    var q = uv(cell), n = prof.length;
    seg = Math.max(6, Math.round((seg || 16) * TESS));
    for(var p = 0; p < n - 1; p++){
      var p0 = prof[p], p1 = prof[p + 1];
      var dy = p1[0] - p0[0], dr = p1[1] - p0[1];
      var L = Math.sqrt(dy * dy + dr * dr) || 1;
      var ny = -dr / L;
      var v0 = q.v0 + (q.v1 - q.v0) * (p / (n - 1));
      var v1 = q.v0 + (q.v1 - q.v0) * ((p + 1) / (n - 1));
      for(var k = 0; k < seg; k++){
        var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
        /* 柱面 UV：u 沿圆周连续走一格，不再每段都把整格贴图复制一遍（裙子 30 段 = 贴图绕 30 次的老问题） */
        var uk0 = q.u0 + (q.u1 - q.u0) * (k / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((k + 1) / seg);
        var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        var r00 = p0[1], r01 = p0[1], r10 = p1[1], r11 = p1[1];
        if(mod){
          var t1p = (p + 1) / (n - 1), t0p = p / (n - 1);
          /* 半径按"角度"取值而不是按"段"取值：相邻两段的接缝处取到同一个半径，
             裙子褶子才不会裂出一条条黑缝（以前每段取中角，缝隙漏底色） */
          r00 = p0[1] * mod(a0, t0p); r01 = p0[1] * mod(a1, t0p);
          r10 = p1[1] * mod(a0, t1p); r11 = p1[1] * mod(a1, t1p);
        }
        var i0 = this.n;
        this.vert(cx + c0 * r00, p0[0], cz + s0 * r00, c0 * dy / L, ny, s0 * dy / L, uk0, v0, col[0],col[1],col[2], glow);
        this.vert(cx + c1 * r01, p0[0], cz + s1 * r01, c1 * dy / L, ny, s1 * dy / L, uk1, v0, col[0],col[1],col[2], glow);
        this.vert(cx + c1 * r11, p1[0], cz + s1 * r11, c1 * dy / L, ny, s1 * dy / L, uk1, v1, col[0],col[1],col[2], glow);
        this.vert(cx + c0 * r10, p1[0], cz + s0 * r10, c0 * dy / L, ny, s0 * dy / L, uk0, v1, col[0],col[1],col[2], glow);
        this.i.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
      }
    }
    var top = prof[n - 1];
    if(top[1] > 0.0005){
      for(var kt = 0; kt < seg; kt++){
        var ta = kt / seg * Math.PI * 2, tb = (kt + 1) / seg * Math.PI * 2, t1 = this.n;
        this.vert(cx, top[0], cz, 0,1,0, q.u0, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(tb) * top[1], top[0], cz + Math.sin(tb) * top[1], 0,1,0, q.u1, q.v0, col[0],col[1],col[2], glow);
        this.vert(cx + Math.cos(ta) * top[1], top[0], cz + Math.sin(ta) * top[1], 0,1,0, q.u0, q.v1, col[0],col[1],col[2], glow);
        this.i.push(t1, t1 + 2, t1 + 1);
      }
    }

    return this;
  };

  /* 会跟着人转向的盒子：给戒尺、卷子这种本来就是方的东西用 */
  Mesh.prototype.rotBox = function(cx, cz, ang, ox, oy, oz, w, h, d, cell, col, glow){
    var q = uv(cell), ca = Math.cos(ang), sa = Math.sin(ang);
    /* ox/oz 是相对中心的偏移（局部坐标，跟着 ang 转），以前忽略了，带上 */
    cx += ox * ca - oz * sa; cz += ox * sa + oz * ca;
    function W(lx, ly, lz){
      return [cx + lx * ca - lz * sa, oy + ly, cz + lx * sa + lz * ca];
    }
    function N(lx, lz){ return [lx * ca - lz * sa, 0, lx * sa + lz * ca]; }
    var hw = w / 2, hd = d / 2;
    var A = W(-hw, 0,  hd), B = W( hw, 0,  hd), C = W( hw, 0, -hd), D = W(-hw, 0, -hd);
    var A2 = W(-hw, h,  hd), B2 = W( hw, h,  hd), C2 = W( hw, h, -hd), D2 = W(-hw, h, -hd);
    function P(p, n){ return [p[0], p[1], p[2], n[0], n[1], n[2]]; }
    var nF = N(0, 1), nB = N(0, -1), nL = N(-1, 0), nR = N(1, 0);
    this.quad(P(A,nB), P(B,nB), P(B2,nB), P(A2,nB), q, col, glow);
    this.quad(P(B,nF), P(C,nF), P(C2,nF), P(B2,nF), q, col, glow);
    this.quad(P(C,nR), P(D,nR), P(D2,nR), P(C2,nR), q, col, glow);
    this.quad(P(D,nL), P(A,nL), P(A2,nL), P(D2,nL), q, col, glow);
    this.quad(P(A2,[0,1,0]), P(B2,[0,1,0]), P(C2,[0,1,0]), P(D2,[0,1,0]), q, col, glow);
    this.quad(P(D,[0,-1,0]), P(C,[0,-1,0]), P(C2,[0,-1,0]), P(D2,[0,-1,0]), q, col, glow);
    return this;
  };

  /* 任意两点之间的锥形段：四肢带关节、手指、一缕头发都用它 */
  Mesh.prototype.seg = function(x0, y0, z0, x1, y1, z1, r0, r1, seg, cell, col, glow){
    seg = Math.max(4, Math.round((seg || 6) * TESS));
    var q = uv(cell);
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
    var ax = dx / len, ay = dy / len, az = dz / len;
    var ux = 0, uy = 1, uz = 0;
    if(Math.abs(ay) > 0.93){ ux = 1; uy = 0; uz = 0; }
    var bx = uy * az - uz * ay, by = uz * ax - ux * az, bz = ux * ay - uy * ax;
    var bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1; bx /= bl; by /= bl; bz /= bl;
    var cxx = ay * bz - az * by, cyy = az * bx - ax * bz, czz = ax * by - ay * bx;
    seg = seg || 8;
    var sl = (r1 - r0) / len, ns = 1 / Math.sqrt(1 + sl * sl);
    for(var k = 0; k < seg; k++){
      var a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      var ca0 = Math.cos(a0), sa0 = Math.sin(a0), ca1 = Math.cos(a1), sa1 = Math.sin(a1);
      var n0x = bx * ca0 + cxx * sa0, n0y = by * ca0 + cyy * sa0, n0z = bz * ca0 + czz * sa0;
      var n1x = bx * ca1 + cxx * sa1, n1y = by * ca1 + cyy * sa1, n1z = bz * ca1 + czz * sa1;
      var i0 = this.n;
      var uk0 = q.u0 + (q.u1 - q.u0) * (k / seg), uk1 = q.u0 + (q.u1 - q.u0) * ((k + 1) / seg);
      this.vert(x0 + n0x * r0, y0 + n0y * r0, z0 + n0z * r0, (n0x - ax * sl) * ns, (n0y - ay * sl) * ns, (n0z - az * sl) * ns, uk0, q.v0, col[0], col[1], col[2], glow);
      this.vert(x0 + n1x * r0, y0 + n1y * r0, z0 + n1z * r0, (n1x - ax * sl) * ns, (n1y - ay * sl) * ns, (n1z - az * sl) * ns, uk1, q.v0, col[0], col[1], col[2], glow);
      this.vert(x1 + n1x * r1, y1 + n1y * r1, z1 + n1z * r1, (n1x - ax * sl) * ns, (n1y - ay * sl) * ns, (n1z - az * sl) * ns, uk1, q.v1, col[0], col[1], col[2], glow);
      this.vert(x1 + n0x * r1, y1 + n0y * r1, z1 + n0z * r1, (n0x - ax * sl) * ns, (n0y - ay * sl) * ns, (n0z - az * sl) * ns, uk0, q.v1, col[0], col[1], col[2], glow);
      this.i.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
    }
    return this;
  };

  function upload(mesh){
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    var idx = (mesh.v.length / 12 > 65535) ? new Uint32Array(mesh.i) : new Uint16Array(mesh.i);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { vb: buf, ib: ib, count: mesh.i.length, big: idx.BYTES_PER_ELEMENT === 4 };
  }

  /* ---------------- 着色器 ---------------- */
  var VS = [
    'attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aUv; attribute vec3 aTint; attribute float aGlow;',
    'uniform mat4 uProj; uniform mat4 uView;',
    'varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vT; varying float vG;',
    'void main(){',
    '  vW = aPos; vN = aNrm; vUv = aUv; vT = aTint; vG = aGlow;',
    '  gl_Position = uProj * uView * vec4(aPos, 1.0);',
    '}'
  ].join('\n');
  function fsSrc(deriv){
    return [
    deriv ? '#extension GL_OES_standard_derivatives : enable' : '',
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vT; varying float vG;',
    'uniform sampler2D uTex; uniform sampler2D uCharTex; uniform float uCharOn;',
    'uniform vec3 uCam; uniform vec3 uAmb;',
    'uniform vec3 uLPos[4]; uniform vec3 uLCol[4]; uniform float uLRange[4];',
    'uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;',
    'uniform sampler2D uShTex; uniform mat4 uLVP; uniform float uShOn; uniform float uShIdx;',
    'uniform sampler2D uNrm; uniform float uNrmOn; uniform float uNrmStr; uniform float uNrmChar;',
    /* 用屏幕导数现场搭一套切空间，几何不需要额外的切线属性 */
    'vec3 nrmBump(vec3 n, vec2 tuv){',
    '  vec3 tn = texture2D(uNrm, tuv).rgb * 2.0 - 1.0;',
    '  tn.xy *= uNrmStr;',
    '  vec3 dp1 = dFdx(vW), dp2 = dFdy(vW);',
    '  vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);',
    '  vec3 dpx = cross(dp2, n) * du1.x + cross(n, dp1) * du2.x;',
    '  vec3 dpy = cross(dp2, n) * du1.y + cross(n, dp1) * du2.y;',
    '  float im = inversesqrt(max(dot(dpx, dpx), dot(dpy, dpy)) + 1e-12);',
    '  vec3 nn = dpx * im * tn.x + dpy * im * tn.y + n * tn.z;',
    '  float l2 = dot(nn, nn);',
    '  return l2 > 0.02 ? nn * inversesqrt(l2) : n;',
    '}',
    /* 手电的 PCF 阴影：3x3，偏移随法线斜率放大，减少自阴影条纹 */
    'float shadowAt(vec3 p, float ndl){',
    '  vec4 lp = uLVP * vec4(p, 1.0);',
    '  if(lp.w <= 0.02) return 1.0;',
    '  vec3 q = lp.xyz / lp.w;',
    '  if(q.x < -0.99 || q.x > 0.99 || q.y < -0.99 || q.y > 0.99 || q.z > 0.998) return 1.0;',
    '  vec2 t2 = q.xy * 0.5 + 0.5;',
    '  float z = q.z * 0.5 + 0.5;',
    '  float bias = 0.0030 - 0.0022 * ndl;',
    '  float s = 0.0;',
    '  for(int j = -1; j <= 1; j++){',
    '    for(int i = -1; i <= 1; i++){',
    '      float d = texture2D(uShTex, t2 + vec2(float(i), float(j)) * 0.0021).r;',
    '      s += (z - bias <= d) ? 1.0 : 0.0;',
    '    }',
    '  }',
    '  return s / 9.0;',
    '}',
    /* 只压高光的软膝：0.55 以下原样不动（暗部不会发灰），之上滚降 */
    'vec3 knee(vec3 c){',
    '  vec3 h = max(c - 0.55, 0.0);',
    '  return min(c, vec3(0.55)) + h / (1.0 + h * 1.9);',
    '}',
    'void main(){',
    '  vec4 tex = uCharOn > 0.5 ? texture2D(uCharTex, vUv) * 2.0 : texture2D(uTex, vUv);',
    '  vec3 base = tex.rgb * vT;',
    '  vec3 n = normalize(vN);',
    deriv ? '  if(uNrmOn > 0.5) n = nrmBump(n, vUv);' : '',
    '  vec3 acc = uAmb;',
    '  for(int i = 0; i < 4; i++){',
    '    vec3 d = uLPos[i] - vW;',
    '    float dist = length(d) + 0.0001;',
    '    float att = clamp(1.0 - dist / max(uLRange[i], 0.001), 0.0, 1.0);',
    '    att = pow(att, 1.45);',
    '    float ndl = max(dot(n, d / dist), 0.0);',
    '    float sh = 1.0;',
    '    if(uShOn > 0.5 && abs(float(i) - uShIdx) < 0.5) sh = shadowAt(vW, ndl);',
    '    sh = mix(1.0, sh, 0.93);',
    '    acc += uLCol[i] * att * (0.24 + 0.76 * ndl) * sh;',
    '    vec3 hv = normalize(d / dist + normalize(uCam - vW));',
    '    float sd = max(dot(n, hv), 0.0); sd *= sd; sd *= sd; sd *= sd;',
    '    acc += uLCol[i] * att * sd * 0.55 * sh;',
    '  }',
    '  /* 边缘的一线冷光：让圆的东西看着是圆的，不是平的 */',
    '  float rf = 1.0 - max(dot(n, normalize(uCam - vW)), 0.0); rf *= rf;',
    '  acc += vec3(0.20, 0.30, 0.46) * rf * 0.30;',
    '  vec3 col = base * acc;',
    '  col += base * vG * 2.2;',
    '  float fg = smoothstep(uFogNear, uFogFar, length(vW - uCam));',
    '  col = mix(col, uFogCol, fg);',
    '  /* 胶片曲线：压住高光、把暗部拉开层次（不套 gamma，材质色本来就在 sRGB 域） */',
    '  col = knee(col * 1.04);',
    '  gl_FragColor = vec4(col, tex.a);',
    '}'
    ].join('\n');
  }
  /* ---------------- 体积光：手电在雾里的光柱 ---------------- */
  var QVS = [
    'attribute vec2 aP; varying vec2 vUv;',
    'void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }'
  ].join('\n');
  var SFS = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform vec3 uCamPos, uRight, uUp, uFwd, uLightCol, uLightPos;',
    'uniform float uTanFov, uAspect, uLightRange, uMaxDist, uStr;',
    'uniform mat4 uLVP; uniform sampler2D uShTex;',
    'void main(){',
    '  vec2 nd = vUv * 2.0 - 1.0;',
    '  vec3 dir = normalize(uFwd + uRight * (nd.x * uTanFov * uAspect) + uUp * (nd.y * uTanFov));',
    '  float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);',
    '  float acc = 0.0;',
    '  float st = uMaxDist / 20.0;',
    '  for(int i = 0; i < 20; i++){',
    '    float tt = (float(i) + j) * st;',
    '    vec3 p = uCamPos + dir * tt;',
    '    float vis = 0.0;',
    '    vec4 lp = uLVP * vec4(p, 1.0);',
    '    if(lp.w > 0.05){',
    '      vec3 q = lp.xyz / lp.w;',
    '      if(abs(q.x) < 0.985 && abs(q.y) < 0.985 && q.z < 0.996){',
    '        float d = texture2D(uShTex, q.xy * 0.5 + 0.5).r;',
    '        vis = ((q.z * 0.5 + 0.5) - 0.0045 <= d) ? 1.0 : 0.0;',
    '      }',
    '    }',
    '    float dd = distance(p, uLightPos);',
    '    float att = clamp(1.0 - dd / uLightRange, 0.0, 1.0);',
    '    acc += vis * att * att * st;',
    '  }',
    '  gl_FragColor = vec4(uLightCol * acc * uStr, 1.0);',
    '}'
  ].join('\n');
  var PFS = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform sampler2D uScene, uShaft;',
    'void main(){',
    '  vec3 c = texture2D(uScene, vUv).rgb;',
    '  vec3 s = texture2D(uShaft, vUv).rgb;',
    '  gl_FragColor = vec4(c + s, 1.0);',
    '}'
  ].join('\n');

  /* 阴影 pass 专用的极简程序：只写深度 */
  var DVS = [
    'attribute vec3 aPos; uniform mat4 uLVP;',
    'void main(){ gl_Position = uLVP * vec4(aPos, 1.0); }'
  ].join('\n');
  var DFS = [
    'precision mediump float;',
    'void main(){ gl_FragColor = vec4(1.0); }'
  ].join('\n');

  function compile(type, src){
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function init(cv){
    canvas = cv;
    ok = false;
    try{
      gl = cv.getContext('webgl', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: false })
        || cv.getContext('experimental-webgl');
    }catch(e){ gl = null; }
    if(!gl) return false;
    try{
      EXT_DERIV = gl.getExtension('OES_standard_derivatives');
      var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, fsSrc(!!EXT_DERIV));
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      prog.aPos = gl.getAttribLocation(prog, 'aPos');
      prog.aNrm = gl.getAttribLocation(prog, 'aNrm');
      prog.aUv  = gl.getAttribLocation(prog, 'aUv');
      prog.aTint= gl.getAttribLocation(prog, 'aTint');
      prog.aGlow= gl.getAttribLocation(prog, 'aGlow');
      prog.u = {};
      ['uProj','uView','uTex','uCam','uAmb','uFogCol','uFogNear','uFogFar','uShTex','uLVP','uShOn','uShIdx','uNrm','uNrmOn','uNrmStr','uNrmChar','uCharTex','uCharOn'].forEach(function(n){
        prog.u[n] = gl.getUniformLocation(prog, n);
      });
      /* 阴影用的深度程序 */
      var dvs = compile(gl.VERTEX_SHADER, DVS), dfs = compile(gl.FRAGMENT_SHADER, DFS);
      progD = gl.createProgram();
      gl.attachShader(progD, dvs); gl.attachShader(progD, dfs); gl.linkProgram(progD);
      if(!gl.getProgramParameter(progD, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(progD));
      progD.aPos = gl.getAttribLocation(progD, 'aPos');
      progD.uLVP = gl.getUniformLocation(progD, 'uLVP');
      initShadow();
      initPost();
      prog.uLPos = []; prog.uLCol = []; prog.uLRange = [];
      for(var i = 0; i < 4; i++){
        prog.uLPos.push(gl.getUniformLocation(prog, 'uLPos[' + i + ']'));
        prog.uLCol.push(gl.getUniformLocation(prog, 'uLCol[' + i + ']'));
        prog.uLRange.push(gl.getUniformLocation(prog, 'uLRange[' + i + ']'));
      }
      atlasTex = makeAtlas();
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.clearColor(0.012, 0.018, 0.026, 1);
      ok = true;
      loadCharTextures();
      loadEnvTextures();
    }catch(e){
      ok = false;
      if(window.console) console.warn('[ENG3D] init failed', e);
    }
    return ok;
  }

  function resize(w, h, ratio){
    if(!ok) return;
    dpr = ratio || 1;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    gl.viewport(0, 0, canvas.width, canvas.height);
    if(POST_OK) makeTargets();
  }

  /* ---------------- 离屏目标 + 体积光/合成程序 ---------------- */
  function initPost(){
    POST_OK = false;
    try{
      var qs = compile(gl.VERTEX_SHADER, QVS);
      shaftProg = gl.createProgram();
      gl.attachShader(shaftProg, qs); gl.attachShader(shaftProg, compile(gl.FRAGMENT_SHADER, SFS));
      gl.linkProgram(shaftProg);
      if(!gl.getProgramParameter(shaftProg, gl.LINK_STATUS)) return;
      postProg = gl.createProgram();
      gl.attachShader(postProg, qs); gl.attachShader(postProg, compile(gl.FRAGMENT_SHADER, PFS));
      gl.linkProgram(postProg);
      if(!gl.getProgramParameter(postProg, gl.LINK_STATUS)) return;
      shaftProg.aP = gl.getAttribLocation(shaftProg, 'aP');
      postProg.aP = gl.getAttribLocation(postProg, 'aP');
      ['uCamPos','uRight','uUp','uFwd','uLightCol','uLightPos','uTanFov','uAspect','uLightRange','uMaxDist','uStr','uLVP','uShTex'].forEach(function(n){
        shaftProg.u = shaftProg.u || {}; shaftProg.u[n] = gl.getUniformLocation(shaftProg, n);
      });
      ['uScene','uShaft'].forEach(function(n){
        postProg.u = postProg.u || {}; postProg.u[n] = gl.getUniformLocation(postProg, n);
      });
      quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      sceneTex = gl.createTexture();
      sceneFBO = gl.createFramebuffer();
      sceneDepth = gl.createRenderbuffer();
      shaftTex = gl.createTexture();
      shaftFBO = gl.createFramebuffer();
      makeTargets();
      POST_OK = true;
    }catch(e){ POST_OK = false; if(window.console) console.warn('[ENG3D] post failed', e); }
  }

  function makeTex(t){
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function makeTargets(){
    if(!POST_OK && !sceneFBO) return;
    var w = canvas.width, h = canvas.height;
    makeTex(sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sceneDepth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE){ POST_OK = false; }
    shaftW = Math.max(1, w >> 2); shaftH = Math.max(1, h >> 2);
    makeTex(shaftTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, shaftW, shaftH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shaftFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shaftTex, 0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE){ POST_OK = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  }
  function drawQuad(prog){
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(prog.aP);
    gl.vertexAttribPointer(prog.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------------- 场景：由地图生成 ---------------- */
  var FURN3D = {
    desk:   { h: 0.40, cell: 'wood',      col: [1.0, 1.0, 1.0],  leg: true },
    board:  { h: 0.52, cell: 'blackboard',col: [1.0, 1.0, 1.0],  wall: true },
    locker: { h: 0.92, cell: 'metal',     col: [1.0, 1.0, 1.0] },
    shelf:  { h: 0.80, cell: 'wood',      col: [0.86, 0.82, 0.76] },
    counter:{ h: 0.44, cell: 'wood',      col: [0.9, 0.86, 0.8] },
    bench:  { h: 0.20, cell: 'wood',      col: [0.9, 0.86, 0.8] },
    plant:  { h: 0.34, cell: 'noise',     col: [0.4, 0.62, 0.4] },
    stairs: { h: 0.06, cell: 'concrete',  col: [1, 1, 1] },
    puddle: { h: 0.005,cell: 'noise',     col: [0.3, 0.38, 0.45] }
  };
  var ROOM_TINT = {
    '自习室 A':[1.0, 1.0, 1.0], '自习室 B':[1.0, 1.0, 1.0],
    '教导处':[1.06, 1.0, 0.94], '主走廊':[0.94, 1.0, 1.04],
    '储物间':[0.86, 0.9, 0.94], '楼梯间':[0.9, 0.94, 0.98],
    '卫生间':[0.92, 1.02, 1.06], '门卫室':[1.04, 1.0, 0.96], '门厅':[1.0, 1.0, 1.04]
  };

  /* 半球方向表（切空间，z 为正 / 朝法线） */
  var AO_DIRS = [[0,0,1],[0.71,0,0.71],[-0.71,0,0.71],[0,0.71,0.71],[0,-0.71,0.71],
    [0.577,0.577,0.577],[-0.577,0.577,0.577],[0.577,-0.577,0.577],[-0.577,-0.577,0.577]];
  function bakeAO(mesh, HF){
    var v = mesh.v, n = v.length / 12;
    var R = 0.95, STEPS = 12, STEPL = R / STEPS;
    var W = W3, H = H3, ND = AO_DIRS.length;
    var aoLvl = { n: 0, sum: 0, min: 9, max: -9 };
    var tA = (window.performance && performance.now) ? performance.now() : 0;
    for(var k = 0; k < n; k++){
      var o = k * 12;
      var px = v[o], py = v[o + 1], pz = v[o + 2];
      var nx = v[o + 3], ny = v[o + 4], nz = v[o + 5];
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var ax = 0, ay = 1, az = 0;
      if(ny > 0.92 || ny < -0.92){ ax = 1; ay = 0; az = 0; }
      var tx = ay * nz - az * ny, ty = az * nx - ax * nz, tz = ax * ny - ay * nx;
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      var bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      var sum = 0;
      for(var di = 0; di < ND; di++){
        var D = AO_DIRS[di];
        var dx = tx * D[0] + bx * D[1] + nx * D[2];
        var dy = ty * D[0] + by * D[1] + ny * D[2];
        var dz = tz * D[0] + bz * D[1] + nz * D[2];
        var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= dl; dy /= dl; dz /= dl;
        if(dx * nx + dy * ny + dz * nz < 0.10){ sum += 1.0; continue; }   /* 背向的面自己不算遮挡 */
        var hit = 1.0;
        var sx = px + nx * 0.014 + dx * 0.02, sy = py + ny * 0.014 + dy * 0.02, sz = pz + nz * 0.014 + dz * 0.02;
        for(var st = 1; st <= STEPS; st++){
          var qx = sx + dx * STEPL * st, qy = sy + dy * STEPL * st, qz = sz + dz * STEPL * st;
          if(qy <= 0.0) continue;
          if(qx < 0 || qz < 0 || qx >= W || qz >= H) continue;
          if(qy < HF[(qz | 0) * W + (qx | 0)]){ hit = (st * STEPL) / R; break; }
        }
        /* 越近的遮挡越黑 */
        sum += hit * hit;
      }
      var ao = sum / ND;
      ao = 0.26 + 0.74 * Math.pow(ao, 0.80);
      if(aoLvl.n++){ aoLvl.sum += ao; if(ao < aoLvl.min) aoLvl.min = ao; if(ao > aoLvl.max) aoLvl.max = ao; }
      if(ao < 0.998){ v[o + 8] *= ao; v[o + 9] *= ao; v[o + 10] *= ao; }
    }
    if(window.__e3dbg) console.log('[AO] mean=' + (aoLvl.sum / aoLvl.n).toFixed(3) + ' min=' + aoLvl.min.toFixed(3) + ' max=' + aoLvl.max.toFixed(3) + '  ' + Math.round(((window.performance && performance.now ? performance.now() : 0) - tA)) + 'ms');
  }

  function buildWorld(data){
    if(!ok) return;
    W3 = data.W; H3 = data.H;
    var map = data.MAP, furn = data.FURN, rooms = data.ROOMS;
    var mesh = new Mesh();
    var solid = data.solid;

    function isSolid(x, z){
      if(x < 0 || z < 0 || x >= W3 || z >= H3) return true;    /* 地图外当实心，省掉外侧的面 */
      if(map[z].charAt(x) === '#') return true;
      return solid[z * W3 + x] === 1;
    }
    function roomAt(x, z){
      for(var i = 0; i < rooms.length; i++){
        var r = rooms[i];
        if(x >= r.x && x < r.x + r.w && z >= r.y && z < r.y + r.h) return r.name;
      }
      return null;
    }

    /* 地板：逐格铺（纹理自带砖缝），房间色调做区分 */
    for(var z = 0; z < H3; z++){
      for(var x = 0; x < W3; x++){
        if(isSolid(x, z)) continue;                     /* 墙里不铺地板：后面是暗的，不是又一条走廊 */
        var rn = roomAt(x, z);
        var t = ROOM_TINT[rn] || [1, 1, 1];
        var cell = (rn === '卫生间') ? 'tile' : ((rn === '楼梯间') ? 'concrete' : 'floor');
        var jitter = 0.42 + ((x * 7 + z * 13) % 5) * 0.026;
        mesh.floorQuad(x, z, CELLS[cell], [t[0] * jitter, t[1] * jitter, t[2] * jitter]);
      }
    }

    /* 墙：不再是"一个格子一个方块"。
       只沿贴着可走空间的那条边，立一块 0.10 厚的板：墙裙 + 白灰 + 踢脚线 + 顶部压边。
       板背后（实心格内部）什么都不建，地板也跳过 —— 从上方看就是一条黑影，墙一下子就薄了。 */
    var WT = 0.075;
    /* 每格只沿"贴着走廊"的那一面立一块 0.10 厚的板。
       端面(px/nx 或 pz/nz)一律不画，相邻两块正好对齐，不会有 z-fighting 的暗缝。 */
    for(var z2 = 0; z2 < H3; z2++){
      for(var x2 = 0; x2 < W3; x2++){
        if(!isSolid(x2, z2)) continue;
        var chw = map[z2].charAt(x2);
        if(chw === 'D' || chw === 'L' || chw === 'E') continue;   /* 门和校门单独建 */
        if(!isSolid(x2, z2 + 1)) wallPanel(x2, z2, 1, 1);
        if(!isSolid(x2, z2 - 1)) wallPanel(x2, z2, 1, 0);
        if(!isSolid(x2 + 1, z2)) wallPanel(x2, z2, 0, 1);
        if(!isSolid(x2 - 1, z2)) wallPanel(x2, z2, 0, 0);
      }
    }
    /* 一侧面墙板：ax=1 表示墙沿 x 展开（法线朝 ±z），ax=0 表示沿 z 展开（法线朝 ±x） */
    function wallPanel(x2, z2, ax, side, len){
      len = len || 1;
      var x, z, w, d, skip;
      var gj = 0.86 + (((x2 * 37 + z2 * 61) % 13) / 13) * 0.26;   /* 每块墙板微微不同，免得看出重复 */
      var cw = [gj, gj, gj * 0.99], cp = [gj * 1.02, gj * 1.0, gj * 0.96];
      if(ax === 1){
        w = len; d = WT;
        x = x2; z = side ? (z2 + 1 - WT) : z2;
        skip = { bottom: true, pz: !!side, nz: !side, px: true, nx: true };
      }else{
        w = WT; d = len;
        x = side ? (x2 + 1 - WT) : x2; z = z2;
        skip = { bottom: true, px: !!side, nx: !side, pz: true, nz: true };
      }
      /* 墙裙 */
      mesh.box(x, 0, z, w, 0.62, d, CELLS.wainscot, cw, skip);
      /* 上部：发黄的白灰，一直到接近天花板的高度 */
      mesh.box(x, 0.62, z, w, 0.84, d, CELLS.plaster, cp, skip);
      /* 踢脚线：只凸出 5mm，给墙脚一条暗边 */
      mesh.box(x - 0.004, 0, z - 0.004, w + 0.008, 0.075, d + 0.008, CELLS.concrete, [0.42, 0.44, 0.48], skip);
      /* 顶部压边：一条窄的暗边，不往外探 */
      mesh.box(x - 0.003, 1.435, z - 0.003, w + 0.006, 0.045, d + 0.006, CELLS.concrete, [0.26, 0.28, 0.31], skip);
    }

    /* 门：门套（两侧门梃 + 门楣）+ 一块只有 0.045 厚的门扇 + 门把手 + 合页。
       以前是一整个 0.88 见方的方块，看着像水泥墩子。 */
    var doors = data.DOORS || [];
    for(var di = 0; di < doors.length; di++){
      var dpos = doors[di];
      var isL = dpos.t === 'L';
      var dx = dpos.x, dz = dpos.z;
      var alongX = !(isSolid(dx - 1, dz) && isSolid(dx + 1, dz));   /* 左右都是墙 → 门面朝 z */
      var JT = 0.06;                                  /* 门梃宽 */
      var W0 = 0.07, W1 = 0.93;                       /* 洞口在格内的范围 */
      var leafCol = isL ? [0.80, 0.92, 1.0] : [0.72, 0.66, 0.60];
      var leafCell = isL ? CELLS.metal : CELLS.door;
      function box2(a0, a1, y0, y1, c0, c1, cell, col, gl){
        if(alongX) mesh.box(dx + a0, y0, dz + c0, a1 - a0, y1 - y0, c1 - c0, cell, col, { bottom: y0 <= 0.001 }, gl);
        else       mesh.box(dx + c0, y0, dz + a0, c1 - c0, y1 - y0, a1 - a0, cell, col, { bottom: y0 <= 0.001 }, gl);
      }
      /* 门套：两根立梃 + 门楣，厚度和墙板一样(0.075)，不再是一整个水泥墩子 */
      box2(0, JT, 0, 1.46, 0.4625, 0.5375, CELLS.wood, [0.60, 0.56, 0.52]);
      box2(1 - JT, 1, 0, 1.46, 0.4625, 0.5375, CELLS.wood, [0.60, 0.56, 0.52]);
      box2(0, 1, 1.40, 1.46, 0.4625, 0.5375, CELLS.wood, [0.58, 0.54, 0.50]);
      /* 洞口的内衬：把 0.85 深的门洞两侧和顶面用木料包起来，免得看见空腔 */
      box2(W0, W0 + 0.03, 0, 1.40, 0.075, 0.925, CELLS.wood, [0.52, 0.48, 0.44]);
      box2(W1 - 0.03, W1, 0, 1.40, 0.075, 0.925, CELLS.wood, [0.52, 0.48, 0.44]);
      box2(W0, W1, 1.372, 1.40, 0.075, 0.925, CELLS.wood, [0.50, 0.46, 0.42]);
      box2(W0, W1, 0, 0.012, 0.075, 0.925, CELLS.concrete, [0.34, 0.36, 0.38]);
      /* 门扇：只有 0.028 厚，插在门套中间 */
      box2(W0, W1, 0.02, 1.365, 0.4800, 0.5080, leafCell, leafCol);
      /* 门扇上的两块凹板 */
      box2(W0 + 0.075, W1 - 0.075, 0.10, 0.52, 0.4775, 0.4815, leafCell, isL ? [0.86, 0.94, 1.0] : [0.88, 0.86, 0.84]);
      box2(W0 + 0.075, W1 - 0.075, 0.62, 1.08, 0.4775, 0.4815, leafCell, isL ? [0.86, 0.94, 1.0] : [0.88, 0.86, 0.84]);
      /* 把手：横杆 + 圆头，贴近门面 */
      box2(W1 - 0.15, W1 - 0.05, 0.575, 0.60, 0.472, 0.480, CELLS.iron, [0.9, 0.92, 0.95]);
      box2(W1 - 0.175, W1 - 0.135, 0.555, 0.62, 0.456, 0.480, CELLS.iron, [0.95, 0.95, 1.0]);
      /* 三个合页 */
      for(var hg = 0; hg < 3; hg++){
        box2(W0 - 0.006, W0 + 0.016, 0.16 + hg * 0.42, 0.195 + hg * 0.42, 0.504, 0.512, CELLS.iron, [0.7, 0.72, 0.76]);
      }
      if(isL){
        /* 门禁读卡器：小红灯 */
        box2(W1 - 0.03, W1 + 0.02, 0.55, 0.67, 0.556, 0.578, CELLS.iron, [0.4, 0.4, 0.4]);
        box2(W1 - 0.02, W1 + 0.005, 0.595, 0.625, 0.578, 0.584, CELLS.chalk, [6.0, 0.35, 0.3], 3.0);
      }
    }

    /* 家具 */
    for(var fi = 0; fi < furn.length; fi++){
      var f = furn[fi];
      var spec = FURN3D[f.t];
      if(!spec) continue;
      var w = f.w, d = f.h, hh = spec.h;
      if(f.t === 'stairs'){
        /* 台阶：往北退的阶梯 */
        for(var st = 0; st < 6; st++){
          mesh.box(f.x, 0, f.y + st, w, 0.06 + st * 0.028, 1, CELLS.concrete, [1, 1, 1]);
        }
        continue;
      }
      if(f.t === 'puddle'){
        mesh.quad([f.x, 0.002, f.y + d, 0,1,0], [f.x + w, 0.002, f.y + d, 0,1,0],
                  [f.x + w, 0.002, f.y, 0,1,0], [f.x, 0.002, f.y, 0,1,0], uv(CELLS.noise), spec.col);
        continue;
      }
      if(f.t === 'board'){
        /* 黑板：木框 + 板面 + 粉笔槽 + 两根粉笔 + 板擦 */
        mesh.box(f.x, 0.36, f.y + 0.78, w, 0.52, 0.045, CELLS.wood, [0.72, 0.68, 0.62]);
        mesh.box(f.x + 0.05, 0.395, f.y + 0.775, w - 0.10, 0.415, 0.02, CELLS.noise, [0.10, 0.135, 0.125]);
        /* 板面上残留的粉笔痕：几道歪斜的字迹 */
        for(var ck = 0; ck < 5; ck++){
          var cy2 = 0.44 + ck * 0.072, cxw = 0.18 + ((ck * 37) % 11) * 0.06;
          mesh.box(f.x + 0.25 + ((ck * 53) % 17) * 0.05, cy2, f.y + 0.772, cxw, 0.011, 0.006, CELLS.chalk, [0.78, 0.80, 0.78], 0.16);
        }
        mesh.box(f.x - 0.01, 0.335, f.y + 0.70, w + 0.02, 0.035, 0.16, CELLS.wood, [0.80, 0.76, 0.70]);
        mesh.box(f.x + w * 0.30, 0.372, f.y + 0.74, 0.05, 0.012, 0.012, CELLS.chalk, [1.3, 1.3, 1.3], null, 0.4);
        mesh.box(f.x + w * 0.46, 0.372, f.y + 0.755, 0.045, 0.011, 0.011, CELLS.chalk, [1.3, 1.25, 1.2], null, 0.4);
        mesh.box(f.x + w * 0.62, 0.372, f.y + 0.735, 0.12, 0.03, 0.05, CELLS.cloth, [0.42, 0.30, 0.34]);
        continue;
      }
      if(f.t === 'desk'){
        /* 课桌：薄桌面 + 前挡板 + 四条钢腿 + 横撑 + 桌上卷子/书/笔 */
        var tx0 = f.x + (w - 1.30) * 0.5, tz0 = f.y + (d - 0.68) * 0.5;
        mesh.box(tx0, hh - 0.045, tz0, 1.30, 0.045, 0.68, CELLS.wood, [0.62, 0.51, 0.42], { bottom: true });
        /* 桌面前沿挡板 + 抽屉脸 */
        mesh.box(tx0 + 0.03, hh - 0.145, tz0 + 0.64, 1.24, 0.10, 0.02, CELLS.wood, [0.50, 0.41, 0.34]);
        mesh.box(tx0 + 0.22, hh - 0.128, tz0 + 0.655, 0.86, 0.062, 0.012, CELLS.wood, [0.44, 0.36, 0.30]);
        mesh.box(tx0 + 0.61, hh - 0.100, tz0 + 0.665, 0.08, 0.016, 0.014, CELLS.iron, [0.72, 0.74, 0.78]);
        var lg = 0.030;
        [[tx0 + 0.06, tz0 + 0.06], [tx0 + 1.30 - 0.09, tz0 + 0.06], [tx0 + 0.06, tz0 + 0.68 - 0.09], [tx0 + 1.30 - 0.09, tz0 + 0.68 - 0.09]].forEach(function(p2){
          mesh.box(p2[0], 0, p2[1], lg, hh - 0.05, lg, CELLS.iron, [0.52, 0.56, 0.60]);
        });
        mesh.box(tx0 + 0.08, hh - 0.15, tz0 + 0.10, 1.14, 0.020, 0.020, CELLS.iron, [0.48, 0.52, 0.56]);
        var seed = (f.x * 3 + f.y * 5) % 7;
        if(seed === 0 || seed === 3){
          mesh.quad([f.x + 0.25, hh + 0.002, f.y + 0.55, 0,1,0], [f.x + 0.85, hh + 0.002, f.y + 0.55, 0,1,0],
                    [f.x + 0.85, hh + 0.002, f.y + 0.20, 0,1,0], [f.x + 0.25, hh + 0.002, f.y + 0.20, 0,1,0], uv(CELLS.paper), [1, 1, 1]);
        }
        /* 桌上的一摞书 */
        if(seed === 1 || seed === 5){
          for(var bk = 0; bk < 3; bk++){
            mesh.box(f.x + 0.18 + bk * 0.006, hh + bk * 0.017, f.y + 0.22, 0.24, 0.014, 0.17,
                     CELLS.paper, bk === 1 ? [0.55, 0.45, 0.40] : [0.72, 0.78, 0.74]);
          }
        }
        /* 一支笔 */
        if(seed === 2){
          mesh.box(f.x + 0.40, hh + 0.002, f.y + 0.42, 0.008, 0.006, 0.12, CELLS.chalk, [1.2, 1.2, 1.25]);
        }
        /* 椅子：座位 + 靠背 + 四条腿，坐在桌子靠内侧一边 */
        var back = !isSolid(Math.floor(f.x + f.w / 2), Math.floor(f.y + d + 0.5)) ? 1 : -1;
        var cxp = f.x + f.w / 2, czp = (back > 0) ? (f.y + d + 0.02) : (f.y - 0.30);
        mesh.box(cxp - 0.15, 0.215, czp, 0.30, 0.032, 0.26, CELLS.wood, [0.66, 0.54, 0.44], { bottom: true });
        mesh.box(cxp - 0.15, 0.245, czp + (back > 0 ? 0.235 : 0.0), 0.30, 0.24, 0.028, CELLS.wood, [0.62, 0.50, 0.40]);
        [[-0.13, 0.02], [0.13, 0.02], [-0.13, 0.22], [0.13, 0.22]].forEach(function(o){
          mesh.box(cxp + o[0] - 0.014, 0, czp + o[1], 0.028, 0.215, 0.028, CELLS.iron, [0.46, 0.50, 0.54]);
        });
        continue;
      }
      if(f.t === 'plant'){
        mesh.lathe(f.x + 0.5, f.y + 0.5, [[0, 0.20], [0.06, 0.235], [0.22, 0.245], [0.245, 0.225]], 10, CELLS.wood, [0.66, 0.50, 0.40], 0);
        mesh.cyl(f.x + 0.5, f.y + 0.5, 0.245, 0.255, 0.215, 0.215, 10, CELLS.noise, [0.16, 0.14, 0.12], 0, true);
        for(var lf = 0; lf < 7; lf++){
          var ang2 = lf / 7 * Math.PI * 2, lr = 0.10 + (lf % 3) * 0.03;
          mesh.box(f.x + 0.5 + Math.cos(ang2) * lr - 0.02, 0.255 + (lf % 2) * 0.06, f.y + 0.5 + Math.sin(ang2) * lr - 0.02,
                   0.055, 0.16 + (lf % 4) * 0.04, 0.055, CELLS.noise, spec.col);
        }
        continue;
      }
      if(f.t === 'locker'){
        /* 储物柜：柜体 + 竖缝 + 把手 + 顶盖 */
        mesh.box(f.x, 0, f.y, w, hh, d, CELLS.metal, spec.col, { bottom: true });
        for(var kk = 1; kk < Math.max(2, Math.round(w / 0.34)); kk++){
          mesh.box(f.x + kk * (w / Math.max(2, Math.round(w / 0.34))), 0.02, f.y - 0.006, 0.012, hh - 0.05, 0.012, CELLS.iron, [0.25, 0.27, 0.30]);
        }
        mesh.box(f.x + 0.02, 0.02, f.y - 0.008, w - 0.04, 0.02, 0.016, CELLS.iron, [0.28, 0.30, 0.33]);
        mesh.box(f.x + w * 0.5 - 0.02, 0.60, f.y - 0.012, 0.04, 0.05, 0.02, CELLS.iron, [0.85, 0.87, 0.9]);
        mesh.box(f.x - 0.008, hh, f.y - 0.008, w + 0.016, 0.022, d + 0.016, CELLS.metal, [0.92, 0.95, 1.0]);
        continue;
      }
      if(f.t === 'shelf'){
        /* 书架：两侧立板 + 三层隔板 + 顶上几本斜放的书 */
        mesh.box(f.x, 0, f.y, 0.035, hh, d, CELLS.wood, spec.col, { bottom: true });
        mesh.box(f.x + w - 0.035, 0, f.y, 0.035, hh, d, CELLS.wood, spec.col, { bottom: true });
        for(var sh = 0; sh < 3; sh++){
          mesh.box(f.x, 0.24 + sh * 0.26, f.y, w, 0.028, d, CELLS.wood, [0.58, 0.50, 0.42], { bottom: true });
        }
        mesh.box(f.x, hh - 0.03, f.y, w, 0.03, d, CELLS.wood, [0.66, 0.58, 0.50]);
        for(var bb = 0; bb < 5; bb++){
          mesh.box(f.x + 0.06 + bb * 0.13, 0.268 + (bb % 2) * 0.26, f.y + 0.06, 0.055, 0.19, 0.16,
                   CELLS.paper, [0.42 + bb * 0.05, 0.48, 0.46 - bb * 0.02]);
        }
        continue;
      }
      if(f.t === 'counter'){
        /* 柜台：柜身 + 台面 + 前挡脚板 */
        mesh.box(f.x, 0, f.y, w, hh - 0.04, d, CELLS.wood, spec.col, { bottom: true });
        mesh.box(f.x - 0.02, hh - 0.04, f.y - 0.02, w + 0.04, 0.04, d + 0.04, CELLS.wood, [0.70, 0.62, 0.54]);
        mesh.box(f.x + 0.05, 0, f.y + 0.02, w - 0.10, 0.10, 0.02, CELLS.iron, [0.34, 0.36, 0.38]);
        continue;
      }
      if(f.t === 'bench'){
        mesh.box(f.x + 0.05, hh - 0.05, f.y + 0.05, w - 0.10, 0.05, d - 0.10, CELLS.wood, [0.62, 0.52, 0.42], { bottom: true });
        [[f.x + 0.12, f.y + 0.12], [f.x + w - 0.17, f.y + 0.12], [f.x + 0.12, f.y + d - 0.17], [f.x + w - 0.17, f.y + d - 0.17]].forEach(function(p3){
          mesh.box(p3[0], 0, p3[1], 0.04, hh - 0.05, 0.04, CELLS.iron, [0.5, 0.54, 0.58]);
        });
        continue;
      }
      /* 其它：柜体 + 顶部压边 */
      mesh.box(f.x, 0, f.y, w, hh, d, CELLS[spec.cell], spec.col, { bottom: true });
      mesh.box(f.x - 0.006, hh, f.y - 0.006, w + 0.012, 0.026, d + 0.012, CELLS[spec.cell], [1.15, 1.12, 1.06], { bottom: true });
    }

    /* 校门：铁栅 + 门柱 */
    if(data.GATE){
      var g = data.GATE;
      for(var gx = g.x0; gx <= g.x1; gx++){
        for(var bar = 0; bar < 5; bar++){
          mesh.box(gx + 0.1 + bar * 0.17, 0, g.z + 0.4, 0.05, 1.05, 0.06, CELLS.iron, [0.85, 0.9, 0.98]);
        }
        mesh.box(gx, 0.98, g.z + 0.36, 1, 0.07, 0.14, CELLS.iron, [0.9, 0.95, 1.0]);
      }
    }

    /* ===== 顶点 AO（加载时烘一次，写进 tint）=====
       把地图实心格 + 家具占位合成一张高度场，再对每个顶点打一圈半球射线，
       被近处挡住就压暗。墙角、桌子底下、柜子侧面的暗部就是这么来的。 */
    var HF = new Float32Array(W3 * H3);
    for(var hz = 0; hz < H3; hz++){
      for(var hx = 0; hx < W3; hx++) HF[hz * W3 + hx] = isSolid(hx, hz) ? 1.50 : 0.0;
    }
    for(var hfi = 0; hfi < furn.length; hfi++){
      var hf = furn[hfi], hspec = FURN3D[hf.t];
      if(!hspec) continue;
      var hh2 = (hf.t === 'stairs') ? 0.22 : (hf.t === 'puddle' ? 0.0 : hspec.h);
      if(hh2 <= 0.004) continue;
      var ax0 = Math.floor(hf.x), ax1 = Math.ceil(hf.x + hf.w);
      var az0 = Math.floor(hf.y), az1 = Math.ceil(hf.y + hf.h);
      for(var zz = az0; zz < az1; zz++){
        for(var xx = ax0; xx < ax1; xx++){
          if(xx < 0 || zz < 0 || xx >= W3 || zz >= H3) continue;
          var hi = zz * W3 + xx;
          if(HF[hi] < hh2) HF[hi] = hh2;
        }
      }
    }
    bakeAO(mesh, HF);

    worldMesh = mesh;
    worldBuf = upload(mesh);
    worldCount = worldBuf.count;
    dynBuffers = { vb: gl.createBuffer(), ib: gl.createBuffer(), cap: 0 };
  }

  /* ---------------- 相机与投影 ---------------- */
  function perspective(fovy, aspect, near, far){
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    var m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1;
    m[14] = 2 * far * near * nf; m[15] = 0;
    return m;
  }
  function lookAt(eye, center, up){
    var z0 = eye[0] - center[0], z1 = eye[1] - center[1], z2 = eye[2] - center[2];
    var len = Math.sqrt(z0*z0 + z1*z1 + z2*z2) || 1;
    z0 /= len; z1 /= len; z2 /= len;
    var x0 = up[1] * z2 - up[2] * z1, x1 = up[2] * z0 - up[0] * z2, x2 = up[0] * z1 - up[1] * z0;
    len = Math.sqrt(x0*x0 + x1*x1 + x2*x2) || 1; x0 /= len; x1 /= len; x2 /= len;
    var y0 = z1 * x2 - z2 * x1, y1 = z2 * x0 - z0 * x2, y2 = z0 * x1 - z1 * x0;
    var m = new Float32Array(16);
    m[0] = x0; m[1] = y0; m[2] = z0; m[3] = 0;
    m[4] = x1; m[5] = y1; m[6] = z1; m[7] = 0;
    m[8] = x2; m[9] = y2; m[10] = z2; m[11] = 0;
    m[12] = -(x0*eye[0] + x1*eye[1] + x2*eye[2]);
    m[13] = -(y0*eye[0] + y1*eye[1] + y2*eye[2]);
    m[14] = -(z0*eye[0] + z1*eye[1] + z2*eye[2]);
    m[15] = 1;
    return m;
  }

  /* ---------------- 人物：低多边形 ---------------- */
  function shadowQuad(mesh, cx, cz, r){
    var q = uv(CELLS.shadow);
    mesh.quad([cx - r, 0.004, cz + r, 0,1,0], [cx + r, 0.004, cz + r, 0,1,0],
              [cx + r, 0.004, cz - r, 0,1,0], [cx - r, 0.004, cz - r, 0,1,0], q, [1,1,1], 0);
  }

  function charBox(mesh, cx, cz, ang, ox, oz, y, w, h, d, cell, col, glow){
    /* 以角色朝向 ang 旋转后放置 */
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var wx = cx + ox * ca - oz * sa;
    var wz = cz + ox * sa + oz * ca;
    mesh.box(wx - w / 2, y, wz - d / 2, w, h, d, cell, col, null, glow);
  }


  /* ================= 头 / 手的共用构件 =================
     一个球加一根棍的时代结束了：头拆成颅骨、面中、下颌、下巴尖、颧骨、眉弓、鼻梁鼻头、
     眼眶眼窝、嘴唇、耳朵；手拆成掌、拇指、四指的近节/中节。 */

  /* 一颗人头。ang 是朝向，hy 是头中心高度，hz 是头中心 z（人站在 cx,cz） */
  function buildHead(mesh, cx, hz, hy, ang, col, opt){
    opt = opt || {};
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var glow = opt.glow || 0;
    function P(ox, oz){ return [cx + ox * ca - oz * sa, hz + ox * sa + oz * ca]; }
    var w = opt.w || 1, deep = opt.deep || 1;
    var ghost = opt.eyeball === false;
    function G(x, s){ var t = x / s; return Math.exp(-t * t); }

    /* 整颗头 = 一张连续曲面 + 位移场（眉骨/眼窝/鼻梁/颧骨/嘴/下巴）。
       以前是十余颗椭球拼的，交界处法线是断的，脸像贴片；球面 UV 每段又把贴图整张走一遍。 */
    var rx = 0.087 * w, ry = 0.106, rz = 0.088 * deep;

    /* 骨相之外的第二层：用顶点色直接画"皮相的暗部"——眼窝、眉骨下的上眼睑阴影、
       颊窝、鼻下、下颌到脖子的过渡。这些是连续的场，不会有硬边，也不像贴图那样对不准。 */
    var mod = function(nx, ny, nz){
      var f = Math.max(0, nz);
      var d = 0;
      d += 0.46 * f * (G(nx - 0.34, 0.17) + G(nx + 0.34, 0.17)) * G(ny - 0.08, 0.155);  /* 眼窝 */
      d += 0.14 * f * G(ny - 0.21, 0.115) * G(nx, 0.95);                                 /* 眉下阴影 */
      d += 0.13 * f * (G(nx - 0.15, 0.055) + G(nx + 0.15, 0.055)) * G(ny + 0.10, 0.26);  /* 鼻梁两侧 */
      d += 0.15 * f * (G(nx - 0.60, 0.21) + G(nx + 0.60, 0.21)) * G(ny + 0.34, 0.18);    /* 颊窝 */
      d += 0.18 * f * G(nx, 0.13) * G(ny + 0.44, 0.075);                                 /* 鼻下 */
      d += 0.10 * f * G(ny + 0.62, 0.10);                                                /* 下巴底 */
      d += 0.34 * Math.max(0, -ny - 0.60) / 0.40;                                        /* 下颌 → 颈 */
      var v = 1 - Math.min(0.86, d);
      /* 眼窝里透一点血色（鬼更红、更凹） */
      var s = f * (G(nx - 0.34, 0.22) + G(nx + 0.34, 0.22)) * G(ny - 0.08, 0.20);
      return [v + s * (ghost ? 0.26 : 0.12), v * 0.985, v * 1.01 - s * 0.05];
    };

    /* 脸贴图：整张脸按朝向投到脸平面上（不是球面 UV），这张 face2.jpg 里的眉/眼窝/
       鼻影/嘴唇是按这个投影的归一化坐标画的，所以贴图上的五官正好压在骨相的五官上。 */
    var FWp = 0.270 * w, FHp = 0.260;
    mesh.faceUV(true, cx, hy - 0.010, hz, FWp, FHp, ang);
    mesh.headShell(cx, hy, hz, rx, ry, rz, 30, 18, opt.faceCell || CELLS.tface, col, glow,
                   headShape(rx, ry, rz, opt), ang, mod);
    mesh.faceUV(false);

    /* 眼：窝压黑了，里面只留一颗小瞳（鬼是两点红） */
    /* 眼：窝本身就是骨相上凹下去的，这里只塞一颗几乎齐平的黑球把窝填死，
       球心埋在里面、只露球面一点点，所以不会有"贴上去两个球"的鼓包。 */
    /* 眼：先用位移场算出这个位置脸皮的真实 z，再把黑球埋进去只露一毫米，
       这样不管头怎么调，球都齐着皮面，不会鼓成两颗黑球也不会陷进头里。 */
    var eyeY = hy + 0.008, eyeX = 0.0272 * w;
    var shp = headShape(rx, ry, rz, opt);
    function surfZ(nx, ny){
      var nz0 = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      var d0 = shp(nx, ny, nz0);
      return nz0 * rz + (d0 ? d0[2] : 0);
    }
    
    [-1, 1].forEach(function(sd){
      var SR = opt.socketR || 0.0155; 
      var zEye = surfZ(sd * eyeX / rx, (eyeY - hy) / ry) + 0.0132;
      var E = P(sd * eyeX, zEye);
      /* 眼窝：贴着凹坑底的一片黑（盘面比皮面低 1.5 毫米，四边被凹坑的边缘吃掉，
         所以看上去是皮上凿出来的一个洞，而不是贴上去的一颗球） */
      if(opt.socket !== false){
        mesh.sphere(E[0], eyeY, E[1] - 0.0082, SR * 0.92, SR * 0.76, 0.0074, 12, 7, CELLS.noise, opt.socket || [0.045, 0.035, 0.045], 0);
      }
      if(opt.eyeball !== false){
        mesh.sphere(E[0], eyeY - 0.001, E[1] - 0.0038, 0.0082, 0.0070, 0.0060, 10, 6, CELLS.chalk, opt.eyecol || [0.70, 0.68, 0.68], 0);
      }
      if(opt.pupil !== false){
        mesh.sphere(E[0], eyeY - 0.0015, E[1] - 0.0030,
                    0.0050, 0.0050, 0.0052, 8, 5, CELLS.noise, opt.pupil || [0.06, 0.05, 0.06], opt.pupilGlow || 0);
      }
    });

    /* 鼻孔 */
    [-1, 1].forEach(function(sd){
      var NL = P(sd * 0.0110, 0.088 * deep);
      mesh.sphere(NL[0], hy - 0.0295, NL[1], 0.0040, 0.0028, 0.0032, 6, 4, CELLS.noise, opt.nostril || [0.10, 0.07, 0.08], 0);
    });

    /* 嘴唇：两片薄的，坐在嘴的凹槽里；色比皮肤深一点，不发光 */
    if(opt.lips !== false){
      var L0 = P(0, 0.077 * deep);
      mesh.sphere(L0[0], hy - 0.051, L0[1], 0.0155 * w, 0.0044, 0.0060, 10, 5, CELLS.tskin, opt.lipcol || [0.42, 0.31, 0.33], 0);
      mesh.sphere(L0[0], hy - 0.060, L0[1] - 0.001, 0.0142 * w, 0.0050, 0.0058, 10, 5, CELLS.tskin, opt.lipcol || [0.38, 0.28, 0.31], 0);
    }
  }

  /* 一只手。y 是掌根高度；curl 0 = 摊平，1 = 蜷起来（握东西） */
  function buildHand(mesh, cx, cz, ang, y, col, opt){
    opt = opt || {};
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var glow = opt.glow || 0;
    function P(ox, oz){ return [cx + ox * ca - oz * sa, cz + ox * sa + oz * ca]; }
    var len = opt.len || 0.040, w = opt.w || 0.052, h = opt.h || 0.050, d = opt.d || 0.026;
    var curl = opt.curl === undefined ? 0.25 : opt.curl;

    /* 掌：一块圆角的板 */
    mesh.rotBox(cx, cz, ang, 0, y, 0, w, h, d, CELLS.tskin, col, glow);
    mesh.sphere(cx, y + h - 0.006, cz, w * 0.52, 0.016, d * 0.56, 8, 4, CELLS.tskin, col, glow);

    /* 四指：近节 + 中节，关节处一颗小球 */
    for(var f = 0; f < 4; f++){
      var ox = -w * 0.30 + f * (w * 0.20);
      var fl = len * (0.86 + (f === 1 || f === 2 ? 0.16 : 0));
      var B = P(ox, 0.002);
      var y1 = y - fl * 0.55, y2 = y - fl * 0.95;
      var z1 = 0.006 + curl * 0.020, z2 = 0.010 + curl * 0.040;
      var M1 = P(ox, z1), M2 = P(ox, z2);
      mesh.seg(B[0], y + 0.004, B[1], M1[0], y1, M1[1], 0.0092, 0.0082, 6, CELLS.tskin, col, glow);
      mesh.sphere(M1[0], y1, M1[1], 0.0088, 0.0088, 0.0088, 7, 4, CELLS.tskin, col, glow);
      mesh.seg(M1[0], y1, M1[1], M2[0], y2, M2[1], 0.0082, 0.0060, 6, CELLS.tskin, col, glow);
      /* 指甲：一点更亮的薄片 */
      mesh.sphere(M2[0], y2 - 0.001, M2[1] + 0.002, 0.0055, 0.0055, 0.0035, 6, 4, CELLS.chalk, col, (glow || 0) + 0.03);
    }
    /* 拇指：从掌侧斜出去 */
    var mm = opt.mirror ? -1 : 1;
    var T0 = P(mm * -w * 0.46, 0.004), T1 = P(mm * -w * 0.62, 0.020 + curl * 0.016);
    mesh.seg(T0[0], y + h * 0.45, T0[1], T1[0], y - 0.004, T1[1], 0.0115, 0.0080, 6, CELLS.tskin, col, glow);
    mesh.sphere(T1[0], y - 0.006, T1[1], 0.0085, 0.0085, 0.0085, 7, 4, CELLS.tskin, col, glow);
  }

  /* ---------------- 人物姿态：走 / 跑 / 蹲伏 / 爬行 ----------------
     每根骨给一个绝对旋转（绕自己的枢轴），骨架不是层级式的：这样写步态时
     不用做父子矩阵乘法，几十行就能把四种动作调准。腿摆向 +z（模型正面）是负角。 */
  var BONE = { HIPS:0, SPINE:1, CHEST:2, NECK:3, HEAD:4,
               SHL:5, ELL:6, WRL:7, SHR:8, ELR:9, WRR:10,
               HIPL:11, KNL:12, ANL:13, HIPR:14, KNR:15, ANR:16 };

  /* 片段采样：cl = [[[rx,ry,rz]×骨数] × 帧]，循环播放并线性插值 */
  function clipSample(cl, t, rate){
    /* 片段帧数按 24fps 烘的，所以一段 = n/24 秒。原来每秒循环一次会让 20 帧的跑步片段慢成 1 秒。 */
    var n = cl.length, sec = n / 24, x = (((t * (rate || 1) / sec) % 1) + 1) % 1 * n;
    var i = Math.floor(x), u = x - i;
    var f0 = cl[i % n], f1 = cl[(i + 1) % n], out = [];
    var quat = f0[0] && f0[0].length === 4;
    for(var b = 0; b < f0.length; b++){
      if(quat){ out.push(slerp(f0[b], f1[b], u)); continue; }
      out.push([f0[b][0] + (f1[b][0] - f0[b][0]) * u,
                f0[b][1] + (f1[b][1] - f0[b][1]) * u,
                f0[b][2] + (f1[b][2] - f0[b][2]) * u]);
    }
    return out;
  }

  /* 一次性动作采样：播到末帧就停住，不回头循环（扔东西、倒地、推门都是"做完就完了"） */
  function clipOnce(cl, t, rate){
    var n = cl.length, x = (t || 0) * (rate || 1) * 24;
    if(x > n - 1) x = n - 1;
    if(x < 0) x = 0;
    var i = Math.floor(x), u = x - i;
    var f0 = cl[i], f1 = cl[Math.min(i + 1, n - 1)], out = [];
    var quat = f0[0] && f0[0].length === 4;
    for(var b = 0; b < f0.length; b++){
      if(quat){ out.push(slerp(f0[b], f1[b], u)); continue; }
      out.push([f0[b][0] + (f1[b][0] - f0[b][0]) * u,
                f0[b][1] + (f1[b][1] - f0[b][1]) * u,
                f0[b][2] + (f1[b][2] - f0[b][2]) * u]);
    }
    return out;
  }
  /* 倒/滑/绊这类动作，骨架里没有根位移，靠压重心把人落到地上，否则是躺着悬空 */
  var DYPOSE = { fall:-0.72, trip:-0.55, slide:-0.40, dodge:-0.16, hit:-0.10, stun:-0.04,
                 crouch_in:-0.20, crouch_out:-0.15 };

  function charPose(mode, t, bones, noIn, once){
    if(window.POSE_TEST){            /* 调参：直接给 17 根骨的角度，量关节折叠用 */
      var PT = window.POSE_TEST, A0 = [];
      var NB = (bones && bones.length) || PARENT_OF.length;
      for(var q = 0; q < NB; q++) A0.push([0, 0, 0]);
      for(var kk in PT.a) A0[+kk] = PT.a[kk];
      var hh = bones && bones[0] ? bones[0][1] : 0.5;
      return { ang:A0, dy:(PT.dy || 0) * hh, gx:PT.gx || 0, gy:hh };
    }
    var A = [];
    var NB = (bones && bones.length) || PARENT_OF.length;
    for(var i = 0; i < NB; i++) A.push([0, 0, 0]);
    var hips = bones && bones[0] ? bones[0][1] : 0.5;
    var dy = 0, gx = 0, gy = hips;
    var ph, amp;
    var hasClip = !!(bones && bones.anim && bones.anim[mode]);

    if(mode === 'run'){
      ph = t * 8.6; amp = 0.92;
      A[BONE.HIPL][0] = -amp * Math.sin(ph);
      A[BONE.HIPR][0] = amp * Math.sin(ph);
      A[BONE.KNL][0] = 1.25 * Math.max(0, Math.sin(ph - 0.9));
      A[BONE.KNR][0] = 1.25 * Math.max(0, Math.sin(ph + Math.PI - 0.9));
      A[BONE.ANL][0] = -0.25; A[BONE.ANR][0] = -0.25;
      A[BONE.SHL][0] = 0.75 * Math.sin(ph);
      A[BONE.SHR][0] = -0.75 * Math.sin(ph);
      A[BONE.ELL][0] = 0.85; A[BONE.ELR][0] = 0.85;
      A[BONE.SPINE][0] = 0.16; A[BONE.CHEST][0] = 0.10;
      A[BONE.HEAD][0] = -0.20;
      A[BONE.CHEST][1] = 0.10 * Math.sin(ph);
      dy = -hips * 0.045 * (0.5 - 0.5 * Math.cos(2 * ph)) - 0.004;
    }else if(mode === 'walk'){
      ph = t * 5.6; amp = 0.46;
      A[BONE.HIPL][0] = -amp * Math.sin(ph);
      A[BONE.HIPR][0] = amp * Math.sin(ph);
      A[BONE.KNL][0] = 0.72 * Math.max(0, Math.sin(ph - 0.8));
      A[BONE.KNR][0] = 0.72 * Math.max(0, Math.sin(ph + Math.PI - 0.8));
      A[BONE.ANL][0] = -0.10; A[BONE.ANR][0] = -0.10;
      A[BONE.SHL][0] = 0.34 * Math.sin(ph);
      A[BONE.SHR][0] = -0.34 * Math.sin(ph);
      A[BONE.ELL][0] = 0.24; A[BONE.ELR][0] = 0.24;
      A[BONE.CHEST][1] = 0.07 * Math.sin(ph);
      A[BONE.SPINE][0] = 0.05;
      dy = -hips * 0.018 * (0.5 - 0.5 * Math.cos(2 * ph));
    }else if(mode === 'crouch'){
      /* 半蹲潜行：这套骨头的髋/膝同向转，大角度会变成"跪着飞"，所以只屈一点点，
         靠压重心 + 前倾把身位降下来，第三人称看着就是蹲着走。 */
      ph = t * 3.6;
      A[BONE.HIPL][0] = -0.34 + 0.22 * Math.sin(ph);
      A[BONE.HIPR][0] = -0.34 - 0.22 * Math.sin(ph);
      A[BONE.KNL][0] = 0.86 + 0.18 * Math.max(0, Math.sin(ph));
      A[BONE.KNR][0] = 0.86 + 0.18 * Math.max(0, -Math.sin(ph));
      A[BONE.ANL][0] = -0.30; A[BONE.ANR][0] = -0.30;
      A[BONE.SHL][0] = 0.80 - 0.14 * Math.sin(ph);
      A[BONE.SHR][0] = 0.80 + 0.14 * Math.sin(ph);
      A[BONE.ELL][0] = 1.10; A[BONE.ELR][0] = 1.10;
      A[BONE.SPINE][0] = 0.46; A[BONE.CHEST][0] = 0.20;
      A[BONE.HEAD][0] = -0.46;
      /* 蹲走片段里髋高只有站立的 57%（0.88→0.50），压 0.45 才踩得到地 */
      dy = -hips * (hasClip ? 0.455 : 0.44);
    }else if(mode === 'crawl'){
      /* 匍匐：整具身体绕髋前倾到接近水平（gx），再用肩/膝把四肢撑到地上。
         有了真骨架，gx 给大角也不会卷成一团，反倒是原来只给 0.55 才像跪着飞。 */
      ph = t * 3.0;
      gx = hasClip ? 0 : -1.42; gy = hips;
      /* 爬行片段髋高 0.15（站立 0.88），要压 0.84 才贴地 */
      dy = -hips * (hasClip ? 0.845 : 0.62);
      A[BONE.SPINE][0] = -0.10; A[BONE.CHEST][0] = -0.06; A[BONE.HEAD][0] = -0.60;
      A[BONE.SHL][0] = 1.52 + 0.20 * Math.sin(ph);
      A[BONE.SHR][0] = 1.52 - 0.20 * Math.sin(ph);
      A[BONE.ELL][0] = 0.62; A[BONE.ELR][0] = 0.62;
      /* 髋被 gx 一起转平了，腿要在原坐标系里反向补回来才踩得到地 */
      A[BONE.HIPL][0] = 0.86 + 0.18 * Math.sin(ph);
      A[BONE.HIPR][0] = 0.86 - 0.18 * Math.sin(ph);
      A[BONE.KNL][0] = 0.58 + 0.22 * Math.max(0, Math.sin(ph));
      A[BONE.KNR][0] = 0.58 + 0.22 * Math.max(0, -Math.sin(ph));
      A[BONE.ANL][0] = -0.16; A[BONE.ANR][0] = -0.16;
    }else{
      /* idle：呼吸 + 极慢的重心漂移，站着也"活着" */
      ph = t * 1.6;
      A[BONE.CHEST][0] = 0.018 * Math.sin(ph);
      A[BONE.SHL][0] = 0.05 + 0.02 * Math.sin(ph);
      A[BONE.SHR][0] = 0.05 - 0.02 * Math.sin(ph);
      A[BONE.ELL][0] = 0.06; A[BONE.ELR][0] = 0.06;
      dy = hips * 0.006 * Math.sin(ph);
    }
    /* 基础内收：扫描件是 A-pose，手臂斜张 45°，不收回来的话站着像展翅。
       ry 是绕骨的前后轴 = 内外展，左右反号。 */
    /* 带来骨架的外来模型：手臂已经在几何里烘焙成下垂，再收就抱胸或者翻成翅膀 */
    if(!noIn){
      var IN = (mode === 'crawl') ? 0.26 : (mode === 'crouch' ? 0.46 : 0.56);
      A[BONE.SHL][2] -= IN;    /* 绕世界 z = 竖直平面里收臂，A-pose 才不像展翅 */
      A[BONE.SHR][2] += IN;
    }
    /* 一次性动作优先：扔东西 / 受击 / 倒地 / 闪避 / 推门 / 蹲起 */
    if(once && bones && bones.anim && bones.anim[once.mode]){
      A = clipOnce(bones.anim[once.mode], once.t, once.rate);
      if(DYPOSE[once.mode] !== undefined) dy = hips * DYPOSE[once.mode];
      return { ang: A, dy: dy, gx: 0, gy: hips };
    }
    /* 模型自带走路/跑步片段：直接播关键帧，比程序步态准，抬脚落脚是原动画的 */
    if(bones && bones.anim && bones.anim[mode]){
      A = clipSample(bones.anim[mode], t, 1.0);
      /* 片段里的手臂角度是相对源模型的 A-pose 记的，采样会盖掉上面的内收，
         这里补一次，否则人物一直张着手臂。 */
      if(!noIn && A[BONE.SHL].length === 3){ A[BONE.SHL][1] -= 0.55; A[BONE.SHR][1] += 0.55; }
      if(DYPOSE[mode] !== undefined) dy = hips * DYPOSE[mode];
    }
    return { ang: A, dy: dy, gx: gx, gy: gy };
  }

  function buildPlayer(mesh, p, t, meshS){
    var cx = p.x, cz = p.z, ang = p.ang, ca = Math.cos(ang), sa = Math.sin(ang);
    shadowQuad(meshS, cx, cz, 0.245);
    if(RAWON && window.GLBMESH[RAWKEY.player]){
      var pm = mesh.n, gm = window.GLBMESH[RAWKEY.player];
      var mode = p.mode || (p.moving ? (p.run ? 'run' : 'walk') : 'idle');
      var ps = charPose(mode, t + (p.ph || 0), gm.bones, !!gm.arms, p.once || null);
      mesh.model(gm, cx, 0.014, cz, ang, 0.86, 0, ps);
      return { x: cx, y: 0.55, z: cz, meshFrom: pm, meshTo: mesh.n };
    }
    var w = p.moving ? Math.sin(t * 10.5) : 0;                 /* 摆腿相位 */
    var bob = p.moving ? Math.abs(Math.sin(t * 10.5)) * 0.010 : Math.sin(t * 2.0) * 0.004;
    function P(ox, oz){ return [cx + ox * ca - oz * sa, cz + ox * sa + oz * ca]; }

    /* 材质：AI 贴图 + 冷色 tint。皮肤压白一点，校服偏冷灰蓝 */
    var SKIN  = [0.735, 0.680, 0.665], PANTS = [0.20, 0.24, 0.40];
    var BLOUSE= [0.70, 0.74, 0.82], SHOE  = [0.13, 0.13, 0.16];
    var HAIRC = [0.24, 0.22, 0.25];
    var yb = bob;

    /* ---------- 腿：鞋 / 踝 / 小腿 / 膝 / 大腿 ---------- */
    [-1, 1].forEach(function(sd){
      var sw = w * sd;
      var hip  = P(sd * 0.060, 0);
      var knee = P(sd * 0.064, sw * 0.075);
      var ank  = P(sd * 0.066, sw * 0.135);
      /* 鞋：一个被压扁的椭球 + 一条薄鞋底 */
      mesh.sphere(ank[0], 0.032 + yb, ank[1] + sw * 0.01, 0.047, 0.032, 0.072, 10, 5, CELLS.noise, SHOE, 0);
      mesh.box(ank[0] - 0.038, 0.004 + yb, ank[1] - 0.050 + sw * 0.01, 0.076, 0.012, 0.112, CELLS.iron, [0.18, 0.19, 0.22]);
      /* 白袜 */
      mesh.cyl(ank[0], ank[1], 0.048 + yb, 0.085 + yb, 0.036, 0.038, 9, CELLS.plaster, [0.72, 0.74, 0.80], 0, true);
      /* 整条腿是一根连续管线（踝 → 膝 → 髋），膝处靠半径起伏做出关节，不再是三块拼接 */
      var LG = limb([ank[0], 0.080 + yb, ank[1]], [knee[0], 0.228 + yb, knee[1]], [hip[0], 0.418 + yb, hip[1]],
                    0.038, 0.050, 0.067, 10);
      mesh.loft(LG[0], LG[1], 13, CELLS.wainscot, PANTS, 0, true,
                {ring: [1.0, 0.98, 0.94, 0.90, 0.88, 0.90, 0.93, 0.96, 0.98, 0.99],
                 dir: [0, 0.34, -0.94], depth: 0.26});
    });

    /* ---------- 髋 / 腰 / 胸：车削体，衣服有腰线 ---------- */
    mesh.lathe(cx, cz, densifyProf([[0.395 + yb, 0.072], [0.425 + yb, 0.100], [0.465 + yb, 0.101],
                        [0.505 + yb, 0.092], [0.545 + yb, 0.093], [0.585 + yb, 0.104],
                        [0.615 + yb, 0.108], [0.640 + yb, 0.100], [0.660 + yb, 0.079],
                        [0.676 + yb, 0.052], [0.688 + yb, 0.036]], 20), 24, CELLS.tshirt, BLOUSE, 0);
    /* 下摆带一点布料的垂坠 */
    mesh.lathe(cx, cz, [[0.470 + yb, 0.096], [0.505 + yb, 0.100]], 16, CELLS.tshirt, [0.66, 0.70, 0.78], 0);
    /* 门襟 + 三颗纽扣 */
    var F0 = P(0, 0.086), F1 = P(0, 0.100);
    mesh.box(F0[0] - 0.010, 0.500 + yb, F0[1] - 0.02, 0.020, 0.135, 0.014, CELLS.tshirt, [0.64, 0.68, 0.76]);
    for(var nb = 0; nb < 3; nb++){
      var CN = P(0, 0.104);
      mesh.sphere(CN[0], 0.520 + yb + nb * 0.038, CN[1], 0.008, 0.008, 0.006, 6, 3, CELLS.chalk, [0.55, 0.58, 0.64], 0);
    }
    /* 领子：两片斜的，做出校服领 */
    [-1, 1].forEach(function(sd){
      var C0 = P(sd * 0.030, 0.078), C1 = P(sd * 0.062, 0.062);
      mesh.box(C0[0] - 0.020, 0.612 + yb, C0[1] - 0.012, 0.040, 0.028, 0.028, CELLS.tshirt, [0.56, 0.60, 0.70]);
      mesh.box(C1[0] - 0.018, 0.600 + yb, C1[1] - 0.010, 0.036, 0.024, 0.024, CELLS.tshirt, [0.58, 0.62, 0.72]);
    });

    /* ---------- 肩 / 手臂：肩球 → 上臂 → 肘 → 前臂 → 袖口 → 手 ---------- */
    [-1, 1].forEach(function(sd){
      var sw = -w * sd;
      var SH = P(sd * 0.114, sw * 0.012), EL = P(sd * 0.130, sw * 0.052), WR = P(sd * 0.136, sw * 0.082 + 0.014);
      /* 肩不再单摆一颗球：袖子从躯干里长出来，先鼓出三角肌再收到肘，一条曲面到底 */
      var IN = P(sd * 0.062, sw * 0.006);
      var UA = limb([IN[0], 0.674 + yb, IN[1]], [SH[0], 0.598 + yb, SH[1]], [EL[0], 0.500 + yb, EL[1]],
                    0.032, 0.045, 0.034, 11);
      mesh.loft(UA[0], UA[1], 14, CELLS.tshirt, [0.66, 0.70, 0.79], 0, true,
                {ring: [0.50, 0.58, 0.68, 0.78, 0.86, 0.91, 0.95, 0.97, 0.99, 1.0, 1.0],
                 dir: [-sd * 0.86, -0.26, -0.10], depth: 0.30});
      var FA = limb([EL[0], 0.502 + yb, EL[1]], [WR[0], 0.452 + yb, WR[1]], [WR[0], 0.400 + yb, WR[1]],
                    0.033, 0.030, 0.027, 7);
      mesh.loft(FA[0], FA[1], 12, CELLS.tskin, SKIN, 0, true,
                {ring: [0.74, 0.84, 0.92, 0.96, 0.99, 1.0, 1.0],
                 dir: [-sd * 0.86, -0.24, -0.10], depth: 0.28});
      /* 袖口 */
      mesh.cyl(EL[0], EL[1], 0.492 + yb, 0.512 + yb, 0.037, 0.037, 9, CELLS.tshirt, [0.60, 0.64, 0.73], 0, true);
      /* 手：掌 + 四指（两节）+ 拇指。握电筒的那只蜷得更紧 */
      buildHand(mesh, WR[0], WR[1], ang, 0.390 + yb, SKIN,
                {len: 0.042, w: 0.050, h: 0.044, d: 0.024, curl: sd < 0 ? 0.62 : 0.34, mirror: sd < 0});
    });

    /* ---------- 脖子 / 头 ---------- */
    mesh.cyl(cx, cz, 0.634 + yb, 0.700 + yb, 0.030, 0.028, 10, CELLS.tskin, SKIN, 0, true);
    mesh.cyl(cx, cz, 0.630 + yb, 0.638 + yb, 0.034, 0.033, 10, CELLS.tshirt, [0.50, 0.54, 0.64], 0, true);
    var hy = 0.782 + yb, hz = cz;
    buildHead(mesh, cx, cz, hy, ang, SKIN, {
      socket: [0.075, 0.058, 0.075], eyecol: [0.70, 0.68, 0.67], pupil: [0.05, 0.04, 0.05],
      lipcol: [0.46, 0.35, 0.36], socketR: 0.0142, faceCell: CELLS.tfacep
    });

    /* ---------- 头发：发罩 + 刘海（几缕斜的）+ 两侧鬓发 + 后脑一束 ---------- */
    mesh.sphere(cx, hy + 0.016, hz - 0.050, 0.099, 0.099, 0.089, 22, 12, CELLS.noise, HAIRC, 0, 0.63);
    /* 短发：额前一排短刘海，露出眉毛 */
    for(var fq = 0; fq < 11; fq++){
      var az2 = -0.90 + 1.80 * fq / 10, rr2 = 0.092;
      var AXa = Math.sin(az2) * rr2, AZa = Math.cos(az2) * 0.082;
      var AXb = Math.sin(az2) * 0.090, AZb = Math.cos(az2) * 0.078;
      mesh.seg(cx + AXa, hy + 0.130, hz + AZa, cx + AXb, hy + 0.046 - (fq % 3) * 0.007, hz + AZb,
               0.0115, 0.0032, 6, CELLS.noise, HAIRC, 0);
    }
    /* 后脑的几缕：z 取负（背后），以前写成正的，全糊在脸上了 */
    for(var bk2 = 0; bk2 < 4; bk2++){
      var bx2 = -0.050 + bk2 * 0.033, bz2 = -(0.058 + Math.abs(bk2 - 1.5) * 0.008);
      var BA = P(bx2, bz2), BB = P(bx2 * 0.94, bz2 * 1.04);
      mesh.seg(BA[0], hy + 0.058, BA[1], BB[0], hy + 0.020 + Math.abs(bk2 - 1.5) * 0.004, BB[1],
               0.013, 0.006, 6, CELLS.noise, HAIRC, 0);
    }
    [-1, 1].forEach(function(sd){
      var SL = P(sd * 0.088, -0.010), SL2 = P(sd * 0.094, 0.006), SL3 = P(sd * 0.086, 0.020);
      mesh.seg(SL[0], hy + 0.040, SL[1], SL2[0], hy - 0.010, SL2[1], 0.014, 0.010, 6, CELLS.noise, HAIRC, 0);
      mesh.seg(SL2[0], hy - 0.006, SL2[1], SL3[0], hy - 0.048, SL3[1], 0.010, 0.005, 6, CELLS.noise, HAIRC, 0);
    });
    mesh.lathe(cx, cz - 0.052, [[hy - 0.060, 0.024], [hy - 0.020, 0.048], [hy + 0.024, 0.060], [hy + 0.058, 0.048]], 10, CELLS.noise, HAIRC, 0);

    /* 马尾：后脑垂下来一束，走路会晃 */
    var PT = P(0.030, -0.082), PT2 = P(0.040 + Math.sin(t * 3.1) * 0.010, -0.100);
    mesh.sphere(PT[0], hy - 0.024 + yb, PT[1], 0.022, 0.018, 0.022, 8, 4, CELLS.chalk, [0.30, 0.28, 0.34], 0);
    mesh.seg(PT[0], hy - 0.030 + yb, PT[1], PT2[0], 0.672 + yb, PT2[1], 0.026, 0.011, 9, CELLS.noise, HAIRC, 0);

        /* ---------- 书包：第三人称基本只看背面，这是最能"认出是个学生"的物件 ---------- */
    var BAG = [0.22, 0.25, 0.34], BAGD = [0.17, 0.19, 0.27];
    var BZ = -0.112;
    /* 主袋 + 倒角层 */
    mesh.rotBox(cx, cz, ang, 0, 0.402 + yb, BZ, 0.158, 0.150, 0.082, CELLS.noise, BAG, 0);
    mesh.rotBox(cx, cz, ang, 0, 0.412 + yb, BZ - 0.004, 0.138, 0.130, 0.084, CELLS.noise, [0.20, 0.23, 0.32], 0);
    /* 外面那个鼓包 */
    mesh.rotBox(cx, cz, ang, 0, 0.420 + yb, BZ - 0.048, 0.108, 0.086, 0.038, CELLS.noise, BAGD, 0);
    /* 顶盖 */
    mesh.rotBox(cx, cz, ang, 0, 0.550 + yb, BZ + 0.002, 0.160, 0.022, 0.084, CELLS.noise, [0.17, 0.20, 0.28], 0);
    /* 提手 */
    var HDc = P(0, BZ);
    mesh.seg(HDc[0] - 0.022, 0.572 + yb, HDc[1], HDc[0] - 0.022, 0.592 + yb, HDc[1], 0.006, 0.006, 5, CELLS.noise, [0.15, 0.17, 0.24], 0);
    mesh.seg(HDc[0] + 0.022, 0.572 + yb, HDc[1], HDc[0] + 0.022, 0.592 + yb, HDc[1], 0.006, 0.006, 5, CELLS.noise, [0.15, 0.17, 0.24], 0);
    mesh.seg(HDc[0] - 0.022, 0.592 + yb, HDc[1], HDc[0] + 0.022, 0.592 + yb, HDc[1], 0.006, 0.006, 5, CELLS.noise, [0.15, 0.17, 0.24], 0);
    /* 肩带：从肩前绕到包里侧，细一点，别像背了个马甲 */
    [-1, 1].forEach(function(sd){
      var S1 = P(sd * 0.056, 0.056), S2 = P(sd * 0.064, -0.030), S3 = P(sd * 0.054, -0.106);
      mesh.seg(S1[0], 0.552 + yb, S1[1], S2[0], 0.566 + yb, S2[1], 0.014, 0.011, 6, CELLS.noise, [0.18, 0.21, 0.29], 0);
      mesh.seg(S2[0], 0.566 + yb, S2[1], S3[0], 0.500 + yb, S3[1], 0.011, 0.010, 6, CELLS.noise, [0.18, 0.21, 0.29], 0);
    });
    /* 腰带：衬衫下摆收一下 */
    mesh.lathe(cx, cz, [[0.462 + yb, 0.098], [0.474 + yb, 0.100]], 16, CELLS.wainscot, [0.24, 0.27, 0.36], 0);

    /* ---------- 手电：筒身 + 灯头 + 一点暖光 ---------- */
    /* 筒身横向朝前（原来竖着像插在手里的一根棒），灯头朝前发光 */
    var HY = 0.398 + yb;
    var A0 = P(0.132, 0.030), A1 = P(0.132, 0.132), A2 = P(0.132, 0.152), A3 = P(0.132, 0.162);
    mesh.seg(A0[0], HY, A0[1], A1[0], HY, A1[1], 0.0215, 0.0235, 9, CELLS.metal, [0.80, 0.85, 0.94], 0);
    mesh.seg(A1[0], HY, A1[1], A2[0], HY, A2[1], 0.030, 0.028, 9, CELLS.iron, [0.52, 0.55, 0.60], 0);
    mesh.sphere(A3[0], HY, A3[1], 0.024, 0.024, 0.010, 9, 4, CELLS.chalk, [3.2, 2.6, 1.6], 1.8);
    /* 握着它的手：虎口包住筒身 */
    mesh.sphere(A0[0], HY + 0.004, A0[1] + 0.012, 0.030, 0.030, 0.036, 8, 4, CELLS.tskin, SKIN, 0.05);

    return { x: cx, y: 0.70 + bob, z: cz };
  }

  function buildGhost(mesh, g, t, meshS){
    var cx = g.x, cz = g.z, ang = g.ang, ca = Math.cos(ang), sa = Math.sin(ang);
    shadowQuad(meshS, cx, cz, 0.34);
    if(RAWON && window.GLBMESH[RAWKEY.ghost]){
      /* 飘：整副骨架离地 16cm，脚不打弯，靠 1.7Hz 的正弦上下浮替代走路的颠簸。
         追人时只把步频调快，姿势不变——她不该有"跑"的重量感。 */
      var gm2 = window.GLBMESH[RAWKEY.ghost];
      var ps2 = charPose('float', t * (g.chase ? 1.15 : 0.85), gm2.bones, !!gm2.arms);
      var fl = 0.215 + Math.sin(t * 1.7) * 0.030;
      ps2.dy += fl;
      mesh.model(gm2, cx, 0.010 + fl * 0.42, cz, ang, 0.78, 0.05, ps2);
      return;
    }
    var float = Math.sin(t * 1.7) * 0.014;
    var sway = Math.sin(t * 1.15) * 0.024;
    function P(ox, oz){ return [cx + ox * ca - oz * sa, cz + ox * sa + oz * ca]; }

    var DRESS = [0.64, 0.20, 0.22], BODICE = [0.36, 0.13, 0.15], TRIM = [0.24, 0.09, 0.11];
    /* 肤色压到灰白：原来 0.74 配手电 1.55 的强度，胳膊和脸全打到爆白，一点结构都看不见 */
    var PALE = [0.50, 0.47, 0.50], HAIRC = [0.19, 0.18, 0.22];
    var y0 = 0.02 + float;
    var reach = g.chase ? 0.19 : 0.02;
    var sx = sway * 0.4;

    /* ---------- 裙子：打褶的喇叭裙，下摆封口（不能露成一个空管） ---------- */
    var dprof = [[y0 + 0.000, 0.132], [y0 + 0.030, 0.135], [y0 + 0.090, 0.128], [y0 + 0.160, 0.120],
                 [y0 + 0.240, 0.113], [y0 + 0.330, 0.107], [y0 + 0.420, 0.101], [y0 + 0.510, 0.096],
                 [y0 + 0.580, 0.092], [y0 + 0.625, 0.088]];
    mesh.lathe(cx + sx, cz, densifyProf(dprof, 26), 30, CELLS.tdress, DRESS, 0.21,
      function(a, tt){ return 1 + 0.028 * Math.pow(Math.sin(a * 11 + tt * 3.0), 2) * (1 - tt * 0.3); });
    /* 裙摆底面：一圈封口，仰视不会看穿 */
    mesh.lathe(cx + sx, cz, [[y0 + 0.001, 0.001], [y0 + 0.004, 0.130]], 24, CELLS.tdress, TRIM, 0.02);

    /* ---------- 上身：暗红紧身 + 白领 + 肩 ---------- */
    mesh.lathe(cx + sx, cz, densifyProf([[y0 + 0.620, 0.088], [y0 + 0.680, 0.098], [y0 + 0.740, 0.104],
                             [y0 + 0.795, 0.094], [y0 + 0.822, 0.078]], 14), 20, CELLS.tdress, BODICE, 0.05);
    mesh.cyl(cx + sx, cz, y0 + 0.818, y0 + 0.836, 0.066, 0.060, 14, CELLS.tshirt, [0.92, 0.94, 1.0], 0.10, true);
    [-1, 1].forEach(function(sd){
      var S = P(sd * 0.086, 0.002);
      mesh.sphere(S[0], y0 + 0.792, S[1], 0.036, 0.032, 0.036, 10, 5, CELLS.tdress, BODICE, 0.05);
    });

    /* ---------- 手臂：肩 → 肘 → 腕，手在 y0+0.50 附近 ---------- */
    var HANDY = y0 + 0.500;
    [-1, 1].forEach(function(sd){
      var SH = P(sd * 0.086, 0.006);
      var EL = P(sd * 0.118, 0.012 + reach * 0.45);
      var WR = P(sd * 0.142, 0.014 + reach);
      var ARM = limb([SH[0], y0 + 0.790, SH[1]], [EL[0], y0 + 0.636, EL[1] + 0.006],
                     [WR[0], HANDY + 0.030, WR[1] + 0.002], 0.029, 0.024, 0.016, 12);
      mesh.loft(ARM[0], ARM[1], 13, CELLS.tskin, PALE, 0.12, true,
                {ring: [0.52, 0.60, 0.70, 0.80, 0.88, 0.93, 0.96, 0.98, 0.99, 1.0, 1.0, 1.0],
                 dir: [-sd * 0.86, -0.30, -0.10], depth: 0.34});
      /* 手：掌 + 两节细指（鬼的手指更长更细，指尖带一点亮） */
      buildHand(mesh, WR[0], WR[1], ang, HANDY + 0.014, PALE,
                {len: 0.052, w: 0.040, h: 0.040, d: 0.019, curl: 0.34, glow: 0.12, mirror: sd < 0});
    });

    /* ---------- 脖子 / 头 ---------- */
    mesh.cyl(cx + sx * 1.2, cz, y0 + 0.820, y0 + 0.892, 0.031, 0.034, 12, CELLS.tskin, PALE, 0.16, true);
    var hx = cx + sx * 1.3, hz = cz + 0.008, hy = y0 + 0.958;
    buildHead(mesh, hx, hz, hy, ang, PALE, {
      w: 0.92, deep: 1.0, glow: 0.06,
      socket: [0.026, 0.008, 0.014], socketR: 0.0155, eyeball: false,
      pupil: [2.6, 0.10, 0.10], pupilGlow: 0.9,
      lips: false, nostril: [0.09, 0.05, 0.07]
    });

    /* 眼窝下方的青黑泪痕：往下拖到颧骨 */
    [-1, 1].forEach(function(sd){
      var E3 = [hx + sd * 0.028 * Math.cos(ang) - 0.062 * Math.sin(ang),
                hz + sd * 0.028 * Math.sin(ang) + 0.062 * Math.cos(ang)];
      mesh.seg(E3[0], hy - 0.006, E3[1], E3[0] + sd * 0.004, hy - 0.046, E3[1] - 0.004,
               0.008, 0.0035, 5, CELLS.noise, [0.10, 0.06, 0.09], 0);
      /* 颧骨下的凹陷阴影 */
      mesh.sphere(E3[0] + sd * 0.016, hy - 0.034, E3[1] - 0.014, 0.016, 0.014, 0.008, 8, 4, CELLS.noise, [0.55, 0.46, 0.50], 0);
    });
    /* 咧开的嘴：一条沿着颊面弧线走的管子（整条一个平片会在四分之三视角支棱出腮帮子），
       管子半埋在皮里，只露上半圈，看上去就是一道裂开的黑缝 */
    var GZ = function(x){ return 0.0648 - 3.1 * x * x; };
    var GY = function(x){ return -0.0620 + 8.2 * x * x; };        /* 嘴角往上吊 */
    var MPTS = [-0.0310, -0.0222, -0.0128, 0, 0.0128, 0.0222, 0.0310];
    for(var mi = 0; mi < MPTS.length - 1; mi++){
      var xa = MPTS[mi], xb = MPTS[mi + 1];
      var a = P(xa, GZ(xa)), b2 = P(xb, GZ(xb));
      var endM = (mi === 0 || mi === MPTS.length - 2);
      mesh.seg(a[0], hy + GY(xa), a[1], b2[0], hy + GY(xb), b2[1],
               endM ? 0.0034 : 0.0047, endM ? 0.0034 : 0.0047, 5, CELLS.noise, [0.055, 0.020, 0.026], 0.30);
    }
    [-0.0188, -0.0062, 0.0062, 0.0188].forEach(function(ox, idx){
      var T = P(ox, GZ(ox) + 0.0022);
      mesh.box(T[0] - 0.0034, hy + GY(ox) - 0.0006, T[1] - 0.0014, 0.0068, 0.0068 + (idx % 2) * 0.0024, 0.0030,
               CELLS.chalk, [1.05, 1.0, 0.95], 0.35);
    });

    /* 眉毛：贴在前额上的一段细弧（贴图上的眉被手电打糊了，拿几何压一道）
       玩家那张脸是按 SH2 的老办法整张画进贴图的，这里关掉，免得变成一圈硬刺 */
    if(g.brows !== false) [-1, 1].forEach(function(sd){
      var BX = [0.0145, 0.0280, 0.0410, 0.0530, 0.0625];
      for(var bi = 0; bi < BX.length - 1; bi++){
        var x0 = sd * BX[bi], x1 = sd * BX[bi + 1];
        var y0 = 0.0250 + 0.0075 * Math.sin(Math.PI * (bi + 0.0) / (BX.length - 1.6));
        var y1 = 0.0250 + 0.0075 * Math.sin(Math.PI * (bi + 1.0) / (BX.length - 1.6));
        var z0 = 0.0768 - 0.20 * x0 * x0 * 10, z1 = 0.0768 - 0.20 * x1 * x1 * 10;
        var b0 = P(x0, z0), b1 = P(x1, z1);
        mesh.seg(b0[0], hy + y0, b0[1], b1[0], hy + y1, b1[1], 0.0050, 0.0038, 4, CELLS.noise, [0.075, 0.05, 0.07], 0);
      }
    });

    /* ---------- 头发：发罩 + 中分刘海 + 两侧发帘 + 脑后发团（都不挡脸） ---------- */
    if(!g.nohair){
      /* 后脑：一个大发罩。罩沿停在眉线上方、整圈往后收，别切进脸里
         （原来罩沿压在眼睛高度、前缘还跑到脸前面，脸上就多出一条硬边和一整块灰） */
      mesh.sphere(hx, hy + 0.022, hz, 0.107, 0.118, 0.104, 20, 9, CELLS.thair, HAIRC, 0, 0.462);
      /* 齐刘海：从罩沿垂到眉毛，缕缕相接，剪得参差 */
      if(!g.nofringe){
        /* 额前稀稀的几缕：有缝、长短不齐，五官全露出来 */
        var FT = [[-0.92, 0.030], [-0.34, 0.022], [0.34, 0.028], [0.92, 0.020]];
        for(var fq = 0; fq < FT.length; fq++){
          var az = FT[fq][0], tip = hy + FT[fq][1] + (fq % 2) * 0.006;
          mesh.seg(hx + Math.sin(az) * 0.101, hy + 0.036, hz + Math.cos(az) * 0.101,
                   hx + Math.sin(az) * 0.097, tip, hz + Math.cos(az) * 0.106,
                   0.0060, 0.0022, 5, CELLS.thair, HAIRC, 0);
        }
      }
      /* 中分两缕：从额头两侧垂到颧骨，别盖住眼睛 */
      if(!g.nofringe) [-1, 1].forEach(function(sd){
        var B0 = P(sd * 0.078, 0.030), B1 = P(sd * 0.086, 0.020);
        mesh.seg(B0[0], hy + 0.072, B0[1], B1[0], hy - 0.030, B1[1], 0.017, 0.008, 7, CELLS.thair, HAIRC, 0);
      });
      /* 两侧发帘：贴着耳朵外侧垂到肩，z 稍微往后，不糊脸 */
      if(!g.nocurtain) [-1, 1].forEach(function(sd){
        var C0 = P(sd * 0.098, -0.004), C1 = P(sd * 0.112, -0.020), C2 = P(sd * 0.118, -0.010);
        mesh.seg(C0[0], hy + 0.030, C0[1], C1[0], hy - 0.090, C1[1], 0.030, 0.019, 7, CELLS.thair, HAIRC, 0);
        mesh.seg(C1[0], hy - 0.086, C1[1], C2[0] + Math.sin(t * 1.6 + sd) * 0.008, y0 + 0.640, C2[1], 0.020, 0.010, 7, CELLS.thair, HAIRC, 0);
      });
      /* 脑后发团 */
      var BK = P(0, -0.070);
      if(!g.nobun) mesh.lathe(BK[0], BK[1], [[y0 + 0.640, 0.036], [y0 + 0.760, 0.058], [y0 + 0.900, 0.072], [y0 + 0.980, 0.058], [y0 + 1.020, 0.026]],
                 14, CELLS.thair, HAIRC, 0);
      /* 几缕碎发，只从后颈往外散 */
      if(!g.nostrand) for(var hs = 0; hs < 5; hs++){
        var a3 = (hs / 5 - 0.5) * 1.7;
        var H0 = P(Math.sin(a3) * 0.076, -0.062 + Math.cos(a3) * 0.016);
        var H1 = P(Math.sin(a3) * 0.104, -0.082 + Math.cos(a3) * 0.024);
        mesh.seg(H0[0], hy + 0.020, H0[1], H1[0], y0 + 0.660 + (hs % 3) * 0.05, H1[1], 0.009, 0.0035, 5, CELLS.thair, [0.36, 0.36, 0.44], 0);
      }
    }

    /* ---------- 右手戒尺（贴着右手，竖着往上举） / 左手一沓卷子 + 红笔 ---------- */
    var rh = P(0.156, 0.020 + reach);
    mesh.rotBox(rh[0], rh[1], ang, 0, y0 + 0.230, 0, 0.028, g.chase ? 0.62 : 0.50, 0.010, CELLS.wood, [0.96, 0.86, 0.68], 0);
    for(var rc = 0; rc < 6; rc++){
      var RC = P(0.156 + 0.006, 0.020 + reach);
      mesh.box(RC[0] - 0.007, y0 + 0.270 + rc * 0.070, RC[1] - 0.003, 0.014, 0.005, 0.003, CELLS.noise, [0.12, 0.08, 0.06]);
    }
    var lh = P(-0.156, 0.020 + reach);
    /* 卷子改成竖着抱在小臂前：原来是一块横着的白板飘在胯边，看着像悬空的抽屉 */
    mesh.rotBox(lh[0], lh[1], ang, 0, HANDY + 0.070, 0.014, 0.150, 0.208, 0.013, CELLS.paper, [0.96, 0.96, 0.94], 0);
    mesh.rotBox(lh[0], lh[1], ang, 0, HANDY + 0.066, 0.030, 0.138, 0.196, 0.010, CELLS.paper, [0.86, 0.86, 0.82], 0);
    /* 红笔压在卷子上 */
    var PN = P(-0.118, 0.046 + reach);
    mesh.seg(PN[0], HANDY + 0.096, PN[1], PN[0] + 0.105 * ca, HANDY + 0.096, PN[1] + 0.105 * sa, 0.005, 0.004, 5, CELLS.chalk, [1.7, 0.24, 0.26], 0.7);

    return { x: cx, y: y0 + 0.96, z: cz };
  }

  function buildItem(mesh, it){
    shadowQuad(mesh, it.x, it.z, 0.16);
    if(it.t === 'battery'){
      mesh.box(it.x - 0.07, 0.02, it.z - 0.07, 0.14, 0.24, 0.14, CELLS.metal, [0.7, 1.4, 0.8], null, 0.5);
      return { x: it.x, y: 0.36, z: it.z };
    }
    mesh.box(it.x - 0.09, 0.02, it.z - 0.05, 0.18, 0.06, 0.06, CELLS.chalk, [2.2, 2.2, 2.2], null, 1.2);
    return { x: it.x, y: 0.20, z: it.z };
  }

  /* ---------------- 每帧 ---------------- */
  var lights = [];
  /* 列主序 4x4 相乘：阴影用的是 light*view*proj，必须自己拼一次 */
  function mul4(a, b){
    var o = new Float32Array(16);
    for(var col = 0; col < 4; col++){
      for(var row = 0; row < 4; row++){
        var sum = 0;
        for(var k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
        o[col * 4 + row] = sum;
      }
    }
    return o;
  }

  function bindDepth(buf){
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.vb);
    gl.enableVertexAttribArray(progD.aPos);
    gl.vertexAttribPointer(progD.aPos, 3, gl.FLOAT, false, 48, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.ib);
  }
  function drawDepthDyn(mesh){
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuffers.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dynBuffers.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.i), gl.DYNAMIC_DRAW);
    bindDepth({ vb: dynBuffers.vb, ib: dynBuffers.ib, count: mesh.i.length, big: false });
    gl.drawElements(gl.TRIANGLES, mesh.i.length, gl.UNSIGNED_SHORT, 0);
  }

  function draw(scene){
    if(!ok) return null;
    var cam = scene.cam, i, k;

    var aspect = canvas.width / canvas.height;
    projMat = perspective(cam.fov || 1.04, aspect, 0.04, 44);
    camMat = lookAt(cam.eye, cam.target, [0, 1, 0]);
    camPos = cam.eye;

    /* 光源：取离相机最近的 4 个 */
    var ls = (scene.lights || []).slice();
    ls.sort(function(a, b){
      var da = (a.x - cam.eye[0]) ** 2 + (a.z - cam.eye[2]) ** 2;
      var db = (b.x - cam.eye[0]) ** 2 + (b.z - cam.eye[2]) ** 2;
      return da - db;
    });

    /* 人物网格先建：阴影 pass 与主 pass 共用，避免建两遍 */
    var meshG = new Mesh();
    var meshS = new Mesh();      /* 脚下的接地影单独一个网格：它必须走图集，不能跟着人物贴图走 */
    TESS = CHAR_TESS;
    if(scene.ghost) buildGhost(meshG, scene.ghost, scene.time, meshS);
    if(scene.raw) meshG.model(scene.raw.m, scene.raw.x || 0, scene.raw.y || 0, scene.raw.z || 0,
                              scene.raw.ang || 0, scene.raw.sc || 1, scene.raw.glow || 0, scene.raw.pose || null);
    var meshP = new Mesh();
    var mesh = new Mesh();
    var anchors = { player: null, ghost: null, items: [] };
    var t = scene.time;
    if(scene.player) anchors.player = buildPlayer(meshP, scene.player, t, meshS);
    if(scene.ghost) anchors.ghost = { x: scene.ghost.x, y: 0.9, z: scene.ghost.z };
    if(scene.items) for(k = 0; k < scene.items.length; k++) anchors.items.push(buildItem(mesh, scene.items[k]));
    TESS = 1.0;

    /* ===== 阴影 pass：挑射程最远的那盏（手电）当聚光，沿视线方向投 ===== */
    var lvp = null, shIdx = -1;
    if(shOK && SH_ON){
      var best = -1, bestRange = -1;
      for(i = 0; i < 4 && i < ls.length; i++){ if(ls[i].range > bestRange){ bestRange = ls[i].range; best = i; } }
      if(best >= 0){ shIdx = best; }
    }
    var SHL = null;
    if(shIdx >= 0){
      var L0 = ls[shIdx], tg = cam.target;
      SHL = L0;
      var dx = tg[0] - L0.x, dy = tg[1] - L0.y, dz = tg[2] - L0.z;
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      lvp = mul4(
        perspective(1.25, 1, 0.16, 13.0),
        lookAt([L0.x, L0.y, L0.z], [L0.x + dx * 4, L0.y + dy * 4, L0.z + dz * 4], [0, 1, 0])
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo);
      gl.viewport(0, 0, shSize, shSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(progD);
      gl.uniformMatrix4fv(progD.uLVP, false, lvp);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      /* 只画正面：背面剔除改成剔除前面，能把自阴影痤疮压掉一大半 */
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
      bindDepth(worldBuf);
      gl.drawElements(gl.TRIANGLES, worldCount, worldBuf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
      /* 只让鬼和世界投影。玩家自己的身子几乎贴着手电，投出来的是一坨糊在地上
         的大黑影，看着像水渍——所以玩家不进阴影图。 */
      if(meshG.i.length) drawDepthDyn(meshG);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.cullFace(gl.BACK); gl.enable(gl.CULL_FACE);
    }

    /* ===== 主 pass（开启后期时先画进离屏） ===== */
    var usePost = POST_OK && VOL_ON;
    if(usePost){
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(prog.u.uTex, 0);

    gl.uniformMatrix4fv(prog.u.uProj, false, projMat);
    gl.uniformMatrix4fv(prog.u.uView, false, camMat);
    gl.uniform3fv(prog.u.uCam, cam.eye);
    gl.uniform3fv(prog.u.uAmb, scene.amb || [0.045, 0.05, 0.062]);
    gl.uniform3fv(prog.u.uFogCol, scene.fogCol || [0.012, 0.018, 0.026]);
    gl.uniform1f(prog.u.uFogNear, scene.fogNear || 2.2);
    gl.uniform1f(prog.u.uFogFar, scene.fogFar || 11.0);

    for(i = 0; i < 4; i++){
      var L = ls[i];
      if(L){
        gl.uniform3f(prog.uLPos[i], L.x, L.y, L.z);
        gl.uniform3f(prog.uLCol[i], L.r, L.g, L.b);
        gl.uniform1f(prog.uLRange[i], L.range);
      }else{
        gl.uniform3f(prog.uLPos[i], 0, -999, 0);
        gl.uniform3f(prog.uLCol[i], 0, 0, 0);
        gl.uniform1f(prog.uLRange[i], 0.001);
      }
    }
    if(NRM_TEX && EXT_DERIV && NRM_ON){
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, NRM_TEX);
      gl.uniform1i(prog.u.uNrm, 2);
      gl.uniform1f(prog.u.uNrmOn, 1);
      gl.uniform1f(prog.u.uNrmStr, NRM_STR);
      gl.uniform1f(prog.u.uNrmChar, NRM_STR * 0.6);
      gl.activeTexture(gl.TEXTURE0);
    }else{
      gl.uniform1f(prog.u.uNrmOn, 0);
    }
    if(lvp){
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shTex);
      gl.uniform1i(prog.u.uShTex, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniformMatrix4fv(prog.u.uLVP, false, lvp);
      gl.uniform1f(prog.u.uShOn, 1);
      gl.uniform1f(prog.u.uShIdx, shIdx);
    }else{
      gl.uniform1f(prog.u.uShOn, 0);
      gl.uniform1f(prog.u.uShIdx, -1);
    }

    /* 静态世界 */
    if(NRM_ON) gl.uniform1f(prog.u.uNrmStr, NRM_STR);
    bindMesh(worldBuf);
    gl.drawElements(gl.TRIANGLES, worldCount, worldBuf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);

    /* 动态：人物 / 道具 */
    if(meshS.i.length) drawDyn(meshS, false);   /* 先铺接地影，再画人物 */
    if(meshG.i.length) drawDyn(meshG, true);
    if(meshP.i.length) drawDyn(meshP, true);
    if(mesh.i.length) drawDyn(mesh, true);

    if(usePost){
      var oldCC = [0.012, 0.018, 0.026, 1];
      if(lvp && SHL){
        gl.bindFramebuffer(gl.FRAMEBUFFER, shaftFBO);
        gl.viewport(0, 0, shaftW, shaftH);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(shaftProg);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, shTex);
        gl.uniform1i(shaftProg.u.uShTex, 3);
        gl.uniform3f(shaftProg.u.uCamPos, cam.eye[0], cam.eye[1], cam.eye[2]);
        gl.uniform3f(shaftProg.u.uRight, camMat[0], camMat[4], camMat[8]);
        gl.uniform3f(shaftProg.u.uUp, camMat[1], camMat[5], camMat[9]);
        gl.uniform3f(shaftProg.u.uFwd, -camMat[2], -camMat[6], -camMat[10]);
        gl.uniform3f(shaftProg.u.uLightPos, SHL.x, SHL.y, SHL.z);
        gl.uniform3f(shaftProg.u.uLightCol, SHL.r, SHL.g, SHL.b * 0.82);
        gl.uniform1f(shaftProg.u.uTanFov, Math.tan((cam.fov || 1.04) * 0.5));
        gl.uniform1f(shaftProg.u.uAspect, aspect);
        gl.uniform1f(shaftProg.u.uLightRange, Math.min(SHL.range, 8.0));
        gl.uniform1f(shaftProg.u.uMaxDist, 4.4);
        gl.uniform1f(shaftProg.u.uStr, VOL_STR);
        gl.uniformMatrix4fv(shaftProg.u.uLVP, false, lvp);
        drawQuad(shaftProg);
      }
      /* 合成到屏幕 */
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.DEPTH_TEST);
      gl.clearColor(oldCC[0], oldCC[1], oldCC[2], oldCC[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(postProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.uniform1i(postProg.u.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shaftTex);
      gl.uniform1i(postProg.u.uShaft, 1);
      drawQuad(postProg);
      gl.enable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
    }

    anchors.eye = cam.eye;
    if(anchors.player){
      var P4 = [anchors.player.x, anchors.player.y, anchors.player.z, 1];
      function mul(m, v){
        return [ m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12]*v[3],
                 m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13]*v[3],
                 m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]*v[3],
                 m[3]*v[0]+m[7]*v[1]+m[11]*v[2]+m[15]*v[3] ];
      }
      var vp = mul(camMat, P4), cp = mul(projMat, vp);
      anchors.ndc = { x: cp[0]/cp[3], y: cp[1]/cp[3], z: cp[2]/cp[3], w: cp[3] };
    }
    anchors.stats = { verts: worldMesh.v.length / 12, dynVerts: mesh.v.length / 12 + meshP.v.length / 12,
                      ghostVerts: meshG.v.length / 12, playerVerts: meshP.v.length / 12, shadow: !!lvp };
    return anchors;
  }

  function drawDyn(mesh, withDepth){
    /* 人物的椭球/车削体绕序各不相同，这里关掉背面剔除，靠深度缓冲解决遮挡 */
    if(NRM_ON) gl.uniform1f(prog.u.uNrmStr, NRM_STR * 0.30);   /* 脸和衣服的凹凸压低，别成麻子 */
    /* 有自己贴图的网格（外部 glb 转的人物）走 uCharTex，法线图对它们无意义 */
    if(mesh.texId && CHARTEX[mesh.texId]){
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, CHARTEX[mesh.texId]);
      gl.uniform1i(prog.u.uCharTex, 4);
      gl.uniform1f(prog.u.uCharOn, 1.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(prog.u.uNrmOn, 0.0);
    }else{
      gl.uniform1f(prog.u.uCharOn, 0.0);
      if(NRM_TEX && EXT_DERIV && NRM_ON) gl.uniform1f(prog.u.uNrmOn, 1.0);
    }
    gl.disable(gl.CULL_FACE);
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuffers.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dynBuffers.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.i), gl.DYNAMIC_DRAW);
    bindMesh({ vb: dynBuffers.vb, ib: dynBuffers.ib, count: mesh.i.length, big: false });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    /* 关键：动态网格必须写深度。
       以前这里 depthMask(false)，结果是"谁后画谁在上面"——头发永远糊在脸前面，
       鼻子的深度关系也全错。阴影是每块网格最先画的那一片，写深度不影响人。 */
    gl.depthMask(true);
    if(!withDepth) gl.disable(gl.DEPTH_TEST);
    gl.drawElements(gl.TRIANGLES, mesh.i.length, gl.UNSIGNED_SHORT, 0);
    if(!withDepth) gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  function bindMesh(buf){
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.vb);
    var stride = 12 * 4;
    gl.enableVertexAttribArray(prog.aPos); gl.vertexAttribPointer(prog.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(prog.aNrm); gl.vertexAttribPointer(prog.aNrm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(prog.aUv);  gl.vertexAttribPointer(prog.aUv, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(prog.aTint);gl.vertexAttribPointer(prog.aTint, 3, gl.FLOAT, false, stride, 32);
    gl.enableVertexAttribArray(prog.aGlow);gl.vertexAttribPointer(prog.aGlow, 1, gl.FLOAT, false, stride, 44);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.ib);
  }

  return {
    init: init,
    resize: resize,
    buildWorld: buildWorld,
    draw: draw,
    get ok(){ return ok; },
    shadow: function(v){ SH_ON = !!v; },
    volume: function(v){ VOL_ON = !!v; },
    normals: function(v, str){ NRM_ON = !!v; if(str) NRM_STR = str; },
    atlasImg: function(){ return atlasCanvas ? atlasCanvas.toDataURL() : null; },
    nrmImg: function(){ return nrmCanvas ? nrmCanvas.toDataURL() : null; },
    hasNrm: function(){ return !!NRM_TEX; },
    shadowOK: function(){ return shOK; },
    get tex(){ return texReady + '/' + texTotal; },
    pose: function(mode, t, m, once){ return charPose(mode || 'idle', t || 0, m && m.bones, !!(m && m.arms), once || null); },
    modes: function(){ return ['idle', 'walk', 'run', 'crouch', 'crawl', 'back', 'stairs_up', 'stairs_down',
      'turn180', 'throw', 'hit', 'fall', 'dodge', 'slide', 'stun', 'react', 'react_s', 'trip',
      'crouch_in', 'crouch_out', 'open']; },
    cellPx: function(i){ try{ var r = cellOrigin(i); var d = atlasCtx.getImageData(r.x + CELL, r.y + CELL, 1, 1).data; return [d[0], d[1], d[2], d[3]].join(','); }catch(e){ return 'ERR ' + e; } }
  };
})();