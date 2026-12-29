/* 逃离自习室 · 占位页脚本
   约定（与 bjsc/、cards/ 一致）：
   - 原生 JS，IIFE 包裹，不引外部依赖
   - 存档只写 localStorage，键名带版本前缀
   - 返回大厅用 location.href="../"（escape/ 是仓库根目录下的子目录）
   - 版本指纹写在 index.html 里：assets/app.js?v=1，大厅角标会自动读这个数字
   - 游戏本体还没写，这里先落好骨架：入口、导航、存档口子、暴露 ESCAPE 供后续填逻辑 */
(function(){
"use strict";

var VERSION = "1";

/* 存档键：换大版本或改存档结构时才改后缀，避免老档把新逻辑读崩 */
var SAVE_KEY = "escape_v1_saves";

/* ---------------- 公共小工具 ---------------- */
function $(sel, root){ return (root || document).querySelector(sel); }
function $$(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

function readJSON(key, dft){
  try{
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : dft;
  }catch(e){ return dft; }
}
function writeJSON(key, val){
  try{ localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch(e){ return false; }   /* 隐私模式 / 空间满：静默降级，不打断页面 */
}

/* ---------------- 存档（骨架） ----------------
   正式版往这里存：所在区域、背包、已搜过的柜子、追捕者状态、战绩。
   现在只记一次到访，用来验证读写链路是通的。 */
var Save = {
  load: function(){ return readJSON(SAVE_KEY, null); },
  save: function(state){ return writeJSON(SAVE_KEY, state); },
  clear: function(){
    try{ localStorage.removeItem(SAVE_KEY); }catch(e){}
  },
  touch: function(){
    var s = this.load() || { firstVisit: Date.now(), visits: 0 };
    s.visits = (s.visits || 0) + 1;
    s.lastVisit = Date.now();
    this.save(s);
    return s;
  }
};

/* ---------------- 导航 ---------------- */
function goHome(){
  location.href = "../";
}

function bindNav(){
  $$('[data-nav="home"]').forEach(function(el){
    el.addEventListener("click", goHome);
  });
  /* 手机返回键 / 键盘 Esc 都回大厅，和 cards 的行为保持一致 */
  document.addEventListener("keydown", function(e){
    if(e.key === "Escape") goHome();
  });
}

/* ---------------- 版本角标 ---------------- */
function showVersion(){
  var chip = $("#verChip");
  if(!chip) return;
  chip.textContent = "v" + VERSION;
  chip.hidden = false;
}

/* ---------------- 入口 ---------------- */
function boot(){
  bindNav();
  showVersion();
  Save.touch();
}

/* 给后续接游戏逻辑留的挂载点：把引擎写进 ESCAPE.engine.start()，页面切到真游戏时再调 */
window.ESCAPE = {
  version: VERSION,
  saveKey: SAVE_KEY,
  Save: Save,
  engine: {
    started: false,
    start: function(){
      /* TODO: 地图/视野/道具/追捕 AI/撤离 都在这一步之后展开 */
      this.started = true;
      return this;
    }
  }
};

if(document.readyState === "loading"){
  document.addEventListener("DOMContentLoaded", boot);
}else{
  boot();
}
})();
