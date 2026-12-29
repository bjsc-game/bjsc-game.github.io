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
  var dynBuffers = null;
  var atlasTex = null;
  var camMat = new Float32Array(16), projMat = new Float32Array(16);
  var camPos = [0, 0, 0];
  var dpr = 1;

  /* ---------------- 纹理图集：16 格，每格 128px，全部代码现画 ---------------- */
  var CELL = 128, COLS = 4, ROWS = 5;
  var CELLS = {};                            /* 名称 → 索引 */
  var cnames = ['floor','wainscot','plaster','wood','metal','blackboard','cloth','paper',
                'skin','hair','door','iron','tile','concrete','chalk','noise','shadow'];
  for(var ci = 0; ci < cnames.length; ci++) CELLS[cnames[ci]] = ci;

  function uv(cell){                          /* 取图集某格的中心安全区 */
    var x = (cell % COLS) / COLS, y = Math.floor(cell / COLS) / ROWS;
    return { u0: x + 0.006, v0: y + 0.006, u1: x + 1 / COLS - 0.006, v1: y + 1 / ROWS - 0.006 };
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
    cv.width = CELL * COLS; cv.height = CELL * ROWS;
    var c = cv.getContext('2d');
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
    /* 1 墙裙：墨绿油漆 + 竖缝 */
    (function(){
      var r = pad(1);
      noiseFill(c, r.x, r.y, CELL, CELL, '#25383b', 0.09, 700);
      c.fillStyle = 'rgba(255,255,255,0.05)';
      for(var i = 0; i < 26; i++) c.fillRect(r.x + Math.random()*CELL, r.y, 1, CELL);
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(r.x, r.y + CELL - 8, CELL, 8);
    })();
    /* 2 上部墙面：发黄的白灰 */
    (function(){
      var r = pad(2);
      noiseFill(c, r.x, r.y, CELL, CELL, '#726d61', 0.09, 800);
      c.fillStyle = 'rgba(60,50,40,0.25)';
      for(var i = 0; i < 5; i++) c.fillRect(r.x + Math.random()*CELL, r.y + Math.random()*CELL, 2+Math.random()*40, 1+Math.random()*3);
      c.fillStyle = 'rgba(40,32,26,0.30)'; c.fillRect(r.x, r.y + CELL - 10, CELL, 10);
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
    /* 10 深色木门 */
    (function(){
      var r = pad(10);
      noiseFill(c, r.x, r.y, CELL, CELL, '#3f2a1c', 0.08, 500);
      c.strokeStyle = 'rgba(20,12,8,0.7)'; c.lineWidth = 3;
      c.strokeRect(r.x + 12, r.y + 10, CELL - 24, CELL - 20);
      c.fillStyle = 'rgba(210,190,140,0.55)';
      c.beginPath(); c.arc(r.x + CELL - 28, r.y + CELL / 2, 6, 0, 6.28); c.fill();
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

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /* ---------------- 网格构造器 ---------------- */
  function Mesh(){ this.v = []; this.i = []; this.n = 0; }
  Mesh.prototype.vert = function(x, y, z, nx, ny, nz, u, v, r, g, b, glow){
    var vv = this.v;
    vv.push(x, y, z, nx, ny, nz, u, v, r, g, b, glow || 0);
    return this.n++;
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
      this.vert(p0[0],p0[1],p0[2],p0[3],p0[4],p0[5], q.u0, q.v0, col[0],col[1],col[2], glow);
      this.vert(p1[0],p1[1],p1[2],p1[3],p1[4],p1[5], q.u1, q.v0, col[0],col[1],col[2], glow);
      this.vert(p2[0],p2[1],p2[2],p2[3],p2[4],p2[5], q.u1, q.v1, col[0],col[1],col[2], glow);
      this.vert(p3[0],p3[1],p3[2],p3[3],p3[4],p3[5], q.u0, q.v1, col[0],col[1],col[2], glow);
      this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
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
  var FS = [
    'precision mediump float;',
    'varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vT; varying float vG;',
    'uniform sampler2D uTex; uniform vec3 uCam; uniform vec3 uAmb;',
    'uniform vec3 uLPos[6]; uniform vec3 uLCol[6]; uniform float uLRange[6];',
    'uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;',
    'void main(){',
    '  vec4 tex = texture2D(uTex, vUv);',
    '  vec3 base = tex.rgb * vT;',
    '  vec3 n = normalize(vN);',
    '  vec3 acc = uAmb;',
    '  for(int i = 0; i < 6; i++){',
    '    vec3 d = uLPos[i] - vW;',
    '    float dist = length(d) + 0.0001;',
    '    float att = clamp(1.0 - dist / max(uLRange[i], 0.001), 0.0, 1.0);',
    '    att = pow(att, 1.45);',
    '    float ndl = max(dot(n, d / dist), 0.0);',
    '    acc += uLCol[i] * att * (0.24 + 0.76 * ndl);',
    '  }',
    '  vec3 col = base * acc;',
    '  col += base * vG * 2.2;',
    '  float fg = smoothstep(uFogNear, uFogFar, length(vW - uCam));',
    '  col = mix(col, uFogCol, fg);',
    '  gl_FragColor = vec4(col, tex.a);',
    '}'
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
      var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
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
      ['uProj','uView','uTex','uCam','uAmb','uFogCol','uFogNear','uFogFar'].forEach(function(n){
        prog.u[n] = gl.getUniformLocation(prog, n);
      });
      prog.uLPos = []; prog.uLCol = []; prog.uLRange = [];
      for(var i = 0; i < 6; i++){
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
  }

  /* ---------------- 场景：由地图生成 ---------------- */
  var FURN3D = {
    desk:   { h: 0.30, cell: 'wood',      col: [1.0, 1.0, 1.0],  leg: true },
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
        var rn = roomAt(x, z);
        var t = ROOM_TINT[rn] || [1, 1, 1];
        var cell = (rn === '卫生间') ? 'tile' : ((rn === '楼梯间') ? 'concrete' : 'floor');
        var jitter = 0.42 + ((x * 7 + z * 13) % 5) * 0.026;
        mesh.floorQuad(x, z, CELLS[cell], [t[0] * jitter, t[1] * jitter, t[2] * jitter]);
      }
    }

    /* 墙：整格立起来，朝邻居的一面省掉 */
    for(var z2 = 0; z2 < H3; z2++){
      for(var x2 = 0; x2 < W3; x2++){
        if(!isSolid(x2, z2)) continue;
        var ch = map[z2].charAt(x2);
        if(ch === 'D' || ch === 'L' || ch === 'E') continue;   /* 门和校门单独建 */
        var skip = {
          px: isSolid(x2 + 1, z2), nx: isSolid(x2 - 1, z2),
          pz: isSolid(x2, z2 + 1), nz: isSolid(x2, z2 - 1),
          bottom: true
        };
        /* 侧面：下半截墙裙、上半截白灰 —— 用两个盒子叠出来 */
        mesh.box(x2, 0, z2, 1, 0.46, 1, CELLS.wainscot, [1, 1, 1], skip);
        mesh.box(x2, 0.46, z2, 1, 0.74, 1, CELLS.plaster, [1, 1, 1], { px: skip.px, nx: skip.nx, pz: skip.pz, nz: skip.nz, bottom: true });
        /* 墙顶压一层暗色，从上往下看有厚度 */
        mesh.quad([x2, 1.2, z2 + 1, 0, 1, 0], [x2 + 1, 1.2, z2 + 1, 0, 1, 0],
                  [x2 + 1, 1.2, z2, 0, 1, 0], [x2, 1.2, z2, 0, 1, 0], uv(CELLS.concrete), [0.11, 0.12, 0.15]);
      }
    }

    /* 门框 + 门扇（比墙略薄，颜色区分） */
    var doors = data.DOORS || [];
    for(var di = 0; di < doors.length; di++){
      var dpos = doors[di];
      var isL = dpos.t === 'L';
      mesh.box(dpos.x + 0.06, 0, dpos.z + 0.06, 0.88, 1.16, 0.88,
        CELLS[isL ? 'metal' : 'door'], isL ? [0.8, 0.92, 1.0] : [1, 1, 1], { bottom: true });
      if(isL){
        /* 门禁读卡器：小红灯 */
        mesh.box(dpos.x + 0.86, 0.55, dpos.z + 0.42, 0.06, 0.12, 0.16, CELLS.iron, [0.4,0.4,0.4]);
        mesh.box(dpos.x + 0.905, 0.60, dpos.z + 0.46, 0.02, 0.04, 0.05, CELLS.chalk, [6.0, 0.35, 0.3], null, 3.0);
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
        /* 黑板挂在北墙上 */
        mesh.box(f.x, 0.34, f.y + 0.80, w, 0.44, 0.10, CELLS.blackboard, [1, 1, 1]);
        mesh.box(f.x, 0.30, f.y + 0.86, w, 0.05, 0.20, CELLS.wood, [0.92, 0.9, 0.86]);   /* 粉笔槽 */
        continue;
      }
      if(f.t === 'desk'){
        /* 桌面 + 四条腿 */
        mesh.box(f.x + 0.05, hh - 0.05, f.y + 0.05, w - 0.10, 0.05, d - 0.10, CELLS.wood, [1.05, 1.0, 0.95], { bottom: true });
        var lg = 0.05;
        [[f.x + 0.08, f.y + 0.08], [f.x + w - 0.13, f.y + 0.08], [f.x + 0.08, f.y + d - 0.13], [f.x + w - 0.13, f.y + d - 0.13]].forEach(function(p){
          mesh.box(p[0], 0, p[1], lg, hh - 0.05, lg, CELLS.iron, [0.55, 0.6, 0.65]);
        });
        /* 桌面上一张卷子 */
        if((f.x + f.y) % 3 === 0){
          mesh.quad([f.x + 0.25, hh + 0.001, f.y + 0.55, 0,1,0], [f.x + 0.85, hh + 0.001, f.y + 0.55, 0,1,0],
                    [f.x + 0.85, hh + 0.001, f.y + 0.20, 0,1,0], [f.x + 0.25, hh + 0.001, f.y + 0.20, 0,1,0], uv(CELLS.paper), [1, 1, 1]);
        }
        continue;
      }
      if(f.t === 'plant'){
        mesh.box(f.x + 0.22, 0, f.y + 0.22, 0.56, 0.24, 0.56, CELLS.wood, [0.7, 0.55, 0.45]);
        mesh.box(f.x + 0.16, 0.24, f.y + 0.16, 0.68, 0.26, 0.68, CELLS.noise, spec.col, null, 0, false);
        continue;
      }
      /* 其余：柜子 / 书架 / 柜台 / 长椅 —— 一个box + 顶部高光条 */
      mesh.box(f.x, 0, f.y, w, hh, d, CELLS[spec.cell], spec.col, { bottom: true });
      mesh.box(f.x, hh, f.y, w, 0.03, d, CELLS[spec.cell], [1.15, 1.12, 1.06], { bottom: true });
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

  function buildPlayer(mesh, p, t){
    var cx = p.x, cz = p.z, ang = p.ang;

    shadowQuad(mesh, cx, cz, 0.24);
    var walk = p.moving ? Math.sin(t * 11) : 0;
    var bob = p.moving ? Math.abs(Math.sin(t * 11)) * 0.012 : Math.sin(t * 2.1) * 0.006;
    var shirt = [1.30, 1.33, 1.40], pants = [0.26, 0.30, 0.42], skin = [1.20, 1.12, 1.02];
    /* 腿 */
    charBox(mesh, cx, cz, ang, -0.075, walk * 0.075, 0.02, 0.11, 0.34, 0.13, CELLS.wainscot, pants);
    charBox(mesh, cx, cz, ang,  0.075, -walk * 0.075, 0.02, 0.11, 0.34, 0.13, CELLS.wainscot, pants);
    /* 身体（校服白衬衫） */
    charBox(mesh, cx, cz, ang, 0, 0, 0.33 + bob, 0.29, 0.30, 0.19, CELLS.plaster, shirt);
    /* 手臂 */
    charBox(mesh, cx, cz, ang, -0.175, -walk * 0.05, 0.36 + bob, 0.09, 0.28, 0.11, CELLS.plaster, [0.8,0.82,0.88]);
    charBox(mesh, cx, cz, ang,  0.175,  walk * 0.05, 0.36 + bob, 0.09, 0.28, 0.11, CELLS.plaster, [0.8,0.82,0.88]);
    /* 头 + 头发 */
    charBox(mesh, cx, cz, ang, 0, 0, 0.63 + bob, 0.19, 0.20, 0.19, CELLS.skin, skin);
    charBox(mesh, cx, cz, ang, 0, -0.02, 0.80 + bob, 0.21, 0.05, 0.21, CELLS.hair, [1,1,1]);
    /* 手里的手电：一点暖光 */
    charBox(mesh, cx, cz, ang, 0.17, 0.16, 0.44 + bob, 0.06, 0.06, 0.12, CELLS.chalk, [4.0, 3.2, 1.8], 2.4);
    return { x: cx, y: 0.68 + bob, z: cz };
  }

  function buildGhost(mesh, g, t){
    var cx = g.x, cz = g.z, ang = g.ang;
    shadowQuad(mesh, cx, cz, 0.34);
    var float = Math.sin(t * 1.7) * 0.022;
    var sway = Math.sin(t * 1.15) * 0.03;
    var red = [1.0, 1.0, 1.0], pale = [1.12, 1.06, 1.0], hair = [1, 1, 1];
    var y0 = 0.02 + float;
    /* 红裙：两层圆台，下摆更宽 */
    mesh.cone(cx, cz, y0, y0 + 0.30, 0.34, 0.22, 10, CELLS.cloth, red);
    mesh.cone(cx, cz, y0 + 0.30, y0 + 0.52, 0.22, 0.16, 10, CELLS.cloth, red);
    /* 上身 */
    charBox(mesh, cx, cz, ang, 0, 0, y0 + 0.50, 0.26, 0.24, 0.17, CELLS.cloth, [0.92, 0.9, 0.92]);
    /* 长臂：追赶时前伸 */
    var reach = g.chase ? 0.26 : 0.05;
    [-1, 1].forEach(function(s){
      charBox(mesh, cx, cz, ang, s * 0.16, reach * 0.6, y0 + 0.44, 0.075, 0.34, 0.09, CELLS.skin, pale);
      charBox(mesh, cx, cz, ang, s * 0.17, reach, y0 + 0.30, 0.065, 0.16, 0.08, CELLS.skin, pale);
    });
    /* 头：惨白，微微歪 */
    charBox(mesh, cx, cz, ang, sway * 0.6, 0, y0 + 0.74, 0.20, 0.21, 0.20, CELLS.skin, pale);
    /* 头发：贴在后脑的一层，再垂到腰（薄片，走路时会摆） */
    charBox(mesh, cx, cz, ang, 0, -0.055, y0 + 0.80, 0.215, 0.16, 0.14, CELLS.hair, hair);
    charBox(mesh, cx, cz, ang, 0, -0.10, y0 + 0.52, 0.20, 0.30, 0.075, CELLS.hair, hair);
    charBox(mesh, cx, cz, ang, -0.105, -0.03, y0 + 0.60, 0.045, 0.34, 0.13, CELLS.hair, hair);
    charBox(mesh, cx, cz, ang,  0.105, -0.03, y0 + 0.60, 0.045, 0.34, 0.13, CELLS.hair, hair);
    /* 额前垂下来的一道，把脸切一半 */
    charBox(mesh, cx, cz, ang, -0.02, 0.10, y0 + 0.90, 0.16, 0.03, 0.10, CELLS.hair, hair);
    /* 脸：两只红瞳 + 咧嘴（自发光） */
    var ca = Math.cos(ang), sa = Math.sin(ang);
    function fp(ox, oz, y, w, h, col, glow){
      var wx = cx + ox * ca - oz * sa, wz = cz + ox * sa + oz * ca;
      /* 面朝 ang 的薄片 */
      var nx = sa, nz = -ca;
      var rx = ca * w / 2, rz = sa * w / 2;
      mesh.quad([wx - rx, y, wz - rz, nx, 0, nz], [wx + rx, y, wz + rz, nx, 0, nz],
                [wx + rx, y + h, wz + rz, nx, 0, nz], [wx - rx, y + h, wz - rz, nx, 0, nz],
                uv(CELLS.chalk), col, glow);
    }
    fp(-0.055, 0.101, y0 + 0.845, 0.055, 0.028, [7.0, 0.35, 0.3], 3.0);
    fp( 0.055, 0.101, y0 + 0.845, 0.055, 0.028, [7.0, 0.35, 0.3], 3.0);
    fp( 0,      0.102, y0 + 0.785, 0.13, 0.035, [1.0, 0.06, 0.05], 1.4);
    /* 手里的戒尺 */
    charBox(mesh, cx, cz, ang, 0.26, reach + 0.10, y0 + 0.34, 0.035, 0.035, 0.42, CELLS.wood, [1.3, 1.1, 0.8]);
    if(g.chase) charBox(mesh, cx, cz, ang, 0.26, reach + 0.10, y0 + 0.52, 0.05, 0.20, 0.05, CELLS.wood, [1.3, 1.1, 0.8]);
    /* 抱着的卷子 */
    charBox(mesh, cx, cz, ang, -0.24, reach + 0.02, y0 + 0.34, 0.22, 0.015, 0.30, CELLS.paper, [1, 1, 1]);
    charBox(mesh, cx, cz, ang, -0.24, reach + 0.02, y0 + 0.355, 0.22, 0.015, 0.30, CELLS.paper, [0.92, 0.9, 0.86]);
    return { x: cx, y: y0 + 0.86, z: cz };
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
  function draw(scene){
    if(!ok) return null;
    var cam = scene.cam;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(prog.u.uTex, 0);

    var aspect = canvas.width / canvas.height;
    projMat = perspective(cam.fov || 1.04, aspect, 0.04, 44);
    camMat = lookAt(cam.eye, cam.target, [0, 1, 0]);
    camPos = cam.eye;
    gl.uniformMatrix4fv(prog.u.uProj, false, projMat);
    gl.uniformMatrix4fv(prog.u.uView, false, camMat);
    gl.uniform3fv(prog.u.uCam, cam.eye);
    gl.uniform3fv(prog.u.uAmb, scene.amb || [0.045, 0.05, 0.062]);
    gl.uniform3fv(prog.u.uFogCol, scene.fogCol || [0.012, 0.018, 0.026]);
    gl.uniform1f(prog.u.uFogNear, scene.fogNear || 2.2);
    gl.uniform1f(prog.u.uFogFar, scene.fogFar || 11.0);

    /* 光源：取离相机最近的 6 个 */
    var ls = (scene.lights || []).slice();
    ls.sort(function(a, b){
      var da = (a.x - cam.eye[0]) ** 2 + (a.z - cam.eye[2]) ** 2;
      var db = (b.x - cam.eye[0]) ** 2 + (b.z - cam.eye[2]) ** 2;
      return da - db;
    });
    for(var i = 0; i < 6; i++){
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

    /* 静态世界 */
    bindMesh(worldBuf);
    gl.drawElements(gl.TRIANGLES, worldCount, worldBuf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);

    /* 动态：人物 / 道具。鬼吃深度（会被墙挡住 → 你可以藏），
       玩家和道具不吃深度（镜头永远在自己身上，绝不会因为几何遮挡看不见自己）。 */
    var meshG = new Mesh();
    if(scene.ghost) buildGhost(meshG, scene.ghost, scene.time);

    var mesh = new Mesh();
    var anchors = { player: null, ghost: null, items: [] };
    var t = scene.time;
    if(scene.player) anchors.player = buildPlayer(mesh, scene.player, t);
    if(scene.ghost) anchors.ghost = { x: scene.ghost.x, y: 0.9, z: scene.ghost.z };
    if(scene.items) for(var k = 0; k < scene.items.length; k++) anchors.items.push(buildItem(mesh, scene.items[k]));

    if(meshG.i.length) drawDyn(meshG, true);
    if(mesh.i.length) drawDyn(mesh, false);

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
    anchors.stats = { verts: worldMesh.v.length / 12, dynVerts: mesh.v.length / 12 };
    return anchors;
  }

  function drawDyn(mesh, withDepth){
    gl.bindBuffer(gl.ARRAY_BUFFER, dynBuffers.vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dynBuffers.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.i), gl.DYNAMIC_DRAW);
    bindMesh({ vb: dynBuffers.vb, ib: dynBuffers.ib, count: mesh.i.length, big: false });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if(!withDepth) gl.disable(gl.DEPTH_TEST);
    gl.drawElements(gl.TRIANGLES, mesh.i.length, gl.UNSIGNED_SHORT, 0);
    if(!withDepth) gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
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
    get ok(){ return ok; }
  };
})();
