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
/* v203：斜俯视投影（oblique 2.5D）。世界深度 y（越靠画面下方越近）每 1px 给屏幕 x 加 SX px，
   高度 z 仍然竖直——地砖/墙/家具都变成"平行四边形顶面 + 竖直立面"的斜立体块，不再是平面方格。
   玩法坐标（碰撞、寻路、射线）全在原来的世界网格坐标里，只在渲染时投影。 */
var SX = 0.5;
function projX(x, y){ return x + SX * y; }
var PW = 0;   /* 投影后的世界宽 = WW + SX*WH（floorLoad/buildWorld 时算） */

/* ================= 地图数据 ================= */
/* ================= 楼层 =================
   两层用同一套网格（40×26），楼梯间都在 x9..14 / y13..24，里面各有一部楼梯，
   是上下楼唯一的通道。一层是自习室校区（校门在 1F 最南），二层是档案层。 */
var rotHintT = 0;
var FLOORS = [
  { id:1, name:'一楼', tag:'1F',
    map:[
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
],
    rooms:[
  {name:'自习室 A',x:1,y:1,w:12,h:7},
  {name:'自习室 B',x:15,y:1,w:12,h:7},
  {name:'教导处',x:29,y:1,w:10,h:7},
  {name:'主走廊',x:1,y:9,w:38,h:3},
  {name:'储物间',x:1,y:13,w:7,h:12},
  {name:'楼梯间',x:9,y:13,w:6,h:12},
  {name:'卫生间',x:16,y:13,w:8,h:12},
  {name:'门卫室',x:25,y:13,w:6,h:12},
  {name:'门厅',x:32,y:13,w:7,h:12}
],
    furn:[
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
],
    items:[
  {t:'chalk',x:11,y:2},
  {t:'chalk',x:6,y:2, box:true, rest:24},
  {t:'chalk',x:37,y:4, box:true, rest:24},
  {t:'chalk',x:34,y:22},
  {t:'plan',x:27,y:17}
],
    /* v179：电池不再散在地上——都收在房间的抽屉、柜子、货架里，走到家具边按 E 拉开才有 */
    stashes:[
      {x:5,y:6, label:'自习室 A 的课桌抽屉', kind:'drawer'},
      {x:33,y:2, label:'教导处的书架', kind:'shelf'},
      {x:1,y:14, label:'储物间的货架', kind:'shelf'}
    ],
    lamps:[{x:4,y:10},{x:12,y:10},{x:20,y:10},{x:28,y:10},{x:36,y:10},{x:35,y:23},{x:11,y:17}],
    patrol:[[33,10],[36,14],[36,22],[33,17],[24,10],[16,10],[12,10],[4,10],[28,10],[20,10]],
    start:{x:3,y:2}, hunter:{x:30,y:10}, stair:{x:11,y:22}, gpatrol:[[20,10]], dpatrol:[[35,4],[34,10],[22,10],[10,10]]
  },
  { id:2, name:'二楼', tag:'2F',
    map:[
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
  "########################################"
],
    rooms:[
      {name:'档案室',x:1,y:1,w:12,h:7},
      {name:'广播室',x:15,y:1,w:12,h:7},
      {name:'器材室',x:29,y:1,w:10,h:7},
      {name:'二层走廊',x:1,y:9,w:38,h:3},
      {name:'旧书库',x:1,y:13,w:7,h:12},
      {name:'楼梯间',x:9,y:13,w:6,h:12},
      {name:'卫生间',x:16,y:13,w:8,h:12},
      {name:'露台',x:25,y:13,w:13,h:12}
    ],
    furn:[
      {t:'board',x:2,y:1,w:10,h:1,s:true},
      {t:'locker',x:2,y:3,w:1,h:1,s:true},{t:'locker',x:3,y:3,w:1,h:1,s:true},
      {t:'locker',x:2,y:5,w:1,h:1,s:true},{t:'locker',x:3,y:5,w:1,h:1,s:true},
      {t:'shelf',x:5,y:2,w:2,h:1,s:true},{t:'shelf',x:9,y:2,w:2,h:1,s:true},
      {t:'desk',x:5,y:6,w:2,h:1,s:true},{t:'desk',x:9,y:6,w:2,h:1,s:true},
      {t:'board',x:16,y:1,w:10,h:1,s:true},
      {t:'counter',x:17,y:3,w:4,h:1,s:true},
      {t:'desk',x:16,y:6,w:2,h:2,s:true},{t:'desk',x:20,y:6,w:2,h:2,s:true},{t:'desk',x:23,y:6,w:2,h:2,s:true},
      {t:'shelf',x:30,y:2,w:2,h:1,s:true},{t:'shelf',x:33,y:2,w:2,h:1,s:true},{t:'shelf',x:36,y:2,w:2,h:1,s:true},
      {t:'bench',x:30,y:6,w:3,h:1,s:true},
      {t:'shelf',x:1,y:14,w:2,h:1,s:true},{t:'shelf',x:1,y:17,w:2,h:1,s:true},{t:'shelf',x:5,y:20,w:2,h:1,s:true},
      {t:'stairs',x:10,y:15,w:4,h:7,s:false},
      {t:'puddle',x:18,y:16,w:2,h:1,s:false},{t:'puddle',x:20,y:21,w:2,h:1,s:false},
      {t:'counter',x:25,y:14,w:4,h:1,s:true},
      {t:'bench',x:30,y:16,w:2,h:1,s:true},{t:'bench',x:34,y:19,w:2,h:1,s:true},
      {t:'plant',x:37,y:22,w:1,h:1,s:false}
    ],
    items:[
      {t:'chalk',x:7,y:7},{t:'chalk',x:27,y:21},
      {t:'chalk',x:9,y:6, box:true, rest:24},
      {t:'chalk',x:35,y:5, box:true, rest:24},
      {t:'plan',x:36,y:18}
    ],
    stashes:[
      {x:28,y:2, label:'广播塔间的控制台抽屉', kind:'drawer'},
      {x:18,y:16, label:'旧阁楼的旧木箱', kind:'cabinet'}
    ],
    lamps:[{x:12,y:10},{x:28,y:10},{x:33,y:22}],
    patrol:[[4,10],[12,10],[20,10],[28,10],[34,10],[33,17],[24,10],[16,10],[8,10]],
    start:{x:11,y:22}, hunter:{x:30,y:10}, stair:{x:11,y:22}, gpatrol:[[14,10],[32,10]], dpatrol:[[35,4],[34,10],[20,10],[8,10]]
  },
  { id:3, name:'三楼', tag:'3F',
    map:[
  "########################################",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "#...........#............#.............#",
  "######D###########D#############D#######",
  "#......................................#",
  "#......................................#",
  "####D######D########D########D######D###",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "#.......#......#.........#.......#.....#",
  "########################################",
    ],
    rooms:[
      {name:'实验室·西',x:1,y:1,w:11,h:10},
      {name:'实验室·东',x:13,y:1,w:12,h:10},
      {name:'仪器室',x:26,y:1,w:13,h:10},
      {name:'三层走廊',x:1,y:12,w:38,h:2},
      {name:'储藏室',x:1,y:15,w:7,h:10},
      {name:'楼梯间',x:9,y:15,w:6,h:10},
      {name:'准备室',x:16,y:15,w:9,h:10},
      {name:'标本室',x:26,y:15,w:7,h:10},
      {name:'配电间',x:34,y:15,w:5,h:10}
    ],
    furn:[
      {t:'board',x:2,y:1,w:6,h:1,s:true},
      {t:'bench',x:3,y:4,w:3,h:1,s:true},{t:'bench',x:3,y:7,w:3,h:1,s:true},
      {t:'counter',x:7,y:5,w:3,h:1,s:true},{t:'shelf',x:9,y:2,w:2,h:1,s:true},
      {t:'board',x:14,y:1,w:8,h:1,s:true},
      {t:'bench',x:15,y:4,w:4,h:1,s:true},{t:'bench',x:15,y:7,w:4,h:1,s:true},
      {t:'locker',x:22,y:2,w:1,h:1,s:true},{t:'desk',x:20,y:8,w:2,h:1,s:true},
      {t:'shelf',x:27,y:2,w:3,h:1,s:true},{t:'shelf',x:31,y:2,w:3,h:1,s:true},
      {t:'shelf',x:35,y:2,w:2,h:1,s:true},{t:'counter',x:27,y:6,w:5,h:1,s:true},
      {t:'bench',x:33,y:7,w:3,h:1,s:true},
      {t:'plant',x:6,y:13,w:1,h:1,s:false},{t:'plant',x:30,y:13,w:1,h:1,s:false},
      {t:'shelf',x:2,y:16,w:2,h:1,s:true},{t:'shelf',x:2,y:19,w:2,h:1,s:true},
      {t:'locker',x:5,y:22,w:1,h:1,s:true},
      {t:'stairs',x:10,y:17,w:4,h:7,s:false},
      {t:'counter',x:17,y:16,w:5,h:1,s:true},{t:'desk',x:21,y:19,w:2,h:1,s:true},
      {t:'shelf',x:17,y:22,w:2,h:1,s:true},
      {t:'shelf',x:27,y:16,w:2,h:1,s:true},{t:'shelf',x:27,y:19,w:2,h:1,s:true},
      {t:'bench',x:30,y:22,w:2,h:1,s:true},
      {t:'counter',x:35,y:16,w:3,h:1,s:true},{t:'locker',x:35,y:20,w:1,h:1,s:true},
      {t:'puddle',x:14,y:20,w:2,h:1,s:false}
    ],
    items:[
      {t:'chalk',x:19,y:22},{t:'chalk',x:36,y:8},
      {t:'chalk',x:36,y:4, box:true, rest:24},
      {t:'chalk',x:20,y:20, box:true, rest:24},
      {t:'plan',x:30,y:4}
    ],
    stashes:[
      {x:7,y:5, label:'实验室西的实验台抽屉', kind:'drawer'},
      {x:27,y:2, label:'仪器室的仪器柜', kind:'cabinet'}
    ],
    lamps:[{x:6,y:12},{x:20,y:12},{x:34,y:12},{x:11,y:18}],
    patrol:[[4,12],[14,12],[24,12],[34,12],[30,20],[20,20],[10,20]],
    gpatrol:[[18,12],[30,12]],
    dpatrol:[[19,5],[18,12],[32,12],[6,12]],
    start:{x:11,y:23}, hunter:{x:32,y:12}, stair:{x:11,y:22}
  },
  { id:4, name:'四楼', tag:'4F',
    map:[
  "########################################",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "#........................#.............#",
  "########D#######################D#######",
  "#......................................#",
  "#......................................#",
  "####D######D########D###################",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "#..............#.......................#",
  "########################################",
    ],
    rooms:[
      {name:'大礼堂',x:1,y:1,w:24,h:10},
      {name:'广播塔间',x:26,y:1,w:13,h:10},
      {name:'顶层走廊',x:1,y:12,w:38,h:2},
      {name:'露台',x:1,y:15,w:8,h:10},
      {name:'楼梯间',x:9,y:15,w:6,h:10},
      {name:'旧阁楼',x:16,y:15,w:23,h:10}
    ],
    furn:[
      {t:'board',x:2,y:1,w:6,h:1,s:true},
      {t:'bench',x:4,y:4,w:4,h:1,s:true},{t:'bench',x:4,y:7,w:4,h:1,s:true},
      {t:'bench',x:10,y:4,w:4,h:1,s:true},{t:'bench',x:10,y:7,w:4,h:1,s:true},
      {t:'counter',x:14,y:8,w:2,h:1,s:true},
      {t:'counter',x:28,y:2,w:4,h:1,s:true},{t:'shelf',x:33,y:2,w:2,h:1,s:true},
      {t:'locker',x:28,y:7,w:1,h:1,s:true},{t:'desk',x:36,y:5,w:2,h:1,s:true},
      {t:'plant',x:12,y:13,w:1,h:1,s:false},{t:'plant',x:26,y:13,w:1,h:1,s:false},
      {t:'plant',x:2,y:16,w:1,h:1,s:false},{t:'plant',x:6,y:16,w:1,h:1,s:false},
      {t:'plant',x:2,y:21,w:1,h:1,s:false},{t:'plant',x:6,y:21,w:1,h:1,s:false},
      {t:'bench',x:3,y:23,w:3,h:1,s:true},
      {t:'stairs',x:10,y:17,w:4,h:7,s:false},
      {t:'shelf',x:18,y:16,w:2,h:1,s:true},{t:'shelf',x:22,y:16,w:2,h:1,s:true},
      {t:'bench',x:26,y:17,w:3,h:1,s:true},{t:'bench',x:30,y:17,w:3,h:1,s:true},
      {t:'bench',x:34,y:17,w:3,h:1,s:true},
      {t:'counter',x:28,y:22,w:4,h:1,s:true},{t:'locker',x:36,y:22,w:1,h:1,s:true},
      {t:'puddle',x:20,y:20,w:2,h:1,s:false}
    ],
    items:[
      {t:'chalk',x:16,y:9},
      {t:'chalk',x:20,y:3, box:true, rest:24},
      {t:'chalk',x:31,y:21, box:true, rest:24},
      {t:'plan',x:35,y:8}
    ],
    stashes:[
      {x:17,y:3, label:'广播室的播音台抽屉', kind:'drawer'},
      {x:2,y:3, label:'档案室的档案柜', kind:'cabinet'},
      {x:1,y:17, label:'旧书库的书架', kind:'shelf'}
    ],
    lamps:[{x:8,y:12},{x:28,y:12},{x:11,y:18}],
    patrol:[[4,12],[16,12],[30,12],[34,20],[24,18],[8,18]],
    gpatrol:[[20,12],[32,12]],
    dpatrol:[[17,4],[30,12],[16,12],[6,12]],
    start:{x:11,y:23}, hunter:{x:30,y:12}, stair:{x:11,y:22}
  }
];
/* ================= 存档点：每层两台打印机 =================
   不自动存档，只有走到打印机前按 E 才记一次。位置都挑在走廊/门口这些走得通的地方。 */
var PRINTER_POS = [
  [[18, 9], [36, 20]],   /* 1F 主走廊中段 / 门厅 */
  [[18, 9], [29, 20]],   /* 2F 二层走廊 / 露台 */
  [[18, 12], [37, 20]],  /* 3F 三层走廊 / 配电间 */
  [[18, 12], [29, 20]]   /* 4F 顶层走廊 / 旧阁楼 */
];
FLOORS.forEach(function(F, f){
  var pos = PRINTER_POS[f] || [];
  for(var i = 0; i < pos.length; i++){
    F.furn.push({ t:'printer', x:pos[i][0], y:pos[i][1], w:1, h:1, s:true });
  }
});

var MAP = FLOORS[0].map, ROOMS = FLOORS[0].rooms, FURN = FLOORS[0].furn,
    ITEMS = FLOORS[0].items, LAMPS = FLOORS[0].lamps, PATROL = FLOORS[0].patrol,
    START = FLOORS[0].start, HUNTER_START = FLOORS[0].hunter;
var HIDE = {
  locker:{label:'储物柜里', safe:24, line:'柜门从里面轻轻合上，只留一条缝。外面的声音一下子变得很近。'},
  shelf:{label:'书架后', safe:30, line:'你贴在书架背后，书脊的灰尘味直往鼻子里钻。'},
  desk:{label:'课桌下', safe:34, line:'你缩进课桌底下，膝盖顶着桌板，把呼吸压到最轻。'},
  counter:{label:'柜台下', safe:36, line:'你蹲进柜台底下，台面的影子把你整个人盖住。'},
  bench:{label:'长椅下', safe:38, line:'你滚到长椅底下，脸贴着冰凉的地砖，能听见自己的牙在抖。'},
  board:{label:'黑板后', safe:42, line:'黑板和墙之间有一道缝。你侧身挤进去，粉笔灰落在肩上。'}
};
/* LAMPS / START / PATROL 现在按楼层走，见 FLOORS */

/* ================= 解密锁（三道，全部是做题） ================= */
var PUZZLES = [
  { id:'drawer', name:'教导处抽屉', sub:'数字密码锁', tx:30, ty:6, r:82, reward:'card', floor:0,
    ask:'抽屉拉着锁。锁舌上贴了一张便签：解出这组题，锁自己会开。',
    done:'「嗒。」抽屉弹开一条缝——门禁卡就躺在里面，背面用铅笔写着「快跑」。' },
  { id:'safe', name:'门卫室保险柜', sub:'转盘密码锁', tx:26, ty:14, r:86, reward:'key', floor:0,
    ask:'保险柜的转盘转不动，旁边粘着一张卷边的题卡。',
    done:'柜门松开了。里面只有一串钥匙，齿缝里卡着粉笔灰。' },
  { id:'gate', name:'校门门禁', sub:'门锁密码', gate:true, tx:35, ty:24, r:0, floor:0,
    ask:'铁栅栏落着，门内侧有一个小小的密码键盘，绿色的灯在闪。',
    done:'门闩弹开了。' },
  { id:'fuse', name:'档案室配电柜', sub:'线路图纸锁', tx:3, ty:6, r:80, reward:'fuse', floor:1,
    ask:'配电柜的门开着，里面空出一格，贴着一张线路图：把这组题算完，柜子才会把备件送出来。',
    done:'柜子滑出一根玻璃管保险丝。楼下的总闸缺的就是它。' },
  { id:'lab', name:'实验室操作台', sub:'实验记录锁', tx:18, ty:9, r:80, reward:'battery', floor:2,
    ask:'操作台上摊着一份没写完的实验记录。抽屉是电子锁，题目就是这一组。',
    done:'抽屉里是一整排备用电池。手电重新亮得像新的一样。' },
  { id:'tower', name:'顶楼广播塔', sub:'总台密码', tx:30, ty:4, r:80, reward:'broadcast', floor:3,
    ask:'总台的面板上贴着一张褪色的节目单。密码要算出来，全校的喇叭才会响。',
    done:'整栋楼的喇叭同时嗡了一下——所有听着的东西，都抬起了头。' },
  { id:'radio', name:'广播室控制台', sub:'播音单密码', tx:18, ty:4, r:78, reward:'radio', floor:1,
    ask:'控制台上压着一张手写的播音单，话筒还热着。密码就是这一组题。',
    done:'喇叭「滋——」地响了一声。整栋楼的走廊里，都是你刚才那句话的回声。' }
];
(function(){ for(var i=0;i<PUZZLES.length;i++){ var p=PUZZLES[i]; if(p.floor === undefined) p.floor = 0; p.px=(p.tx+0.5)*TILE; p.py=(p.ty+0.5)*TILE; } })();
/* ================= 总闸：楼梯间墙上的配电箱，拉一次整层顶灯全灭 ================= */
var FUSE = {tx:12, ty:22, r:60};
FUSE.px = (FUSE.tx + 0.5) * TILE; FUSE.py = (FUSE.ty + 0.5) * TILE;

function puzzleById(id){ for(var i=0;i<PUZZLES.length;i++) if(PUZZLES[i].id===id) return PUZZLES[i]; return null; }

/* 两层同尺寸，切层时重算；碰撞格每层独立缓存 */
var W = 40, H = 26, WW = W * TILE, WH = H * TILE;

/* ================= 网格 ================= */
var SOLID = [];
var solidGrid = null;
function buildSolidFor(F){
  var g = new Uint8Array(W * H);
  for(var i = 0; i < F.furn.length; i++){
    var f = F.furn[i];
    if(!f.s) continue;
    for(var y = f.y; y < f.y + f.h; y++){
      for(var x = f.x; x < f.x + f.w; x++){ g[y * W + x] = 1; }
    }
  }
  return g;
}

/* ================= 楼层切换 ================= */
var WORLDS = [];      /* 每层烘好的静态世界画布 */
var EXPLORED = [];    /* 每层独立的"记忆光"画布 */

function newExplored(f){
  var cv = document.createElement('canvas');
  cv.width = WW; cv.height = WH;
  var cx = cv.getContext('2d');
  cx.clearRect(0, 0, WW, WH);
  EXPLORED[f] = cv;
  exploredCv = cv; exploredCx = cx;
}
function floorLoad(f){
  var F = FLOORS[f];
  MAP = F.map; ROOMS = F.rooms; FURN = F.furn; ITEMS = F.items;
  LAMPS = F.lamps; PATROL = F.patrol; START = F.start; HUNTER_START = F.hunter;
  W = MAP[0].length; H = MAP.length; WW = W * TILE; WH = H * TILE;
  if(!SOLID[f]) SOLID[f] = buildSolidFor(F);
  solidGrid = SOLID[f];
  /* v198：世界图改 2 倍超采样后，单层就 ~27MB；四层全缓存会撑爆手机内存。
     只留当前层，换层时重烘焙（worldCv 只是一次性静态层，切层有淡入遮着） */
  buildWorld();
  if(!EXPLORED[f]) newExplored(f);
  else { exploredCv = EXPLORED[f]; exploredCx = exploredCv.getContext('2d'); }
  makeGhosts(F);
  makeDean(F, f);
  loadItems(f);
  loadStashes(f);
  G.floor = f;
}
/* ---------------- 楼道里的巡逻幽灵 ----------------
   它们不扑人，只当警报器：看见你就抬手喊一声，把鬼老师叫到这一层。 */
var GHOSTS = [];
function makeGhosts(F){
  GHOSTS = [];
  CONEFAN = {};   /* 换层后锥子的历史长度作废，免得从上一层的位置插值过来 */
  var gp = F.gpatrol || [];
  for(var i = 0; i < gp.length; i++){
    GHOSTS.push({ x:(gp[i][0] + 0.5) * TILE, y:(gp[i][1] + 0.5) * TILE, face:0,
                  pi:i % gp.length, path:gp, alert:0, warm:0, pause:0,
                  look:null, lookT:0, litT:0, litSum:0, litCool:0, litLure:false, range:168,
                  bob:Math.random() * 6.3, spd:50 + i * 6 });
  }
}

/* ---------------- v216：教导主任（第三个鬼，男） ----------------
   胖胖的男老师：戴眼镜、秃顶地方支援中央、深渊巨口、浑身恶臭，右手拎一把大教学圆规，针尖扎人。
   行为：沿 dpatrol 的检查点慢悠悠地晃（教导处↔走廊）→ 看见 / 被手电扫到 / 听见脚步 → 追
   → 贴近 52px 站定举圆规蓄力 0.55s → 扎下（68px 内、正面 ±60° 才算中，扎空硬直 0.85s）。
   恶臭：150px 内屏幕边缘泛绿、体力回复减半，第一次靠近弹字幕。 */
var DEAN = { floor:-1, x:0, y:0, face:0, state:'patrol', path:[], target:null, pi:0, waitT:1.0, think:0, sight:0,
             hearT:0, lastSeen:null, lostT:0, chaseT:0, stabT:0, stabDone:false, cd:0, range:0, stink:0, litT:0,
             spd:0, walkPh:0, _hx:null, _hy:null, _sdx:0, _sdy:0, _side:0, _sideW:0, _lastSDir:null, _turnAt:null,
             _stinkSaid:0 };
var DEAN_STINK_R = 150;
function makeDean(F, f){
  var dp = F.dpatrol || [];
  DEAN.floor = -1; DEAN.x = -9999; DEAN.y = -9999; DEAN.path = []; DEAN.target = null; DEAN.state = 'patrol';
  DEAN.sight = 0; DEAN.litT = 0; DEAN.stabT = 0; DEAN.stabDone = false; DEAN.cd = 0; DEAN.lastSeen = null;
  DEAN.stink = 0; DEAN.spd = 0; DEAN.think = 0; DEAN.hearT = 0; DEAN.chaseT = 0; DEAN.lostT = 0;
  DEAN._hx = null; DEAN._hy = null; DEAN._sdx = 0; DEAN._sdy = 0; DEAN._side = 0; DEAN._sideW = 0;
  DEAN._lastSDir = null; DEAN._turnAt = null; DEAN._stinkSaid = 0;
  if(!dp.length) return;
  DEAN.floor = f;
  DEAN.x = (dp[0][0] + 0.5) * TILE; DEAN.y = (dp[0][1] + 0.5) * TILE;
  DEAN.face = Math.PI / 2; DEAN.pi = 1 % dp.length; DEAN.waitT = 0.9 + Math.random() * 1.3;
}

/* 上下楼是淡出—换图—淡入，不做建模，也不用看人瞬移 */
function changeFloor(to){
  if(to === G.floor || G.fade) return;
  G.fade = { phase:'out', t:0, dur:0.38, to:to };
  SND.creak();
}
function updateFade(dt){
  var f = G.fade;
  if(!f) return;
  f.t += dt;
  if(f.phase === 'out' && f.t >= f.dur){
    doFloorSwitch(f.to);
    f.phase = 'in'; f.t = 0;
  }else if(f.phase === 'in' && f.t >= f.dur + 0.05){
    G.fade = null;
  }
}
function doFloorSwitch(to){
  var up = to > G.floor, from = G.floor;
  floorLoad(to);
  /* 落点必须落在楼梯台阶里（不然玩家会卡在栏杆外，按 E 也下不去） */
  var sr = stairsRect(), st = FLOORS[to].stair;
  if(sr){
    P.x = (sr.x + 1.5) * TILE;
    P.y = (up ? (sr.y + 1.5) : (sr.y + sr.h - 1)) * TILE;
  }
  else { P.x = (st.x + 0.5) * TILE; P.y = (st.y + 0.5) * TILE; }
  G.stairCd = 1.2;
  var UPTO = {
    1:'上到二楼。档案层的声控灯全坏了，只有应急灯还亮着。',
    2:'上到三楼。走廊横穿整栋楼，两边全是实验室。',
    3:'上到四楼。顶层的走廊尽头是露台，风从那边灌进来。'
  };
  var DNTO = {
    0:'回到一楼。走廊那头，脚步声又起来了。',
    1:'下到二楼档案层。',
    2:'下到三楼。实验室的门都开着。'
  };
  toast((up ? UPTO[to] : DNTO[to]) || (FLOORS[to].name + '。'), 3.2);
  /* 这一层还没有平面图的话，提一句——不然没人知道要去找那张纸 */
  if(!G.plans[to] && !G.planHint){
    G.planHint = {};
  }
  if(!G.plans[to] && !G.planHint[to]){
    G.planHint[to] = 1;
    setTimeout(function(){
      if(G.state === 'play' && !G.plans[to]) toast('这一层还没摸清结构。左上角的指南针指着那张 ' + FLOORS[to].tag + ' 平面图——卷在某个房间的墙角。', 3.4);
    }, 1200);
  }
  /* 她留在原来那层——过一会儿才顺着楼梯跟上来 */
  if(AI.floor !== to){
    AI.followT = 6.5; AI.state = 'patrol'; AI.path = []; AI.target = null; AI.sight = 0;
  }
  noiseAt(P.x, P.y, 220);
  updateHud();
}
function stairsRect(){
  for(var i = 0; i < FURN.length; i++){ var f = FURN[i]; if(f.t === 'stairs') return f; }
  return null;
}
function stairDir(){
  if(!onStairs()) return 0;
  var last = FLOORS.length - 1;
  if(G.floor === 0) return 1;
  if(G.floor === last) return -1;
  var sr = stairsRect();
  if(!sr) return 0;
  var mid = (sr.y + sr.h / 2) * TILE;
  return P.y < mid ? 1 : -1;   /* 站在上半截是上楼，下半截是下楼 */
}
function onStairs(){
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== 'stairs') continue;
    var x0 = f.x * TILE, y0 = f.y * TILE, x1 = (f.x + f.w) * TILE, y1 = (f.y + f.h) * TILE;
    if(P.x > x0 - 8 && P.x < x1 + 8 && P.y > y0 - 8 && P.y < y1 + 8) return true;
  }
  return false;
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

/* ================= 光线遮挡：手电筒打在墙上就停下 =================
   从灯头打一圈射线（格子 DDA），每条只走到最近的墙/家具，拼成一个扇形。
   光束、近身光晕都按这个扇形画，光就不会穿过墙。 */
function rayDist(ox, oy, ang, maxD){
  var dx = Math.cos(ang), dy = Math.sin(ang);
  var tx = Math.floor(ox / TILE), ty = Math.floor(oy / TILE);
  var stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  var tdx = dx === 0 ? 1e9 : Math.abs(TILE / dx);
  var tdy = dy === 0 ? 1e9 : Math.abs(TILE / dy);
  var nx = dx === 0 ? 1e9 : (dx > 0 ? ((tx + 1) * TILE - ox) / dx : (tx * TILE - ox) / dx);
  var ny = dy === 0 ? 1e9 : (dy > 0 ? ((ty + 1) * TILE - oy) / dy : (ty * TILE - oy) / dy);
  for(var i = 0; i < 44; i++){
    var d;
    if(nx < ny){ d = nx; tx += stepX; nx += tdx; }
    else { d = ny; ty += stepY; ny += tdy; }
    if(d >= maxD) return maxD;
    if(blocked(tx, ty)) return d;
  }
  return maxD;
}
function fanPoints(ox, oy, face, half, reach, n){
  var pts = [], i, a, d, ca, sa;
  for(i = 0; i <= n; i++){
    a = face - half + 2 * half * (i / n);
    ca = Math.cos(a); sa = Math.sin(a);
    d = rayDist(ox, oy, a, reach);
    if(d < 0) d = 0;
    pts.push([ox + ca * Math.max(0, d - 0.6), oy + sa * Math.max(0, d - 0.6)]);
  }
  return pts;
}
function fanPath(ctx, ox, oy, pts){
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  for(var i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
var BEAMCACHE = null;   /* 每帧在 drawBeam 里算一次，drawDarkness 直接复用 */
var HERO_TORCH = null;  /* v198：每帧 drawPlayer3D 写入——手里手电筒镜片的世界坐标 {x,y}，光束就从这里发 */

/* v198：手电光束的源头。有 3D 主角就跟着他右手那支手电的镜片走，没有就退回旧的身子正前 12px */
function beamOrigin(){
  if(HERO_TORCH && HERO3D.ok){
    /* v203：手电镜片是按"广告牌"贴在主角身上的（屏幕 x = 世界x + SX*P.y），而光束/暗场在地面投影坐标里算，
       所以把镜片位置换算回地面坐标：wx = torch.x - SX*(torch.y - P.y) */
    return [HERO_TORCH.x - SX * (HERO_TORCH.y - P.y), HERO_TORCH.y];
  }
  return [P.x + Math.cos(P.face) * 12, P.y + Math.sin(P.face) * 12];
}

/* v198：柔边光束扇——原来的硬边扇形像一块三角形贴纸，现在改成多层套叠：
   整圈射线只打一遍（n 根），再从宽到窄按角向权重 P(t)=(1-t²)^pow 一层层往里叠——
   越靠轴心叠得越多、越亮，边缘只剩最外那一层浅浅收掉，边界就化成渐变。
   (wx,wy)=射线原点（世界坐标）；(ox,oy)=这块画布上的起点；offx/offy=世界→画布平移（屏幕画布传 -cam） */
function softFan(ctx, wx, wy, face, half, reach, n, K, pow, ox, oy, offx, offy){
  var pts = fanPoints(wx, wy, face, half, reach, n), c = n / 2, prev = 0, k, i;
  for(k = 1; k <= K; k++){
    var tc = Math.max(0, Math.min(1, 1 - (k - 0.5) / K));
    var S = Math.pow(Math.max(0, 1 - tc * tc), pow), a = S - prev; prev = S;
    if(a < 0.006) continue;
    var f = (K - k + 1) / K, i0 = Math.round(c * (1 - f)), i1 = n - i0;
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(ox, oy);
    for(i = i0; i <= i1; i++) ctx.lineTo(pts[i][0] + offx, pts[i][1] + offy);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* 视野锥专用取样：先按角度打射线，再把"单根漏过去"的尖刺压掉，最后跟上一帧插值。
   不这么做的话，锥子贴墙时端点会在格子边界上一格一格地跳，看起来整块锥子都在抖。 */
var CONEFAN = {};
function coneFan(id, ox, oy, face, half, reach, n){
  var raw = fanPoints(ox, oy, face, half, reach, n);
  var k = raw.length, i, a0 = face - half, step = (2 * half) / n;
  var r = new Array(k), prev = CONEFAN[id];
  for(i = 0; i < k; i++) r[i] = Math.hypot(raw[i][0] - ox, raw[i][1] - oy);
  /* 孤立尖刺：比两边都长出很多的那种，多是射线正好从门缝里溜出去的误差，按邻居收回来 */
  for(i = 1; i < k - 1; i++){
    var nb = Math.min(r[i - 1], r[i + 1]);
    if(r[i] > nb * 1.9 && r[i] - nb > 26) r[i] = nb + 6;
  }
  if(!prev || prev.length !== k){ prev = CONEFAN[id] = r.slice(); }
  else { for(i = 0; i < k; i++) prev[i] += (r[i] - prev[i]) * 0.55; }   /* 0.55 跟手，剩下的留给上一帧 */
  var out = [];
  for(i = 0; i < k; i++){
    var a = a0 + step * i, rr = prev[i];
    out.push([ox + Math.cos(a) * rr, oy + Math.sin(a) * rr]);
  }
  return out;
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
  touchHiddenAt:0,
  fused:false,       /* v178：总闸 = 开闸。默认关闸（全暗），fused=true 就是合上闸：整层灯全亮 */
  spotted:0,
  peeks:{},
  hard:'std',
  floor:0,            /* 玩家所在楼层 */
  stairCd:0,          /* 换层冷却，免得刚上来就被楼道口弹回去 */
  fade:null,          /* 换层淡入淡出 */
  alarm:0,            /* 幽灵刚喊过的那几秒，HUD 会闪红 */
  plans:{},           /* 拿到过哪几层的平面图：{0:1,1:1,...} */
  planHint:{},
  hits:0,             /* 这局挨了几下（3 下就留堂）；不显示成条，只让屏幕边缘发红 */
  iframes:0,          /* 挨打之后的无敌窗口 */
  hurtPulse:0,
  pantT:0,
  hasFuse:false,      /* 保险丝：二楼的电路题奖励 */
  radioT:0,           /* 广播引开的剩余秒数 */
  winded:false,       /* v178：喘上了——体力见底，回到 34 才能再跑（防一跑一停地抽） */
  gdodge:false,
  doorK:0             /* v179：铁门转开的进度 0→1 */
};
var P = {x:0, y:0, face:-Math.PI/2, light:true, bat:70, sta:100, noise:0, moving:false, run:false, crouch:false, stepAcc:0, hideSpot:null, animPh:0, dashCd:0, dash:null, dirHist:[]};
/* v220：闪避冲刺留下的残影点 {x,y,t,life,dx,dy,flip}，0.26s 内淡出 */
var DASH_TRAIL = [];
var AI = {x:0, y:0, face:Math.PI, state:'patrol', path:[], target:null, think:0, sight:0, lastSeen:null, lostT:0, waitT:0, patrolI:0, hearT:0, floor:0, followT:0, litT:0, dazzleT:0};
/* ================= 追捕强度：她的视距 / 听觉 / 步速 / 掀柜狠劲 ================= */
var DIFF = {
  easy:{ label:'宽松', sight:0.84, hear:0.80, spd:0.92, peek:0.55 },
  std :{ label:'标准', sight:1.00, hear:1.00, spd:1.00, peek:1.00 },
  hard:{ label:'噩梦', sight:1.18, hear:1.32, spd:1.12, peek:1.45 }
};
/* v180：开闸缓冲。灯全亮的第一下先把她晃住（POWER_DAZZLE 秒：定在原地、看不见也听不见），
   之后视距 ×1.42 与视锥 ±54° 不是立刻吃满，而是在 POWER_ADAPT 秒里从关闸档慢慢爬到全亮档。
   powerAdapt(): 0 = 关闸档，1 = 全亮档（没开闸恒为 0）。 */
var POWER_DAZZLE = 3.4, POWER_ADAPT = 18;
function powerAdapt(){
  if(!G.fused) return 0;
  return clamp(((G.powerT || 0) - POWER_DAZZLE) / POWER_ADAPT, 0, 1);
}
var items = [];
var ITEM_STATE = [];   /* 每层地上东西的"拿没拿/回补进度"，换层再回来不会刷新 */
var STASH = [];              /* v179：当前层能翻的抽屉 / 柜子 / 货架（电池藏在里面） */
var STASH_STATE = [{}, {}, {}, {}];   /* 每层翻过没有，跨层往返保留 */
var spares = 0;              /* v179：手电满的时候电池先揣兜里，灭了自动接上 */

/* 按层把 items 建成持久对象：taken 与 restT 记在 ITEM_STATE 里，跨层往返都保留 */
function loadItems(f){
  var src = FLOORS[f].items, st = ITEM_STATE[f];
  if(!st || !st.map) st = ITEM_STATE[f] = [];
  while(st.length < src.length) st.push({ taken:false, restT:0 });
  items = st.map(function(o, i){
    var it = src[i];
    o.t = it.t; o.x = (it.x + 0.5) * TILE; o.y = (it.y + 0.5) * TILE;
    o.ph = (i * 1.7) % 6.3; o.box = !!it.box; o.rest = it.rest || 0;
    if(o.rest && (o.restT === undefined || o.restT === null)) o.restT = o.rest;
    return o;
  });
  return items;
}
function loadStashes(f){
  var src = FLOORS[f].stashes || [], st = STASH_STATE[f] || (STASH_STATE[f] = {});
  STASH = src.map(function(o, i){
    return { i:i, x:(o.x + 0.5) * TILE, y:(o.y + 0.5) * TILE, label:o.label, kind:o.kind, used:!!st[i] };
  });
  return STASH;
}
function nearestStash(){
  var best = null, bd = 1e9;
  for(var i = 0; i < STASH.length; i++){
    var st = STASH[i];
    if(st.used) continue;
    var d = Math.hypot(P.x - st.x, P.y - st.y);
    if(d < 64 && d < bd){ bd = d; best = st; }
  }
  return best;
}
function searchStash(st){
  st.used = true;
  if(STASH_STATE[G.floor]) STASH_STATE[G.floor][st.i] = true;
  SND.click();
  setTimeout(function(){ try{ SND.click(); }catch(e){} }, 140);
  noiseAt(P.x, P.y, 96);    /* 抽屉的响动：两格之内听得见 */
  if(P.bat >= 92){
    spares++;
    toast('拉开' + st.label + '——一节电池，手电还够亮，先揣兜里。', 3.2);
  }else{
    P.bat = Math.min(100, P.bat + 40);
    toast('拉开' + st.label + '——一节电池，换上，手电又亮了一点。', 3.2);
  }
  updateHud();
}

var CHALK_MAX = 3;   /* 能带的粉笔上限；教室讲台那盒会慢慢补 */
var puffs = [];
var figure = null;
var cam = {x:0, y:0};

/* v196：粉笔抛物线投掷 —— 按住粉笔键进瞄准态（画抛物线 + 落点圈），松开才真的扔出去。
   AIM.on 期间玩家站住不动，P.face 跟着落点方向走；SHOTS 是飞在空中的粉笔，CHALK_REST 是落地后留在地上的粉笔头。 */
var AIM = { on:false, src:'', t:0, t0:0, mode:'', ang:0, dist:0, tx:0, ty:0, blocked:false, hinted:false, drag:null };
/* v206：右手控落点——触屏按住粉笔键后手指拖动 = AIM.drag{x0,y0,vx,vy,m}；手柄右摇杆走 input.rx/ry */
var SHOTS = [];
var CHALK_REST = [];
var MOUSE = { x:0, y:0, t:-999, on:false };
var CHALK_MIN_D = 86, CHALK_MAX_D = 300;

var lastT = 0, dpr = 1, vw = 0, vh = 0;
/* v211：实机镜头拉近倍数（虚拟视口 = 真实像素 ÷ VZ；画布物理像素不变、dpr 同步放大，所以不糊） */
var VZ = 1;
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
    /* v175：以前 0.055 的峰值埋在底噪里根本听不见。现在 = 鞋跟落地的一下闷响 + 一点鞋底擦地的沙声，
       走和跑随机浮动 ±15%，跑比走更响更脆；蹲行不调用它 */
    var v = 0.85 + Math.random() * 0.3;
    if(run){
      this.noise(0.09, 'lowpass', 1300, 0.7, 0.24 * v, 380);
      this.noise(0.03, 'bandpass', 2300, 1.1, 0.09 * v);
      this.tone(96, 0.09, 'sine', 0.12 * v, 46);
    }else{
      this.noise(0.08, 'lowpass', 880, 0.8, 0.14 * v, 280);
      this.noise(0.026, 'bandpass', 1900, 1.2, 0.05 * v);
      this.tone(86, 0.08, 'sine', 0.085 * v, 44);
    }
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
  mainCtx.imageSmoothingEnabled = true;
  mainCtx.imageSmoothingQuality = 'high';   /* v217：高清图集缩小绘制走高质量滤波，人物边缘更清晰 */
  ['hud','touch','chipFloor','chipCard','chipKey','chipAI','clock','mm','mmCv','mmFloor','mmc','mmcCv','mmcFloor','mmcLab','hint','toast','flash',
   'joy','joyKnob','bChalk','chalkCnt','bAct','stanceSw','swTrack','swKnob','bDodge','btnLight','rotHint','guide','guideI','guideK','guideT','guideSkip',
   'btnKeys','btnKeysClose','ovKeys','btnBack','btnHelp','btnStart','btnAgain',
   'btnHomeWin','btnRetry','btnHomeLose','btnResume','btnQuit','btnHelpClose','winStats','loseStats',
   'loseLine','ovStart','ovWin','ovLose','ovPause','ovHelp','ovQuiz','qLock','qBar','qCount','qText',
   'qOpts','qFeed','poolInfo','btnRules','pauseKeysKb','pauseKeysPad','quizTip',
   'ovHome','ovSaves','homeMeta','homePad','saveCard','saveStat','btnContinue','btnSaves','btnSavesClose',
   'btnSaveLoad','btnSaveDel','btnSaveNew','btnResumeRun',
   'joyzone','tbtns','ovRotate','btnRotLock','btnCtrl','ovCtrl','padPreview','pvJoy','pvBtns',
   'cJoy','cBtn','cJx','cJy','cBx','cBy','cJoyV','cBtnV','cJxV','cJyV','cBxV','cByV',
   'cLefty','cInv','btnCtrlDone','btnCtrlReset'].forEach(function(k){ el[k] = $(k); });

  ctrlLoad();
  resize();
  floorLoad(0);
  resetGame();
  applyCtrl();
  bindInput();
  bindDom();
  bindSetup();
  goHome();

  window.addEventListener('resize', function(){ resize(); });
  window.addEventListener('orientationchange', function(){ setTimeout(resize, 120); setTimeout(syncOrientation, 260); });
  if(screen.orientation && screen.orientation.addEventListener){
    screen.orientation.addEventListener('change', function(){ setTimeout(resize, 120); });
  }
  document.addEventListener('visibilitychange', function(){
    if(document.hidden && G.state === 'play') pauseGame();
  });

  requestAnimationFrame(loop);
}

function resize(){
  vw = window.innerWidth; vh = window.innerHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  VZ = clamp(vh / 460, 1.25, 1.7);   /* v211：虚拟视口高约 460px（手机横屏 1.25 / 笔记本 1.55 / 平板 1.7） */
  el.canvas.width = Math.floor(vw * dpr);
  el.canvas.height = Math.floor(vh * dpr);
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mainCtx.imageSmoothingQuality = 'high';

  lightCv = lightCv || document.createElement('canvas');
  lightCv.width = Math.floor(vw * dpr); lightCv.height = Math.floor(vh * dpr);
  lightCx = lightCv.getContext('2d');

  /* 触屏设备才显示虚拟摇杆，桌面用键盘 */
  el.touch.hidden = !coarsePointer();
  if(el.hud) el.hud.classList.toggle('coarse', coarsePointer());   /* v227：触屏时地图/指南针往右让开左侧步态开关 */
  applyCtrl();
  syncOrientation();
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
/* 每类家具"立起来"的高度（px）；按"椅面 11px ≈ 0.45m"折算：课桌 ≈ 26（0.75m 桌高）、书架/柜 ≈ 46（1.8m）
   v213：实物比例校准——黑板的宽/深、书架/储物柜的高/瘦、课桌的 2 座宽 都按椅子(22×22)当尺子重定 */
var FURN_H = { desk:26, board:38, locker:46, shelf:46, counter:30, bench:19, plant:14, printer:30 };
/* v213：家具视觉盒（不改碰撞 footprint，只改画出来的盒子）：[视觉宽, 视觉深, 视觉高, 横向锚点, 纵向锚点]
   宽/深 ≤1 时表示占 footprint 的比例；锚点 0=贴北/贴左，0.5=居中，1=贴南(脚底对齐，抽屉提示位置不变) */
/* v224：存档点打印机原来占满一格(40×40×26)像条长柜，缩成办公一体机的正常比例 [28,24,30]；paintFurn 的 printer 段与 drawPrinters 的屏光/纸反光/存档虚线环/「存档」字标全部改按 furnVis(f) 视觉盒定位 */
var FURN_VIS = {
  desk:   [56, 38, 26, 0.5, 1],
  board:  [0.62, 14, 38, 0.5, 0],
  locker: [26, 32, 46, 0.5, 0.5],
  shelf:  [0.80, 32, 46, 0.5, 0.5],
  counter:[0.88, 26, 30, 0.5, 1],
  bench:  [0.84, 22, 19, 0.5, 1],
  plant:  [1, 1, 14, 0.5, 0.5],
  printer:[28, 24, 30, 0.5, 0.5]
};
/* 返回家具视觉盒（世界 px）：{w, d, H, ox, oy}——ox/oy 是视觉盒相对 footprint 左上角的偏移 */
function furnVis(f){
  var fw = f.w * TILE, fd = f.h * TILE, sp = FURN_VIS[f.t];
  if(!sp) return { w: fw, d: fd, H: FURN_H[f.t] || 0, ox: 0, oy: 0 };
  var vw = sp[0] <= 1 ? fw * sp[0] : sp[0];
  var vd = sp[1] <= 1 ? fd * sp[1] : sp[1];
  vw = Math.min(vw, fw); vd = Math.min(vd, fd);
  return { w: vw, d: vd, H: sp[2], ox: (fw - vw) * sp[3], oy: (fd - vd) * sp[4] };
}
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

/* 多边形工具：把方块换成有棱角的形体 */
function poly(ctx, pts, close){
  ctx.beginPath();
  for(var i = 0; i < pts.length; i++){ if(i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
  if(close !== false) ctx.closePath();
}
function ngon(ctx, cx, cy, rx, ry, n, rot, j){
  ctx.beginPath();
  for(var i = 0; i < n; i++){
    var a = (rot || 0) + i * Math.PI * 2 / n;
    var k = j ? 1 + Math.sin(i * 2.7 + 1.3) * j : 1;
    var x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
    if(i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/* 折面内沿的暗压：先裁进多边形，再沿轮廓描一圈宽边，只有内侧那一半留下 —— 平面的形状立刻变成有厚度的柱面 */
function innerRim(ctx, pts, w, col){
  ctx.save();
  poly(ctx, pts); ctx.clip();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = w * 2; ctx.strokeStyle = col;
  poly(ctx, pts); ctx.stroke();
  if(w > 0.6){
    ctx.lineWidth = w * 1.1; ctx.strokeStyle = col;
    poly(ctx, pts); ctx.stroke();
  }
  ctx.restore();
}

function drawShadow(ctx, x, y, rx, ry, a){
  var g = ctx.createRadialGradient(x, y, 1, x, y, rx);
  g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
  g.addColorStop(0.5, 'rgba(0,0,0,' + (a * 0.55) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fill();
}

/* ================= v203 斜立体烘焙工具 =================
   boxCv：把家具 / 墙块 / 门画成一张"斜立体精灵"——顶面是平行四边形（深度 v 越深越往右斜 SX），
   南立面是竖直矩形，西侧面是左侧斜平行四边形。三个面各有自己的局部坐标：
   B.top() → (u,v)；B.front() → (u,t 自上而下)；B.side() → (v,t)；B.P(u,v,z) → 画布像素。 */
var SPR_SS = 2, SPR_PAD = 4;
function boxCv(w, h, Ht, painter, ss, pad){
  ss = ss || SPR_SS; pad = pad == null ? SPR_PAD : pad;
  var cv = document.createElement('canvas');
  cv.width = Math.ceil((w + SX * h + pad * 2) * ss);
  cv.height = Math.ceil((h + Ht + pad * 2) * ss);
  var c = cv.getContext('2d');
  var B = {
    ss: ss, pad: pad, w: w, h: h, Ht: Ht,
    top: function(){ c.setTransform(ss, 0, SX * ss, ss, pad * ss, pad * ss); },
    topZ: function(z){ c.setTransform(ss, 0, SX * ss, ss, pad * ss, (pad + Ht - z) * ss); },
    front: function(){ c.setTransform(ss, 0, 0, ss, (pad + SX * h) * ss, (pad + h) * ss); },
    side: function(){ c.setTransform(SX * ss, ss, 0, ss, pad * ss, pad * ss); },
    raw: function(){ c.setTransform(ss, 0, 0, ss, 0, 0); },
    P: function(u, v, z){ return [(u + SX * v + pad) * ss, (v - z + Ht + pad) * ss]; }
  };
  c.lineJoin = 'round'; c.lineCap = 'round';
  painter(c, B);
  return { cv: cv, ss: ss, pad: pad, w: w, h: h, H: Ht };
}
function zquad(c, B, pts, fill, stroke, lw){
  c.beginPath();
  for(var i = 0; i < pts.length; i++){
    var p = B.P(pts[i][0], pts[i][1], pts[i][2]);
    if(i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]);
  }
  c.closePath();
  if(fill){ c.fillStyle = fill; c.fill(); }
  if(stroke){ c.strokeStyle = stroke; c.lineWidth = lw || 0.8; c.stroke(); }
}
/* 轴对齐 3D 盒：[u0,u1]×[v0,v1]×[z0,z1]，画 西侧面 + 南立面 + 顶面（画布像素线宽 = 0.8/ss CSS） */
function Bbox(c, B, u0, v0, z0, u1, v1, z1, ct, cf, cs, line, lw){
  if(cs) zquad(c, B, [[u0,v0,z1],[u0,v1,z1],[u0,v1,z0],[u0,v0,z0]], cs, line, lw || 0.9);
  if(cf) zquad(c, B, [[u0,v1,z1],[u1,v1,z1],[u1,v1,z0],[u0,v1,z0]], cf, line, lw || 0.9);
  if(ct) zquad(c, B, [[u0,v0,z1],[u1,v0,z1],[u1,v1,z1],[u0,v1,z1]], ct, line, lw || 0.9);
}
function drawBoxSprite(ctx, sp, wx0, wy0){
  var sc = 1 / sp.ss;
  ctx.drawImage(sp.cv, 0, 0, sp.cv.width, sp.cv.height,
    projX(wx0, wy0) - cam.x - sp.pad, wy0 - cam.y - sp.H - sp.pad,
    sp.cv.width * sc, sp.cv.height * sc);
}

var WALL_H = 34;
var wallDraw = [], doorDraw = [], doorTiles = [];   /* v211：doorTiles = 普通门（'D'）列表，updateDoors 管开合 */

/* ---------- 墙体立面：砖墙 + 每个房间自己的墙皮 ---------- */
function paintWallSkin(c, tx, ty, room, w, Ht, wh){
  if(room === '卫生间'){
    /* 白色小方瓷砖墙裙 + 水渍 + 墙角水管 */
    c.save();
    c.beginPath(); c.rect(0, 1.6, w, Ht - 5); c.clip();
    for(var tz = 0; tz < 7; tz++){
      for(var tyy = 0; tyy < 5; tyy++){
        var pcx = 2 + tz * 6.2, pcy = 3 + tyy * 6.2;
        c.fillStyle = 'rgba(214,232,244,' + (0.10 + hash2(tx * 9 + tz, ty * 9 + tyy, 52) * 0.14).toFixed(3) + ')';
        c.fillRect(pcx + 0.5, pcy + 0.5, 5.2, 5.2);
        c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(pcx + 0.5, pcy + 0.5, 5.2, 0.8);
      }
    }
    c.strokeStyle = 'rgba(110,140,164,.20)'; c.lineWidth = 0.6;
    for(var gz = 0; gz <= 7; gz++){ c.beginPath(); c.moveTo(2 + gz * 6.2, 2); c.lineTo(2 + gz * 6.2, Ht); c.stroke(); }
    for(var gy2 = 0; gy2 <= 6; gy2++){ c.beginPath(); c.moveTo(0, 3 + gy2 * 6.2); c.lineTo(w, 3 + gy2 * 6.2); c.stroke(); }
    var st2 = c.createLinearGradient(0, Ht - 16, 0, Ht - 4);
    st2.addColorStop(0, 'rgba(78,104,94,0)'); st2.addColorStop(1, 'rgba(72,100,92,.34)');
    c.fillStyle = st2; c.fillRect(0, Ht - 16, w, 12);
    c.restore();
    if(wh > 0.55){
      var pg2 = c.createLinearGradient(27, 0, 33, 0);
      pg2.addColorStop(0, '#3E4E5A'); pg2.addColorStop(0.4, '#9AB2C0'); pg2.addColorStop(1, '#1E2A34');
      c.fillStyle = pg2; c.fillRect(27, 0, 5.6, Ht - 4);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(32.2, 0, 1.2, Ht - 4);
      c.fillStyle = 'rgba(226,240,250,.35)'; c.fillRect(27, 10, 5.6, 1.4);
    }
  }else if(room === '教导处'){
    /* 软木公告板 + 图钉 + 处分通知 */
    c.fillStyle = '#6E5034'; c.fillRect(2, 3, w - 4, 22);
    c.fillStyle = '#7C5A3A'; c.fillRect(3, 4, w - 6, 20);
    c.strokeStyle = 'rgba(30,20,12,.6)'; c.lineWidth = 0.8; c.strokeRect(2, 3, w - 4, 22);
    c.fillStyle = 'rgba(255,226,186,.18)'; c.fillRect(3, 4, w - 6, 1.2);
    if(wh > 0.30){
      c.save();
      c.translate(7, 6); c.rotate((hash2(tx, ty, 53) - 0.5) * 0.16);
      c.fillStyle = 'rgba(230,226,208,.88)'; c.fillRect(0, 0, 17, 15);
      c.fillStyle = 'rgba(158,42,36,.85)'; c.fillRect(0, 0, 17, 3);
      c.fillStyle = 'rgba(72,76,86,.55)';
      for(var ln = 0; ln < 3; ln++) c.fillRect(2, 5.5 + ln * 3, 13 - ln * 3, 1);
      c.fillStyle = 'rgba(220,58,48,.95)'; c.beginPath(); c.arc(8.5, 1.2, 1.6, 0, 6.3); c.fill();
      c.restore();
    }
    if(wh > 0.62){
      c.save();
      c.translate(26, 9); c.rotate((hash2(tx, ty, 54) - 0.5) * 0.2);
      c.fillStyle = 'rgba(214,226,232,.78)'; c.fillRect(0, 0, 10, 13);
      c.fillStyle = 'rgba(60,96,130,.7)'; c.fillRect(1.6, 2, 6.8, 2); c.fillRect(1.6, 5.6, 6.8, 1); c.fillRect(1.6, 8, 4.6, 1);
      c.fillStyle = 'rgba(220,58,48,.95)'; c.beginPath(); c.arc(5, 0.6, 1.3, 0, 6.3); c.fill();
      c.restore();
    }
  }else if(room === '储物间'){
    /* 铁皮柜墙：两扇柜门 + 百叶通风槽 + 拉手 + 编号 */
    for(var cx2 = 0; cx2 < 2; cx2++){
      var cxx2 = 2 + cx2 * 18.4;
      var cg = c.createLinearGradient(0, 2, 0, Ht - 4);
      cg.addColorStop(0, '#5A6C7E'); cg.addColorStop(0.5, '#42525F'); cg.addColorStop(1, '#2A3640');
      c.fillStyle = cg; c.fillRect(cxx2, 2.4, 17, Ht - 6.6);
      c.strokeStyle = 'rgba(8,12,18,.7)'; c.lineWidth = 0.8; c.strokeRect(cxx2, 2.4, 17, Ht - 6.6);
      c.fillStyle = 'rgba(196,220,240,.16)'; c.fillRect(cxx2 + 0.8, 3.2, 15.4, 1);
      c.fillStyle = 'rgba(8,12,16,.5)';
      for(var v2 = 0; v2 < 3; v2++) c.fillRect(cxx2 + 4, 7 + v2 * 2.6, 9, 1.1);
      c.fillStyle = 'rgba(200,222,240,.42)'; c.fillRect(cxx2 + (cx2 ? 2.6 : 11.2), 15, 2.6, 4.4);
      c.fillStyle = 'rgba(226,236,244,.5)'; c.font = 'bold 4.4px sans-serif'; c.textAlign = 'center';
      c.fillText('' + (tx % 7 + 1) + (cx2 ? 'B' : 'A'), cxx2 + 8.5, 25.5);
    }
  }else if(room === '主走廊'){
    if(wh > 0.86){
      /* 消防栓箱：红箱 + 白标 */
      c.fillStyle = '#7A1E1A'; c.fillRect(4, 5, 20, 22);
      c.fillStyle = '#A02822'; c.fillRect(5, 6, 18, 20);
      c.strokeStyle = 'rgba(236,190,180,.55)'; c.lineWidth = 0.8; c.strokeRect(5, 6, 18, 20);
      c.fillStyle = 'rgba(240,238,230,.75)'; c.fillRect(9, 10, 10, 3); c.fillRect(9, 15, 7, 2); c.fillRect(9, 19, 10, 2);
      c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(5, 6, 18, 1.2);
      c.fillStyle = 'rgba(160,180,196,.5)'; c.fillRect(21, 14, 2.4, 5);
    }else if(wh > 0.78){
      /* 挂钟 */
      var clk = 16, clk2 = 12;
      c.fillStyle = 'rgba(18,26,34,.9)'; c.beginPath(); c.arc(clk, clk2, 7.6, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(222,232,240,.85)'; c.beginPath(); c.arc(clk, clk2, 6.4, 0, 6.3); c.fill();
      c.strokeStyle = 'rgba(40,52,64,.8)'; c.lineWidth = 0.7;
      for(var tk = 0; tk < 12; tk++){ var ta = tk * Math.PI / 6; c.beginPath(); c.moveTo(clk + Math.cos(ta) * 5, clk2 + Math.sin(ta) * 5); c.lineTo(clk + Math.cos(ta) * 5.9, clk2 + Math.sin(ta) * 5.9); c.stroke(); }
      c.strokeStyle = 'rgba(24,32,42,.9)'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(clk, clk2); c.lineTo(clk + 3.6, clk2 - 2.4); c.stroke();
      c.beginPath(); c.moveTo(clk, clk2); c.lineTo(clk - 0.8, clk2 - 4.8); c.stroke();
      c.fillStyle = 'rgba(214,60,50,.9)'; c.beginPath(); c.arc(clk, clk2, 0.9, 0, 6.3); c.fill();
    }else if(wh > 0.72){
      /* 电闸箱 */
      c.fillStyle = '#4C5A68'; c.fillRect(6, 5, 17, 20);
      c.strokeStyle = 'rgba(190,212,230,.35)'; c.lineWidth = 0.8; c.strokeRect(6.4, 5.4, 16.2, 19.2);
      c.fillStyle = 'rgba(240,196,86,.9)'; c.fillRect(9, 8, 3.4, 3.4);
      c.fillStyle = 'rgba(210,224,238,.5)'; c.fillRect(9, 14, 11, 1.2); c.fillRect(9, 17.4, 8, 1.2);
      c.strokeStyle = 'rgba(18,24,30,.6)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(14.5, 5); c.lineTo(14.5, 25); c.stroke();
    }
  }else if(room === '自习室 A' || room === '自习室 B'){
    if(wh > 0.82){
      /* 课程表 / 奖状 */
      c.save(); c.translate(6, 5); c.rotate((hash2(tx, ty, 55) - 0.5) * 0.05);
      c.fillStyle = 'rgba(226,232,234,.82)'; c.fillRect(0, 0, w - 12, 16);
      c.fillStyle = 'rgba(150,38,32,.85)'; c.fillRect(0, 0, w - 12, 2.6);
      c.strokeStyle = 'rgba(80,96,112,.5)'; c.lineWidth = 0.6;
      for(var gl = 1; gl < 4; gl++){ c.beginPath(); c.moveTo(0, 2.6 + gl * 3.4); c.lineTo(w - 12, 2.6 + gl * 3.4); c.stroke(); }
      for(var gc = 1; gc < 4; gc++){ c.beginPath(); c.moveTo(gc * (w - 12) / 4, 2.6); c.lineTo(gc * (w - 12) / 4, 16); c.stroke(); }
      c.restore();
    }else if(wh > 0.72){
      c.fillStyle = 'rgba(168,44,38,.85)'; c.fillRect(9, 6, 14, 14);
      c.strokeStyle = 'rgba(244,222,190,.6)'; c.lineWidth = 0.8; c.strokeRect(10, 7, 12, 12);
      c.fillStyle = 'rgba(244,236,220,.85)'; c.font = 'bold 7px serif'; c.textAlign = 'center'; c.fillText('静', 16, 15.6);
    }
  }
}

/* 单列墙面（宽 = TILE）：砖墙底 + 房间墙皮 + 压顶暗影 / 踢脚 / 水渍。
   isSide=true 表示这是看的"西侧面"（背光一侧，整体压暗一档） */
function paintWallFaceCol(c, tx, ty, room, Ht, wh, isSide){
  var w = TILE;
  var fg = c.createLinearGradient(0, 0, 0, Ht);
  if(isSide){ fg.addColorStop(0, '#263445'); fg.addColorStop(0.55, '#1B2635'); fg.addColorStop(1, '#111822'); }
  else { fg.addColorStop(0, '#3A4C62'); fg.addColorStop(0.5, '#2B3A4C'); fg.addColorStop(1, '#1B2531'); }
  c.fillStyle = fg; c.fillRect(0, 0, w, Ht);
  /* 砖块 */
  for(var rb = 0; rb < 5; rb++){
    var y0 = rb * 8.5; if(y0 >= Ht - 4.6) break;
    var bh = Math.min(8.5, Ht - 4.6 - y0);
    var off = (rb % 2) ? 10 : 0;
    for(var x0 = -off; x0 < w; x0 += 20){
      var bx0 = Math.max(0, x0 + 0.7), bx1 = Math.min(w, x0 + 19.3);
      if(bx1 <= bx0) continue;
      var hb = hash2(tx * 13 + rb * 7, ty * 11 + Math.round(x0 / 10), 61);
      c.fillStyle = hb > 0.5 ? 'rgba(178,206,232,' + ((0.035 + (hb - 0.5) * 0.11) * (isSide ? 0.7 : 1)).toFixed(3) + ')'
                             : 'rgba(0,0,0,' + (0.05 + (0.5 - hb) * 0.13).toFixed(3) + ')';
      c.fillRect(bx0, y0 + 0.7, bx1 - bx0, bh - 1.2);
      c.fillStyle = 'rgba(214,232,250,' + (isSide ? 0.05 : 0.10) + ')'; c.fillRect(bx0, y0 + 0.7, bx1 - bx0, 0.8);
    }
    if(y0 + bh < Ht - 1){ c.fillStyle = 'rgba(5,9,14,.5)'; c.fillRect(0, y0 + bh - 0.4, w, 0.9); }
  }
  /* 墙皮（每个房间自己的主题） */
  if(room) paintWallSkin(c, tx, ty, room, w, Ht, wh);
  if(isSide){ c.fillStyle = 'rgba(4,8,13,.32)'; c.fillRect(0, 0, w, Ht); }
  /* 压顶下的一道暗影 + 踢脚线 + 脚底阴影 */
  c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(0, 0, w, 2.2);
  c.fillStyle = isSide ? 'rgba(56,72,90,.92)' : 'rgba(70,88,106,.9)'; c.fillRect(0, Ht - 5.2, w, 3.6);
  c.fillStyle = 'rgba(190,216,240,' + (isSide ? 0.14 : 0.22) + ')'; c.fillRect(0, Ht - 5.2, w, 0.9);
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, Ht - 1.8, w, 1.8);
  /* 墙面水渍 / 污迹 */
  if(wh > 0.42){
    var ws = c.createLinearGradient(0, 2, 0, 15);
    ws.addColorStop(0, 'rgba(10,16,22,.22)'); ws.addColorStop(1, 'rgba(10,16,22,0)');
    c.fillStyle = ws; c.fillRect(w * (0.15 + wh * 0.6), 1, 4 + wh * 5, 13);
  }
}

/* 一堵墙 = 一个矩形合并块（rw×rh 格），画成斜立体盒子：西侧面 + 南立面 + 顶面 */
function paintWallRect(c, B, rx, ry, rw, rh){
  var W_ = B.w, H_ = B.h, Ht = B.Ht;
  /* ---- 西侧面（长条沿 v 方向；朝西那间房贴墙皮） ---- */
  c.save(); B.side();
  for(var r0 = 0; r0 < rh; r0++){
    var txw = rx - 1, tyw = ry + r0;
    var roomW = isFloorChar(charAt(txw, tyw)) ? roomAt(txw, tyw) : null;
    c.save(); c.beginPath(); c.rect(r0 * TILE, 0, TILE, Ht); c.clip(); c.translate(r0 * TILE, 0);
    paintWallFaceCol(c, rx, tyw, roomW, Ht, hash2(rx, tyw, 51), true);
    c.restore();
  }
  c.restore();
  /* ---- 南立面（每一格按它南边那间房贴墙皮） ---- */
  c.save(); B.front();
  for(var k0 = 0; k0 < rw; k0++){
    var txc = rx + k0, tyc = ry + rh;
    var roomS = isFloorChar(charAt(txc, tyc)) ? roomAt(txc, tyc) : null;
    c.save(); c.beginPath(); c.rect(k0 * TILE, 0, TILE, Ht); c.clip(); c.translate(k0 * TILE, 0);
    paintWallFaceCol(c, txc, tyc, roomS, Ht, hash2(txc, tyc, 51), false);
    c.restore();
  }
  c.restore();
  /* ---- 顶面（切面石板：接缝 + 每格亮暗 + 斑点 + 边缘受光） ---- */
  c.save(); B.top();
  var tg = c.createLinearGradient(0, 0, 0, H_);
  tg.addColorStop(0, '#2B394B'); tg.addColorStop(0.45, '#3A4D63'); tg.addColorStop(1, '#4A6079');
  c.fillStyle = tg; c.fillRect(0, 0, W_, H_);
  c.strokeStyle = 'rgba(6,11,17,.36)'; c.lineWidth = 0.9;
  for(var gx = TILE; gx < W_; gx += TILE){ c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H_); c.stroke(); }
  for(var gy = TILE; gy < H_; gy += TILE){ c.beginPath(); c.moveTo(0, gy); c.lineTo(W_, gy); c.stroke(); }
  for(var vv = 0; vv < rh; vv++){
    for(var uu = 0; uu < rw; uu++){
      var hq = hash2(rx + uu, ry + vv, 63);
      c.fillStyle = hq > 0.5 ? 'rgba(200,226,250,' + ((hq - 0.5) * 0.13).toFixed(3) + ')' : 'rgba(0,0,0,' + ((0.5 - hq) * 0.15).toFixed(3) + ')';
      c.fillRect(uu * TILE + 1, vv * TILE + 1, TILE - 2, TILE - 2);
      for(var sp2 = 0; sp2 < 5; sp2++){
        var su = uu * TILE + hash2(rx * 31 + uu * 7 + sp2, ry * 17 + vv * 5, 63) * TILE;
        var sv = vv * TILE + hash2(rx * 19 + uu * 3 + sp2, ry * 23 + vv * 9, 64) * TILE;
        c.fillStyle = (sp2 % 3) ? 'rgba(210,232,252,.11)' : 'rgba(0,0,0,.18)';
        c.fillRect(su, sv, 1.2 + (sp2 % 2), 0.9);
      }
    }
  }
  c.fillStyle = 'rgba(206,228,250,.30)'; c.fillRect(0, H_ - 1.6, W_, 1.6);
  c.fillStyle = 'rgba(206,228,250,.14)'; c.fillRect(0, 0, 1.4, H_);
  c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(W_ - 1.4, 0, 1.4, H_);
  c.fillStyle = 'rgba(0,0,0,.20)'; c.fillRect(0, 0, W_, 1.4);
  c.restore();
}

/* ---------- 门洞 / 校门 / 铁门框的斜立体画法 ---------- */
function paintDoorway(c, B, tx, ty){
  var w = B.w, h = B.h, Ht = B.Ht;
  /* 地面：黑洞洞的门槛 + 金属压条 */
  c.save(); B.top();
  c.fillStyle = 'rgba(3,5,8,.92)'; c.fillRect(4, 0, w - 8, h - 2);
  var fl = c.createLinearGradient(0, 0, 0, h);
  fl.addColorStop(0, 'rgba(8,12,18,.9)'); fl.addColorStop(0.7, 'rgba(20,30,42,.55)'); fl.addColorStop(1, 'rgba(60,78,96,.35)');
  c.fillStyle = fl; c.fillRect(4, 0, w - 8, h - 2);
  c.fillStyle = 'rgba(126,148,168,.42)'; c.fillRect(4, h - 4.4, w - 8, 1.5);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(4, h - 2.6, w - 8, 2.2);
  c.restore();
  /* 南立面：门套 + 黑洞洞的里面 + 推开靠边的门板 */
  c.save(); B.front();
  /* 门洞深处 */
  var dg = c.createLinearGradient(0, 0, 0, Ht);
  dg.addColorStop(0, '#04070B'); dg.addColorStop(0.55, '#0A121A'); dg.addColorStop(1, '#17222E');
  c.fillStyle = dg; c.fillRect(0, 0, w, Ht);
  /* 里面隐约的墙脚反光 */
  c.fillStyle = 'rgba(70,96,120,.22)'; c.fillRect(5, Ht - 9, w - 10, 2);
  /* 开着的门板：贴左门柱立着的一道木门边 */
  var lf = c.createLinearGradient(5.4, 0, 11.6, 0);
  lf.addColorStop(0, '#4A3620'); lf.addColorStop(0.4, '#7A5A32'); lf.addColorStop(1, '#2A1D10');
  c.fillStyle = lf; c.fillRect(5.4, 4.6, 6.2, Ht - 4.6);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(10.2, 4.6, 1.4, Ht - 4.6);
  c.fillStyle = 'rgba(236,206,150,.4)'; c.fillRect(6, 8, 1, Ht - 12);
  /* 门框：左右门柱 + 上沿横梁（钢板） */
  var jg = c.createLinearGradient(0, 0, 0, Ht);
  jg.addColorStop(0, '#5E7186'); jg.addColorStop(0.5, '#3C4C5E'); jg.addColorStop(1, '#1E2834');
  c.fillStyle = jg;
  c.fillRect(0, 0, 5.6, Ht); c.fillRect(w - 5.6, 0, 5.6, Ht);
  c.fillStyle = 'rgba(206,230,250,.32)'; c.fillRect(0, 0, 1.3, Ht); c.fillRect(w - 5.6, 0, 1.3, Ht);
  c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(4.4, 0, 1.2, Ht); c.fillRect(w - 5.6, 0, 1.2, Ht);
  /* 横梁 */
  var bg = c.createLinearGradient(0, 0, 0, 6.2);
  bg.addColorStop(0, '#697C92'); bg.addColorStop(0.5, '#44566A'); bg.addColorStop(1, '#222E3C');
  c.fillStyle = bg; c.fillRect(0, 0, w, 6.2);
  c.fillStyle = 'rgba(220,238,255,.34)'; c.fillRect(0, 0, w, 1);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 5.4, w, 0.9);
  /* 横梁上的小门牌（蓝底白字块） */
  c.fillStyle = 'rgba(30,86,128,.85)'; c.fillRect(w / 2 - 5.6, 1, 11.2, 3.8);
  c.fillStyle = 'rgba(230,244,252,.8)'; c.fillRect(w / 2 - 3.6, 2, 7.2, 1.6);
  c.restore();
  /* 顶面：横梁顶上的钢板 */
  c.save(); B.top();
  c.fillStyle = 'rgba(64,82,102,.0)';
  c.restore();
}

function paintGate(c, B){
  /* 校门（3 格宽铁栅）：门槛石 + 门外绿色夜光 + 石柱 + 铁栅栏 + 门楣「安全出口」灯牌 */
  var w = B.w, h = B.h, Ht = B.Ht;
  /* 顶面：门槛石条 + 夜里透进来的绿光 */
  c.save(); B.top();
  c.fillStyle = '#0A1411'; c.fillRect(0, 0, w, h);
  var tg2 = c.createLinearGradient(0, 0, 0, h);
  tg2.addColorStop(0, 'rgba(110,222,178,.34)'); tg2.addColorStop(0.55, 'rgba(58,146,112,.18)'); tg2.addColorStop(1, 'rgba(16,44,34,.05)');
  c.fillStyle = tg2; c.fillRect(11, 0, w - 22, h - 5);
  c.fillStyle = 'rgba(140,196,168,.28)';
  for(var gl = 0; gl < 9; gl++){ c.fillRect(14 + gl * 12, 0, 2.4, h - 5); }
  /* 门槛石条 */
  c.fillStyle = '#566875'; c.fillRect(0, h - 7.4, w, 5.2);
  c.fillStyle = 'rgba(214,236,252,.46)'; c.fillRect(0, h - 7.4, w, 1.2);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, h - 2.6, w, 2.6);
  /* 两端的柱顶亮面 */
  c.fillStyle = '#93A7B6'; c.fillRect(0, 0, 11, h - 2.6); c.fillRect(w - 11, 0, 11, h - 2.6);
  c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(10, 0, 1.6, h); c.fillRect(w - 11.6, 0, 1.6, h);
  c.restore();

  c.save(); B.front();
  c.fillStyle = '#040B08'; c.fillRect(0, 0, w, Ht);
  /* 栅栏后的夜：绿色灯光渐层 */
  var og = c.createLinearGradient(0, 0, 0, Ht);
  og.addColorStop(0, '#081C16'); og.addColorStop(0.42, 'rgba(34,94,76,.92)'); og.addColorStop(0.84, 'rgba(76,176,138,.95)'); og.addColorStop(1, '#9AE8C6');
  c.fillStyle = og; c.fillRect(11, 12, w - 22, Ht - 12);
  /* 远处树影 */
  c.fillStyle = 'rgba(4,16,12,.62)';
  for(var tr = 0; tr < 7; tr++){ var trx = 17 + tr * 15 + (tr % 2) * 5; c.beginPath(); c.ellipse(trx, Ht * 0.56, 7.5, 12, 0, 0, 6.3); c.fill(); }
  c.fillStyle = 'rgba(4,16,12,.5)';
  for(var tr2 = 0; tr2 < 4; tr2++){ c.beginPath(); c.ellipse(24 + tr2 * 24, Ht * 0.84, 14, 9, 0, 0, 6.3); c.fill(); }
  /* 铁栅栏竖条 + 尖头 */
  for(var i = 0; i < 11; i++){
    var bx = 15 + i * (w - 30) / 10;
    var bg = c.createLinearGradient(bx - 1.6, 0, bx + 1.6, 0);
    bg.addColorStop(0, '#131D18'); bg.addColorStop(0.36, '#CFE6D8'); bg.addColorStop(0.62, '#4A6054'); bg.addColorStop(1, '#0F1814');
    c.fillStyle = bg; c.fillRect(bx - 1.6, 13, 3.2, Ht - 13);
    c.fillStyle = '#E2F2E8';
    c.beginPath(); c.moveTo(bx - 2.4, 13.4); c.lineTo(bx, 8.6); c.lineTo(bx + 2.4, 13.4); c.closePath(); c.fill();
  }
  /* 横梁两道 */
  for(var r = 0; r < 2; r++){
    var ry = r ? Ht - 14 : 17;
    var rg = c.createLinearGradient(0, ry, 0, ry + 3.6);
    rg.addColorStop(0, '#C2D8CA'); rg.addColorStop(0.5, '#5A7062'); rg.addColorStop(1, '#18221C');
    c.fillStyle = rg; c.fillRect(11, ry, w - 22, 3.6);
  }
  /* 两侧石柱 */
  var pg = c.createLinearGradient(0, 0, 0, Ht);
  pg.addColorStop(0, '#8EA0AE'); pg.addColorStop(0.5, '#5E7384'); pg.addColorStop(1, '#2A3743');
  c.fillStyle = pg; c.fillRect(0, 0, 10, Ht); c.fillRect(w - 10, 0, 10, Ht);
  c.fillStyle = 'rgba(232,244,255,.45)'; c.fillRect(0, 0, 1.6, Ht); c.fillRect(w - 10, 0, 1.6, Ht);
  c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(8.4, 0, 1.6, Ht); c.fillRect(w - 10, 0, 1.6, Ht);
  /* 柱头 */
  c.fillStyle = '#A6B8C6'; c.fillRect(-1.5, 0, 12, 6); c.fillRect(w - 10.5, 0, 12, 6);
  c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(-1.5, 6, 12, 1.3); c.fillRect(w - 10.5, 6, 12, 1.3);
  /* 门楣灯牌（安全出口）：挂在栅栏尖头上方 */
  c.fillStyle = '#0E1A15'; c.fillRect(12, 4.6, w - 24, 7.0);
  c.fillStyle = 'rgba(110,236,168,.95)'; c.fillRect(13.6, 5.8, w - 27.2, 4.6);
  c.fillStyle = 'rgba(6,30,18,.92)'; c.font = 'bold 4px sans-serif'; c.textAlign = 'center';
  c.fillText('安全出口  EXIT', w / 2, 9.7);
  c.restore();
}

function paintLFrame(c, B){
  /* 铁门门框（门洞 + 钢板门套 + 门禁读卡器），门板由 drawDoorL 每帧动态画 */
  var w = B.w, h = B.h, Ht = B.Ht;
  c.save(); B.top();
  c.fillStyle = 'rgba(3,5,8,.95)'; c.fillRect(5, 0, w - 10, h - 2);
  var fl = c.createLinearGradient(0, 0, 0, h);
  fl.addColorStop(0, 'rgba(7,11,16,.95)'); fl.addColorStop(0.65, 'rgba(18,27,38,.65)'); fl.addColorStop(1, 'rgba(52,68,86,.45)');
  c.fillStyle = fl; c.fillRect(5, 0, w - 10, h - 2);
  c.fillStyle = 'rgba(132,152,172,.45)'; c.fillRect(5, h - 4.6, w - 10, 1.6);
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(5, h - 2.8, w - 10, 2.4);
  c.restore();
  c.save(); B.front();
  var dg = c.createLinearGradient(0, 0, 0, Ht);
  dg.addColorStop(0, '#03060A'); dg.addColorStop(0.55, '#0A1119'); dg.addColorStop(1, '#192531');
  c.fillStyle = dg; c.fillRect(0, 0, w, Ht);
  /* 门套 */
  var jg = c.createLinearGradient(0, 0, 0, Ht);
  jg.addColorStop(0, '#6A7E94'); jg.addColorStop(0.5, '#44566A'); jg.addColorStop(1, '#202B38');
  c.fillStyle = jg; c.fillRect(0, 0, 4.4, Ht); c.fillRect(w - 4.4, 0, 4.4, Ht); c.fillRect(0, 0, w, 5.6);
  c.fillStyle = 'rgba(214,236,255,.34)'; c.fillRect(0, 0, w, 1); c.fillRect(0, 0, 1, Ht); c.fillRect(w - 4.4, 0, 1, Ht);
  /* 读卡器黑盒 + 灯（灯每帧 drawDoorL 叠） */
  c.fillStyle = '#131A22'; c.fillRect(w - 12.4, 9, 6.6, 9.4);
  c.fillStyle = 'rgba(160,182,200,.3)'; c.fillRect(w - 12.4, 9, 6.6, 0.8);
  c.restore();
}

/* ---------- v211：薄墙 / 薄门套 / 铁门薄框 / 普通木门门扇 ---------- */
/* 横墙顶面（h = WALL_D 的窄石板条） */
function paintWallTopH(c, B, tx, ty, rw){
  var W_ = B.w, H_ = B.h;
  c.save(); B.top();
  var tg = c.createLinearGradient(0, 0, 0, H_);
  tg.addColorStop(0, '#33445A'); tg.addColorStop(0.5, '#3F546D'); tg.addColorStop(1, '#4D647E');
  c.fillStyle = tg; c.fillRect(0, 0, W_, H_);
  c.strokeStyle = 'rgba(6,11,17,.34)'; c.lineWidth = 0.9;
  for(var gx = TILE; gx < W_; gx += TILE){ c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H_); c.stroke(); }
  for(var uu = 0; uu < rw; uu++){
    var hq = hash2(tx + uu, ty, 63);
    c.fillStyle = hq > 0.5 ? 'rgba(200,226,250,' + ((hq - 0.5) * 0.13).toFixed(3) + ')' : 'rgba(0,0,0,' + ((0.5 - hq) * 0.15).toFixed(3) + ')';
    c.fillRect(uu * TILE + 1, 1, TILE - 2, H_ - 2);
    for(var sp = 0; sp < 4; sp++){
      var su = uu * TILE + 2 + hash2(tx * 31 + uu * 7 + sp, ty * 17, 63) * (TILE - 4);
      var sv = 1 + hash2(tx * 19 + uu * 3 + sp, ty * 23, 64) * (H_ - 2);
      c.fillStyle = (sp % 3) ? 'rgba(210,232,252,.12)' : 'rgba(0,0,0,.18)';
      c.fillRect(su, sv, 1.2, 0.8);
    }
  }
  c.fillStyle = 'rgba(212,234,255,.36)'; c.fillRect(0, H_ - 1.4, W_, 1.4);
  c.fillStyle = 'rgba(206,228,250,.16)'; c.fillRect(0, 0, W_, 1.1);
  c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(W_ - 1.2, 0, 1.2, H_);
  c.restore();
}
/* 竖墙顶面（w = WALL_D 的窄石板条，沿 v 方向一格格接） */
function paintWallTopV(c, B, tx, ty, n){
  var W_ = B.w, H_ = B.h;
  c.save(); B.top();
  var tg = c.createLinearGradient(0, 0, W_, 0);
  tg.addColorStop(0, '#4D647E'); tg.addColorStop(0.5, '#3F546D'); tg.addColorStop(1, '#30415A');
  c.fillStyle = tg; c.fillRect(0, 0, W_, H_);
  c.strokeStyle = 'rgba(6,11,17,.34)'; c.lineWidth = 0.9;
  for(var gy = TILE; gy < H_; gy += TILE){ c.beginPath(); c.moveTo(0, gy); c.lineTo(W_, gy); c.stroke(); }
  for(var vv = 0; vv < n; vv++){
    var hq = hash2(tx, ty + vv, 63);
    c.fillStyle = hq > 0.5 ? 'rgba(200,226,250,' + ((hq - 0.5) * 0.13).toFixed(3) + ')' : 'rgba(0,0,0,' + ((0.5 - hq) * 0.15).toFixed(3) + ')';
    c.fillRect(1, vv * TILE + 1, W_ - 2, TILE - 2);
    for(var sp = 0; sp < 4; sp++){
      var su = 1 + hash2(tx * 31 + sp, ty * 17 + vv * 5, 63) * (W_ - 2);
      var sv = vv * TILE + 2 + hash2(tx * 19 + sp, ty * 23 + vv * 9, 64) * (TILE - 4);
      c.fillStyle = (sp % 3) ? 'rgba(210,232,252,.12)' : 'rgba(0,0,0,.18)';
      c.fillRect(su, sv, 1.0, 1.2);
    }
  }
  c.fillStyle = 'rgba(212,234,255,.32)'; c.fillRect(W_ - 1.4, 0, 1.4, H_);
  c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(0, 0, 1.2, H_);
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, H_ - 1.2, W_, 1.2);
  c.restore();
}
/* 薄门套（w=TILE × h=WALL_D）：门洞深处 + 左右门柱 + 上横梁；门扇由 drawDoorLeaf 每帧画 */
function paintDoorwayThin(c, B, tx, ty){
  var w = B.w, h = B.h, Ht = B.Ht;
  c.save(); B.top();
  c.fillStyle = 'rgba(3,5,8,.92)'; c.fillRect(4.4, 0, w - 8.8, h - 1.4);
  var fl = c.createLinearGradient(0, 0, 0, h);
  fl.addColorStop(0, 'rgba(8,12,18,.9)'); fl.addColorStop(0.7, 'rgba(20,30,42,.55)'); fl.addColorStop(1, 'rgba(60,78,96,.35)');
  c.fillStyle = fl; c.fillRect(4.4, 0, w - 8.8, h - 1.4);
  c.fillStyle = 'rgba(126,148,168,.42)'; c.fillRect(4.4, h - 4.2, w - 8.8, 1.4);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(4.4, h - 2.4, w - 8.8, 2.0);
  c.restore();
  c.save(); B.front();
  var dg = c.createLinearGradient(0, 0, 0, Ht);
  dg.addColorStop(0, '#04070B'); dg.addColorStop(0.55, '#0A121A'); dg.addColorStop(1, '#16212D');
  c.fillStyle = dg; c.fillRect(0, 0, w, Ht);
  c.fillStyle = 'rgba(70,96,120,.20)'; c.fillRect(5, Ht - 8, w - 10, 2);
  var jg = c.createLinearGradient(0, 0, 0, Ht);
  jg.addColorStop(0, '#607388'); jg.addColorStop(0.5, '#3E4E61'); jg.addColorStop(1, '#1E2834');
  c.fillStyle = jg;
  c.fillRect(0, 0, 4.4, Ht); c.fillRect(w - 4.4, 0, 4.4, Ht);
  c.fillStyle = 'rgba(206,230,250,.32)'; c.fillRect(0, 0, 1.2, Ht); c.fillRect(w - 4.4, 0, 1.2, Ht);
  c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(3.4, 0, 1.0, Ht); c.fillRect(w - 4.4, 0, 1.0, Ht);
  var bg = c.createLinearGradient(0, 0, 0, 5.6);
  bg.addColorStop(0, '#6C7F95'); bg.addColorStop(0.5, '#46586C'); bg.addColorStop(1, '#222E3C');
  c.fillStyle = bg; c.fillRect(0, 0, w, 5.6);
  c.fillStyle = 'rgba(220,238,255,.34)'; c.fillRect(0, 0, w, 0.9);
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 4.8, w, 0.8);
  c.fillStyle = 'rgba(30,86,128,.9)'; c.fillRect(w / 2 - 5.2, 1.1, 10.4, 3.4);
  c.fillStyle = 'rgba(230,244,252,.82)'; c.fillRect(w / 2 - 3.3, 2.1, 6.6, 1.4);
  c.restore();
}
/* 铁门薄门框（w=TILE × h=WALL_D）：门洞 + 钢板门套 + 门禁读卡器；门板由 drawDoorL 每帧动态画 */
function paintLFrameThin(c, B){
  var w = B.w, h = B.h, Ht = B.Ht;
  c.save(); B.top();
  c.fillStyle = 'rgba(3,5,8,.95)'; c.fillRect(4.4, 0, w - 8.8, h - 1.4);
  var fl = c.createLinearGradient(0, 0, 0, h);
  fl.addColorStop(0, 'rgba(7,11,16,.95)'); fl.addColorStop(0.65, 'rgba(18,27,38,.65)'); fl.addColorStop(1, 'rgba(52,68,86,.45)');
  c.fillStyle = fl; c.fillRect(4.4, 0, w - 8.8, h - 1.4);
  c.fillStyle = 'rgba(132,152,172,.45)'; c.fillRect(4.4, h - 4.2, w - 8.8, 1.4);
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(4.4, h - 2.4, w - 8.8, 2.0);
  c.restore();
  c.save(); B.front();
  var dg = c.createLinearGradient(0, 0, 0, Ht);
  dg.addColorStop(0, '#03060A'); dg.addColorStop(0.55, '#0A1119'); dg.addColorStop(1, '#192531');
  c.fillStyle = dg; c.fillRect(0, 0, w, Ht);
  var jg = c.createLinearGradient(0, 0, 0, Ht);
  jg.addColorStop(0, '#6A7E94'); jg.addColorStop(0.5, '#44566A'); jg.addColorStop(1, '#202B38');
  c.fillStyle = jg; c.fillRect(0, 0, 4.4, Ht); c.fillRect(w - 4.4, 0, 4.4, Ht); c.fillRect(0, 0, w, 5.6);
  c.fillStyle = 'rgba(214,236,255,.34)'; c.fillRect(0, 0, w, 1); c.fillRect(0, 0, 1, Ht); c.fillRect(w - 4.4, 0, 1, Ht);
  c.fillStyle = '#131A22'; c.fillRect(w - 12.4, 9, 6.6, 9.4);
  c.fillStyle = 'rgba(160,182,200,.3)'; c.fillRect(w - 12.4, 9, 6.6, 0.8);
  c.restore();
}

function paintFlatGateGlow(c, x, y){
  /* 校门外绿光的落地漫射 */
  c.save();
  var g = c.createRadialGradient(x, y, 4, x, y, 60);
  g.addColorStop(0, 'rgba(130,226,184,.20)'); g.addColorStop(1, 'rgba(130,226,184,0)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(x, y, 66, 40, 0, 0, 6.3); c.fill();
  c.restore();
}

function buildWorld(){
  if(!FURN) FURN = (FLOORS[G.floor || 0] && FLOORS[G.floor || 0].furn) || [];
  /* v198/v203：世界图按 2 倍超采样烘焙；高分屏/桌面用 2 倍，普通屏 1 倍 */
  var SS = (window.innerWidth >= 900 || (window.devicePixelRatio || 1) >= 1.5) ? 2 : 1;
  PW = Math.ceil(WW + SX * WH);
  worldCv = document.createElement('canvas');
  worldCv.width = PW * SS; worldCv.height = WH * SS;
  var c = worldCv.getContext('2d');
  c.scale(SS, SS);

  c.fillStyle = '#05080c'; c.fillRect(0, 0, PW, WH);

  /* ================= 一、地面平面（全部在斜俯视剪切矩阵下画：矩形→平行四边形） ================= */
  c.save();
  c.transform(1, 0, SX, 1, 0, 0);

  for(var ty = 0; ty < H; ty++){
    for(var tx = 0; tx < W; tx++){
      var ch = charAt(tx, ty), x = tx * TILE, y = ty * TILE;
      if(ch === '#'){
        /* v211：墙芯（'#' 格）不再留纯黑底 —— 涂成墙里的暗影（薄墙立在边上，中间的墙芯看着是阴影不是破洞） */
        var cg = c.createLinearGradient(0, y, 0, y + TILE);
        cg.addColorStop(0, '#0C121A'); cg.addColorStop(0.55, '#0A0F16'); cg.addColorStop(1, '#070B11');
        c.fillStyle = cg; c.fillRect(x, y, TILE, TILE);
        /* 两三道细横纹，像墙体断面 */
        c.fillStyle = 'rgba(0,0,0,.26)';
        c.fillRect(x, y + 13.5, TILE, 1); c.fillRect(x, y + 27.5, TILE, 1);
        continue;
      }
      var room = roomAt(tx, ty);
      var base = FLOOR_TINT[room] || '#141C24';
      c.fillStyle = base;
      c.fillRect(x, y, TILE, TILE);
      /* 底色微微起伏：同一房间的地砖也有冷暖深浅 */
      var n0 = hash2(tx, ty, 1);
      c.fillStyle = 'rgba(255,255,255,' + (0.004 + n0 * 0.014) + ')';
      c.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
    }
  }

  /* 一·二、地砖细节：双线砖缝 + 倒角受光 + 砖面斑驳 + 划痕 + 湿反光 */
  for(var tyB = 0; tyB < H; tyB++){
    for(var txB = 0; txB < W; txB++){
      if(!isFloorChar(charAt(txB, tyB))) continue;
      var bxx = txB * TILE, byy = tyB * TILE;
      /* 砖缝：主缝压黑（外沿更黑、内沿稍浅，缝有宽度） */
      c.fillStyle = 'rgba(0,0,0,.60)';
      c.fillRect(bxx, byy, TILE, 2.4);
      c.fillRect(bxx, byy, 2.4, TILE);
      c.fillStyle = 'rgba(0,0,0,.26)';
      c.fillRect(bxx + 2.4, byy + TILE - 1.4, TILE - 2.4, 1.4);
      c.fillRect(bxx + TILE - 1.4, byy + 2.4, 1.4, TILE - 2.4);
      /* 缝口受光：紧贴缝的一线亮边（左上亮、右下暗） */
      c.fillStyle = 'rgba(200,226,250,.13)';
      c.fillRect(bxx, byy + 2.4, TILE - 2.4, 1.2);
      c.fillRect(bxx + 2.4, byy, 1.2, TILE - 2.4);
      c.fillStyle = 'rgba(190,214,238,.07)';
      c.fillRect(bxx + 3.6, byy + TILE - 2.4, TILE - 3.6, 1.0);
      c.fillRect(bxx + TILE - 2.4, byy + 3.6, 1.0, TILE - 3.6);

      /* 每块砖自身的亮暗差 */
      var bv = hash2(txB, tyB, 41);
      if(bv > 0.5){
        c.fillStyle = 'rgba(184,214,240,' + (0.010 + (bv - 0.5) * 0.060).toFixed(3) + ')';
      }else{
        c.fillStyle = 'rgba(0,0,0,' + (0.018 + (0.5 - bv) * 0.075).toFixed(3) + ')';
      }
      c.fillRect(bxx + 3.2, byy + 3.2, TILE - 6.4, TILE - 6.4);

      /* 砖面斑驳：几粒浅色/深色噪点 + 一道细划痕（高细节、去模糊） */
      for(var sk = 0; sk < 4; sk++){
        var spx = bxx + 4 + hash2(txB * 3 + sk, tyB * 5, 45) * (TILE - 8);
        var spy = byy + 4 + hash2(txB * 7 + sk, tyB * 3, 46) * (TILE - 8);
        c.fillStyle = (sk % 2) ? 'rgba(205,228,250,.10)' : 'rgba(0,0,0,.20)';
        c.fillRect(spx, spy, 1.6 + (sk % 2), 1.0);
      }
      if(bv > 0.62){
        c.strokeStyle = 'rgba(214,232,248,.10)'; c.lineWidth = 0.7;
        var sxa = bxx + 6 + hash2(txB, tyB, 47) * 10, sya = byy + 8 + hash2(txB, tyB, 48) * 8;
        c.beginPath(); c.moveTo(sxa, sya);
        c.quadraticCurveTo(sxa + 10, sya + (hash2(txB, tyB, 49) - 0.5) * 8, sxa + 18, sya + (hash2(txB, tyB, 50) - 0.5) * 10);
        c.stroke();
      }

      /* 砖面四边的倒角：靠墙那侧压暗、无墙那侧提亮 */
      var groutL = charAt(txB - 1, tyB) === '#', groutT = charAt(txB, tyB - 1) === '#';
      if(!groutT){
        c.fillStyle = 'rgba(210,234,252,.12)';
        c.fillRect(bxx + 3.6, byy + 3.6, TILE - 7.2, 1.6);
      }
      if(!groutL){
        c.fillStyle = 'rgba(210,234,252,.10)';
        c.fillRect(bxx + 3.6, byy + 3.6, 1.6, TILE - 7.2);
      }
      c.fillStyle = 'rgba(0,0,0,.16)';
      c.fillRect(bxx + 8, byy + TILE - 4.4, TILE - 12, 1.4);
      c.fillStyle = 'rgba(0,0,0,.12)';
      c.fillRect(bxx + TILE - 4.4, byy + 8, 1.4, TILE - 12);

      /* 湿反光：少数几块地砖上蒙一层水，反一道竖向的冷光 */
      if(bv < 0.085){
        var wet = c.createLinearGradient(bxx, byy, bxx + TILE, byy + TILE);
        wet.addColorStop(0, 'rgba(150,196,236,.06)');
        wet.addColorStop(0.42, 'rgba(196,226,252,.15)');
        wet.addColorStop(0.60, 'rgba(120,168,214,.05)');
        wet.addColorStop(1, 'rgba(0,0,0,.10)');
        c.fillStyle = wet;
        c.beginPath();
        c.ellipse(bxx + TILE * 0.5 + (hash2(txB, tyB, 42) - 0.5) * 12,
                  byy + TILE * 0.52 + (hash2(txB, tyB, 43) - 0.5) * 12,
                  TILE * 0.42, TILE * 0.34, hash2(txB, tyB, 44) * 3, 0, 6.3);
        c.fill();
        c.fillStyle = 'rgba(230,246,255,.25)';
        c.beginPath();
        c.ellipse(bxx + TILE * 0.44, byy + TILE * 0.40, TILE * 0.09, TILE * 0.035, 0.6, 0, 6.3);
        c.fill();
      }
    }
  }

  /* 一·三、地面杂物：散落卷子、粉笔痕、裂缝 */
  for(var dy2 = 0; dy2 < H; dy2++){
    for(var dx2 = 0; dx2 < W; dx2++){
      if(!isFloorChar(charAt(dx2, dy2))) continue;
      var hv = hash2(dx2, dy2, 21), gx0 = dx2 * TILE, gy0 = dy2 * TILE;
      if(hv > 0.955){
        /* v211：散落卷子立体化 —— 落影 + 纸张厚度 + 受光渐变 + 卷角（翘起的一角露出下面的暗底） */
        c.save();
        c.translate(gx0 + 8 + hash2(dx2, dy2, 22) * 22, gy0 + 8 + hash2(dx2, dy2, 23) * 22);
        c.rotate((hash2(dx2, dy2, 24) - 0.5) * 1.4);
        c.scale(0.72, 0.72);   /* v213：卷子从 17×21 缩到 12×15（原来比 A2 还大，像张海报） */
        /* 地上的落影：往右下偏一点、形状略歪 */
        c.fillStyle = 'rgba(4,6,10,.5)';
        c.beginPath(); c.moveTo(-7.0, -8.4); c.lineTo(10.6, -7.2); c.lineTo(11.6, 12.8); c.lineTo(-5.6, 12.2); c.closePath(); c.fill();
        /* 偶尔第二张垫在下面（斜着露一角） */
        if(hash2(dx2, dy2, 30) > 0.55){
          c.save(); c.rotate(0.24);
          c.fillStyle = '#8F8B7A'; c.fillRect(-7.4, -8.6, 16.4, 20.4);
          var pgB = c.createLinearGradient(-7, -8, 8, 11);
          pgB.addColorStop(0, '#DAD6C2'); pgB.addColorStop(1, '#B4B09C');
          c.fillStyle = pgB; c.fillRect(-7.4, -9.6, 16.4, 20.4);
          c.restore();
        }
        /* 纸张厚度（底下一层略深的边） */
        c.fillStyle = '#8A8676'; c.fillRect(-8, -9.2, 17, 21);
        /* 纸面：斜向受光 */
        var pgC = c.createLinearGradient(-8, -10.4, 8, 10.4);
        pgC.addColorStop(0, 'rgba(240,238,224,.95)'); pgC.addColorStop(0.6, 'rgba(222,220,202,.94)'); pgC.addColorStop(1, 'rgba(196,194,176,.92)');
        c.fillStyle = pgC; c.fillRect(-8, -10.4, 17, 21);
        c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(7, -9.6, 2, 20);
        c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(-8, -10.4, 17, 1.1);
        /* 卷角：右下角翘起的一小片 */
        c.fillStyle = 'rgba(8,12,18,.6)';
        c.beginPath(); c.moveTo(9, 10.6); c.lineTo(9, 4.6); c.lineTo(4.0, 10.6); c.closePath(); c.fill();
        c.fillStyle = 'rgba(248,248,240,.96)';
        c.beginPath(); c.moveTo(9, 9.2); c.lineTo(9, 3.8); c.lineTo(4.4, 9.2); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(120,126,132,.5)'; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(9, 9.2); c.lineTo(4.4, 9.2); c.stroke();
        /* 手写行 + 红叉 */
        c.strokeStyle = 'rgba(80,88,100,.55)'; c.lineWidth = 0.9;
        for(var ln = 1; ln < 5; ln++){ c.beginPath(); c.moveTo(-5, -10 + ln * 4); c.lineTo(ln === 4 ? 2.6 : 6, -10 + ln * 4); c.stroke(); }
        c.strokeStyle = 'rgba(190,52,42,.78)'; c.lineWidth = 1.25; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-4, -5); c.lineTo(3, -1); c.moveTo(3, -5); c.lineTo(-4, -1); c.stroke();
        c.restore();
      }else if(hv > 0.93){
        c.strokeStyle = 'rgba(232,238,228,.26)'; c.lineWidth = 1.4; c.lineCap = 'round';
        c.beginPath();
        c.moveTo(gx0 + 6, gy0 + 10 + hash2(dx2, dy2, 25) * 18);
        c.quadraticCurveTo(gx0 + 18, gy0 + 4 + hash2(dx2, dy2, 26) * 26, gx0 + 34, gy0 + 14 + hash2(dx2, dy2, 27) * 16);
        c.stroke();
        c.strokeStyle = 'rgba(232,238,228,.14)'; c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(gx0 + 10, gy0 + 16 + hash2(dx2, dy2, 25) * 14);
        c.quadraticCurveTo(gx0 + 20, gy0 + 12 + hash2(dx2, dy2, 26) * 18, gx0 + 30, gy0 + 20 + hash2(dx2, dy2, 27) * 10);
        c.stroke();
      }else if(hv > 0.905){
        c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1;
        var cxx = gx0 + hash2(dx2, dy2, 28) * 26, cyy = gy0 + 4;
        c.beginPath(); c.moveTo(cxx, cyy);
        for(var st = 1; st < 4; st++){ c.lineTo(cxx + (hash2(dx2, dy2, 29 + st) - 0.5) * 12, cyy + st * 9); }
        c.stroke();
        c.strokeStyle = 'rgba(180,206,232,.12)'; c.lineWidth = 0.7;
        c.beginPath(); c.moveTo(cxx + 1.2, cyy);
        for(var st2 = 1; st2 < 4; st2++){ c.lineTo(cxx + 1.2 + (hash2(dx2, dy2, 29 + st2) - 0.5) * 12, cyy + st2 * 9); }
        c.stroke();
      }
    }
  }

  /* 一·四、墙根 AO（落在地面上的接触阴影带） */
  for(var ty3 = 0; ty3 < H; ty3++){
    for(var tx3 = 0; tx3 < W; tx3++){
      if(charAt(tx3, ty3) === '#') continue;
      var ax = tx3 * TILE, ay = ty3 * TILE, gg;
      if(charAt(tx3, ty3 - 1) === '#'){
        gg = c.createLinearGradient(0, ay, 0, ay + 18);
        gg.addColorStop(0, 'rgba(0,0,0,.55)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg; c.fillRect(ax, ay, TILE, 18);
      }
      if(charAt(tx3, ty3 + 1) === '#'){
        gg = c.createLinearGradient(0, ay + TILE - 12, 0, ay + TILE);
        gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,.38)');
        c.fillStyle = gg; c.fillRect(ax, ay + TILE - 12, TILE, 12);
      }
      if(charAt(tx3 - 1, ty3) === '#'){
        gg = c.createLinearGradient(ax, 0, ax + 14, 0);
        gg.addColorStop(0, 'rgba(0,0,0,.38)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg; c.fillRect(ax, ay, 14, TILE);
      }
      if(charAt(tx3 + 1, ty3) === '#'){
        gg = c.createLinearGradient(ax + TILE - 14, 0, ax + TILE, 0);
        gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,.34)');
        c.fillStyle = gg; c.fillRect(ax + TILE - 14, ay, 14, TILE);
      }
    }
  }

  /* 一·五、平面家具（水渍 / 楼梯）也在地面平面里画 */
  for(var i = 0; i < FURN.length; i++){
    if(FURN_H[FURN[i].t]) continue;
    drawFlatFurn(c, FURN[i]);
  }
  c.restore();

  /* ================= 二、墙体与门（v211 薄墙） =================
     v203 的墙是"整格 40px 厚的盒子"，顶面 40px 深，看着像城墙；
     v211 改成厚 WALL_D=12px 的薄墙带，贴在各房间自己的边界上：
     · 横墙：'#' 格南边或北边是地板 → 在这格南沿放一条横墙带（南立面朝南边那间房；北边那间房也能看到它）；
     · 竖墙：西边是地板 → 贴西沿；东边是地板 → 贴东沿（一格厚两面都有房 → 两条薄带夹一条墙芯暗影）；
     · 全部进 wallDraw 参与 y 排序（人走到墙后被挡）。 */
  c.setTransform(SS, 0, 0, SS, 0, 0);
  wallDraw = []; doorDraw = []; doorTiles = [];
  var WALL_D = 12;
  function wallOpen(tx, ty){ return charAt(tx, ty) === '.'; }

  /* --- 2·1 横墙带（贴 '#' 格南沿） --- */
  for(var tyW = 0; tyW < H; tyW++){
    var txW = 0;
    while(txW < W){
      if(charAt(txW, tyW) !== '#' || !(wallOpen(txW, tyW + 1) || wallOpen(txW, tyW - 1))){ txW++; continue; }
      var oS0 = wallOpen(txW, tyW + 1);
      var skinS = oS0 ? roomAt(txW, tyW + 1) : roomAt(txW, tyW - 1);
      var runX0 = txW, runN1 = 0;
      while(txW < W && charAt(txW, tyW) === '#'){
        var oS = wallOpen(txW, tyW + 1), oN = wallOpen(txW, tyW - 1);
        if(!(oS || oN)) break;
        if(oS !== oS0) break;
        if((oS ? roomAt(txW, tyW + 1) : roomAt(txW, tyW - 1)) !== skinS) break;
        txW++; runN1++;
      }
      (function(x0, tyy, n, skin, south){
        var sp = boxCv(n * TILE, WALL_D, WALL_H, function(cc, B){
          paintWallTopH(cc, B, x0, tyy, n);
          cc.save(); B.front();
          for(var k = 0; k < n; k++){
            cc.save(); cc.beginPath(); cc.rect(k * TILE, 0, TILE, WALL_H); cc.clip(); cc.translate(k * TILE, 0);
            paintWallFaceCol(cc, x0 + k, south ? tyy + 1 : tyy - 1, skin, WALL_H, hash2(x0 + k, tyy, 51), false);
            cc.restore();
          }
          cc.restore();
        });
        wallDraw.push({ kind:'box', sp: sp, x: x0 * TILE, y: (tyy + 1) * TILE - WALL_D, base: (tyy + 1) * TILE + x0 * 0.01 });
      })(runX0, tyW, runN1, skinS, oS0);
    }
  }

  /* --- 2·2 竖墙带（一格只立一条：西边是房间贴西沿，否则东边是房间贴东沿） --- */
  for(var txV = 0; txV < W; txV++){
    var tyV = 0;
    while(tyV < H){
      if(charAt(txV, tyV) !== '#'){ tyV++; continue; }
      var oW = wallOpen(txV - 1, tyV), oE = wallOpen(txV + 1, tyV);
      if(!(oW || oE)){ tyV++; continue; }
      var eastV = !oW, nxV = eastV ? txV + 1 : txV - 1;
      var skinV = roomAt(nxV, tyV), runY0 = tyV, runNV = 0;
      while(tyV < H && charAt(txV, tyV) === '#'){
        var w2 = wallOpen(txV - 1, tyV), e2 = wallOpen(txV + 1, tyV);
        if(!(w2 || e2) || (!w2) !== eastV) break;
        if(roomAt(eastV ? txV + 1 : txV - 1, tyV) !== skinV) break;
        tyV++; runNV++;
      }
      (function(x0, y0, n, skin, east){
        var sp = boxCv(WALL_D, n * TILE, WALL_H, function(cc, B){
          cc.save(); B.side();
          for(var r = 0; r < n; r++){
            cc.save(); cc.beginPath(); cc.rect(r * TILE, 0, TILE, WALL_H); cc.clip(); cc.translate(r * TILE, 0);
            paintWallFaceCol(cc, x0, y0 + r, skin, WALL_H, hash2(x0, y0 + r, 51), true);
            cc.restore();
          }
          cc.restore();
          paintWallTopV(cc, B, x0, y0, n);
        });
        wallDraw.push({ kind:'box', sp: sp, x: (east ? (x0 + 1) * TILE - WALL_D : x0 * TILE), y: y0 * TILE, base: (y0 + n) * TILE + x0 * 0.01 });
      })(txV, runY0, runNV, skinV, eastV);
    }
  }

  /* --- 2·3 门：'D' 薄门套 + 会开合的门扇 / 'L' 铁门薄门框 / 'E' 校门 --- */
  for(var ty4 = 0; ty4 < H; ty4++){
    for(var tx4 = 0; tx4 < W; tx4++){
      var ch4 = charAt(tx4, ty4);
      if(ch4 === 'D'){
        var spD = boxCv(TILE, WALL_D, WALL_H, (function(tx, ty){ return function(cc, B){ paintDoorwayThin(cc, B, tx, ty); }; })(tx4, ty4));
        doorDraw.push({ kind:'box', sp: spD, x: tx4 * TILE, y: (ty4 + 1) * TILE - WALL_D, base: (ty4 + 1) * TILE - 0.4 + tx4 * 0.01 });
        var dd = { kind:'dleaf', tx: tx4, ty: ty4, k:0, base: (ty4 + 1) * TILE + 0.2 + tx4 * 0.01 };
        doorTiles.push(dd);
        doorDraw.push(dd);
      }
      if(ch4 === 'L'){
        /* 铁门门框（薄）烘进底图；门板每帧动态画（drawDoorL） */
        var spL = boxCv(TILE, WALL_D, WALL_H, function(cc, B){ paintLFrameThin(cc, B); });
        var lx0 = tx4 * TILE, ly0 = (ty4 + 1) * TILE - WALL_D;
        c.drawImage(spL.cv, 0, 0, spL.cv.width, spL.cv.height,
          (lx0 + SX * ly0 - spL.pad) * SS, (ly0 - spL.H - spL.pad) * SS,
          spL.cv.width / spL.ss * SS, spL.cv.height / spL.ss * SS);
        doorDraw.push({ kind:'leaf', x: tx4 * TILE, y: ty4 * TILE, base: (ty4 + 1) * TILE + 0.2 });
      }
    }
  }
  /* 校门 E：连续几格合成一扇大铁栅门（薄） */
  for(var ty5 = 0; ty5 < H; ty5++){
    var tx5 = 0;
    while(tx5 < W){
      if(charAt(tx5, ty5) === 'E'){
        var run0 = tx5;
        while(tx5 < W && charAt(tx5, ty5) === 'E') tx5++;
        var runN = tx5 - run0;
        var spE = boxCv(runN * TILE, WALL_D, 46, paintGate);
        doorDraw.push({ kind:'box', sp: spE, x: run0 * TILE, y: (ty5 + 1) * TILE - WALL_D, base: (ty5 + 1) * TILE + 0.05 });
      }else tx5++;
    }
  }

  /* ================= 三、家具精灵 + 排序表 + 椅子 ================= */
  furnSprites = FURN.map(function(f){ return FURN_H[f.t] ? makeFurnSprite(f) : null; });
  furnDraw = [];
  for(var k = 0; k < FURN.length; k++){
    if(!furnSprites[k]) continue;
    furnDraw.push({ kind:'furn', f:FURN[k], sp:furnSprites[k], base:FURN[k].y * TILE + furnSprites[k].oy + furnSprites[k].vd });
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

/* ---------- 椅子：斜立体小椅（座面 + 靠背 + 四条腿），给课桌配座 ---------- */
function chairSprite(){
  /* v203b：靠背改成整块木板（以前两根立柱+横档，从斜俯视看过去只剩两截"梯子"） */
  return boxCv(22, 22, 24, function(c, B){
    /* 后腿 */
    Bbox(c, B, 2, 3.6, 0, 5.4, 7, 7.6, null, '#221a13', '#18110c');
    Bbox(c, B, 16.6, 3.6, 0, 20, 7, 7.6, null, '#2a2018', '#1a130e');
    /* 前腿 */
    Bbox(c, B, 2, 16.2, 0, 5.4, 19.6, 7.6, null, '#4a3928', '#2f2318');
    Bbox(c, B, 16.6, 16.2, 0, 20, 19.6, 7.6, null, '#40301f', '#2a1f15');
    /* 前腿横撑 */
    Bbox(c, B, 5.4, 17.4, 2.4, 16.6, 19.2, 4.4, null, '#3a2b1d', null);
    /* 座面 */
    Bbox(c, B, 1, 3.6, 7.6, 21, 20.8, 11.2, '#82694f', '#4e3a27', '#38281a', 'rgba(0,0,0,.55)', 1);
    /* 座面木纹 + 受光（顶面局部坐标） */
    c.save(); B.topZ(11.2);
    var tg = c.createLinearGradient(4, 0, 19, 0);
    tg.addColorStop(0, 'rgba(255,232,190,.30)'); tg.addColorStop(0.5, 'rgba(255,232,190,.06)'); tg.addColorStop(1, 'rgba(0,0,0,.26)');
    c.fillStyle = tg; c.fillRect(1.5, 4.0, 19, 16.4);
    c.strokeStyle = 'rgba(34,22,12,.34)'; c.lineWidth = 0.7;
    c.beginPath(); c.moveTo(4, 5); c.quadraticCurveTo(10, 12, 8, 19.6);
    c.moveTo(13, 4.6); c.quadraticCurveTo(17, 12, 15, 19.4); c.stroke();
    c.fillStyle = 'rgba(204,228,252,.24)'; c.fillRect(1.5, 19.8, 19, 1.0);
    c.restore();
    /* 靠背立柱（两侧各一根） */
    Bbox(c, B, 1.6, 1.0, 11.2, 5.0, 3.8, 24, '#715d49', '#3c2d20', '#291d14');
    Bbox(c, B, 17.0, 1.0, 11.2, 20.4, 3.8, 24, '#715d49', '#3a2b1e', '#271b12');
    /* 靠背实木板（整块） */
    Bbox(c, B, 4.6, 1.4, 12.6, 17.4, 4.0, 22.6, '#8d7459', '#5c462f', '#3a2a1b', 'rgba(0,0,0,.55)', 1);
    /* 靠背板正面：三道竖槽 + 高光 + 下沿 */
    c.save(); B.front();
    c.fillStyle = 'rgba(28,18,10,.40)';
    c.fillRect(7.2, 13.4, 1.2, 8.6); c.fillRect(11.4, 13.4, 1.2, 8.6); c.fillRect(15.6, 13.4, 1.2, 8.6);
    c.fillStyle = 'rgba(255,236,200,.16)'; c.fillRect(4.8, 12.9, 12.4, 0.9);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(4.8, 21.8, 12.4, 0.8);
    c.restore();
    /* 靠背顶面高光 */
    c.save(); B.topZ(22.6);
    c.fillStyle = 'rgba(255,236,200,.32)'; c.fillRect(4.8, 1.5, 12.4, 0.8);
    c.restore();
  });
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
      var cxq = txq * TILE + TILE / 2 + (c2 % 2 ? 3 : -3);
      var cyq = tyq * TILE + TILE * 0.78;
      propDraw.push({ kind:'prop', sp:chairSp, x:cxq, y:cyq, base:cyq + 12 });
    }
  }
}

/* ---------- 铁门门板（每帧动态：刷卡后以左合页为轴转开） ---------- */
function drawDoorL(ctx, x, y){
  var k = clamp(G.doorK || 0, 0, 1);
  var e = k * k * (3 - 2 * k);
  var th = e * 1.36;
  var hx = x + 4.2, hy = y + TILE - 4.4;
  var L = TILE - 8.6, HH = WALL_H - 1.2;
  var ex = hx + Math.cos(th) * L, ey = hy + Math.sin(th) * L * 0.58;
  var x0 = hx + SX * hy - cam.x, y0 = hy - cam.y;
  var x1 = ex + SX * ey - cam.x, y1 = ey - cam.y;

  /* 门板投在门洞里的暗影 */
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,' + (0.40 * Math.sin(Math.min(Math.PI, th))).toFixed(3) + ')';
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 + 4); ctx.lineTo(x0, y0 + 4);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  /* 门板主体：p0→p1 为底边，竖立 HH 高 */
  var mg = ctx.createLinearGradient(x0, 0, Math.max(x0 + 1, x1), 0);
  mg.addColorStop(0, '#4A5C70'); mg.addColorStop(0.35, '#7E94AA'); mg.addColorStop(0.7, '#46586C'); mg.addColorStop(1, '#232E3B');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0 - HH); ctx.lineTo(x1, y1 - HH); ctx.lineTo(x1, y1); ctx.lineTo(x0, y0);
  ctx.closePath(); ctx.fillStyle = mg; ctx.fill();
  ctx.strokeStyle = 'rgba(4,8,12,.75)'; ctx.lineWidth = 1.1; ctx.stroke();
  /* 门板上的两块凹板 + 中缝（跟着门板一起斜） */
  var dx = x1 - x0, dy = y1 - y0;
  function lp(a, b){ return [x0 + dx * a, y0 + dy * a - HH * b]; }
  ctx.fillStyle = 'rgba(10,16,24,.42)';
  for(var pv = 0; pv < 2; pv++){
    var q1 = lp(0.12, 0.82), q2 = lp(0.88, 0.82), q3 = lp(0.88, pv ? 0.50 : 0.14), q4 = lp(0.12, pv ? 0.50 : 0.14);
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.lineTo(q4[0], q4[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,222,242,.20)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1] + 0.8); ctx.lineTo(q2[0], q2[1] + 0.8); ctx.stroke();
  }
  /* 铆钉 */
  ctx.fillStyle = 'rgba(214,232,248,.35)';
  for(var rv = 0; rv < 4; rv++){
    var rp = lp(rv % 2 ? 0.94 : 0.06, rv < 2 ? 0.94 : 0.08);
    ctx.beginPath(); ctx.arc(rp[0], rp[1], 0.9, 0, 6.3); ctx.fill();
  }
  /* 把手 + 门锁 */
  var hd = lp(0.82, 0.5);
  ctx.fillStyle = 'rgba(232,240,248,.9)';
  ctx.beginPath(); ctx.arc(hd[0], hd[1], 1.9, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(20,28,36,.85)';
  ctx.beginPath(); ctx.arc(hd[0], hd[1], 0.9, 0, 6.3); ctx.fill();
  /* 门板顶边高光 */
  ctx.strokeStyle = 'rgba(220,238,255,.55)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(x0, y0 - HH); ctx.lineTo(x1, y1 - HH); ctx.stroke();
  ctx.restore();
}

/* v211：普通木门门扇（动态）——绕左门柱铰链转开；k=0 关着挡在门洞里，k=1 转到约 72° 开在门边 */
function drawDoorLeaf(ctx, d){
  var k = clamp(d.k || 0, 0, 1);
  var e = k * k * (3 - 2 * k);
  var th = e * 1.30;
  var hx = d.tx * TILE + 5.0, hy = (d.ty + 1) * TILE - 2.0;
  var L = TILE - 10.0, HH = WALL_H - 7.6;
  var ex = hx + Math.cos(th) * L, ey = hy + Math.sin(th) * L * 0.58;
  var x0 = hx + SX * hy - cam.x, y0 = hy - cam.y;
  var x1 = ex + SX * ey - cam.x, y1 = ey - cam.y;
  /* 门扇投在门槛/地上的暗影 */
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,' + (0.42 * Math.sin(Math.min(Math.PI, th))).toFixed(3) + ')';
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 + 5); ctx.lineTo(x0, y0 + 5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  /* 门板主体：p0→p1 是底边，竖立 HH 高 */
  var dx = x1 - x0, dy = y1 - y0;
  function lp(a, b){ return [x0 + dx * a, y0 + dy * a - HH * b]; }
  var mg = ctx.createLinearGradient(x0, 0, Math.max(x0 + 1, x1), 0);
  mg.addColorStop(0, '#3B2A17'); mg.addColorStop(0.32, '#7C5B34'); mg.addColorStop(0.66, '#5A3F22'); mg.addColorStop(1, '#291C10');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0 - HH); ctx.lineTo(x1, y1 - HH); ctx.lineTo(x1, y1); ctx.lineTo(x0, y0);
  ctx.closePath(); ctx.fillStyle = mg; ctx.fill();
  ctx.strokeStyle = 'rgba(8,6,3,.8)'; ctx.lineWidth = 1.1; ctx.stroke();
  /* 两块凹板 + 亮边 */
  ctx.fillStyle = 'rgba(24,14,6,.40)';
  for(var pv = 0; pv < 2; pv++){
    var q1 = lp(0.14, 0.80), q2 = lp(0.86, 0.80), q3 = lp(0.86, pv ? 0.47 : 0.13), q4 = lp(0.14, pv ? 0.47 : 0.13);
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.lineTo(q4[0], q4[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(232,196,140,.24)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1] + 0.8); ctx.lineTo(q2[0], q2[1] + 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(q4[0], q4[1] - 0.8); ctx.lineTo(q3[0], q3[1] - 0.8); ctx.stroke();
  }
  /* 铜把手 + 锁片 */
  var hd = lp(0.80, 0.50);
  ctx.fillStyle = '#C8A05A';
  ctx.beginPath(); ctx.arc(hd[0], hd[1], 1.8, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,190,.7)';
  ctx.beginPath(); ctx.arc(hd[0] - 0.5, hd[1] - 0.6, 0.7, 0, 6.3); ctx.fill();
  /* 顶边高光 */
  ctx.strokeStyle = 'rgba(240,212,160,.5)'; ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(x0, y0 - HH); ctx.lineTo(x1, y1 - HH); ctx.stroke();
  ctx.restore();
}

/* v211：普通门的开关——玩家 / 女鬼 / 巡逻幽灵走近门口就推开，走开慢慢合上 */
function updateDoors(dt){
  if(!doorTiles || !doorTiles.length) return;
  var R2 = 46 * 46, R2g = 44 * 44;
  for(var i = 0; i < doorTiles.length; i++){
    var d = doorTiles[i];
    var cx = (d.tx + 0.5) * TILE, cy = (d.ty + 1) * TILE;
    var want = 0, dx = P.x - cx, dy = P.y - cy;
    if(dx * dx + dy * dy < R2 && !G.hiding) want = 1;
    if(!want){
      dx = AI.x - cx; dy = AI.y - cy;
      if(dx * dx + dy * dy < R2) want = 1;
    }
    if(!want){
      for(var g = 0; g < GHOSTS.length; g++){
        dx = GHOSTS[g].x - cx; dy = GHOSTS[g].y - cy;
        if(dx * dx + dy * dy < R2g){ want = 1; break; }
      }
    }
    if(d.k < want) d.k = Math.min(want, d.k + dt * 5.2);
    else if(d.k > want) d.k = Math.max(want, d.k - dt * 3.6);
  }
}

/* 平面类家具：不参与排序，直接烘进底图（烘焙时 ctx 处在地面斜俯视矩阵里） */
function drawFlatFurn(c, f){
  var x = f.x * TILE, y = f.y * TILE, w = f.w * TILE, h = f.h * TILE;
  if(f.t === 'puddle'){
    var g = c.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 0.5);
    g.addColorStop(0, 'rgba(130,178,215,.26)');
    g.addColorStop(0.7, 'rgba(90,140,185,.14)');
    g.addColorStop(1, 'rgba(60,100,140,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.46, h * 0.44, 0, 0, 6.3); c.fill();
    c.save();
    c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.4, 0, 0, 6.3); c.clip();
    c.fillStyle = 'rgba(196,230,254,.18)';
    c.fillRect(x + w * 0.18, y + h * 0.24, w * 0.2, h * 0.16);
    c.fillStyle = 'rgba(196,230,254,.10)';
    c.fillRect(x + w * 0.55, y + h * 0.56, w * 0.26, h * 0.1);
    c.restore();
  }else if(f.t === 'stairs'){
    /* v211：楼梯做成真台阶 —— 一级 = 踏面（顶面，抬高 z）+ 立面（朝南，深色）+ 防滑条；
       从北往南画（远的先画），两侧立扶手 + 栏杆柱。画的时候 ctx 在地面剪切矩阵里，所以 y 往上抬 z 就是抬高。
       v213：比例校准——原来 23 级 × 6.2 = 142px 抬升（人高 45px 的 3 倍多，像大扶梯）。
       改成 14 级：踏面 20px / 抬升 5.4（总高 ~73px ≈ 1.6 人高），梯段宽 78%，两侧钢扶手重画成看得清的亮面。 */
    var N = 14, sd = h / N, RISE = 5.4;
    var sw = w * 0.78, sx0 = x + (w - sw) / 2;
    var rl = sx0 + 3.2, rr = sx0 + sw - 3.2;          /* 左/右扶手中线 */
    c.fillStyle = '#080D13'; c.fillRect(sx0 - 2, y, sw + 4, h);
    /* 楼梯落在地面上的投影（南侧） */
    var sg0 = c.createLinearGradient(0, y + h, 0, y + h + 16);
    sg0.addColorStop(0, 'rgba(0,0,0,.5)'); sg0.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg0; c.fillRect(sx0 + 2, y + h, sw - 2, 16);
    for(var s2 = N - 1; s2 >= 0; s2--){
      var yf = y + h - s2 * sd;            /* 这一级的南沿（阶沿） */
      var z = s2 * RISE;                   /* 这一级踏面的高度 */
      /* 踏面：从阶沿往北 sd，抬高 z */
      var tg2 = c.createLinearGradient(0, yf - sd - z, 0, yf - z);
      tg2.addColorStop(0, 'rgba(96,118,140,.62)');
      tg2.addColorStop(0.6, 'rgba(112,136,160,.66)');
      tg2.addColorStop(1, 'rgba(168,196,222,.78)');
      c.fillStyle = tg2; c.fillRect(sx0 + 4, yf - sd - z, sw - 8, sd);
      /* 踏面木纹/磨痕 + 阶沿投在踏面上的暗带（台阶感来自这条） */
      c.fillStyle = 'rgba(0,0,0,.34)';
      c.fillRect(sx0 + 4, yf - sd - z, sw - 8, 3.2);
      c.fillStyle = 'rgba(255,244,224,.10)';
      c.fillRect(sx0 + 4, yf - sd - z + 3.2, sw - 8, 1.1);
      c.fillStyle = 'rgba(0,0,0,.16)';
      c.fillRect(sx0 + 7, yf - sd * 0.55 - z, sw - 14, 0.8);
      c.fillRect(sx0 + 7, yf - sd * 0.28 - z, sw - 14, 0.8);
      /* 防滑警示条（黄黑相间）贴在阶沿前 */
      for(var q = 0; q < 8; q++){
        c.fillStyle = (q % 2) ? 'rgba(18,20,23,.66)' : 'rgba(206,168,60,.52)';
        c.fillRect(sx0 + 5 + q * (sw - 10) / 8, yf - 3.0 - z, (sw - 10) / 8, 2.3);
      }
      /* 立面：从踏面高度往下 RISE（朝南的那一面） */
      var rg2 = c.createLinearGradient(0, yf - z, 0, yf - z + RISE + 0.6);
      rg2.addColorStop(0, 'rgba(150,178,204,.66)');
      rg2.addColorStop(0.22, 'rgba(52,70,88,.86)');
      rg2.addColorStop(1, 'rgba(10,16,24,.92)');
      c.fillStyle = rg2; c.fillRect(sx0 + 4, yf - z, sw - 8, RISE + 0.6);
      /* 东侧挡板（台阶右沿露出来的一条侧面，压暗） */
      c.fillStyle = 'rgba(14,22,32,.9)';
      c.beginPath();
      c.moveTo(sx0 + sw - 4, yf - z); c.lineTo(sx0 + sw - 0.8, yf - z - 1.2); c.lineTo(sx0 + sw - 0.8, yf - z - 1.2 + RISE + 0.6); c.lineTo(sx0 + sw - 4, yf - z + RISE + 0.6);
      c.closePath(); c.fill();
    }
    /* 两侧钢扶手（v213 重画：原来深色渐变贴在暗底上看不见） */
    var rTop = 15;                                   /* 扶手离踏面的高度 */
    for(var hd2 = 0; hd2 < 2; hd2++){
      var rxp = hd2 ? rr : rl;
      /* 立柱：每两级一根，柱体带亮面 */
      for(var p2 = 0; p2 < N; p2 += 2){
        var pyf = y + h - p2 * sd - 3;
        var ptop = pyf - p2 * RISE - rTop;
        c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(rxp - 1.2, ptop + 1.2, 4.4, rTop);
        c.fillStyle = '#4A5D70'; c.fillRect(rxp - 1.7, ptop, 3.4, rTop);
        c.fillStyle = 'rgba(198,220,240,.72)'; c.fillRect(rxp - 1.7, ptop, 1.2, rTop);
        c.fillStyle = 'rgba(12,18,26,.65)'; c.fillRect(rxp + 0.9, ptop, 0.8, rTop);
      }
      /* 扶手横杆：从最南一根柱顶到最北一根柱顶 */
      var y1r = y + h - 3 - rTop, y2r = y + h - (N - 1) * sd - 3 - (N - 1) * RISE - rTop;
      var railG = c.createLinearGradient(rxp - 3, 0, rxp + 3, 0);
      railG.addColorStop(0, '#2B3846'); railG.addColorStop(0.32, '#C6D8E8'); railG.addColorStop(0.6, '#7E93A6'); railG.addColorStop(1, '#1D2732');
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 5.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(rxp + 0.8, y1r + 1.4); c.lineTo(rxp + 0.8, y2r + 1.4); c.stroke();
      c.strokeStyle = railG; c.lineWidth = 4.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(rxp, y1r); c.lineTo(rxp, y2r); c.stroke();
      c.strokeStyle = 'rgba(240,248,255,.78)'; c.lineWidth = 1.15;
      c.beginPath(); c.moveTo(rxp - 1.15, y1r); c.lineTo(rxp - 1.15, y2r); c.stroke();
    }
  }
}

/* ---------- 家具斜立体精灵：顶面平行四边形 + 南立面 + 西侧面 ----------
   v213：按 FURN_VIS 视觉盒出图（footprint 只用来定位/碰撞），ox/oy 记录视觉盒在 footprint 里的偏移 */
function makeFurnSprite(f){
  var v = furnVis(f);
  var seed = (f.x * 7 + f.y * 13) % 97;
  var sp = boxCv(v.w, v.d, v.H, function(c, B){ paintFurn(c, B, f.t, seed); });
  sp.ox = v.ox; sp.oy = v.oy; sp.vd = v.d;
  return sp;
}

function paintFurn(c, B, t, seed){
  var w = B.w, h = B.h, Ht = B.Ht;
  seed = seed || 0;

  if(t === 'desk'){
    /* ===== 顶面：木桌面 + 木纹 + 课本/卷子/笔 ===== */
    c.save(); B.top();
    var tg = c.createLinearGradient(0, 0, 0, h);
    tg.addColorStop(0, '#5C4A39'); tg.addColorStop(0.45, '#6E5A45'); tg.addColorStop(1, '#7C6650');
    c.fillStyle = tg; c.fillRect(0, 0, w, h);
    /* 拼板缝 */
    c.strokeStyle = 'rgba(30,20,12,.32)'; c.lineWidth = 0.8;
    for(var i = 1; i <= 3; i++){
      var gx2 = w * i / 4;
      c.beginPath(); c.moveTo(gx2, 1.6); c.lineTo(gx2 + (i % 2 ? 1.2 : -1.2), h - 1.6); c.stroke();
    }
    c.strokeStyle = 'rgba(255,230,190,.10)'; c.lineWidth = 0.7;
    for(var i2 = 1; i2 <= 3; i2++){
      var gx3 = w * i2 / 4 + 1.2;
      c.beginPath(); c.moveTo(gx3, 1.6); c.lineTo(gx3, h - 1.6); c.stroke();
    }
    /* 木纹细丝 */
    c.strokeStyle = 'rgba(36,24,14,.22)'; c.lineWidth = 0.55;
    for(var gi = 0; gi < 7; gi++){
      var gx4 = 4 + hash2(seed + gi, gi * 3, 71) * (w - 8);
      c.beginPath(); c.moveTo(gx4, 3);
      c.quadraticCurveTo(gx4 + (hash2(gi, seed, 72) - 0.5) * 6, h * 0.5, gx4 + (hash2(gi, seed, 73) - 0.5) * 4, h - 3);
      c.stroke();
    }
    /* 桌面边缘：北沿内阴影 + 西沿受光 + 南沿倒角高光 + 东沿暗 */
    var ng = c.createLinearGradient(0, 0, 0, 7);
    ng.addColorStop(0, 'rgba(0,0,0,.40)'); ng.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = ng; c.fillRect(0, 0, w, 7);
    c.fillStyle = 'rgba(255,240,205,.26)'; c.fillRect(0, 0, 2.2, h);
    c.fillStyle = 'rgba(255,240,205,.30)'; c.fillRect(0, h - 2.4, w, 2.0);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(w - 2.4, 0, 2.4, h);
    /* 桌面上的一道高光（顶灯反光） */
    var hg0 = c.createLinearGradient(w * 0.1, 0, w * 0.9, h);
    hg0.addColorStop(0, 'rgba(255,236,200,0)'); hg0.addColorStop(0.45, 'rgba(255,236,200,.14)'); hg0.addColorStop(1, 'rgba(255,236,200,0)');
    c.fillStyle = hg0; c.fillRect(2, 2, w - 4, h * 0.55);

    /* 桌面物品 */
    var kind = seed % 4;
    if(kind === 0 || kind === 1){
      /* 摊开的试卷（带红笔批改） */
      c.save(); c.translate(w * (0.10 + (seed % 3) * 0.05), h * 0.14); c.rotate((seed % 5 - 2) * 0.05);
      c.fillStyle = 'rgba(16,10,6,.34)'; c.fillRect(-0.8, 1.4, w * 0.40 + 2.2, h * 0.40);
      c.fillStyle = '#E8E5D4'; c.fillRect(0, 0, w * 0.40, h * 0.38);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, h * 0.38 - 1.2, w * 0.40, 1.6);
      c.strokeStyle = 'rgba(70,78,90,.55)'; c.lineWidth = 0.7;
      for(var l = 1; l < 5; l++){ c.beginPath(); c.moveTo(4, h * 0.38 * l / 5); c.lineTo(w * 0.40 - 4, h * 0.38 * l / 5); c.stroke(); }
      c.strokeStyle = 'rgba(196,48,40,.85)'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(w * 0.10, h * 0.10); c.lineTo(w * 0.16, h * 0.20); c.moveTo(w * 0.16, h * 0.10); c.lineTo(w * 0.10, h * 0.20); c.stroke();
      c.beginPath(); c.arc(w * 0.26, h * 0.16, 4, 0, 6.3); c.stroke();
      c.restore();
    }else if(kind === 2){
      /* 翻开的课本 + 铅笔 */
      c.fillStyle = 'rgba(16,10,6,.34)'; c.fillRect(w * 0.16, h * 0.20, w * 0.46, h * 0.34);
      var bg3 = c.createLinearGradient(0, h * 0.18, 0, h * 0.50);
      bg3.addColorStop(0, '#DAD2B8'); bg3.addColorStop(1, '#BFB69A');
      c.fillStyle = bg3; c.fillRect(w * 0.17, h * 0.18, w * 0.44, h * 0.32);
      c.fillStyle = 'rgba(40,32,22,.55)'; c.fillRect(w * 0.385, h * 0.18, 1.6, h * 0.32);
      c.fillStyle = 'rgba(255,250,230,.22)'; c.fillRect(w * 0.17, h * 0.18, w * 0.21, 1.2);
      c.fillStyle = 'rgba(255,250,230,.16)'; c.fillRect(w * 0.40, h * 0.18, w * 0.21, 1.2);
      c.strokeStyle = 'rgba(90,90,96,.5)'; c.lineWidth = 0.65;
      for(var bl = 1; bl <= 4; bl++){
        c.beginPath(); c.moveTo(w * 0.20, h * 0.18 + bl * h * 0.06); c.lineTo(w * 0.36, h * 0.18 + bl * h * 0.06); c.stroke();
        c.beginPath(); c.moveTo(w * 0.42, h * 0.18 + bl * h * 0.06); c.lineTo(w * 0.58, h * 0.18 + bl * h * 0.06); c.stroke();
      }
      c.save(); c.translate(w * 0.58, h * 0.46); c.rotate(-0.5);
      c.fillStyle = '#C9A23E'; c.fillRect(0, -1.1, w * 0.24, 2.2);
      c.fillStyle = '#2C2A26'; c.beginPath(); c.moveTo(w * 0.24, -1.1); c.lineTo(w * 0.27, 0); c.lineTo(w * 0.24, 1.1); c.closePath(); c.fill();
      c.fillStyle = '#D98B8B'; c.fillRect(-2.2, -1.3, 2.4, 2.6);
      c.restore();
    }else{
      /* 合上的书 + 笔袋 + 橡皮 */
      c.fillStyle = 'rgba(16,10,6,.36)'; c.fillRect(w * 0.16, h * 0.20, w * 0.36, h * 0.28);
      var rb = c.createLinearGradient(0, h * 0.16, 0, h * 0.46);
      rb.addColorStop(0, '#8A3F36'); rb.addColorStop(1, '#5E241E');
      c.fillStyle = rb; c.fillRect(w * 0.17, h * 0.16, w * 0.34, h * 0.27);
      c.fillStyle = '#E6DCC4'; c.fillRect(w * 0.17, h * 0.16 + h * 0.27 - 3.4, w * 0.34, 3.4);
      c.fillStyle = 'rgba(255,236,206,.24)'; c.fillRect(w * 0.17, h * 0.16, w * 0.34, 1.2);
      c.fillStyle = '#D8CFB4'; c.fillRect(w * 0.30, h * 0.24, w * 0.12, h * 0.05);
      c.fillStyle = '#2E4A66';
      roundRectPath(c, w * 0.56, h * 0.30, w * 0.22, h * 0.12, 4); c.fill();
      c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(w * 0.58, h * 0.32, w * 0.18, 1.2);
    }
    /* 笔（总在右侧） + 名牌贴纸（左下） + 橡皮（右下） */
    c.save(); c.translate(w * 0.62, h * 0.66); c.rotate(0.32);
    c.fillStyle = 'rgba(10,8,6,.3)'; c.fillRect(0.6, 1.4, w * 0.26, 3.2);
    c.fillStyle = '#C6BFB0'; c.fillRect(0, 0, w * 0.26, 2.6);
    c.fillStyle = '#6A4E3A'; c.fillRect(w * 0.22, 0, w * 0.04, 2.6);
    c.fillStyle = '#D6CFC0'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-3.2, 1.3); c.lineTo(0, 2.6); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = 'rgba(232,226,208,.9)'; c.fillRect(w * 0.08, h * 0.60, w * 0.18, h * 0.11);
    c.strokeStyle = 'rgba(80,80,88,.55)'; c.lineWidth = 0.6; c.strokeRect(w * 0.08, h * 0.60, w * 0.18, h * 0.11);
    c.fillStyle = 'rgba(90,90,96,.6)'; c.fillRect(w * 0.10, h * 0.625, w * 0.13, 1);
    c.fillRect(w * 0.10, h * 0.665, w * 0.10, 1);
    if(seed % 3 === 1){
      /* 桌角刻的涂鸦线 */
      c.strokeStyle = 'rgba(26,18,12,.5)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(w * 0.70, h * 0.80); c.lineTo(w * 0.84, h * 0.77);
      c.moveTo(w * 0.72, h * 0.86); c.lineTo(w * 0.82, h * 0.84); c.stroke();
    }
    c.restore();

    /* ===== 南立面：桌沿 + 桌斗抽屉 + 桌腿 ===== */
    c.save(); B.front();
    /* 桌沿厚边（上面 4px） */
    var lip = c.createLinearGradient(0, 0, 0, 4.4);
    lip.addColorStop(0, '#8C7458'); lip.addColorStop(0.5, '#6B5540'); lip.addColorStop(1, '#3E3024');
    c.fillStyle = lip; c.fillRect(0, 0, w, 4.4);
    c.fillStyle = 'rgba(255,234,196,.40)'; c.fillRect(0, 0, w, 1);
    /* 桌沿下的暗缝 */
    c.fillStyle = '#17110C'; c.fillRect(0, 4.4, w, Ht - 4.4);
    /* 桌腿 */
    function leg(u0, u1){
      var lg2 = c.createLinearGradient(u0, 0, u1, 0);
      lg2.addColorStop(0, '#3A2C20'); lg2.addColorStop(0.35, '#57422F'); lg2.addColorStop(1, '#1F1710');
      c.fillStyle = lg2; c.fillRect(u0, 4.4, u1 - u0, Ht - 4.4);
      c.fillStyle = 'rgba(255,230,190,.20)'; c.fillRect(u0, 4.4, 1, Ht - 4.4);
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(u0, Ht - 1.6, u1 - u0, 1.6);
    }
    leg(2.2, 7.4); leg(w - 7.4, w - 2.2);
    if(w >= 40){
      /* 桌斗抽屉 */
      var dx0 = 10, dx1 = w - 10, dy0 = 5.2, dy1 = Ht - 3.2;
      var dg2 = c.createLinearGradient(0, dy0, 0, dy1);
      dg2.addColorStop(0, '#4C3B2B'); dg2.addColorStop(0.6, '#3C2E21'); dg2.addColorStop(1, '#2A2016');
      c.fillStyle = dg2; c.fillRect(dx0, dy0, dx1 - dx0, dy1 - dy0);
      c.strokeStyle = 'rgba(10,7,4,.75)'; c.lineWidth = 0.9; c.strokeRect(dx0, dy0, dx1 - dx0, dy1 - dy0);
      c.fillStyle = 'rgba(255,226,184,.16)'; c.fillRect(dx0 + 1, dy0 + 0.8, dx1 - dx0 - 2, 1);
      /* 拉手 */
      var hcx = (dx0 + dx1) / 2, hcy = (dy0 + dy1) / 2;
      var hwl = Math.min(13.6, (dx1 - dx0) * 0.38);
      c.fillStyle = 'rgba(8,6,4,.65)'; c.fillRect(hcx - hwl / 2 - 0.8, hcy - 1.2, hwl + 1.6, 3.4);
      var hgr = c.createLinearGradient(0, hcy - 1.4, 0, hcy + 1.6);
      hgr.addColorStop(0, '#D8C8A6'); hgr.addColorStop(0.5, '#9A8A6C'); hgr.addColorStop(1, '#5C503E');
      c.fillStyle = hgr; c.fillRect(hcx - hwl / 2, hcy - 1.0, hwl, 2.5);
      c.fillStyle = 'rgba(255,250,232,.6)'; c.fillRect(hcx - hwl / 2 + 1.1, hcy - 0.8, hwl - 2.2, 0.8);
    }
    c.restore();

    /* ===== 西侧面：桌板侧沿 + 侧腿 ===== */
    c.save(); B.side();
    var sg2 = c.createLinearGradient(0, 0, 0, Ht);
    sg2.addColorStop(0, '#4A3A2B'); sg2.addColorStop(0.5, '#392C20'); sg2.addColorStop(1, '#211810');
    c.fillStyle = sg2; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(255,230,190,.24)'; c.fillRect(0, 0, h, 1.2);
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, Ht - 2.4, h, 2.4);
    /* 侧板木纹 */
    c.strokeStyle = 'rgba(16,10,6,.35)'; c.lineWidth = 0.6;
    for(var sl = 0; sl < 4; sl++){ var sv = 5 + sl * (h - 10) / 3.2; c.beginPath(); c.moveTo(sv, 2); c.lineTo(sv + 2, Ht - 2); c.stroke(); }
    c.fillStyle = 'rgba(8,6,4,.65)'; c.fillRect(h * 0.52, 4.4, h * 0.42, Ht - 4.4);
    c.fillStyle = '#2E2218'; c.fillRect(h * 0.84, 4.4, 6.4, Ht - 4.4);
    c.fillStyle = 'rgba(255,228,186,.16)'; c.fillRect(h * 0.84, 4.4, 1.2, Ht - 4.4);
    c.restore();

  }else if(t === 'board'){
    /* ===== 黑板：南立面是整面墨绿黑板 + 木框 + 粉笔槽 ===== */
    c.save(); B.front();
    /* 外框（木+金属包角） */
    var fg3 = c.createLinearGradient(0, 0, 0, Ht);
    fg3.addColorStop(0, '#5E5140'); fg3.addColorStop(1, '#2A2118');
    c.fillStyle = fg3; c.fillRect(0, 0, w, Ht);
    c.fillStyle = 'rgba(255,236,200,.22)'; c.fillRect(0, 0, w, 1.4);
    /* 内板 */
    var bg2 = c.createLinearGradient(0, 2.6, 0, Ht - 4.6);
    bg2.addColorStop(0, '#1C3328'); bg2.addColorStop(0.5, '#14271F'); bg2.addColorStop(1, '#0C1A14');
    c.fillStyle = bg2; c.fillRect(2.6, 2.6, w - 5.2, Ht - 7.2);
    c.strokeStyle = 'rgba(4,8,6,.8)'; c.lineWidth = 0.9; c.strokeRect(2.6, 2.6, w - 5.2, Ht - 7.2);
    /* 板擦抹过的粉笔灰雾（v213：按 Ht 比例排，板变高后灰雾跟着拉长） */
    for(var sm = 0; sm < 3; sm++){
      var smy = Ht * 0.18 + sm * Ht * 0.20;
      var smg = c.createLinearGradient(0, smy, 0, smy + Ht * 0.16);
      smg.addColorStop(0, 'rgba(228,238,230,0)'); smg.addColorStop(0.5, 'rgba(228,238,230,.07)'); smg.addColorStop(1, 'rgba(228,238,230,0)');
      c.fillStyle = smg; c.fillRect(4, smy, w - 8, Ht * 0.16);
    }
    /* 板书：标题线 + 几行字迹 + 图形（行距按 Ht 摊开） */
    c.strokeStyle = 'rgba(236,242,234,.72)'; c.lineWidth = 1.15; c.lineCap = 'round';
    var rows2 = [Ht * 0.21, Ht * 0.33, Ht * 0.45, Ht * 0.57];
    for(var r2 = 0; r2 < 3; r2++){
      var ly2 = rows2[r2], endx = w * (0.34 + hash2(r2 + seed, 3, 74) * 0.24);
      c.beginPath(); c.moveTo(9, ly2);
      for(var sx = 9; sx < endx; sx += 4){ c.lineTo(sx, ly2 + Math.sin(sx * 0.9 + r2 * 2 + seed) * 1.0); }
      c.stroke();
    }
    /* 右侧几何图 + 粉笔字线 */
    var gx0 = w * 0.66, gy0 = Ht * 0.17;
    c.beginPath(); c.moveTo(gx0, gy0 + 8); c.lineTo(gx0 + 8, gy0); c.lineTo(gx0 + 12, gy0 + 8); c.closePath(); c.stroke();
    c.beginPath(); c.arc(gx0 + 7, gy0 + 4.4, 1.6, 0, 6.3); c.stroke();
    c.beginPath(); c.moveTo(gx0 + 20, gy0 + 1); c.lineTo(gx0 + 34, gy0 + 1); c.moveTo(gx0 + 23, gy0 + 4.4); c.lineTo(gx0 + 31, gy0 + 4.4); c.moveTo(gx0 + 20, gy0 + 7.6); c.lineTo(gx0 + 36, gy0 + 7.6); c.moveTo(gx0 + 28, gy0 + 10); c.lineTo(gx0 + 36, gy0 + 10); c.stroke();
    /* 黄色/红色粉笔强调 */
    c.strokeStyle = 'rgba(236,206,110,.75)'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(9, rows2[2] + 1.8); c.lineTo(w * 0.42, rows2[2] + 1.8); c.stroke();
    c.strokeStyle = 'rgba(224,110,96,.7)';
    c.beginPath(); c.moveTo(w * 0.48, Ht * 0.16); c.quadraticCurveTo(w * 0.52, Ht * 0.31, w * 0.48, Ht * 0.46); c.stroke();
    /* 粉笔槽 + 粉笔 + 板擦 */
    c.fillStyle = '#8E9AA0'; c.fillRect(1.4, Ht - 5, w - 2.8, 2.6);
    c.fillStyle = 'rgba(232,242,248,.55)'; c.fillRect(1.4, Ht - 5, w - 2.8, 0.9);
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(1.4, Ht - 2.4, w - 2.8, 1.2);
    var chal = ['#F2EFE4', '#F2EFE4', '#E6B662', '#D87870'];
    for(var cc2 = 0; cc2 < 4; cc2++){
      var ccx = w * (0.12 + cc2 * 0.09);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(ccx + 0.5, Ht - 3.6, 6.2, 2.4);
      c.fillStyle = chal[cc2]; c.fillRect(ccx, Ht - 4.4, 6, 2.2);
    }
    /* 板擦 */
    c.fillStyle = '#20262C'; c.fillRect(w * 0.66, Ht - 5.8, 11, 3.6);
    c.fillStyle = '#7E8A92'; c.fillRect(w * 0.66, Ht - 5.8, 11, 1.4);
    c.restore();

    /* ===== 顶面：板框顶沿 + 板厚侧影（v213：h 只有 14，按 h 比例重排） ===== */
    c.save(); B.top();
    var tg2 = c.createLinearGradient(0, 0, 0, h);
    tg2.addColorStop(0, '#30261B'); tg2.addColorStop(0.6, '#443628'); tg2.addColorStop(1, '#5A4835');
    c.fillStyle = tg2; c.fillRect(0, 0, w, h);
    /* 内板顶面：墨绿板面 + 灰痕 */
    var bty = h * 0.26, bth = h * 0.48;
    c.fillStyle = '#163024'; c.fillRect(3, bty, w - 6, bth);
    var bg4 = c.createLinearGradient(0, bty, 0, bty + bth);
    bg4.addColorStop(0, 'rgba(0,0,0,.35)'); bg4.addColorStop(0.6, 'rgba(0,0,0,0)'); bg4.addColorStop(1, 'rgba(210,228,216,.08)');
    c.fillStyle = bg4; c.fillRect(3, bty, w - 6, bth);
    c.fillStyle = 'rgba(206,226,212,.10)';
    for(var du2 = 0; du2 < 5; du2++) c.fillRect(8 + du2 * (w - 24) / 4.6, bty + bth * 0.4, 10 + du2, Math.max(1, bth * 0.4));
    c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 0.9; c.strokeRect(3, bty, w - 6, bth);
    c.fillStyle = 'rgba(255,236,200,.34)'; c.fillRect(0, h - 2.2, w, 2.2);
    c.fillStyle = 'rgba(255,236,200,.16)'; c.fillRect(0, 0, 1.8, h);
    c.fillStyle = 'rgba(0,0,0,.32)'; c.fillRect(w - 1.8, 0, 1.8, h);
    c.restore();

    /* ===== 西侧面：黑板侧沿 ===== */
    c.save(); B.side();
    var sg3 = c.createLinearGradient(0, 0, 0, Ht);
    sg3.addColorStop(0, '#46382A'); sg3.addColorStop(0.5, '#33281D'); sg3.addColorStop(1, '#1C150F');
    c.fillStyle = sg3; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(255,236,200,.22)'; c.fillRect(0, 0, h, 1.3);
    c.fillStyle = '#10241B'; c.fillRect(4, 3, h - 8, Ht - 9);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, Ht - 2.6, h, 2.6);
    c.restore();

  }else if(t === 'locker'){
    /* ===== 储物柜：钢门 + 百叶通风口 + 拉手 + 柜顶 ===== */
    var cols = Math.max(1, Math.round(w / TILE));
    c.save(); B.front();
    var lg3 = c.createLinearGradient(0, 0, 0, Ht);
    lg3.addColorStop(0, '#3C4A5B'); lg3.addColorStop(0.5, '#2A3644'); lg3.addColorStop(1, '#161E28');
    c.fillStyle = lg3; c.fillRect(0, 0, w, Ht);
    for(var dci = 0; dci < cols; dci++){
      var u0 = dci * (w / cols);
      var dw = w / cols;
      /* 门板 */
      var dg3 = c.createLinearGradient(u0, 0, u0 + dw, 0);
      dg3.addColorStop(0, '#5E7084'); dg3.addColorStop(0.28, '#4C5D70'); dg3.addColorStop(0.75, '#34424F'); dg3.addColorStop(1, '#202A35');
      c.fillStyle = dg3; c.fillRect(u0 + 1.8, 1.8, dw - 3.6, Ht - 4.4);
      c.strokeStyle = 'rgba(6,10,14,.75)'; c.lineWidth = 0.9; c.strokeRect(u0 + 1.8, 1.8, dw - 3.6, Ht - 4.4);
      c.fillStyle = 'rgba(206,228,248,.20)'; c.fillRect(u0 + 2.2, 2.2, dw - 4.4, 1);
      /* 门内凹边 */
      c.strokeStyle = 'rgba(190,214,236,.16)'; c.lineWidth = 0.7;
      c.strokeRect(u0 + 4.4, 4.6, dw - 8.8, Ht - 11);
      /* 百叶通风槽（3 组 × 4 条）—— v213：y 按 Ht 摊开，柜子加高后通风槽/编号/拉手跟着走到该在的位置 */
      var ky = Ht / 34;
      c.fillStyle = 'rgba(6,10,14,.75)';
      for(var vg = 0; vg < 3; vg++){
        for(var vl = 0; vl < 4; vl++){
          var vyy = (7.4 + vg * 5.2 + vl * 1.15) * ky;
          c.fillRect(u0 + dw * 0.20, vyy, dw * 0.48, 0.8);
        }
        c.fillStyle = 'rgba(200,222,244,.16)';
        for(var vl2 = 0; vl2 < 4; vl2++) c.fillRect(u0 + dw * 0.20, (7.4 + vg * 5.2 + vl2 * 1.15) * ky + 0.8, dw * 0.48, 0.5);
        c.fillStyle = 'rgba(6,10,14,.75)';
      }
      /* 编号牌 */
      c.fillStyle = 'rgba(226,234,240,.82)'; c.fillRect(u0 + dw * 0.30, 4.6 * ky, dw * 0.26, 3.2);
      c.fillStyle = 'rgba(40,52,66,.7)'; c.fillRect(u0 + dw * 0.33, 5.4 * ky, dw * 0.20, 1.4);
      /* 拉手 + 锁孔 */
      var hx3 = u0 + dw - 7.2;
      c.fillStyle = 'rgba(6,10,14,.6)'; c.fillRect(hx3 - 0.8, 14 * ky, 4.6, 8.4 * ky);
      var hg3 = c.createLinearGradient(hx3, 0, hx3 + 3, 0);
      hg3.addColorStop(0, '#DCE8F2'); hg3.addColorStop(0.5, '#8CA0B4'); hg3.addColorStop(1, '#46566A');
      c.fillStyle = hg3; c.fillRect(hx3, 14.4 * ky, 2.8, 7.6 * ky);
      c.fillStyle = '#141C24'; c.fillRect(hx3 + 0.6, 22.4 * ky, 1.4, 2.2);
      /* 门底锈迹 */
      c.fillStyle = 'rgba(150,86,44,.20)'; c.fillRect(u0 + 3, Ht - 7.4, dw - 6, 4.4);
      /* 中缝阴影 */
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(u0 - 1.1, 0, 2.2, Ht);
    }
    c.fillStyle = 'rgba(206,228,248,.16)'; c.fillRect(0, 0, w, 1.2);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, Ht - 1.8, w, 1.8);
    c.restore();

    /* 顶面：钢板柜顶 + 灰尘/纸箱 */
    c.save(); B.top();
    var tg3 = c.createLinearGradient(0, 0, 0, h);
    tg3.addColorStop(0, '#26313E'); tg3.addColorStop(0.5, '#37475A'); tg3.addColorStop(1, '#4A5D73');
    c.fillStyle = tg3; c.fillRect(0, 0, w, h);
    for(var sp3 = 0; sp3 < 10; sp3++){
      c.fillStyle = sp3 % 2 ? 'rgba(200,224,248,.10)' : 'rgba(0,0,0,.2)';
      c.fillRect(4 + hash2(seed + sp3, sp3, 75) * (w - 8), 3 + hash2(sp3, seed, 76) * (h - 6), 2, 1.1);
    }
    c.strokeStyle = 'rgba(6,10,14,.55)'; c.lineWidth = 0.8;
    for(var cl = 1; cl < cols; cl++){ c.beginPath(); c.moveTo(cl * w / cols, 1.4); c.lineTo(cl * w / cols, h - 1.4); c.stroke(); }
    c.fillStyle = 'rgba(206,228,250,.30)'; c.fillRect(0, h - 2.0, w, 2.0);
    c.fillStyle = 'rgba(206,228,250,.18)'; c.fillRect(0, 0, 1.8, h);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(w - 1.8, 0, 1.8, h);
    /* 柜顶落灰 */
    c.fillStyle = 'rgba(160,186,210,.10)'; c.fillRect(3, 3, w - 6, h - 8);
    if(seed % 3 === 0){
      /* 柜顶放着个纸箱 */
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(w * 0.24, h * 0.26, w * 0.46, h * 0.5);
      var bxg = c.createLinearGradient(0, h * 0.2, 0, h * 0.72);
      bxg.addColorStop(0, '#B08A5A'); bxg.addColorStop(1, '#7E6038');
      c.fillStyle = bxg; c.fillRect(w * 0.22, h * 0.2, w * 0.44, h * 0.48);
      c.fillStyle = 'rgba(236,214,168,.55)'; c.fillRect(w * 0.22, h * 0.2, w * 0.44, 1.4);
      c.fillStyle = 'rgba(214,196,158,.7)'; c.fillRect(w * 0.41, h * 0.2, w * 0.06, h * 0.48);
      c.strokeStyle = 'rgba(40,28,14,.55)'; c.lineWidth = 0.8; c.strokeRect(w * 0.22, h * 0.2, w * 0.44, h * 0.48);
    }
    c.restore();

    /* 西侧面：钢板侧 */
    c.save(); B.side();
    var sg4 = c.createLinearGradient(0, 0, 0, Ht);
    sg4.addColorStop(0, '#344354'); sg4.addColorStop(0.5, '#25313F'); sg4.addColorStop(1, '#131B24');
    c.fillStyle = sg4; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(206,228,248,.20)'; c.fillRect(0, 0, h, 1.3);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, Ht * 0.5, h, 0.8);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, Ht - 2.2, h, 2.2);
    c.fillStyle = 'rgba(206,228,248,.10)'; c.fillRect(0, 0, 1.4, Ht);
    c.restore();

  }else if(t === 'shelf'){
    /* ===== 书架：南立面两层书格 + 书脊 + 侧板/顶板 ===== */
    c.save(); B.front();
    var fg4 = c.createLinearGradient(0, 0, 0, Ht);
    fg4.addColorStop(0, '#5A4430'); fg4.addColorStop(0.5, '#473524'); fg4.addColorStop(1, '#261C12');
    c.fillStyle = fg4; c.fillRect(0, 0, w, Ht);
    /* 侧立板 */
    c.fillStyle = '#5E4832'; c.fillRect(0, 0, 3, Ht); c.fillRect(w - 3, 0, 3, Ht);
    c.fillStyle = 'rgba(255,232,196,.32)'; c.fillRect(0, 0, 1.1, Ht); c.fillRect(w - 3, 0, 1.1, Ht);
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(3, 0, 1, Ht); c.fillRect(w - 4, 0, 1, Ht);
    /* 两层书格（v213：书格高度按 Ht 摊开，柜子加高后两层格才不挤在顶上） */
    var st0 = 3.2, st1 = Ht - 3.6, smid = (st0 + st1) / 2;
    var comp = [[st0, smid - 1.1], [smid + 1.1, st1]];
    var pal = ['#7A3B34', '#3E5A74', '#6B5B34', '#445C46', '#5B4A6B', '#8A6A3A', '#2F6F74', '#8E4A48', '#B09050', '#354A66'];
    for(var ci = 0; ci < 2; ci++){
      var cy0 = comp[ci][0], cy1 = comp[ci][1], ch2 = cy1 - cy0;
      /* 格内背板（暗） */
      c.fillStyle = '#140E09'; c.fillRect(3.4, cy0, w - 6.8, ch2);
      var bgi = c.createLinearGradient(0, cy0, 0, cy1);
      bgi.addColorStop(0, 'rgba(0,0,0,.55)'); bgi.addColorStop(0.4, 'rgba(0,0,0,0)'); bgi.addColorStop(1, 'rgba(0,0,0,.35)');
      c.fillStyle = bgi; c.fillRect(3.4, cy0, w - 6.8, ch2);
      /* 书脊 */
      var bx = 5;
      while(bx < w - 6){
        var bw = 2.2 + hash2(Math.round(bx * 3) + seed, ci, 81) * 2.6;
        var bh2 = ch2 * (0.62 + hash2(Math.round(bx * 5) + seed, ci, 82) * 0.34);
        var col = pal[Math.floor(hash2(Math.round(bx * 7) + seed, ci, 83) * pal.length) % pal.length];
        var lean = hash2(Math.round(bx * 11), seed + ci, 84) > 0.86;
        c.save();
        if(lean){ c.translate(bx + bw / 2, cy1); c.rotate(0.12); c.translate(-(bx + bw / 2), -cy1); }
        c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(bx + 0.8, cy1 - bh2, bw, bh2 - 0.8);
        c.fillStyle = col; c.fillRect(bx, cy1 - bh2 - 0.6, bw - 0.4, bh2);
        c.fillStyle = 'rgba(255,238,206,.26)'; c.fillRect(bx, cy1 - bh2 - 0.6, 0.7, bh2);
        c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(bx + bw - 1.2, cy1 - bh2 - 0.6, 0.8, bh2);
        /* 书脊上的烫金线/标签 */
        c.fillStyle = 'rgba(240,214,150,.6)';
        if(bh2 > ch2 * 0.72){ c.fillRect(bx + 0.5, cy1 - bh2 + 2, bw - 1.6, 0.7); c.fillRect(bx + 0.5, cy1 - 3.4, bw - 1.6, 0.7); }
        c.restore();
        bx += bw + 0.5 + (hash2(Math.round(bx), ci, 85) > 0.85 ? 1.6 : 0);
      }
      /* 层板上沿的受光 + 底沿阴影 */
      c.fillStyle = 'rgba(255,232,196,.26)'; c.fillRect(3.4, cy0, w - 6.8, 0.9);
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(3.4, cy1 - 0.8, w - 6.8, 1.2);
    }
    /* 中间层板 + 底座 */
    c.fillStyle = '#6E543A'; c.fillRect(2.4, smid - 1.1, w - 4.8, 2.2);
    c.fillStyle = 'rgba(255,232,196,.34)'; c.fillRect(2.4, smid - 1.1, w - 4.8, 0.8);
    c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(2.4, smid + 0.4, w - 4.8, 0.6);
    c.fillStyle = '#3E2E1E'; c.fillRect(2.4, st1, w - 4.8, Ht - st1);
    c.fillStyle = 'rgba(255,232,196,.18)'; c.fillRect(2.4, st1, w - 4.8, 0.9);
    /* 顶沿 */
    c.fillStyle = 'rgba(255,232,196,.30)'; c.fillRect(0, 0, w, 1.4);
    c.restore();

    /* 顶面：顶板木纹 + 书 + 灰 */
    c.save(); B.top();
    var tg4 = c.createLinearGradient(0, 0, 0, h);
    tg4.addColorStop(0, '#3A2C1E'); tg4.addColorStop(0.5, '#523F2C'); tg4.addColorStop(1, '#6A5238');
    c.fillStyle = tg4; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(18,12,6,.3)'; c.lineWidth = 0.7;
    for(var gs = 0; gs < 8; gs++){ var gy = 3 + gs * (h - 6) / 7; c.beginPath(); c.moveTo(2, gy); c.quadraticCurveTo(w * 0.5, gy + (hash2(gs + seed, gs, 86) - 0.5) * 4, w - 2, gy + 0.6); c.stroke(); }
    c.fillStyle = 'rgba(255,236,200,.34)'; c.fillRect(0, h - 2.2, w, 2.2);
    c.fillStyle = 'rgba(255,236,200,.16)'; c.fillRect(0, 0, 2, h);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(w - 2, 0, 2, h);
    if(seed % 2 === 0){
      /* 顶板上摞着两本书 + 纸卷 */
      var lx = w * 0.16, ly = h * 0.28;
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(lx + 1, ly + 2, 26, 17);
      c.fillStyle = '#3E5A74'; c.fillRect(lx, ly, 24, 15);
      c.fillStyle = '#E4DCC6'; c.fillRect(lx, ly + 12.4, 24, 2.6);
      c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(lx, ly, 24, 1.2);
      c.fillStyle = '#7A3B34'; c.fillRect(lx + 4, ly + 2.5, 18, 10.5);
      c.fillStyle = '#E4DCC6'; c.fillRect(lx + 4, ly + 11, 18, 1.6);
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(lx + 4, ly + 2.5, 18, 0.9);
    }
    c.restore();

    /* 西侧面：侧板 */
    c.save(); B.side();
    var sg5 = c.createLinearGradient(0, 0, 0, Ht);
    sg5.addColorStop(0, '#3C2E1E'); sg5.addColorStop(0.5, '#2E2216'); sg5.addColorStop(1, '#170F09');
    c.fillStyle = sg5; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(255,232,196,.24)'; c.fillRect(0, 0, h, 1.2);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, smid - 1.1, h, 2.2); c.fillRect(0, st1, h, 1.6);
    c.fillStyle = 'rgba(255,232,196,.10)'; c.fillRect(0, 0, 1.2, Ht);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, Ht - 2, h, 2);
    c.restore();

  }else if(t === 'counter'){
    /* ===== 讲台/柜台：顶面台板 + 竖纹前板 + 台脚 ===== */
    c.save(); B.top();
    var tg5 = c.createLinearGradient(0, 0, 0, h);
    tg5.addColorStop(0, '#3E3A2C'); tg5.addColorStop(0.5, '#565240'); tg5.addColorStop(1, '#67624C');
    c.fillStyle = tg5; c.fillRect(0, 0, w, h);
    /* 台面细密颗粒 + 一道高光 */
    for(var sp5 = 0; sp5 < 26; sp5++){
      c.fillStyle = sp5 % 2 ? 'rgba(230,226,200,.10)' : 'rgba(0,0,0,.16)';
      c.fillRect(2 + hash2(seed + sp5, sp5, 87) * (w - 4), 2 + hash2(sp5, seed, 88) * (h - 4), 1.4, 1);
    }
    var ctg = c.createLinearGradient(w * 0.1, 0, w * 0.9, h);
    ctg.addColorStop(0, 'rgba(255,246,220,0)'); ctg.addColorStop(0.4, 'rgba(255,246,220,.14)'); ctg.addColorStop(1, 'rgba(255,246,220,0)');
    c.fillStyle = ctg; c.fillRect(2, 2, w - 4, h * 0.5);
    c.fillStyle = 'rgba(255,244,214,.32)'; c.fillRect(0, 0, w, 1.8);
    c.fillStyle = 'rgba(255,244,214,.34)'; c.fillRect(0, h - 2.4, w, 2.0);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(w - 2.2, 0, 2.2, h);
    /* 台面物件：纸堆/表格 + 蓝圆杯/印泥 + 文件夹 + 笔 */
    var px0 = w * 0.10, py0 = h * 0.18;
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(px0 + 1.4, py0 + 2, w * 0.24, h * 0.52);
    c.fillStyle = '#E4E0CC'; c.fillRect(px0, py0, w * 0.23, h * 0.48);
    c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(px0, py0, w * 0.23, 1.4);
    c.strokeStyle = 'rgba(70,76,88,.5)'; c.lineWidth = 0.65;
    for(var l5 = 1; l5 <= 3; l5++){ c.beginPath(); c.moveTo(px0 + 3, py0 + l5 * h * 0.11); c.lineTo(px0 + w * 0.21, py0 + l5 * h * 0.11); c.stroke(); }
    c.fillStyle = 'rgba(190,52,42,.85)'; c.fillRect(px0 + w * 0.13, py0 + h * 0.30, w * 0.07, h * 0.10);
    /* 蓝色圆杯/印泥 */
    var cr5 = Math.min(7, h * 0.24);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.arc(w * 0.62 + 1, h * 0.48 + 1.6, cr5, 0, 6.3); c.fill();
    var cg = c.createRadialGradient(w * 0.60, h * 0.44, 1, w * 0.62, h * 0.48, cr5);
    cg.addColorStop(0, '#5E86A8'); cg.addColorStop(0.7, '#345A7C'); cg.addColorStop(1, '#1E3A54');
    c.fillStyle = cg; c.beginPath(); c.arc(w * 0.62, h * 0.48, cr5 * 0.94, 0, 6.3); c.fill();
    c.fillStyle = 'rgba(210,232,250,.5)'; c.beginPath(); c.ellipse(w * 0.60, h * 0.44, cr5 * 0.38, cr5 * 0.2, 0.5, 0, 6.3); c.fill();
    /* 文件夹 */
    var fx0 = w * 0.76, fy0 = h * 0.16;
    c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(fx0 + 1.2, fy0 + 1.6, w * 0.16, h * 0.5);
    c.fillStyle = '#B99A54'; c.fillRect(fx0, fy0, w * 0.15, h * 0.46);
    c.fillStyle = '#D4B876'; c.fillRect(fx0, fy0, w * 0.15, 1.4);
    c.fillStyle = 'rgba(240,238,226,.9)'; c.fillRect(fx0 + 2, fy0 + 4, w * 0.11, h * 0.3);
    c.strokeStyle = 'rgba(80,84,92,.4)'; c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(fx0 + 4, fy0 + 9); c.lineTo(fx0 + w * 0.11, fy0 + 9); c.moveTo(fx0 + 4, fy0 + 13); c.lineTo(fx0 + w * 0.10, fy0 + 13); c.stroke();
    /* 笔 */
    c.save(); c.translate(w * 0.38, h * 0.76); c.rotate(-0.2);
    c.fillStyle = 'rgba(10,8,6,.3)'; c.fillRect(0.8, 1.4, w * 0.2, 2.6);
    c.fillStyle = '#D6D0C0'; c.fillRect(0, 0, w * 0.2, 2.2);
    c.fillStyle = '#22262C'; c.fillRect(w * 0.16, 0, w * 0.04, 2.2);
    c.restore();
    c.restore();

    /* 南立面：竖纹护板 + 装饰线 + 内退踢脚 */
    c.save(); B.front();
    var fg5 = c.createLinearGradient(0, 0, 0, Ht);
    fg5.addColorStop(0, '#5A4E3C'); fg5.addColorStop(0.25, '#42382A'); fg5.addColorStop(1, '#1E1810');
    c.fillStyle = fg5; c.fillRect(0, 0, w, Ht);
    c.fillStyle = 'rgba(255,240,208,.38)'; c.fillRect(0, 0, w, 1.8);
    /* 竖板缝 */
    var nseg = Math.max(2, Math.round(w / 40));
    for(var q2 = 1; q2 < nseg; q2++){
      var qx = w * q2 / nseg;
      c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(qx - 0.5, 2, 1.2, Ht - 6);
      c.fillStyle = 'rgba(255,236,196,.10)'; c.fillRect(qx + 0.7, 2, 0.8, Ht - 6);
    }
    /* 上部压线 */
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, 5.4, w, 0.9);
    c.fillStyle = 'rgba(255,236,196,.12)'; c.fillRect(0, 6.3, w, 0.7);
    /* 内退踢脚 */
    c.fillStyle = '#120D09'; c.fillRect(0, Ht - 5.4, w, 5.4);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(1.6, Ht - 2, w - 3.2, 2);
    /* 中间一条装饰金属条 */
    c.fillStyle = 'rgba(196,176,130,.35)'; c.fillRect(w * 0.06, Ht * 0.42, w * 0.88, 1.1);
    c.restore();

    /* 西侧面：侧板 */
    c.save(); B.side();
    var sg6 = c.createLinearGradient(0, 0, 0, Ht);
    sg6.addColorStop(0, '#443A2A'); sg6.addColorStop(0.5, '#342C20'); sg6.addColorStop(1, '#18130D');
    c.fillStyle = sg6; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(255,240,208,.22)'; c.fillRect(0, 0, h, 1.2);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(h * 0.3, 2, 0.9, Ht - 4); c.fillRect(h * 0.62, 2, 0.9, Ht - 4);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, Ht - 5.4, h, 5.4);
    c.fillStyle = 'rgba(255,240,208,.12)'; c.fillRect(0, 0, 1.2, Ht);
    c.restore();

  }else if(t === 'bench'){
    /* ===== 长椅：三条木条座面 + 裙板 + 椅腿 ===== */
    c.save(); B.top();
    c.fillStyle = '#15100A'; c.fillRect(0, 0, w, h);
    /* v213：三条木条按深度 h 均分（原来写死 40 深：1.4/13.6/14.8/27/28.2/39.2） */
    var slats = [], slA = 1.2, slB = h - 1.2, slS = (slB - slA) / 3;
    for(var sk2 = 0; sk2 < 3; sk2++) slats.push([slA + sk2 * slS + 0.4, slA + (sk2 + 1) * slS - 0.8]);
    for(var si2 = 0; si2 < 3; si2++){
      var v0 = slats[si2][0], v1 = Math.min(h, slats[si2][1]);
      var bg6 = c.createLinearGradient(0, v0, 0, v1);
      bg6.addColorStop(0, '#6A5642'); bg6.addColorStop(0.5, '#584736'); bg6.addColorStop(1, '#3C3023');
      c.fillStyle = bg6; c.fillRect(0, v0, w, v1 - v0);
      /* 木纹 */
      c.strokeStyle = 'rgba(26,16,8,.28)'; c.lineWidth = 0.7;
      for(var gl2 = 0; gl2 < 3; gl2++){
        var gy2 = v0 + 2 + gl2 * (v1 - v0 - 4) / 2.6;
        c.beginPath(); c.moveTo(2, gy2);
        c.quadraticCurveTo(w * 0.5, gy2 + (hash2(seed + si2, gl2, 89) - 0.5) * 3, w - 2, gy2 + 0.5);
        c.stroke();
      }
      c.fillStyle = 'rgba(255,232,190,.30)'; c.fillRect(0, v1 - 1.4, w, 1.4);
      c.fillStyle = 'rgba(255,232,190,.16)'; c.fillRect(0, v0, 2, v1 - v0);
      /* 座面磨白（坐得最多的地方） */
      var wg = c.createRadialGradient(w * 0.5, (v0 + v1) / 2, 2, w * 0.5, (v0 + v1) / 2, w * 0.42);
      wg.addColorStop(0, 'rgba(255,230,190,.10)'); wg.addColorStop(1, 'rgba(255,230,190,0)');
      c.fillStyle = wg; c.fillRect(0, v0, w, v1 - v0);
    }
    c.restore();

    c.save(); B.front();
    var fg6 = c.createLinearGradient(0, 0, 0, Ht);
    fg6.addColorStop(0, '#5A4734'); fg6.addColorStop(0.4, '#423323'); fg6.addColorStop(1, '#1C150E');
    c.fillStyle = fg6; c.fillRect(0, 0, w, Ht);
    c.fillStyle = 'rgba(255,236,200,.34)'; c.fillRect(0, 0, w, 1.4);
    /* 两条腿 + 中间横撑 */
    c.fillStyle = '#17110B'; c.fillRect(3.4, 3.4, 6.4, Ht - 3.4); c.fillRect(w - 9.8, 3.4, 6.4, Ht - 3.4);
    c.fillStyle = 'rgba(255,232,190,.14)'; c.fillRect(3.4, 3.4, 1.2, Ht - 3.4); c.fillRect(w - 9.8, 3.4, 1.2, Ht - 3.4);
    c.fillStyle = '#2E2419'; c.fillRect(9, 7, w - 18, 2.4);
    c.fillStyle = 'rgba(255,232,190,.12)'; c.fillRect(9, 7, w - 18, 0.8);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(3.4, Ht - 1.4, 6.4, 1.4); c.fillRect(w - 9.8, Ht - 1.4, 6.4, 1.4);
    c.restore();

    c.save(); B.side();
    var sg7 = c.createLinearGradient(0, 0, 0, Ht);
    sg7.addColorStop(0, '#3E3022'); sg7.addColorStop(0.5, '#2E2318'); sg7.addColorStop(1, '#150F0A');
    c.fillStyle = sg7; c.fillRect(0, 0, h, Ht);
    /* 木条端头：三条 */
    for(var se = 0; se < 3; se++){
      var sv0 = slats[se][0], sv1 = Math.min(h, slats[se][1]);
      c.fillStyle = '#5E4B38'; c.fillRect(sv0, 0, sv1 - sv0, 2.6);
      c.fillStyle = 'rgba(255,232,190,.3)'; c.fillRect(sv0, 0, sv1 - sv0, 0.8);
      c.fillStyle = '#1A130D'; c.fillRect(sv0, 2.6, sv1 - sv0, 1.4);
    }
    c.fillStyle = '#3A2C1E'; c.fillRect(h * 0.12, 4, 7, Ht - 4);
    c.fillStyle = 'rgba(255,232,190,.14)'; c.fillRect(h * 0.12, 4, 1.2, Ht - 4);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(h * 0.12, Ht - 1.4, 7, 1.4);
    c.restore();

  }else if(t === 'plant'){
    /* ===== 盆栽：陶盆（立面 + 侧面）+ 顶面茂密叶子 ===== */
    c.save(); B.front();
    var pg3 = c.createLinearGradient(10, 0, 30, 0);
    pg3.addColorStop(0, '#8E6A52'); pg3.addColorStop(0.35, '#A47E62'); pg3.addColorStop(0.7, '#6A4A38'); pg3.addColorStop(1, '#34231A');
    c.fillStyle = pg3;
    c.beginPath(); c.moveTo(9.6, 0); c.lineTo(30.4, 0); c.lineTo(27, Ht); c.lineTo(13, Ht); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(20,12,8,.65)'; c.lineWidth = 0.9; c.stroke();
    /* 盆沿 */
    c.fillStyle = '#B08A6E'; c.fillRect(8.8, 0, 22.4, 3.2);
    c.fillStyle = 'rgba(255,236,214,.4)'; c.fillRect(9.6, 0.4, 20.8, 1.1);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(8.8, 3.2, 22.4, 0.9);
    /* 盆身竖纹 + 高光 */
    c.fillStyle = 'rgba(255,230,206,.16)'; c.fillRect(14, 4.4, 2.2, Ht - 6);
    c.strokeStyle = 'rgba(30,18,10,.3)'; c.lineWidth = 0.6;
    for(var ps = 0; ps < 4; ps++){ c.beginPath(); c.moveTo(12 + ps * 4.6, 4.4); c.lineTo(13.4 + ps * 4.2, Ht); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(12, Ht - 2.2, 16, 2.2);
    c.restore();

    c.save(); B.side();
    var psg = c.createLinearGradient(0, 0, 0, Ht);
    psg.addColorStop(0, '#573A2A'); psg.addColorStop(0.6, '#3E281C'); psg.addColorStop(1, '#1C110B');
    c.fillStyle = psg;
    c.beginPath(); c.moveTo(9.6, 0); c.lineTo(30.4, 0); c.lineTo(27, Ht); c.lineTo(13, Ht); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(12,7,4,.6)'; c.lineWidth = 0.9; c.stroke();
    c.fillStyle = 'rgba(255,226,200,.14)'; c.fillRect(0, 0, h, 1.2);
    c.restore();

    c.save(); B.top();
    /* 盆口土面 */
    c.fillStyle = '#130D09'; c.beginPath(); c.ellipse(20, 20, 10.4, 10.4, 0, 0, 6.3); c.fill();
    c.fillStyle = '#3E2C1E'; c.beginPath(); c.ellipse(20, 20, 9.4, 9.4, 0, 0, 6.3); c.fill();
    /* 叶子：两层，从中心放射，每片两半明暗 + 叶脉 */
    var leafCol = [['#5E9C6A', '#2E5E3E'], ['#4C8658', '#244C32'], ['#6EAA74', '#346646'], ['#3E744C', '#1E3E28']];
    for(var ly = 0; ly < 13; ly++){
      var ang = ly / 13 * 6.2832 + 0.35;
      var len = 12.5 + hash2(ly, seed, 91) * 5.5;
      var lx2 = 20 + Math.cos(ang) * len * 0.82, ly2 = 20 + Math.sin(ang) * len * 0.82;
      var colP = leafCol[ly % 4];
      var px2 = Math.cos(ang + 1.5708) * 3.6, py2 = Math.sin(ang + 1.5708) * 3.6;
      /* 后半叶（暗） */
      c.fillStyle = colP[1];
      c.beginPath(); c.moveTo(20, 20); c.quadraticCurveTo((20 + lx2) / 2 - px2 * 0.6, (20 + ly2) / 2 - py2 * 0.6, lx2, ly2);
      c.quadraticCurveTo((20 + lx2) / 2 - px2 * 0.15, (20 + ly2) / 2 - py2 * 0.15, 20, 20); c.fill();
      /* 前半叶（亮） */
      c.fillStyle = colP[0];
      c.beginPath(); c.moveTo(20, 20); c.quadraticCurveTo((20 + lx2) / 2 + px2 * 0.62, (20 + ly2) / 2 + py2 * 0.62, lx2, ly2);
      c.quadraticCurveTo((20 + lx2) / 2 + px2 * 0.15, (20 + ly2) / 2 + py2 * 0.15, 20, 20); c.fill();
      /* 叶脉 */
      c.strokeStyle = 'rgba(220,244,214,.32)'; c.lineWidth = 0.6;
      c.beginPath(); c.moveTo(20, 20); c.lineTo(lx2, ly2); c.stroke();
      c.strokeStyle = 'rgba(8,20,12,.55)'; c.lineWidth = 0.6;
      c.beginPath(); c.quadraticCurveTo((20 + lx2) / 2 + px2 * 0.6, (20 + ly2) / 2 + py2 * 0.6, lx2, ly2); c.stroke();
    }
    /* 中心新芽 */
    c.fillStyle = '#8CC08C'; c.beginPath(); c.ellipse(20, 20, 2.6, 2.0, 0.4, 0, 6.3); c.fill();
    c.fillStyle = 'rgba(230,250,220,.45)'; c.beginPath(); c.ellipse(19.4, 19.4, 1.1, 0.7, 0.4, 0, 6.3); c.fill();
    c.restore();

  }else if(t === 'printer'){
    /* ===== 存档点打印机（v224：从占满一格的长条柜缩成办公一体机的正常比例 28×24×30） =====
       三段：顶面（深色扫描盖板 + 出纸托盘 + 右前控制面板）/ 南立面（吐纸口 + 纸盒抽屉）/ 西侧（散热格栅） */
    c.save(); B.top();
    var pg4 = c.createLinearGradient(0, 0, 0, h);
    pg4.addColorStop(0, '#C4CAC4'); pg4.addColorStop(0.55, '#D4D9D2'); pg4.addColorStop(1, '#E5E8E1');
    c.fillStyle = pg4; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,250,.42)'; c.fillRect(0, 0, w, 1.1);
    c.fillStyle = 'rgba(30,38,42,.34)'; c.fillRect(0, h - 1.1, w, 1.1);
    /* 扫描台盖板：深色玻璃面板 + 斜向反光 */
    var lidY = 2.0, lidH = h * 0.40;
    var lg = c.createLinearGradient(0, lidY, 0, lidY + lidH);
    lg.addColorStop(0, '#2C373F'); lg.addColorStop(0.55, '#3B4953'); lg.addColorStop(1, '#253038');
    c.fillStyle = lg; roundRectPath(c, 2.6, lidY, w - 5.2, lidH, 1.4); c.fill();
    c.save(); roundRectPath(c, 2.6, lidY, w - 5.2, lidH, 1.4); c.clip();
    c.strokeStyle = 'rgba(210,228,238,.17)'; c.lineWidth = 2.0;
    c.beginPath(); c.moveTo(1, lidY + lidH * 0.22); c.lineTo(w * 0.60, lidY - 1); c.stroke();
    c.strokeStyle = 'rgba(210,228,238,.08)'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(w * 0.36, lidY + lidH + 1); c.lineTo(w + 1, lidY + lidH * 0.40); c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(14,20,24,.55)'; c.lineWidth = 0.7;
    roundRectPath(c, 2.6, lidY, w - 5.2, lidH, 1.4); c.stroke();
    /* 出纸托盘：盖板前一条黑色凹槽 + 落在槽里的纸 */
    var trY = lidY + lidH + 1.5, trB = h - 5.6, trH = trB - trY;
    c.fillStyle = 'rgba(10,14,18,.88)'; roundRectPath(c, 2.6, trY, w - 5.2, trH, 1.0); c.fill();
    c.fillStyle = '#F1F1E6'; c.fillRect(4.4, trY + 1.1, w - 8.8, trH - 1.9);
    c.fillStyle = 'rgba(120,126,130,.55)';
    c.fillRect(6.2, trY + 2.2, w - 12.4, 0.5); c.fillRect(6.2, trY + 3.3, w - 14.6, 0.5);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(4.4, trY + 1.1, w - 8.8, 0.55);
    /* 控制面板条（右前角）：绿色小屏 + 指示灯 + 条码窗 */
    c.fillStyle = '#17222B'; roundRectPath(c, w * 0.49, h - 5.1, w * 0.47, 4.0, 0.8); c.fill();
    c.fillStyle = '#2FA968'; c.fillRect(w * 0.525, h - 4.2, w * 0.17, 2.1);
    c.fillStyle = 'rgba(150,244,190,.6)'; c.fillRect(w * 0.525, h - 4.2, w * 0.17, 0.6);
    c.fillStyle = '#E6B45A'; c.fillRect(w * 0.735, h - 4.0, 1.4, 1.4);
    c.fillStyle = '#5A8CB0'; c.fillRect(w * 0.795, h - 4.0, 1.4, 1.4);
    c.fillStyle = 'rgba(210,224,234,.42)'; c.fillRect(w * 0.85, h - 3.7, w * 0.08, 0.8);
    c.fillStyle = 'rgba(0,0,0,.26)'; c.fillRect(w - 1.4, 0, 1.4, h);
    c.restore();

    c.save(); B.front();
    var pf = c.createLinearGradient(0, 0, 0, Ht);
    pf.addColorStop(0, '#D4D8D1'); pf.addColorStop(0.28, '#AEB4AF'); pf.addColorStop(1, '#3E4448');
    c.fillStyle = pf; c.fillRect(0, 0, w, Ht);
    c.fillStyle = 'rgba(255,255,250,.55)'; c.fillRect(0, 0, w, 1.2);
    /* 扫描台上盖的前沿台阶 */
    c.fillStyle = 'rgba(40,48,52,.30)'; c.fillRect(0, 1.2, w, 2.4);
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 3.6, w, 0.7);
    /* 出纸口：黑口 + 吐出来垂下的纸 */
    c.fillStyle = 'rgba(8,12,16,.92)'; roundRectPath(c, 3.2, 5.2, w - 6.4, 6.8, 0.9); c.fill();
    var ppf = c.createLinearGradient(0, 5.4, 0, 12.6);
    ppf.addColorStop(0, '#FFFFFF'); ppf.addColorStop(0.7, '#EDEDE1'); ppf.addColorStop(1, '#C7C8BC');
    c.fillStyle = ppf; c.fillRect(4.8, 5.4, w - 9.6, 7.4);
    c.fillStyle = 'rgba(130,136,140,.6)';
    c.fillRect(6.6, 7.3, w - 13.2, 0.5); c.fillRect(6.6, 8.7, w - 15.6, 0.5); c.fillRect(6.6, 10.1, w - 17.6, 0.5);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(4.8, 12.6, w - 9.6, 0.9);
    /* 机身接缝 */
    c.fillStyle = 'rgba(20,26,30,.35)'; c.fillRect(0, 14.4, w, 0.8);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, 15.2, w, 0.6);
    /* 纸盒抽屉 */
    c.fillStyle = 'rgba(16,22,26,.84)'; roundRectPath(c, 2.6, 16.8, w - 5.2, Ht - 19.8, 1.4); c.fill();
    c.strokeStyle = 'rgba(214,222,216,.28)'; c.lineWidth = 0.7;
    roundRectPath(c, 2.6, 16.8, w - 5.2, Ht - 19.8, 1.4); c.stroke();
    c.fillStyle = 'rgba(230,236,230,.30)'; c.fillRect(3.6, 17.6, w - 7.2, 1.0);
    /* 抽屉拉手槽 */
    c.fillStyle = 'rgba(6,10,12,.78)'; roundRectPath(c, w * 0.30, 21.6, w * 0.40, 3.0, 1.5); c.fill();
    c.fillStyle = 'rgba(220,228,222,.32)'; c.fillRect(w * 0.32, 22.0, w * 0.36, 0.7);
    /* 纸盒尺寸小窗 */
    c.fillStyle = 'rgba(214,222,216,.20)'; c.fillRect(4.8, 24.8, 5.6, 2.2);
    c.fillStyle = 'rgba(16,22,26,.72)'; c.fillRect(5.2, 25.2, 4.8, 0.5); c.fillRect(5.2, 26.2, 3.4, 0.5);
    /* 底部脚垫 */
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(0, Ht - 2.6, w, 2.6);
    c.fillStyle = '#1A1E22'; c.fillRect(2, Ht - 2.6, 5.4, 2.6); c.fillRect(w - 7.4, Ht - 2.6, 5.4, 2.6);
    c.restore();

    c.save(); B.side();
    var psg2 = c.createLinearGradient(0, 0, 0, Ht);
    psg2.addColorStop(0, '#A8AFA9'); psg2.addColorStop(0.5, '#868D8A'); psg2.addColorStop(1, '#343A3E');
    c.fillStyle = psg2; c.fillRect(0, 0, h, Ht);
    c.fillStyle = 'rgba(255,255,250,.34)'; c.fillRect(0, 0, h, 1.2);
    /* 盖板侧缝 */
    c.fillStyle = 'rgba(20,26,30,.4)'; c.fillRect(0, 13.4, h, 0.8);
    /* 散热格栅（下半机身） */
    c.fillStyle = 'rgba(14,20,24,.75)';
    for(var vs = 0; vs < 5; vs++) c.fillRect(4.4, 15.6 + vs * 2.4, h - 8.8, 1.2);
    c.fillStyle = 'rgba(255,255,250,.14)';
    for(var vs2 = 0; vs2 < 5; vs2++) c.fillRect(4.4, 16.8 + vs2 * 2.4, h - 8.8, 0.5);
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, Ht - 2.4, h, 2.4);
    c.restore();
  }
}

function drawProp(ctx, e){
  var sp = e.sp;
  /* 椅子落地影（地面斜椭圆） */
  drawShadow(ctx, projX(e.x, e.y) - cam.x + 1, e.y - cam.y + 3, sp.w * 0.62, 4.6, 0.42);
  drawBoxSprite(ctx, sp, e.x - sp.w / 2, e.y - sp.h / 2);
}

/* 家具：地面投影 + 斜立体精灵（精灵自身带顶面/立面，不再整体上抬） */
function drawFurn(ctx, e){
  var f = e.f, sp = e.sp;
  var x = f.x * TILE + (sp.ox || 0), y = f.y * TILE + (sp.oy || 0);
  var w = sp.w, d = sp.h;
  /* 落在地面上的贴地阴影：贴着家具脚底往右下压一层 */
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.34)';
  var pts = [
    [projX(x + 3, y + d - 3) - cam.x, y + d - cam.y],
    [projX(x + w + 2, y + d - 3) - cam.x, y + d - cam.y],
    [projX(x + w + 8, y + d + 5) - cam.x, y + d + 5 - cam.y],
    [projX(x + 4, y + d + 5) - cam.x, y + d + 5 - cam.y]
  ];
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for(var i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  drawBoxSprite(ctx, sp, x, y);
}

/* 走廊应急灯：地面暖光（地面平面坐标，在世界剪切矩阵里画） + 灯体（屏幕坐标，画在实体之上） */
function drawLampGlow(ctx){
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var x = (L.x + 0.5) * TILE, y = (L.y + 0.5) * TILE;
    var sx = projX(x, y) - cam.x, sy = y - cam.y;
    if(sx < -240 || sy < -240 || sx > vw + 240 || sy > vh + 240) continue;
    var dimK = 0.30 + 0.85 * (G.powerK == null ? 1 : G.powerK);
    var flick = (0.85 + Math.sin(G.elapsed * (1.6 + i * 0.5) + i) * 0.12) * dimK;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 4, x, y, 132);
    g.addColorStop(0, 'rgba(255,214,150,' + (0.16 * flick) + ')');
    g.addColorStop(0.45, 'rgba(255,200,130,' + (0.07 * flick) + ')');
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y + 6, 132, 100, 0, 0, 6.3); ctx.fill();
    /* 灯正下方地面上的反光 */
    var streak = ctx.createLinearGradient(x, y, x, y + 46);
    streak.addColorStop(0, 'rgba(255,222,168,' + (0.30 * flick) + ')');
    streak.addColorStop(0.55, 'rgba(255,206,140,' + (0.13 * flick) + ')');
    streak.addColorStop(1, 'rgba(255,196,120,0)');
    ctx.fillStyle = streak;
    ctx.beginPath(); ctx.ellipse(x, y + 22, 30, 24, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}

function drawLampHood(ctx){
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var x = (L.x + 0.5) * TILE, y = (L.y + 0.5) * TILE;
    var sx = projX(x, y) - cam.x, sy = y - cam.y;
    if(sx < -80 || sy < -120 || sx > vw + 80 || sy > vh + 120) continue;
    var dimK = 0.30 + 0.85 * (G.powerK == null ? 1 : G.powerK);
    var flick = (0.85 + Math.sin(G.elapsed * (1.6 + i * 0.5) + i) * 0.12) * dimK;
    var flickL = Math.max(0.35, Math.min(1, 0.55 + 0.45 * flick));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    /* 吊线 + 金属伞罩 + 灯口 */
    ctx.strokeStyle = 'rgba(120,132,144,.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(sx, sy - 40); ctx.lineTo(sx, sy - 26); ctx.stroke();
    var hood = 10.5, hoodH = 8.2, hy = sy - 12;
    var hg2 = ctx.createLinearGradient(sx, hy - hoodH, sx, hy);
    hg2.addColorStop(0, '#2B333C'); hg2.addColorStop(0.42, '#48545F'); hg2.addColorStop(1, '#79868F');
    ctx.beginPath();
    ctx.moveTo(sx - hood, hy - 1.5); ctx.lineTo(sx + hood, hy - 1.5);
    ctx.lineTo(sx + hood * 0.24, hy - hoodH - 1.5); ctx.lineTo(sx - hood * 0.24, hy - hoodH - 1.5);
    ctx.closePath(); ctx.fillStyle = hg2; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(sx, hy - 1.2, hood * 0.92, 2.2, 0, 0, 6.3);
    ctx.fillStyle = 'rgba(255,246,224,' + (0.5 * flickL).toFixed(3) + ')'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx, hy - 1.0, hood * 0.5, 1.4, 0, 0, 6.3);
    ctx.fillStyle = 'rgba(255,255,248,' + (0.8 * flickL).toFixed(3) + ')'; ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    var core = ctx.createRadialGradient(sx, hy - 2, 1, sx, hy - 2, 22);
    core.addColorStop(0, 'rgba(255,246,222,' + (0.34 * flick) + ')');
    core.addColorStop(0.35, 'rgba(255,222,170,' + (0.15 * flick) + ')');
    core.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(sx, hy - 2, 22, 14, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}

/* 地面动态：水渍反光（地面平面坐标） */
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

  AI.x = (HUNTER_START.x + 0.5) * TILE; AI.y = (HUNTER_START.y + 0.5) * TILE;
  AI.face = Math.PI; AI.state = 'patrol'; AI.path = []; AI.target = null;
  AI.think = 0; AI.sight = 0; AI.lastSeen = null; AI.lostT = 0; AI.waitT = 0;
  AI.patrolI = 0; AI.hearT = 0; AI.floor = 0; AI.followT = 0;
  P.x = (START.x + 0.5) * TILE; P.y = (START.y + 0.5) * TILE;

  ITEM_STATE = [];
  STASH_STATE = [{}, {}, {}, {}];
  spares = 0;
  loadItems(G.floor);
  loadStashes(G.floor);
  items.forEach(function(it, i){ it.taken = false; it.ph = (i * 1.7) % 6.3; if(it.rest) it.restT = it.rest; });
  puffs = []; figure = null; P.dash = null; DASH_TRAIL.length = 0; if(P.dirHist) P.dirHist.length = 0;
  if(typeof AIM !== 'undefined'){ AIM.on = false; SHOTS = []; CHALK_REST = []; MOUSE.t = -999; MOUSE.on = false; }   /* v196：新开一局清掉上一次的瞄准/飞行/鼠标时间戳 */

  G.elapsed = 0; G.hasCard = false; G.hasKey = false; G.doorOpen = false;
  G.hits = 0; G.iframes = 0; G.hurtPulse = 0; G.pantT = 0; P.hurt = 0; G.plans = {}; G.planHint = {};
  G.chalk = 0; G.hiding = false; G.seen = {};
  /* 新手指引：没走过就从头带一遍，走过了就不再烦 */
  var gd = false;
  try{ gd = localStorage.getItem('esc_guide') === '1'; }catch(e){}
  G.guide = { i:0, done:gd };
  G.gdist = 0; G.gact = false; G.gcrouch = false; G.gchalk = false; G.ghide = false; G.tension = 0; G.hint = ''; G.climbing = false;
  G.hideKind = ''; G.hideSafe = 30; G.solved = {}; G.jam = {}; G.usedQ = {}; G.hiddenCaught = false;
  G.hallucT = 24;
  G.doorK = 0;
  G.fused = false; G.powerK = 0; G.powerT = 0; G.spotted = 0; G.peeks = {}; G.winded = false; P.dashCd = 0; P.animPh = 0; AI.litT = 0; AI.dazzleT = 0; G.pantK = 0; G.batLowK = 0; G.bfK = 1; G.bfT = 0; G.bfNext = 0;
  buildSafeSpots();
  G.hard = QUIZ.hard || 'std';
  P.crouch = false;
  G.exec = null;
  G.winT = 0; G.winFx = null;

  /* 探索记忆：两层各一张透明画布，走亮过的地方叠白，叠得越多越"记得" */
  EXPLORED = [];
  floorLoad(0);
  G.floor = 0; AI.floor = 0; AI.followT = 0;
  G.hasFuse = false; G.radioT = 0; G.stairCd = 0;

  updateHud();
}

/* ================= 输入 ================= */
var input = {up:0, down:0, left:0, right:0, run:false, padrun:false, crouch:false, jx:0, jy:0, px:0, py:0, rx:0, ry:0, joyActive:false};
var PAD = {on:false, prev:{}, id:''};

function bindInput(){
  window.addEventListener('keydown', function(e){
    var k = e.key;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].indexOf(k) >= 0) e.preventDefault();
    if(k === 'w' || k === 'W' || k === 'ArrowUp') input.up = 1;
    if(k === 's' || k === 'S' || k === 'ArrowDown') input.down = 1;
    if(k === 'a' || k === 'A' || k === 'ArrowLeft') input.left = 1;
    if(k === 'd' || k === 'D' || k === 'ArrowRight') input.right = 1;
    if(k === 'Shift') input.run = true;
    if(k === 'Control' || k === 'c' || k === 'C'){ input.crouch = true; e.preventDefault(); }
    if(k === 'f' || k === 'F') toggleLight();
    if(k === 'e' || k === 'E') interact();
    if(k === ' '){ e.preventDefault(); doDodge(); }   /* v178：空格 = 躲闪（原来和 E 一样是互动） */
    if(k === 'q' || k === 'Q'){ if(!e.repeat) chalkAimStart('kb'); }   /* v196：按住瞄准，松开扔（keyup 里触发） */
    if(k === 'Escape'){ if(G.state === 'play') pauseGame(); else if(G.state === 'paused') resumeGame(); }
    if(k === 'h' || k === 'H') toggleKeys();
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
    if(k === 'Control' || k === 'c' || k === 'C') input.crouch = false;
    if(k === 'q' || k === 'Q') chalkAimRelease('kb');   /* v196：松开才把粉笔扔出去 */
  });

  /* v196：电脑上用鼠标指哪落哪（画布 CSS 大小和逻辑像素可能被缩放，这里按比例换算）。
     挂在 window 上：HUD 的透明层盖在画布上面时，画布自己收不到；只认鼠标，触摸点屏幕不算 */
  function onMouseMove(e){
    if(e.pointerType && e.pointerType !== 'mouse') return;
    var c = el.canvas;
    if(!c || !c.getBoundingClientRect) return;
    var r = c.getBoundingClientRect();
    if(!r.width || !r.height) return;
    MOUSE.x = (e.clientX - r.left) * (vw / r.width) / VZ;   /* v211：存进虚拟视口坐标（跟 render 里的 cam 同一坐标系） */
    MOUSE.y = (e.clientY - r.top) * (vh / r.height) / VZ;
    MOUSE.t = G.elapsed; MOUSE.on = true;
  }
  if(window.PointerEvent) window.addEventListener('pointermove', onMouseMove, {passive:true});
  else window.addEventListener('mousemove', onMouseMove, {passive:true});

  /* v220：电脑端鼠标右键 = 闪避（和手柄 A（v221 起，原 X）、手机右侧 » 键同一个动作）；play 里右键不弹浏览器菜单 */
  window.addEventListener('mousedown', function(e){
    if(e.button === 2 && G.state === 'play'){ e.preventDefault(); doDodge(); }
  });
  window.addEventListener('contextmenu', function(e){
    if(G.state === 'play') e.preventDefault();
  }, {passive:false});

  /* 虚拟摇杆：按下的那一点就是圆心，之后只看"手指相对它挪了多少"。
     以前用圆圈在屏幕上的几何中心当圆心，靠 getBoundingClientRect 换算；
     手机浏览器一缩放、或者在内嵌 WebView 里被整体放大，两个坐标系就对不上，
     圆心在横向上整体偏了一截——短距离往右推，算出来还是负数，于是左右像反了。
     现在整套只用同一串 pointer 事件的 clientX/clientY 相减，不掺任何屏幕换算，
     推哪边就是哪边。 */
  var joy = el.joy, knob = el.joyKnob, pad = el.joyzone || joy;
  var joyId = null, ox = 0, oy = 0, joyR = 132;
  function joyDown(e){
    if(input.joyActive) return;
    joyId = e.pointerId;
    ox = e.clientX; oy = e.clientY;
    var r = joy.getBoundingClientRect();
    joyR = (r.width || 132) * 0.5;
    input.joyActive = true;
    input.jx = 0; input.jy = 0;
    knob.style.transform = 'translate(0,0)';
    joy.classList.add('down');
    try{ pad.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  }
  function joyMove(e){
    if(!input.joyActive) return;
    if(joyId !== null && e.pointerId !== undefined && e.pointerId !== joyId) return;
    var dx = e.clientX - ox, dy = e.clientY - oy;
    if(CTRL && CTRL.inv) dx = -dx;
    var max = joyR * 0.78, d = Math.hypot(dx, dy) || 1;
    var k = Math.min(1, d / max);
    input.jx = dx / d * k; input.jy = dy / d * k;
    var tr = joyR * 0.5 * k;
    knob.style.transform = 'translate(' + (dx / d * tr) + 'px,' + (dy / d * tr) + 'px)';
    if(e.cancelable) e.preventDefault();
  }
  function joyEnd(e){
    input.joyActive = false; input.jx = 0; input.jy = 0; joyId = null;
    knob.style.transform = 'translate(0,0)';
    joy.classList.remove('down');
  }
  pad.addEventListener('pointerdown', joyDown, {passive:false});
  pad.addEventListener('pointermove', joyMove, {passive:false});
  pad.addEventListener('pointerup', joyEnd);
  pad.addEventListener('pointercancel', joyEnd);
  window.addEventListener('pointerup', joyEnd);
  window.addEventListener('pointercancel', joyEnd);

  /* 触屏按钮 */
  function hold(btn, on){
    function off(){ on(false); btn.classList.remove('down'); }
    btn.addEventListener('pointerdown', function(e){ on(true); btn.classList.add('down'); e.preventDefault(); }, {passive:false});
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('pointerleave', function(){ if(btn.classList.contains('down')) off(); });
  }
  /* v207：左侧步态开关（上跑 / 中走 / 下蹲）——按住上下推换档，松手吸附，绑定在 bindStanceSwitch */
  if(el.stanceSw) bindStanceSwitch();
  /* v180：拇指区第 4 个键——闪避（= 手柄 A（v221 起，原 X；v219 起曾用 X）/ 键盘空格 / 鼠标右键） */
  /* v222：闪避键改在 pointerdown 就触发（和粉笔键一致）——手机左手按着摇杆、右手拇指点下去立刻出闪避，
     不等 click（多指同时按有些 WebView 不合成 click，会点不出来）；键盘/读屏无指针 click（detail=0）留作兜底 */
  if(el.bDodge){
    el.bDodge.addEventListener('pointerdown', function(e){ e.preventDefault(); doDodge(); }, {passive:false});
    el.bDodge.addEventListener('click', function(e){ if(e.detail === 0) doDodge(); });
  }
  el.btnLight.addEventListener('click', function(e){ e.preventDefault(); toggleLight(); });
  el.bAct.addEventListener('click', function(e){ e.preventDefault(); interact(); });
  /* v206：粉笔键 = 右手瞄准（按住别松手，手指直接往想扔的方向拖来挪落点，滑出按钮也不落；松开才扔出去）
     用 setPointerCapture 把后续 pointermove/pointerup 都留在按钮上——以前滑出按钮就 pointerleave 提前扔了，拖不了 */
  if(el.bChalk){
    var chalkPid = null;
    el.bChalk.addEventListener('pointerdown', function(e){
      e.preventDefault();
      chalkAimStart('btn');
      el.bChalk.classList.add('down');
      if(AIM.on && AIM.drag){
        chalkPid = e.pointerId;
        AIM.drag.x0 = e.clientX; AIM.drag.y0 = e.clientY; AIM.drag.vx = 0; AIM.drag.vy = 0; AIM.drag.m = 0;
        try{ el.bChalk.setPointerCapture(e.pointerId); }catch(err){}
      }
    }, {passive:false});
    /* 拖动/松手同时挂在 window 上兜底：万一某些 WebView 没吃到 pointer capture，滑出按钮也丢不了松手事件 */
    var bChalkMove = function(e){
      if(!AIM.on || chalkPid === null || e.pointerId !== chalkPid || !AIM.drag) return;
      var dx = e.clientX - AIM.drag.x0, dy = e.clientY - AIM.drag.y0;
      AIM.drag.vx = dx; AIM.drag.vy = dy;
      AIM.drag.m = Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 10) / 110));   /* 10px 起效，拖 120px 到最远 */
      if(e.target === el.bChalk && e.cancelable) e.preventDefault();
    };
    var bChalkUp = function(e){
      if(chalkPid !== null && e && e.pointerId !== undefined && e.pointerId !== chalkPid) return;
      if(e && e.target === el.bChalk && e.cancelable) e.preventDefault();
      chalkPid = null;
      el.bChalk.classList.remove('down');
      chalkAimRelease('btn');
    };
    el.bChalk.addEventListener('pointermove', bChalkMove, {passive:false});
    window.addEventListener('pointermove', bChalkMove, {passive:true});
    window.addEventListener('pointerup', bChalkUp);
    el.bChalk.addEventListener('pointerup', bChalkUp);
    el.bChalk.addEventListener('pointercancel', function(e){ chalkPid = null; el.bChalk.classList.remove('down'); chalkAimCancel(); });
    el.bChalk.addEventListener('lostpointercapture', function(e){ if(chalkPid !== null && e.pointerId === chalkPid){ chalkPid = null; el.bChalk.classList.remove('down'); chalkAimRelease('btn'); } });
    el.bChalk.addEventListener('contextmenu', function(e){ e.preventDefault(); });
  }
}

/* v207：步态三档——上跑 / 中走 / 下蹲。蹲压过跑（蹲着不能跑），跟键盘的语义一致 */
function announceStance(st){
  if(st === 'run') toast('跑起来：快，但走廊里全是你的脚步声。', 1.8);
  else if(st === 'crouch') toast('蹲下：脚步没声了，就是慢。', 1.8);
  else toast('正常走。', 1.4);
}
function setStance(st, quiet){
  var was = stanceName();
  if(st === 'run'){ input.crouch = false; input.autoRun = true; }
  else if(st === 'crouch'){ input.autoRun = false; input.crouch = true; }
  else { input.crouch = false; input.autoRun = false; }
  syncStance();
  if(!quiet && st !== was){ SND.click(); announceStance(st); }
}
function cycleStance(){    /* 兼容旧入口：走 → 跑 → 蹲 → 走 */
  var now = stanceName();
  setStance(now === 'walk' ? 'run' : now === 'run' ? 'crouch' : 'walk');
}
function stanceIdx(st){ return st === 'run' ? 0 : st === 'crouch' ? 2 : 1; }
/* v207：左侧步态开关——像拨动开关：按住手指在开关上上下推，越过中线就换档（过程不刷提示），松手吸附到当前档再报一次 */
function bindStanceSwitch(){
  var pid = null, st0 = '';
  function val(e){
    var r = el.swTrack.getBoundingClientRect();
    if(r.height <= 0) return 1;
    return Math.max(0, Math.min(2, ((e.clientY - r.top) / r.height) * 3 - 0.5));   /* 三档中心 = 0 / 1 / 2，中线 0.5 / 1.5 */
  }
  function apply(v){
    var idx = v < 0.5 ? 0 : (v < 1.5 ? 1 : 2);
    el.stanceSw.style.setProperty('--swi', (pid === null ? idx : v).toFixed(2));
    el.stanceSw._si = -1;
    var st = idx === 0 ? 'run' : idx === 2 ? 'crouch' : 'walk';
    if(st !== stanceName()) setStance(st, true);
  }
  el.stanceSw.addEventListener('pointerdown', function(e){
    e.preventDefault();
    pid = e.pointerId; st0 = stanceName();
    el.stanceSw.classList.add('drag','down');
    try{ el.stanceSw.setPointerCapture(e.pointerId); }catch(err){}
    apply(val(e));
  });
  el.stanceSw.addEventListener('pointermove', function(e){
    if(pid === null || e.pointerId !== pid) return;
    apply(val(e));
    if(e.cancelable) e.preventDefault();
  }, {passive:false});
  var up = function(e){
    if(pid === null) return;
    if(e && e.pointerId !== undefined && e.pointerId !== pid) return;
    pid = null;
    el.stanceSw.classList.remove('drag','down');
    el.stanceSw._si = -1;
    syncStance();                 /* 松手吸附到当前这一档 */
    var st = stanceName();
    if(st !== st0){ SND.click(); announceStance(st); }
  };
  el.stanceSw.addEventListener('pointerup', up);
  el.stanceSw.addEventListener('pointercancel', up);
  window.addEventListener('pointerup', up);
}
function stanceName(){
  /* v178：跑优先显示（蹲着按 RT 也是跑起来）；步态只有 走 / 跑 / 蹲 三档 */
  if(input.run || input.padrun || input.autoRun) return 'run';
  if(input.crouch) return 'crouch';
  return 'walk';
}
/* v178：手柄 Y 只在「走 ⇄ 蹲」之间切（跑只归 RT）；触屏那套是左侧三档开关（上跑/中走/下蹲，手机没有 RT） */
function padToggleStance(){
  input.autoRun = false;
  input.crouch = !P.crouch;
  syncStance();
  toast(input.crouch ? '蹲下：脚步没声了，就是慢。' : '正常走。', 1.5);
}
function syncStance(){
  var st = stanceName();
  if(el.stanceSw){
    if(el.stanceSw.getAttribute('data-st') !== st){
      el.stanceSw.setAttribute('data-st', st);
      el.stanceSw.setAttribute('aria-valuetext', st === 'run' ? '跑' : st === 'crouch' ? '蹲' : '走');
      el.stanceSw.setAttribute('aria-valuenow', String(stanceIdx(st) + 1));
    }
    if(!el.stanceSw.classList.contains('drag')){
      var si = stanceIdx(st);
      if(el.stanceSw._si !== si){ el.stanceSw._si = si; el.stanceSw.style.setProperty('--swi', String(si)); }
    }
  }
  if(el.btnLight) el.btnLight.classList.toggle('on', !!P.light);
  syncTouchBtns();
}
/* v212：触屏按键状态——躲闪的锥形冷却、粉笔空态 / 瞄准态（键里小球跟着手指方向偏）
   v226：粉笔余量徽标改成「按住瞄准时」才在键正上方浮出的数字圆泡（CSS .aiming .cnt 显隐），平时藏起来 */
function syncTouchBtns(){
  if(el.bDodge){
    /* v180：躲闪键冷却（和手柄 A（v221 起）的 1.1s 同一个 cd）——v212 改成锥形遮罩从满缩到没，转完才好 */
    var dc = P.dashCd || 0;
    el.bDodge.classList.toggle('cd', dc > 0.02);
    el.bDodge.style.setProperty('--cda', Math.round(clamp(dc / 1.1, 0, 1) * 360) + 'deg');
  }
  if(el.bChalk){
    var n = G.chalk || 0;
    el.bChalk.classList.toggle('empty', n <= 0);
    if(el.chalkCnt && el.chalkCnt.textContent !== String(n)) el.chalkCnt.textContent = String(n);
    var aiming = !!(AIM.on && AIM.src === 'btn');
    el.bChalk.classList.toggle('aiming', aiming);
    if(aiming && AIM.drag){
      /* 键内小球：朝手指拖动的方向偏，最多偏 16px（王者荣耀拖技能时键里的那颗球） */
      el.bChalk.style.setProperty('--kx', clamp(AIM.drag.vx * 0.16, -16, 16).toFixed(1) + 'px');
      el.bChalk.style.setProperty('--ky', clamp(AIM.drag.vy * 0.16, -16, 16).toFixed(1) + 'px');
    }
  }
}

function bindDom(){
  el.btnBack.addEventListener('click', function(){ location.href = '../'; });
  el.btnStart.addEventListener('click', startGame);
  el.btnHelp.addEventListener('click', function(){ G.state === 'play' ? (pauseGame(), showOverlay('ovHelp')) : showOverlay('ovHelp'); });
  el.btnHelpClose.addEventListener('click', function(){ showOverlay(G.state === 'paused' ? 'ovPause' : G.state === 'play' ? null : 'ovStart'); });
  el.btnRules.addEventListener('click', function(){ showOverlay('ovHelp'); });
  if(el.btnKeys) el.btnKeys.addEventListener('click', function(){ toggleKeys(); });
  if(el.btnKeysClose) el.btnKeysClose.addEventListener('click', function(e){ e.preventDefault(); toggleKeys(); });
  if(el.guideSkip) el.guideSkip.addEventListener('click', function(e){
    e.preventDefault();
    if(G.guide){ G.guide.done = true; guideDone(); }
    el.guide.hidden = true;
  });
  window.addEventListener('gamepadconnected', function(e){
    PAD.id = (e.gamepad && e.gamepad.id) || '手柄';
    toast('手柄接上了：A 闪避 · B 手电 · X 互动 · Y 走⇄蹲 · RT 跑 · RB 粉笔 · Back 键位', 4.4);
  });
  el.btnResume.addEventListener('click', resumeGame);
  el.btnQuit.addEventListener('click', function(){ goHome(); });
  el.btnAgain.addEventListener('click', startGame);
  el.btnRetry.addEventListener('click', startGame);
  el.btnHomeWin.addEventListener('click', function(){ goHome(); });
  el.btnHomeLose.addEventListener('click', function(){ goHome(); });

  /* 首页 */
  if(el.btnContinue) el.btnContinue.addEventListener('click', continueGame);
  if(el.btnSaves) el.btnSaves.addEventListener('click', openSaves);
  /* 操作设置 */
  if(el.btnCtrl) el.btnCtrl.addEventListener('click', openCtrl);
  if(el.btnCtrlDone) el.btnCtrlDone.addEventListener('click', function(e){
    e.preventDefault();
    applyCtrl(); ctrlSave();
    refreshHome();
    showOverlay('ovHome');
  });
  if(el.btnCtrlReset) el.btnCtrlReset.addEventListener('click', function(e){ e.preventDefault(); ctrlReset(); });
  [['cJoy','joy'],['cBtn','btn'],['cJx','jx'],['cJy','jy'],['cBx','bx'],['cBy','by']].forEach(function(r){
    var inp = el[r[0]];
    if(!inp) return;
    inp.addEventListener('input', function(){
      CTRL[r[1]] = +inp.value;
      var lb = el[r[0] + 'V'];
      if(lb) lb.textContent = inp.value;
      applyCtrl();
    });
    inp.addEventListener('change', function(){ ctrlSave(); });
  });
  if(el.cLefty) el.cLefty.addEventListener('click', function(e){
    e.preventDefault();
    CTRL.lefty = CTRL.lefty ? 0 : 1;
    applyCtrl(); ctrlSave();
  });
  if(el.cInv) el.cInv.addEventListener('click', function(e){
    e.preventDefault();
    CTRL.inv = CTRL.inv ? 0 : 1;
    applyCtrl(); ctrlSave();
  });
  if(el.btnRotLock) el.btnRotLock.addEventListener('click', function(e){
    e.preventDefault();
    lockLandscape();
    setTimeout(syncOrientation, 320);
  });
  if(el.btnSavesClose) el.btnSavesClose.addEventListener('click', function(){ refreshHome(); showOverlay('ovHome'); });
  if(el.btnSaveNew) el.btnSaveNew.addEventListener('click', function(){
    if(!QUIZ.pool.length){ buildPool(); refreshSetup(); }
    showOverlay('ovStart');
  });
  if(el.btnSaveDel) el.btnSaveDel.addEventListener('click', function(e){
    e.preventDefault();
    clearRun();
    refreshSaves(); refreshHome();
    toast('存档已删除。', 2.4);
  });
  if(el.btnSaveLoad) el.btnSaveLoad.addEventListener('click', function(e){
    e.preventDefault();
    continueGame();
  });
  if(el.btnResumeRun) el.btnResumeRun.addEventListener('click', function(e){
    e.preventDefault();
    if(getRun()) continueGame();
  });
}

/* ================= 手柄 =================
   标准 XInput 映射：左摇杆/十字键走，A 闪避、B 手电、X 互动、Y 走⇄蹲、RT 跑、RB 粉笔（按住+右摇杆挪落点）、Start 暂停、Back 键位
   v178：① 首页 / 存档 / 设置 / 结算等菜单也能用手柄：十字键或左摇杆挪光标、A 确认、B 返回；
         ② RB 不再是「跑」（跑只留 RT），改成躲闪；③ Y 只在走和蹲之间切，不再切出跑。
   v219：粉笔瞄准从 X 挪到 RB——RB 在右肩，右食指按，右手拇指留给右摇杆挪落点（不再一个手拇指同时管两个键）；
         X 改回躲闪。
   v221：A 与 X 对调——A（下排最顺手的键）改回闪避，X 改成互动；菜单里 A 仍是确认、答题牌仍是 A B X Y 选 A/B/C/D。 */
function padPressed(gp, i){ var b = gp && gp.buttons && gp.buttons[i]; return !!(b && b.pressed); }

/* ---- 菜单导航（首页/存档/设置/出题/结算）：在可见按钮之间轮转 ---- */
var padNav = { sig:'', i:0 };
function padMenuOverlay(){
  if(G.state === 'paused'){
    if(el.ovKeys && el.ovKeys.classList.contains('show')) return null;   /* 键位面板：Back/B 收 */
    if(el.ovPause && el.ovPause.classList.contains('show')) return el.ovPause;
    return null;
  }
  if(G.state !== 'menu' && G.state !== 'win' && G.state !== 'lose') return null;
  var ids = ['ovHome','ovSaves','ovCtrl','ovStart','ovWin','ovLose','ovHelp'];
  for(var i = 0; i < ids.length; i++){ if(el[ids[i]] && el[ids[i]].classList.contains('show')) return el[ids[i]]; }
  return null;
}
function padMenuButtons(ov){
  if(!ov) return [];
  var all = ov.querySelectorAll('button');
  var out = [];
  for(var i = 0; i < all.length; i++){
    var b = all[i];
    if(b.hidden || b.disabled) continue;
    if(b.getClientRects().length === 0) continue;
    out.push(b);
  }
  return out;
}
function padMenuClear(){
  var prev = document.querySelectorAll('.padfocus');
  for(var i = 0; i < prev.length; i++) prev[i].classList.remove('padfocus');
  padNav.sig = '';
}
function padMenuNav(gp){
  var ov = padMenuOverlay();
  if(!ov){ if(padNav.sig) padMenuClear(); return; }
  var list = padMenuButtons(ov);
  if(!list.length){ if(padNav.sig) padMenuClear(); return; }
  var sig = (ov.id || '?') + '#' + list.length + '#' + (list[0].id || '');
  if(padNav.sig !== sig){ padNav.sig = sig; padNav.i = 0; }
  if(padNav.i >= list.length) padNav.i = 0;

  var up = padPressed(gp, 12) || input.py < -0.55;
  var dn = padPressed(gp, 13) || input.py > 0.55;
  var lf = padPressed(gp, 14) || input.px < -0.55;
  var rt = padPressed(gp, 15) || input.px > 0.55;
  var mv = up || dn || lf || rt;
  if(mv && !PAD.prev.navMove){
    if(dn || rt) padNav.i = (padNav.i + 1) % list.length;
    else padNav.i = (padNav.i - 1 + list.length) % list.length;
    try{ SND.click(); }catch(e){}
  }
  PAD.prev.navMove = mv;

  var sel = list[padNav.i];
  var prev = document.querySelectorAll('.padfocus');
  for(var k = 0; k < prev.length; k++){ if(prev[k] !== sel) prev[k].classList.remove('padfocus'); }
  if(sel && !sel.classList.contains('padfocus')){
    sel.classList.add('padfocus');
    try{ sel.scrollIntoView({ block:'nearest' }); }catch(e){}
  }

  var ok = padPressed(gp, 0);
  if(ok && !PAD.prev.navOk){
    PAD.prev.a = true;                     /* 免得点「进楼/继续」后下一帧又在 play 里触发一次 A 闪避（v221 起 A＝闪避） */
    try{ SND.click(); }catch(e){}
    if(sel) sel.click();
  }
  PAD.prev.navOk = ok;

  var bk = padPressed(gp, 1);
  if(bk && !PAD.prev.navBack){
    PAD.prev.b = true;
    var backEl = ({ovSaves: el.btnSavesClose, ovCtrl: el.btnCtrlDone, ovHelp: el.btnHelpClose, ovPause: el.btnResume})[ov.id || ''] || null;
    if(backEl) backEl.click();
  }
  PAD.prev.navBack = bk;
}

function pollGamepad(){
  var gp = null;
  try{
    if(navigator.getGamepads){
      var arr = navigator.getGamepads();
      for(var i = 0; i < arr.length; i++){ if(arr[i] && arr[i].connected){ gp = arr[i]; break; } }
    }
  }catch(e){ gp = null; }
  var wasOn = PAD.on;
  PAD.on = !!gp;
  if(!gp){ input.px = 0; input.py = 0; input.rx = 0; input.ry = 0; input.padrun = false; PAD.prev = {}; if(wasOn){ syncDeviceUI(); } return; }
  if(!wasOn){ PAD.id = gp.id || '手柄'; syncDeviceUI(); }
  var ax = gp.axes && gp.axes[0] || 0, ay = gp.axes && gp.axes[1] || 0;
  var dz = 0.26;
  var nx = Math.abs(ax) > dz ? (ax - (ax > 0 ? dz : -dz)) / (1 - dz) : 0;
  var ny = Math.abs(ay) > dz ? (ay - (ay > 0 ? dz : -dz)) / (1 - dz) : 0;
  if(padPressed(gp, 14)) nx -= 1;      /* 左 */
  if(padPressed(gp, 15)) nx += 1;      /* 右 */
  if(padPressed(gp, 12)) ny -= 1;      /* 上 */
  if(padPressed(gp, 13)) ny += 1;      /* 下 */
  input.px = clamp(nx, -1, 1);
  input.py = clamp(ny, -1, 1);
  /* v206：右摇杆（右手）——粉笔瞄准时推它挪落点：方向 = 往哪扔，推得越满扔越远 */
  var rx = gp.axes && gp.axes[2] || 0, ry = gp.axes && gp.axes[3] || 0;
  var nrx = Math.abs(rx) > dz ? (rx - (rx > 0 ? dz : -dz)) / (1 - dz) : 0;
  var nry = Math.abs(ry) > dz ? (ry - (ry > 0 ? dz : -dz)) / (1 - dz) : 0;
  input.rx = clamp(nrx, -1, 1);
  input.ry = clamp(nry, -1, 1);
  input.padrun = padPressed(gp, 7);    /* v178：只有 RT 是跑；RB 不再是跑 */

  function edge(name, on, fn){
    if(on && !PAD.prev[name]) fn();
    PAD.prev[name] = on;
  }
  if(G.state === 'play'){
    /* v221：A 与 X 对调——A＝闪避（原 X），X＝互动（原 A）；菜单确认 A、答题 A B X Y 不变 */
    edge('a', padPressed(gp, 0), function(){ doDodge(); });
    edge('b', padPressed(gp, 1), function(){ toggleLight(); });
    /* v219：RB 按住瞄准（右肩在食指上，右手拇指留给右摇杆挪落点，左摇杆兼容），松开扔出去 */
    var rbHeld = padPressed(gp, 5);
    edge('rb', rbHeld, function(){ chalkAimStart('pad'); });
    if(!rbHeld && AIM.on && AIM.src === 'pad'){ chalkAimRelease('pad'); }
    edge('y', padPressed(gp, 3), function(){ padToggleStance(); });
    edge('x', padPressed(gp, 2), function(){ interact(); });
    edge('start', padPressed(gp, 9), function(){ pauseGame(); });
    edge('back', padPressed(gp, 8), function(){ toggleKeys(); });
    /* play 状态里把这几个键的边沿状态清掉，回到菜单时不会「一进去就当成刚按下」 */
    PAD.prev.navMove = padPressed(gp, 12) || padPressed(gp, 13) || padPressed(gp, 14) || padPressed(gp, 15);
    PAD.prev.navOk = padPressed(gp, 0);
    PAD.prev.navBack = padPressed(gp, 1);
  }else if(G.state === 'paused'){
    var keysOv = !!(el.ovKeys && el.ovKeys.classList.contains('show'));
    edge('start', padPressed(gp, 9), function(){ resumeGame(); });
    /* 键位面板是手柄 Back 呼出来的：暂停里按 Back 呼出，再按 Back（或 B）收回去 */
    edge('back', padPressed(gp, 8), function(){ toggleKeys(); });
    edge('b', padPressed(gp, 1), function(){ if(el.ovKeys && el.ovKeys.classList.contains('show')) toggleKeys(); });
    if(keysOv || (el.ovKeys && el.ovKeys.classList.contains('show'))){
      /* 键位面板这一帧还开着（或刚被 B/Back 收起）：只记按键边沿，不跑暂停菜单的导航——
         否则收起面板的那一下 B 会同时被 ovPause 当成「返回=继续」，一按就退出暂停 */
      PAD.prev.navMove = padPressed(gp, 12) || padPressed(gp, 13) || padPressed(gp, 14) || padPressed(gp, 15);
      PAD.prev.navOk = padPressed(gp, 0);
      PAD.prev.navBack = padPressed(gp, 1);
    }else{
      /* 暂停面板本身：十字键选「继续 / 放弃这一局」，A 确认、B 返回=继续 */
      padMenuNav(gp);
    }
  }else if(G.state === 'quiz'){
    /* v176：手柄答题——面板上四个选项的牌子这时显示成 A B X Y，按哪个就是选哪个 */
    edge('a', padPressed(gp, 0), function(){ answerQ('A'); });
    edge('b', padPressed(gp, 1), function(){ answerQ('B'); });
    edge('x', padPressed(gp, 2), function(){ answerQ('C'); });
    edge('y', padPressed(gp, 3), function(){ answerQ('D'); });
  }else{
    /* 首页 / 存档 / 操作设置 / 出题设定 / 结算：手柄也能选 */
    padMenuNav(gp);
  }
}

/* ================= 键位面板（电脑端 H 呼出/收起） ================= */
var keysFromPlay = false;
function toggleKeys(){
  var open = el.ovKeys && el.ovKeys.classList.contains('show');
  if(open){
    if(keysFromPlay){ showOverlay(null); G.state = 'play'; }
    else showOverlay(G.state === 'paused' ? 'ovPause' : 'ovStart');
    return;
  }
  keysFromPlay = (G.state === 'play');
  if(keysFromPlay) G.state = 'paused';
  syncDeviceUI();
  showOverlay('ovKeys');
}

/* ================= 新手指引：五步，做完自动过 ================= */
var GUIDE_STEPS = [
  { need:function(){ return (G.gdist || 0) > 90; },
    kb:{k:'W A S D', t:'先走两步。躲她靠的就是走位。'}, pad:{k:'左摇杆', t:'先走两步。躲她靠的就是走位。'}, touch:{k:'手柄', t:'拖左边的手柄走两步。'}},
  { need:function(){ return !!G.gact; },
    kb:{k:'E', t:'走到发光的东西旁边按 E：捡东西、开门、答题都靠它。'}, pad:{k:'X', t:'走到发光的东西旁边按 X：捡东西、开门、答题都靠它。'}, touch:{k:'互动', t:'走到发光的东西旁边，点右下角最大的「互动」键。'}},
  { need:function(){ return !!G.gcrouch; },
    kb:{k:'Ctrl', t:'按 Ctrl 蹲下：脚步没声，但走得慢。'}, pad:{k:'Y', t:'按 Y 切到「蹲」：脚步没声，但走得慢。再按一下 Y 站起来。'}, touch:{k:'步态开关', t:'左侧的开关往上是跑、中间是走、往下是蹲——按住上下推就行。蹲着没声音。'}},
  { need:function(){ return !!G.gchalk; },
    kb:{k:'Q', t:'按住 Q 看抛物线，鼠标指哪落哪（方向键也行），松开就扔出去。声音会把它引走。'}, pad:{k:'RB', t:'按住 RB 看抛物线，右摇杆挪落点（左摇杆也行），松开就扔出去。声音会把它引走。'}, touch:{k:'粉笔', t:'按住「互动」左边的粉笔键别松手，手指往想扔的方向拖，落点跟着走，松开扔出去。声音会把它引走。'}},
  { need:function(){ return !!G.ghide; },
    kb:{k:'E', t:'最后一步：贴到课桌或柜子边按 E 钻进去，等它走开。'}, pad:{k:'X', t:'最后一步：贴到课桌或柜子边按 X 钻进去，等它走开。'}, touch:{k:'互动', t:'最后一步：贴到课桌或柜子边点「互动」钻进去，等它走开。'}}
];
function guideDone(){ try{ localStorage.setItem('esc_guide', '1'); }catch(e){} }
function updateGuide(){
  var g = G.guide;
  if(!g || g.done || !el.guide){ if(el.guide) el.guide.hidden = true; return; }
  var st = GUIDE_STEPS[g.i];
  if(!st){ g.done = true; guideDone(); el.guide.hidden = true; return; }
  if(st.need()){
    g.i++;
    if(g.i >= GUIDE_STEPS.length){ g.done = true; guideDone(); el.guide.hidden = true; toast('这几下够了。剩下的靠你自己看路。', 3); return; }
    st = GUIDE_STEPS[g.i];
  }
  var pack = (PAD.on && !coarsePointer()) ? st.pad : (coarsePointer() ? st.touch : st.kb);
  el.guide.hidden = false;
  el.guideI.textContent = (g.i + 1) + '/' + GUIDE_STEPS.length;
  el.guideK.textContent = pack.k || '';
  el.guideT.textContent = pack.t;
}

function showOverlay(id){
  ['ovHome','ovSaves','ovCtrl','ovStart','ovWin','ovLose','ovPause','ovHelp','ovQuiz','ovKeys'].forEach(function(k){
    if(el[k]) el[k].classList.toggle('show', k === id);
  });
}

/* ================= 开局 / 暂停 / 结算 ================= */
/* 真正进入可操作状态：关面板、亮 HUD、挂手柄 */
function enterPlay(){
  showOverlay(null);
  el.hud.hidden = false;
  el.touch.hidden = !coarsePointer();
  applyCtrl();
  lockLandscape();          /* 进楼这一下是用户手势，正好用来申请全屏 + 锁横版 */
  G.state = 'play';
  syncOrientation();        /* 得在 state 变成 play 之后再判，否则竖屏挡板不会亮 */
  SND.init(); SND.setTension(0);
  if(window.__esc) window.__esc.state = G;
}

function startGame(){
  resetGame();
  if(!QUIZ.pool.length){ buildPool(); refreshSetup(); }
  enterPlay();
  toast('熄灯了。走廊尽头有人在等你抬头。', 4.2);
}

/* 首页「继续游戏」：有存档就从打印机边上接着走，没有就进设定层从头开始 */
function continueGame(){
  var r = getRun();
  if(!r){
    if(!QUIZ.pool.length){ buildPool(); refreshSetup(); }
    showOverlay('ovStart');
    return;
  }
  applyRun(r);
  buildPool(); refreshSetup();
  enterPlay();
  toast('从存档点接着走：' + (saveSpotLabel() || FLOORS[G.floor].tag) + ' · 已经走了 ' + fmtTime(G.elapsed), 4.4);
}

/* 回首页：暂停放弃、结算回首页都走这里 */
function goHome(){
  G.state = 'menu';
  G.fade = null;
  G.winT = 0;
  el.hud.hidden = true;
  el.touch.hidden = true;
  try{ el.guide.hidden = true; el.rotHint.classList.remove('show'); }catch(e){}
  refreshHome();
  showOverlay('ovHome');
}

function refreshHome(){
  if(!el.btnContinue) return;
  var r = getRun();
  el.btnContinue.textContent = r ? '继续游戏' : '开始游戏';
  if(el.homeMeta){
    if(r){
      var when = new Date(r.at);
      el.homeMeta.innerHTML = '<span class="hm-k">存档</span>' +
        (saveSpotLabel() || (FLOORS[r.floor].tag + ' ' + FLOORS[r.floor].name)) +
        '<span class="hm-d">已用时 ' + fmtTime(r.elapsed) + ' · ' +
        (when.getMonth() + 1) + '/' + when.getDate() + ' ' +
        ('0' + when.getHours()).slice(-2) + ':' + ('0' + when.getMinutes()).slice(-2) + '</span>';
    }else{
      el.homeMeta.innerHTML = '<span class="hm-k">提示</span>还没有存档。进楼以后找打印机，' +
        (usingPad() ? '按 X' : (coarsePointer() ? '点「互动」' : '按 E')) + ' 存一次。';
    }
    el.homeMeta.hidden = false;
  }
}

/* ================= 存档管理面板 ================= */
function openSaves(){
  refreshSaves();
  showOverlay('ovSaves');
}

function refreshSaves(){
  if(!el.saveCard) return;
  var r = getRun(), s = Save.load() || {};
  if(el.saveStat){
    el.saveStat.textContent = '逃出 ' + (s.escapes || 0) + ' 次 · 最快 ' + (s.bestTime ? fmtTime(s.bestTime) : '—') +
      ' · 被留下 ' + (s.left || 0) + ' 次';
  }
  if(!r){
    var saveKey = usingPad() ? '按 X' : (coarsePointer() ? '点「互动」' : '按 E');
    el.saveCard.innerHTML = '<p class="save-empty">还没有存档。<br>走到<b>打印机</b>前，' + saveKey +
      ' 存一次。<br>每层两台：走廊一台，另一间屋一台。</p>';
    if(el.btnSaveLoad) el.btnSaveLoad.hidden = true;
    if(el.btnSaveDel) el.btnSaveDel.hidden = true;
    return;
  }
  var when = new Date(r.at);
  var dstr = when.getFullYear() + '/' + (when.getMonth() + 1) + '/' + when.getDate() + ' ' +
             ('0' + when.getHours()).slice(-2) + ':' + ('0' + when.getMinutes()).slice(-2);
  var bag = [];
  if(r.hasCard) bag.push('门禁卡');
  if(r.hasKey) bag.push('校门钥匙');
  bag.push('粉笔 ' + (r.chalk || 0) + ' 支');
  if(r.fused) bag.push('总闸已开（灯全亮）');
  if(r.hasFuse) bag.push('保险丝');
  var solved = [];
  if(r.solved){ for(var k in r.solved){ var pz = puzzleById(k); solved.push(pz ? pz.name.split('·').pop() : k); } }
  el.saveCard.innerHTML =
    '<div class="save-row"><span>楼层</span><b>' + FLOORS[r.floor].tag + ' ' + FLOORS[r.floor].name + '</b></div>' +
    '<div class="save-row"><span>存档点</span><b>' + (saveSpotLabel() || '打印机') + '</b></div>' +
    '<div class="save-row"><span>已用时</span><b>' + fmtTime(r.elapsed) + '</b></div>' +
    '<div class="save-row"><span>身上</span><b>' + bag.join(' · ') + '</b></div>' +
    '<div class="save-row"><span>开过的锁</span><b>' + (solved.length ? solved.join(' · ') : '还没开锁') + '</b></div>' +
    '<div class="save-row"><span>存于</span><b>' + dstr + '</b></div>';
  if(el.btnSaveLoad) el.btnSaveLoad.hidden = false;
  if(el.btnSaveDel) el.btnSaveDel.hidden = false;
}

function pauseGame(){
  if(G.state !== 'play') return;
  AIM.on = false;   /* v196：暂停时把没扔出去的瞄准取消掉 */
  G.state = 'paused';
  syncDeviceUI();
  showOverlay('ovPause');
}
function resumeGame(){
  showOverlay(null);
  G.state = 'play';
  SND.init();
}

/* ================= 胜利：先放一段门口的动画，再出结算卡 ================= */
function makeWinFx(){
  G.winFx = [];
  for(var i = 0; i < 46; i++){
    G.winFx.push({
      x: Math.random() * (vw / VZ), y: -Math.random() * (vh / VZ) * 0.9,   /* v211：按虚拟视口铺（render 里是放大后的坐标） */
      w: 8 + Math.random() * 12, h: 10 + Math.random() * 12,
      vx: (Math.random() - 0.5) * 26, vy: 26 + Math.random() * 46,
      rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 3.4,
      a: 0.18 + Math.random() * 0.3
    });
  }
}

function winGame(){
  if(G.state === 'win' || G.state === 'winanim' || G.state === 'lose') return;
  G.state = 'winanim';
  G.winT = 0;
  G.climbing = false;
  makeWinFx();
  try{ el.toast.classList.remove('show'); el.hint.classList.remove('show'); }catch(e){}
  SND.stinger();
  setTimeout(function(){ SND.win(); }, 420);
  el.hud.hidden = true;
  showOverlay(null);
}

function updateWinAnim(dt){
  G.winT += dt;
  var fx = G.winFx || [];
  for(var i = 0; i < fx.length; i++){
    var p = fx[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 34 * dt; p.rot += p.vr * dt;
    if(p.y > vh / VZ + 50){ p.y = -40; p.x = Math.random() * (vw / VZ); p.vy = 26 + Math.random() * 40; }
  }
  if(G.winT >= 3.15) showWinCard();
}

/* 门口的动画：光从门缝里涨起来、卷子从天上飘下来、最后整屏白了 */
function drawWinAnim(ctx){
  if(G.state !== 'winanim') return;
  var t = G.winT, w = vw, h = vh;
  var prog = clamp((t - 0.2) / 2.3, 0, 1);

  /* 飘落的卷子（画在白光下面，才看得见） */
  var fx = G.winFx || [];
  ctx.save();
  for(var i = 0; i < fx.length; i++){
    var p = fx[i];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = 'rgba(246,244,232,' + p.a.toFixed(3) + ')';
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.fillStyle = 'rgba(90,96,104,' + (p.a * 0.5).toFixed(3) + ')';
    for(var l = 1; l < 4; l++) ctx.fillRect(-p.w / 2 + 2, -p.h / 2 + l * p.h / 4.6, p.w - 4, 0.8);
    ctx.restore();
  }
  ctx.restore();

  /* 白光：起手闪一下，再从画面中间涨满 */
  var flash = t < 0.36 ? (t / 0.36) * 0.42 : Math.max(0, 0.42 - (t - 0.36) * 0.5);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  /* 光从门口（也就是玩家站的地方）涨起来，不是凭空在屏幕中间亮 */
  var gx = clamp(projX(P.x, P.y) - cam.x, 40, w - 40), gy = clamp(P.y - cam.y, 40, h - 40);
  var g = ctx.createRadialGradient(gx, gy, 6, gx, gy, Math.max(w, h) * 0.9);
  g.addColorStop(0, 'rgba(255,253,243,' + (0.22 + prog * 0.78).toFixed(3) + ')');
  g.addColorStop(0.42, 'rgba(255,250,232,' + (0.10 + prog * 0.58).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(255,246,226,' + (prog * 0.12).toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if(flash > 0.001){
    ctx.fillStyle = 'rgba(255,255,250,' + flash.toFixed(3) + ')';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  /* 文字：一个字一个字亮出来 */
  var txt = '你出来了';
  var chars = Math.min(txt.length, Math.max(0, Math.floor((t - 0.55) / 0.13)));
  if(chars > 0){
    ctx.save();
    ctx.textAlign = 'center';
    var fs = Math.min(50, Math.max(25, Math.round(w * 0.05)));
    ctx.font = '800 ' + fs + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    var cx0 = w / 2, cy0 = h * 0.40;
    var out = txt.slice(0, chars);
    ctx.shadowColor = 'rgba(255,255,255,.95)';
    ctx.shadowBlur = 26;
    ctx.fillStyle = 'rgba(24,19,13,.96)';
    ctx.fillText(out, cx0, cy0);
    ctx.shadowBlur = 0;
    ctx.font = '700 ' + Math.round(fs * 0.32) + 'px -apple-system,"PingFang SC",sans-serif';
    ctx.shadowBlur = 18;
    if(t > 1.35){
      ctx.fillStyle = 'rgba(40,32,22,.9)';
      ctx.fillText('通关时间 ' + fmtTime(G.elapsed), cx0, cy0 + fs * 0.95);
    }
    ctx.restore();
  }

  /* 收尾：整屏推白，交给结算卡 */
  var end = clamp((t - 2.55) / 0.6, 0, 1);
  if(end > 0){
    ctx.save();
    ctx.fillStyle = 'rgba(248,246,238,' + end.toFixed(3) + ')';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function showWinCard(){
  if(G.state !== 'winanim') return;
  G.state = 'win';
  var s = record('win');
  /* 评级：快、没被盯上、没乱扔粉笔，三条都占才给 S */
  var rate = 'C';
  if(G.spotted === 0 && G.elapsed < 330) rate = 'S';
  else if(G.spotted <= 1 && G.elapsed < 450) rate = 'A';
  else if(G.elapsed < 660) rate = 'B';
  var dLab = (DIFF[G.hard] || DIFF.std).label;
  var best = s.bestTime || G.elapsed;
  var isBest = G.elapsed <= best + 0.01;
  el.winStats.innerHTML =
    '<div class="big"><b>' + fmtTime(G.elapsed) + (isBest ? '<i class="pb">新纪录</i>' : '') + '</b>通关时间</div>' +
    '<div><b>' + rate + '</b>评级（追捕' + dLab + ' · 被盯上 ' + G.spotted + ' 次）</div>' +
    '<div><b>' + (s.escapes || 1) + '</b>累计逃出</div>' +
    '<div><b>' + fmtTime(best) + '</b>最快一次</div>';
  showOverlay('ovWin');
}

function loseGame(force){
  if(G.state !== 'play' && !force) return;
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
  /* 有存档就多给一条路：从打印机接着走，不用从头再来 */
  if(el.btnResumeRun){
    var r = getRun();
    el.btnResumeRun.hidden = !r;
    if(r) el.btnResumeRun.textContent = '从存档点继续（' + FLOORS[r.floor].tag + ' · ' + fmtTime(r.elapsed) + '）';
  }
  showOverlay('ovLose');
}

function fmtTime(t){
  var m = Math.floor(t / 60), s = Math.floor(t % 60);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

/* ================= 存档：打印机 =================
   不实时存档。走到打印机前按 E，才把「哪一层、站在哪、身上有什么、哪些锁开过、
   地上的东西拿没拿」记下来。下一次进游戏从这台打印机边上接着走。 */
var RUN_KEY = 'escape_v1_run';

function printerNear(){
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== 'printer') continue;
    var px = (f.x + 0.5) * TILE, py = (f.y + 0.5) * TILE;
    if(Math.hypot(P.x - px, P.y - py) < 66) return { f:f, x:px, y:py, room:roomAt(f.x, f.y) };
  }
  return null;
}

function snapshotRun(){
  var its = [];
  for(var f = 0; f < FLOORS.length; f++){
    var src = FLOORS[f].items, st = ITEM_STATE[f] || [], arr = [];
    for(var i = 0; i < src.length; i++){
      var o = st[i] || {};
      arr.push([o.taken ? 1 : 0, o.restT === undefined || o.restT === null ? -1 : Math.round(o.restT * 10) / 10]);
    }
    its.push(arr);
  }
  return { v:2, at:Date.now(), floor:G.floor, x:P.x, y:P.y, bat:P.bat, sta:P.sta,
           elapsed:G.elapsed, hard:G.hard,
           hasCard:G.hasCard, hasKey:G.hasKey, doorOpen:G.doorOpen, chalk:G.chalk,
           hasFuse:G.hasFuse, fused:G.fused, powerOn:G.fused, spotted:G.spotted,
           solved:G.solved, items:its,
           hits:G.hits || 0, plans:G.plans || {},
           quiz:{ s:QUIZ.s, g:QUIZ.g, lv:QUIZ.lv, n:QUIZ.n } };
}

function saveRun(pr){
  var s = Save.load() || {};
  s.run = snapshotRun();
  s.runAt = pr ? (FLOORS[G.floor].tag + ' ' + (pr.room || '')) : '';
  Save.save(s);
  return s.run;
}
function getRun(){
  var s = Save.load();
  return (s && s.run && s.run.v === 2) ? s.run : null;
}
function saveSpotLabel(){
  var s = Save.load();
  return (s && s.runAt) ? s.runAt : '';
}
function clearRun(){
  var s = Save.load() || {};
  delete s.run; delete s.runAt;
  Save.save(s);
}

/* 读档：把一份存档还原成可以继续玩的局面 */
function GitHurt(){ P.hurt = Math.min(1, (G.hits || 0) / 3); }

function applyRun(r){
  resetGame();
  G.hard = r.hard || 'std'; QUIZ.hard = G.hard;
  if(r.quiz){
    if(r.quiz.s) QUIZ.s = r.quiz.s;
    if(r.quiz.g) QUIZ.g = r.quiz.g;
    if(r.quiz.lv) QUIZ.lv = r.quiz.lv;
    if(r.quiz.n) QUIZ.n = r.quiz.n;
  }
  floorLoad(r.floor || 0);
  G.floor = r.floor || 0;
  if(r.items){
    for(var f = 0; f < FLOORS.length; f++){
      var arr = r.items[f] || [], st = ITEM_STATE[f] || (ITEM_STATE[f] = []);
      for(var i = 0; i < arr.length; i++){
        var o = st[i] || (st[i] = { taken:false, restT:0 });
        o.taken = !!arr[i][0];
        o.restT = arr[i][1] >= 0 ? arr[i][1] : (FLOORS[f].items[i].rest || 0);
      }
    }
  }
  loadItems(G.floor);
  P.x = r.x; P.y = r.y;
  P.bat = r.bat === undefined ? 70 : r.bat;
  P.sta = r.sta === undefined ? 100 : r.sta;
  G.elapsed = r.elapsed || 0;
  G.hasCard = !!r.hasCard; G.hasKey = !!r.hasKey; G.doorOpen = !!r.doorOpen;
  G.doorK = G.doorOpen ? 1 : 0;
  G.chalk = r.chalk || 0;
  G.hasFuse = !!r.hasFuse; G.fused = !!(r.fused || r.powerOn); G.powerK = G.fused ? 1 : 0; G.powerT = G.fused ? 999 : 0; G.winded = false; P.dashCd = 0; P.dash = null; DASH_TRAIL.length = 0; if(P.dirHist) P.dirHist.length = 0; P.animPh = 0; AI.dazzleT = 0; G.pantK = 0; G.batLowK = 0; G.bfK = 1; G.bfT = 0; G.bfNext = 0;
  G.spotted = r.spotted || 0;
  G.solved = r.solved || {};
  G.plans = r.plans || {};
  G.hits = r.hits || 0; G.iframes = 1.4; GitHurt();
  G.guide = { i:99, done:true };
  G.stairCd = 1.6;
  G.winT = 0; G.winFx = null;
  /* 她不能一读档就贴脸：放到这一层离你最远的那个巡逻点上 */
  AI.floor = G.floor; AI.state = 'patrol'; AI.path = []; AI.target = null;
  AI.sight = 0; AI.followT = 0; AI.waitT = 0;
  var best = null, bd = -1, pts = PATROL || [];
  for(var pi = 0; pi < pts.length; pi++){
    var ax = (pts[pi][0] + 0.5) * TILE, ay = (pts[pi][1] + 0.5) * TILE;
    var d = Math.hypot(ax - P.x, ay - P.y);
    if(d > bd){ bd = d; best = [ax, ay]; }
  }
  if(best){ AI.x = best[0]; AI.y = best[1]; }
  updateHud();
}

/* ================= 交互 ================= */
function nearPoint(px, py, r){
  return Math.hypot(P.x - px, P.y - py) < r;
}
function nearestItem(){
  /* 地上的小东西 44px 内能捡；粉笔盒摆在桌面上，给到 68px，伸手够得着 */
  var best = null, bd = 1e9;
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it.taken) continue;
    var lim = it.box ? 68 : 44;
    var d = Math.hypot(P.x - it.x, P.y - it.y);
    if(d < lim && d < bd){ bd = d; best = it; }
  }
  return best;
}
/* v178：开闸以后灯全亮，桌下和长椅下不再算藏身处 */
function hideOk(kind){ return !(G.fused && (kind === 'desk' || kind === 'bench')); }
function hideSpot(anyKind){
  /* 离家具边缘 30px 以内就能钻进去；取最近的那件，按家具类型决定安全度 */
  var best = null, bd = 1e9;
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(!f.s || !HIDE[f.t]) continue;
    if(!anyKind && !hideOk(f.t)) continue;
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
    if((pz.floor || 0) !== G.floor) continue;
    if(Math.hypot(P.x - pz.px, P.y - pz.py) < pz.r) return pz;
  }
  return null;
}
function onGate(){
  if(G.floor !== 0) return false;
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
  G.gact = true;

  var stq = nearestStash();
  if(stq){ searchStash(stq); return; }

  if(G.hiding){
    var wasKind = G.hideKind;
    G.hiding = false; G.hideKind = '';
    toast((HIDE[wasKind] ? HIDE[wasKind].label : '藏身处') + '——你慢慢挪了出来。', 2);
    return;
  }

  if(onStairs() && G.stairCd <= 0){
    var sd = stairDir();
    if(sd) changeFloor(G.floor + sd);
    return;
  }

  /* 存档点：打印机 */
  var pr = printerNear();
  if(pr){
    var bandage = (G.hits || 0) > 0;
    if(bandage){ G.hits = 0; P.hurt = 0; G.iframes = 0; }
    saveRun(pr);
    SND.click();
    setTimeout(function(){ SND.click(); }, 130);
    toast('存档完成：' + FLOORS[G.floor].tag + ' ' + (pr.room || '打印机') + ' · ' + fmtTime(G.elapsed) +
          '。' + (bandage ? '伤口也拿抽屉里的胶带对付了一下，红退了。' : '') +
          '下次进楼就从这台打印机边上接着走。', 3.6, 1);
    updateHud();
    return;
  }

  if(!G.fused && G.floor === 0 && nearPoint(FUSE.px, FUSE.py, FUSE.r)){
    if(!G.hasFuse){
      toast('闸刀箱是热的：缺一根玻璃管保险丝，闸合不上。二楼档案室的配电柜里应该有。', 4.0);
      SND.click();
      return;
    }
    /* v178：以前是「拉闸灭灯」，现在反过来——合上闸（开闸），整层灯全亮，校门通电。
       代价是：灯一亮她看得更远、更宽，桌下和长椅下也藏不住了。 */
    G.hasFuse = false;
    G.fused = true;
    G.powerT = 0;
    SND.click(); SND.creak();
    noiseAt(P.x, P.y, 300);
    /* v180：开闸缓冲——灯猛地亮起来先把她晃住（dazzle），不再是一瞬间就把代价吃满；
       她正追着你的时候也会被这一下晃停，够你转身钻回暗处 */
    AI.sight = 0;
    AI.dazzleT = POWER_DAZZLE;
    AI.path = [];
    AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
    if(AI.state === 'chase'){ AI.state = 'search'; AI.chaseT = 0; AI.waitT = 2.6; }
    toast('闸刀推上去，「嗡」的一声，整层的顶灯全亮。校门通电了——灯晃得她抬手挡了一下眼，趁这几秒走。等她的眼睛缓过来，会看得更远更宽，桌下和长椅下也藏不住。', 5.4);
    updateHud();
    return;
  }

  if(onGate()){
    if(!G.hasKey){ toast('铁栅栏落着。门内侧的密码键盘亮绿灯——要钥匙，也要题。', 3.4); SND.creak(); return; }
    if(!G.fused){ toast('键盘亮的是红灯：门禁没通电。得去楼梯间把总闸合上——闸刀箱还缺一根保险丝。', 4.2); SND.click(); return; }
    openQuiz('gate');
    return;
  }

  var pz = puzzleNear();
  if(pz){ openQuiz(pz.id); return; }
  if(nearLockedDoor() && !G.doorOpen){
    if(G.hasCard){
      G.doorOpen = true; G.doorK = 0;
      SND.click(); SND.creak();
      /* 门一动就扬一层灰，远看也知道这扇门刚刚转开了 */
      for(var dp = 0; dp < 6; dp++){
        puffs.push({ x: P.x + Math.cos(P.face) * (38 + dp * 7), y: P.y + Math.sin(P.face) * (46 + dp * 6) + (dp % 2 ? 8 : -6), t: -dp * 0.05, life: 1.5 });
      }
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
    if(!hideOk(spot.kind)){
      toast('灯全亮着：' + HIDE[spot.kind].label + '藏不住了——找储物柜、书架或者黑板后面。', 2.8);
      return;
    }
    G.hiding = true; G.hideKind = spot.kind; G.hideSafe = HIDE[spot.kind].safe; G.ghide = true;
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
    P.bat = Math.min(100, P.bat + 40);
    toast('手电又亮了一点。', 2);
  }else if(it.t === 'plan'){
    G.plans[G.floor] = 1;
    var rn = roomAt(Math.floor(it.x / TILE), Math.floor(it.y / TILE)) || '这一层';
    toast('捡到「' + FLOORS[G.floor].tag + ' 平面图」——' + rn + '墙角卷着的那张。左上角的指南针换成小地图了。', 3.4, 1);
  }else if(it.t === 'chalk'){
    var add = it.box ? 2 : 1;
    var before = G.chalk;
    G.chalk = Math.min(CHALK_MAX, G.chalk + add);
    if(G.chalk > before){
      toast('粉笔 +' + (G.chalk - before) + '（最多带 ' + CHALK_MAX + ' 支）。扔出去能出声，声音能替你走一段路。', 3.0);
    }else{
      toast('口袋已经满了，' + CHALK_MAX + ' 支足够了。', 2.2);
    }
  }
  updateHud();
}

function toggleLight(){
  if(G.state !== 'play') return;
  if(P.bat <= 0 && !P.light){ toast('手电没电了。摸摸抽屉，找电池。', 2.4); return; }
  P.light = !P.light;
  SND.click();
}

/* v196：粉笔改「按住瞄准 → 松开扔出」。
   - 按住：Q / 手柄 RB（v219，原 X）/ 触屏粉笔键 → 进 AIM 态，画一条抛物线 + 落点圈；
   - 落点怎么挪（v206 右手控制）：触屏按住粉笔键别松手、手指直接拖（拖得越远越远，滑出按钮也不取消）/ 手柄右摇杆（左摇杆兼容）/ 鼠标指哪落哪 / 方向键（按住越久越远）；
   - 松开：粉笔实体沿这条抛物线飞过去，落地才出声（puff + noiseAt + 脆响），半路撞墙就贴着墙根落地；
   - 还没攒够粉笔时按住只提示，不进瞄准态。 */
function chalkAimStart(src){
  if(G.state !== 'play' || G.hiding || G.climbing || G.fade || G.winded) return;
  if(AIM.on){ return; }
  if(G.chalk <= 0){ toast('口袋里没有粉笔了——讲台上那盒还剩几支。', 2.2); return; }
  AIM.on = true; AIM.src = src || ''; AIM.t = 0; AIM.t0 = G.elapsed; AIM.mode = '';
  AIM.drag = { on:true, x0:0, y0:0, vx:0, vy:0, m:0 };   /* v206：触屏拖动落点（按下时记录起点） */
  AIM.ang = P.face; AIM.dist = CHALK_MIN_D;
  AIM.tx = P.x + Math.cos(AIM.ang) * AIM.dist;
  AIM.ty = P.y + Math.sin(AIM.ang) * AIM.dist;
  AIM.blocked = false;
  if(!AIM.hinted){
    AIM.hinted = true;
    if(src === 'btn') toast('按住别松手：手指往想扔的方向拖，落点跟着走，松手就扔出去。', 3.0);
    else if(src === 'pad') toast('按住 RB 瞄准：推右摇杆挪落点（拖得越远扔越远），松开就扔出去。', 3.2);
    else toast('按住 Q 瞄准：鼠标指哪落哪（或方向键），松开就扔出去。', 3.0);
  }
  SND.click();
  updateHud();
}
function chalkAimCancel(){ AIM.on = false; AIM.drag = null; }
function chalkAimRelease(src){
  if(!AIM.on) return;
  if(src && AIM.src && src !== AIM.src) return;
  AIM.on = false;
  if(AIM.drag) AIM.drag.on = false;
  if(G.state !== 'play' || G.hiding || G.climbing || G.fade) return;
  if(G.chalk <= 0) return;
  fireChalk(AIM.tx, AIM.ty);
}
function fireChalk(tx, ty){
  AIM.drag = null;
  G.chalk--;
  G.gchalk = true;
  var dx = tx - P.x, dy = ty - P.y, dist = Math.hypot(dx, dy);
  if(dist < 1){ dx = Math.cos(P.face); dy = Math.sin(P.face); dist = CHALK_MIN_D; tx = P.x + dx * dist; ty = P.y + dy * dist; }
  P.face = Math.atan2(dy, dx);   /* 出手时人朝落点 */
  SHOTS.push({ x0:P.x, y0:P.y - 18, tx:tx, ty:ty, t:0, dur:0.30 + dist / 950, h:26 + dist * 0.17,
               ang:Math.random() * 6.3, spin:(Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 5) });
  SND.noise(0.09, 'highpass', 2300, 1.1, 0.04, 5000);   /* 出手一声轻的“嗖” */
  updateHud();
}
function updateAim(dt){
  if(!AIM.on) return;
  if(G.state !== 'play' || G.hiding || G.climbing || G.fade || G.winded || G.chalk <= 0){ AIM.on = false; AIM.drag = null; return; }
  AIM.t += dt;
  var rsm = Math.hypot(input.rx || 0, input.ry || 0);   /* v206：手柄右摇杆（右手） */
  var dg = AIM.drag;
  var sx = input.jx + (input.px || 0), sy = input.jy + (input.py || 0);
  var sm = Math.hypot(sx, sy);
  var kx = (input.right ? 1 : 0) - (input.left ? 1 : 0), ky = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  var km = Math.hypot(kx, ky);
  /* 鼠标只在「按下之前 1.2 秒内动过」或「按下之后动过」时才算数：手机上点按钮合成的鼠标事件不会把落点带跑 */
  /* v206：鼠标只认键盘起手的瞄准（Q）——手柄右摇杆/触屏拖动回中时不能被桌面残留的鼠标位置抢走落点 */
  var mAct = AIM.src === 'kb' && MOUSE.on && (MOUSE.t > AIM.t0 || (MOUSE.t > 0.05 && MOUSE.t > AIM.t0 - 1.2));
  var dist;
  if(rsm > 0.22){
    /* v206：手柄右摇杆——方向 = 往哪扔，推得越满越远（1.0 顶到最大射程） */
    AIM.mode = 'rstick';
    AIM.ang = Math.atan2(input.ry, input.rx);
    dist = CHALK_MIN_D + (CHALK_MAX_D - CHALK_MIN_D) * Math.min(1, rsm);
  }else if(dg && dg.on && dg.m > 0.12){
    /* v206：触屏——按住粉笔键的手指拖到哪，落点就在哪个方向；拖得越远扔越远。
       屏幕位移先按斜俯视反斜切（x 轴被 SX 剪歪了）再转成世界方向 */
    AIM.mode = 'drag';
    AIM.ang = Math.atan2(dg.vy, dg.vx - SX * dg.vy);
    dist = CHALK_MIN_D + (CHALK_MAX_D - CHALK_MIN_D) * dg.m;
  }else if(sm > 0.18){
    /* 摇杆：方向 = 抛物线的方向，推出去的幅度就是扔多远 */
    AIM.mode = 'stick';
    AIM.ang = Math.atan2(sy, sx);
    dist = CHALK_MIN_D + (CHALK_MAX_D - CHALK_MIN_D) * Math.min(1, sm);
  }else if(km > 0){
    /* 方向键：方向定住，按住越久越远（约 0.85 秒蓄满） */
    AIM.mode = 'key';
    AIM.ang = Math.atan2(ky, kx);
    dist = CHALK_MIN_D + (CHALK_MAX_D - CHALK_MIN_D) * Math.min(1, AIM.t / 0.85);
  }else if(mAct){
    /* 鼠标：落点直接指到指针处，超射程就贴着最远射程 */
    AIM.mode = 'mouse';
    /* v203：屏幕 → 地面反投影（斜俯视）：先还原世界 y，再反解 x = 屏幕x + cam.x - SX*y */
    var mwy = MOUSE.y + cam.y, mwx = MOUSE.x + cam.x - SX * mwy;
    var mdx = mwx - P.x, mdy = mwy - P.y, md = Math.hypot(mdx, mdy);
    if(md > 4){
      AIM.ang = Math.atan2(mdy, mdx);
      dist = Math.max(CHALK_MIN_D, Math.min(CHALK_MAX_D, md));
    }else dist = CHALK_MIN_D;
  }else if(AIM.mode){
    /* 摇杆/方向键/鼠标先松了但粉笔键还按着：落点停在原处，不乱跳 */
    dist = AIM.dist;
  }else{
    /* 什么都没给：顺着朝向，按住越久越远 */
    AIM.mode = 'time';
    dist = CHALK_MIN_D + (CHALK_MAX_D - CHALK_MIN_D) * Math.min(1, AIM.t / 0.85);
  }
  /* 撞墙/家具：从身体往前打一条射线，打到就停在墙前（留 12px 余量，别嵌进格子里） */
  var hit = rayDist(P.x, P.y, AIM.ang, dist + 16);
  var lim = Math.max(6, hit - 10);
  AIM.blocked = hit < dist + 14;
  AIM.dist = Math.min(dist, lim);
  AIM.tx = P.x + Math.cos(AIM.ang) * AIM.dist;
  AIM.ty = P.y + Math.sin(AIM.ang) * AIM.dist;
  P.face = AIM.ang;
}
function updateShots(dt){
  for(var i = SHOTS.length - 1; i >= 0; i--){
    var s = SHOTS[i];
    s.t += dt;
    if(s.t < s.dur) continue;
    SHOTS.splice(i, 1);
    /* 落地：烟圈 + 脆响 + 引鬼；落点周围另外留一截粉笔头和几粒碎屑 */
    puffs.push({x:s.tx, y:s.ty, t:0, life:1.6});
    for(var b = 0; b < 5; b++){
      var a = Math.random() * 6.3, sp = 14 + Math.random() * 24;
      CHALK_REST.push({ x:s.tx + Math.cos(a) * sp, y:s.ty + Math.sin(a) * sp * 0.62, ang:Math.random() * 3.14, t:0, life:5 + Math.random() * 4, big:false });
    }
    CHALK_REST.push({ x:s.tx, y:s.ty - 1.5, ang:Math.random() * 3.14, t:0, life:10, big:true });
    noiseAt(s.tx, s.ty, 430);
    SND.noise(0.18, 'bandpass', 1600, 2, 0.09, 700);
    SND.noise(0.05, 'highpass', 4200, 1.6, 0.05, 60);
  }
  for(var j = CHALK_REST.length - 1; j >= 0; j--){
    CHALK_REST[j].t += dt;
    if(CHALK_REST[j].t > CHALK_REST[j].life) CHALK_REST.splice(j, 1);
  }
}
/* 画在暗场之上（跟视野锥同一层）：抛物线是给玩家读的信息，不该被压黑 */
function drawChalkLayer(ctx){
  var t = G.elapsed;
  /* v203：斜俯视投影——落在地上的点用 proj(x,y)，飞在空中的只把高度从屏幕 y 里减掉 */
  function SP(x, y, lift){ return [projX(x, y) - cam.x, y - cam.y - (lift || 0)]; }
  /* 落在地上慢慢淡掉的粉笔头和碎屑 */
  for(var r = 0; r < CHALK_REST.length; r++){
    var c = CHALK_REST[r];
    var fade = Math.min(1, (c.life - c.t) / 1.4);
    var ww = c.big ? 8.4 : 4.0, hh = c.big ? 3.4 : 2.2;
    var cp = SP(c.x, c.y, 0);
    ctx.save();
    ctx.globalAlpha = fade * (c.big ? 0.95 : 0.8);
    ctx.translate(cp[0], cp[1]); ctx.rotate(c.ang);
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath(); ctx.ellipse(0.8, 1.6, ww * 0.6, hh * 0.8, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#F2EEE2';
    roundRectPath(ctx, -ww / 2, -hh / 2, ww, hh, 1.2); ctx.fill();
    ctx.fillStyle = 'rgba(132,124,106,.55)';
    ctx.fillRect(-ww / 2 + 0.6, hh / 2 - 0.9, ww - 1.2, 0.9);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fillRect(-ww / 2 + 1.0, -hh / 2 + 0.5, ww * 0.45, 0.8);
    ctx.restore();
  }
  /* 飞在空中的粉笔：残影点 + 地面投影 + 翻滚的粉笔本体 */
  for(var i = 0; i < SHOTS.length; i++){
    var s = SHOTS[i];
    var k = Math.min(1, s.t / s.dur);
    ctx.save();
    for(var g = 1; g <= 5; g++){
      var kk = k - g * 0.04;
      if(kk <= 0) break;
      var gx = s.x0 + (s.tx - s.x0) * kk, gy = s.y0 + (s.ty - s.y0) * kk;
      var gh2 = 4 * s.h * kk * (1 - kk);
      var gp = SP(gx, gy, gh2);
      ctx.fillStyle = 'rgba(250,244,226,' + (0.36 - g * 0.06).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(gp[0], gp[1], 2.3 - g * 0.28, 0, 6.3); ctx.fill();
    }
    var kx = s.x0 + (s.tx - s.x0) * k, ky = s.y0 + (s.ty - s.y0) * k;
    var lift = 4 * s.h * k * (1 - k);
    var shk = 1 - Math.min(0.55, (lift / (s.h + 1)) * 0.6);
    var pp = SP(kx, ky, 0), fp = SP(kx, ky, lift);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.36 * shk).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(pp[0], pp[1] + 4, 7.4 * shk, 3.0 * shk, 0, 0, 6.3); ctx.fill();
    /* 粉笔周围一圈淡淡的亮晕，暗处也看得出东西在飞 */
    var gl = ctx.createRadialGradient(fp[0], fp[1], 1, fp[0], fp[1], 15);
    gl.addColorStop(0, 'rgba(255,246,214,.30)');
    gl.addColorStop(1, 'rgba(255,246,214,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(fp[0], fp[1], 15, 0, 6.3); ctx.fill();
    ctx.translate(fp[0], fp[1]);
    ctx.rotate(s.ang + s.t * s.spin);
    ctx.fillStyle = '#F8F4E8';
    roundRectPath(ctx, -6.4, -2.7, 12.8, 5.4, 1.8); ctx.fill();
    ctx.strokeStyle = 'rgba(30,26,20,.5)'; ctx.lineWidth = 1;
    roundRectPath(ctx, -6.4, -2.7, 12.8, 5.4, 1.8); ctx.stroke();
    ctx.fillStyle = 'rgba(120,110,92,.62)';
    ctx.fillRect(-5.8, 1.1, 11.6, 1.3);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fillRect(-4.4, -2.1, 6.4, 1.2);
    ctx.restore();
  }
  /* 瞄准态：抛物线 + 落点圈 */
  if(AIM.on){
    var dx = AIM.tx - P.x, dy = AIM.ty - P.y;
    var dist = Math.hypot(dx, dy);
    var H = 26 + dist * 0.17;
    var n = Math.max(9, Math.round(dist / 16));
    var col = AIM.blocked ? '255,150,132' : '255,244,214';
    ctx.save();
    for(var q = 1; q <= n; q++){
      var kq = q / (n + 1);
      var qx = P.x + dx * kq, qy = P.y + dy * kq;
      var lift2 = 4 * H * kq * (1 - kq);
      var qp = SP(qx, qy, lift2);
      ctx.fillStyle = 'rgba(' + col + ',' + (0.26 + 0.58 * (1 - kq * 0.5)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(qp[0], qp[1], 2.6 - kq * 0.8, 0, 6.3); ctx.fill();
      if(q % 2 === 0){
        var qg = SP(qx, qy, 0);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.30 * (1 - lift2 / (H + 1)) * (1 - kq * 0.35)).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(qg[0], qg[1] + 2, 3.4, 1.5, 0, 0, 6.3); ctx.fill();
      }
    }
    /* 出手点那一小截，指明是从手里出去的（连到抛物线第一段） */
    var hp = SP(P.x, P.y, 18);
    var hn = SP(P.x + dx / (n + 1), P.y + dy / (n + 1), 4 * H / (n + 1) * (1 - 1 / (n + 1)));
    ctx.strokeStyle = 'rgba(' + col + ',.8)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hp[0], hp[1]); ctx.lineTo(hn[0], hn[1]); ctx.stroke();
    /* 落点圈：地面上的虚线椭圆（斜俯视压扁）+ 中心十字 + 一截下垂虚线 */
    var tp = SP(AIM.tx, AIM.ty, 0);
    var pul = 1 + Math.sin(t * 7.5) * 0.07;
    var rx = 15.5 * pul, ry = 8.4 * pul;
    ctx.fillStyle = 'rgba(' + col + ',.20)';
    ctx.beginPath(); ctx.ellipse(tp[0], tp[1], rx, ry, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(' + col + ',.96)'; ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 28;
    ctx.beginPath(); ctx.ellipse(tp[0], tp[1], rx, ry, 0, 0, 6.3); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(' + col + ',.96)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tp[0] - 4.5, tp[1]); ctx.lineTo(tp[0] + 4.5, tp[1]);
    ctx.moveTo(tp[0], tp[1] - 3); ctx.lineTo(tp[0], tp[1] + 3); ctx.stroke();
    ctx.strokeStyle = 'rgba(' + col + ',.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(tp[0], tp[1]); ctx.lineTo(tp[0], tp[1] - 14); ctx.stroke();
    ctx.setLineDash([]);
    /* v226：键盘 Q / 手柄 RB 瞄准时，在角色头顶浮出剩余粉笔支数（触屏有自己的键顶数字泡，这里不重复画） */
    if(AIM.src !== 'btn'){
      var bp = SP(P.x, P.y, 86 + Math.sin(t * 5.2) * 1.4);
      var br = 11;
      ctx.globalAlpha = Math.min(1, AIM.t / 0.1 + 0.25);
      ctx.beginPath(); ctx.arc(bp[0], bp[1] + 1.6, br, 0, 6.3);
      ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.fill();
      ctx.beginPath(); ctx.arc(bp[0], bp[1], br, 0, 6.3);
      ctx.fillStyle = 'rgba(16,15,12,.93)'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(' + col + ',.95)'; ctx.stroke();
      ctx.font = '800 13px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = AIM.blocked ? '#FFB4A2' : '#FFEBC6';
      ctx.fillText(String(G.chalk), bp[0], bp[1] + 0.5);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}

/* v178：空格 / v220：鼠标右键 —— 闪避（手柄 v221 起是 A，v219 曾用 X；手机右侧 » 键）。
   v222：按移动方向出不同动作——摇杆/方向键往前推＝向前「蹬腿冲刺」；往后拉（或没推摇杆原地按）＝保持面朝前、向后「后撤步」；
   左/右/斜向＝人转向该方向做冲刺。仍然不是瞬移：0.19 秒逐帧冲完，带动作帧、残影、扬尘、速度线，冲到点（或撞墙）才落地响。
   距离最多 104px、冷却 1.1 秒，和旧版数值一致。 */
var DODGE_DIST = 104, DODGE_DUR = 0.19;
/* v222：屏幕极角（0=右，π/2=朝镜头）→ 3渲2 图集 yaw 档位（0..4）与是否镜像 */
function hero3dYaw(ang){
  var th = 1.5708 - ang, idx = Math.round(th / 0.7854) % 8;
  if(idx < 0) idx += 8;
  return { yi: idx <= 4 ? idx : 8 - idx, flip: idx > 4 };
}
function doDodge(){
  if(G.state !== 'play' || G.hiding || G.climbing || G.fade || P.dash || G.winded) return;
  if((P.dashCd || 0) > 0) return;
  AIM.on = false;   /* v196：躲闪优先，把瞄准撤掉 */
  var ax = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.jx + (input.px || 0);
  var ay = (input.down ? 1 : 0) - (input.up ? 1 : 0) + input.jy + (input.py || 0);
  var len = Math.hypot(ax, ay), dx, dy, back;
  if(len > 0.25){ dx = ax / len; dy = ay / len; }
  else { dx = -Math.cos(P.face); dy = -Math.sin(P.face); }   /* v222：没推摇杆/方向键 = 原地按 → 默认向后退 */
  var dot = Math.cos(P.face) * dx + Math.sin(P.face) * dy;
  /* v222：刚把摇杆往回拉（0.45s 内刚调过头，留够人手反应时间）——按调头前的朝向算「向后拉」：转回旧朝向做后撤步 */
  var rev = false, rf = 0;
  if(len > 0.25 && dot > -0.35 && P.dirHist){
    var lim = G.elapsed - 0.45;
    for(var hi2 = 0; hi2 < P.dirHist.length; hi2++){
      if(P.dirHist[hi2].t >= lim){
        if(Math.cos(P.dirHist[hi2].f) * dx + Math.sin(P.dirHist[hi2].f) * dy < -0.55){ rev = true; rf = P.dirHist[hi2].f; }
        break;
      }
    }
  }
  back = (len <= 0.25) || dot < -0.35 || rev;   /* v222：朝背后拉 / 刚调头回拉 / 原地按 → 后撤步（不转身）；其余方向转身冲刺 */
  if(back){ if(rev) P.face = rf; }
  else P.face = Math.atan2(dy, dx);
  var hy = hero3dYaw(back ? P.face : Math.atan2(dy, dx));
  /* 先探路：沿方向最多能冲多远（4px 一步，碰到墙就停），这里不动位置 */
  var step = 4, probe = 0;
  for(var i = 0; i < DODGE_DIST / step; i++){
    if(!canBeAt(P.x + dx * (probe + step), P.y + dy * (probe + step))) break;
    probe += step;
  }
  G.gdodge = true;
  if(probe <= 4){
    /* 贴墙 / 死角：原地一小团灰，短冷却 */
    P.dashCd = 0.3;
    puffs.push({x:P.x, y:P.y + 2, t:0, life:0.40, dust:1});
    updateHud();
    return;
  }
  P.dashCd = 1.1;
  P.dash = { t:0, dur: DODGE_DUR, dx: dx, dy: dy, dist: probe, moved: 0, last: 0, back: back, yi: hy.yi, flip: hy.flip, anim: back ? 'back' : 'dash' };
  DASH_TRAIL.length = 0;
  DASH_TRAIL.push({x:P.x, y:P.y, t:0, life:0.26, dx:dx, dy:dy, flip:hy.flip, anim:P.dash.anim, yi:hy.yi});
  puffs.push({x:P.x, y:P.y + 2, t:0, life:0.42, dust:1});
  SND.noise(0.12, 'bandpass', 1900, 0.9, 0.20, 900);     /* 起步的破风声 */
  updateHud();
}
/* v220：闪避冲刺每帧推进：按 dist/dur 匀速冲完；沿途每 22ms 记一个残影点 + 小烟；到点（或撞墙）落地：烟圈 + 噪声 250 + 落地声 */
function stepDash(dt){
  var d = P.dash;
  d.t += dt;
  var per = d.dist / d.dur, remain = d.dist - d.moved;
  var move = Math.min(remain, per * dt);
  var steps = Math.max(1, Math.ceil(move / 4)), hit = false;
  for(var i = 0; i < steps; i++){
    var sx = d.dx * move / steps, sy = d.dy * move / steps;
    if(canBeAt(P.x + sx, P.y + sy)){ P.x += sx; P.y += sy; d.moved += move / steps; }
    else { hit = true; break; }
  }
  G.gdist = (G.gdist || 0) + move;
  if(hit || d.t >= d.dur || d.moved >= d.dist - 0.01){
    DASH_TRAIL.push({x:P.x, y:P.y, t:0, life:0.26, dx:d.dx, dy:d.dy, flip:d.flip, anim:d.anim, yi:d.yi});
    puffs.push({x:P.x, y:P.y + 2, t:0, life:0.85});
    puffs.push({x:P.x - d.dx * 9, y:P.y + 2 - d.dy * 8, t:0, life:0.55, dust:1});
    puffs.push({x:P.x - d.dx * 20 + (d.flip ? 5 : -5), y:P.y + 2 - d.dy * 16, t:0, life:0.48, dust:1});
    noiseAt(P.x, P.y, 250);                       /* 很响：附近的巡逻幽灵会过来，女鬼也听得到 */
    SND.noise(0.10, 'bandpass', 1500, 0.9, 0.22, 320);
    SND.noise(0.07, 'lowpass', 620, 0.7, 0.16, 220);
    P.dash = null;
    return;
  }
  if(d.t - d.last >= 0.022 || !d.last){
    d.last = d.t;
    DASH_TRAIL.push({x:P.x, y:P.y, t:0, life:0.26, dx:d.dx, dy:d.dy, flip:d.flip, anim:d.anim, yi:d.yi});
    puffs.push({x:P.x - d.dx * 5 + (d.flip ? 3 : -3), y:P.y + 2 - (d.dy ? d.dy * 3 : 0), t:0, life:0.30, dust:1});
    if(DASH_TRAIL.length > 16) DASH_TRAIL.shift();
  }
}

function noiseAt(x, y, r){
  /* 幽灵也会听：粉笔一响，它就飘过去看，正好给你让开路 */
  for(var ni = 0; ni < GHOSTS.length; ni++){
    var ng = GHOSTS[ni];
    if(ng.alert > 0) continue;
    if(Math.hypot(ng.x - x, ng.y - y) < r * 1.35){
      ng.look = {x:x, y:y};
      ng.lookT = 7.5;
      ng.pause = 0;
    }
  }
  if(AI.floor !== G.floor){
    /* 楼板挡得住脚步，挡不住砸门一样的动静：她会顺着楼梯立刻下来 */
    if(r >= 240 && AI.state !== 'chase'){
      var stH = FLOORS[G.floor].stair;
      AI.floor = G.floor;
      AI.x = (stH.x + 0.5) * TILE; AI.y = (stH.y + 0.5) * TILE - 26;
      AI.state = 'investigate'; AI.target = {x:x, y:y}; AI.path = [];
      AI.sweepQ = null; AI.sweptFloors = null; AI.sweepI = 0;
      SND.noise(0.4, 'lowpass', 200, 1.9, 0.07, 900);
      updateHud();
    }
    return;   /* 楼上楼下隔着一层楼板 */
  }
  if(AI.state === 'chase') return;
  if(Math.hypot(AI.x - x, AI.y - y) < r){
    AI.state = 'investigate';
    AI.target = {x:x + (Math.random() - 0.5) * 50, y:y + (Math.random() - 0.5) * 50};
    AI.path = [];
  }
}

/* ================= 出题设定（复用守城题库） ================= */
var QUIZ_KEY = 'escape_v1_quiz';
var QUIZ = { s:'数学', g:'五年级', lv:'all', n:3, hard:'std', pool:[], run:null };

function loadQuiz(){
  try{
    var o = JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}');
    if(o.s) QUIZ.s = o.s;
    if(o.g) QUIZ.g = o.g;
    if(o.lv) QUIZ.lv = o.lv;
    if(o.n) QUIZ.n = o.n;
    if(o.hard) QUIZ.hard = o.hard;
  }catch(e){}
}
function saveQuiz(){
  try{ localStorage.setItem(QUIZ_KEY, JSON.stringify({s:QUIZ.s, g:QUIZ.g, lv:QUIZ.lv, n:QUIZ.n, hard:QUIZ.hard})); }catch(e){}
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
  /* v176：每次答题固定 QUIZ.n 道（一次答完，不补题）；答完一整组才判对错 */
  QUIZ.run = { pid:pid, need:QUIZ.n, done:0, wrong:0, i:0, busy:false, qs:drawQuestions(QUIZ.n) };
  G.state = 'quiz';
  el.hud.hidden = true;
  el.touch.hidden = true;
  syncDeviceUI();
  renderQ();
  showOverlay('ovQuiz');
  SND.click();
}

function renderQ(){
  var run = QUIZ.run;
  if(!run) return;
  var pz = puzzleById(run.pid), q = run.qs[run.i];
  if(!q){ finishQuiz(); return; }
  el.qLock.textContent = pz.name + ' · ' + pz.sub;
  el.qBar.style.transform = 'scaleX(' + (run.i / run.need) + ')';
  el.qCount.textContent = '第 ' + Math.min(run.i + 1, run.need) + ' / ' + run.need + ' 题';
  el.qText.textContent = q.q;
  el.qFeed.textContent = ''; el.qFeed.className = 'qfeed';
  /* 选项的逻辑编号永远是 A~D（data-o 不变）；手柄在用时，牌子上的字换成手柄的 A B X Y */
  var tags = usingPad() ? ['A','B','X','Y'] : ['A','B','C','D'];
  var opts = [['A', q.a], ['B', q.b], ['C', q.c], ['D', q.d]];
  var html = '';
  for(var i = 0; i < 4; i++){
    html += '<button class="opt" data-o="' + opts[i][0] + '"><i>' + tags[i] + '</i><span>' + esc(opts[i][1]) + '</span></button>';
  }
  el.qOpts.innerHTML = html;
  for(var j = 0; j < el.qOpts.children.length; j++){
    (function(b){ b.onclick = function(){ answerQ(b.dataset.o); }; })(el.qOpts.children[j]);
  }
}

/* v176：答一题不再当场判对错——不标绿、不标红、不说正确答案、答错也不出声，
   只把刚按下的那项亮一下（中性色）然后进下一题。一整组答完在 finishQuiz 里统一判。 */
function answerQ(letter){
  var run = QUIZ.run;
  if(!run || run.busy) return;
  if(letter !== 'A' && letter !== 'B' && letter !== 'C' && letter !== 'D') return;
  var q = run.qs[run.i];
  if(!q){ finishQuiz(); return; }
  run.busy = true;
  if(letter === q.k) run.done++; else run.wrong++;
  var btns = el.qOpts.children;
  for(var i = 0; i < btns.length; i++){
    btns[i].disabled = true;
    if(btns[i].dataset.o === letter) btns[i].classList.add('cho');
    else btns[i].classList.add('muted');
  }
  SND.click();
  el.qBar.style.transform = 'scaleX(' + ((run.i + 1) / run.need) + ')';
  setTimeout(function(){
    if(QUIZ.run !== run) return;
    run.busy = false;
    run.i++;
    if(run.i >= run.need){ finishQuiz(); return; }
    renderQ();
  }, 360);
}

/* 一整组题答完才判：全对开锁；错一道就亮「密码好像不对哦」，然后锁自锁 15 秒并出声 */
function finishQuiz(){
  var run = QUIZ.run;
  if(!run) return;
  if(run.wrong === 0 && run.done >= run.need){ endQuiz(true); return; }
  run.busy = true;
  el.qFeed.className = 'qfeed bad';
  el.qFeed.textContent = '密码好像不对哦';
  SND.noise(0.3, 'bandpass', 900, 1.6, 0.14, 500);
  setTimeout(function(){
    if(QUIZ.run !== run) return;
    failQuiz(run);
  }, 1600);
}

/* 一组题里有错：锁自己锁死，冷却 15 秒，响声随错题数变大 */
function failQuiz(run){
  if(!run) return;
  G.jam[run.pid] = 15;
  QUIZ.run = null;
  showOverlay(null);
  el.hud.hidden = false;
  el.touch.hidden = !coarsePointer();
  G.state = 'play';
  noiseAt(P.x, P.y, Math.min(620, 260 + run.wrong * 160));
  SND.stinger();
  toast('密码不对：锁自锁了 15 秒，响声把你这边的位置送出去了。', 4.6);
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
  if(run.wrong > 0) noiseAt(P.x, P.y, Math.min(600, 220 + run.wrong * 170));
  if(ok && pz){
    G.solved[pz.id] = true;
    SND.click(); SND.creak();
    if(pz.reward === 'card') G.hasCard = true;
    if(pz.reward === 'key') G.hasKey = true;
    if(pz.reward === 'fuse') G.hasFuse = true;
    if(pz.reward === 'battery'){ P.bat = 100; toast('手电换上了新电池。', 2.8); }
    if(pz.reward === 'broadcast'){
      G.radioT = 50;
      for(var gi2 = 0; gi2 < GHOSTS.length; gi2++){
        GHOSTS[gi2].alert = 0; GHOSTS[gi2].warm = 0;
        GHOSTS[gi2].pi = (GHOSTS[gi2].pi + 1) % GHOSTS[gi2].path.length;
      }
      if(AI.floor === G.floor && AI.state !== 'chase'){
        AI.state = 'investigate'; AI.target = {x:6 * TILE, y:12 * TILE}; AI.path = [];
      }
      toast('全校的喇叭都在响。楼道里的东西全都朝声音那头去了。', 4.2);
    }
    if(pz.reward === 'radio'){
      /* 一次性：广播把她的耳朵引到走廊另一头，30 秒内她只会往那边去 */
      G.radioT = 30;
      if(AI.floor === G.floor && AI.state !== 'chase'){
        AI.state = 'investigate';
        AI.target = {x:6 * TILE, y:10 * TILE};
        AI.path = [];
      }
      toast('广播响了：「全校请注意——」。她抬起头，往广播的方向走了。', 4.0);
    }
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
    if(b.classList.contains('tgl')) return;   /* 操作设置里的开关不归出题设定管 */
    b.addEventListener('click', function(){
      if(b.dataset.s) QUIZ.s = b.dataset.s;
      else if(b.dataset.g) QUIZ.g = b.dataset.g;
      else if(b.dataset.lv) QUIZ.lv = b.dataset.lv;
      else if(b.dataset.n) QUIZ.n = parseInt(b.dataset.n, 10) || 3;
      else if(b.dataset.h) QUIZ.hard = b.dataset.h;
      saveQuiz(); buildPool(); refreshSetup();
      SND.click();
    });
  });
  refreshSetup();
}
function refreshSetup(){
  Array.prototype.forEach.call(document.querySelectorAll('.pick'), function(b){
    if(b.classList.contains('tgl')) return;
    var on = false;
    if(b.dataset.s) on = b.dataset.s === QUIZ.s;
    else if(b.dataset.g) on = b.dataset.g === QUIZ.g;
    else if(b.dataset.lv) on = b.dataset.lv === QUIZ.lv;
    else if(b.dataset.n) on = parseInt(b.dataset.n, 10) === QUIZ.n;
    else if(b.dataset.h) on = b.dataset.h === QUIZ.hard;
    b.classList.toggle('on', on);
  });
  if(el.poolInfo){
    el.poolInfo.textContent = '题库 ' + QUIZ.pool.length + ' 道 · 每道锁 ' + QUIZ.n + ' 题 · 追捕' + (DIFF[QUIZ.hard] || DIFF.std).label;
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
  try{
    var dt = Math.min(0.05, (ts - lastT) / 1000 || 0);
    lastT = ts;
    if(!G.rotHold){
      /* v178：手柄每一帧都轮询（首页/存档/设置/结算菜单里也要能用手柄选） */
      pollGamepad();
      if(G.state === 'play' || G.state === 'winning') update(dt);
      else if(G.state === 'exec') updateExec(dt);
      else if(G.state === 'winanim') updateWinAnim(dt);
    }
    render();
  }catch(err){
    /* 一帧出错不许把整个循环带走（黑屏）。同一个错 5 秒只报一次，别刷屏 */
    if(!loop.errT || ts - loop.errT > 5000){
      loop.errT = ts;
      try{ console.warn('[escape loop]', err && err.message ? err.message : err); }catch(e){}
    }
  }
  requestAnimationFrame(loop);
}

function update(dt){
  G.elapsed += dt;
  for(var jk in G.jam){ if(G.jam[jk] > 0) G.jam[jk] = Math.max(0, G.jam[jk] - dt); }
  if(G.stairCd > 0) G.stairCd = Math.max(0, G.stairCd - dt);
  if(G.radioT > 0){
    G.radioT = Math.max(0, G.radioT - dt);
    if(G.radioT === 0 && AI.floor === G.floor && (AI.state === 'investigate' || AI.state === 'search')){ AI.state = 'patrol'; AI.path = []; AI.target = null; }
  }
  if(G.alarm > 0) G.alarm = Math.max(0, G.alarm - dt);
  /* v178：总闸 = 开闸。0 = 关闸（默认，整层全暗），1 = 开闸（整层灯全亮）；合闸瞬间灯是一点点亮起来的 */
  var pkTgt = G.fused ? 1 : 0;
  if(G.powerK == null) G.powerK = pkTgt;
  G.powerK += (pkTgt - G.powerK) * Math.min(1, dt * 1.7);
  if(G.fused) G.powerT = (G.powerT == null ? 0 : G.powerT) + dt;   /* v180：开闸后计时，供 powerAdapt() 用 */
  if(G.iframes > 0){
    G.iframes = Math.max(0, G.iframes - dt);
    if(G.iframes === 0 && G.hurtPulse) G.hurtPulse = 0;
  }
  if(G.pantT > 0) G.pantT = Math.max(0, G.pantT - dt);
  updateFade(dt);
  if(G.fade){ updateHud(); return; }   /* 换层的黑场里谁都不动 */
  updateAim(dt);                       /* v196：先算抛物线落点，再让 updatePlayer 冻住脚步 */
  updatePlayer(dt);
  if(G.doorOpen && G.doorK < 1) G.doorK = Math.min(1, G.doorK + dt * 1.05);   /* v179：约 0.95s 转开，看得清 */
  updateHunter(dt);
  updateDean(dt);
  updateGhosts(dt);
  updateDoors(dt);                     /* v211：普通门走近开、走开关 */
  updatePuffs(dt);
  updateShots(dt);                     /* v196：空中的粉笔飞完 → 落地出声 */
  updateItemRespawn(dt);
  updateTriggers();
  updateHorror(dt);
  updateTension(dt);
  updateGuide();
  updateHud();
}

/* ---------- 玩家 ---------- */
function updateItemRespawn(dt){
  /* 教室讲台那盒粉笔：拿空之后过一会儿又会有几支，粉笔不是无限的，得回来拿 */
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it.taken && it.rest > 0){
      it.restT -= dt;
      if(it.restT <= 0){ it.taken = false; it.restT = it.rest; }
    }
  }
}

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

/* v225：不显示电池电量条——快没电时手电的光偶尔闪一下、并随着电量见底逐渐变暗。
   G.batLowK 0..1（0=正常，1=快耗尽）；G.bfK 是闪烁瞬间的亮度系数（1=不闪，0.1~0.9=抖一下）。 */
var BAT_LOW = 24;
function batLowK(){ return (P.light && P.bat > 0) ? clamp((BAT_LOW - P.bat) / BAT_LOW, 0, 1) : 0; }
function updateBatFlicker(dt){
  var lk = batLowK();
  G.batLowK = lk;
  if(lk <= 0){ G.bfT = 0; G.bfNext = 0.6 + Math.random() * 1.2; G.bfK = 1; return; }
  if(G.bfT > 0){
    G.bfT -= dt;
    G.bfJit -= dt;
    if(G.bfJit <= 0){
      G.bfJit = 0.03 + Math.random() * 0.055;
      G.bfK = Math.random() < 0.52 ? (0.12 + Math.random() * 0.26) : (0.72 + Math.random() * 0.26);
    }
    if(G.bfT <= 0) G.bfK = 1;
  }else{
    G.bfK = 1;
    if(G.bfNext == null) G.bfNext = 0.5 + Math.random();
    G.bfNext -= dt;
    if(G.bfNext <= 0){
      G.bfT = 0.12 + Math.random() * (0.16 + 0.36 * lk);
      G.bfNext = (0.62 + Math.random() * 1.75) * (1.45 - 0.85 * lk);   /* 电越少闪得越勤 */
      G.bfJit = 0;
    }
  }
}
function batGlowK(){
  var lk = G.batLowK || 0;
  var dim = 1 - 0.60 * lk;                     /* 电越少整体越暗（见底约剩四成亮度） */
  var fl = (G.bfK == null) ? 1 : G.bfK;        /* 偶尔的抖动闪烁 */
  return clamp(dim * fl, 0.06, 1);
}

function updatePlayer(dt){
  updateBatFlicker(dt);
  if(G.climbing) return;
  if(P.dashCd > 0) P.dashCd = Math.max(0, P.dashCd - dt);
  /* v220：残影点老化 */
  for(var ti = DASH_TRAIL.length - 1; ti >= 0; ti--){ DASH_TRAIL[ti].t += dt; if(DASH_TRAIL[ti].t >= DASH_TRAIL[ti].life) DASH_TRAIL.splice(ti, 1); }
  /* v220：闪避冲刺中：本帧只推进冲刺，不走普通移动 */
  if(P.dash) stepDash(dt);
  var ax = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.jx + (input.px || 0);
  var ay = (input.down ? 1 : 0) - (input.up ? 1 : 0) + input.jy + (input.py || 0);
  var len = Math.hypot(ax, ay);
  if(len > 1){ ax /= len; ay /= len; len = 1; }
  if(AIM.on || P.dash){ ax = 0; ay = 0; len = 0; }   /* v196：瞄准里站住不动，P.face 由 updateAim 跟着落点方向走；v220：冲刺中不吃方向输入 */
  if(G.winded && !P.dash){ ax = 0; ay = 0; len = 0; }   /* v225：喘得弯腰撑膝的硬直里推不动 */

  P.moving = len > 0.14 && !G.hiding;
  if(P.moving){
    var nface = Math.atan2(ay, ax), dfc = nface - P.face;
    while(dfc > 3.1416) dfc -= 6.2832;
    while(dfc < -3.1416) dfc += 6.2832;
    /* v222：转向时记下转向前后的朝向与时刻（带时间戳）——0.45s 内「快速往后拉摇杆 + 闪避」要判成后撤步 */
    if(Math.abs(dfc) > 0.30){ if(!P.dirHist) P.dirHist = []; P.dirHist.push({t:G.elapsed, f:P.face}); if(P.dirHist.length > 12) P.dirHist.shift(); }
    P.face = nface;
  }

  P.crouch = !!input.crouch && !(input.run || input.padrun || input.autoRun) && !G.winded;   /* 原地也能蹲：蹲姿是身体动作，不是走得慢 */
  if(P.crouch) G.gcrouch = true;
  /* v178：体力实装 + 防抖。以前 sta<=2 就断跑、回 2 点又立刻接上 → 走/跑动画一帧帧来回切，看着像抽搐。
     现在跑空了要「喘上」：sta<=0.5 记 winded，回到 34 才把 winded 解开，中间 RT 按着也只是走。 */
  if(P.sta <= 0.5 && !G.winded){ G.winded = true; if(typeof AIM !== 'undefined' && AIM.on) chalkAimCancel(); }
  if(G.winded && P.sta >= 34) G.winded = false;
  var wantsRun = !!(input.run || input.padrun || input.autoRun);
  P.run = wantsRun && !G.winded && P.sta > 0 && P.moving && !P.crouch;
  var staK = 0.62 + 0.38 * clamp(P.sta / 100, 0, 1);   /* v225：体力越少跑得越慢（184 → 约 114），不显示体力条靠体感读 */
  var speed = G.hiding ? 0 : (P.run ? 184 * staK : (P.crouch ? 56 : 100));
  if(P.moving && speed > 0){
    slide(P, ax * speed * dt, ay * speed * dt);
    G.gdist = (G.gdist || 0) + speed * dt;
    P.stepAcc += speed * dt;
    var stride = P.run ? 30 : (P.crouch ? 34 : 36);
    /* 蹲着挪是静步：一声都不出（噪声值也还是 0）；站着走、跑才有脚步声 */
    if(P.stepAcc > stride){ P.stepAcc = 0; if(!P.crouch) SND.step(P.run); }
    /* v178：步态相位改成连续累计——走↔跑↔蹲切换时不再按「绝对时间×速度」重算，动画帧不会跳 */
    P.animPh = (P.animPh || 0) + (P.run ? 11.4 * staK : (P.crouch ? 6.6 : 7.4)) * dt;
  }else{
    P.stepAcc = 0;
  }

  if(P.sta <= 0.5 && !G.pantT){
    G.pantT = 9;
    toast('喘、喘不上气了……', 2.2);
  }
  if(P.run) P.sta = Math.max(0, P.sta - 22 * dt);
  else {
    /* v216：教导主任的恶臭里体力回复减半 */
    var stinkK = (DEAN.floor === G.floor && Math.hypot(P.x - DEAN.x, P.y - DEAN.y) < DEAN_STINK_R) ? 0.5 : 1;
    P.sta = Math.min(100, P.sta + (G.winded ? 16 : 10) * stinkK * dt);
  }
  if(P.sta > 34) G.winded = false;
  /* v225：气喘吁吁的黄色呼吸遮罩强度（跟着 winded 淡入淡出） */
  G.pantK = clamp((G.pantK || 0) + (G.winded ? 5.5 : -2.6) * dt, 0, 1);

  /* 蹲着走是静步：鞋底蹭地，她基本听不见；站着走 v178 从 120 提到 180（听得到范围更大）、跑起来 300 */
  P.noise = G.hiding ? 0 : (P.moving ? (P.run ? 300 : (P.crouch ? 0 : 180)) : 0);

  if(P.light && P.bat > 0) P.bat = Math.max(0, P.bat - 0.62 * dt);   /* v180：1.05→0.62/s，满电约 160 秒（原来 95 秒）掉得太快 */
  if(P.bat <= 0 && P.light){
    if(spares > 0){ spares--; P.bat = 45; toast('手电灭了——摸出兜里的电池换上，又亮起来。', 2.4); }
    else { P.light = false; toast('手电灭了。', 1.8); }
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
/* PATROL 按楼层定义（FLOORS[*].patrol） */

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

/* ===== 死点：她这一局永远不会掀的那几个躲藏点 =====
   每个房间随机留一两个，规则上完全不掀——玩家只能靠自己摸出来哪个柜子是稳的。
   其余的点她照旧会查，所以"躲进去就安全"这件事只在这些点上成立。 */
var SAFE_SPOT = {};
function hideKey(o){ return o.t + '@' + o.x + ',' + o.y; }
function buildSafeSpots(){
  SAFE_SPOT = {};
  for(var f = 0; f < FLOORS.length; f++){
    var F = FLOORS[f], rooms = F.rooms || [], furn = F.furn || [];
    for(var r = 0; r < rooms.length; r++){
      var room = rooms[r], list = [];
      for(var i = 0; i < furn.length; i++){
        var o = furn[i];
        if(!o.s || !HIDE[o.t]) continue;
        if(o.x < room.x || o.y < room.y || o.x + o.w > room.x + room.w || o.y + o.h > room.y + room.h) continue;
        var k = hideKey(o);
        if(list.indexOf(k) < 0) list.push(k);
      }
      if(!list.length) continue;
      var keep = Math.max(1, Math.round(list.length * 0.34));
      if(list.length > 1) keep = Math.min(keep, list.length - 1);
      /* 洗牌后取前 keep 个当死点 */
      for(var s = list.length - 1; s > 0; s--){
        var j = Math.floor(Math.random() * (s + 1)), t = list[s]; list[s] = list[j]; list[j] = t;
      }
      for(var m = 0; m < keep; m++) SAFE_SPOT[f + '|' + list[m]] = 1;
    }
  }
}

/* 搜索时挑一件她还没翻过的家具，走到它外沿去掀 */
function frontNode(f){
  var cands = [[f.x + (f.w >> 1), f.y + f.h], [f.x + (f.w >> 1), f.y - 1],
               [f.x + f.w, f.y + (f.h >> 1)], [f.x - 1, f.y + (f.h >> 1)],
               [f.x + f.w + 1, f.y + f.h], [f.x - 1, f.y + f.h]];
  for(var i = 0; i < cands.length; i++){
    var c = cands[i];
    if(c[0] < 0 || c[1] < 0 || c[0] >= W || c[1] >= H) continue;
    if(!blocked(c[0], c[1])) return {tx:c[0], ty:c[1]};
  }
  return null;
}
function nearestHideFurn(){
  var best = null, bd = 230;
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(!f.s || !HIDE[f.t]) continue;
    var key = f.t + '@' + f.x + ',' + f.y;
    if(G.peeks[key]) continue;
    if(SAFE_SPOT[G.floor + '|' + key]) continue;   /* 死点：这一局她压根不会掀 */
    var cx = (f.x + f.w / 2) * TILE, cy = (f.y + f.h / 2) * TILE;
    var d = Math.hypot(cx - AI.x, cy - AI.y);
    if(d < bd){ bd = d; best = {kind:f.t, x:cx, y:cy, key:key, node:frontNode(f)}; }
  }
  return best;
}

/* 扫视节拍：慢慢摆到一端 → 停住几秒 → 摆到另一端 → 停住 → 回正；返回 true 表示这一段扫完了 */
function scanTick(o, dt, amp, rate, hold){
  if(o.scanBase == null || o.scanStep == null){ o.scanBase = o.face; o.scanStep = 0; o.scanHold = 0; }
  var tgt = (o.scanStep === 0) ? o.scanBase - amp
          : (o.scanStep === 2) ? o.scanBase + amp
          : (o.scanStep === 4) ? o.scanBase : o.face;
  turnToward(o, tgt, rate, dt);
  if(o.scanStep % 2 === 0){
    if(Math.abs(angDiff(o.face, tgt)) < 0.05){ o.scanStep++; o.scanHold = 0; }
  }else{
    o.scanHold = (o.scanHold || 0) + dt;
    if(o.scanHold >= hold) o.scanStep++;
  }
  if(o.scanStep > 4){ o.scanStep = null; o.scanBase = o.face; return true; }
  return false;
}

/* ===== 逐屋查：找不到人就把这一层每间房挨个走一遍 ===== */
function roomWalkTiles(r){
  var pts = [], cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  for(var y = r.y + 1; y < r.y + r.h - 1; y++){
    for(var x = r.x + 1; x < r.x + r.w - 1; x++){
      if(charAt(x, y) === '#' || solidGrid[y * W + x]) continue;
      pts.push([x, y]);
    }
  }
  if(!pts.length) return [];
  pts.sort(function(a, b){ return Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy); });
  return [pts[0]];   /* 一间房只站一个点：中心附近，扫一眼、掀一下就走 */
}
function beginSweep(){
  var rooms = FLOORS[G.floor] ? FLOORS[G.floor].rooms : [], q = [];
  for(var i = 0; i < rooms.length; i++){
    var pts = roomWalkTiles(rooms[i]);
    for(var k = 0; k < pts.length; k++){
      q.push({x:(pts[k][0] + 0.5) * TILE, y:(pts[k][1] + 0.5) * TILE, room:rooms[i].name});
    }
  }
  q.sort(function(a, b){ return Math.hypot(a.x - AI.x, a.y - AI.y) - Math.hypot(b.x - AI.x, b.y - AI.y); });
  AI.state = 'sweep';
  AI.sweepQ = q; AI.sweepI = 0; AI.sweepPeek = 0; AI.sweepRoom = '';
  AI.path = []; AI.waitT = 0; AI.scanStep = null; AI.scanBase = AI.face;
  AI.target = q.length ? {x:q[0].x, y:q[0].y} : null;
  AI.sweptFloors = [G.floor];
  AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
}
/* 这一层查完：顺着楼梯往楼上走，整栋楼查一圈再回固定路线 */
function startSweepLeave(){
  AI.state = 'sweepWalk';
  AI.sweepQ = []; AI.sweepI = 0;
  AI.path = [];
  var st = FLOORS[G.floor].stair;
  AI.target = {x:(st.x + 0.5) * TILE, y:(st.y + 0.5) * TILE};
  AI.path = findPath(tileOf(AI), {tx:st.x, ty:st.y});
}
function sweepLeaveFloor(){
  AI.sweptFloors = AI.sweptFloors || [AI.floor];
  var next = null;
  for(var i = 0; i < 4; i++){
    var f = (AI.floor + 1 + i) % 4;
    if(AI.sweptFloors.indexOf(f) < 0){ next = f; break; }
  }
  if(next == null){
    /* 整栋查完：回玩家这一层，回到固定巡逻路线 */
    var st0 = FLOORS[G.floor].stair;
    AI.floor = G.floor;
    AI.x = (st0.x + 0.5) * TILE; AI.y = (st0.y + 0.5) * TILE - 26;
    AI.state = 'patrol'; AI.path = []; AI.target = null; AI.waitT = 1.2;
    AI.sweptFloors = null; AI.sweepQ = null; AI.sweepI = 0;
    if(AI.floor === G.floor) toast('她回来了，脚步声停在楼梯口——回到那条老路上继续走。', 3.0);
    updateHud();
    return;
  }
  AI.sweptFloors.push(next);
  if(next === G.floor){
    var st1 = FLOORS[G.floor].stair;
    AI.floor = G.floor;
    AI.x = (st1.x + 0.5) * TILE; AI.y = (st1.y + 0.5) * TILE - 26;
    beginSweep();
    SND.noise(0.35, 'lowpass', 210, 1.8, 0.06, 900);
    return;
  }
  AI.floor = next;
  AI.state = 'sweepOff'; AI.sweepI = 0; AI.sweepT = 2.2; AI.path = [];
  SND.noise(0.32, 'lowpass', 190, 2.0, 0.05, 900);
  updateHud();
}

/* 幽灵走路也吃寻路：直线怼墙会原地磨，看起来整只鬼都在抖 */
function freeTileNear(tx, ty, maxR){
  tx = Math.max(0, Math.min(W - 1, tx | 0)); ty = Math.max(0, Math.min(H - 1, ty | 0));
  if(!blocked(tx, ty)) return { tx:tx, ty:ty };
  var R = maxR || 4;
  for(var r = 1; r <= R; r++){
    for(var dy = -r; dy <= r; dy++){
      for(var dx = -r; dx <= r; dx++){
        var nx = tx + dx, ny = ty + dy;
        if(nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if(!blocked(nx, ny)) return { tx:nx, ty:ny };
      }
    }
  }
  return null;
}
/* 沿 BFS 路线飘向格子 (ttx,tty)：1=到了 0=在路上 -1=到不了/卡住，放弃这个目标 */
function ghostFollow(g, dt, spd, ttx, tty){
  var cx = (ttx + 0.5) * TILE, cy = (tty + 0.5) * TILE;
  if(Math.hypot(cx - g.x, cy - g.y) < 12) return 1;
  var goalKey = ttx + ',' + tty;
  if(g.routeGoal !== goalKey){
    var from = { tx: Math.floor(g.x / TILE), ty: Math.floor(g.y / TILE) };
    g.route = findPath(from, { tx:ttx, ty:tty });
    g.routeGoal = goalKey; g.ri = 0; g.progT = 0; g.lastD = null; g.stuck = 0;
  }
  if(!g.route || !g.route.length) return -1;      /* 走不过去就放弃，绝不贴着墙磨 */
  if(g.ri >= g.route.length) return 1;
  var node = g.route[g.ri];
  var nx = (node[0] + 0.5) * TILE, ny = (node[1] + 0.5) * TILE;
  var nd = Math.hypot(nx - g.x, ny - g.y) || 1;
  if(nd < 5){ g.ri++; return 0; }
  turnToward(g, Math.atan2(ny - g.y, nx - g.x), 2.6, dt);
  slide(g, (nx - g.x) / nd * spd * dt, (ny - g.y) / nd * spd * dt);
  /* 卡住检测：0.8 秒没更靠近这个节点就算撞墙，重新算路；连卡两次就放弃目标 */
  g.progT = (g.progT || 0) + dt;
  if(g.progT > 0.8){
    if(g.lastD != null && Math.abs(g.lastD - nd) < 1.2){
      g.stuck = (g.stuck || 0) + 1;
      g.routeGoal = null; g.route = null;
      if(g.stuck >= 2){ g.stuck = 0; return -1; }
    }else{ g.stuck = 0; }
    g.progT = 0; g.lastD = nd;
  }
  return 0;
}

function updateGhosts(dt){
  var D = DIFF[G.hard] || DIFF.std;
  for(var i = 0; i < GHOSTS.length; i++){
    var g = GHOSTS[i];
    g.bob += dt * 1.5;
    if(g.warm > 0) g.warm = Math.max(0, g.warm - dt);
    /* v181：手电的光也会惊动巡逻的它——光锥扫到（中间没墙挡着），它就僵一下、转头朝光这边飘过来看；
       一直照着（累计 1.5 秒）或者贴脸照（<40px）它才抬手喊人。闪一下就收，它就只是被引过去转两圈（头顶「?」），
       趁它离开巡逻路线那几秒过去 */
    var gLit = false, gLitD = 0;
    if(G.state === 'play' && P.light && P.bat > 0){
      var hK = G.hiding ? 0.34 : 1, hF = G.hiding ? 0.7 : 1;
      var ldx = g.x - P.x, ldy = g.y - P.y; gLitD = Math.hypot(ldx, ldy);
      if(gLitD > 1 && gLitD < 322 * hK){
        var lang = Math.abs(angDiff(Math.atan2(ldy, ldx), P.face));
        if(lang < 0.62 * hF * 0.92 && hasLOS(P.x, P.y, g.x, g.y)) gLit = true;
      }
    }
    if(g.alert > 0){ g.alert = Math.max(0, g.alert - dt); g.litT = 0; g.litSum = 0; continue; }
    if(gLit){
      if(!(g.litT > 0) && !(g.litSum > 0)){
        toast('手电的光扫到巡逻的它了——它僵了一下，转头朝光这边飘过来。', 2.4);
        SND.noise(0.06, 'bandpass', 1900, 0.8, 0.10, 300);
      }
      g.litSum = (g.litSum || 0) + dt; g.litT = 0.5; g.litCool = 0; g.litLure = true;
      g.look = { x: P.x, y: P.y };
      g.lookT = Math.max(g.lookT || 0, 3.0);
      g.pause = 0;
      if(g.litSum > 1.5 || gLitD < 40){ ghostScream(g); g.litSum = 0; continue; }
    }else{
      g.litT = Math.max(0, (g.litT || 0) - dt);
      if(g.litSum > 0){
        g.litCool = (g.litCool || 0) + dt;
        if(g.litCool > 0.9){ g.litSum = 0; g.litCool = 0; }
      }
    }
    /* 被粉笔引开 / 被手电的光引过来：沿路线飘过去看，这段时间它压根不理你 */
    if(g.lookT > 0 && g.look){
      g.lookT -= dt;
      var lx = g.look.x, ly = g.look.y;
      var ld = Math.hypot(lx - g.x, ly - g.y);
      if(ld > 24){
        var lt = freeTileNear(Math.floor(lx / TILE), Math.floor(ly / TILE), 3);
        var lr = lt ? ghostFollow(g, dt, g.spd + 26, lt.tx, lt.ty) : -1;
        if(lr === 1 || lr === -1){
          /* 到了、或者根本过不去：就在那儿转着看，别贴着墙抖 */
          g.lookT = Math.min(g.lookT, 1.4);
          g.face += dt * 1.05;
        }
      }else{
        g.face += dt * 1.05;   /* 到了就在那儿转着看 */
      }
      if(g.lookT <= 0){ g.look = null; g.routeGoal = null; g.route = null; g.litLure = false; }
      continue;
    }
    /* 视野：窄，而且短——贴得走近它才看得见 */
    var dx = P.x - g.x, dy = P.y - g.y, d = Math.hypot(dx, dy);
    g.range = 96 * D.sight;   /* 幽灵看得近：只有两格多一点 */
    /* v178：开闸后灯全亮，躲在桌下/长椅下也不再躲得过巡逻幽灵 */
    var gHideOk = G.hiding && !(G.fused && (G.hideKind === 'desk' || G.hideKind === 'bench'));
    if(!gHideOk && G.state === 'play' && d < g.range){
      var ang = Math.atan2(dy, dx);
      var dif = Math.abs(((ang - g.face + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if(dif < 0.62 && hasLOS(g.x, g.y, P.x, P.y)){ ghostScream(g); continue; }
    }
    /* 巡逻：慢，飘 */
    var tgt = g.path[g.pi];
    var tx = (tgt[0] + 0.5) * TILE, ty = (tgt[1] + 0.5) * TILE;
    var ad = Math.hypot(tx - g.x, ty - g.y) || 1;
    if(ad < 14){
      /* 到观察点：停住、左右各扫两次，扫完才转身飘向下一个点 */
      if(g.pause > 0){
        g.pause -= dt;
        /* 分段扫视：慢慢转到一端 → 停 2.2 秒 → 再转到另一端 → 停 2.2 秒 → 回正 */
        if(scanTick(g, dt, 0.70, 0.50, 2.2)){
          /* 扫完把控制权交回下面的 else 分支（它会推进到下一个点并重新给 pause） */
          g.scanStep = null; g.scanBase = g.face; g.pause = 0;
        }
      } else {
        g.pi = (g.pi + 1) % g.path.length;
        g.pause = 16; g.scanStep = 0; g.scanHold = 0; g.scanBase = g.face;
      }
    } else {
      var mv = ghostFollow(g, dt, g.spd, tgt[0], tgt[1]);
      if(mv === -1){
        /* 这个观察点走不到（被家具或墙挡死）：直接换下一个，不在原地挣扎 */
        g.pi = (g.pi + 1) % g.path.length;
        g.pause = 0; g.scanStep = null;
      }
    }
  }
}
/* 它不咬人：抬手一喊，整层的鬼老师都被叫过来 */
function ghostScream(g){
  g.alert = 1.6; g.warm = 6.0;
  g.look = null; g.lookT = 0; g.litSum = 0; g.litT = 0; g.litLure = false;   /* 喊完了就不再被光/声牵着走，回巡逻 */
  G.alarm = 2.8;
  SND.noise(0.55, 'bandpass', 700, 2.4, 0.13, 240);
  toast('它没有扑上来——它只是抬手朝楼道喊了一声。', 3.0);
  noiseAt(g.x, g.y, 460);
  if(AI.state !== 'chase'){
    if(AI.floor !== G.floor){
      /* 她不在这一层：警报只让她开始爬楼，不许直接出现在幽灵身边 */
      AI.state = 'investigate'; AI.target = null; AI.path = [];
      AI.followT = 3.4;
    }else{
      AI.state = 'chase';
      AI.target = { x:P.x, y:P.y };
      AI.lastSeen = { x:P.x, y:P.y };
      AI.path = []; AI.sight = Math.max(AI.sight, 0.85);
    }
  }
}

function updateHunter(dt){
  /* 她不在这一层：先不管，过几秒才顺着楼梯摸上来 */
  if(AI.floor !== G.floor){
    /* 她正在别的楼层一间间推门查：玩家只听得见远处的桌椅声 */
    if(AI.state === 'sweepOff'){
      AI.sweepT -= dt;
      if(AI.sweepT <= 0){
        AI.sweepI++;
        var roomsOff = (FLOORS[AI.floor] || {rooms:[]}).rooms.length;
        if(AI.sweepI >= roomsOff){ sweepLeaveFloor(); }
        else{
          AI.sweepT = 1.5 + Math.random() * 0.9;
          SND.noise(0.30, 'lowpass', 170 + Math.random() * 140, 1.7, 0.05, 900);
        }
      }
      return;
    }
    if(AI.followT > 0){
      AI.followT -= dt;
      if(AI.followT <= 0){
        var dfa = G.floor - AI.floor;
        if(Math.abs(dfa) > 1){
          /* 隔着不止一层：先在中间那层的楼梯上走，声音会透过楼板传下来 */
          AI.floor += dfa > 0 ? 1 : -1;
          AI.followT = 2.2;
          SND.noise(0.25, 'lowpass', 220, 1.4, 0.05, 900);
          updateHud();
          return;
        }
        AI.floor = G.floor;
        var st2 = FLOORS[G.floor].stair;
        AI.x = (st2.x + 0.5) * TILE;
        AI.y = (st2.y + 0.5) * TILE - 26;
        AI.state = 'investigate'; AI.target = {x:P.x, y:P.y}; AI.path = [];
        AI.sight = 0;
      }
    }
    return;
  }
  /* v180：开闸缓冲第一步——刚被灯晃到：定在原地、看不见也听不见，sight 飞快掉光 */
  if(AI.dazzleT > 0){
    AI.dazzleT = Math.max(0, AI.dazzleT - dt);
    AI.sight = Math.max(0, AI.sight - dt * 1.8);
    AI.path = [];
    AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
    if(AI.dazzleT === 0) toast('她的眼睛适应了灯光——从现在起她看得更远、更宽。', 2.8);
    return;
  }
  var D = DIFF[G.hard] || DIFF.std;
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);
  var lit = P.light && P.bat > 0;
  var sightMul = D.sight;
  var adK = powerAdapt();   /* v180：0=关闸档 … 1=全亮档（开闸后慢慢适应到这里） */
  /* v178：总闸改成「开闸」——闸合上灯全亮，她看得更远（视距×1.42）、视野更宽（±54° 而不是 ±35°）；
     关着闸（默认）整层黑，只有手电那一束亮，她基本靠听和贴身认人。v180 起这两项按 adK 渐进吃满 */
  if(G.fused) sightMul *= (1 + 0.42 * adK);
  /* 开闸后灯全亮：躲在桌下 / 长椅下不再算藏好，她会像看见站着的人一样看见你 */
  var hideOk = G.hiding && !(G.fused && (G.hideKind === 'desk' || G.hideKind === 'bench'));
  var range = hideOk ? (G.hideSafe || 30) : (lit ? 340 * sightMul : 180 * sightMul);
  AI.range = range;

  /* 躲在里面也会被掀开：它贴到这个距离就完了 */
  if(hideOk && d < (G.hideSafe || 30)){
    G.hiddenCaught = true;
    G.touchHiddenAt = 1;
    hitPlayer('hide');
    return;
  }
  var ang = Math.abs(angDiff(Math.atan2(P.y - AI.y, P.x - AI.x), AI.face));
  var inAngle = ang < (0.62 + 0.33 * adK) || d < 34;   /* v180：±35.5° → ±54.4° 随 adK 展开 */
  var sees = d < range && inAngle && hasLOS(AI.x, AI.y, P.x, P.y);

  if(sees){
    AI.sight += dt * (2.4 - 1.2 * Math.min(1, d / 520)) * (hideOk ? 0.5 : 1);
  }else{
    AI.sight -= dt * 0.9;
  }
  AI.sight = clamp(AI.sight, 0, 1.5);

  /* v178：手电的光真会惊动她——光锥扫到她身上（而且中间没被墙挡住），她就知道那边有光，过来看；
     站着不动只是被扫到也会迅速警觉（sight 涨得比正常看见快） */
  if(AI.litT > 0) AI.litT = Math.max(0, AI.litT - dt);
  if(lit && AI.state !== 'chase' && !hideOk){
    var bdx = AI.x - P.x, bdy = AI.y - P.y, bd = Math.hypot(bdx, bdy);
    if(bd < 330 && bd > 1){
      var bang = Math.abs(angDiff(Math.atan2(bdy, bdx), P.face));
      if(bang < 0.56 && hasLOS(P.x, P.y, AI.x, AI.y)){
        if(!(AI.litT > 0)){
          toast('手电的光扫到她了——她朝这边抬起头。', 2.4);
          SND.stinger();
        }
        AI.litT = 1.4;
        AI.sight = Math.min(1.5, AI.sight + dt * 1.7);
        if(AI.state !== 'investigate' || !AI.target || Math.hypot(AI.target.x - P.x, AI.target.y - P.y) > 60){
          AI.state = 'investigate';
          AI.target = {x:P.x, y:P.y};
          AI.path = [];
        }
      }
    }
  }

  if(AI.sight >= 1 && AI.state !== 'chase'){
    AI.state = 'chase'; AI.lostT = 0; AI.chaseT = 0; AI.path = [];
    AI.sweptFloors = null; AI.sweepQ = null; AI.sweepI = 0; AI.sweepPeek = 0;
    AI.lastSeen = {x:P.x, y:P.y};
    onSpotted();
  }

  /* 听觉：墙那边的脚步 */
  AI.hearT -= dt;
  if(AI.hearT <= 0 && P.noise > 0 && AI.state !== 'chase'){
    AI.hearT = 0.42;
    if(d < P.noise * 1.1 * D.hear){
      AI.state = 'investigate';
      AI.target = {x:P.x + (Math.random() - 0.5) * 60, y:P.y + (Math.random() - 0.5) * 60};
      AI.path = [];
    }
  }

  var speed = 92 * D.spd;
  if(AI.state === 'chase'){
    speed = 158 * (0.94 + 0.10 * D.spd);
    AI.chaseT = (AI.chaseT || 0) + dt;
    if(sees){ AI.lostT = 0; AI.lastSeen = {x:P.x, y:P.y}; AI.sight = 1.2; }
    else { AI.lostT += dt; }
    /* 追累了：连追 7 秒还没逮住，她得停下来喘一口气，玩家才有活路 */
    if(AI.lostT > 2.3 || AI.chaseT > 7){
      AI.state = 'search'; AI.target = AI.lastSeen ? {x:AI.lastSeen.x, y:AI.lastSeen.y} : {x:P.x, y:P.y}; AI.path = []; AI.waitT = 3.5;
      AI.chaseT = 0;
    }
    AI.think -= dt;
    if(AI.think <= 0 && AI.lastSeen){
      AI.think = 0.3;
      AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.lastSeen.x / TILE), ty:Math.floor(AI.lastSeen.y / TILE)});
    }
  }else if(AI.state === 'investigate'){
    speed = 126 * D.spd;
    if(!AI.path.length && AI.target) AI.path = findPath(tileOf(AI), {tx:Math.floor(AI.target.x / TILE), ty:Math.floor(AI.target.y / TILE)});
    if(AI.target && Math.hypot(AI.x - AI.target.x, AI.y - AI.target.y) < 26){ AI.state = 'search'; AI.waitT = 2.6; AI.path = []; }
  }else if(AI.state === 'search'){
    speed = 118 * D.spd;
    if(AI.peeking){
      /* 她不信"没人"：挨个掀开柜子和桌面看一眼才肯走 */
      if(AI.peekT < 0){
        if(!AI.path.length) AI.peekT = 0.85;
      }else{
        AI.peekT -= dt;
        AI.face += dt * 1.9;
        if(AI.peekT <= 0){
          if(G.hiding && G.hideKind === AI.peeking && AI.peekAt &&
             Math.hypot(P.x - AI.peekAt.x, P.y - AI.peekAt.y) < 56){
            G.hiddenCaught = true; G.touchHiddenAt = 1; startExec(); return;
          }
          if(AI.peekKey) G.peeks[AI.peekKey] = 1;
          AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
          AI.waitT = 0.7 + Math.random() * 1.1;
        }
      }
    }else{
      AI.waitT -= dt;
      if(AI.waitT <= 0){
        var cab = nearestHideFurn();
        if(cab && Math.random() < 0.8 * D.peek){
          AI.peeking = cab.kind; AI.peekAt = {x:cab.x, y:cab.y}; AI.peekKey = cab.key;
          AI.peekT = -1;
          AI.path = cab.node ? findPath(tileOf(AI), cab.node) : [];
          if(!AI.path.length){
            AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
            AI.sight = 0; beginSweep();
          }
        }else{
          AI.sight = 0; beginSweep();
        }
      }
      /* 站着找人的时候才左右张望；要是还在走路就交给上面的「朝前看」逻辑，别一边走一边晃 */
      if(!AI.path.length) AI.face += dt * 1.5 * Math.sin(G.elapsed * 1.7);
    }
  }else if(AI.state === 'sweepWalk'){
    /* 这一层没找到人：顺着楼梯上楼，一层层查过去 */
    speed = 120 * D.spd;
    if(!AI.path.length){
      if(AI.target && Math.hypot(AI.x - AI.target.x, AI.y - AI.target.y) < 40){ sweepLeaveFloor(); }
      else{
        AI.path = AI.target ? findPath(tileOf(AI), {tx:Math.floor(AI.target.x / TILE), ty:Math.floor(AI.target.y / TILE)}) : [];
        if(!AI.path.length) sweepLeaveFloor();
      }
    }
  }else if(AI.state === 'sweep'){
    /* 逐屋查：一间一间推门进去，站定左右扫一遍、顺手掀开能藏人的柜子 */
    speed = 106 * D.spd;
    if(AI.peeking){
      if(AI.peekT < 0){
        if(!AI.path.length) AI.peekT = 0.85;
      }else{
        AI.peekT -= dt;
        AI.face += dt * 1.9;
        if(AI.peekT <= 0){
          if(G.hiding && G.hideKind === AI.peeking && AI.peekAt &&
             Math.hypot(P.x - AI.peekAt.x, P.y - AI.peekAt.y) < 56){
            G.hiddenCaught = true; G.touchHiddenAt = 1; startExec(); return;
          }
          if(AI.peekKey) G.peeks[AI.peekKey] = 1;
          AI.peeking = null; AI.peekAt = null; AI.peekKey = null;
          AI.waitT = 0.5 + Math.random() * 0.6;
        }
      }
    }else if(AI.path.length){
      /* 移动统一处理 */
    }else if(AI.waitT > 0){
      AI.waitT -= dt;
      if(scanTick(AI, dt, 0.70, 1.20, 0.9)){ AI.waitT = 0; AI.sweepPeek = 1; }
    }else if(AI.sweepPeek){
      AI.sweepPeek = 0;
      var cab2 = nearestHideFurn();
      /* 你正躲着的时候她更不信这间房是空的：掀柜子的概率拉高 */
      if(cab2 && Math.random() < (G.hiding ? 0.95 : 0.72) * D.peek){
        AI.peeking = cab2.kind; AI.peekAt = {x:cab2.x, y:cab2.y}; AI.peekKey = cab2.key; AI.peekT = -1;
        AI.path = cab2.node ? findPath(tileOf(AI), cab2.node) : [];
        if(!AI.path.length){ AI.peeking = null; AI.peekAt = null; AI.peekKey = null; }
      }
    }else if(AI.sweepI >= (AI.sweepQ ? AI.sweepQ.length : 0)){
      startSweepLeave();
    }else{
      var tq = AI.sweepQ[AI.sweepI++];
      AI.sweepRoom = tq.room;
      AI.target = {x:tq.x, y:tq.y};
      AI.path = findPath(tileOf(AI), {tx:Math.floor(tq.x / TILE), ty:Math.floor(tq.y / TILE)});
      if(!AI.path.length) AI.waitT = 0.35;
    }
  }else{
    /* 巡逻：沿固定路线走，到观察点停下、左右扫视两次，再转身继续走 */
    if(AI.path.length){
      /* 移动在下面统一处理 */
    }else if(AI.waitT > 0){
      AI.waitT -= dt;
      /* 分段扫视：慢慢转到一端 → 停住 2.6 秒 → 再慢慢转到另一端 → 停 2.6 秒 → 回正 */
      if(scanTick(AI, dt, 0.78, 0.55, 2.6)){ AI.waitT = 0; }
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
    if(AI.state === 'chase'){
      turnToward(AI, Math.atan2(vy, vx), 5.0, dt);
    }else{
      /* v175：走路时的视线 = 沿路径折线往前 200px（约 5 格）那个点的方向，拐弯 17° 以内不跟，
         要转就按 4 rad/s 匀速转到位再定住。直走廊 / 缓弯里视野锥纹丝不动，只有路线真的拐了才转；
         以前是盯着脚下这一格的中心逐格 turnToward，A* 一格一格的楼梯状路径会把视野锥甩得来回抖 */
      var rem = 200, px2 = AI.x, py2 = AI.y;
      for(var k2 = 0; k2 < AI.path.length; k2++){
        var qx2 = (AI.path[k2][0] + 0.5) * TILE, qy2 = (AI.path[k2][1] + 0.5) * TILE;
        var ddx = qx2 - px2, ddy = qy2 - py2, dd0 = Math.hypot(ddx, ddy);
        if(dd0 >= rem){ px2 += ddx / dd0 * rem; py2 += ddy / dd0 * rem; rem = 0; break; }
        rem -= dd0; px2 = qx2; py2 = qy2;
      }
      var tgt = Math.atan2(py2 - AI.y, px2 - AI.x);
      if(Math.abs(angDiff(tgt, AI.face)) > 0.30) turnToward(AI, tgt, 4.0, dt);
    }
    if(l < 5){
      AI.path.shift();
      if(!AI.path.length){
        if(AI.state === 'patrol'){ AI.waitT = 30; AI.scanStep = 0; AI.scanHold = 0; AI.scanBase = AI.face; AI.patrolI++; }
        else if(AI.state === 'search'){ AI.waitT = Math.max(AI.waitT, 1.5); }
        else if(AI.state === 'sweep'){ AI.waitT = 30; AI.scanStep = 0; AI.scanHold = 0; AI.scanBase = AI.face; }
      }
    }
  }

  /* 抓到你 */
  var d2 = Math.hypot(P.x - AI.x, P.y - AI.y);
  if(d2 < 26 && !G.climbing && G.state === 'play') hitPlayer('chase');
}

function updateDean(dt){
  if(G.state !== 'play') return;
  if(DEAN.floor !== G.floor) return;
  var f = FLOORS[G.floor], dp = (f && f.dpatrol) || [];
  if(!dp.length) return;
  if(DEAN.cd > 0) DEAN.cd = Math.max(0, DEAN.cd - dt);
  var D = DIFF[G.hard] || DIFF.std;
  var dx = P.x - DEAN.x, dy = P.y - DEAN.y, d = Math.hypot(dx, dy) || 1;
  var lit = P.light && P.bat > 0;

  /* 恶臭光环：150px 内开始泛绿，体力回复减半 */
  var inStink = d < DEAN_STINK_R;
  DEAN.stink += ((inStink ? 1 : 0) - DEAN.stink) * Math.min(1, dt * 3.0);
  if(inStink && !DEAN._stinkSaid){ DEAN._stinkSaid = 1; toast('一股酸腐的恶臭扑面而来——他就在附近。', 2.6, 1); }
  if(!inStink && d > DEAN_STINK_R + 70) DEAN._stinkSaid = 0;

  /* —— 圆规动作状态机：站定盯着你 → 举过头顶（0.55s）→ 一针扎下 → 收手硬直（0.85s） —— */
  if(DEAN.state === 'stabWind' || DEAN.state === 'stabHit' || DEAN.state === 'stabRec'){
    DEAN.stabT += dt;
    DEAN.spd *= 0.8;
    if(DEAN.state === 'stabWind'){
      DEAN.face += clamp(angDiff(Math.atan2(dy, dx), DEAN.face), -3.4 * dt, 3.4 * dt);
      if(DEAN.stabT >= 0.55){ DEAN.state = 'stabHit'; DEAN.stabT = 0; DEAN.stabDone = false; try{ SND.growl(); }catch(e){} }
    }else if(DEAN.state === 'stabHit'){
      if(!DEAN.stabDone && DEAN.stabT >= 0.125){
        DEAN.stabDone = true;
        var dd = Math.hypot(P.x - DEAN.x, P.y - DEAN.y);
        var fa = Math.abs(angDiff(Math.atan2(P.y - DEAN.y, P.x - DEAN.x), DEAN.face));
        try{ SND.noise(0.18, 'highpass', 1600, 1.2, 0.20); }catch(e){}
        if(G.iframes <= 0 && G.state === 'play'){
          if(!G.hiding && dd < 68 && fa < 1.05) hitPlayer('stab', 'dean');
          else if(G.hiding && dd < 52) hitPlayer('hide', 'dean');
        }
      }
      if(DEAN.state === 'stabHit' && DEAN.stabT >= 0.30){ DEAN.state = 'stabRec'; DEAN.stabT = 0; }
    }else{ /* stabRec */
      DEAN.face += clamp(angDiff(Math.atan2(dy, dx), DEAN.face), -1.5 * dt, 1.5 * dt);
      if(DEAN.stabT >= 0.85){
        DEAN.stabT = 0; DEAN.path = []; DEAN.waitT = 1.4;
        DEAN.state = (d < 230 && hasLOS(DEAN.x, DEAN.y, P.x, P.y)) ? 'chase' : 'search';
      }
    }
    return;
  }

  /* —— 视野：比女鬼近、比女鬼窄，但开闸后也会变长 —— */
  var adK = powerAdapt();
  var range = (lit ? 300 : 210) * D.sight * (1 + 0.18 * adK);
  if(G.fused) range *= 1.12;
  DEAN.range = range;
  var sees = false;
  if(!G.hiding){
    var ang = Math.abs(angDiff(Math.atan2(dy, dx), DEAN.face));
    sees = d < range && ang < 0.62 && hasLOS(DEAN.x, DEAN.y, P.x, P.y);
  }
  if(sees) DEAN.sight += dt * (2.3 - 1.1 * Math.min(1, d / 520));
  else DEAN.sight -= dt * 0.85;
  DEAN.sight = clamp(DEAN.sight, 0, 1.5);

  /* 手电扫到他：他知道那边有人，过来看 */
  if(DEAN.litT > 0) DEAN.litT = Math.max(0, DEAN.litT - dt);
  if(lit && DEAN.state !== 'chase' && !G.hiding){
    var bdx = DEAN.x - P.x, bdy = DEAN.y - P.y, bd = Math.hypot(bdx, bdy);
    if(bd < 320 && bd > 1){
      var bang = Math.abs(angDiff(Math.atan2(bdy, bdx), P.face));
      if(bang < 0.56 && hasLOS(P.x, P.y, DEAN.x, DEAN.y)){
        if(!(DEAN.litT > 0)){ toast('手电的光扫到了他——那张巨口慢慢咧开了。', 2.4); SND.stinger(); }
        DEAN.litT = 1.4;
        DEAN.sight = Math.min(1.5, DEAN.sight + dt * 1.5);
        if(DEAN.state === 'patrol' || DEAN.state === 'search'){
          DEAN.state = 'investigate'; DEAN.target = {x:P.x, y:P.y}; DEAN.path = []; DEAN.waitT = 0;
        }
      }
    }
  }

  if(DEAN.sight >= 1 && DEAN.state !== 'chase'){
    DEAN.state = 'chase'; DEAN.lostT = 0; DEAN.chaseT = 0; DEAN.path = [];
    DEAN.lastSeen = {x:P.x, y:P.y};
    onSpotted();
  }

  /* 听觉：墙那边的脚步（没女鬼灵） */
  DEAN.hearT -= dt;
  if(DEAN.hearT <= 0 && P.noise > 0 && DEAN.state !== 'chase'){
    DEAN.hearT = 0.5;
    if(d < P.noise * 1.0 * D.hear){
      DEAN.state = 'investigate';
      DEAN.target = {x:P.x + (Math.random() - 0.5) * 50, y:P.y + (Math.random() - 0.5) * 50};
      DEAN.path = []; DEAN.waitT = 0;
    }
  }

  /* —— 状态行为 —— */
  var speed = 62;
  if(DEAN.state === 'chase'){
    speed = 112 * (0.90 + 0.10 * D.spd);
    DEAN.chaseT += dt;
    if(sees){ DEAN.lostT = 0; DEAN.lastSeen = {x:P.x, y:P.y}; DEAN.sight = 1.2; }
    else DEAN.lostT += dt;
    /* 贴到 52px：站定举圆规 */
    if(DEAN.cd <= 0 && d < 52 && !G.hiding && hasLOS(DEAN.x, DEAN.y, P.x, P.y)){
      DEAN.state = 'stabWind'; DEAN.stabT = 0; DEAN.path = []; DEAN.cd = 0.5;
      DEAN.face = Math.atan2(dy, dx);
      return;
    }
    if(DEAN.lostT > 2.4 || DEAN.chaseT > 9){
      DEAN.state = 'search'; DEAN.target = DEAN.lastSeen ? {x:DEAN.lastSeen.x, y:DEAN.lastSeen.y} : {x:P.x, y:P.y};
      DEAN.path = []; DEAN.waitT = 2.8; DEAN.chaseT = 0;
    }
    DEAN.think -= dt;
    if(DEAN.think <= 0 && DEAN.lastSeen){
      DEAN.think = 0.32;
      DEAN.path = findPath(tileOf(DEAN), {tx:Math.floor(DEAN.lastSeen.x / TILE), ty:Math.floor(DEAN.lastSeen.y / TILE)});
    }
    /* 躲桌子底下也没用：他走到跟前会直接把桌布一掀 */
    if(G.hiding && d < 46){ G.hiddenCaught = true; G.touchHiddenAt = 1; hitPlayer('hide', 'dean'); return; }
  }else if(DEAN.state === 'investigate'){
    speed = 96;
    if(DEAN.target){
      if(!DEAN.path.length){
        DEAN.path = findPath(tileOf(DEAN), {tx:Math.floor(DEAN.target.x / TILE), ty:Math.floor(DEAN.target.y / TILE)});
        if(!DEAN.path.length){ DEAN.state = 'search'; DEAN.waitT = 1.6; }
      }
    }else DEAN.state = 'patrol';
  }else if(DEAN.state === 'search'){
    speed = 84;
    if(!DEAN.path.length){
      DEAN.waitT -= dt;
      DEAN.face += dt * 1.9 * Math.sin(G.elapsed * 2.3);
      if(DEAN.waitT <= 0){ DEAN.sight = 0; DEAN.state = 'patrol'; DEAN.path = []; DEAN.waitT = 0.3; }
    }
  }else{
    /* 巡逻：沿 dpatrol 检查点慢吞吞地晃，到点停下来嗅两下 */
    if(!DEAN.path.length){
      if(DEAN.waitT > 0){
        DEAN.waitT -= dt;
        DEAN.face += dt * 1.2 * Math.sin(G.elapsed * 1.5);
      }else{
        var wp = dp[DEAN.pi % dp.length];
        var wx = (wp[0] + 0.5) * TILE, wy = (wp[1] + 0.5) * TILE;
        if(Math.abs(wx - DEAN.x) < 22 && Math.abs(wy - DEAN.y) < 22){
          DEAN.pi++; DEAN.waitT = 1.6 + Math.random() * 1.6;
        }else{
          var pth = findPath(tileOf(DEAN), {tx:wp[0], ty:wp[1]});
          if(pth.length){ DEAN.path = pth; DEAN.pi++; }
          else { DEAN.pi++; DEAN.waitT = 0.35; }
        }
      }
    }
  }

  /* 沿路径走 */
  var moved = 0;
  if(DEAN.path.length){
    var node = DEAN.path[0];
    var tx2 = (node[0] + 0.5) * TILE, ty2 = (node[1] + 0.5) * TILE;
    var vx = tx2 - DEAN.x, vy = ty2 - DEAN.y, l = Math.hypot(vx, vy) || 1;
    var stepLen = Math.min(l, speed * dt);
    DEAN.x += vx / l * stepLen; DEAN.y += vy / l * stepLen;
    moved = stepLen;
    if(DEAN.state === 'chase') turnToward(DEAN, Math.atan2(P.y - DEAN.y, P.x - DEAN.x), 4.2, dt);
    else turnToward(DEAN, Math.atan2(vy, vx), 3.4, dt);
    if(l < 5){
      DEAN.path.shift();
      if(!DEAN.path.length && DEAN.state === 'patrol') DEAN.waitT = 1.5 + Math.random() * 1.5;
    }
  }
  var inst = moved / Math.max(dt, 0.001);
  DEAN.spd += (inst - DEAN.spd) * Math.min(1, dt * 8);
  DEAN.walkPh = ((DEAN.walkPh || 0) + dt * (0.5 + 0.95 * clamp(DEAN.spd / 110, 0, 1))) % 1;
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
function setScrT(ctx){ ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
/* 地面投影矩阵：世界 (x,y) → 屏幕 (x + SX*y - cam.x, y - cam.y)。铺在地上的东西（光斑/视野锥/影子/圈）都在这层画 */
function setFloorT(ctx){ ctx.setTransform(dpr, 0, SX * dpr, dpr, -cam.x * dpr, -cam.y * dpr); }
/* 广告牌矩阵：直立的角色/道具按脚点 wy 投影到 (x + SX*wy, y)，本身不剪切——人永远站得直 */
function setBillT(ctx, wy){ ctx.setTransform(dpr, 0, 0, dpr, (SX * wy - cam.x) * dpr, -cam.y * dpr); }

function render(){
  var ctx = mainCtx;
  if(G.state === 'exec'){
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    drawExec(ctx);
    return;
  }
  /* v211：虚拟视口 —— 把逻辑视口按 VZ 缩小、dpr 同步放大（输出像素数不变），整条渲染管线照原样跑即完成镜头拉近 */
  var _rw = vw, _rh = vh, _rd = dpr;
  if(VZ > 1.001){ vw = _rw / VZ; vh = _rh / VZ; dpr = _rd * VZ; }
  /* 允许相机略微越界：地图边缘的房间（尤其校门）不会顶到屏幕最底、被触屏按钮挡住
     v203：相机 x 跟着投影后的玩家位置走，世界宽是投影后的 PW = WW + SX*WH */
  var OVERX = Math.min(150, vw * 0.18), OVERY = Math.min(150, vh * 0.18);
  var pcx = projX(P.x, P.y);
  var cx = (PW <= vw) ? (PW - vw) / 2 : clamp(pcx - vw / 2, -OVERX, PW - vw + OVERX);
  var cy = (WH <= vh) ? (WH - vh) / 2 : clamp(P.y - vh / 2, -OVERY, WH - vh + OVERY);
  cam.x = cx; cam.y = cy;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  /* 地图边界外露出来的那一条：跟世界底图同色（以前是页面噪点底，看着像破了个洞） */
  ctx.fillStyle = '#05080c'; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(-cx, -cy);
  /* 烘焙好的整张地图（地面/墙/静态物都已是斜俯视投影） */
  ctx.drawImage(worldCv, 0, 0, PW, WH);
  ctx.restore();

  /* 天花板上的灯罩：挂在所有实体下面（人可以走到灯的"前面"），原来烘在底图里，现在按投影抬到半空 */
  setScrT(ctx);
  drawLampHood(ctx);

  /* ---- 地面层：在斜俯视矩阵下用世界坐标画，圆形光斑自动压成斜椭圆 ---- */
  setFloorT(ctx);
  drawLampGlow(ctx);
  drawFloorFx(ctx);
  drawPuffs(ctx);

  /* ---- 排序表：按"脚底"的 y 从远到近，墙块 / 门 / 家具 / 椅子 / 角色 / 道具 ---- */
  var list = [];
  var i, j;
  for(i = 0; i < wallDraw.length; i++) list.push(wallDraw[i]);
  for(i = 0; i < doorDraw.length; i++) list.push(doorDraw[i]);
  for(i = 0; i < furnDraw.length; i++) list.push(furnDraw[i]);
  for(i = 0; i < propDraw.length; i++) list.push(propDraw[i]);
  for(j = 0; j < items.length; j++){
    var it = items[j];
    if(!it.taken) list.push({ kind:'item', ref:it, base:it.y + 2 });
  }
  for(j = 0; j < STASH.length; j++){
    var stq = STASH[j], tq = Math.floor(stq.x / TILE), uq = Math.floor(stq.y / TILE), bq = (uq + 1) * TILE + 0.5;
    for(i = 0; i < FURN.length; i++){
      var fw2 = FURN[i];
      if(FURN_H[fw2.t] && tq >= fw2.x && tq < fw2.x + fw2.w && uq >= fw2.y && uq < fw2.y + fw2.h){ bq = (fw2.y + fw2.h) * TILE + 1; break; }
    }
    list.push({ kind:'stash', ref:stq, base:bq });
  }
  for(i = 0; i < GHOSTS.length; i++) list.push({ kind:'ghost', ref:GHOSTS[i], base:GHOSTS[i].y - 2 });
  list.push({ kind:'player', base:P.y + 9 });
  list.push({ kind:'hunter', base:AI.y + 10 });
  if(DEAN.floor === G.floor && G.state !== 'winanim') list.push({ kind:'dean', base:DEAN.y + 10 });
  list.sort(function(x1, x2){ return x1.base - x2.base; });

  for(var k = 0; k < list.length; k++){
    var e = list[k];
    if(e.kind === 'box'){                       /* 墙块 / 门洞 / 校门 / 门框 */
      setScrT(ctx); drawBoxSprite(ctx, e.sp, e.x, e.y);
    }else if(e.kind === 'leaf'){                /* 铁门门板（动态转开） */
      setScrT(ctx); drawDoorL(ctx, e.x, e.y);
    }else if(e.kind === 'dleaf'){               /* v211：普通木门门扇（走近自动开合） */
      setScrT(ctx); drawDoorLeaf(ctx, e);
    }else if(e.kind === 'prop'){                /* 椅子 */
      setScrT(ctx); drawProp(ctx, e);
    }else if(e.kind === 'furn'){                /* 家具 */
      setScrT(ctx); drawFurn(ctx, e);
    }else if(e.kind === 'item'){
      setBillT(ctx, e.ref.y); drawItem(ctx, e.ref);
    }else if(e.kind === 'stash'){
      setScrT(ctx); drawStash(ctx, e.ref);
    }else if(e.kind === 'player'){
      setBillT(ctx, P.y); drawPlayer(ctx);
    }else if(e.kind === 'hunter'){
      setBillT(ctx, AI.y); drawHunter(ctx);
    }else if(e.kind === 'dean'){
      setBillT(ctx, DEAN.y); drawDean(ctx);
    }else if(e.kind === 'ghost'){
      setBillT(ctx, e.ref.y); drawPatrolGhost(ctx, e.ref);
    }
  }

  /* ---- 天花板灯罩 / 存档点 / 解密锁标记（屏幕空间） ---- */
  setScrT(ctx);
  beamCache();   /* 光束要在暗场之上画，这里只算灯头位置 */
  drawPrinters(ctx);
  drawPuzzles(ctx);

  drawDarkness(ctx);
  drawPowerHaze(ctx, cx, cy);
  /* 手电的光画在暗场之上（地面投影坐标，光斑是压扁的斜椭圆） */
  setFloorT(ctx);
  drawBeam(ctx);
  /* 视野锥画在暗场之上：给玩家读的信息，不该被压黑 */
  drawVisionCones(ctx);
  /* v196：粉笔的抛物线、飞行中的粉笔、地上的粉笔头（屏幕坐标 + 高度只减 y） */
  setScrT(ctx);
  drawChalkLayer(ctx);
  drawWarm(ctx, cx, cy);
  drawFigure(ctx, cx, cy);
  drawVignette(ctx);
  drawStink(ctx);
  drawGrade(ctx);
  drawGateProgress(ctx);
  if(G.alarm > 0){
    ctx.fillStyle = 'rgba(168,42,30,' + (0.13 * (G.alarm / 2.8)).toFixed(3) + ')';
    ctx.fillRect(0, 0, vw, vh);
  }
  if(G.fade){
    var fd = G.fade;
    var fk = fd.phase === 'out' ? Math.min(1, fd.t / fd.dur) : Math.max(0, 1 - fd.t / fd.dur);
    ctx.fillStyle = 'rgba(2,4,7,' + fk.toFixed(3) + ')';
    ctx.fillRect(0, 0, vw, vh);
  }
  drawWinAnim(ctx);
  /* v211：还原真实视口（DOM / 输入 / 下一帧 resize 仍按真实像素） */
  if(VZ > 1.001){ vw = _rw; vh = _rh; dpr = _rd; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
}
/* v179：能翻的抽屉 / 柜子 / 货架。不画成"地上浮着的电池"，而是在家具正面做一道
   半开的抽屉缝 + 铜把手，缝里透一点电池的绿光，暗示"这里能拉开"。翻过就关上。 */
function drawStash(ctx, st){
  var open = !st.used;
  var pulse = 0.5 + Math.sin(G.elapsed * 1.9 + st.i * 1.7) * 0.5;
  /* v203：抽屉不再"浮在家具顶面上"——按斜立体投影钉到所属家具的南立面（正面）中间 */
  var _tx = Math.floor(st.x / TILE), _ty = Math.floor(st.y / TILE), _ff = null;
  for(var _fi = 0; _fi < FURN.length; _fi++){ var _fq = FURN[_fi]; if(FURN_H[_fq.t] && _tx >= _fq.x && _tx < _fq.x + _fq.w && _ty >= _fq.y && _ty < _fq.y + _fq.h){ _ff = _fq; break; } }
  var _vv = _ff ? furnVis(_ff) : null;
  var _fHt = _vv ? _vv.H : 18;
  var _fw = _vv ? _vv.w : 44, _fyF = _ff ? (_ff.y * TILE + _vv.oy + _vv.d) : st.y + 20;
  var w = Math.min(30, _fw - 12), h = 13;
  var sx = _ff ? (projX(_ff.x * TILE + _vv.ox + _fw / 2, _fyF) - cam.x) : (projX(st.x, st.y + 20) - cam.x);
  var by = (_fyF - cam.y) - _fHt * 0.58 - h / 2;
  var bx = sx - w / 2;
  /* 一、木头桌面上"挖"出来的那道缝：先铺一圈木质围边，抽屉才像长在柜子上（不是墙上贴一块铁） */
  ctx.save();
  ctx.fillStyle = 'rgba(4,3,2,.62)';
  roundRectPath(ctx, bx - 4.4, by - 4.4, w + 8.8, h + 8.8, 2.8); ctx.fill();
  var woodG = ctx.createLinearGradient(bx, by - 4, bx, by + h + 4);
  woodG.addColorStop(0, '#6B5334'); woodG.addColorStop(0.45, '#4C3A22'); woodG.addColorStop(1, '#2B2013');
  ctx.fillStyle = woodG;
  roundRectPath(ctx, bx - 3.4, by - 3.4, w + 6.8, h + 6.8, 2.4); ctx.fill();
  ctx.fillStyle = 'rgba(226,196,146,.16)';
  ctx.fillRect(bx - 3.4, by - 3.4, w + 6.8, 1.2);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  roundRectPath(ctx, bx - 2.2, by - 2.2, w + 4.4, h + 4.4, 2.2); ctx.fill();
  /* 缝口顶上的投影：拉开的那条缝黑到底 */
  ctx.fillStyle = 'rgba(0,0,0,.85)';
  roundRectPath(ctx, bx - 1, by - 1.6, w + 2, h + 3.2, 2); ctx.fill();

  /* 二、拉开一截的钢抽屉：跟棕色桌面拉开明度差，一眼能认出是个能拉的东西 */
  var pg = ctx.createLinearGradient(bx, by, bx, by + h);
  if(open){
    pg.addColorStop(0, '#8C97A2');
    pg.addColorStop(0.16, '#6E7883');
    pg.addColorStop(0.5, '#556169');
    pg.addColorStop(0.86, '#3C464F');
    pg.addColorStop(1, '#2A323A');
  }else{
    pg.addColorStop(0, '#5A636C');
    pg.addColorStop(0.5, '#414A52');
    pg.addColorStop(1, '#252C33');
  }
  ctx.fillStyle = pg;
  roundRectPath(ctx, bx, by, w, h, 1.4); ctx.fill();
  ctx.strokeStyle = 'rgba(6,8,10,.8)'; ctx.lineWidth = 1;
  roundRectPath(ctx, bx + 0.5, by + 0.5, w - 1, h - 1, 1.4); ctx.stroke();
  /* 上沿高光（钢的冷光）+ 下沿暗边 */
  ctx.fillStyle = open ? 'rgba(228,240,250,.5)' : 'rgba(186,200,212,.22)';
  ctx.fillRect(bx + 1.8, by + 1, w - 3.6, 1.2);
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.fillRect(bx + 1.6, by + h - 2, w - 3.2, 1.4);
  /* 两侧滑轨：抽屉是"滑出来"的 */
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(bx + 1.2, by + 2.2, 1.4, h - 4.4);
  ctx.fillRect(bx + w - 2.6, by + 2.2, 1.4, h - 4.4);

  if(open){
    /* 三、缝里那颗电池：暗场里全靠这点绿光找 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(158,246,196,' + (0.42 + 0.40 * pulse).toFixed(3) + ')';
    roundRectPath(ctx, bx + w / 2 - 6, by - 0.4, 12, 2.2, 1.1); ctx.fill();
    ctx.restore();
    var gl = ctx.createRadialGradient(bx + w / 2, by + 4, 1, bx + w / 2, by + 4, 34);
    gl.addColorStop(0, 'rgba(120,232,168,' + (0.12 + 0.10 * pulse).toFixed(3) + ')');
    gl.addColorStop(1, 'rgba(110,220,160,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(bx + w / 2, by + 4, 34, 0, 6.3); ctx.fill();
    ctx.restore();
  }
  /* 四、铜把手：横杆 + 两端座，拉开时上面落一道亮 */
  var hy = by + h / 2 + 0.6;
  var hg = ctx.createLinearGradient(0, hy - 2.4, 0, hy + 2.4);
  hg.addColorStop(0, '#F6E2A8'); hg.addColorStop(0.45, '#C29A54'); hg.addColorStop(1, '#6F5222');
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  roundRectPath(ctx, sx - 9.4, hy - 2.6, 18.8, 5.6, 2.6); ctx.fill();
  ctx.fillStyle = hg;
  roundRectPath(ctx, sx - 8.6, hy - 2.2, 17.2, 4.4, 2.1); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,236,.72)';
  ctx.fillRect(sx - 7, hy - 1.7, 14, 1.1);
  /* 五、把手旁边的小标签牌：一道刻痕，凑近才看得出是抽屉编号 */
  ctx.fillStyle = open ? 'rgba(20,26,32,.6)' : 'rgba(16,20,26,.42)';
  roundRectPath(ctx, bx + 3, by + 3.4, 8.5, 5.4, 1); ctx.fill();
  ctx.fillStyle = 'rgba(226,236,244,.38)';
  ctx.fillRect(bx + 4, by + 5, 6.5, 1.1);
  ctx.restore();
}

function drawItem(ctx, it){
  var bob = Math.sin(G.elapsed * 2 + it.ph) * 1.2;
  drawShadow(ctx, it.x, it.y + 5.5, 12.5, 4.6, 0.44);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var pulse = 0.5 + Math.sin(G.elapsed * 2.4 + it.ph) * 0.3;
  var col = it.t === 'plan' ? '190,215,240'
    : it.t === 'keycard' ? '120,200,235'
    : it.t === 'key' ? '242,200,90'
    : it.t === 'battery' ? '120,235,170' : '238,238,232';
  var g = ctx.createRadialGradient(it.x, it.y, 1, it.x, it.y, 28);
  g.addColorStop(0, 'rgba(' + col + ',' + (0.2 * pulse) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(it.x, it.y, 28, 0, 6.3); ctx.fill();
  ctx.restore();

  /* v211：地上的道具都按斜俯视画得有厚度：平躺的（卡/卷子/粉笔）走地面剪切矩阵（带厚度边+受光），
     立着的（电池/钥匙/粉笔盒）画圆柱/棱柱的亮暗面 */
  ctx.save();
  ctx.translate(it.x, it.y - 1 + bob * 0.4);
  if(it.t === 'keycard'){
    ctx.save();
    ctx.transform(1, 0, SX, 1, 0, 0);
    ctx.rotate(-0.2);
    ctx.fillStyle = '#173A4B';
    roundRectPath(ctx, -9.4, -5.4, 18.8, 12.6, 2.4); ctx.fill();
    var cg = ctx.createLinearGradient(-9, -6, 9, 6);
    cg.addColorStop(0, '#D3F1FC'); cg.addColorStop(0.5, '#7EC3DF'); cg.addColorStop(1, '#3E7E97');
    ctx.fillStyle = cg;
    roundRectPath(ctx, -9.4, -6.2, 18.8, 12, 2.4); ctx.fill();
    ctx.fillStyle = 'rgba(12,26,34,.8)'; ctx.fillRect(-8, -5.4, 16, 2.0);
    ctx.fillStyle = '#E9C25C'; ctx.fillRect(-6.6, -1.6, 4.2, 3.4);
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.beginPath(); ctx.moveTo(-8.8, 3.6); ctx.lineTo(2.6, -5.2); ctx.lineTo(5.6, -5.2); ctx.lineTo(-8.8, 5.0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }else if(it.t === 'key'){
    /* 铜钥匙：躺着的钥匙（暗底 + 亮面，环与齿有厚度） */
    ctx.save();
    ctx.transform(1, 0, SX, 1, 0, 0);
    ctx.rotate(0.16);
    ctx.translate(0, 1.6);
    ctx.strokeStyle = '#6B4B16'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-5, 0, 4, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(6, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(8, 3.4); ctx.stroke();
    ctx.translate(0, -1.6);
    var kg = ctx.createLinearGradient(-8, -3.4, 8, 2);
    kg.addColorStop(0, '#FFF0C0'); kg.addColorStop(0.45, '#E9BC55'); kg.addColorStop(1, '#9A7024');
    ctx.strokeStyle = kg; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.arc(-5, 0, 4, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(6, 3.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(8, 3.0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,250,220,.75)'; ctx.beginPath(); ctx.arc(-6.4, -1.8, 0.9, 0, 6.3); ctx.fill();
    ctx.restore();
  }else if(it.t === 'battery'){
    /* 立着的电池：圆柱球面明暗 + 顶盖椭圆 + 正极凸起 + 底部压暗 */
    var bg = ctx.createLinearGradient(-5.4, 0, 5.4, 0);
    bg.addColorStop(0, '#164E36'); bg.addColorStop(0.26, '#4FC48A'); bg.addColorStop(0.46, '#C2F5D8');
    bg.addColorStop(0.62, '#5FCF95'); bg.addColorStop(1, '#123D2B');
    ctx.fillStyle = bg;
    roundRectPath(ctx, -5.4, -8.4, 10.8, 15.4, 2.6); ctx.fill();
    ctx.fillStyle = '#DDF0E4';
    ctx.beginPath(); ctx.ellipse(0, -8.4, 5.4, 2.4, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#F6FCF8';
    ctx.beginPath(); ctx.ellipse(0, -8.9, 2.4, 1.1, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(14,42,30,.6)'; ctx.fillRect(-5.4, -1.0, 10.8, 1.4);
    var bt = ctx.createLinearGradient(0, 1.6, 0, 7.2);
    bt.addColorStop(0, 'rgba(0,0,0,0)'); bt.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = bt; ctx.fillRect(-5.4, 1.6, 10.8, 5.4);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(-3.6, -6.6, 1.4, 12.2);
    ctx.fillRect(-4.4, -2.2, 3.8, 0.8);
  }else if(it.t === 'plan'){
    /* 地上的计划书/卷子：平躺（地面剪切矩阵）+ 厚度边 + 卷角 */
    ctx.save();
    ctx.transform(1, 0, SX, 1, 0, 0);
    ctx.rotate(-0.12);
    ctx.fillStyle = 'rgba(8,12,18,.5)';
    roundRectPath(ctx, -9.2, -5.6, 21.4, 15.8, 2.4); ctx.fill();
    ctx.fillStyle = '#9FACB8';
    roundRectPath(ctx, -10.2, -7.4, 20.8, 15.4, 2.2); ctx.fill();
    var pg = ctx.createLinearGradient(-10, -8, 10, 8);
    pg.addColorStop(0, '#F8FCFF'); pg.addColorStop(0.6, '#E4EEF6'); pg.addColorStop(1, '#C6D4E0');
    ctx.fillStyle = pg;
    roundRectPath(ctx, -10.2, -8.0, 20.4, 14.6, 2.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-9.2, -8.0, 18.4, 1.0);
    ctx.strokeStyle = 'rgba(88,116,140,.75)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6.8, -4.4); ctx.lineTo(5.4, -4.4);
    ctx.moveTo(-6.8, -1.4); ctx.lineTo(2.2, -1.4);
    ctx.moveTo(-6.8, 1.6); ctx.lineTo(4.0, 1.6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(198,58,38,.9)';
    ctx.beginPath(); ctx.arc(5.0, 2.6, 2.4, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(8,12,18,.55)';
    ctx.beginPath(); ctx.moveTo(10.2, 6.6); ctx.lineTo(10.2, 2.6); ctx.lineTo(6.0, 6.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F8FDFF';
    ctx.beginPath(); ctx.moveTo(10.2, 5.4); ctx.lineTo(10.2, 1.8); ctx.lineTo(6.6, 5.4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }else if(it.box){
    /* 讲台上的粉笔盒：小方盒（西侧面 + 顶面 + 正面）+ 顶盖口露出的几支粉笔 */
    ctx.save();
    ctx.transform(1, 0, SX, 1, 0, 0);
    ctx.rotate(-0.05);
    var bx0 = -10, bx1 = 10, bzt = -1.2, bzb = 7.8, bdp = 6.2, skd = SX * bdp;
    /* 顶面 */
    var tpg = ctx.createLinearGradient(0, bzt - bdp, 0, bzt);
    tpg.addColorStop(0, '#A9B8C8'); tpg.addColorStop(1, '#7E8E9F');
    ctx.fillStyle = tpg;
    ctx.beginPath(); ctx.moveTo(bx0, bzt); ctx.lineTo(bx1, bzt); ctx.lineTo(bx1 - skd, bzt - bdp); ctx.lineTo(bx0 - skd, bzt - bdp); ctx.closePath(); ctx.fill();
    /* 顶面开口里的暗槽 + 粉笔 */
    ctx.fillStyle = 'rgba(14,20,28,.8)';
    ctx.beginPath(); ctx.moveTo(bx0 + 2.2, bzt - 0.6); ctx.lineTo(bx1 - 2.2, bzt - 0.6); ctx.lineTo(bx1 - 2.2 - skd * 0.72, bzt - bdp * 0.72); ctx.lineTo(bx0 + 2.2 - skd * 0.72, bzt - bdp * 0.72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F2EFE2';
    for(var ck = 0; ck < 3; ck++){ ctx.fillRect(bx0 + 4.4 + ck * 5.2 - skd * 0.3, bzt - 2.6, 2.6, bdp * 0.42); }
    /* 西侧面 */
    var spg = ctx.createLinearGradient(bx0 - skd, 0, bx0, 0);
    spg.addColorStop(0, '#3B4857'); spg.addColorStop(1, '#56677A');
    ctx.fillStyle = spg;
    ctx.beginPath(); ctx.moveTo(bx0, bzt); ctx.lineTo(bx0 - skd, bzt - bdp); ctx.lineTo(bx0 - skd, bzb - bdp); ctx.lineTo(bx0, bzb); ctx.closePath(); ctx.fill();
    /* 正面 */
    var fpg = ctx.createLinearGradient(0, bzt, 0, bzb);
    fpg.addColorStop(0, '#8797A8'); fpg.addColorStop(0.4, '#66788A'); fpg.addColorStop(1, '#3D4B5B');
    ctx.fillStyle = fpg; ctx.fillRect(bx0, bzt, bx1 - bx0, bzb - bzt);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(bx0, bzt, bx1 - bx0, 1.0);
    ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(bx0, bzb - 1.6, bx1 - bx0, 1.6);
    ctx.fillStyle = 'rgba(228,242,255,.5)'; ctx.fillRect(bx0 + 3, bzt + 2.4, 8.4, 2.0);
    ctx.fillStyle = 'rgba(30,52,74,.85)'; ctx.fillRect(bx0 + 3, bzt + 4.8, 6.4, 0.9);
    ctx.restore();
  }else{
    /* 地上的粉笔：躺着的棱柱（侧面厚度 + 顶面高光） */
    ctx.save();
    ctx.transform(1, 0, SX, 1, 0, 0);
    ctx.rotate(0.42);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    roundRectPath(ctx, -7.2, -1.2 + 3.2, 15.8, 5.6, 2.4); ctx.fill();
    var sg = ctx.createLinearGradient(0, 0, 0, 6.4);
    sg.addColorStop(0, '#DCD8CA'); sg.addColorStop(1, '#7E7B70');
    ctx.fillStyle = sg;
    roundRectPath(ctx, -8, -1.6 + 3.0, 16, 6.0, 2.2); ctx.fill();
    var chg = ctx.createLinearGradient(0, -4, 0, 2);
    chg.addColorStop(0, '#FFFFFF'); chg.addColorStop(0.55, '#F2EFE4'); chg.addColorStop(1, '#D3CFC0');
    ctx.fillStyle = chg;
    roundRectPath(ctx, -8, -4.0, 16, 5.4, 2.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(-6.4, -3.4, 11.4, 1.1);
    ctx.restore();
  }
  ctx.restore();
}

/* 关节：一段锥形肢体（a→b，两端宽度不同），用四边形折出来 */
function seg(ctx, ax, ay, bx, by, wa, wb, fill){
  var dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
  var nx = -dy / L, ny = dx / L;
  poly(ctx, [[ax + nx * wa, ay + ny * wa], [bx + nx * wb, by + ny * wb],
             [bx - nx * wb, by - ny * wb], [ax - nx * wa, ay - ny * wa]]);
  if(fill){ ctx.fillStyle = fill; ctx.fill(); }
}

/* ================= 3渲2 主角精灵（hero3d 离线渲染） =================
   自制低模版：escape3d/hero3d.py + export.py；v197 起换成 CC0 写实少年版：escape3d/export_cc0_hero.py
   （Grab3D teen-rigged.glb → gltfpy 蒙皮采样 → raster.py 出帧；walk/run 用模型自带 clip，idle/蹲/蹲行用 rig.py 手摆）。
   5 个朝向（0/45/90/135/180）× 32 帧（idle4 walk12 run12 crouch4）+ 只有侧面的 cwalk12（yaw90），左半边 3 个朝向用水平镜像。
   v205：主角贴图换成按 3D 位置逐纹素重绘的干净版（去噪/去杂色/暖肤色，out/hero_texture_clean.png），主角改平滑光照（骨骼外法线）+ 只描外轮廓墨线（raster.outline）。
   v204：crouch / cwalk 改 escape3d/cwpose.py 的 IK 步态重烘（脚跟着地→踏实→提踵→抬脚前摆，鞋底逐帧贴地，cwalk 10→12 帧；躯干前倾抬头、右手持手电身前、左臂反摆）。
   v198：帧表第 7、8 项（fr[6],fr[7]）是右手手电筒镜片相对锚点的图像素偏移 → HERO_TORCH 世界坐标 → 光束从镜片发出。
   v200：图集改为逐像素贴图采样（簇 UV + hero3d/hero_tex_up.py 的 4096 增强贴图，几何/轮廓/帧表与 v199 相同）。
   图还没加载完 / 加载失败时自动走下面的 2D canvas 老画法。 */
var HERO3D = { S:10, ok:false, img:null, anims:null };
HERO3D.meta = {"S":10.0,"yaws":[0,45,90,135,180],"W":2048,"H":15798,"anims":{"idle":[[[1257,1721,189,565,-95,-552,-61.7,-217.4],[1466,2288,192,564,-93,-551,-58.6,-212.4],[1447,1721,189,565,-95,-552,-61.7,-217.4],[1637,1721,193,565,-99,-552,-64.9,-222.9]],[[914,0,179,574,-82,-550,43.5,-215.3],[1454,0,179,573,-82,-549,40.8,-210.3],[1094,0,179,574,-82,-550,43.5,-215.3],[1274,0,179,574,-82,-550,45.8,-220.7]],[[0,0,184,576,-55,-550,123.2,-234.3],[185,0,178,576,-55,-550,116.3,-228.3],[364,0,184,576,-55,-550,123.2,-234.3],[549,0,192,576,-56,-550,129.7,-240.7]],[[1634,0,228,573,-82,-550,130.8,-263.3],[0,577,221,573,-82,-550,123.6,-255.7],[222,577,228,573,-82,-550,130.8,-263.3],[451,577,235,572,-82,-549,137.6,-271.3]],[[1537,1151,189,566,-94,-551,61.7,-285.3],[1727,1151,193,566,-99,-551,58.6,-276.5],[0,1721,189,566,-94,-551,61.7,-285.3],[190,1721,193,566,-94,-551,64.9,-294.4]]],"walk":[[[1659,2288,206,564,-108,-550,-17.0,-243.6],[1831,1721,196,565,-108,-545,-7.1,-255.6],[1782,3419,197,559,-109,-535,-3.5,-253.3],[687,577,217,572,-116,-532,-10.5,-244.9],[0,2288,229,565,-114,-534,-10.8,-235.1],[0,2854,230,564,-115,-543,-13.9,-230.5],[0,3982,221,559,-113,-549,-25.8,-230.2],[1028,3982,217,558,-108,-548,-30.0,-224.8],[852,2854,214,563,-104,-539,-37.5,-211.7],[384,1721,219,566,-111,-528,-41.6,-192.7],[1449,2854,223,562,-122,-529,-40.5,-188.9],[1032,3419,220,560,-119,-538,-43.9,-205.6]],[[231,2854,155,564,-71,-548,65.1,-249.1],[512,5100,260,553,-97,-545,79.7,-263.8],[186,6208,306,547,-123,-537,88.1,-262.9],[1246,3982,298,558,-143,-535,80.0,-252.9],[1411,4542,270,554,-141,-538,64.5,-241.2],[1682,4542,208,554,-103,-545,45.9,-234.1],[1394,5100,212,552,-86,-551,24.1,-230.0],[222,3982,248,559,-108,-548,5.2,-221.9],[196,3419,272,561,-123,-539,-11.3,-206.1],[387,2854,282,564,-126,-528,-13.9,-186.4],[469,3419,268,561,-114,-528,5.8,-184.9],[1673,2854,206,562,-91,-536,31.7,-204.2]],[[1286,577,199,569,-73,-551,109.0,-269.0],[230,2288,282,565,-112,-547,119.8,-286.6],[172,4542,345,556,-150,-539,128.1,-287.6],[1535,5655,341,548,-179,-537,123.7,-276.1],[183,8390,280,535,-156,-540,102.1,-260.2],[0,7304,211,543,-115,-548,78.9,-248.4],[1877,5655,158,548,-62,-553,59.8,-239.6],[854,6208,243,546,-100,-551,37.3,-226.8],[1098,6208,330,546,-139,-542,21.5,-207.3],[692,6757,342,545,-175,-530,21.9,-187.3],[882,5655,303,549,-164,-531,48.7,-191.1],[1782,3982,229,557,-128,-539,88.7,-217.9]],[[182,1151,217,568,-92,-554,89.0,-291.6],[1486,577,258,569,-108,-548,89.7,-310.5],[1248,1151,288,567,-119,-539,93.1,-312.9],[513,2288,293,565,-126,-537,94.9,-301.1],[622,7848,255,540,-113,-540,79.9,-281.0],[464,8390,202,535,-87,-547,65.6,-264.9],[1186,5655,166,549,-72,-553,60.5,-253.4],[967,4542,233,555,-96,-552,47.6,-236.5],[0,5100,294,554,-123,-544,41.7,-214.5],[403,5655,302,550,-149,-533,44.9,-194.9],[1552,8390,275,532,-149,-535,63.1,-203.9],[1429,6208,228,546,-116,-542,93.7,-238.7]],[[1067,2854,206,563,-98,-555,17.0,-303.7],[604,1721,196,566,-88,-550,7.1,-321.6],[807,2288,198,565,-88,-541,3.5,-323.9],[801,1721,217,566,-101,-538,10.5,-313.1],[1300,6757,229,544,-115,-540,10.8,-291.4],[1567,7304,230,541,-115,-547,13.9,-274.0],[518,4542,222,556,-108,-552,25.8,-263.2],[1006,2288,217,565,-109,-552,30.0,-245.4],[400,1151,215,568,-110,-546,37.5,-223.6],[616,1151,219,568,-107,-537,41.6,-204.8],[180,5655,222,551,-100,-540,40.5,-215.7],[878,7848,221,540,-101,-546,43.9,-254.4]]],"run":[[[795,12042,219,483,-102,-513,-7.0,-372.8],[1495,7848,215,537,-103,-513,14.1,-376.4],[295,5100,216,554,-102,-521,12.8,-363.5],[1201,4542,209,555,-102,-526,5.8,-316.8],[1711,7848,222,537,-119,-525,-25.4,-257.5],[0,11034,237,509,-134,-520,-62.8,-248.9],[260,13970,227,467,-121,-504,-75.9,-268.4],[634,8927,220,530,-113,-506,-90.9,-279.1],[1253,3419,226,560,-118,-522,-91.0,-285.9],[1019,1721,237,566,-128,-528,-65.2,-303.9],[1658,6208,222,546,-116,-525,-52.1,-329.0],[1547,9990,216,520,-100,-522,-49.6,-346.6]],[[1761,11034,251,500,-148,-515,75.2,-380.6],[304,9990,288,523,-182,-514,77.4,-386.9],[0,7848,333,541,-193,-523,76.1,-373.7],[1530,6757,287,544,-169,-528,67.7,-325.2],[360,8927,273,531,-140,-526,27.4,-257.8],[1374,10515,282,510,-140,-521,-27.9,-238.5],[766,13013,303,477,-157,-507,-41.2,-255.1],[667,8390,304,535,-170,-508,-51.6,-262.9],[471,3982,287,559,-165,-523,-38.0,-271.2],[1224,2288,241,565,-132,-530,1.0,-296.6],[0,6208,185,548,-97,-526,18.8,-325.2],[855,8927,174,530,-96,-524,40.1,-345.5]],[[0,8927,359,532,-184,-520,113.3,-402.1],[765,10515,377,511,-215,-519,95.3,-406.6],[1328,9460,382,525,-230,-526,94.8,-393.2],[1030,8927,320,530,-192,-532,89.9,-343.2],[0,9460,265,529,-140,-529,64.2,-268.2],[0,9990,303,524,-146,-524,23.4,-238.0],[238,11034,371,509,-204,-512,17.6,-252.4],[1351,8927,394,530,-235,-513,17.9,-259.0],[878,7304,400,542,-243,-527,37.3,-271.1],[493,6208,360,547,-207,-533,66.5,-304.3],[1035,6757,264,545,-158,-531,78.6,-336.3],[1279,7304,287,542,-131,-528,106.3,-362.2]],[[1480,3419,301,560,-138,-526,85.1,-424.8],[266,9460,293,529,-147,-525,57.4,-424.0],[1261,9990,285,521,-152,-532,58.0,-410.6],[560,9460,239,528,-117,-537,59.4,-360.2],[972,8390,176,533,-81,-534,63.4,-282.8],[1818,6757,205,544,-115,-530,60.9,-247.7],[0,6757,262,546,-157,-518,66.1,-261.9],[0,10515,300,518,-193,-519,77.0,-269.9],[593,9990,335,522,-197,-533,90.8,-285.7],[800,9460,307,527,-175,-540,93.1,-322.5],[334,7848,287,541,-144,-539,92.4,-355.8],[1607,5100,303,552,-134,-535,110.3,-386.9]],[[1745,577,218,569,-116,-532,7.0,-435.3],[263,6757,216,546,-112,-531,-14.1,-429.0],[1711,9460,216,525,-114,-537,-12.8,-415.8],[1149,8390,210,533,-107,-542,-5.8,-366.4],[212,7304,223,543,-103,-539,25.4,-292.9],[1545,3982,236,558,-102,-535,62.8,-261.8],[836,1151,227,568,-105,-523,75.9,-278.1],[1108,9460,219,526,-106,-524,90.9,-289.0],[538,10515,226,516,-108,-538,91.0,-306.5],[301,10515,236,517,-108,-545,65.2,-340.6],[1100,7848,222,538,-106,-545,52.1,-372.3],[773,5100,215,553,-115,-541,49.6,-405.2]]],"crouch":[[[436,14439,211,460,-104,-441,-56.2,-128.0],[1072,14439,212,459,-105,-440,-55.6,-128.0],[648,14439,211,460,-104,-441,-56.2,-128.0],[860,14439,211,460,-104,-441,-56.9,-128.0]],[[1485,13970,219,463,-96,-442,79.7,-130.7],[1705,13970,223,463,-96,-442,80.7,-130.9],[0,14439,219,463,-96,-442,79.7,-130.7],[220,14439,215,463,-96,-442,78.7,-130.5]],[[1311,13013,252,476,-75,-450,169.0,-159.1],[1564,13013,253,476,-75,-450,169.8,-159.5],[0,13493,252,476,-75,-450,169.0,-159.1],[253,13493,251,475,-75,-449,168.1,-158.7]],[[284,13013,240,478,-64,-457,159.2,-196.6],[1238,12531,240,479,-64,-459,159.4,-197.1],[525,13013,240,478,-64,-457,159.2,-196.6],[1070,13013,240,477,-64,-456,159.1,-196.1]],[[1270,13493,212,471,-107,-462,56.2,-221.2],[1057,13493,212,472,-107,-463,55.6,-221.6],[1483,13493,212,471,-107,-462,56.2,-221.2],[1696,13493,211,469,-107,-460,56.9,-220.7]]],"cwalk":[[],[],[[1584,12042,288,481,-99,-456,180.4,-172.7],[1384,11544,305,489,-118,-465,179.0,-180.0],[0,12531,295,481,-111,-458,176.0,-171.9],[488,13970,260,467,-77,-460,174.4,-172.8],[749,13970,240,465,-56,-458,176.0,-171.9],[0,13970,259,468,-72,-455,179.0,-170.0],[505,13493,284,475,-95,-456,180.4,-172.6],[1015,12042,302,482,-115,-465,179.0,-180.3],[256,12042,291,486,-107,-460,176.0,-173.7],[0,12042,255,488,-72,-462,174.4,-174.5],[548,12042,246,486,-62,-460,176.0,-173.4],[1318,12042,265,482,-78,-456,179.0,-171.3]],[],[]],"dash":[[[0,15359,210,439,-100,-434,-22.4,-281.9],[493,15359,190,424,-83,-404,-12.7,-270.3],[972,15359,181,402,-79,-405,-26.3,-254.8],[1690,11544,171,489,-87,-461,-32.9,-338.4]],[[1285,14439,277,457,-60,-445,23.5,-282.1],[211,15359,281,436,-57,-418,26.7,-271.9],[684,15359,287,417,-109,-415,64.5,-259.1],[1479,12531,338,479,-177,-466,46.9,-340.0]],[[0,13013,283,479,-58,-472,55.6,-291.1],[745,14903,355,452,-114,-451,50.5,-280.7],[1101,14903,414,446,-188,-446,117.6,-279.9],[810,12531,427,480,-220,-485,99.3,-356.7]],[[1518,11034,242,501,-79,-498,55.1,-303.7],[0,11544,307,497,-117,-485,44.7,-291.6],[308,11544,361,497,-178,-476,101.8,-305.0],[929,9990,331,522,-151,-509,93.5,-378.7]],[[1746,8927,210,530,-110,-514,22.4,-312.6],[1360,8390,191,533,-107,-504,12.7,-298.1],[0,8390,182,536,-102,-496,26.3,-319.6],[1323,7848,171,538,-84,-519,32.9,-393.1]]],"back":[[[1353,5655,181,549,-100,-547,-59.7,-325.4],[1274,2854,174,563,-81,-553,-55.8,-310.2],[742,0,171,576,-68,-557,-45.5,-322.7],[0,5655,179,552,-75,-559,-41.1,-350.2]],[[480,6757,211,546,-108,-542,-7.7,-317.7],[0,3419,195,562,-108,-548,-23.0,-301.2],[905,577,200,572,-100,-552,-20.0,-315.2],[436,7304,181,543,-94,-557,-15.4,-343.8]],[[741,4542,225,556,-120,-540,48.8,-322.4],[759,3982,268,559,-164,-546,23.2,-301.2],[738,3419,293,561,-147,-550,17.3,-314.9],[989,5100,157,553,-77,-557,19.3,-344.2]],[[1064,1151,183,568,-89,-538,76.7,-336.7],[1147,5100,246,553,-143,-544,55.9,-310.3],[618,7304,259,543,-127,-547,44.4,-322.0],[670,2854,181,564,-100,-554,42.7,-351.3]],[[0,1151,181,569,-81,-538,59.7,-352.3],[706,5655,175,550,-93,-544,55.8,-323.0],[0,4542,171,557,-102,-546,45.5,-332.2],[1106,577,179,572,-104,-551,41.1,-360.9]]],"pant":[[[1791,14903,245,441,-128,-418,-51.3,-125.5],[269,14903,237,454,-124,-431,-49.5,-131.4],[990,13970,230,465,-120,-442,-48.2,-137.2],[507,14903,237,454,-124,-431,-49.5,-131.4]],[[1516,14903,274,444,-104,-425,65.0,-127.0],[1563,14439,268,455,-104,-436,63.7,-133.1],[1221,13970,263,465,-104,-446,62.1,-138.7],[0,14903,268,455,-104,-436,63.7,-133.1]],[[790,13493,266,473,-88,-447,143.2,-150.8],[296,12531,256,481,-88,-455,139.6,-156.3],[1137,11544,246,490,-87,-464,136.0,-161.4],[553,12531,256,481,-88,-455,139.6,-156.3]],[[917,11544,219,494,-63,-471,137.6,-182.9],[1086,11034,215,502,-63,-479,133.8,-187.5],[1657,10515,211,510,-63,-487,130.2,-191.7],[1302,11034,215,502,-63,-479,133.8,-187.5]],[[670,11544,246,497,-117,-482,51.3,-204.4],[610,11034,237,504,-113,-489,49.5,-208.4],[1143,10515,230,511,-110,-496,48.2,-212.1],[848,11034,237,504,-113,-489,49.5,-208.4]]]}};
(function(){
  var im = new Image();
  im.onload = function(){ HERO3D.img = im; HERO3D.anims = HERO3D.meta.anims; HERO3D.S = HERO3D.meta.S; HERO3D.ok = true; };
  im.src = 'assets/hero3d.png?v=225';
})();

/* v180：躲藏用的小图——3渲2 深蹲侧面那组（yaw 90）预先压暗一点烘成一张小画布，
   缩在桌板 / 柜台底下时不会比周围亮一截；建一次就缓存，换图（img 变了）会重建 */
function hero3dHid(){
  var hf = HERO3D.anims && HERO3D.anims['crouch'] && HERO3D.anims['crouch'][2];
  if(!hf || !hf.length || !HERO3D.img) return null;
  if(HERO3D.hid && HERO3D.hid.src === HERO3D.img) return HERO3D.hid;
  var L = 1e9, T = 1e9, R = -1e9, B = -1e9, i, f;
  for(i = 0; i < hf.length; i++){
    f = hf[i];
    L = Math.min(L, f[4]); T = Math.min(T, f[5]);
    R = Math.max(R, f[4] + f[2]); B = Math.max(B, f[5] + f[3]);
  }
  var W0 = Math.max(1, R - L), H0 = Math.max(1, B - T), cvs = [];
  for(i = 0; i < hf.length; i++){
    f = hf[i];
    var cv = document.createElement('canvas');
    cv.width = W0; cv.height = H0;
    var hc = cv.getContext('2d');
    hc.drawImage(HERO3D.img, f[0], f[1], f[2], f[3], f[4] - L, f[5] - T, f[2], f[3]);
    hc.globalCompositeOperation = 'source-atop';
    hc.fillStyle = 'rgba(14,21,32,.30)';
    hc.fillRect(0, 0, W0, H0);
    cvs.push(cv);
  }
  HERO3D.hid = { src: HERO3D.img, cvs: cvs, x: L, y: T, w: W0, h: H0, n: hf.length };
  return HERO3D.hid;
}

function drawPlayer3D(ctx){
  var t = G.elapsed;
  var moving = P.moving && !G.hiding;
  var ph = moving ? (P.animPh || 0) : 0;   /* v178：用连续累计的步态相位，换步态不跳帧 */
  var fdv = P.face - (P.faceD == null ? P.face : P.faceD);
  while(fdv > Math.PI) fdv -= 6.2832;
  while(fdv < -Math.PI) fdv += 6.2832;
  P.faceD = (P.faceD == null ? P.face : P.faceD) + fdv * (moving ? 0.26 : 0.34);
  var fx = Math.cos(P.faceD), fy = Math.sin(P.faceD);

  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.scale(1.2, 1.2);

  /* v220：闪避残影——沿冲刺路径留在身后，0.26s 淡出（世界坐标换算回局部坐标）；v222：残影也换成当次闪避的动作帧（冲刺/后撤步） */
  if(DASH_TRAIL.length && HERO3D.ok){
    var Sg = HERO3D.S, cwA = HERO3D.anims['cwalk'][2];
    for(var gi = 0; gi < DASH_TRAIL.length; gi++){
      var gtr = DASH_TRAIL[gi];
      var ga = 1 - gtr.t / gtr.life;
      if(ga <= 0.03) continue;
      var gfr = null, gnew = false;
      if(gtr.anim && HERO3D.anims[gtr.anim]){
        var gArr = HERO3D.anims[gtr.anim][gtr.yi];
        if(gArr && gArr.length){ gfr = gArr[(gi * 2 + 1) % gArr.length]; gnew = true; }
      }
      if(!gfr) gfr = cwA[(gi * 2 + 1) % cwA.length];
      ctx.save();
      ctx.translate((gtr.x - P.x) / 1.2, (gtr.y - P.y) / 1.2);
      if(!gnew) ctx.rotate(0.17 * (gtr.dx >= 0 ? 1 : -1) * Math.min(1, Math.abs(gtr.dx) + 0.45));
      if(gtr.flip) ctx.scale(-1, 1);
      ctx.globalAlpha = ga * 0.42;
      ctx.drawImage(HERO3D.img, gfr[0], gfr[1], gfr[2], gfr[3], gfr[4] / Sg, gfr[5] / Sg, gfr[2] / Sg, gfr[3] / Sg);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  var lit2 = P.light && P.bat > 0;
  var shdx = lit2 ? -fx * 4.6 : 0, shdy = lit2 ? -fy * 2.6 : 0;
  drawShadow(ctx, shdx, 1.4 + shdy, 12.4 + Math.abs(shdx) * 0.35, 5, lit2 ? 0.46 : 0.55);
  drawShadow(ctx, 0, 1.2, 7.4, 3.2, 0.5);

  /* 手电在脚边烘出的一圈暖光：和 2D 老画法同一个配方，人不会从暗底里"浮"出来 */
  if(lit2){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fl = ctx.createRadialGradient(0, 2, 2, 0, 2, 34);
    fl.addColorStop(0, 'rgba(255,224,172,' + (0.12 * batGlowK()).toFixed(3) + ')');
    fl.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.ellipse(0, 2, 34, 19, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }

  /* 屏幕极角 faceD：0=右，π/2=朝镜头（正面）；θ=π/2-faceD 即模型 yaw */
  var th = 1.5708 - P.faceD;
  var idx = Math.round(th / 0.7854) % 8;
  if(idx < 0) idx += 8;
  /* 蹲着挪动时一律用侧面（左右按朝向的 x 分量选，另一侧走镜像），
     免得蹲行朝镜头/朝里时露出正面蹲姿的怪样子 */
  if(P.crouch && moving) idx = fx >= 0 ? 2 : 6;
  var yi = idx <= 4 ? idx : 8 - idx;
  var flip = idx > 4;

  /* v222/v223：闪避姿态——按方向取图集动作：前/侧冲＝dash 4 帧（UAL1 Sprint_Enter CC0：蓄力→蹬腿→腾空→落地），后退＝back 4 帧（UAL2 Walk_Bwd_Loop CC0：抬腿→后探→后脚落地→收步）。
     动作帧本身已带前倾/后仰，不再额外压扁旋转；速度线在身后拉（后撤步稍淡）。缺新动作时回退 v220 的蹲行侧帧俯冲。 */
  if(P.dash){
    var dd = P.dash, prog = Math.min(1, dd.t / dd.dur);
    var Sd = HERO3D.S;
    var dArr = (dd.anim && HERO3D.anims[dd.anim]) ? HERO3D.anims[dd.anim][dd.yi] : null;
    if(dArr && dArr.length){
      var dfr2 = dArr[Math.min(dArr.length - 1, Math.floor(prog * dArr.length))];
      if(dfr2.length >= 8) HERO_TORCH = { x: P.x + (dd.flip ? -dfr2[6] : dfr2[6]) * 1.2 / Sd, y: P.y + dfr2[7] * 1.2 / Sd };
      else HERO_TORCH = null;
      ctx.save();
      ctx.strokeStyle = 'rgba(214,232,248,' + ((dd.back ? 0.26 : 0.34) * (1 - prog)).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      for(var sl2 = 0; sl2 < 3; sl2++){
        var ly2 = -13 - sl2 * 11;
        ctx.beginPath();
        ctx.moveTo(-dd.dx * 9 - dd.dy * (sl2 - 1) * 4, ly2 - dd.dy * 8 + dd.dy * (sl2 - 1) * 5);
        ctx.lineTo(-dd.dx * (26 + sl2 * 7) - dd.dy * (sl2 - 1) * 4, ly2 - dd.dy * 22 + dd.dy * (sl2 - 1) * 5);
        ctx.stroke();
      }
      if(dd.flip){ ctx.save(); ctx.scale(-1, 1); ctx.drawImage(HERO3D.img, dfr2[0], dfr2[1], dfr2[2], dfr2[3], dfr2[4] / Sd, dfr2[5] / Sd, dfr2[2] / Sd, dfr2[3] / Sd); ctx.restore(); }
      else ctx.drawImage(HERO3D.img, dfr2[0], dfr2[1], dfr2[2], dfr2[3], dfr2[4] / Sd, dfr2[5] / Sd, dfr2[2] / Sd, dfr2[3] / Sd);
      ctx.restore();
      ctx.restore();
      return;
    }
    var cwF = HERO3D.anims['cwalk'][2], dfr = cwF[Math.min(cwF.length - 1, Math.floor(prog * 9))];
    if(dfr.length >= 8) HERO_TORCH = { x: P.x + (dd.flip ? -dfr[6] : dfr[6]) * 1.2 / Sd, y: P.y + dfr[7] * 1.2 / Sd };
    else HERO_TORCH = null;
    ctx.save();
    ctx.rotate(0.17 * (dd.dx >= 0 ? 1 : -1) * Math.min(1, Math.abs(dd.dx) + 0.45));
    ctx.scale(1.03, 0.93);
    ctx.translate(0, -1.0);
    if(dd.flip){ ctx.save(); ctx.scale(-1, 1); ctx.drawImage(HERO3D.img, dfr[0], dfr[1], dfr[2], dfr[3], dfr[4] / Sd, dfr[5] / Sd, dfr[2] / Sd, dfr[3] / Sd); ctx.restore(); }
    else ctx.drawImage(HERO3D.img, dfr[0], dfr[1], dfr[2], dfr[3], dfr[4] / Sd, dfr[5] / Sd, dfr[2] / Sd, dfr[3] / Sd);
    ctx.strokeStyle = 'rgba(214,232,248,' + (0.34 * (1 - prog)).toFixed(3) + ')';
    ctx.lineWidth = 1.1;
    for(var sl = 0; sl < 3; sl++){
      var ly = -13 - sl * 11;
      ctx.beginPath();
      ctx.moveTo(-dd.dx * 9 - dd.dy * (sl - 1) * 4, ly - dd.dy * 8 + dd.dy * (sl - 1) * 5);
      ctx.lineTo(-dd.dx * (26 + sl * 7) - dd.dy * (sl - 1) * 4, ly - dd.dy * 22 + dd.dy * (sl - 1) * 5);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  var an, i;
  if(G.hiding){
    HERO_TORCH = null;   /* v198：躲进桌底时手电收回去，光束源头退回旧的身子前 12px */
    /* v180：躲起来用 3渲2 的深蹲帧缩成一团——只出侧面那套（yaw 90），左右按脸的方向镜像；
       横向 0.86、纵向 0.80 再往下沉 3.4px，比蹲着还矮一截，像缩在桌板 / 柜台底下 */
    var hd = hero3dHid(), Sh = HERO3D.S;
    /* v213：躲藏位置对齐家具的"视觉盒"中心（视觉盒比 footprint 小一截还贴南放，原来按 footprint 中心会从桌后探出来） */
    var hvx = 0, hvy = 0;
    for(var hj = 0; hj < FURN.length; hj++){
      var hfj = FURN[hj];
      if(!HIDE[hfj.t]) continue;
      var hjx = hfj.x * TILE, hjy = hfj.y * TILE;
      if(P.x < hjx || P.x > hjx + hfj.w * TILE || P.y < hjy || P.y > hjy + hfj.h * TILE) continue;
      var hvv = furnVis(hfj);
      hvx = hvv.ox + hvv.w / 2 - hfj.w * TILE / 2;
      hvy = hvv.oy + hvv.d / 2 - hfj.h * TILE / 2;
      break;
    }
    ctx.save();
    ctx.translate(hvx, hvy + 3.4);
    ctx.scale(fx >= 0 ? 0.86 : -0.86, 0.80);
    if(hd){
      var hi = Math.floor((((t / 2.9) % 1) + 1) % 1 * hd.n);
      ctx.drawImage(hd.cvs[hi], 0, 0, hd.w, hd.h, hd.x / Sh, hd.y / Sh, hd.w / Sh, hd.h / Sh);
    }else{
      var hf = HERO3D.anims['crouch'][2];
      var frh = hf[Math.floor((((t / 2.9) % 1) + 1) % 1 * hf.length)];
      ctx.drawImage(HERO3D.img, frh[0], frh[1], frh[2], frh[3], frh[4] / Sh, frh[5] / Sh, frh[2] / Sh, frh[3] / Sh);
    }
    ctx.restore();
    ctx.restore();
    return;
  } else if(G.winded && HERO3D.anims['pant']){
    /* v225：气喘吁吁——弯腰半蹲、双手撑膝的 4 帧呼吸循环（与黄色呼吸遮罩同一节拍：0.70s/圈） */
    an = 'pant';
    i = Math.floor((((t / 0.70) % 1) + 1) % 1 * HERO3D.anims['pant'][yi].length);
  } else if(P.crouch){
    an = moving ? 'cwalk' : 'crouch';
    if(moving) yi = 2;                 /* 蹲行只出一套侧面帧（yaw 90），另一侧走镜像 */
    i = moving ? Math.floor((((ph / 6.2832) % 1) + 1) % 1 * HERO3D.anims['cwalk'][2].length)
               : Math.floor((((t / 2.6) % 1) + 1) % 1 * HERO3D.anims['crouch'][yi].length);
  } else if(moving){
    an = P.run ? 'run' : 'walk';
    i = Math.floor((((ph / 6.2832) % 1) + 1) % 1 * HERO3D.anims[an][yi].length);
  } else {
    an = 'idle';
    i = Math.floor((((t / 2.4) % 1) + 1) % 1 * HERO3D.anims['idle'][yi].length);
  }

  var fr = HERO3D.anims[an][yi][i];
  var S = HERO3D.S;
  /* v198：帧表 fr[6],fr[7] 是手电镜片相对锚点的图集像素偏移 → 换算成世界坐标（ctx 已 ×1.2、/S，镜像翻 x） */
  if(fr.length >= 8) HERO_TORCH = { x: P.x + (flip ? -fr[6] : fr[6]) * 1.2 / S, y: P.y + fr[7] * 1.2 / S };
  else HERO_TORCH = null;
  if(flip){ ctx.save(); ctx.scale(-1, 1); }
  ctx.drawImage(HERO3D.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  if(flip) ctx.restore();

  /* 跑起来脚下带起的一点灰：让位移有速度感 */
  if(moving && P.run){
    for(var du = 0; du < 5; du++){
      var dph = (t * 2.6 + du * 0.21) % 1;
      ctx.fillStyle = 'rgba(198,216,232,' + (0.13 * (1 - dph)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(-fx * (7 + dph * 13) + (du % 2 ? 3.5 : -3.5), 1.0 - dph * 6.5, 0.8 + dph * 1.3, 0, 6.3);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx){
  if(HERO3D.ok){ drawPlayer3D(ctx); return; }   /* v180：躲藏也用 3渲2 帧了，不再掉回 2D 手绘 */
  HERO_TORCH = null;   /* v198：2D 手绘兜底没有图集镜片，光束退回旧的身子前 12px */
  var t = G.elapsed;
  var moving = P.moving && !G.hiding;
  var ph = moving ? (P.animPh || 0) : 0;
  /* 朝向做插值：急转弯时不会整个人瞬间翻边，侧身与正面之间是"转"过去的 */
  var fdv = P.face - (P.faceD == null ? P.face : P.faceD);
  while(fdv > Math.PI) fdv -= 6.2832;
  while(fdv < -Math.PI) fdv += 6.2832;
  P.faceD = (P.faceD == null ? P.face : P.faceD) + fdv * (moving ? 0.26 : 0.34);
  var fx = Math.cos(P.faceD), fy = Math.sin(P.faceD);
  /* 前视角的步态：一条腿抬起折起、另一条撑地，交替进行 */
  var sw = moving ? Math.sin(ph) : 0;
  var liftA = moving ? (1 + sw) * 0.5 : 0;   /* 0=踩地 1=抬到最高，两腿互补 */
  var liftB = moving ? 1 - liftA : 0;
  var bob = moving ? Math.abs(Math.sin(ph)) * 1.6 : Math.sin(t * 1.6) * 0.45;
  var sway = moving ? sw * 0.85 : 0;          /* 重心左右倒 */
  var tilt = moving ? sw * 0.030 : 0;

  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.scale(1.2, 1.2);

  /* 走动时用侧身（profile），停下转回正面；上下走仍是正面 */
  var sideMode = moving && Math.abs(fx) >= Math.abs(fy) * 0.85;
  if(sideMode){
    drawPlayerSide(ctx, fx >= 0 ? 1 : -1, ph, P.run, P.crouch);
    ctx.restore();
    return;
  }

  if(G.hiding){
    drawShadow(ctx, 0, 1.2, 12, 5, 0.5);
    var cg = ctx.createLinearGradient(-12, -24, 12, 0);
    cg.addColorStop(0, '#55708A'); cg.addColorStop(0.42, '#31465A'); cg.addColorStop(1, '#0D141B');
    /* 抱膝坐着的背：肩是两块斜切面，膝盖顶出来 */
    ctx.fillStyle = cg;
    poly(ctx, [[-10.8, -2.0], [-11.2, -9.4], [-8.4, -17.6], [-4.2, -22.4], [1.6, -23.2],
               [6.8, -20.6], [10.4, -15.0], [11.0, -6.6], [9.4, -0.6], [2.6, 1.6], [-6.0, 1.4]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(168,204,232,.18)';
    poly(ctx, [[-9.6, -10.2], [-6.2, -18.0], [-1.0, -21.0], [-2.6, -15.2], [-7.2, -8.4]]);
    ctx.fill();
    /* 两条压在前面的腿：膝盖朝外顶着 */
    ctx.fillStyle = '#22303C';
    poly(ctx, [[-10.0, -3.0], [-8.4, -10.4], [-2.0, -12.0], [3.4, -10.6], [5.0, -3.4], [-1.0, -1.0], [-7.0, -1.4]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(12,18,24,.45)';
    poly(ctx, [[-1.2, -12.2], [0.4, -12.0], [1.0, -1.2], [-0.6, -1.0]]);
    ctx.fill();
    /* 低下去的头：后脑与发顶 */
    var hg0 = ctx.createRadialGradient(-2.4, -21.6, 0.9, 0, -18.6, 8.2);
    hg0.addColorStop(0, '#3B4756'); hg0.addColorStop(1, '#0A0F15');
    ctx.fillStyle = hg0;
    ngon(ctx, 0.4, -18.4, 5.6, 5.4, 9, 0.28, 0.05); ctx.fill();
    ctx.fillStyle = 'rgba(170,200,228,.16)';
    poly(ctx, [[-3.2, -21.6], [-0.4, -22.8], [-0.2, -20.6], [-2.6, -20.0]]); ctx.fill();
    ctx.restore();
    return;
  }

  /* ---------------- 站立 / 走 / 跑 ---------------- */
  /* 光在他自己手里：影子被手电推到自己身后，人不至于贴在背景上 */
  var lit2 = P.light && P.bat > 0;
  var shdx = lit2 ? -fx * 4.6 : 0, shdy = lit2 ? -fy * 2.6 : 0;
  drawShadow(ctx, shdx, 1.4 + shdy, 12.4 + Math.abs(shdx) * 0.35, 5, lit2 ? 0.46 : 0.55);
  drawShadow(ctx, 0, 1.2, 7.4, 3.2, 0.5);      /* 脚下一圈接触影，人才踩在地上 */

  var cr = !!P.crouch;
  var hipY = cr ? -15.6 - bob : -23.4 - bob;
  var shY = cr ? -30.2 - bob : -41.4 - bob;
  var headY = cr ? -36.4 - bob : -47.4 - bob;
  var headR = 5.5;
  var ts = cr ? (hipY - shY) / 18.0 : 1.0;
  function ty(k){ return shY + k * ts; }

  ctx.save();
  ctx.translate(sway, 0);
  ctx.rotate(tilt);

  /* 腿：抬起来的那条膝盖折起，撑地的那条伸直 */
  for(var s = 0; s < 2; s++){
    var sg = s ? 1 : -1;
    var lift = s ? liftB : liftA;          /* 抬到最高的那条腿膝盖抬高、脚离地 */
    var hipX = sg * (cr ? 4.4 : 3.4);
    var kneeLift = lift * (cr ? 1.5 : 3.6);             /* 膝盖抬升 */
    var kneeY = cr ? (-7.8 - kneeLift) : (hipY * 0.45 - kneeLift);
    var kneeX = sg * (cr ? (6.6 + lift * 0.8) : (4.2 + lift * 2.0));   /* 抬腿时膝盖向外撇 */
    var ankX = sg * (cr ? (6.0 + lift * 1.2) : (4.0 + lift * 3.4));    /* 脚跟着往外、往前甩 */
    var ankleY = cr ? (-1.0 - Math.pow(lift, 1.4) * 2.2) : (-2.8 - Math.pow(lift, 1.4) * 6.4);
    var toeDrop = lift * 2.6;              /* 脚尖下垂 */
    /* 裤腿：小棱柱切成大腿/膝/小腿/踝四段，每段两个折面 */
    var cA = s ? '#3A4856' : '#2D3945', cB = s ? '#2B3743' : '#222D38';
    var midKY = (hipY + kneeY) * 0.5;
    /* 大腿：上端宽、靠近膝盖收一点，外侧比内侧亮 */
    poly(ctx, [[hipX - sg * 3.5, hipY + 1.6], [hipX + sg * 3.4, hipY + 1.2], [kneeX + sg * 2.9, kneeY - 0.4],
               [kneeX + sg * 0.9, kneeY + 0.4], [kneeX - sg * 1.4, kneeY + 0.6], [hipX - sg * 2.2, hipY + 2.4]]);
    ctx.fillStyle = cA; ctx.fill();
    /* 大腿内侧的暗面 */
    poly(ctx, [[hipX - sg * 0.6, hipY + 2.2], [kneeX - sg * 0.2, kneeY + 0.2], [kneeX - sg * 1.6, kneeY + 0.7], [hipX - sg * 2.3, hipY + 2.5]]);
    ctx.fillStyle = cB; ctx.fill();
    /* 膝盖：一块朝外的小棱面，不是一根直筒 */
    poly(ctx, [[kneeX - sg * 2.6, kneeY - 0.9], [kneeX + sg * 1.6, kneeY - 1.2], [kneeX + sg * 2.3, kneeY + 1.5],
               [kneeX + sg * 0.6, kneeY + 1.9], [kneeX - sg * 1.9, kneeY + 1.2]]);
    ctx.fillStyle = 'rgba(176,206,232,.30)'; ctx.fill();
    /* 小腿：上宽下窄、外踝略鼓 */
    var calfX = (kneeX + ankX) * 0.5 + sg * 0.5;
    poly(ctx, [[kneeX - sg * 2.0, kneeY + 1.0], [kneeX + sg * 2.1, kneeY + 1.3], [calfX + sg * 1.7, (kneeY + ankleY) * 0.45],
               [ankX + sg * 1.5, ankleY], [ankX - sg * 1.9, ankleY + 0.2], [calfX - sg * 1.7, (kneeY + ankleY) * 0.42]]);
    ctx.fillStyle = cB; ctx.fill();
    poly(ctx, [[kneeX + sg * 0.2, kneeY + 1.1], [kneeX + sg * 2.1, kneeY + 1.4], [calfX + sg * 1.7, (kneeY + ankleY) * 0.45],
               [ankX + sg * 1.5, ankleY + 0.1], [ankX + sg * 0.2, ankleY + 0.1], [calfX + sg * 0.1, (kneeY + ankleY) * 0.44]]);
    ctx.fillStyle = 'rgba(150,184,214,.14)'; ctx.fill();
    /* 裤脚口：折一下压在鞋面上 */
    poly(ctx, [[ankX - sg * 1.9, ankleY - 0.2], [ankX + sg * 1.6, ankleY], [ankX + sg * 1.9, ankleY + 1.0], [ankX - sg * 1.9, ankleY + 0.9]]);
    ctx.fillStyle = 'rgba(12,18,24,.55)'; ctx.fill();
    /* 鞋：鞋头翘起、鞋口压脚背、鞋底一道亮边，三个折面 */
    var ty0 = ankleY + 0.8 + toeDrop * 0.2;
    ctx.fillStyle = '#151B22';
    poly(ctx, [[ankX - 3.0, ty0 + 0.2], [ankX - 2.0, ty0 - 0.7], [ankX + 1.9, ty0 - 0.9], [ankX + 3.2, ty0 + 1.2 + toeDrop * 0.5],
               [ankX + 2.6, ty0 + 2.6 + toeDrop * 0.4], [ankX - 2.4, ty0 + 2.7]]);
    ctx.fill();
    /* 鞋面受光的那一斜条 */
    poly(ctx, [[ankX - 2.6, ty0 + 0.1], [ankX + 1.7, ty0 - 0.2], [ankX + 2.5, ty0 + 1.0], [ankX + 1.4, ty0 + 1.3], [ankX - 2.5, ty0 + 1.2]]);
    ctx.fillStyle = 'rgba(150,176,204,.22)'; ctx.fill();
    /* 鞋尖 */
    poly(ctx, [[ankX + 2.1, ty0 + 0.5], [ankX + 3.2, ty0 + 1.2 + toeDrop * 0.5], [ankX + 2.7, ty0 + 2.4], [ankX + 2.0, ty0 + 1.9]]);
    ctx.fillStyle = 'rgba(180,202,224,.16)'; ctx.fill();
    /* 鞋底：一窄条亮边，脚才落在地上 */
    poly(ctx, [[ankX - 2.6, ty0 + 2.6], [ankX + 2.6, ty0 + 2.5], [ankX + 2.4, ty0 + 3.2], [ankX - 2.6, ty0 + 3.3]]);
    ctx.fillStyle = 'rgba(190,212,232,.20)'; ctx.fill();
  }

  /* 远侧手臂先画，躯干压在上面；近侧手臂最后画 */
  drawArm(ctx, 0, shY, sw * 1.15, fx, fy, 0.16, cr ? 3.4 : 0, cr ? 2.2 : 0);   /* 远侧臂 */

  /* 躯干：溜肩→腋窝收进去→腰收窄→下摆放开，十几个折面，不是一块板 */
  var bg = ctx.createLinearGradient(-9, 0, 9, 0);
  bg.addColorStop(0, '#8AA6BE'); bg.addColorStop(0.3, '#5A7488'); bg.addColorStop(0.7, '#2F404D'); bg.addColorStop(1, '#161F27');
  ctx.fillStyle = bg;
  poly(ctx, [[-4.2, hipY + 1.4], [-5.2, hipY - 0.6], [-5.5, hipY - 2.4], [-5.3, ty(12.6)], [-6.0, ty(9.6)],
             [-6.4, ty(5.8)], [-6.5, ty(3.0)], [-6.0, ty(0.6)], [-4.8, ty(-1.7)], [-3.4, ty(-2.7)],
             [-1.4, ty(-3.2)], [0.8, ty(-3.1)], [2.8, ty(-2.6)], [4.6, ty(-1.6)], [5.8, ty(-0.2)],
             [6.4, ty(2.2)], [6.6, ty(4.6)], [6.3, ty(9.0)], [5.6, ty(12.8)], [5.6, hipY - 2.4],
             [5.3, hipY - 0.4], [4.4, hipY + 1.4], [0.2, hipY + 2.2]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(176,206,232,.26)'; ctx.lineWidth = 1.1; ctx.stroke();
  /* 肩头两块三角肌的折面，肩才不是一条横线 */
  ctx.fillStyle = 'rgba(186,214,238,.20)';
  poly(ctx, [[-5.4, ty(-0.9)], [-2.6, ty(-2.8)], [-3.0, ty(2.6)], [-5.9, ty(3.0)]]); ctx.fill();
  poly(ctx, [[3.6, ty(-2.1)], [5.8, ty(-0.3)], [6.0, ty(3.0)], [3.2, ty(2.4)]]); ctx.fill();
  /* 腋窝的暗三角 + 腰侧收进去的暗面 */
  ctx.fillStyle = 'rgba(8,13,19,.26)';
  poly(ctx, [[-6.5, ty(3.4)], [-4.9, ty(4.6)], [-5.0, ty(8.6)], [-6.1, ty(8.4)]]); ctx.fill();
  poly(ctx, [[6.4, ty(3.6)], [5.0, ty(4.8)], [5.2, ty(10.6)], [6.1, ty(10.4)]]); ctx.fill();
  /* 胸口受光的一大片 + 中间的明暗分界 */
  ctx.fillStyle = 'rgba(214,236,252,.10)';
  poly(ctx, [[-4.4, ty(-2.2)], [0.4, ty(-2.8)], [0.6, ty(7.0)], [-4.0, ty(6.4)]]); ctx.fill();
  ctx.strokeStyle = 'rgba(10,16,24,.34)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(0.8, ty(-2.6)); ctx.quadraticCurveTo(1.4, ty(6.0), 0.6, hipY - 2.4); ctx.stroke();
  /* 内沿暗压：衣身从"一块板"变成有厚度的筒 */
  innerRim(ctx, [[-4.2, hipY + 1.4], [-5.2, hipY - 0.6], [-5.5, hipY - 2.4], [-5.3, ty(12.6)], [-6.0, ty(9.6)],
                 [-6.4, ty(5.8)], [-6.5, ty(3.0)], [-6.0, ty(0.6)], [-4.8, ty(-1.7)], [-3.4, ty(-2.7)],
                 [-1.4, ty(-3.2)], [0.8, ty(-3.1)], [2.8, ty(-2.6)], [4.6, ty(-1.6)], [5.8, ty(-0.2)],
                 [6.4, ty(2.2)], [6.6, ty(4.6)], [6.3, ty(9.0)], [5.6, ty(12.8)], [5.6, hipY - 2.4],
                 [5.3, hipY - 0.4], [4.4, hipY + 1.4], [0.2, hipY + 2.2]], 1.5, 'rgba(6,11,17,.34)');
  /* 胸廓两侧各一片竖向折面：肋骨撑起来的起伏 */
  ctx.fillStyle = 'rgba(226,242,255,.07)';
  poly(ctx, [[-4.6, ty(1.2)], [-2.0, ty(2.0)], [-2.4, ty(8.2)], [-4.9, ty(7.0)]]); ctx.fill();
  poly(ctx, [[2.6, ty(1.6)], [5.2, ty(2.4)], [5.4, ty(8.6)], [3.0, ty(7.8)]]); ctx.fill();
  /* 腰上收进去的一条窄暗面 */
  ctx.fillStyle = 'rgba(8,13,20,.22)';
  poly(ctx, [[-5.0, ty(11.6)], [0.2, ty(12.2)], [0.2, ty(15.0)], [-4.9, ty(14.4)]]); ctx.fill();
  /* 衣摆的两道折线，交代衣服是套在身上的 */
  ctx.strokeStyle = 'rgba(168,200,226,.16)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-3.4, ty(8.4)); ctx.quadraticCurveTo(-4.4, ty(13.0), -3.6, hipY - 1.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.8, ty(8.8)); ctx.quadraticCurveTo(4.6, ty(13.4), 3.8, hipY - 1.2); ctx.stroke();
  /* 胸前翻领两片 + 衬衫三角 */
  ctx.fillStyle = 'rgba(16,24,32,.38)';
  poly(ctx, [[-4.2, ty(-1.9)], [0.6, ty(3.2)], [-1.8, ty(7.6)], [-6.6, ty(1.8)]]); ctx.fill();
  poly(ctx, [[4.2, ty(-1.7)], [-0.6, ty(3.4)], [1.8, ty(7.6)], [6.6, ty(2.0)]]); ctx.fill();
  ctx.fillStyle = 'rgba(236,244,250,.72)';
  poly(ctx, [[-4.0, ty(-2.0)], [0.4, ty(3.0)], [4.0, ty(-2.0)], [0, ty(-2.8)]]);
  ctx.fill();
  /* 下摆与腰带 */
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  poly(ctx, [[-5.4, hipY + 0.2], [0, hipY + 1.4], [5.4, hipY + 0.2], [4.8, hipY - 1.8], [-4.8, hipY - 1.8]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(14,19,26,.6)';
  poly(ctx, [[-5.2, hipY - 1.5], [5.2, hipY - 1.5], [5.0, hipY + 0.4], [-5.0, hipY + 0.4]]);
  ctx.fill();

  drawArm(ctx, 1, shY, -sw * 1.15, fx, fy, (P.light && P.bat > 0) ? 0.92 : 0.24, cr ? 3.4 : 0, cr ? 2.2 : 0);  /* 近侧臂：握着手电就是扣紧的 */

  /* 脖子 */
  seg(ctx, -0.2, headY + 3.0, 0, headY + 7.4, 2.0, 2.4, '#966F4E');

  /* 头：十边形颅骨 + 下颌两条折线，脸是"立起来"的 */
  var hg = ctx.createRadialGradient(-2.4, headY - 3.0, 1.2, 0, headY, 8.0);
  hg.addColorStop(0, '#F9E4CB'); hg.addColorStop(0.46, '#D2A781'); hg.addColorStop(1, '#6C4F37');
  ctx.fillStyle = hg;
  poly(ctx, [[-headR * 0.62, headY - 4.4], [-headR * 0.20, headY - headR * 0.98], [headR * 0.44, headY - headR * 0.86],
             [headR * 0.92, headY - headR * 0.24], [headR * 0.82, headY + headR * 0.42], [headR * 0.30, headY + headR * 0.92],
             [-headR * 0.34, headY + headR * 0.90], [-headR * 0.82, headY + headR * 0.34], [-headR * 0.90, headY - headR * 0.30]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,88,62,.45)'; ctx.lineWidth = 0.7; ctx.stroke();
  /* 耳朵 */
  ctx.fillStyle = '#C39572';
  poly(ctx, [[-headR * 0.92, headY - 0.4], [-headR * 1.10, headY + 0.2], [-headR * 0.98, headY + 1.8], [-headR * 0.84, headY + 1.4]]); ctx.fill();
  poly(ctx, [[headR * 0.92, headY - 0.4], [headR * 1.10, headY + 0.2], [headR * 0.98, headY + 1.8], [headR * 0.84, headY + 1.4]]); ctx.fill();
  /* 头发：碎刘海拆成几撮，每撮自己一片、自己的明暗，不是一顶帽子 */
  var hairTop = function(pt){
    var g = ctx.createLinearGradient(0, headY - 9, 0, headY + 2.6);
    g.addColorStop(0, pt[0]); g.addColorStop(0.55, pt[1]); g.addColorStop(1, pt[2]);
    return g;
  };
  /* 后层（后脑那一圈，最暗） */
  ctx.fillStyle = hairTop(['#3B4753', '#1B242E', '#0A0F15']);
  poly(ctx, [[-headR * 1.04, headY + 0.4], [-headR * 1.06, headY - headR * 0.70], [-headR * 0.54, headY - headR * 1.20],
             [0.4, headY - headR * 1.32], [headR * 0.62, headY - headR * 1.08], [headR * 1.06, headY - headR * 0.60],
             [headR * 1.02, headY + 0.8], [headR * 0.40, headY - 2.4], [-headR * 0.44, headY - 2.6]]);
  ctx.fill();
  /* 左撮刘海：从眉梢斜切到鬓角 */
  ctx.fillStyle = hairTop(['#5B6B79', '#2A3542', '#0D131B']);
  poly(ctx, [[-headR * 1.00, headY + 1.6], [-headR * 1.02, headY - headR * 0.68], [-headR * 0.46, headY - headR * 1.16],
             [-headR * 0.10, headY - headR * 1.02], [-headR * 0.30, headY - headR * 0.24], [-headR * 0.52, headY + 0.9],
             [-headR * 0.40, headY + 0.2], [-headR * 0.62, headY - 0.8]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,176,200,.16)';
  poly(ctx, [[-headR * 0.94, headY - headR * 0.60], [-headR * 0.52, headY - headR * 1.06], [-headR * 0.38, headY - headR * 0.86], [-headR * 0.86, headY - headR * 0.44]]);
  ctx.fill();
  /* 右撮刘海：比左边短一点，露出发际的斜度 */
  ctx.fillStyle = hairTop(['#4C5A68', '#222C38', '#0B1017']);
  poly(ctx, [[headR * 0.14, headY - headR * 1.14], [headR * 0.62, headY - headR * 1.06], [headR * 1.02, headY - headR * 0.58],
             [headR * 0.98, headY + 1.2], [headR * 0.74, headY + 0.4], [headR * 0.52, headY - 0.9],
             [headR * 0.34, headY + 0.3], [headR * 0.22, headY - 0.6]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,176,200,.13)';
  poly(ctx, [[headR * 0.30, headY - headR * 1.02], [headR * 0.66, headY - headR * 0.92], [headR * 0.72, headY - headR * 0.68], [headR * 0.38, headY - headR * 0.80]]);
  ctx.fill();
  /* 顶上一撮压住发旋 */
  ctx.fillStyle = hairTop(['#66757F', '#2E3945', '#111821']);
  poly(ctx, [[-headR * 0.32, headY - headR * 1.24], [headR * 0.16, headY - headR * 1.36], [headR * 0.52, headY - headR * 1.12],
             [headR * 0.30, headY - headR * 0.94], [-headR * 0.20, headY - headR * 1.02]]);
  ctx.fill();
  /* 翘起来的两根发尖 */
  ctx.fillStyle = '#1E2731';
  poly(ctx, [[headR * 0.06, headY - headR * 1.22], [headR * 0.42, headY - headR * 1.58], [headR * 0.34, headY - headR * 1.04]]);
  ctx.fill();
  poly(ctx, [[-headR * 0.28, headY - headR * 1.22], [-headR * 0.64, headY - headR * 1.50], [-headR * 0.46, headY - headR * 1.00]]);
  ctx.fill();
  /* 发丝的分缝：两三道暗线，头发才有走向 */
  ctx.strokeStyle = 'rgba(8,12,18,.55)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(-headR * 0.30, headY - headR * 1.08); ctx.quadraticCurveTo(-headR * 0.52, headY - headR * 0.42, -headR * 0.56, headY + 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(headR * 0.16, headY - headR * 1.10); ctx.quadraticCurveTo(headR * 0.44, headY - headR * 0.46, headR * 0.56, headY + 0.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(138,166,190,.20)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(headR * 0.02, headY - headR * 1.16); ctx.quadraticCurveTo(headR * 0.20, headY - headR * 0.60, headR * 0.26, headY - headR * 0.10); ctx.stroke();

  /* 眉骨阴影 + 眼睛 */
  ctx.fillStyle = 'rgba(76,52,36,.18)';
  poly(ctx, [[-3.8, headY - 2.0], [-0.6, headY - 2.5], [-0.4, headY - 1.4], [-3.6, headY - 1.0]]); ctx.fill();
  poly(ctx, [[3.8, headY - 2.0], [0.6, headY - 2.5], [0.4, headY - 1.4], [3.6, headY - 1.0]]); ctx.fill();
  var eyY = headY + 1.0 + fy * 0.9;
  /* 眼白 + 瞳孔，眼睛不是两个洞 */
  ctx.fillStyle = 'rgba(238,232,222,.82)';
  poly(ctx, [[fx * 1.9 - 2.9, eyY - 0.4], [fx * 1.9 - 1.4, eyY - 1.0], [fx * 1.9 - 1.4, eyY + 1.0], [fx * 1.9 - 2.8, eyY + 0.9]]); ctx.fill();
  poly(ctx, [[fx * 1.9 + 1.4, eyY - 1.0], [fx * 1.9 + 2.9, eyY - 0.4], [fx * 1.9 + 2.8, eyY + 0.9], [fx * 1.9 + 1.4, eyY + 1.0]]); ctx.fill();
  ctx.fillStyle = 'rgba(26,20,16,.94)';
  poly(ctx, [[fx * 1.9 - 2.5, eyY - 0.2], [fx * 1.9 - 1.7, eyY - 0.5], [fx * 1.9 - 1.7, eyY + 0.9], [fx * 1.9 - 2.4, eyY + 0.8]]); ctx.fill();
  poly(ctx, [[fx * 1.9 + 1.7, eyY - 0.5], [fx * 1.9 + 2.5, eyY - 0.2], [fx * 1.9 + 2.4, eyY + 0.8], [fx * 1.9 + 1.7, eyY + 0.9]]); ctx.fill();
  /* 上眼睑 */
  ctx.strokeStyle = 'rgba(58,38,26,.55)'; ctx.lineWidth = 0.65;
  ctx.beginPath(); ctx.moveTo(fx * 1.9 - 2.9, eyY - 0.6); ctx.lineTo(fx * 1.9 - 1.4, eyY - 1.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx * 1.9 + 1.4, eyY - 1.2); ctx.lineTo(fx * 1.9 + 2.9, eyY - 0.6); ctx.stroke();
  /* 鼻子与嘴 */
  ctx.fillStyle = 'rgba(120,86,60,.55)';
  poly(ctx, [[fx * 1.2 + 0.2, headY + 2.0], [fx * 1.2 + 1.0, headY + 2.6], [fx * 1.2 + 0.1, headY + 3.0]]); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,42,.55)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-1.5, headY + 4.1); ctx.quadraticCurveTo(0, headY + 4.7, 1.6, headY + 4.0); ctx.stroke();
  /* 受光的一侧 */
  ctx.fillStyle = 'rgba(255,244,226,.18)';
  poly(ctx, [[-headR * 0.58, headY - 3.4], [-headR * 0.16, headY - 4.6], [-headR * 0.24, headY - 1.6], [-headR * 0.66, headY - 1.2]]); ctx.fill();

  if(P.light && P.bat > 0){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fl = ctx.createRadialGradient(0, 2, 2, 0, 2, 34);
    fl.addColorStop(0, 'rgba(255,224,172,.12)');
    fl.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.ellipse(0, 2, 34, 19, 0, 0, 6.3); ctx.fill();
    ctx.restore();
    /* 手电：位置跟着近侧那只手的腕子走，筒身从掌心里伸出去 */
    var wrX = 8.8 - sw * 1.4 + fx * 0.4;
    var wrY = shY + 18.2 - Math.abs(sw) * 0.9 + sw * 1.6;
    var dl = Math.hypot(fx * 0.85 + 0.86, fy * 0.62 + 0.62) || 1;
    var tdx = (fx * 0.85 + 0.86) / dl, tdy = (fy * 0.62 + 0.62) / dl;
    var tk0x = wrX + tdx * 0.9, tk0y = wrY + tdy * 0.9 + 0.5;
    var tLen = 5.2, wA = 1.45, wB = 1.85;
    var p1x = -tdy, p1y = tdx;   /* 垂直于筒身的法向，用来量宽度 */
    /* 筒身：近端略细、远端略粗，一条棱面压在下面 */
    ctx.fillStyle = '#1B232D';
    poly(ctx, [[tk0x + p1x * wA, tk0y + p1y * wA],
               [tk0x + tdx * tLen + p1x * wB, tk0y + tdy * tLen + p1y * wB],
               [tk0x + tdx * tLen - p1x * wB, tk0y + tdy * tLen - p1y * wB],
               [tk0x - p1x * wA, tk0y - p1y * wA]]);
    ctx.fill();
    /* 筒身上的一道受光棱，别做成一根黑棍 */
    ctx.fillStyle = 'rgba(168,196,224,.30)';
    poly(ctx, [[tk0x + p1x * wA * 0.5, tk0y + p1y * wA * 0.5],
               [tk0x + tdx * tLen * 0.92 + p1x * wB * 0.5, tk0y + tdy * tLen * 0.92 + p1y * wB * 0.5],
               [tk0x + tdx * tLen * 0.92 + p1x * wB * 0.02, tk0y + tdy * tLen * 0.92 + p1y * wB * 0.02],
               [tk0x + p1x * wA * 0.06, tk0y + p1y * wA * 0.06]]);
    ctx.fill();
    /* 灯头：一圈比筒身粗的箍 */
    var hdx = tk0x + tdx * (tLen - 1.3), hdy = tk0y + tdy * (tLen - 1.3);
    ctx.fillStyle = '#232C37';
    poly(ctx, [[hdx + p1x * (wB + 0.9), hdy + p1y * (wB + 0.9)],
               [hdx + tdx * 1.9 + p1x * (wB + 0.5), hdy + tdy * 1.9 + p1y * (wB + 0.5)],
               [hdx + tdx * 1.9 - p1x * (wB + 0.5), hdy + tdy * 1.9 - p1y * (wB + 0.5)],
               [hdx - p1x * (wB + 0.9), hdy - p1y * (wB + 0.9)]]);
    ctx.fill();
    /* 镜头：亮起来的那一小片 */
    var lensX = hdx + tdx * 2.0, lensY = hdy + tdy * 2.0;
    ctx.fillStyle = 'rgba(255,248,222,.98)';
    ngon(ctx, lensX, lensY, 1.9, 1.9, 8, 0.2, 0.05); ctx.fill();
    ctx.fillStyle = 'rgba(255,226,168,.30)';
    ngon(ctx, lensX + tdx * 0.2, lensY + tdy * 0.2, 2.6, 2.6, 8, 0.2, 0.05); ctx.fill();
    /* 握持：手指从筒身上面压过来，拇指在里侧 */
    /* 握住：掌压在筒身上，四根指节从上面扣过来，拇指在另一侧 */
    ctx.fillStyle = '#C9A279';
    var g0 = 0.35, g1 = 2.55, gw = wA + 0.55;
    poly(ctx, [[tk0x + tdx * g0 + p1x * gw, tk0y + tdy * g0 + p1y * gw],
               [tk0x + tdx * g1 + p1x * gw, tk0y + tdy * g1 + p1y * gw],
               [tk0x + tdx * g1 - p1x * gw, tk0y + tdy * g1 - p1y * gw],
               [tk0x + tdx * g0 - p1x * gw, tk0y + tdy * g0 - p1y * gw]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(104,70,48,.55)'; ctx.lineWidth = 0.55;
    for(var fgr = 1; fgr <= 3; fgr++){
      var fpos = g0 + (g1 - g0) * fgr / 3.4;
      ctx.beginPath();
      ctx.moveTo(tk0x + tdx * fpos + p1x * gw * 0.92, tk0y + tdy * fpos + p1y * gw * 0.92);
      ctx.lineTo(tk0x + tdx * fpos - p1x * gw * 0.92, tk0y + tdy * fpos - p1y * gw * 0.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#BE9670';
    poly(ctx, [[tk0x - p1x * (wA + 1.0), tk0y - p1y * (wA + 1.0)],
               [tk0x + tdx * 2.1 - p1x * (wA + 0.2), tk0y + tdy * 2.1 - p1y * (wA + 0.2)],
               [tk0x + tdx * 2.3 - p1x * (wA - 0.8), tk0y + tdy * 2.3 - p1y * (wA - 0.8)],
               [tk0x - p1x * (wA - 0.7), tk0y - p1y * (wA - 0.7)]]);
    ctx.fill();
  }
  /* 轮廓光：朝光的一侧描一条暖边，暗底里人是被光"剥"出来的，不是贴上去的 */
  if(lit2){
    var rs = fx >= 0 ? 1 : -1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,232,188,.26)'; ctx.lineWidth = 1.25;
    ctx.beginPath();
    if(rs > 0) ctx.arc(0, headY, headR * 1.06, -1.32, -0.16);
    else ctx.arc(0, headY, headR * 1.06, -2.98, -1.82);
    ctx.stroke();
    /* 肩背外缘跟着描一段，人就有了体积 */
    ctx.beginPath();
    if(rs > 0){ ctx.moveTo(6.5, shY + 8.2); ctx.lineTo(6.7, shY + 3.4); ctx.lineTo(5.7, shY - 0.5); ctx.lineTo(3.4, shY - 2.3); }
    else { ctx.moveTo(-6.5, shY + 8.4); ctx.lineTo(-6.7, shY + 3.2); ctx.lineTo(-5.4, shY - 1.2); ctx.lineTo(-2.4, shY - 3.0); }
    ctx.strokeStyle = 'rgba(255,228,182,.22)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,196,.08)'; ctx.lineWidth = 4.0; ctx.stroke();
    ctx.restore();
  }
  /* 跑起来脚下带起的一点灰：让位移有速度感 */
  if(moving && P.run){
    for(var du = 0; du < 5; du++){
      var dph = (t * 2.6 + du * 0.21) % 1;
      ctx.fillStyle = 'rgba(198,216,232,' + (0.13 * (1 - dph)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(-fx * (7 + dph * 13) + (du % 2 ? 3.5 : -3.5), 1.0 - dph * 6.5, 0.8 + dph * 1.3, 0, 6.3);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
}

/* 两段骨 IK：从 (ax,ay) 到 (bx,by)，两段长 L1/L2，bend 决定膝盖往哪边拐 */
function ik2(ax, ay, bx, by, L1, L2, bend){
  var dx = bx - ax, dy = by - ay;
  var d = Math.hypot(dx, dy) || 0.001;
  if(d > L1 + L2 - 0.05) d = L1 + L2 - 0.05;
  var a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  var hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  var ux = dx / (Math.hypot(dx, dy) || 0.001), uy = dy / (Math.hypot(dx, dy) || 0.001);
  var mx = ax + ux * a, my = ay + uy * a;
  return [mx - uy * hh * bend, my + ux * hh * bend];
}

/* 侧身（profile）主角：走路/跑动时用这一套，停下再转回正面 */
function drawPlayerSide(ctx, dir, ph, run, crouch){
  var t = G.elapsed;
  var strideLen = crouch ? 5.2 : (run ? 9.2 : 7.6);
  var bob = Math.abs(Math.sin(ph)) * (crouch ? 0.6 : 1.0);
  var hipY  = (crouch ? -15.6 : -21.6) + bob;
  var shY   = (crouch ? -30.4 : -38.0) + bob * 1.2;
  var headY = (crouch ? -37.9 : -44.3) + bob * 1.2;
  var OUT = 'rgba(7,11,16,.88)';

  ctx.save();
  ctx.scale(dir, 1);
  drawShadow(ctx, 0, 1.4, 12.6, 4.6, 0.55);

  /* ---------- 腿：髋宽→膝窄→腓肠肌→细踝 ---------- */
  /* 一段肢体拆成两片折面：朝外一片亮、贴躯干一片暗，端头收窄 */
  function limb(a, b, wA, wB, cL, cD, outSign, ol){
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    var nx = -dy / L, ny = dx / L;
    if((nx * (outSign === undefined ? 1 : outSign)) < 0){ nx = -nx; ny = -ny; }
    ctx.fillStyle = cD;
    poly(ctx, [[a[0] + nx * wA, a[1] + ny * wA], [b[0] + nx * wB, b[1] + ny * wB],
               [b[0] - nx * wB * 0.16, b[1] - ny * wB * 0.16], [a[0] - nx * wA * 0.16, a[1] - ny * wA * 0.16]]);
    ctx.fill();
    ctx.fillStyle = cL;
    poly(ctx, [[a[0] - nx * wA * 0.16, a[1] - ny * wA * 0.16], [b[0] - nx * wB * 0.16, b[1] - ny * wB * 0.16],
               [b[0] - nx * wB, b[1] - ny * wB], [a[0] - nx * wA, a[1] - ny * wA]]);
    ctx.fill();
    if(ol){
      /* 近侧那条腿勾一圈墨线：裤子和外套、和地板才分得开 */
      ctx.strokeStyle = 'rgba(7,11,16,.62)'; ctx.lineWidth = 0.8;
      poly(ctx, [[a[0] + nx * wA, a[1] + ny * wA], [b[0] + nx * wB, b[1] + ny * wB],
                 [b[0] - nx * wB, b[1] - ny * wB], [a[0] - nx * wA, a[1] - ny * wA]]);
      ctx.stroke();
    }
    return [nx, ny];
  }

  function leg(ph2, near, offx){
    offx = offx || 0;
    var fw = strideLen * Math.sin(ph2);
    var swingK = Math.max(0, Math.cos(ph2));          /* 1=摆动到最高 0=踩在地上 */
    var lift = swingK * (crouch ? 2.3 : (run ? 3.2 : 2.0));
    /* 后蹬：脚已经甩到身后、又快离地时，脚跟抬起、脚尖压地，步子才有推力 */
    var backK = Math.max(0, -Math.sin(ph2));
    var heelUp = backK * (1 - swingK * 0.9) * (crouch ? 1.0 : (run ? 2.6 : 1.8));
    var footX = fw + offx, footY = -1.9 - lift - heelUp * 0.35;
    /* 抬腿那一刻膝盖抬起来、蹬地那一刻压直：不是一直半蹲着挪 */
    var kneeBend = -(0.34 + 0.66 * (0.5 + 0.5 * Math.cos(ph2)));
    var kn = ik2(offx, hipY + 0.8, footX, footY - 2.0 - heelUp * 0.35, 10.9, 11.1, kneeBend);
    var thighL = near ? '#4E6274' : '#28323D';
    var thighD = near ? '#354556' : '#1A232D';
    var calfL  = near ? '#48596C' : '#232D37';
    var calfD  = near ? '#2E3D4B' : '#161E26';
    var hipP = [offx, hipY + 1.4];
    var knP = [kn[0], kn[1]];
    var ax = footX, ay = footY - 2.2 - heelUp * 0.3;

    /* 大腿：整段两片折面，上粗下细 */
    limb(hipP, knP, 3.6, 2.5, thighL, thighD, 1, near);
    /* 裤缝的一道硬棱：从胯边往膝盖斜下去 */
    ctx.strokeStyle = 'rgba(196,220,242,.22)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(hipP[0] + 2.2, hipP[1] + 0.6); ctx.lineTo(knP[0] + 1.6, knP[1] - 0.4); ctx.stroke();
    /* 膝盖：一块朝外的折面棱 + 一道压下去的暗边 */
    ctx.fillStyle = near ? '#54687C' : '#2E3A47';
    poly(ctx, [[knP[0] + 2.6, knP[1] - 1.9], [knP[0] - 1.6, knP[1] - 2.2],
               [knP[0] - 1.9, knP[1] + 1.9], [knP[0] + 2.3, knP[1] + 1.6]]); ctx.fill();
    ctx.fillStyle = 'rgba(206,228,246,.18)';
    poly(ctx, [[knP[0] + 2.5, knP[1] - 1.6], [knP[0] + 0.4, knP[1] - 1.9],
               [knP[0] + 0.5, knP[1] - 0.2], [knP[0] + 2.4, knP[1] + 0.1]]); ctx.fill();

    /* 膝：一块折面压在骨节上，上下两段不留黑缝 */
    ctx.fillStyle = near ? '#4A5D70' : '#26313C';
    poly(ctx, [[knP[0] - 2.5, knP[1] - 1.1], [knP[0] + 2.4, knP[1] - 0.9], [knP[0] + 2.6, knP[1] + 1.2],
               [knP[0] - 1.0, knP[1] + 1.9], [knP[0] - 2.6, knP[1] + 0.8]]); ctx.fill();
    /* 小腿：上段带腓肠肌鼓包，往脚踝收窄 */
    var calfA = [knP[0] * 0.86 + ax * 0.14, knP[1] * 0.84 + ay * 0.16];
    limb(knP, calfA, 2.3, 2.5, calfL, calfD, 1, near);
    ctx.fillStyle = calfL;
    ngon(ctx, calfA[0] - knP[0] * 0.0 + 0.4, calfA[1] - 0.8, 2.5, 3.2, 8, 0.12, 0.05); ctx.fill();
    limb(calfA, [ax, ay], 2.5, 1.2, calfL, calfD, 1, near);
    /* 远侧腿：沿后缘补一道冷边光，两条腿才不糊成一块 */
    if(!near){
      ctx.strokeStyle = 'rgba(150,182,208,.17)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(hipP[0] - 3.4, hipP[1] + 1.0); ctx.quadraticCurveTo(knP[0] - 2.6, (hipP[1] + knP[1]) * 0.5, knP[0] - 2.5, knP[1]);
      ctx.lineTo(ax - 1.6, ay - 1.4); ctx.stroke();
    }
    /* 踝：踝骨那一小块，裤脚和脚掌之间接住 */
    ctx.fillStyle = near ? '#33414F' : '#1D262F';
    poly(ctx, [[ax - 1.9, ay - 1.2], [ax + 1.7, ay - 1.4], [ax + 1.5, ay + 1.2], [ax - 1.8, ay + 1.0]]); ctx.fill();
    /* 裤脚：压一道折，比小腿略宽 */
    ctx.fillStyle = near ? '#2A3947' : '#1B242E';
    poly(ctx, [[ax - 2.0, ay - 2.6], [ax + 1.9, ay - 2.9], [ax + 1.7, ay + 0.2], [ax - 2.2, ay + 0.2]]); ctx.fill();
    ctx.fillStyle = 'rgba(198,222,244,.14)';
    poly(ctx, [[ax - 1.8, ay - 2.4], [ax + 1.7, ay - 2.6], [ax + 1.6, ay - 1.9], [ax - 1.9, ay - 1.8]]); ctx.fill();

    /* 鞋：鞋面受光斜条 / 鞋尖 / 鞋底 / 后跟，三层折面 */
    /* 脚掌绕踝滚：前摆时脚尖翘起，后蹬时脚尖压下去 */
    var ang = -0.28 * Math.cos(ph2) + heelUp * 0.22 + (crouch ? 0.06 : 0);
    ctx.save();
    ctx.translate(footX + heelUp * 0.5, footY - heelUp);
    ctx.rotate(ang);
    ctx.fillStyle = near ? '#161D25' : '#0D141B';
    poly(ctx, [[-3.9, -2.3], [3.0, -2.8], [5.8, -0.5], [5.4, 1.7], [-4.1, 1.8]]); ctx.fill();
    /* 鞋面主体 */
    ctx.fillStyle = near ? '#222C36' : '#161E27';
    poly(ctx, [[-3.5, -1.9], [2.6, -2.4], [4.3, -0.9], [3.9, 1.2], [-3.6, 1.3]]); ctx.fill();
    /* 受光的一条斜带 */
    ctx.fillStyle = near ? 'rgba(176,204,230,.30)' : 'rgba(150,180,208,.14)';
    poly(ctx, [[-3.2, -1.7], [2.4, -2.2], [3.2, -1.3], [1.0, -0.5], [-3.3, -0.4]]); ctx.fill();
    /* 鞋尖折面 */
    ctx.fillStyle = near ? '#2C3946' : '#1C262F';
    poly(ctx, [[3.9, -1.2], [5.5, -0.4], [5.1, 1.3], [3.7, 1.1]]); ctx.fill();
    /* 后跟的暗折面 */
    ctx.fillStyle = 'rgba(6,10,14,.55)';
    poly(ctx, [[-3.7, -1.9], [-2.4, -2.0], [-2.5, 1.3], [-3.8, 1.3]]); ctx.fill();
    /* 鞋底窄亮边 */
    ctx.fillStyle = '#0B1015';
    poly(ctx, [[-4.0, 1.2], [5.2, 1.2], [5.0, 2.6], [-4.1, 2.6]]); ctx.fill();
    ctx.strokeStyle = 'rgba(150,186,214,.16)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-3.6, 2.4); ctx.lineTo(4.8, 2.4); ctx.stroke();
    ctx.restore();
  }

  /* ---------- 手臂：前后摆，肘微弯，袖口 + 手 ---------- */
  function armHand(ph2, near, holding){
    var swh = Math.sin(ph2 - 0.22);
    var aoff = near ? 0.6 : -1.4;
    var amp = near ? 5.6 : 4.6;
    var handX = clamp(amp * swh, -5.6, 5.9) + aoff;
    var handY = shY + 15.0 - Math.abs(swh) * 1.3 + (swh > 0 ? 0.55 : -0.45);
    if(holding){ handX = 7.6 + swh * 0.4; handY = shY + 14.4 - Math.abs(swh) * 0.5; }
    return [handX, handY];
  }

  function arm(ph2, near, holding){
    /* 手比肩慢半拍：手臂不是硬杆，甩到后面时被带一下 */
    var sw = Math.sin(ph2), swh = Math.sin(ph2 - 0.22);
    var aoff = near ? 0.6 : -1.4;
    var hpos0 = armHand(ph2, near, holding);
    var handX = hpos0[0], handY = hpos0[1];
    var sx = 1.1, sy = shY + 1.6;
    var el = ik2(sx, sy, handX, handY, 9.2, 8.8, 1);
    var sleeveA = near ? '#465C74' : '#27364A';
    var sleeveB = near ? '#33465A' : '#1C2836';
    var armL = near ? '#C9A279' : '#9E7E5C';
    var armD = near ? '#B18D68' : '#8A6C4E';

    /* 上臂两片折面 + 肩头三角肌 */
    limb([sx, sy], el, 3.9, 3.2, sleeveA, sleeveB, 1, near);
    ctx.fillStyle = near ? 'rgba(186,216,242,.26)' : 'rgba(120,150,180,.14)';
    poly(ctx, [[sx + 0.4, sy - 0.6], [sx + 2.9, sy + 1.0], [sx + 1.2, sy + 3.4], [sx - 1.0, sy + 0.9]]); ctx.fill();
    /* 袖子上的硬棱（沿上臂朝下） */
    ctx.strokeStyle = near ? 'rgba(198,224,246,.30)' : 'rgba(112,142,172,.16)';
    ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(sx + 2.2, sy + 0.4); ctx.lineTo(el[0] + 1.9, el[1] - 0.6); ctx.stroke();

    /* 肘：一块朝外的棱面 */
    ctx.fillStyle = near ? '#3D5065' : '#22303D';
    poly(ctx, [[el[0] + 3.1, el[1] - 2.1], [el[0] - 1.7, el[1] - 2.3],
               [el[0] - 1.9, el[1] + 1.8], [el[0] + 2.9, el[1] + 1.6]]); ctx.fill();
    ctx.fillStyle = 'rgba(200,226,248,.16)';
    poly(ctx, [[el[0] + 2.9, el[1] - 1.8], [el[0] + 0.3, el[1] - 2.1],
               [el[0] + 0.4, el[1] - 0.4], [el[0] + 2.8, el[1] - 0.1]]); ctx.fill();

    /* 前臂：两片折面，往腕子收细 */
    var wp = [handX, handY - 1.5];
    limb(el, wp, 2.3, 1.5, sleeveA, sleeveB, 1, near);
    /* 袖口：翻起的一道边 */
    var cuffT = 0.86;
    var cx0 = el[0] + (wp[0] - el[0]) * cuffT, cy0 = el[1] + (wp[1] - el[1]) * cuffT;
    ctx.fillStyle = near ? '#202C39' : '#141C26';
    poly(ctx, [[cx0 - 1.9, cy0 - 2.5], [cx0 + 1.9, cy0 - 2.7], [cx0 + 1.6, cy0 + 1.2], [cx0 - 2.1, cy0 + 1.0]]); ctx.fill();
    ctx.fillStyle = 'rgba(190,218,242,.16)';
    poly(ctx, [[cx0 - 1.7, cy0 - 2.3], [cx0 + 1.7, cy0 - 2.5], [cx0 + 1.6, cy0 - 1.6], [cx0 - 1.8, cy0 - 1.4]]); ctx.fill();

    /* 手：掌背 + 四指并起来的一道边 + 两节拇指 + 指甲 */
    ctx.fillStyle = armD;
    poly(ctx, [[handX - 1.5, handY - 2.6], [handX + 1.25, handY - 2.8], [handX + 1.75, handY + 0.3],
               [handX + 1.0, handY + 2.1], [handX - 0.9, handY + 2.2], [handX - 1.65, handY + 0.2]]); ctx.fill();
    ctx.fillStyle = armL;
    poly(ctx, [[handX - 0.35, handY - 2.6], [handX + 1.15, handY - 2.35], [handX + 1.25, handY + 0.3],
               [handX + 0.15, handY + 0.5]]); ctx.fill();
    /* 并起来的手指：三根粗的，末端错开，勾一道墨线才不糊成一饼 */
    var sGrip = holding ? 0.9 : 0.2;
    var sLen = [1.05, 1.28, 1.1];
    for(var sf = 0; sf < 3; sf++){
      var srx = handX - 0.62 + sf * 0.54, sry = handY + 1.55;
      var stx = srx + 0.1 + sGrip * 0.28, sty = sry + sLen[sf] - sGrip * 0.4;
      ctx.strokeStyle = 'rgba(26,17,11,.5)'; ctx.lineWidth = 0.95; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(srx, sry - 0.1); ctx.lineTo(stx, sty); ctx.stroke();
      ctx.strokeStyle = sf === 1 ? armL : armD; ctx.lineWidth = 0.68;
      ctx.beginPath(); ctx.moveTo(srx, sry - 0.05); ctx.lineTo(stx, sty - 0.05); ctx.stroke();
      if(sf !== 2){
        ctx.fillStyle = 'rgba(240,214,190,.7)';
        poly(ctx, [[stx - 0.2, sty - 0.05], [stx + 0.18, sty - 0.02], [stx + 0.16, sty + 0.3], [stx - 0.18, sty + 0.26]]);
        ctx.fill();
      }
    }
    /* 掌背的筋与腕子的转折 */
    ctx.strokeStyle = 'rgba(138,98,68,.42)'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(handX + 0.2, handY - 2.6); ctx.lineTo(handX + 0.4, handY + 1.9); ctx.stroke();
    /* 拇指：两节，从掌的内侧挑出来 */
    ctx.fillStyle = armL;
    poly(ctx, [[handX - 1.6, handY - 1.3], [handX - 2.45, handY - 0.2], [handX - 1.85, handY + 0.9], [handX - 1.15, handY + 0.1]]); ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,58,.5)'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(handX - 2.0, handY - 0.4); ctx.lineTo(handX - 1.45, handY + 0.35); ctx.stroke();
    ctx.fillStyle = 'rgba(240,214,190,.62)';
    poly(ctx, [[handX - 2.4, handY - 0.3], [handX - 2.05, handY - 0.5], [handX - 1.85, handY + 0.05], [handX - 2.25, handY + 0.2]]);
    ctx.fill();
    return [handX, handY];
  }

  /* ================= 远侧先画 ================= */
  leg(ph + Math.PI, false, crouch ? -2.8 : -1.9);
  arm(ph, false);

  /* ---------- 躯干：胸口前挺、背带弧、收腰、衣摆外张 ---------- */
  /* 踏步时躯干绕髋轻轻前后转：整段锁死的躯干是最像纸片的地方 */
  /* 蹲着走是趴低身子往前蹭：整条躯干前倾得更多，不是把站着的人按矮 */
  var twist = Math.sin(ph) * (run ? 0.055 : (crouch ? 0.028 : 0.038)) + (crouch ? 0.30 : 0.03);
  ctx.save(); ctx.translate(0, hipY); ctx.rotate(twist); ctx.translate(0, -hipY);
  var bg = ctx.createLinearGradient(6, shY, -6, hipY + 3);
  bg.addColorStop(0, '#93AEC6'); bg.addColorStop(0.30, '#5C7793');
  bg.addColorStop(0.66, '#33485B'); bg.addColorStop(1, '#18232E');
  ctx.fillStyle = bg;
  poly(ctx, [[-4.0, shY + 0.4], [3.4, shY - 0.4], [4.8, shY + 2.8], [4.7, shY + 6.4],
             [3.9, shY + 10.4], [4.3, hipY - 2.6], [5.4, hipY + 2.6], [3.0, hipY + 3.4],
             [-3.6, hipY + 3.6], [-5.2, hipY + 2.2], [-4.4, hipY - 2.2], [-4.6, shY + 10.0],
             [-4.9, shY + 6.0], [-4.5, shY + 2.8]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,17,.72)'; ctx.lineWidth = 0.9; ctx.stroke();
  innerRim(ctx, [[-4.0, shY + 0.4], [3.4, shY - 0.4], [4.8, shY + 2.8], [4.7, shY + 6.4],
                 [3.9, shY + 10.4], [4.3, hipY - 2.6], [5.4, hipY + 2.6], [3.0, hipY + 3.4],
                 [-3.6, hipY + 3.6], [-5.2, hipY + 2.2], [-4.4, hipY - 2.2], [-4.6, shY + 10.0],
                 [-4.9, shY + 6.0], [-4.5, shY + 2.8]], 1.3, 'rgba(6,10,16,.32)');
  /* 胸前一片、腰侧一片：侧面躯干不是一块平板 */
  ctx.fillStyle = 'rgba(232,246,255,.09)';
  poly(ctx, [[1.2, shY + 1.6], [4.2, shY + 2.2], [4.3, shY + 7.4], [1.6, shY + 8.0]]); ctx.fill();
  ctx.fillStyle = 'rgba(8,13,20,.24)';
  poly(ctx, [[-4.2, shY + 8.4], [-2.2, shY + 8.8], [-2.6, hipY - 1.0], [-4.4, hipY - 0.4]]); ctx.fill();
  /* 后背受光的一道边 */
  ctx.strokeStyle = 'rgba(168,204,234,.22)'; ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(-4.2, shY + 1.8); ctx.lineTo(-4.7, shY + 8.0);
  ctx.quadraticCurveTo(-4.6, hipY - 1.0, -4.9, hipY + 2.0); ctx.stroke();
  /* 前襟暗面 + 白衬衫三角 */
  ctx.fillStyle = 'rgba(12,19,27,.46)';
  poly(ctx, [[3.4, shY + 0.6], [4.6, shY + 3.2], [3.9, hipY - 5.6], [3.3, hipY - 5.4]]); ctx.fill();
  ctx.fillStyle = 'rgba(242,246,250,.72)';
  poly(ctx, [[2.5, shY + 0.0], [3.4, shY + 2.0], [2.1, shY + 2.9], [1.7, shY + 1.0]]); ctx.fill();
  /* 翻领 */
  ctx.fillStyle = 'rgba(28,40,52,.9)';
  poly(ctx, [[1.9, shY + 2.0], [4.0, shY + 2.2], [3.0, shY + 5.4], [1.6, shY + 4.4]]); ctx.fill();
  /* 肩缝 */
  ctx.strokeStyle = 'rgba(10,15,22,.5)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(2.0, shY + 0.8); ctx.quadraticCurveTo(1.2, shY + 5.0, 0.4, shY + 8.4); ctx.stroke();
  /* 口袋盖 */
  ctx.fillStyle = 'rgba(16,24,33,.5)';
  poly(ctx, [[2.2, hipY - 5.2], [4.3, hipY - 5.4], [4.1, hipY - 3.4], [2.4, hipY - 3.2]]); ctx.fill();
  /* 衣摆的折面与开衩 */
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  poly(ctx, [[-3.6, hipY + 3.6], [3.0, hipY + 3.4], [2.6, hipY + 0.6], [-3.4, hipY + 0.4]]); ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,17,.55)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-1.4, hipY + 0.8); ctx.lineTo(-1.8, hipY + 3.6); ctx.stroke();
  /* 校服外套的后摆：比身体慢半拍往后甩，跑起来甩得更开 */
  var flap = Math.sin(ph - 0.65) * (run ? 2.2 : 1.5);
  var flg = ctx.createLinearGradient(-4.4, hipY, -3.0, hipY + 5);
  flg.addColorStop(0, 'rgba(38,52,66,.95)'); flg.addColorStop(1, 'rgba(16,23,31,.92)');
  ctx.fillStyle = flg;
  poly(ctx, [[-3.4, hipY + 0.6], [-4.8, hipY + 2.3], [-4.9 - flap * 0.35, hipY + 4.5 + Math.abs(flap) * 0.3],
             [-3.2, hipY + 3.6], [-2.6, hipY + 1.9]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(7,11,16,.55)'; ctx.lineWidth = 0.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(150,186,214,.20)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-3.4, hipY + 1.6); ctx.lineTo(-4.9 - flap * 0.35, hipY + 5.0 + Math.abs(flap) * 0.3); ctx.stroke();
  /* 前襟下摆：步子往前时被顶起来一点 */
  var flapF = Math.sin(ph - 1.5) * (run ? 1.8 : 1.2);
  ctx.fillStyle = 'rgba(26,37,49,.85)';
  poly(ctx, [[2.6, hipY + 0.6], [4.6, hipY + 2.2], [4.4 + flapF * 0.5, hipY + 4.6], [2.8, hipY + 3.8]]);
  ctx.fill();
  /* 腰侧的两道褶：跟着摆幅一深一浅 */
  ctx.strokeStyle = 'rgba(10,16,24,.38)'; ctx.lineWidth = 0.7;
  var crease = Math.sin(ph) * 0.7;
  ctx.beginPath(); ctx.moveTo(1.6, hipY - 3.2); ctx.quadraticCurveTo(2.2 + crease, hipY - 1.2, 1.9, hipY + 1.0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2.2, hipY - 2.6); ctx.quadraticCurveTo(-2.7 - crease, hipY - 0.8, -2.4, hipY + 1.2); ctx.stroke();
  ctx.restore();

  /* 头颈跟躯干同向转，但只跟一半：身体晃、脑袋稳一点，人味就出来了 */
  ctx.save(); ctx.translate(0, shY); ctx.rotate(twist * (crouch ? 0.86 : 0.45)); ctx.translate(0, -shY);

  /* ---------- 脖子 ---------- */
  /* 脖子：梯形从领口斜上顶进下颌，大半被头和领子压住，只露一小截 */
  var nk0x = crouch ? 1.9 : 0.8, nk0y = shY + 2.0, nk1x = crouch ? 2.1 : 1.4, nk1y = headY + 5.0;
  ctx.fillStyle = '#5C4433';
  poly(ctx, [[nk0x - 3.3, nk0y + 0.4], [nk0x + 3.1, nk0y - 0.4], [nk1x + 2.7, nk1y + 0.6], [nk1x - 2.5, nk1y + 1.2]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(12,8,6,.62)';
  poly(ctx, [[nk0x + 0.2, nk0y - 0.2], [nk0x + 3.0, nk0y - 0.4], [nk1x + 2.6, nk1y + 0.5], [nk1x + 0.6, nk1y + 0.9]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,186,158,.16)';
  poly(ctx, [[nk0x - 3.0, nk0y + 0.2], [nk0x - 0.8, nk0y - 0.1], [nk1x - 1.4, nk1y + 0.9], [nk1x - 2.2, nk1y + 1.1]]);
  ctx.fill();
  /* 立起来的衬衫领：压住颈根 */
  ctx.fillStyle = '#C8D3DC';
  poly(ctx, [[nk0x - 3.0, shY + 2.8], [nk0x + 2.8, shY + 2.0], [nk0x + 2.2, shY - 1.2], [nk0x - 2.6, shY - 0.2]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(40,58,74,.35)';
  poly(ctx, [[nk0x - 3.0, shY + 2.8], [nk0x + 2.8, shY + 2.0], [nk0x + 2.5, shY + 1.1], [nk0x - 2.9, shY + 1.9]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(18,14,10,.36)';
  poly(ctx, [[0.1, shY + 2.2], [3.2, shY + 1.4], [2.8, shY - 0.8], [-0.3, shY - 0.2]]); ctx.fill();

  /* ---------- 头：侧面（额—眉—鼻梁—鼻头—人中—唇—下巴—下颌角—耳—后脑） ---------- */
  var hx = crouch ? 1.6 : 0.4, hy = headY - 0.4;
  var hg = ctx.createRadialGradient(hx - 1.8, hy - 3.4, 1.2, hx + 0.6, hy + 1.0, 9.0);
  hg.addColorStop(0, '#FBE9D4'); hg.addColorStop(0.42, '#DCB38A'); hg.addColorStop(1, '#7B5A3E');
  ctx.fillStyle = hg;
  poly(ctx, [[hx - 4.9, hy - 2.6], [hx - 4.6, hy + 2.0], [hx - 3.2, hy + 4.6], [hx - 1.0, hy + 5.9],
             [hx + 1.3, hy + 6.0], [hx + 3.2, hy + 4.9], [hx + 4.5, hy + 4.4], [hx + 5.1, hy + 2.6],
             [hx + 5.0, hy + 1.9], [hx + 5.9, hy + 1.4], [hx + 6.3, hy + 0.4], [hx + 5.2, hy - 0.5],
             [hx + 5.0, hy - 2.2], [hx + 4.0, hy - 4.0], [hx + 1.8, hy - 6.0], [hx - 1.2, hy - 6.4],
             [hx - 3.4, hy - 5.4], [hx - 4.7, hy - 4.0]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(88,60,42,.45)'; ctx.lineWidth = 0.6; ctx.stroke();

  /* 脸颊与下颌的明暗 */
  ctx.fillStyle = 'rgba(168,118,82,.20)';
  poly(ctx, [[hx - 3.6, hy + 0.4], [hx - 1.0, hy + 1.6], [hx + 0.8, hy + 5.0], [hx - 2.2, hy + 5.0], [hx - 4.4, hy + 1.8]]); ctx.fill();
  ctx.fillStyle = 'rgba(74,50,34,.24)';
  poly(ctx, [[hx - 1.2, hy + 5.4], [hx + 3.0, hy + 5.0], [hx + 4.2, hy + 4.6], [hx - 1.4, hy + 6.0]]); ctx.fill();

  /* 耳朵：耳廓 + 耳甲 */
  ctx.fillStyle = '#C0956F';
  poly(ctx, [[hx - 3.0, hy + 0.6], [hx - 4.1, hy + 1.2], [hx - 4.0, hy + 3.0], [hx - 2.7, hy + 2.8]]); ctx.fill();
  ctx.strokeStyle = 'rgba(112,74,54,.6)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(hx - 3.3, hy + 1.2); ctx.quadraticCurveTo(hx - 3.8, hy + 2.0, hx - 3.1, hy + 2.5); ctx.stroke();

  /* 头发：从额头压过颅顶、绕到后脑与后颈（包住整个后脑，别露“秃背”） */
  var hair = ctx.createLinearGradient(hx - 1.0, hy - 9.2, hx + 2.4, hy + 2.0);
  hair.addColorStop(0, '#5E6D7C'); hair.addColorStop(0.5, '#2A3540'); hair.addColorStop(1, '#0B1118');
  ctx.fillStyle = hair;
  poly(ctx, [[hx + 4.4, hy - 3.0], [hx + 4.2, hy - 4.4], [hx + 1.6, hy - 6.4], [hx - 1.6, hy - 6.8],
             [hx - 4.2, hy - 5.6], [hx - 5.6, hy - 3.0], [hx - 5.4, hy + 1.4], [hx - 4.6, hy + 3.0],
             [hx - 3.4, hy + 2.2], [hx - 3.6, hy - 0.8], [hx - 2.0, hy - 3.0], [hx + 0.6, hy - 3.6],
             [hx + 2.6, hy - 3.2], [hx + 3.6, hy - 2.0], [hx + 3.4, hy - 1.2], [hx + 2.0, hy - 2.4],
             [hx - 0.2, hy - 2.6], [hx - 1.8, hy - 1.4], [hx - 2.6, hy + 0.6], [hx - 3.0, hy + 1.2],
             [hx - 3.0, hy - 1.0]]);
  ctx.fill();
  /* 后颈的发尾 */
  poly(ctx, [[hx - 5.2, hy + 1.2], [hx - 6.3, hy + 4.2], [hx - 4.8, hy + 4.4], [hx - 4.0, hy + 2.0]]); ctx.fill();
  /* 翘起的一撮 */
  poly(ctx, [[hx - 0.2, hy - 6.6], [hx + 2.4, hy - 9.2], [hx + 3.4, hy - 6.2]]); ctx.fill();
  /* 发丝高光 */
  ctx.strokeStyle = 'rgba(158,190,216,.34)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(hx - 3.6, hy - 0.4); ctx.quadraticCurveTo(hx - 5.4, hy - 3.6, hx - 2.6, hy - 5.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 1.8, hy - 5.6); ctx.quadraticCurveTo(hx + 3.2, hy - 4.8, hx + 3.6, hy - 3.2); ctx.stroke();

  /* 眉骨 */
  ctx.strokeStyle = 'rgba(58,38,26,.78)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(hx + 1.2, hy - 2.6); ctx.quadraticCurveTo(hx + 2.8, hy - 3.2, hx + 4.3, hy - 2.7); ctx.stroke();
  /* 眼：上眼睑 + 眼白 + 瞳孔 + 高光 + 下眼睑 */
  ctx.fillStyle = 'rgba(246,238,226,.92)';
  poly(ctx, [[hx + 1.9, hy - 0.3], [hx + 2.8, hy - 1.2], [hx + 4.0, hy - 0.8], [hx + 4.0, hy + 0.9], [hx + 2.1, hy + 0.8]]); ctx.fill();
  ctx.fillStyle = 'rgba(28,22,18,.95)';
  ctx.beginPath(); ctx.arc(hx + 3.3, hy + 0.2, 0.85, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,246,.7)';
  ctx.beginPath(); ctx.arc(hx + 3.0, hy - 0.2, 0.26, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(44,28,20,.85)'; ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.moveTo(hx + 1.8, hy - 0.5); ctx.lineTo(hx + 4.2, hy - 0.9); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,84,62,.5)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(hx + 2.2, hy + 1.0); ctx.lineTo(hx + 3.9, hy + 1.1); ctx.stroke();

  /* 鼻：鼻梁暗面 + 鼻头 + 鼻翼 + 鼻孔 */
  ctx.fillStyle = 'rgba(150,104,72,.26)';
  poly(ctx, [[hx + 4.2, hy - 1.4], [hx + 4.8, hy - 0.6], [hx + 4.9, hy + 1.4], [hx + 4.2, hy + 1.2]]); ctx.fill();
  ctx.fillStyle = 'rgba(238,198,164,.95)';
  poly(ctx, [[hx + 4.5, hy - 1.2], [hx + 6.5, hy + 0.7], [hx + 6.2, hy + 1.7], [hx + 5.0, hy + 1.9], [hx + 4.4, hy + 0.6]]); ctx.fill();
  ctx.fillStyle = 'rgba(120,80,58,.55)';
  ctx.beginPath(); ctx.ellipse(hx + 5.6, hy + 1.8, 0.6, 0.4, 0, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(96,62,46,.5)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(hx + 4.6, hy + 1.9); ctx.quadraticCurveTo(hx + 5.1, hy + 2.4, hx + 6.0, hy + 1.9); ctx.stroke();

  /* 人中 + 唇（上唇线、下唇、唇缝） */
  ctx.strokeStyle = 'rgba(150,96,80,.45)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(hx + 5.0, hy + 2.2); ctx.lineTo(hx + 5.2, hy + 2.7); ctx.stroke();
  ctx.fillStyle = 'rgba(176,104,92,.30)';
  poly(ctx, [[hx + 4.4, hy + 2.9], [hx + 5.2, hy + 2.8], [hx + 5.0, hy + 3.5], [hx + 4.2, hy + 3.4]]); ctx.fill();
  ctx.strokeStyle = 'rgba(112,62,54,.62)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(hx + 4.1, hy + 3.1); ctx.quadraticCurveTo(hx + 4.7, hy + 3.5, hx + 5.2, hy + 3.0); ctx.stroke();

  /* 受光面（额头与颊） */
  ctx.fillStyle = 'rgba(255,248,234,.16)';
  poly(ctx, [[hx - 3.4, hy - 4.2], [hx + 0.2, hy - 5.8], [hx + 1.6, hy - 3.6], [hx - 2.2, hy - 2.6]]); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,234,.10)';
  poly(ctx, [[hx + 1.6, hy + 1.6], [hx + 4.0, hy + 1.4], [hx + 3.4, hy + 3.6], [hx + 1.2, hy + 3.4]]); ctx.fill();

  ctx.restore();   /* 头部旋转收束：腿不能跟着头转 */

  /* ================= 近侧压在最后 ================= */
  leg(ph, true, crouch ? 1.2 : 0.7);
  /* 近侧手臂长在躯干上，跟着躯干一起转 */
  ctx.save(); ctx.translate(0, shY); ctx.rotate(twist); ctx.translate(0, -shY);
  var nHand = armHand(ph + Math.PI, true, P.light && P.bat > 0);

  /* 先摆筒身，再把拳压上去：筒身从拳心穿过去，镜头在前 */
  if(P.light && P.bat > 0){
    ctx.save();
    var hxp = nHand[0] - 1.2, hyp = nHand[1] - 0.9;
    var r0 = 1.30, r1 = 1.45;
    /* 筒身：尾盖到灯座，一整条圆柱 */
    var tg = ctx.createLinearGradient(0, hyp - r1, 0, hyp + r1);
    tg.addColorStop(0, '#55636F'); tg.addColorStop(0.34, '#39434F');
    tg.addColorStop(0.72, '#202933'); tg.addColorStop(1, '#10161D');
    ctx.fillStyle = tg;
    poly(ctx, [[hxp - 1.7, hyp - r0 * 0.86], [hxp + 6.6, hyp - r1], [hxp + 6.6, hyp + r1], [hxp - 1.7, hyp + r0 * 0.86]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,10,14,.75)'; ctx.lineWidth = 0.5;
    poly(ctx, [[hxp - 1.7, hyp - r0 * 0.86], [hxp + 6.6, hyp - r1], [hxp + 6.6, hyp + r1], [hxp - 1.7, hyp + r0 * 0.86]]);
    ctx.stroke();
    /* 尾盖 */
    ctx.fillStyle = '#10171E';
    poly(ctx, [[hxp - 1.7, hyp - r0 * 0.86], [hxp - 0.6, hyp - r0 * 0.95], [hxp - 0.6, hyp + r0 * 0.95], [hxp - 1.7, hyp + r0 * 0.86]]);
    ctx.fill();
    /* 筒身上缘的受光棱 */
    ctx.fillStyle = 'rgba(172,200,226,.34)';
    poly(ctx, [[hxp - 1.2, hyp - r0 * 0.62], [hxp + 6.3, hyp - r1 * 0.62], [hxp + 6.3, hyp - r1 * 0.30], [hxp - 1.2, hyp - r0 * 0.30]]);
    ctx.fill();
    /* 筒身下缘的暗棱 */
    ctx.fillStyle = 'rgba(4,7,11,.45)';
    poly(ctx, [[hxp - 1.2, hyp + r0 * 0.45], [hxp + 6.3, hyp + r1 * 0.45], [hxp + 6.3, hyp + r1], [hxp - 1.2, hyp + r0 * 0.86]]);
    ctx.fill();
    /* 灯头：一圈外扩的壳 */
    ctx.fillStyle = '#39434F';
    poly(ctx, [[hxp + 6.4, hyp - r1 - 0.62], [hxp + 8.1, hyp - r1 - 0.30],
               [hxp + 8.1, hyp + r1 + 0.30], [hxp + 6.4, hyp + r1 + 0.62]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(176,204,230,.26)';
    poly(ctx, [[hxp + 6.5, hyp - r1 - 0.52], [hxp + 8.0, hyp - r1 - 0.22], [hxp + 8.0, hyp - r1 + 0.12], [hxp + 6.5, hyp - r1 - 0.14]]);
    ctx.fill();
    /* 镜面：压在灯头里，不是凭空飘的一颗球 */
    ctx.fillStyle = 'rgba(255,246,214,.96)';
    ctx.beginPath(); ctx.ellipse(hxp + 7.95, hyp + 0.05, 0.85, r1 * 0.92, 0, 0, 6.3); ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fl = ctx.createRadialGradient(hxp + 6.5, hyp, 1.5, hxp + 6.5, hyp, 20);
    fl.addColorStop(0, 'rgba(255,228,180,.20)'); fl.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = fl;
    ctx.beginPath(); ctx.arc(hxp + 6.5, hyp, 20, 0, 6.3); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  /* 拳压在筒身上：手画在筒之后，筒身就从拳心穿过去 */
  arm(ph + Math.PI, true, P.light && P.bat > 0);
  ctx.restore();   /* 近侧手臂的躯干旋转收束 */

  ctx.restore();
}

/* 单条手臂：上臂 + 前臂 + 多边形手；swing 是这一步抬起的高度 */
function drawArm(ctx, side, shY, swing, fx, fy, holding, reach, pull){
  var sg = side ? 1 : -1;
  var shoX = sg * 7.4 + fx * sg * 0.5;
  var elbX = sg * (9.4 - swing * 0.5 - pull * 0.55) + fx * sg * 0.6;
  var wriX = sg * (8.8 - swing * 1.4 - pull) + fx * sg * 0.4;
  reach = reach || 0; pull = pull || 0;
  var elbY = shY + 11.2 + swing * 1.5 + reach * 0.45;
  var wriY = shY + 18.2 - Math.abs(swing) * 0.9 + swing * 1.6 + reach;
  var colA = side ? '#42596E' : '#31455A';
  var colB = side ? '#3B5064' : '#2B3D50';
  /* 和躯干之间留一道暗缝，但别在外面鼓出黑块 */
  seg(ctx, shoX - sg * 0.8, shY + 1.2, elbX - sg * 0.6, elbY, 2.3, 1.9, 'rgba(10,15,21,.7)');
  seg(ctx, elbX - sg * 0.6, elbY - 0.3, wriX - sg * 0.4, wriY, 1.9, 1.5, 'rgba(10,15,21,.7)');
  /* 上臂：袖子是一个上宽下窄的棱柱，外面亮、贴躯干那面暗 */
  var ua = [[shoX - sg * 2.5, shY - 0.2], [shoX + sg * 1.6, shY + 0.2], [elbX + sg * 1.9, elbY - 0.6],
            [elbX - sg * 1.9, elbY + 0.2], [shoX - sg * 2.7, shY + 3.6]];
  poly(ctx, ua); ctx.fillStyle = colA; ctx.fill();
  poly(ctx, [[shoX - sg * 1.1, shY + 0.4], [shoX + sg * 1.6, shY + 0.6], [elbX + sg * 1.9, elbY - 0.5], [elbX + sg * 0.4, elbY + 0.1]]);
  ctx.fillStyle = 'rgba(196,222,244,.20)'; ctx.fill();
  poly(ctx, [[shoX - sg * 2.5, shY + 0.4], [shoX - sg * 0.9, shY + 0.8], [elbX - sg * 0.4, elbY + 0.2], [elbX - sg * 1.9, elbY + 0.3]]);
  ctx.fillStyle = 'rgba(6,11,17,.34)'; ctx.fill();
  /* 肩头：一块朝上的三角肌折面 */
  ctx.fillStyle = 'rgba(160,190,218,.24)';
  poly(ctx, [[shoX - sg * 2.4, shY + 0.1], [shoX + sg * 2.0, shY - 0.4], [shoX + sg * 1.2, shY + 2.8], [shoX - sg * 2.2, shY + 2.4]]);
  ctx.fill();
  /* 肘：朝外的一块小棱面，手臂不是一根管子 */
  ctx.fillStyle = colB;
  poly(ctx, [[elbX - sg * 2.1, elbY - 0.6], [elbX + sg * 2.0, elbY - 0.4], [elbX + sg * 1.6, elbY + 1.6], [elbX - sg * 1.9, elbY + 1.4]]);
  ctx.fill();
  /* 前臂：越往下越细 */
  poly(ctx, [[elbX - sg * 1.9, elbY + 0.2], [elbX + sg * 1.7, elbY + 0.6], [wriX + sg * 1.3, wriY - 1.4],
             [wriX - sg * 1.5, wriY - 1.6]]);
  ctx.fillStyle = colB; ctx.fill();
  poly(ctx, [[elbX + sg * 0.2, elbY + 0.5], [elbX + sg * 1.7, elbY + 0.7], [wriX + sg * 1.3, wriY - 1.4], [wriX + sg * 0.2, wriY - 1.5]]);
  ctx.fillStyle = 'rgba(186,214,240,.16)'; ctx.fill();
  /* 袖口：一圈折起来的布 */
  ctx.fillStyle = 'rgba(10,16,24,.72)';
  poly(ctx, [[wriX - sg * 1.8, wriY - 2.2], [wriX + sg * 1.4, wriY - 2.4], [wriX + sg * 1.6, wriY - 0.2], [wriX - sg * 1.7, wriY - 0.4]]);
  ctx.fill();
  /* 手：掌 + 三根并指的粗指 + 拇指；握着手电时指头往里扣。小尺寸下要读成"一只手"，不是一把梳子 */
  var grip = (holding === undefined) ? 0.15 : holding;
  var hskin = '#C9A279', hdark = '#A2764F', htip = 'rgba(240,214,186,.75)';
  /* 腕：从袖口接出来的那一小段 */
  ctx.fillStyle = '#BD9269';
  poly(ctx, [[wriX - sg * 1.75, wriY - 0.9], [wriX + sg * 1.5, wriY - 1.1], [wriX + sg * 1.45, wriY + 0.5], [wriX - sg * 1.7, wriY + 0.6]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(248,220,188,.30)';
  poly(ctx, [[wriX - sg * 1.45, wriY - 0.7], [wriX + sg * 1.2, wriY - 0.9], [wriX + sg * 1.1, wriY - 0.3], [wriX - sg * 1.4, wriY - 0.2]]);
  ctx.fill();
  /* 掌：一块带圆角的梯形，右侧（朝内）压暗，外侧受光 */
  var pgr = ctx.createLinearGradient(wriX - sg * 1.9, wriY - 0.4, wriX + sg * 1.7, wriY + 2.6);
  pgr.addColorStop(0, '#D3AB82'); pgr.addColorStop(0.5, '#C09A74'); pgr.addColorStop(1, '#9A724E');
  ctx.fillStyle = pgr;
  poly(ctx, [[wriX - sg * 1.65, wriY + 0.1], [wriX + sg * 1.4, wriY - 0.15], [wriX + sg * 1.55, wriY + 1.5],
             [wriX + sg * 1.2, wriY + 2.45], [wriX - sg * 1.05, wriY + 2.55], [wriX - sg * 1.68, wriY + 1.7]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(26,17,11,.55)'; ctx.lineWidth = 0.4; ctx.stroke();
  /* 掌背那道受光的棱 */
  ctx.fillStyle = 'rgba(248,220,188,.26)';
  poly(ctx, [[wriX - sg * 1.35, wriY + 0.35], [wriX + sg * 1.15, wriY + 0.1], [wriX + sg * 1.18, wriY + 1.2], [wriX - sg * 1.3, wriY + 1.4]]);
  ctx.fill();
  /* 三根并指：粗细够、末端错开，指缝用暗线切出来 */
  var fRoot = wriY + 2.15, fW = 0.92, fLen = [2.05, 2.35, 1.95];
  for(var fi = 0; fi < 3; fi++){
    var fx0 = wriX + sg * (-1.02 + fi * 1.02);
    var L2 = fLen[fi] - grip * 0.55;
    var tipXs = fx0 + sg * grip * 0.42;
    ctx.fillStyle = (fi === 1) ? hskin : (fi === 0 ? '#C39C76' : '#B98F68');
    poly(ctx, [[fx0 - sg * fW * 0.5, fRoot], [fx0 + sg * fW * 0.5, fRoot - 0.1],
               [tipXs + sg * fW * 0.46, fRoot + L2 - 0.28], [tipXs + sg * fW * 0.28, fRoot + L2],
               [tipXs - sg * fW * 0.30, fRoot + L2 - 0.05], [fx0 - sg * fW * 0.48, fRoot + L2 - 0.5]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(26,17,11,.5)'; ctx.lineWidth = 0.34; ctx.stroke();
    /* 指缝：一根暗线，指头才是一根一根的 */
    ctx.strokeStyle = 'rgba(104,68,44,.42)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(fx0 + sg * fW * 0.5, fRoot + 0.15); ctx.lineTo(tipXs + sg * fW * 0.46, fRoot + L2 - 0.42); ctx.stroke();
    /* 指甲：只有中指和外侧那根露一点，别每根都点，会变成一排白点 */
    if(fi !== 2){
      ctx.fillStyle = htip;
      poly(ctx, [[tipXs - sg * fW * 0.30, fRoot + L2 - 0.42], [tipXs + sg * fW * 0.28, fRoot + L2 - 0.50],
                 [tipXs + sg * fW * 0.26, fRoot + L2 - 0.10], [tipXs - sg * fW * 0.26, fRoot + L2 - 0.02]]);
      ctx.fill();
    }
  }
  /* 掌骨与指根的一道横筋 */
  ctx.strokeStyle = 'rgba(140,100,70,.34)'; ctx.lineWidth = 0.45;
  ctx.beginPath(); ctx.moveTo(wriX - sg * 0.5, wriY + 0.9); ctx.lineTo(wriX - sg * 0.55, wriY + 2.0); ctx.stroke();
  /* 拇指：两节，扣紧时横过掌心 */
  var th0x = wriX - sg * 1.5, th0y = wriY + 0.5;
  var th1x = wriX - sg * (2.05 + grip * 0.22), th1y = wriY + 1.35 - grip * 0.25;
  var th2x = wriX - sg * (1.35 + grip * 0.6), th2y = wriY + 2.1 - grip * 0.7;
  ctx.strokeStyle = hdark; ctx.lineWidth = 1.15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(th0x, th0y); ctx.lineTo(th1x, th1y); ctx.lineTo(th2x, th2y); ctx.stroke();
  ctx.strokeStyle = '#D6AE85'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(th0x - sg * 0.1, th0y - 0.16); ctx.lineTo(th1x - sg * 0.1, th1y - 0.12); ctx.lineTo(th2x - sg * 0.1, th2y - 0.14); ctx.stroke();
  ctx.fillStyle = htip;
  poly(ctx, [[th2x - sg * 0.3, th2y - 0.18], [th2x + sg * 0.16, th2y - 0.1], [th2x + sg * 0.1, th2y + 0.24], [th2x - sg * 0.28, th2y + 0.18]]);
  ctx.fill();
}

function beamCache(){
  if(!P.light || P.bat <= 0){ BEAMCACHE = null; return; }
  var hideK = G.hiding ? 0.34 : 1;
  var bo = beamOrigin();
  BEAMCACHE = { ox: bo[0], oy: bo[1], face: P.face, hideK: hideK };
}

function drawBeam(ctx){
  BEAMCACHE = null;
  if(!P.light || P.bat <= 0) return;
  var hideK = G.hiding ? 0.34 : 1, hideA = G.hiding ? 0.45 : 1;
  var bgk = batGlowK();   /* v225：低电整体变暗 × 偶发闪烁 */
  var face = P.face;
  var bo = beamOrigin(), ox = bo[0], oy = bo[1];   /* v198：光从手里那支手电的镜片发出来 */
  var reach = 322 * hideK;
  var half = 0.62 * (G.hiding ? 0.7 : 1);
  /* 灯头随呼吸似的轻微抖一下，光柱才不像贴图 */
  var flick = (0.94 + Math.sin(G.elapsed * 9.3) * 0.028 + (Math.random() < 0.02 ? -0.12 : 0)) * bgk;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  /* ---- 一、柱体：沿深度衰减的径向渐变 × 角向柔边（v198：多层套叠，不再是一刀切的三角形） ---- */
  var lg = ctx.createRadialGradient(ox, oy, 5, ox, oy, reach * 1.02);
  lg.addColorStop(0, 'rgba(255,246,218,' + (0.205 * hideA * flick).toFixed(3) + ')');
  lg.addColorStop(0.18, 'rgba(255,240,201,' + (0.135 * hideA * flick).toFixed(3) + ')');
  lg.addColorStop(0.46, 'rgba(255,234,191,' + (0.072 * hideA * flick).toFixed(3) + ')');
  lg.addColorStop(0.76, 'rgba(255,230,186,' + (0.034 * hideA * flick).toFixed(3) + ')');
  lg.addColorStop(1, 'rgba(255,225,175,0)');
  ctx.fillStyle = lg;
  softFan(ctx, ox, oy, face, half * 1.24, reach, 48, 9, 1.7, ox, oy, 0, 0);
  /* 地面上的那一块亮：光落在地上，地上才真的亮起来（不是只有空气里一道灰） */
  var midD = Math.min(reach * 0.62, rayDist(ox, oy, face, reach * 0.62));
  var mx0 = ox + Math.cos(face) * midD, my0 = oy + Math.sin(face) * midD;
  ctx.save();
  ctx.translate(mx0, my0); ctx.rotate(face); ctx.scale(1, 0.52);
  var fg0 = ctx.createRadialGradient(0, 0, 4, 0, 0, 92 + 46 * (1 - midD / reach));
  fg0.addColorStop(0, 'rgba(255,246,222,' + (0.330 * hideA * flick).toFixed(3) + ')');
  fg0.addColorStop(0.55, 'rgba(255,238,202,' + (0.170 * hideA * flick).toFixed(3) + ')');
  fg0.addColorStop(1, 'rgba(255,238,200,0)');
  ctx.fillStyle = fg0;
  ctx.beginPath(); ctx.arc(0, 0, 92 + 46 * (1 - midD / reach), 0, 6.3); ctx.fill();
  ctx.restore();

  /* ---- 二、轴心的亮芯（v198：同样柔边——越靠轴心叠得越亮，往两侧渐渐没进外圈里） ---- */
  var hh2 = half * 0.60, rr2 = reach * 0.98;
  var g2 = ctx.createLinearGradient(ox, oy, ox + Math.cos(face) * rr2, oy + Math.sin(face) * rr2);
  g2.addColorStop(0, 'rgba(255,250,232,' + (0.175 * hideA * flick).toFixed(3) + ')');
  g2.addColorStop(0.32, 'rgba(255,244,214,' + (0.086 * hideA * flick).toFixed(3) + ')');
  g2.addColorStop(0.72, 'rgba(255,238,204,' + (0.030 * hideA * flick).toFixed(3) + ')');
  g2.addColorStop(1, 'rgba(255,236,200,0)');
  ctx.fillStyle = g2;
  softFan(ctx, ox, oy, face, hh2, rr2, 36, 9, 2.6, ox, oy, 0, 0);

  /* ---- 三、光尘：空气被照亮的那点颗粒。只在光束里、被墙挡住的不要 ---- */
  for(var d = 0; d < 18; d++){
    var seed = d * 1.7 + 0.31;
    var ph = (G.elapsed * 0.28 + seed) % 1;
    var dep = 18 + ph * reach * 0.86;
    var swayA = Math.sin(G.elapsed * 1.15 + seed * 9.1) * half * 0.72;
    var ang = face + swayA + ((seed * 3.77) % 1 - 0.5) * half * 0.5;
    if(rayDist(ox, oy, ang, dep + 3) < dep) continue;
    var mx = ox + Math.cos(ang) * dep, my = oy + Math.sin(ang) * dep * 0.94;
    var a = (1 - ph) * 0.55 * hideA * bgk;
    if(a < 0.02) continue;
    ctx.fillStyle = 'rgba(255,247,226,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(mx, my, 0.8 + 0.9 * (1 - ph), 0, 6.3); ctx.fill();
  }

  /* ---- 四、光斑：光打在墙/家具上的那一块，比周围明显亮 ----
     没有它，光柱就像悬在半空、并不"落到东西上" */
  var dHit = rayDist(ox, oy, face, reach);
  if(dHit < reach - 6){
    var hx = ox + Math.cos(face) * dHit, hy = oy + Math.sin(face) * dHit;
    var hr = 30 + 26 * (1 - dHit / reach);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(face);
    ctx.scale(1, 0.62);
    var ig = ctx.createRadialGradient(0, 0, 2, 0, 0, hr);
    ig.addColorStop(0, 'rgba(255,247,224,' + (0.40 * hideA * flick).toFixed(3) + ')');
    ig.addColorStop(0.5, 'rgba(255,238,200,' + (0.19 * hideA * flick).toFixed(3) + ')');
    ig.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.arc(0, 0, hr, 0, 6.3); ctx.fill();
    ctx.restore();
    /* 光斑再往外泼一点点，像反到旁边墙面上 */
    var sg = ctx.createRadialGradient(hx, hy, 2, hx, hy, hr * 2.1);
    sg.addColorStop(0, 'rgba(255,240,206,' + (0.11 * hideA * flick).toFixed(3) + ')');
    sg.addColorStop(1, 'rgba(255,238,200,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(hx, hy, hr * 2.1, 0, 6.3); ctx.fill();
  }

  /* ---- 五、灯头那团光：手里亮着的实物感 ---- */
  var hot = ctx.createRadialGradient(ox, oy, 1, ox, oy, 42 * hideA * flick);
  hot.addColorStop(0, 'rgba(255,246,220,' + (0.30 * hideA * flick).toFixed(3) + ')');
  hot.addColorStop(0.35, 'rgba(255,238,200,' + (0.13 * hideA * flick).toFixed(3) + ')');
  hot.addColorStop(1, 'rgba(255,230,180,0)');
  ctx.fillStyle = hot;
  ctx.beginPath(); ctx.arc(ox, oy, 42 * hideA * flick, 0, 6.3); ctx.fill();

  ctx.restore();
  BEAMCACHE = { ox: ox, oy: oy, face: P.face, hideK: hideK };
}

/* 握持的手：掌背 + 四段横过道具的指节 + 一根斜压上来的拇指
   道具先画、手后画，指节才会压在道具上，看着是"攥住"而不是"贴一张手" */
function gripHand(ctx, hx, hy, ang, sk, skD, sc){
  sc = sc || 1;
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(sc, sc);
  /* 拳：一小块，比道具宽一圈，道具从中间穿过去 */
  var pg = ctx.createLinearGradient(-2.0, -1.9, 1.8, 1.9);
  pg.addColorStop(0, sk); pg.addColorStop(0.62, sk); pg.addColorStop(1, skD);
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(-2.05, -1.50);
  ctx.quadraticCurveTo(-0.2, -1.95, 1.85, -1.42);
  ctx.quadraticCurveTo(2.35, 0, 1.85, 1.42);
  ctx.quadraticCurveTo(-0.2, 1.95, -2.05, 1.50);
  ctx.quadraticCurveTo(-2.50, 0, -2.05, -1.50);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(24,26,24,.55)'; ctx.lineWidth = 0.28;
  ctx.beginPath();
  ctx.moveTo(-2.05, -1.50);
  ctx.quadraticCurveTo(-0.2, -1.95, 1.85, -1.42);
  ctx.quadraticCurveTo(2.35, 0, 1.85, 1.42);
  ctx.quadraticCurveTo(-0.2, 1.95, -2.05, 1.50);
  ctx.stroke();
  /* 三道指缝：横过道具，说明是四根手指攥着 */
  for(var gh = 0; gh < 3; gh++){
    var fx2 = -1.05 + gh * 1.05;
    ctx.strokeStyle = 'rgba(30,32,30,.34)'; ctx.lineWidth = 0.20;
    ctx.beginPath();
    ctx.moveTo(fx2, -1.62);
    ctx.quadraticCurveTo(fx2 + 0.16, 0, fx2, 1.62);
    ctx.stroke();
  }
  /* 指背的光：只在朝上那一条棱上 */
  ctx.strokeStyle = 'rgba(255,252,244,.34)'; ctx.lineWidth = 0.26;
  ctx.beginPath();
  ctx.moveTo(-1.9, -1.34);
  ctx.quadraticCurveTo(-0.2, -1.78, 1.7, -1.28);
  ctx.stroke();
  /* 拇指：压在道具下侧 */
  ctx.fillStyle = skD;
  ctx.beginPath();
  ctx.moveTo(-1.5, 1.45);
  ctx.quadraticCurveTo(-0.1, 1.9, 1.0, 1.25);
  ctx.quadraticCurveTo(0.4, 1.05, -1.4, 1.05);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/* ---------- 鬼老师：黑发、红裙、一手试卷一手戒尺 ---------- */
/* 视野锥：她扫到哪儿、幽灵看到哪儿，都画在地上，方便你算身位 */
function drawVisionCone(ctx, x, y, face, dist, half, hot, id){
  if(dist < 40) return;
  var vc = hot ? '232,96,78' : '166,196,222';
  /* 视野也按墙裁：扇形每一角都打一条射线，到墙就停；再压尖刺+跟上一帧插值，免得端点乱跳 */
  var pts = coneFan(id || 'cone', x, y, face, half, dist, 56);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var g = ctx.createRadialGradient(x, y, 8, x, y, dist);
  g.addColorStop(0, 'rgba(' + vc + ',' + (hot ? 0.155 : 0.10) + ')');
  g.addColorStop(0.62, 'rgba(' + vc + ',' + (hot ? 0.095 : 0.055) + ')');
  g.addColorStop(1, 'rgba(' + vc + ',0)');
  ctx.fillStyle = g;
  fanPath(ctx, x, y, pts);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(' + vc + ',' + (hot ? 0.52 : 0.34) + ')';
  ctx.lineWidth = 1.2;
  /* 两侧的那两条边光，跟着射线打到的地方收住 */
  var a0 = pts[0], a1 = pts[pts.length - 1];
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(a0[0], a0[1]);
  ctx.moveTo(x, y); ctx.lineTo(a1[0], a1[1]);
  ctx.stroke();
  /* 外沿只铺一层很淡的收边，不描硬线，免得把墙壁的锯齿显出来 */
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(' + vc + ',1)';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for(var vi = 1; vi < pts.length; vi++) ctx.lineTo(pts[vi][0], pts[vi][1]);
  ctx.stroke();
  ctx.restore();
}
function drawVisionCones(ctx){
  for(var i = 0; i < GHOSTS.length; i++){
    var g = GHOSTS[i];
    if(g.lookT > 0) continue;                       /* 被引开时它谁也不看 */
    drawVisionCone(ctx, g.x, g.y, g.face, Math.min(g.range || 96, 200), 0.62, g.alert > 0, 'g' + i);
  }
  if(AI.floor === G.floor && (G.state === 'play' || G.state === 'winning')){
    var hot = AI.state === 'chase';
    drawVisionCone(ctx, AI.x, AI.y, AI.face, Math.min(AI.range || 240, 430), 0.62, hot, 'ai');
  }
}


/* ===== 一缕头发：一条逐渐收尖的带子，按骨链摆；密着排就成了整把头发 ===== */
function hairLock(ctx, ax, ay, dx, dy, len, w, ph, amp, t, col, hi){
  var L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  var nx = -dy, ny = dx;
  var P = [];
  for(var j = 0; j <= 4; j++){
    var f = j / 4, f2 = f * f;
    var sway = Math.sin(t * 1.5 + ph + f * 2.0) * amp * (0.15 + f2 * 1.35)
             + Math.sin(t * 2.9 + ph * 1.6 + f * 1.1) * amp * 0.30 * f
             + Math.sin(t * 0.62 + ph * 0.7) * amp * 0.22 * f2;
    P.push([ax + dx * len * f + nx * sway, ay + dy * len * f + ny * sway]);
  }
  function wf(f){ return w * (1 - 0.74 * f) * (0.9 + 0.18 * Math.sin(ph + f * 3.1)); }
  ctx.beginPath();
  for(var i = 0; i <= 4; i++){
    var ww = wf(i / 4);
    if(i === 0) ctx.moveTo(P[0][0] + nx * ww, P[0][1] + ny * ww);
    else ctx.quadraticCurveTo(P[i][0] + nx * ww, P[i][1] + ny * ww, (P[i][0] + P[i-1][0]) / 2 + nx * ww, (P[i][1] + P[i-1][1]) / 2 + ny * ww);
  }
  ctx.lineTo(P[4][0], P[4][1]);
  for(var i2 = 4; i2 >= 0; i2--){
    var ww2 = wf(i2 / 4);
    ctx.quadraticCurveTo(P[i2][0] - nx * ww2, P[i2][1] - ny * ww2, (P[i2][0] + P[Math.min(4, i2 + 1)][0]) / 2 - nx * ww2, (P[i2][1] + P[Math.min(4, i2 + 1)][1]) / 2 - ny * ww2);
  }
  ctx.closePath();
  ctx.fillStyle = col || '#07090D';
  ctx.fill();
  if(hi){
    ctx.strokeStyle = hi; ctx.lineWidth = 0.42;
    ctx.beginPath();
    ctx.moveTo(P[0][0] + nx * w * 0.92, P[0][1] + ny * w * 0.92);
    ctx.quadraticCurveTo(P[2][0] + nx * w * 0.34, P[2][1] + ny * w * 0.34, P[4][0], P[4][1]);
    ctx.stroke();
  }
}

function drawGhost(ctx, k, o){
  o = o || {};
  var t = o.t || 0, ch = o.chase, sw = o.sway || 0;
  /* 头发被'风'推着走：fTr 是往哪边飘（局部单位，越大越偏），fSp 是跑起来的强度 */
  var fTr = o.trail || 0, fSp = o.speed || 0;
  var fFlut = fSp * 0.85;   /* 跑动时在飘动上叠一层细快的抖动 */
  var st = (o.strike == null) ? -1 : o.strike;
  var mo = o.mouth || 0;   /* 0=闭嘴 1=张开说话 */
  ctx.save();
  ctx.scale(k, k);

  /* 身后拖到腰下的长发 */
  var hs = Math.sin(t * 1.9) * 1.8 * (1 + fSp * 0.8) + (ch ? Math.sin(t * 8.5) * 1.2 : 0)
         + fTr * 1.35 + Math.sin(t * 6.4) * fFlut;
  var gb = ctx.createLinearGradient(-14, -62, 8, 0);
  gb.addColorStop(0, '#0B1016'); gb.addColorStop(0.55, '#05070B'); gb.addColorStop(1, '#010203');
  ctx.fillStyle = gb;
  ctx.beginPath();
  ctx.moveTo(-9 + hs * 0.2, -59.5);
  ctx.bezierCurveTo(-11.0 + hs * 0.5, -53, -11.4 + hs, -47, -10.6 + hs * 0.9, -43.4);
  ctx.quadraticCurveTo(-12.4 + hs, -40.4, -9.6 + hs * 0.9, -41.4);
  ctx.quadraticCurveTo(-8.2, -43.8, -5.6, -41.6);
  ctx.quadraticCurveTo(-2.6, -39.6, 0.4, -42.2);
  ctx.quadraticCurveTo(3.6, -39.8, 6.2, -42.8);
  ctx.quadraticCurveTo(8.8, -40.6, 10.6 + hs * 0.8, -43.2);
  ctx.quadraticCurveTo(10.4 + hs * 0.6, -46.8, 10.2 + hs * 0.4, -52);
  ctx.bezierCurveTo(13.6, -46, 12.6, -54, 8.6 + hs * 0.2, -59.5);
  ctx.bezierCurveTo(5.6, -65.4, -5.6, -65.4, -9 + hs * 0.2, -59.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,180,.16)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-10, -56); ctx.quadraticCurveTo(-11.6 + hs, -48, -11.0 + hs, -42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8.4, -57); ctx.quadraticCurveTo(10.2, -49, 9.6 + hs * 0.6, -43); ctx.stroke();

  /* 裙下的一双脚：她会走，脚在裙摆下面交替 */
  var stepA = ch ? Math.sin(t * 9.2) : Math.sin(t * 3.4);
  var hemY = 4 + Math.sin(t * 1.5) * 1.1 + sw * 0.25;
  for(var lf = 0; lf < 2; lf++){
    var lsd = lf ? 1 : -1;
    var lst = lf ? -stepA : stepA;
    var fxp = lsd * (3.4 + lst * 0.9), fyp = hemY + 1.4 + Math.max(0, lst) * 1.1;
    ctx.strokeStyle = 'rgba(190,194,188,.55)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lsd * 2.0, hemY - 2.6); ctx.lineTo(fxp, fyp - 1.2); ctx.stroke();
    ctx.fillStyle = '#0B0B0F';
    poly(ctx, [[fxp - 1.5, fyp - 1.0], [fxp + 1.3, fyp - 1.2], [fxp + 2.5, fyp + 0.8], [fxp - 1.3, fyp + 0.9]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(206,210,204,.22)';
    poly(ctx, [[fxp - 1.3, fyp - 0.6], [fxp + 1.1, fyp - 0.8], [fxp + 1.1, fyp - 0.3], [fxp - 1.3, fyp - 0.1]]);
    ctx.fill();
  }
  var dg = ctx.createLinearGradient(0, -44, 0, hemY + 4);
  dg.addColorStop(0, '#B7232E'); dg.addColorStop(0.30, '#951723');
  dg.addColorStop(0.68, '#65101A'); dg.addColorStop(1, '#33060C');
  var HP = [], HN = 18;
  for(var hi = 0; hi <= HN; hi++){
    var u = hi / HN;
    var hxp = -17.2 + 34.4 * u;
    /* 裙摆是一圈布：靠两侧的边缘被带得更高、更飘，中间垂得稳 */
    var edge = Math.pow(Math.abs(u - 0.5) * 2, 1.7);
    var dip = Math.cos((u - 0.5) * Math.PI * 3.1) * 1.5
      + Math.sin(t * 2.2 - u * 7.4 + 0.4) * (0.32 + edge * 1.6) * (0.62 + fSp * 0.95)
      + sw * 0.12 * (0.4 + edge);
    HP.push([hxp, hemY + dip]);
  }
  function skirtPath(){
    ctx.beginPath();
    ctx.moveTo(-8.6, -40.5);
    ctx.lineTo(-8.2, -29);
    ctx.lineTo(-6.3, -22.5);
    ctx.quadraticCurveTo(-13.4, -13.5, HP[0][0], HP[0][1]);
    /* 裙摆走平滑曲线：一格一格连直线会变成锯齿 */
    for(var hp2 = 1; hp2 < HP.length - 1; hp2++){
      var cxm = (HP[hp2][0] + HP[hp2 + 1][0]) / 2;
      var cym = (HP[hp2][1] + HP[hp2 + 1][1]) / 2;
      ctx.quadraticCurveTo(HP[hp2][0], HP[hp2][1], cxm, cym);
    }
    ctx.quadraticCurveTo(HP[HP.length - 1][0], HP[HP.length - 1][1], HP[HP.length - 1][0], HP[HP.length - 1][1]);
    ctx.quadraticCurveTo(13.4, -13.5, 6.3, -22.5);
    ctx.lineTo(8.2, -29);
    ctx.lineTo(8.6, -40.5);
    ctx.lineTo(0, -44);
    ctx.closePath();
  }
  ctx.fillStyle = dg; skirtPath(); ctx.fill();

  /* 褶子：一排纵向折面，每条都从腰部一小段一路摊到裙摆，宽窄与深浅不一 */
  function hemAt(x){
    for(var hi2 = 1; hi2 < HP.length; hi2++){
      if(x <= HP[hi2][0]){
        var ht = (x - HP[hi2 - 1][0]) / ((HP[hi2][0] - HP[hi2 - 1][0]) || 1);
        return HP[hi2 - 1][1] + (HP[hi2][1] - HP[hi2 - 1][1]) * ht;
      }
    }
    return HP[HP.length - 1][1];
  }

  /* ===== 裙子的"包裹"：布是绕在腰上的一圈，不是一块平板 ===== */
  ctx.save(); skirtPath(); ctx.clip();
  /* 1) 横向圆柱明暗：两侧边缘收进暗里，正中对光 */
  var wrp = ctx.createLinearGradient(-17.6, 0, 17.6, 0);
  wrp.addColorStop(0.00, 'rgba(10,0,4,.60)');
  wrp.addColorStop(0.10, 'rgba(12,0,4,.40)');
  wrp.addColorStop(0.28, 'rgba(14,0,4,.14)');
  wrp.addColorStop(0.44, 'rgba(255,216,202,.10)');
  wrp.addColorStop(0.58, 'rgba(255,214,200,.05)');
  wrp.addColorStop(0.74, 'rgba(14,0,4,.16)');
  wrp.addColorStop(0.90, 'rgba(12,0,4,.42)');
  wrp.addColorStop(1.00, 'rgba(10,0,4,.62)');
  ctx.fillStyle = wrp; ctx.fillRect(-18, -46, 36, 52);
  /* 2) 纵向纵深：腰上被上身压出阴影，往下越走越暗 */
  var dep = ctx.createLinearGradient(0, -41, 0, hemY + 2);
  dep.addColorStop(0, 'rgba(26,0,6,.34)');
  dep.addColorStop(0.30, 'rgba(26,0,6,.05)');
  dep.addColorStop(0.78, 'rgba(10,0,3,.20)');
  dep.addColorStop(1, 'rgba(6,0,2,.52)');
  ctx.fillStyle = dep; ctx.fillRect(-18, -46, 36, 52);
  /* 3) 布势：腰上起几道大褶，往下散开、越靠边越斜 */
  var sweeps = [[-6.4, -15.0, 0.17], [1.8, 12.2, 0.14], [-1.2, -8.0, 0.11], [7.0, 15.4, 0.15]];
  for(var sj = 0; sj < sweeps.length; sj++){
    var sx0 = sweeps[sj][0], sx1 = sweeps[sj][1], sal = sweeps[sj][2];
    var stp = sx1 / 17.4;
    var sg2 = ctx.createLinearGradient(sx1 - 3.4, 0, sx1 + 3.4, 0);
    sg2.addColorStop(0.00, 'rgba(10,0,3,0)');
    sg2.addColorStop(0.42, 'rgba(10,0,3,' + sal + ')');
    sg2.addColorStop(0.58, 'rgba(10,0,3,' + (sal * 0.85).toFixed(3) + ')');
    sg2.addColorStop(1.00, 'rgba(10,0,3,0)');
    ctx.fillStyle = sg2;
    ctx.beginPath();
    ctx.moveTo(sx0 * 0.42, -23.0);
    ctx.quadraticCurveTo(sx0 * 1.5 + sx1 * 0.2, -12.0, sx1, hemAt(sx1));
    ctx.quadraticCurveTo(sx1 + 3.2, hemAt(sx1) - 0.4, sx1 + 2.0, hemAt(sx1) - 1.0);
    ctx.quadraticCurveTo(sx0 * 1.2 + sx1 * 0.3, -12.4, sx0 * 0.42 + (sx0 > 0 ? 2.2 : -2.2), -23.2);
    ctx.closePath(); ctx.fill();
  }
  /* 3.5) 腰下的投影：上身压在裙上的一道影，裙腰才不会和上身糊在一起 */
  var hipF = ctx.createLinearGradient(0, -41.0, 0, -31.0);
  hipF.addColorStop(0, 'rgba(10,0,4,.55)');
  hipF.addColorStop(0.42, 'rgba(10,0,4,.22)');
  hipF.addColorStop(1, 'rgba(10,0,4,0)');
  ctx.fillStyle = hipF; ctx.fillRect(-18, -41.2, 36, 10.6);
  /* 3.6) 几道硬折痕：窄暗线 + 紧邻的亮边，布才有"折"不是"染" */
  var crk = [[-5.6, -8.8, 0.42], [2.2, 5.4, 0.38], [-11.0, -13.6, 0.46], [9.4, 11.6, 0.40]];
  for(var ck = 0; ck < crk.length; ck++){
    var cxa = crk[ck][0], cxb = crk[ck][1], cal = crk[ck][2];
    ctx.strokeStyle = 'rgba(8,0,3,' + cal + ')'; ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(cxa * 0.42, -30.5);
    ctx.quadraticCurveTo(cxa * 0.9 + cxb * 0.14, -12, cxb, hemAt(cxb) + 0.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,182,.16)'; ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(cxa * 0.42 + 1.0, -30.4);
    ctx.quadraticCurveTo(cxa * 0.9 + cxb * 0.14 + 1.0, -12, cxb + 1.0, hemAt(cxb) + 0.2);
    ctx.stroke();
  }

  /* 4) 折面：按圆周排，靠边的折面被压窄（近侧投影），中间的摊得最开 */
  for(var fi = 0; fi < 14; fi++){
    var th = -1.32 + (fi / 13) * 2.64;
    var cs = Math.cos(th), sn = Math.sin(th);
    var xc0 = sn * 17.0;
    var hw = 1.25 + cs * 1.35;
    var yHem = hemAt(xc0 * 0.95);
    var wob = Math.sin(t * 1.6 + fi * 0.9) * (0.28 + fSp * 0.5) * (0.4 + cs);
    var xc = xc0 + wob;
    var att = 0.55 + cs * 0.45;
    var deep = 0.20 + (1 - cs) * 0.24;
    var gFold = ctx.createLinearGradient(xc - hw, -18, xc + hw, -18);
    gFold.addColorStop(0.00, 'rgba(255,158,146,' + (0.16 * att).toFixed(3) + ')');
    gFold.addColorStop(0.34, 'rgba(255,150,140,.02)');
    gFold.addColorStop(0.62, 'rgba(12,0,3,' + (0.12 * att).toFixed(3) + ')');
    gFold.addColorStop(1.00, 'rgba(10,0,3,' + (deep * att).toFixed(3) + ')');
    ctx.fillStyle = gFold;
    poly(ctx, [[(xc - hw) * 0.34, -23.6], [(xc + hw) * 0.34, -23.6],
               [xc + hw * 1.16, yHem + (xc > 0 ? 0.5 : -0.5)],
               [xc - hw * 1.16, yHem + (xc > 0 ? -0.5 : 0.5)]]);
    ctx.fill();
    /* 折与折之间的沟：从腰划到摆，跟着体形弯 */
    ctx.strokeStyle = 'rgba(14,0,4,' + ((0.24 + (fi % 2) * 0.10) * att).toFixed(3) + ')';
    ctx.lineWidth = 0.62;
    ctx.beginPath();
    ctx.moveTo((xc + hw * 0.9) * 0.34, -23.6);
    ctx.quadraticCurveTo((xc + hw * 0.9) * 0.74, -10, xc + hw * 1.14, yHem);
    ctx.stroke();
  }
  ctx.restore();   /* 结束包裹裁剪 */

  /* 裙腰折面与受光边 */
  ctx.fillStyle = 'rgba(255,190,180,.10)';
  poly(ctx, [[-8.4, -40.2], [-6.2, -22.6], [-2.4, -23.4], [-4.2, -40.6]]);
  ctx.fill();
  /* 裙摆内侧的暗边：沿着同一条裙摆线往上收 1.6，做出布料的厚度 */
  ctx.fillStyle = 'rgba(46,3,9,.62)';
  ctx.beginPath();
  ctx.moveTo(HP[0][0], HP[0][1] - 1.7);
  for(var hp4 = 1; hp4 < HP.length; hp4++) ctx.lineTo(HP[hp4][0], HP[hp4][1] - 1.7);
  for(var hp5 = HP.length - 1; hp5 >= 0; hp5--) ctx.lineTo(HP[hp5][0], HP[hp5][1]);
  ctx.closePath(); ctx.fill();
  /* 裙摆下缘的一层暗边，底部不再是一条硬线 */
  ctx.strokeStyle = 'rgba(12,0,3,.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(HP[0][0], HP[0][1] - 0.2);
  for(var hp3 = 1; hp3 < HP.length; hp3++) ctx.lineTo(HP[hp3][0], HP[hp3][1] - 0.2);
  ctx.stroke();

  /* 领口 */
  ctx.fillStyle = 'rgba(12,7,9,.9)';
  ctx.beginPath(); ctx.moveTo(-3.5, -40.6); ctx.lineTo(0, -35); ctx.lineTo(3.5, -40.6); ctx.closePath(); ctx.fill();
  /* 颈侧与锁骨：从领口往上挑出两根骨头，光落在骨头棱上 */
  ctx.strokeStyle = 'rgba(228,232,224,.30)'; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-0.8, -40.4); ctx.quadraticCurveTo(-4.4, -41.0, -6.2, -39.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.9, -40.4); ctx.quadraticCurveTo(4.3, -40.9, 6.0, -39.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,0,6,.34)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-1.0, -39.6); ctx.quadraticCurveTo(-4.2, -40.0, -5.9, -38.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.1, -39.6); ctx.quadraticCurveTo(4.1, -39.8, 5.7, -38.4); ctx.stroke();

  /* ===== 布料：缎光的走向、拼接的缝、裙摆的针脚、磨破的洞、布下顶出来的膝盖 ===== */
  /* 1) 主光带：从腰往裙摆淌下来的一道宽光，跟着裙形微微右弯 */
  var sheen = ctx.createLinearGradient(-6, -23, 4, hemY);
  /* 窄光带：只有中段一道亮，上下都压暗——整片发白就成了塑料 */
  sheen.addColorStop(0.00, 'rgba(255,184,172,.02)');
  sheen.addColorStop(0.28, 'rgba(255,190,178,.035)');
  sheen.addColorStop(0.44, 'rgba(255,206,194,.21)');
  sheen.addColorStop(0.58, 'rgba(255,178,168,.05)');
  sheen.addColorStop(0.80, 'rgba(72,8,14,.16)');
  sheen.addColorStop(1.00, 'rgba(60,6,12,.22)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(-5.0, -23.2);
  ctx.quadraticCurveTo(-4.2, -6, -1.6, hemY - 3.2);
  ctx.quadraticCurveTo(0.4, hemY - 2.4, 1.8, hemY - 3.4);
  ctx.quadraticCurveTo(1.4, -8, 1.2, -23.2);
  ctx.closePath(); ctx.fill();
  /* 2) 两块布拼起来的缝：两条竖缝，末端各自拐一下 */
  for(var sm = 0; sm < 2; sm++){
    var sx0 = sm ? 6.6 : -7.4, sx1 = sm ? 9.6 : -11.0;
    ctx.strokeStyle = 'rgba(20,0,4,.38)'; ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(sx0, -22.6);
    ctx.quadraticCurveTo(sx0 + (sm ? 1.2 : -1.0), -12, sx1, hemY - 1.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,168,158,.10)'; ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx0 + 0.9, -22.6);
    ctx.quadraticCurveTo(sx0 + (sm ? 2.1 : -0.1), -12, sx1 + 1.0, hemY - 1.8);
    ctx.stroke();
  }
  /* 3) 裙摆里侧的针脚：一排细密的短线，沿裙摆线走 */
  ctx.strokeStyle = 'rgba(238,196,186,.22)'; ctx.lineWidth = 0.4;
  for(var st0 = 0; st0 < 26; st0++){
    var uu = st0 / 25;
    var px0 = -16.4 + 32.8 * uu;
    var py0 = hemAt(px0) - 3.0;
    ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px0 + 0.5, py0 + 1.0); ctx.stroke();
  }
  /* 4) 磨破的两个洞：洞是破的，不是脏的——暗洞 + 一侧露出的苍白衬里 + 毛边 */
  var holes = [[-4.8, -9.6, 2.9, 2.4, 0.5], [7.6, -14.4, 2.1, 1.8, -0.35], [-12.6, -18.2, 1.5, 1.2, 0.9]];
  for(var ho = 0; ho < holes.length; ho++){
    var hq = holes[ho];
    ctx.save();
    ctx.translate(hq[0], hq[1]); ctx.rotate(hq[4]);
    /* 洞：不规则的一圈，不是标准椭圆 */
    var hp0 = [[-1.0, -0.42], [-0.42, -1.05], [0.45, -0.95], [1.02, -0.18],
               [0.86, 0.62], [0.18, 1.02], [-0.72, 0.78], [-1.06, 0.16]];
    var hpg2 = ctx.createRadialGradient(0.15, -0.1, 0.15, 0, 0, 1.05);
    hpg2.addColorStop(0, 'rgba(4,0,1,.92)');
    hpg2.addColorStop(0.78, 'rgba(10,0,2,.86)');
    hpg2.addColorStop(1, 'rgba(24,2,6,.0)');
    ctx.fillStyle = hpg2;
    poly(ctx, hp0.map(function(q){ return [q[0] * hq[2], q[1] * hq[3]]; }));
    ctx.fill();
    /* 衬里从破口下缘露出来一条：一面发灰的旧白布 */
    ctx.fillStyle = 'rgba(186,178,164,.42)';
    poly(ctx, [[-0.9 * hq[2], 0.16 * hq[3]], [0.8 * hq[2], 0.05 * hq[3]],
               [0.66 * hq[2], 0.6 * hq[3]], [-0.7 * hq[2], 0.6 * hq[3]]]);
    ctx.fill();
    /* 毛边：洞缘一圈挑起来的布丝 */
    ctx.strokeStyle = 'rgba(226,158,152,.34)'; ctx.lineWidth = 0.42;
    for(var fr = 0; fr < 10; fr++){
      var fa = fr / 10 * 6.283;
      if(fr % 3 === 0) continue;
      var fxr = Math.cos(fa) * hq[2], fyr = Math.sin(fa) * hq[3];
      ctx.beginPath(); ctx.moveTo(fxr * 0.94, fyr * 0.94);
      ctx.lineTo(fxr * 1.26, fyr * 1.26); ctx.stroke();
    }
    ctx.restore();
  }
  /* 5) 布下的膝盖：走起来时两条膝盖在裙面上顶出两团亮，交替往前 */
  var kstep = ch ? Math.sin(t * 9.2) : Math.sin(t * 3.4);
  for(var kn2 = 0; kn2 < 2; kn2++){
    var kbx = (kn2 ? 1 : -1) * (2.6 + kstep * (kn2 ? -1 : 1) * 2.0);
    var kby = -11.4 + Math.abs(kstep) * 1.2 - kn2 * 0.9;
    var kbg = ctx.createRadialGradient(kbx, kby, 0.5, kbx, kby, 5.0);
    kbg.addColorStop(0, 'rgba(255,180,168,.10)');
    kbg.addColorStop(0.55, 'rgba(196,44,54,.05)');
    kbg.addColorStop(1, 'rgba(60,0,6,0)');
    ctx.fillStyle = kbg;
    ctx.beginPath(); ctx.ellipse(kbx, kby, 3.6, 5.4, 0, 0, 6.3); ctx.fill();
  }

  /* ===== 胸口与腰：裙子底下是个人，不是一根柱子 ===== */
  var bgL = ctx.createRadialGradient(-3.6, -37.4, 0.4, -3.4, -36.6, 5.4);
  bgL.addColorStop(0, 'rgba(255,190,178,.26)'); bgL.addColorStop(0.5, 'rgba(198,52,62,.12)');
  bgL.addColorStop(1, 'rgba(30,0,6,.20)');
  ctx.fillStyle = bgL;
  ctx.beginPath(); ctx.ellipse(-3.5, -36.8, 3.5, 4.1, -0.18, 0, 6.3); ctx.fill();
  var bgR = ctx.createRadialGradient(3.4, -37.2, 0.4, 3.2, -36.4, 5.6);
  bgR.addColorStop(0, 'rgba(255,206,192,.34)'); bgR.addColorStop(0.55, 'rgba(206,64,72,.12)');
  bgR.addColorStop(1, 'rgba(26,0,6,.18)');
  ctx.fillStyle = bgR;
  ctx.beginPath(); ctx.ellipse(3.2, -36.6, 3.7, 4.3, 0.16, 0, 6.3); ctx.fill();
  /* 胸下缘：一条横着的软阴影把它托住，再用一线亮光收在阴影上沿 */
  ctx.strokeStyle = 'rgba(24,0,6,.34)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-7.0, -33.4); ctx.quadraticCurveTo(-3.6, -31.8, 0, -32.9);
  ctx.quadraticCurveTo(3.6, -31.9, 6.9, -33.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,176,166,.16)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-6.4, -34.1); ctx.quadraticCurveTo(-3.4, -32.7, 0, -33.7);
  ctx.quadraticCurveTo(3.4, -32.8, 6.2, -33.9); ctx.stroke();
  /* 肋骨下缘两道斜暗，腰就细了 */
  ctx.fillStyle = 'rgba(16,0,4,.28)';
  poly(ctx, [[-7.9, -29.4], [-4.6, -27.2], [-4.8, -25.2], [-8.1, -27.6]]); ctx.fill();
  poly(ctx, [[7.7, -29.2], [4.6, -27.0], [4.9, -25.0], [8.0, -27.4]]); ctx.fill();
  /* ===== 腰带：暗红绸带从背后绕过来，在左腰打结 ===== */
  var bgy = -25.4;
  var beltg = ctx.createLinearGradient(-2, bgy - 2.6, 5, bgy + 2.4);
  beltg.addColorStop(0, '#8E1120'); beltg.addColorStop(0.42, '#BC2C35'); beltg.addColorStop(1, '#4E0811');
  ctx.fillStyle = beltg;
  ctx.beginPath();
  ctx.moveTo(-8.1, bgy - 2.4); ctx.quadraticCurveTo(0, bgy - 3.6, 8.0, bgy - 2.2);
  ctx.lineTo(8.2, bgy + 1.3); ctx.quadraticCurveTo(0, bgy + 0.5, -8.3, bgy + 1.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,206,200,.34)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-7.5, bgy - 1.6); ctx.quadraticCurveTo(-2, bgy - 2.5, 3.4, bgy - 2.1); ctx.stroke();
  ctx.strokeStyle = 'rgba(18,0,4,.46)'; ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.moveTo(-7.9, bgy + 0.7); ctx.quadraticCurveTo(0, bgy + 0.1, 7.7, bgy + 0.5); ctx.stroke();
  /* 结：绕紧的一团绸，左腰偏一点，不是正中的一颗球 */
  var knx = -2.4, kny = bgy + 0.1;
  var kng = ctx.createRadialGradient(knx - 0.8, kny - 0.7, 0.3, knx, kny, 2.6);
  kng.addColorStop(0, '#C4313C'); kng.addColorStop(0.5, '#8E1420'); kng.addColorStop(1, '#3A060C');
  ctx.fillStyle = kng;
  ctx.beginPath();
  ctx.moveTo(knx - 2.3, kny - 0.9); ctx.quadraticCurveTo(knx, kny - 2.0, knx + 2.3, kny - 0.7);
  ctx.quadraticCurveTo(knx + 1.7, kny + 1.5, knx, kny + 1.7);
  ctx.quadraticCurveTo(knx - 1.8, kny + 1.4, knx - 2.3, kny - 0.9);
  ctx.closePath(); ctx.fill();
  /* 绸子绕过的两圈：两道斜的折痕 */
  ctx.strokeStyle = 'rgba(255,198,190,.24)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(knx - 2.0, kny - 0.5); ctx.quadraticCurveTo(knx, kny - 1.2, knx + 2.0, kny - 0.3); ctx.stroke();
  ctx.strokeStyle = 'rgba(16,0,4,.5)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(knx - 1.4, kny + 0.9); ctx.quadraticCurveTo(knx, kny + 0.5, knx + 1.5, kny + 1.0); ctx.stroke();
  /* 结上一颗被磨亮的扣头 */
  ctx.fillStyle = '#D8B06A';
  ctx.beginPath(); ctx.ellipse(knx + 0.3, kny - 0.2, 0.5, 0.42, -0.2, 0, 6.3); ctx.fill();
  /* 两条垂下来的带尾，一条被风顶起来一点 */
  var tl = [[[knx - 0.7, kny + 1.1], [knx - 3.8, bgy + 5.0], [knx - 3.2, bgy + 9.6], [knx - 1.7, bgy + 7.4], [knx + 0.1, kny + 1.6]],
            [[knx + 1.1, kny + 1.2], [knx + 2.6, bgy + 4.4], [knx + 1.6, bgy + 7.6], [knx + 0.7, bgy + 5.2], [knx + 0.5, kny + 1.7]]];
  for(var ti2 = 0; ti2 < 2; ti2++){
    var tgg = ctx.createLinearGradient(knx - 2, kny, knx + 2, bgy + 9);
    tgg.addColorStop(0, '#AE1E2B'); tgg.addColorStop(0.6, '#6B0E17'); tgg.addColorStop(1, '#34050B');
    ctx.fillStyle = tgg;
    ctx.beginPath();
    ctx.moveTo(tl[ti2][0][0], tl[ti2][0][1]);
    for(var tj = 1; tj < 4; tj++) ctx.lineTo(tl[ti2][tj][0], tl[ti2][tj][1]);
    ctx.lineTo(tl[ti2][4][0], tl[ti2][4][1]);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,182,.16)'; ctx.lineWidth = 0.45;
    ctx.beginPath(); ctx.moveTo(tl[ti2][0][0], tl[ti2][0][1]); ctx.lineTo(tl[ti2][2][0], tl[ti2][2][1]); ctx.stroke();
  }
  /* ===== 布上的旧污：血沁进红布里发黑 ===== */
  var stains = [[-9.8, -12.4, 3.4, 2.2, 0.34], [4.4, -8.6, 4.6, 2.6, 0.28],
                [-2.4, -3.6, 5.4, 2.0, 0.34], [8.8, -16.8, 2.8, 2.4, 0.24],
                [-12.6, -20.6, 2.6, 3.2, 0.22], [1.2, -19.2, 3.0, 1.8, 0.20],
                [6.0, -28.8, 2.2, 1.5, 0.16]];
  for(var si = 0; si < stains.length; si++){
    var sp = stains[si];
    var sgg = ctx.createRadialGradient(sp[0], sp[1], 0.4, sp[0], sp[1], sp[2]);
    sgg.addColorStop(0, 'rgba(22,1,5,' + sp[4].toFixed(3) + ')');
    sgg.addColorStop(0.6, 'rgba(32,4,9,' + (sp[4] * 0.65).toFixed(3) + ')');
    sgg.addColorStop(1, 'rgba(40,6,12,0)');
    ctx.fillStyle = sgg;
    ctx.beginPath(); ctx.ellipse(sp[0], sp[1], sp[2], sp[3], si * 0.7, 0, 6.3); ctx.fill();
  }
  /* 血从裙摆往上沁的三道，越往上越淡 */
  for(var di = 0; di < 3; di++){
    var dxp = [-6.8, 2.6, 9.8][di], dh = [9.4, 6.2, 4.4][di];
    var dgr = ctx.createLinearGradient(dxp, hemY, dxp, hemY - dh);
    dgr.addColorStop(0, 'rgba(18,0,4,.66)'); dgr.addColorStop(1, 'rgba(18,0,4,0)');
    ctx.fillStyle = dgr;
    poly(ctx, [[dxp - 0.6, hemY - 0.3], [dxp + 0.6, hemY - 0.3],
               [dxp + 0.3, hemY - dh], [dxp - 0.2, hemY - dh * 0.82]]);
    ctx.fill();
  }
  /* 裙摆被走破了：三处向上撕开的窄缝，开口在裙摆线上 */
  var tears = [[-13.6, 1.5, 3.2], [-0.8, 1.1, 2.2], [12.2, 1.3, 2.8]];
  for(var te = 0; te < tears.length; te++){
    var txx = tears[te][0], thw = tears[te][1], thh = tears[te][2];
    var ty2 = hemAt(txx);
    ctx.fillStyle = 'rgba(8,0,2,.86)';
    poly(ctx, [[txx - thw, ty2 - 0.15], [txx - thw * 0.32, ty2 - thh * 0.55], [txx, ty2 - thh],
               [txx + thw * 0.38, ty2 - thh * 0.5], [txx + thw, ty2 - 0.15]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,96,102,.20)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(txx - thw, ty2 - 0.2); ctx.lineTo(txx, ty2 - thh); ctx.stroke();
  }

  /* 细长手臂 */
  function limb(sx, sy, ex, ey, hx, hy, wdt){
    /* 肩到肘是一段赤红的短袖，肘以下露出发青的手臂，两段都收成锥形 */
    var w1 = (wdt || 3.1), w2 = w1 * 0.74;
    var cx0 = sx + (ex - sx) * 0.72, cy0 = sy + (ey - sy) * 0.72;
    /* 袖子 */
    var slg = ctx.createLinearGradient(sx - w1 * 0.5, sy, sx + w1 * 0.5, ey);
    slg.addColorStop(0, '#B72433'); slg.addColorStop(0.6, '#8A1220'); slg.addColorStop(1, '#4A0711');
    seg(ctx, sx, sy, cx0, cy0, w1 * 0.54, w2 * 0.5, null);
    ctx.fillStyle = slg;
    poly(ctx, [[sx - w1 * 0.54, sy], [sx + w1 * 0.54, sy], [cx0 + w2 * 0.5, cy0], [cx0 - w2 * 0.5, cy0]]);
    ctx.fill();
    /* 袖口的折面 */
    ctx.fillStyle = 'rgba(24,2,6,.45)';
    poly(ctx, [[cx0 - w2 * 0.5, cy0 - 0.5], [cx0 + w2 * 0.5, cy0 + 0.3], [cx0 + w2 * 0.42, cy0 + 1.1], [cx0 - w2 * 0.44, cy0 + 0.4]]);
    ctx.fill();
    /* 袖口一圈针脚：布是被缝起来的 */
    ctx.strokeStyle = 'rgba(236,178,168,.26)'; ctx.lineWidth = 0.34;
    for(var st1 = 0; st1 < 5; st1++){
      var stu = st1 / 4;
      ctx.beginPath();
      ctx.moveTo(cx0 - w2 * 0.46 + w2 * 0.9 * stu, cy0 - 0.15 - w2 * 0.62 * stu);
      ctx.lineTo(cx0 - w2 * 0.40 + w2 * 0.9 * stu, cy0 + 0.35 - w2 * 0.62 * stu);
      ctx.stroke();
    }
    /* 肩头被撑起来的两道布褶 */
    ctx.strokeStyle = 'rgba(24,2,6,.34)'; ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx + w1 * 0.2, sy + 0.6);
    ctx.quadraticCurveTo(sx + w1 * 0.55, sy + (ey - sy) * 0.3, cx0 + w2 * 0.3, cy0 - 0.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,176,164,.16)'; ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(sx - w1 * 0.1, sy + 0.9);
    ctx.quadraticCurveTo(sx + w1 * 0.25, sy + (ey - sy) * 0.34, cx0 + w2 * 0.05, cy0 - 0.3);
    ctx.stroke();
    /* 前臂：露出来的部分——不是两根灰管子，是有肌肉起伏和血管的胳膊 */
    function taper(ax2, ay2, bx2, by2, wa2, wb2, cA, cB, cC){
      var ddx = bx2 - ax2, ddy = by2 - ay2, LL = Math.hypot(ddx, ddy) || 1;
      var nnx = -ddy / LL, nny = ddx / LL;
      var gg2 = ctx.createLinearGradient(ax2 + nnx * wa2, ay2 + nny * wa2, ax2 - nnx * wa2, ay2 - nny * wa2);
      gg2.addColorStop(0, cC); gg2.addColorStop(0.42, cB); gg2.addColorStop(1, cA);
      poly(ctx, [[ax2 + nnx * wa2, ay2 + nny * wa2], [bx2 + nnx * wb2, by2 + nny * wb2],
                 [bx2 - nnx * wb2, by2 - nny * wb2], [ax2 - nnx * wa2, ay2 - nny * wa2]]);
      ctx.fillStyle = gg2; ctx.fill();
    }
    taper(cx0, cy0 + 0.4, ex, ey, w2 * 0.44, w2 * 0.40, '#E6E8DF', '#B6BBB2', '#6E7472');
    taper(ex, ey, hx, hy, w2 * 0.40, w2 * 0.30, '#EFEFE6', '#BEC2B9', '#75797A');
    /* 小臂的两条青筋：死人身上才有这种发青的筋 */
    ctx.strokeStyle = 'rgba(96,112,128,.34)'; ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(cx0 + 0.2, cy0 + 1.4);
    ctx.quadraticCurveTo((cx0 + ex) * 0.5 + 0.9, (cy0 + ey) * 0.5 + 0.8, ex + 0.5, ey + 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx0 - 1.0, cy0 + 2.0);
    ctx.quadraticCurveTo((cx0 + ex) * 0.5 - 1.2, (cy0 + ey) * 0.5 + 1.6, ex - 0.6, ey + 2.4);
    ctx.stroke();
    /* 腕骨的两颗小突起：手腕不是一根截断的管子 */
    ctx.fillStyle = 'rgba(236,238,228,.5)';
    poly(ctx, [[hx - 1.1, hy - 1.4], [hx - 0.2, hy - 1.8], [hx - 0.4, hy - 0.6], [hx - 1.2, hy - 0.5]]);
    ctx.fill();
    /* 外侧受光 + 内侧暗边 */
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 0.75; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx0 - 0.4, cy0 + 0.4); ctx.lineTo(ex - 0.5, ey - 0.4); ctx.lineTo(hx - 0.3, hy); ctx.stroke();
    ctx.strokeStyle = 'rgba(56,62,66,.4)';
    ctx.beginPath(); ctx.moveTo(ex + 0.6, ey + 0.3); ctx.lineTo(hx + 0.4, hy - 0.4); ctx.stroke();
    /* 肘部的一小片硬光，别画成一个方块关节 */
    ctx.fillStyle = 'rgba(240,242,234,.42)';
    poly(ctx, [[ex - w2 * 0.34, ey - 0.7], [ex + w2 * 0.2, ey - 0.9], [ex + w2 * 0.26, ey + 0.3], [ex - w2 * 0.3, ey + 0.5]]);
    ctx.fill();
  }
  /* 肩头折面：袖子从肩上接出来，不是凭空冒出一根管子 */
  ctx.fillStyle = 'rgba(214,58,66,.92)';
  poly(ctx, [[-8.6, -40.4], [-6.2, -39.0], [-6.6, -36.0], [-8.9, -37.4]]); ctx.fill();
  poly(ctx, [[8.6, -40.4], [6.2, -39.0], [6.6, -36.0], [8.9, -37.4]]); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,170,.22)';
  poly(ctx, [[-8.5, -40.3], [-7.4, -39.6], [-7.6, -37.6], [-8.7, -38.0]]); ctx.fill();
  poly(ctx, [[8.5, -40.3], [7.4, -39.6], [7.6, -37.6], [8.7, -38.0]]); ctx.fill();
  /* 左臂：抱着一沓卷子 */
  limb(-7.8, -38, -13.8, -32.5, -13.2, -26.4);
  /* 右臂：执戒尺（strike 控制抬起/落下） */
  var armS = (st < 0) ? 0.16 : st;
  var elbowX = 12.6 + armS * 1.8, elbowY = -32 + armS * 5.5;
  var handX = 13.6 + armS * 2.4, handY = -25.6 + armS * 9.4;
  limb(7.8, -38, elbowX, elbowY, handX, handY);

  /* ===== 一沓试卷：三张错着叠，纸有厚度、有笔迹、有个血手印 ===== */
  ctx.save();
  ctx.translate(-13.5, -27.2);
  ctx.rotate(-0.22 + sw * 0.02);
  for(var pi = 2; pi >= 0; pi--){
    ctx.save();
    ctx.translate(pi * 1.0 - 1.7, -pi * 1.45);
    ctx.rotate(pi * 0.052);
    /* 每张纸的侧厚度：右侧一条薄边，纸叠起来不是一张卡片 */
    ctx.fillStyle = pi === 0 ? '#8E8776' : (pi === 1 ? '#7C7666' : '#6C6657');
    poly(ctx, [[5.9, -8.0], [6.5, -8.0], [7.0, 9.1], [6.4, 9.05]]);
    ctx.fill();
    var pgd = ctx.createLinearGradient(-6, -8, 5.5, 9);
    if(pi === 0){ pgd.addColorStop(0, '#EFE9D8'); pgd.addColorStop(0.45, '#DCD5C1'); pgd.addColorStop(1, '#B4AD9B'); }
    else if(pi === 1){ pgd.addColorStop(0, '#D5CFBD'); pgd.addColorStop(0.5, '#C1BBAA'); pgd.addColorStop(1, '#9C9686'); }
    else { pgd.addColorStop(0, '#BFB9A8'); pgd.addColorStop(0.5, '#A9A392'); pgd.addColorStop(1, '#86806F'); }
    ctx.fillStyle = pgd;
    poly(ctx, [[-6.5, -7.9], [6.2, -8.4], [6.8, 9.2], [-6.0, 8.8]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(52,48,40,.34)'; ctx.lineWidth = 0.5; ctx.stroke();
    if(pi === 0){
      /* 横格：细，末端渐渐虚掉 */
      for(var li = 0; li < 7; li++){
        var ly = -6.2 + li * 2.1;
        ctx.strokeStyle = 'rgba(96,104,116,.30)'; ctx.lineWidth = 0.42;
        ctx.beginPath(); ctx.moveTo(-5.0, ly); ctx.lineTo(4.6, ly - 0.18); ctx.stroke();
      }
      /* 左侧那条红边线 */
      ctx.strokeStyle = 'rgba(182,48,44,.45)'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(-4.5, -6.6); ctx.lineTo(-4.4, 7.6); ctx.stroke();
      /* 答题的笔迹：每行几笔，长短不一，不写成整齐的线 */
      ctx.strokeStyle = 'rgba(42,46,56,.62)'; ctx.lineWidth = 0.5; ctx.lineCap = 'round';
      for(var hli = 0; hli < 7; hli++){
        var hy0 = -5.5 + hli * 2.1, nn2 = 3 + (hli % 3);
        for(var ci2 = 0; ci2 < nn2; ci2++){
          var cx2 = -3.6 + ci2 * 2.5 + Math.sin(hli * 3.1 + ci2) * 0.5;
          var wlen = 0.7 + Math.abs(Math.sin(hli * 1.7 + ci2 * 2.3)) * 0.9;
          ctx.beginPath();
          ctx.moveTo(cx2, hy0 + 0.1);
          ctx.lineTo(cx2 + wlen * 0.5, hy0 - 0.18);
          ctx.lineTo(cx2 + wlen, hy0 + 0.06);
          if(ci2 % 2 === 0) ctx.lineTo(cx2 + wlen * 0.7, hy0 + 0.34);
          ctx.stroke();
        }
      }
      /* 红笔：一个大圈加两道勾错的斜杠，比大叉更像老师批改 */
      ctx.strokeStyle = 'rgba(196,34,30,.92)'; ctx.lineWidth = 1.15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(-2.6, -1.4, 2.5, 1.9, -0.25, 0.5, 6.0); ctx.stroke();
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-4.4, 3.4); ctx.lineTo(-1.5, 5.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1.5, 3.4); ctx.lineTo(-4.4, 5.6); ctx.stroke();
      /* 分数：用笔画两道竖 + 一横，不写字 */
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(3.0, 6.2); ctx.lineTo(3.0, 8.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4.4, 7.2); ctx.lineTo(4.4, 8.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2.6, 7.9); ctx.lineTo(4.8, 7.8); ctx.stroke();
      /* 血手印：掌一团，四根指头按在纸上，边缘发毛 */
      ctx.save();
      ctx.globalAlpha = 0.5;
      var hpg = ctx.createRadialGradient(0.6, 4.6, 0.4, 0.8, 4.8, 4.6);
      hpg.addColorStop(0, 'rgba(96,4,10,.85)'); hpg.addColorStop(0.6, 'rgba(112,8,14,.52)');
      hpg.addColorStop(1, 'rgba(120,10,16,0)');
      ctx.fillStyle = hpg;
      ctx.beginPath(); ctx.ellipse(0.8, 4.8, 3.0, 2.4, -0.3, 0, 6.3); ctx.fill();
      for(var fpi = 0; fpi < 4; fpi++){
        var ffx = -1.9 + fpi * 1.55, ffy = 0.4 + Math.abs(fpi - 1.5) * 0.35;
        var ffg = ctx.createLinearGradient(ffx, ffy - 2, ffx, ffy + 1.4);
        ffg.addColorStop(0, 'rgba(104,6,12,0)'); ffg.addColorStop(0.35, 'rgba(104,6,12,.72)');
        ffg.addColorStop(1, 'rgba(104,6,12,.30)');
        ctx.fillStyle = ffg;
        ctx.beginPath(); ctx.ellipse(ffx, ffy - 0.6, 0.55, 1.35, -0.16 + fpi * 0.05, 0, 6.3); ctx.fill();
      }
      ctx.restore();
      /* 右下角被翻卷了：一条亮边压在折痕上 */
      ctx.fillStyle = 'rgba(246,240,224,.85)';
      poly(ctx, [[3.6, 8.8], [6.2, 8.9], [4.4, 6.6]]); ctx.fill();
      ctx.strokeStyle = 'rgba(96,88,72,.42)'; ctx.lineWidth = 0.45;
      ctx.beginPath(); ctx.moveTo(3.6, 8.8); ctx.lineTo(4.4, 6.6); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  /* 抱卷子的手压在卷子前面 */
  /* 抱卷子的手：手背 + 三根指缝 + 指甲 */
  ctx.fillStyle = '#CDD0CA';
  ngon(ctx, -13.4, -26.2, 2.9, 3.3, 8, 0.22, 0.05); ctx.fill();
  ctx.strokeStyle = 'rgba(78,84,84,.62)'; ctx.lineWidth = 0.5;
  for(var fg = 0; fg < 3; fg++){
    ctx.beginPath();
    ctx.moveTo(-15.9 + fg * 1.5, -27.6 + fg * 0.5);
    ctx.lineTo(-13.6 + fg * 1.6, -25.2 + fg * 0.6);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(246,244,232,.5)';
  ngon(ctx, -12.2, -28.4, 1.0, 1.2, 5, 0.4, 0.1); ctx.fill();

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
  /* 尺身：薄长条，前端磨圆，末端一道铜箍 */
  var rg = ctx.createLinearGradient(0, -1.1, 0, 1.1);
  rg.addColorStop(0, '#9C723E'); rg.addColorStop(0.26, '#6E4A27');
  rg.addColorStop(0.62, '#43290F'); rg.addColorStop(1, '#1E1309');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(-4.6, -1.02); ctx.lineTo(24.4, -1.30);
  ctx.quadraticCurveTo(26.1, -1.16, 26.2, 0);
  ctx.quadraticCurveTo(26.1, 1.16, 24.4, 1.30);
  ctx.lineTo(-4.6, 1.02); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,10,5,.75)'; ctx.lineWidth = 0.5; ctx.stroke();
  /* 木纹：三道顺着长度走的细线，宽窄不一，尺子才不是一根塑料条 */
  ctx.strokeStyle = 'rgba(28,17,7,.55)'; ctx.lineWidth = 0.34;
  ctx.beginPath(); ctx.moveTo(1.6, -0.5); ctx.quadraticCurveTo(12, -0.78, 23.6, -0.42); ctx.stroke();
  ctx.strokeStyle = 'rgba(28,17,7,.40)'; ctx.lineWidth = 0.28;
  ctx.beginPath(); ctx.moveTo(3.0, 0.25); ctx.quadraticCurveTo(13, 0.12, 23.0, 0.46); ctx.stroke();
  ctx.strokeStyle = 'rgba(214,168,104,.20)'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(2.0, -0.72); ctx.quadraticCurveTo(12.5, -1.02, 23.4, -0.72); ctx.stroke();
  /* 受光的上棱：一条亮线压在最边上 */
  ctx.strokeStyle = 'rgba(255,224,168,.38)'; ctx.lineWidth = 0.65;
  ctx.beginPath(); ctx.moveTo(0.2, -1.02); ctx.lineTo(24.2, -1.28); ctx.stroke();
  ctx.strokeStyle = 'rgba(10,6,3,.55)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(0.2, 1.00); ctx.lineTo(24.2, 1.26); ctx.stroke();
  /* 铜箍：被手汗磨得发亮 */
  var brg = ctx.createLinearGradient(0, -1.1, 0, 1.1);
  brg.addColorStop(0, '#E4C079'); brg.addColorStop(0.45, '#9C7734'); brg.addColorStop(1, '#4C3613');
  ctx.fillStyle = brg;
  poly(ctx, [[-4.4, -1.05], [-2.2, -1.10], [-2.2, 1.10], [-4.4, 1.05]]); ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,6,.6)'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(-2.2, -1.08); ctx.lineTo(-2.2, 1.08); ctx.stroke();
  /* 竹节的两道横刻痕 */
  ctx.strokeStyle = 'rgba(18,11,5,.62)'; ctx.lineWidth = 0.5;
  for(var mi = 1; mi <= 2; mi++){
    var mx = 8.5 + mi * 6.2;
    ctx.beginPath(); ctx.moveTo(mx, -1.24); ctx.lineTo(mx + 0.3, 1.18); ctx.stroke();
  }
  /* 打学生打出的缺口：上棱崩了一角 */
  ctx.fillStyle = 'rgba(10,6,3,.9)';
  poly(ctx, [[17.4, -1.24], [18.6, -1.26], [17.9, -0.45]]); ctx.fill();
  /* 尺上干了的血：沿下棱一道，带两滴往下淌 */
  ctx.strokeStyle = 'rgba(92,5,11,.62)'; ctx.lineWidth = 0.85; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(9.0, 1.14); ctx.quadraticCurveTo(14.0, 1.26, 19.4, 1.20); ctx.stroke();
  ctx.fillStyle = 'rgba(96,6,12,.55)';
  ctx.beginPath(); ctx.ellipse(12.4, 1.5, 0.55, 1.0, 0.1, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16.8, 1.42, 0.4, 0.7, -0.1, 0, 6.3); ctx.fill();
  ctx.restore();
  /* 执尺的手：攥在尺身上，指节压过尺子 */
  gripHand(ctx, handX, handY, a, '#ADB0AA', '#74786F', 0.86);

  /* 脖子（细、发青） + 领口 */
  var ng = ctx.createLinearGradient(-2.4, -50, 2.4, -41);
  ng.addColorStop(0, '#B4B8B2'); ng.addColorStop(0.55, '#8E938E'); ng.addColorStop(1, '#575D5B');
  ctx.fillStyle = ng;
  poly(ctx, [[-2.1, -49.6], [2.1, -49.6], [2.5, -41.6], [-2.5, -41.6]]);
  ctx.fill();
  /* 下巴投在脖子上的那道影：从颌底往下压，越往下越淡 */
  var jg = ctx.createLinearGradient(0, -49.6, 0, -45.6);
  jg.addColorStop(0, 'rgba(10,14,18,.72)'); jg.addColorStop(0.55, 'rgba(20,26,30,.42)');
  jg.addColorStop(1, 'rgba(20,26,30,0)');
  ctx.fillStyle = jg;
  poly(ctx, [[-2.05, -49.5], [2.05, -49.5], [1.8, -45.2], [-1.8, -45.2]]);
  ctx.fill();
  /* 两侧的胸锁乳突肌：从耳后斜插到锁骨，脖子才有两根筋撑着 */
  ctx.strokeStyle = 'rgba(58,70,76,.42)'; ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(-1.35, -48.2); ctx.quadraticCurveTo(-1.9, -45.0, -1.55, -42.0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.3, -48.4); ctx.quadraticCurveTo(1.95, -45.2, 1.6, -42.0); ctx.stroke();
  /* 喉窝：颈前一粒小凹，往里挖 */
  var hg2 = ctx.createRadialGradient(0.1, -43.0, 0.2, 0.1, -43.0, 1.9);
  hg2.addColorStop(0, 'rgba(22,30,36,.55)'); hg2.addColorStop(1, 'rgba(22,30,36,0)');
  ctx.fillStyle = hg2;
  ctx.beginPath(); ctx.ellipse(0.1, -43.0, 1.7, 1.4, 0, 0, 6.3); ctx.fill();
  /* 颈子两侧受光：右边一道亮棱，左边沉下去 */
  ctx.strokeStyle = 'rgba(250,250,242,.24)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-2.15, -49.0); ctx.quadraticCurveTo(-2.5, -45.4, -2.1, -42.2); ctx.stroke();
  ctx.fillStyle = 'rgba(12,18,24,.26)';
  poly(ctx, [[2.15, -49.2], [2.45, -41.8], [1.55, -41.8], [1.9, -49.2]]);
  ctx.fill();
  /* 领子：白衬衫领压在红裙领口上，领口才不是一块黑 */
  var cg = ctx.createLinearGradient(-5, -44, 5, -38);
  cg.addColorStop(0, '#EFEBE0'); cg.addColorStop(0.55, '#CFCABD'); cg.addColorStop(1, '#8E8A80');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-4.2, -41.6); ctx.quadraticCurveTo(-2.2, -43.8, 0, -44.3);
  ctx.quadraticCurveTo(2.2, -43.8, 4.2, -41.6);
  ctx.lineTo(2.6, -39.4); ctx.quadraticCurveTo(0, -40.8, -2.6, -39.4);
  ctx.closePath(); ctx.fill();
  /* 领尖 */
  ctx.fillStyle = 'rgba(38,30,30,.30)';
  ctx.beginPath(); ctx.moveTo(-4.2, -41.6); ctx.lineTo(-2.6, -39.4); ctx.lineTo(-3.7, -39.2); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4.2, -41.6); ctx.lineTo(2.6, -39.4); ctx.lineTo(3.7, -39.2); ctx.closePath(); ctx.fill();
  /* 领口的暗缝 */
  ctx.strokeStyle = 'rgba(40,8,12,.55)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-4.2, -41.6); ctx.quadraticCurveTo(-2.2, -43.8, 0, -44.3);
  ctx.quadraticCurveTo(2.2, -43.8, 4.2, -41.6); ctx.stroke();
  /* 脖子里的一条深红领结 */
  ctx.fillStyle = '#6E0D16';
  ctx.beginPath(); ctx.moveTo(-1.2, -42.8); ctx.lineTo(0, -42.1); ctx.lineTo(1.2, -42.8);
  ctx.lineTo(0.95, -40.2); ctx.lineTo(-0.95, -40.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,140,130,.18)';
  ctx.beginPath(); ctx.moveTo(-1.3, -42.8); ctx.lineTo(0, -42.1); ctx.lineTo(0, -39.9); ctx.lineTo(-1.1, -39.9); ctx.closePath(); ctx.fill();
  var hy2 = -55.6;
  /* ===== 头：下颌收出棱角，不再是鹅蛋 ===== */
  var fgr = ctx.createRadialGradient(-2.8, hy2 - 4.2, 1.4, 0.4, hy2 + 1.2, 11.4);
  fgr.addColorStop(0, '#F6F3EA'); fgr.addColorStop(0.42, '#D6D6CE');
  fgr.addColorStop(0.78, '#9A9E9C'); fgr.addColorStop(1, '#585E5E');
  ctx.fillStyle = fgr;
  poly(ctx, [[-5.5, hy2 - 6.8], [-1.0, hy2 - 9.4], [4.0, hy2 - 7.6], [6.3, hy2 - 3.2],
             [6.4, hy2 + 1.4], [5.3, hy2 + 4.8], [3.0, hy2 + 7.4], [0, hy2 + 8.4],
             [-3.0, hy2 + 7.4], [-5.3, hy2 + 4.8], [-6.4, hy2 + 1.4], [-6.3, hy2 - 3.2]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,104,112,.35)'; ctx.lineWidth = 0.6; ctx.stroke();

  /* 颧骨、太阳穴、下颌窝的明暗：脸才有起伏 */
  var sg = ctx.createRadialGradient(-2.6, hy2 + 2.0, 1.2, 0, hy2 + 1.6, 10.6);
  sg.addColorStop(0, 'rgba(255,255,255,.10)');
  sg.addColorStop(0.5, 'rgba(40,54,64,0)');
  sg.addColorStop(1, 'rgba(18,28,36,.62)');
  ctx.fillStyle = sg;
  poly(ctx, [[-5.5, hy2 - 6.8], [-1.0, hy2 - 9.4], [4.0, hy2 - 7.6], [6.3, hy2 - 3.2],
             [6.4, hy2 + 1.4], [5.3, hy2 + 4.8], [3.0, hy2 + 7.4], [0, hy2 + 8.4],
             [-3.0, hy2 + 7.4], [-5.3, hy2 + 4.8], [-6.4, hy2 + 1.4], [-6.3, hy2 - 3.2]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(72,88,98,.34)';
  poly(ctx, [[-7.0, hy2 - 1.4], [-4.6, hy2 + 1.0], [-3.4, hy2 + 4.2], [-5.2, hy2 + 5.4], [-7.0, hy2 + 1.4]]); ctx.fill();
  poly(ctx, [[7.0, hy2 - 1.4], [4.6, hy2 + 1.0], [3.4, hy2 + 4.2], [5.2, hy2 + 5.4], [7.0, hy2 + 1.4]]); ctx.fill();
  ctx.fillStyle = 'rgba(16,24,30,.40)';
  poly(ctx, [[-3.0, hy2 + 6.6], [0, hy2 + 8.0], [3.0, hy2 + 6.6], [2.0, hy2 + 5.2], [-2.0, hy2 + 5.2]]); ctx.fill();
  /* 颧骨的一道受光，脸才有骨相 */
  ctx.fillStyle = 'rgba(255,252,244,.09)';
  poly(ctx, [[-5.4, hy2 + 0.2], [-3.4, hy2 + 1.0], [-3.0, hy2 + 2.0], [-5.1, hy2 + 1.7]]); ctx.fill();
  poly(ctx, [[5.4, hy2 + 0.0], [3.4, hy2 + 0.8], [3.0, hy2 + 1.8], [5.1, hy2 + 1.5]]); ctx.fill();
  /* 颊窝的暗面 */
  ctx.fillStyle = 'rgba(48,64,76,.26)';
  poly(ctx, [[-5.8, hy2 + 2.4], [-3.6, hy2 + 3.0], [-3.4, hy2 + 5.2], [-5.2, hy2 + 4.8]]); ctx.fill();
  poly(ctx, [[5.8, hy2 + 2.2], [3.6, hy2 + 2.8], [3.4, hy2 + 5.0], [5.2, hy2 + 4.6]]); ctx.fill();

  /* 头发压下来的那一片（发际线） */
  var hg2 = ctx.createLinearGradient(0, hy2 - 10.6, 0, hy2 - 5.4);
  hg2.addColorStop(0, 'rgba(2,3,5,.98)'); hg2.addColorStop(1, 'rgba(2,3,5,0)');
  ctx.fillStyle = hg2;
  ctx.beginPath(); ctx.ellipse(0, hy2 - 7.8, 6.9, 3.4, 0, 0, 6.3); ctx.fill();
  /* 中分的发缝：脑门中间一道浅缝，顶上的黑发才不是一块铁皮 */
  ctx.strokeStyle = 'rgba(150,176,196,.16)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(0, hy2 - 9.6); ctx.lineTo(0.2, hy2 - 7.0); ctx.stroke();

  /* 鼻梁 + 鼻孔 + 法令纹：只用细线和一小块阴影，别糊成一团 */
  ctx.strokeStyle = 'rgba(52,64,74,.42)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(-0.6, hy2 - 1.4); ctx.lineTo(-0.4, hy2 + 2.4); ctx.stroke();
  ctx.fillStyle = 'rgba(250,248,240,.18)';
  poly(ctx, [[0.1, hy2 - 1.4], [0.9, hy2 - 1.2], [1.0, hy2 + 2.6], [0.2, hy2 + 2.4]]); ctx.fill();
  ctx.fillStyle = 'rgba(30,40,48,.55)';
  ctx.beginPath(); ctx.ellipse(-0.9, hy2 + 3.0, 0.55, 0.34, 0.3, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0.9, hy2 + 3.0, 0.55, 0.34, -0.3, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,244,.16)';
  poly(ctx, [[-0.4, hy2 + 2.2], [0.6, hy2 + 2.2], [0.4, hy2 + 2.9], [-0.3, hy2 + 2.9]]); ctx.fill();
  ctx.strokeStyle = 'rgba(58,72,82,.30)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-3.9, hy2 + 2.4); ctx.quadraticCurveTo(-3.2, hy2 + 4.4, -4.4, hy2 + 5.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.9, hy2 + 2.4); ctx.quadraticCurveTo(3.2, hy2 + 4.4, 4.4, hy2 + 5.4); ctx.stroke();

  /* 眉：两道细的、压得很低的眉 */
  ctx.strokeStyle = 'rgba(26,32,38,.72)'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4.8, hy2 - 2.6); ctx.quadraticCurveTo(-3.2, hy2 - 3.7, -1.4, hy2 - 2.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4.8, hy2 - 2.6); ctx.quadraticCurveTo(3.2, hy2 - 3.7, 1.4, hy2 - 2.9); ctx.stroke();

  /* 眼：对称的深窝 + 上眼睑 + 发光瞳孔 */
  function socket(ax, ay, dir){
    ctx.save(); ctx.translate(ax, ay);
    ctx.fillStyle = 'rgba(44,58,70,.30)';
    ctx.beginPath(); ctx.ellipse(0, 0.4, 2.9, 2.0, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(3,4,8,.97)';
    ctx.beginPath(); ctx.ellipse(0, 0.15, 2.0, 1.62, 0, 0, 6.3); ctx.fill();
    ctx.save(); ctx.clip();
    var eg = ctx.createRadialGradient(0, 0.4, 0.1, 0, 0.4, 2.5);
    eg.addColorStop(0, 'rgba(140,18,14,.34)');
    eg.addColorStop(1, 'rgba(50,4,4,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(0, 0.4, 3.2, 0, 6.3); ctx.fill();
    var pr = ch ? 0.5 : 0.4;
    var pg2 = ctx.createRadialGradient(0.25 * dir, 0.3, 0.03, 0.25 * dir, 0.3, pr * 2.0);
    pg2.addColorStop(0, ch ? 'rgba(255,238,222,1)' : 'rgba(255,220,204,.9)');
    pg2.addColorStop(0.45, ch ? 'rgba(214,40,24,.5)' : 'rgba(150,28,20,.38)');
    pg2.addColorStop(1, 'rgba(110,8,6,0)');
    ctx.fillStyle = pg2;
    ctx.beginPath(); ctx.arc(0.25 * dir, 0.3, pr * 2.0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,240,.9)';
    ctx.beginPath(); ctx.arc(0.35 * dir, 0.15, 0.16, 0, 6.3); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(8,10,14,.9)'; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(-2.05, ay - 0.1);
    ctx.quadraticCurveTo(0, ay - 2.2, 2.05, ay - 0.1); ctx.stroke();
    ctx.restore();
  }
  socket(-2.9, hy2 - 0.2, -1);
  socket(2.9, hy2 - 0.2, 1);
  /* 眼下的青黑 */
  ctx.fillStyle = 'rgba(38,58,72,.30)';
  ctx.beginPath(); ctx.ellipse(-3.3, hy2 + 2.4, 2.5, 1.2, 0.16, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3.3, hy2 + 2.4, 2.5, 1.2, -0.16, 0, 6.3); ctx.fill();
  /* 从眼角淌下来的一道血痕 */
  ctx.strokeStyle = ch ? 'rgba(186,30,24,.50)' : 'rgba(140,28,22,.30)';
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-3.4, hy2 + 1.6); ctx.quadraticCurveTo(-4.0, hy2 + 3.4, -3.6, hy2 + 5.0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.4, hy2 + 1.6); ctx.quadraticCurveTo(4.0, hy2 + 3.4, 3.6, hy2 + 5.0); ctx.stroke();

  /* 嘴：几乎平的一条缝，两端微微往下压，咬着牙——不是张开的笑口 */
  var my = hy2 + 4.4;
  function yUp(x){ return -0.15 + 0.030 * x * x - 0.048 * x; }
  function yLo(x){ return 1.32 - 0.019 * x * x - 0.030 * x + mo * 1.5; }
  function seam(x){ return (yUp(x) + yLo(x)) * 0.5; }
  var MW = 4.55;
  /* 口腔：上下唇之间那一道窄黑 */
  var mg = ctx.createLinearGradient(0, my - 0.6, 0, my + 2.2);
  mg.addColorStop(0, '#150405'); mg.addColorStop(0.6, '#070101'); mg.addColorStop(1, '#010102');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.moveTo(-MW, my + yUp(-MW));
  for(var q1 = -MW + 0.5; q1 <= MW + 0.001; q1 += 0.5) ctx.lineTo(q1, my + yUp(q1));
  for(var q2 = MW; q2 >= -MW - 0.001; q2 -= 0.5) ctx.lineTo(q2, my + yLo(q2));
  ctx.closePath(); ctx.fill();
  /* 上唇：一条压薄的暗红线 */
  ctx.strokeStyle = 'rgba(104,16,20,.80)'; ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-MW, my + yUp(-MW));
  for(var q3 = -MW + 0.5; q3 <= MW + 0.001; q3 += 0.5) ctx.lineTo(q3, my + yUp(q3));
  ctx.stroke();
  /* 嘴角往颊上撕*/
  ctx.strokeStyle = 'rgba(6,4,6,.92)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-MW + 0.05, my + yUp(-MW)); ctx.lineTo(-MW + 0.55, my + yUp(-MW) + 0.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(MW - 0.05, my + yUp(MW)); ctx.lineTo(MW - 0.5, my + yUp(MW) + 0.7); ctx.stroke();
  /* 下唇：把口腔下沿封上，嘴才不会敞开 */
  ctx.fillStyle = 'rgba(120,72,72,.55)';
  ctx.beginPath();
  ctx.moveTo(-4.55, my + yLo(-4.55) - 0.32);
  for(var lp = -4.0; lp <= 4.55; lp += 0.55) ctx.lineTo(lp, my + yLo(lp) - 0.32);
  for(var lp2 = 4.55; lp2 >= -4.55; lp2 -= 0.55) ctx.lineTo(lp2, my + yLo(lp2) + 0.16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,96,96,.30)'; ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-4.5, my + yLo(-4.5) + 0.5);
  for(var lp3 = -4.0; lp3 <= 4.5; lp3 += 0.6) ctx.lineTo(lp3, my + yLo(lp3) + 0.5);
  ctx.stroke();

  /* 舌头：从牙关里伸出来，软的、略窄，垂过下唇一点 */
  var lsw = Math.sin(t * 2.1) * 0.18 + (ch ? Math.sin(t * 7.0) * 0.1 : 0);
  var ty0 = my + yLo(0);
  var tg = ctx.createLinearGradient(0, ty0 - 0.5, 0.5, ty0 + 3.4);
  tg.addColorStop(0, '#8E1018'); tg.addColorStop(0.4, '#7A0912');
  tg.addColorStop(0.8, '#5E070E'); tg.addColorStop(1, '#3C0409');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-1.5, ty0 - 0.6);
  ctx.bezierCurveTo(-1.75, ty0 + 0.7, -1.5 + lsw, ty0 + 1.7, -1.15 + lsw, ty0 + 2.25);
  ctx.bezierCurveTo(-0.85 + lsw, ty0 + 3.0, 0.5 + lsw, ty0 + 3.05, 0.72 + lsw, ty0 + 2.2);
  ctx.bezierCurveTo(1.05, ty0 + 1.5, 1.32, ty0 + 0.6, 1.3, ty0 - 0.6);
  ctx.quadraticCurveTo(0, ty0 - 0.9, -1.5, ty0 - 0.6);
  ctx.closePath(); ctx.fill();
  /* 舌尖的暗面和边缘的收边 */
  ctx.fillStyle = 'rgba(34,2,4,.35)';
  ctx.beginPath(); ctx.ellipse(0.2 + lsw, ty0 + 2.6, 0.75, 0.42, -0.15, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(28,1,3,.45)'; ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(-1.45, ty0 - 0.3);
  ctx.bezierCurveTo(-1.55, ty0 + 1.2, -1.0 + lsw, ty0 + 2.4, 0.3 + lsw, ty0 + 2.9);
  ctx.stroke();
  /* 中缝 + 舌面的两道浅沟 */
  ctx.strokeStyle = 'rgba(42,1,4,.5)'; ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-0.1 + lsw * 0.3, ty0 - 0.2);
  ctx.quadraticCurveTo(0.05 + lsw * 0.7, ty0 + 1.5, -0.05 + lsw, ty0 + 2.55);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,120,120,.13)'; ctx.lineWidth = 0.28;
  ctx.beginPath(); ctx.moveTo(-0.95, ty0 + 0.2); ctx.quadraticCurveTo(-0.85 + lsw, ty0 + 1.5, -0.7 + lsw, ty0 + 2.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.8, ty0 + 0.2); ctx.quadraticCurveTo(0.75, ty0 + 1.4, 0.5 + lsw, ty0 + 2.1); ctx.stroke();
  /* 湿光：沿中缝右边一条，别糊成一个球 */
  ctx.strokeStyle = 'rgba(255,190,180,.22)'; ctx.lineWidth = 0.34;
  ctx.beginPath(); ctx.moveTo(0.38, ty0 + 0.15);
  ctx.quadraticCurveTo(0.5, ty0 + 1.2, 0.32 + lsw, ty0 + 2.0); ctx.stroke();
  /* 舌头根压在唇下的影 */
  ctx.fillStyle = 'rgba(16,3,6,.4)';
  ctx.beginPath(); ctx.moveTo(-1.5, ty0 - 0.6); ctx.quadraticCurveTo(0, ty0 - 0.9, 1.3, ty0 - 0.6);
  ctx.lineTo(1.24, ty0 - 0.12); ctx.quadraticCurveTo(0, ty0 - 0.4, -1.44, ty0 - 0.1); ctx.closePath(); ctx.fill();

  /* 咬合的缝：一道黑线，牙关才咬得上 */
  ctx.strokeStyle = 'rgba(14,2,4,.62)'; ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(-4.5, my + seam(-4.5));
  for(var q4 = -3.9; q4 <= 4.5; q4 += 0.6) ctx.lineTo(q4, my + seam(q4));
  ctx.stroke();
  /* 上排牙：几颗尖的从上唇咬下来，长短不一 */
  var upT = [[-4.3, 0.92, 1.02], [-3.42, 0.96, 1.46], [-2.52, 0.92, 0.92], [-1.62, 1.0, 1.72],
             [-0.68, 0.94, 1.02], [0.26, 0.98, 1.34], [1.2, 0.94, 0.96],
             [2.16, 1.0, 1.64], [3.06, 0.94, 0.94], [3.98, 0.92, 1.18]];
  for(var ui = 0; ui < upT.length; ui++){
    var ux = upT[ui][0], uw = upT[ui][1], uh = upT[ui][2];
    ctx.fillStyle = (ui % 3 === 0) ? 'rgba(238,235,220,.97)' : 'rgba(214,211,196,.95)';
    ctx.beginPath();
    ctx.moveTo(ux - uw * 0.5, my + yUp(ux - uw * 0.5) - 0.05);
    ctx.lineTo(ux + uw * 0.5, my + yUp(ux + uw * 0.5) - 0.05);
    ctx.lineTo(ux + uw * 0.18, my + yUp(ux) + uh);
    ctx.lineTo(ux - uw * 0.18, my + yUp(ux) + uh + 0.05);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(26,4,6,.42)'; ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.moveTo(ux + uw * 0.5, my + yUp(ux) - 0.05);
    ctx.lineTo(ux + uw * 0.18, my + yUp(ux) + uh); ctx.stroke();
  }
  /* 牙尖上的血渍 */
  ctx.fillStyle = 'rgba(120,10,14,.5)';
  for(var bs = 0; bs < upT.length; bs += 2){
    var bx = upT[bs][0], bh = upT[bs][2];
    ctx.beginPath(); ctx.ellipse(bx, my + yUp(bx) + bh * 0.86, 0.16, bh * 0.18, 0, 0, 6.3); ctx.fill();
  }
  /* 血从牙关和舌头上往下淌，长短不一，随时间滴 */
  var bxs = [[-3.95, 0.30, 0.4], [-3.1, 0.24, 1.1], [-2.2, 0.36, 0.2], [-1.35, 0.22, 1.5],
             [-0.4, 0.32, 0.7], [0.55, 0.26, 1.9], [1.5, 0.34, 0.3], [2.4, 0.22, 1.3],
             [3.3, 0.30, 0.5], [4.15, 0.22, 1.0]];
  for(var bd = 0; bd < bxs.length; bd++){
    var dx2 = bxs[bd][0], bw = bxs[bd][1], bph = bxs[bd][2];
    var bTop = my + seam(dx2) + 0.12;
    var blen = 0.55 + 1.85 * Math.abs(Math.sin(t * 1.05 + bph * 3.1));
    var bg2 = ctx.createLinearGradient(0, bTop, 0, bTop + blen);
    bg2.addColorStop(0, 'rgba(96,6,10,.86)'); bg2.addColorStop(0.5, 'rgba(140,8,13,.82)');
    bg2.addColorStop(1, 'rgba(170,14,18,.80)');
    ctx.strokeStyle = bg2; ctx.lineWidth = bw; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(dx2, bTop);
    ctx.quadraticCurveTo(dx2 + (bw > 0.28 ? 0.16 : -0.12), bTop + blen * 0.55, dx2 - 0.04, bTop + blen);
    ctx.stroke();
    /* 挂在末端的血珠 */
    ctx.fillStyle = 'rgba(178,16,20,.85)';
    ctx.beginPath(); ctx.arc(dx2 - 0.04, bTop + blen, bw * 0.66, 0, 6.3); ctx.fill();
    /* 掉下去的那一滴 */
    var fall = (t * 1.7 + bph * 2.2) % 2.6;
    if(fall > 0.25){
      var dy2 = bTop + blen + fall * 1.55;
      var dr = bw * 0.5 * (1 - fall / 2.8);
      if(dr > 0.05){
        ctx.fillStyle = 'rgba(168,14,18,' + (0.78 * (1 - fall / 2.7)) + ')';
        ctx.beginPath(); ctx.ellipse(dx2 - 0.04, dy2, dr * 0.72, dr * 1.55, 0, 0, 6.3); ctx.fill();
      }
    }
  }
  /* 嘴角往外滋滋冒的两股 */
  for(var sp = 0; sp < 2; sp++){
    var sdir2 = sp ? 1 : -1, ph2 = (t * 1.25 + sp * 0.5) % 1.0;
    var sxp = sdir2 * (4.5 + ph2 * 1.5), syp = my + yUp(sdir2 * 4.5) + 0.6 + ph2 * ph2 * 2.4;
    var sr2 = Math.max(0.04, 0.26 * (1 - ph2));
    ctx.fillStyle = 'rgba(186,18,22,' + (0.85 * (1 - ph2)) + ')';
    ctx.beginPath(); ctx.ellipse(sxp, syp, sr2 * 0.75, sr2 * 1.35, 0, 0, 6.3); ctx.fill();
    var ph3 = (t * 1.25 + sp * 0.5 + 0.45) % 1.0;
    ctx.fillStyle = 'rgba(150,12,16,' + (0.6 * (1 - ph3)) + ')';
    ctx.beginPath(); ctx.arc(sdir2 * (4.6 + ph3 * 0.9), my + yUp(sdir2 * 4.6) + 0.9 + ph3 * ph3 * 1.8, Math.max(0.03, 0.15 * (1 - ph3)), 0, 6.3); ctx.fill();
  }
  /* 顺着下巴和脖子淌下去的一道 */
  ctx.strokeStyle = 'rgba(132,10,14,.62)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(1.4, my + yLo(1.4) + 1.6);
  ctx.bezierCurveTo(1.9, my + 4.2, 1.2, hy2 + 10.6, 1.7, hy2 + 13.2); ctx.stroke();
  ctx.strokeStyle = 'rgba(132,10,14,.45)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-2.2, my + yLo(-2.2) + 1.2);
  ctx.bezierCurveTo(-2.6, my + 3.8, -2.2, hy2 + 9.4, -2.6, hy2 + 11.4); ctx.stroke();
  /* 下巴上积着的一小滩 */
  ctx.fillStyle = 'rgba(96,6,10,.55)';
  ctx.beginPath(); ctx.ellipse(-2.4, hy2 + 9.6, 1.5, 0.6, -0.1, 0, 6.3); ctx.fill();
  /* 额上的青筋 */
  ctx.strokeStyle = 'rgba(78,100,114,.45)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(-3.8, hy2 - 6.6); ctx.quadraticCurveTo(-4.6, hy2 - 3.6, -3.4, hy2 - 1.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3.6, hy2 - 6.9); ctx.quadraticCurveTo(4.8, hy2 - 4.0, 3.6, hy2 - 1.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2.2, hy2 - 7.6); ctx.quadraticCurveTo(-0.4, hy2 - 8.4, 1.6, hy2 - 7.4); ctx.stroke();

  /* 垂到脸前的发丝 */
  var strand = 'rgba(3,4,6,.96)';
  ctx.strokeStyle = strand; ctx.lineCap = 'round';
  var strands = [[-5.6, 1.05, 0.0], [5.4, 1.0, 2.6]];
  for(var si = 0; si < strands.length; si++){
    var sx0 = strands[si][0], wdx = strands[si][1], php = strands[si][2];
    var swy = Math.sin(t * 2.0 + php) * (1.1 + wdx * 0.4);
    ctx.lineWidth = wdx;
    ctx.beginPath();
    ctx.moveTo(sx0 * 1.02, -63.4);
    ctx.bezierCurveTo(sx0 * 1.05 + swy * 0.6, -61.2, sx0 * 0.9 - swy, -58.4, sx0 * 0.98 - swy * 0.6, -55.6 - si * 0.8);
    ctx.stroke();
  }
  /* 头顶压着的黑发 */
  var hb = ctx.createLinearGradient(-8, -66, 8, -50);
  hb.addColorStop(0, '#161D26'); hb.addColorStop(0.5, '#070B10'); hb.addColorStop(1, '#020304');
  ctx.fillStyle = hb;
  ctx.beginPath();
  ctx.moveTo(-8.4, hy2 - 0.6);
  ctx.bezierCurveTo(-9.6, -62, -5.6, -67.0, 0, -67.0);
  ctx.bezierCurveTo(5.6, -67.0, 9.6, -62, 8.4, hy2 - 0.6);
  /* 发际线：中间低、两边高的一道干净弧，别做成波浪，否则会像两条大眉毛 */
  ctx.bezierCurveTo(6.9, hy2 - 4.0, 4.2, hy2 - 6.0, 1.2, hy2 - 6.5);
  ctx.bezierCurveTo(-1.2, hy2 - 6.9, -4.4, hy2 - 5.4, -8.4, hy2 - 0.6);
  ctx.closePath(); ctx.fill();
  /* 发丝分成几绺：亮线压在暗面上 */
  ctx.strokeStyle = 'rgba(126,156,180,.26)'; ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.moveTo(-6.6, -63.4); ctx.quadraticCurveTo(-7.4, -58, -6.6, -52.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6.4, -63.6); ctx.quadraticCurveTo(7.4, -57.6, 6.6, -52.0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3.6, -64.6); ctx.quadraticCurveTo(0, -65.8, 3.8, -64.4); ctx.stroke();
  /* 刘海压在额头上的一层投影：贴着头皮发下去，眉骨上方最暗 */
  var shg = ctx.createLinearGradient(0, hy2 - 5.0, 0, hy2 + 4.2);
  shg.addColorStop(0, 'rgba(6,8,12,.70)'); shg.addColorStop(0.42, 'rgba(6,8,12,.46)');
  shg.addColorStop(0.72, 'rgba(6,8,12,.20)'); shg.addColorStop(1, 'rgba(6,8,12,0)');
  ctx.fillStyle = shg;
  ctx.beginPath();
  ctx.moveTo(-6.6, hy2 - 5.2); ctx.lineTo(6.6, hy2 - 5.2);
  ctx.lineTo(6.6, hy2 + 4.4); ctx.lineTo(-6.6, hy2 + 4.4);
  ctx.closePath(); ctx.fill();
  /* 刘海：又长又密，整张脸压在里面，只从缝里漏一点出来 */
  var fsw = Math.sin(t * 1.15) * 0.85 * (1 + fSp * 0.9) + (ch ? Math.sin(t * 4.3) * 0.42 : 0)
          + fTr * 0.5 + Math.sin(t * 7.2) * fFlut * 0.5;
  var rootY = hy2 - 6.9;
  var fg2 = ctx.createLinearGradient(0, rootY - 1.6, 0, rootY + 9.0);
  fg2.addColorStop(0, '#0A1017'); fg2.addColorStop(0.22, '#06090F');
  fg2.addColorStop(0.55, '#04070B'); fg2.addColorStop(1, '#020405');
  ctx.fillStyle = fg2;
  /* 主体：从发际线整片压下来，底边已经盖到眼睛下面 */
  ctx.beginPath();
  ctx.moveTo(-7.1, rootY - 0.8);
  ctx.quadraticCurveTo(0, rootY - 2.0, 7.1, rootY - 0.8);
  ctx.quadraticCurveTo(6.9, rootY + 3.6, 6.7, rootY + 4.2);
  ctx.quadraticCurveTo(2.4, rootY + 6.0, 0.2, rootY + 6.2);
  ctx.quadraticCurveTo(-2.8, rootY + 6.1, -6.6, rootY + 4.9);
  ctx.quadraticCurveTo(-7.0, rootY + 2.4, -7.1, rootY - 0.8);
  ctx.closePath(); ctx.fill();
  /* 一绺一绺压到眼下、鼻梁上：密到只剩细缝 */
  var locks = [];
  for(var lz = 0; lz < 21; lz++){
    var lx0 = -6.34 + 0.634 * lz;
    var lbh = 8.2 + 1.7 * Math.abs(Math.sin(lz * 1.31 + 0.5));
    var lhw = 0.50 + 0.12 * Math.abs(Math.sin(lz * 2.17 + 0.9));
    locks.push([lx0, lbh, lz, lhw]);
  }

  for(var li5 = 0; li5 < locks.length; li5++){
    var lk = locks[li5];
    var xl = lk[0], bh = lk[1], ph = lk[2], hw = lk[3];
    /* 一整片发帘跟着风走，每绺只做小幅抖动，免得散开露出空当 */
    var sw = fsw * 0.92 + fTr * (0.45 + bh * 0.012)
           + Math.sin(t * 1.45 + ph * 0.7) * 0.16 * (1 + fSp * 1.5)
           + Math.sin(t * 8.2 + ph * 1.7) * fFlut * 0.16;
    var ty = rootY + bh + Math.sin(t * 1.5 + ph * 0.9) * 0.22*(1 + fSp) + fTr * 0.03;
    var tx = xl + sw;
    ctx.beginPath();
    ctx.moveTo(xl - hw, rootY + 1.2);
    ctx.quadraticCurveTo(xl - hw * 0.85 + sw * 0.3, rootY + bh * 0.66, tx - 0.16, ty - 0.45);
    ctx.quadraticCurveTo(tx + 0.15, ty + 0.05, tx + 0.17, ty - 0.3);
    ctx.quadraticCurveTo(xl + hw * 0.6 + sw * 0.4, rootY + bh * 0.58, xl + hw, rootY + 1.2);
    ctx.closePath(); ctx.fill();
  }
  /* 每几绺上一道细光：别铺满，否则像梳齿 */
  for(var li3 = 0; li3 < locks.length; li3 += 3){
    var lk3 = locks[li3];
    var sw3 = fsw * (0.5 + 0.5 * Math.sin(lk3[2] * 1.37));
    ctx.strokeStyle = (li3 % 6) ? 'rgba(112,142,170,.15)' : 'rgba(84,112,138,.10)';
    ctx.lineWidth = 0.34; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lk3[0] * 0.93, rootY - 0.4);
    ctx.quadraticCurveTo(lk3[0] * 0.99 + sw3 * 0.4, rootY + lk3[1] * 0.55, lk3[0] + sw3, rootY + lk3[1] - 0.5);
    ctx.stroke();
  }
  /* 压在脸上的几绺长发：上实下虚，牙和舌从发里透出来，不是一道道黑杠 */
  var veil = [[-5.9,13.6,0.3,0.86,1.0],[-4.6,12.2,0,.74,0.8],[-3.3,14.4,1.2,0.70,0.78],
              [-1.9,13.2,2.0,0.56,0.62],[-0.5,15.0,2.7,0.66,0.9],[1.0,13.8,3.1,0.54,0.66],
              [2.4,14.6,3.9,0.68,0.8],[3.7,12.6,4.6,0.62,0.74],[5.0,13.9,5.2,0.78,0.88],
              [5.8,12.4,5.9,0.88,1.0]];
  for(var vi = 0; vi < veil.length; vi++){
    var vp = veil[vi];
    var vx = vp[0], vh = vp[1], vph = vp[2], va = vp[3], vw = vp[4];
    var vo = Math.sin(t * 1.25 + vph) * 0.34 * (1 + fSp * 1.2) + fsw * 0.78
           + fTr * 0.62 + Math.sin(t * 8.8 + vph * 1.3) * fFlut * 0.26;
    var vtip = hy2 - 6.9 + vh + Math.sin(t * 1.6 + vph * 1.7) * 0.4;
    var vg = ctx.createLinearGradient(0, rootY + 1.0, 0, vtip);
    vg.addColorStop(0, 'rgba(3,6,10,' + Math.min(0.95, va + 0.12) + ')');
    vg.addColorStop(0.45, 'rgba(3,6,10,' + va + ')');
    vg.addColorStop(0.82, 'rgba(3,6,10,' + (va * 0.62) + ')');
    vg.addColorStop(1, 'rgba(3,6,10,0)');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.moveTo(vx - vw * 0.45, rootY + 0.6);
    ctx.quadraticCurveTo(vx - vw * 0.44 + vo * 0.4, rootY + vh * 0.55, vx + vo - 0.1, vtip - 0.9);
    ctx.quadraticCurveTo(vx + vo + 0.06, vtip - 0.2, vx + vo + 0.16, vtip);
    ctx.quadraticCurveTo(vx + vw * 0.44 + vo * 0.4, rootY + vh * 0.5, vx + vw * 0.48, rootY + 0.6);
    ctx.closePath(); ctx.fill();
  }
  /* 两侧各垂一片长发盖住脸颊：露出来的只剩鼻子和嘴中间那一条 */
  for(var cc = 0; cc < 2; cc++){
    var sd = cc ? 1 : -1;
    var csw2 = Math.sin(t * 1.05 + cc * 1.7) * (0.35 + fSp * 0.55) + fsw * 0.35
             + fTr * 0.65 + Math.sin(t * 7.6 + cc) * fFlut * 0.4;
    var cg2 = ctx.createLinearGradient(0, rootY + 2, 0, hy2 + 10);
    cg2.addColorStop(0, 'rgba(3,6,10,.94)'); cg2.addColorStop(0.5, 'rgba(3,6,10,.9)');
    cg2.addColorStop(0.86, 'rgba(4,7,11,.72)'); cg2.addColorStop(1, 'rgba(4,7,11,0)');
    ctx.fillStyle = cg2;
    ctx.beginPath();
    ctx.moveTo(sd * 7.3, rootY + 0.4);
    ctx.quadraticCurveTo(sd * (7.6 + 0.2), hy2 + 3.0, sd * 7.0 + csw2, hy2 + 9.4);
    ctx.quadraticCurveTo(sd * 5.2 + csw2 * 1.4, hy2 + 10.4, sd * 3.15 + csw2 * 1.6, hy2 + 9.9);
    ctx.quadraticCurveTo(sd * (3.5 + 0.5), hy2 + 4.0, sd * 3.9, rootY + 2.2);
    ctx.quadraticCurveTo(sd * 5.6, rootY + 0.6, sd * 7.3, rootY + 0.4);
    ctx.closePath(); ctx.fill();
    /* 边上两道细光，才看得出这是头发不是黑布 */
    ctx.strokeStyle = 'rgba(104,134,162,.13)'; ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.moveTo(sd * 6.5, rootY + 1.4);
    ctx.quadraticCurveTo(sd * 6.9, hy2 + 3.4, sd * 6.3 + csw2, hy2 + 8.6);
    ctx.stroke();
  }
  /* 两绺斜着扫过脸颊、在嘴角附近交叉，把脸切得更碎 */
  for(var ci = 0; ci < 2; ci++){
    var cdir = ci ? 1 : -1;
    var cx0 = cdir * 6.2, cx1 = cdir * 1.6;
    var csw = Math.sin(t * 1.1 + ci * 1.6) * (0.5 + fSp * 0.7) + fsw * 0.4 + fTr * 0.6;
    ctx.strokeStyle = 'rgba(3,6,10,.55)';
    ctx.lineWidth = ci ? 0.75 : 0.6;
    ctx.beginPath();
    ctx.moveTo(cx0, rootY + 2.0);
    ctx.quadraticCurveTo(cdir * 4.2 + csw * 0.4, rootY + 8.2, cx1 + csw, hy2 + 9.4);
    ctx.stroke();
  }
  /* 眼睛的红光从发缝里渗出来：这才叫欲漏不漏 */
  for(var ei = 0; ei < 2; ei++){
    var ex = ei ? 2.9 : -2.9;
    var eg = ctx.createRadialGradient(ex, hy2 - 0.3, 0.15, ex, hy2 - 0.3, 3.9);
    eg.addColorStop(0, 'rgba(255,110,86,.44)'); eg.addColorStop(0.34, 'rgba(226,44,36,.20)');
    eg.addColorStop(1, 'rgba(180,20,18,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(ex, hy2 - 0.3, 3.9, 0, 6.2832); ctx.fill();
    var cg = ctx.createRadialGradient(ex, hy2 - 0.15, 0.05, ex, hy2 - 0.15, 1.45);
    cg.addColorStop(0, 'rgba(255,182,150,.62)'); cg.addColorStop(0.4, 'rgba(255,110,74,.34)');
    cg.addColorStop(1, 'rgba(255,70,50,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(ex, hy2 - 0.15, 1.45, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* 正面长发：片只到头部，下面一根根；薄一点，脸多露出一点 */
  var fAmp = 1.0 + fSp * 2.0 + (ch ? 0.4 : 0);
  for(var sdir = -1; sdir <= 1; sdir += 2){
    /* 里层先铺一遍，把发缝堵住（比外层暗、比外层短） */
    for(var bi = 0; bi < 6; bi++){
      var ub = bi / 5;
      hairLock(ctx, sdir * (4.9 + ub * 4.4), -57.2 + ub * 7.0,
               -sdir * (0.05 + ub * 0.06), 1, 23 - ub * 2.0, 1.62,
               bi * 1.57 + sdir * 0.4, fAmp * 0.32, t, (bi % 2 ? '#04060A' : '#070A10'), null);
    }
    /* 外层：根数减、每缕收细，整把薄一档 */
    for(var li = 0; li < 17; li++){
      var u = li / 16;
      var j1 = (hash2(li * 7 + (sdir > 0 ? 3 : 11), 5) - 0.5);
      var j2 = (hash2(li * 13 + (sdir > 0 ? 1 : 9), 7) - 0.5);
      var ax = sdir * (5.0 + u * 4.5 + j1 * 0.30);
      var ay = -58.8 + u * 5.6 + j2 * 0.55;
      var len = 28.2 - u * 1.4 + j1 * 2.4 + (li % 5 === 0 ? 2.4 : 0) + fSp * 1.2;
      var dxl = -sdir * (0.05 + u * 0.09);
      var wd = 1.08 + (1 - u) * 0.18 + j2 * 0.14;
      var ph = li * 0.83 + sdir * 0.6 + j1 * 0.9;
      var amp = fAmp * (0.22 + (1 - u) * 0.24) * (0.9 + 0.18 * j2);
      var colr = (li % 4 === 0) ? '#101821' : ((li % 4 === 1) ? '#0A0E15' : ((li % 4 === 2) ? '#04060A' : '#020305'));
      hairLock(ctx, ax, ay, dxl, 1, len, wd, ph, amp, t, colr, (li % 3 === 0) ? 'rgba(112,144,176,.13)' : null);
    }
    /* 鬓边贴脸的短一缕，压住发际线 */
    hairLock(ctx, sdir * 4.4, -56.4, -sdir * 0.03, 1, fSp > 0.6 ? 13 : 11.5, 0.8,
             1.2 + sdir, fAmp * 0.45, t, '#0A0E15', 'rgba(120,152,184,.16)');
    /* 脸上一缕：斜斜地垂过眼角，脸要漏不漏 */
    hairLock(ctx, sdir * 3.6, -57.2, -sdir * 0.07, 1, 14, 0.62,
             2.9 + sdir * 0.5, fAmp * 0.4, t, '#05070B', 'rgba(120,152,184,.12)');
  }
  ctx.restore();
}

/* ===== 女鬼侧身（profile）：横向走动时的形态；停下或纵向移动仍画正面盯着你 =====
   坐标：脚底 y=0、头顶约 -65，朝向 +x（dir=-1 时整体镜像） */
function drawGhostSide(ctx, k, o, dir){
  o = o || {};
  var t = o.t || 0, ch = o.chase, sp = o.speed || 0, tr = o.trail || 0;
  dir = dir >= 0 ? 1 : -1;
  ctx.save();
  ctx.scale(k * dir, k);

  var ph = t * 1.05;
  var bob = Math.sin(ph * 2) * 0.6;
  var step = Math.sin(ph);                       /* -1..1 跨步 */
  var drag = tr * 1.1 + Math.sin(t * 1.7) * 1.2 * (1 + sp);

  /* ---------- 1) 身后垂到裙摆的长发：一整帘往后拖 ---------- */
  var hx0 = -2.4 + drag * 0.9;
  var hg = ctx.createLinearGradient(-4, -60, -14 + drag, 4);
  hg.addColorStop(0, '#0C1117'); hg.addColorStop(0.5, '#06080C'); hg.addColorStop(1, '#010203');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(hx0 + 4.2, -61.4);
  ctx.bezierCurveTo(-4.5 + drag * 0.6, -56, -7.4 + drag, -48, -9.0 + drag * 1.05, -42.6);
  ctx.quadraticCurveTo(-10.4 + drag * 1.1, -38.6, -6.8 + drag * 0.9, -40.2);
  ctx.quadraticCurveTo(-3.6 + drag * 0.55, -42.4, -1.4, -40.6);
  ctx.quadraticCurveTo(0.6, -43.4, 1.2, -47.6);
  ctx.quadraticCurveTo(1.0, -51, hx0 + 2.2, -58);
  ctx.closePath();
  ctx.fill();
  /* 发帘上的几道细亮：看得出是一整帘头发，不是黑布 */
  ctx.strokeStyle = 'rgba(120,150,180,.20)'; ctx.lineWidth = 0.6;
  for(var hi = 0; hi < 4; hi++){
    var hu = (hi - 1.4) / 1.9;
    ctx.beginPath();
    ctx.moveTo(hx0 + 2.6 + hu * 2.2, -57);
    ctx.quadraticCurveTo(-3.4 + hu * 4.4 + drag * 0.9, -32, -6.2 + hu * 4.8 + drag * 1.2, -6);
    ctx.stroke();
  }

  /* ---------- 0) 远侧那只手不画：侧视时它整条都在身子后面，看不见 ---------- */

  /* ---------- 2) 裙：侧视 A 字，后摆比前摆长，走动时拖尾甩开 ---------- */
  var hemF = 10.4 + step * 1.9 + bob * 0.4;      /* 前摆随跨步前后 */
  var hemB = -13.4 - step * 1.5 + drag * 0.8;
  var dg = ctx.createLinearGradient(6, -26, -12, 2);
  dg.addColorStop(0, '#C2313B'); dg.addColorStop(0.34, '#9A1622');
  dg.addColorStop(0.66, '#6C0A13'); dg.addColorStop(1, '#2B0209');
  function sideSkirtPath(){
    ctx.beginPath();
    ctx.moveTo(4.4, -24.6);
    ctx.quadraticCurveTo(6.6, -18, 8.4, -11);
    ctx.quadraticCurveTo(9.6, -4.6, hemF, -0.6);
    ctx.quadraticCurveTo(2.0, 1.6, -4.6, 1.0);
    ctx.quadraticCurveTo(-10.2, 0.6, hemB, -1.2);
    ctx.quadraticCurveTo(-12.0, -10, -10.2, -17.6);
    ctx.quadraticCurveTo(-9.0, -22.6, -7.6, -24.6);
    ctx.closePath();
  }
  ctx.fillStyle = dg; sideSkirtPath(); ctx.fill();

  /* ===== 褶皱的阴影与立体：先压腰下的投影，再一组一组做褶谷＋褶脊 ===== */
  ctx.save(); sideSkirtPath(); ctx.clip();
  /* 1) 腰带与上身压在裙上的那道影 */
  var hipSh = ctx.createLinearGradient(0, -27.0, 0, -15.0);
  hipSh.addColorStop(0, 'rgba(10,0,4,.58)');
  hipSh.addColorStop(0.45, 'rgba(10,0,4,.26)');
  hipSh.addColorStop(1, 'rgba(10,0,4,0)');
  ctx.fillStyle = hipSh;
  ctx.fillRect(-14.5, -27.2, 26, 12.4);
  /* 2) 五道大褶：褶谷吃影、褶脊受光，褶子到裙摆处向外摊开 */
  for(var fi = 0; fi < 5; fi++){
    var u = fi / 4;
    var xT = -6.8 + u * 12.6;
    var xB = xT * 1.9 - 1.4 + drag * 0.55;
    var wTop = 0.95 + u * 0.30, wBot = 2.5 + u * 0.95;
    var dep = 0.40 - Math.abs(u - 0.42) * 0.16;
    var gf = ctx.createLinearGradient(xB - wBot * 1.7, 0, xB + wBot * 0.5, 0);
    gf.addColorStop(0.00, 'rgba(255,184,172,0)');
    gf.addColorStop(0.24, 'rgba(10,0,4,' + dep.toFixed(3) + ')');
    gf.addColorStop(0.60, 'rgba(10,0,4,' + (dep * 0.84).toFixed(3) + ')');
    gf.addColorStop(1.00, 'rgba(10,0,4,0)');
    ctx.fillStyle = gf;
    ctx.beginPath();
    ctx.moveTo(xT - wTop, -24.2);
    ctx.quadraticCurveTo(xT - wTop + (xB - xT) * 0.40, -12, xB - wBot, -0.2);
    ctx.lineTo(xB + wBot * 0.55, 0.2);
    ctx.quadraticCurveTo(xT + wTop + (xB - xT) * 0.45, -12, xT + wTop, -24.2);
    ctx.closePath(); ctx.fill();
    /* 褶脊：紧挨着谷的前缘一道亮边 */
    ctx.strokeStyle = 'rgba(255,198,184,' + (0.17 - u * 0.06).toFixed(3) + ')';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(xT + wTop, -24.0);
    ctx.quadraticCurveTo(xT + wTop + (xB - xT) * 0.46, -12, xB + wBot * 0.52, 0.1);
    ctx.stroke();
  }
  /* 3) 近侧大腿把前摆顶出来的那团亮与它后面的暗 */
  var kneeL = ctx.createLinearGradient(6.0, -16, 3.4, 2);
  kneeL.addColorStop(0, 'rgba(255,206,192,0)');
  kneeL.addColorStop(0.55, 'rgba(255,206,192,.20)');
  kneeL.addColorStop(1, 'rgba(255,206,192,.05)');
  ctx.fillStyle = kneeL;
  ctx.beginPath();
  ctx.moveTo(6.2, -18.0);
  ctx.quadraticCurveTo(8.6, -9.0, 8.9, -1.0);
  ctx.quadraticCurveTo(6.4, 0.4, 4.6, -0.2);
  ctx.quadraticCurveTo(5.6, -9.0, 3.6, -17.0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,0,4,.22)';
  ctx.beginPath();
  ctx.moveTo(3.2, -18.0);
  ctx.quadraticCurveTo(3.0, -8.0, 3.6, -0.4);
  ctx.quadraticCurveTo(1.8, 0.2, 0.6, -0.6);
  ctx.quadraticCurveTo(1.2, -9.0, 0.8, -17.6);
  ctx.closePath(); ctx.fill();
  /* 4) 后摆里侧的暗，把裙的后缘推进去 */
  var backIn = ctx.createLinearGradient(-13.6, 0, -8.0, 0);
  backIn.addColorStop(0, 'rgba(8,0,3,.52)');
  backIn.addColorStop(1, 'rgba(8,0,3,0)');
  ctx.fillStyle = backIn;
  ctx.fillRect(-14.2, -26, 7.0, 28);
  ctx.restore();

  /* 侧身时的一条缎光：沿后腰斜着淌到后摆 */
  var shg = ctx.createLinearGradient(2, -24, hemB * 0.6, 0);
  shg.addColorStop(0, 'rgba(255,190,178,.03)');
  shg.addColorStop(0.5, 'rgba(255,206,194,.20)');
  shg.addColorStop(1, 'rgba(70,8,14,.18)');
  ctx.fillStyle = shg;
  ctx.beginPath();
  ctx.moveTo(-1.4, -24.2);
  ctx.quadraticCurveTo(-4.6, -12, -7.4, 0.2);
  ctx.quadraticCurveTo(-5.0, 0.9, -3.2, 0.4);
  ctx.quadraticCurveTo(-0.4, -12, 1.6, -24.0);
  ctx.closePath();
  ctx.fill();
  /* 下摆针脚 */
  ctx.strokeStyle = 'rgba(236,178,168,.26)'; ctx.lineWidth = 0.4;
  for(var si = 0; si < 14; si++){
    var su = si / 13;
    var sx = hemF + (hemB - hemF) * su;
    var sy = -0.6 + Math.sin(su * 3.1) * 1.4 - 2.6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 0.9, sy - 0.9); ctx.stroke();
  }
  /* 侧面看得见的一处撕口 */
  ctx.fillStyle = 'rgba(6,0,2,.78)';
  ctx.beginPath();
  ctx.moveTo(-6.4, -6.2); ctx.quadraticCurveTo(-4.4, -9.6, -3.0, -6.0);
  ctx.quadraticCurveTo(-4.6, -4.8, -6.4, -6.2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(186,178,164,.30)'; ctx.lineWidth = 0.45;
  ctx.beginPath(); ctx.moveTo(-5.9, -6.0); ctx.quadraticCurveTo(-4.6, -5.4, -3.4, -6.0); ctx.stroke();
  ctx.fillStyle = 'rgba(6,0,2,.80)';
  ctx.beginPath();
  ctx.moveTo(2.6, -12.0); ctx.quadraticCurveTo(4.8, -15.2, 6.4, -11.6);
  ctx.quadraticCurveTo(4.6, -9.8, 2.6, -12.0);
  ctx.fill();
  ctx.fillStyle = 'rgba(202,194,180,.42)';
  ctx.beginPath();
  ctx.moveTo(3.4, -11.8); ctx.quadraticCurveTo(4.7, -13.4, 5.6, -11.6);
  ctx.quadraticCurveTo(4.5, -10.9, 3.4, -11.8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(186,178,164,.34)'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(2.7, -12.1); ctx.quadraticCurveTo(4.6, -10.4, 6.3, -11.7); ctx.stroke();

  /* ---------- 3) 裙下露出的两只脚：一前一后，跨步交替 ---------- */
  for(var ft = 0; ft < 2; ft++){
    var ahead = ft === 0;
    var fx = ahead ? (4.4 + step * 2.6) : (-2.2 + step * 2.6);
    var fy = ahead ? (-0.2) : (-0.6);
    var fk = ahead ? 1 : 0.86;
    /* 黑皮鞋：跟在前、脚尖朝前，别露成两颗白蛋 */
    var sgr = ctx.createLinearGradient(fx - 2.0, fy - 1.0, fx + 2.2, fy + 0.9);
    sgr.addColorStop(0, ahead ? '#2B2624' : '#1C1918');
    sgr.addColorStop(0.6, ahead ? '#151312' : '#0E0C0C');
    sgr.addColorStop(1, '#050404');
    ctx.fillStyle = sgr;
    ctx.beginPath();
    ctx.moveTo(fx - 2.3 * fk, fy + 0.2);
    ctx.quadraticCurveTo(fx - 1.6 * fk, fy - 1.5 * fk, fx + 0.6 * fk, fy - 1.35 * fk);
    ctx.quadraticCurveTo(fx + 2.5 * fk, fy - 1.2 * fk, fx + 2.6 * fk, fy - 0.1);
    ctx.quadraticCurveTo(fx + 1.2 * fk, fy + 0.9, fx - 1.0 * fk, fy + 0.9);
    ctx.closePath(); ctx.fill();
    /* 鞋口一点受光 + 鞋跟 */
    ctx.strokeStyle = 'rgba(255,244,230,.16)'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(fx - 1.4 * fk, fy - 0.9 * fk); ctx.quadraticCurveTo(fx + 0.6 * fk, fy - 1.3 * fk, fx + 2.2 * fk, fy - 0.5 * fk); ctx.stroke();
    ctx.fillStyle = 'rgba(4,3,3,.9)';
    poly(ctx, [[fx - 2.4 * fk, fy + 0.4], [fx - 1.5 * fk, fy + 0.3], [fx - 1.5 * fk, fy + 1.0], [fx - 2.5 * fk, fy + 0.9]]); ctx.fill();
  }

  /* ---------- 4) 腰臀与上身：侧面 S 线，前胸凸、后背弧 ---------- */
  var tg = ctx.createLinearGradient(6, -40, -6, -22);
  tg.addColorStop(0, '#C93B44'); tg.addColorStop(0.5, '#961420'); tg.addColorStop(1, '#4A0810');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-7.8, -24.0);
  ctx.quadraticCurveTo(-6.6, -31.0, -5.2, -37.4);
  ctx.quadraticCurveTo(-3.2, -41.2, 1.0, -40.8);
  ctx.quadraticCurveTo(4.4, -40.2, 5.2, -36.6);
  ctx.quadraticCurveTo(6.0, -32.4, 5.2, -28.8);
  ctx.quadraticCurveTo(4.9, -26.0, 4.4, -24.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(14,0,3,.55)'; ctx.lineWidth = 0.7; ctx.stroke();
  /* 胸侧的受光与乳下阴影 */
  ctx.fillStyle = 'rgba(255,206,192,.22)';
  poly(ctx, [[4.0, -38.6], [6.0, -34.6], [5.4, -31.4], [4.4, -34.0]]); ctx.fill();
  ctx.strokeStyle = 'rgba(40,0,6,.42)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(5.0, -31.2); ctx.quadraticCurveTo(3.0, -30.2, 0.4, -30.6); ctx.stroke();
  /* 背线一道冷边 */
  ctx.strokeStyle = 'rgba(170,198,224,.16)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-5.4, -37.0); ctx.quadraticCurveTo(-7.2, -30.0, -7.6, -24.2); ctx.stroke();
  /* 腰带：横过侧腰，扣在前侧 */
  var bg2 = ctx.createLinearGradient(0, -26.2, 0, -23.4);
  bg2.addColorStop(0, '#8E1120'); bg2.addColorStop(0.5, '#BC2C35'); bg2.addColorStop(1, '#4E0811');
  ctx.fillStyle = bg2;
  poly(ctx, [[-7.7, -26.0], [4.9, -25.4], [4.7, -23.2], [-7.9, -23.8]]); ctx.fill();
  ctx.fillStyle = '#D8B06A';
  ctx.beginPath(); ctx.arc(4.4, -24.4, 0.85, 0, 6.3); ctx.fill();

  /* ---------- 6) 脖子 + 白领与领结 ---------- */
  seg(ctx, 0.9, -41.4, 1.6, -47.6, 2.1, 1.7, '#6C675F');
  /* 脖子后侧压暗、前侧留一点受光：一根平光的柱子最假 */
  ctx.fillStyle = 'rgba(18,14,12,.34)';
  poly(ctx, [[0.4, -41.6], [1.4, -41.5], [1.5, -47.4], [0.5, -47.2]]); ctx.fill();
  ctx.fillStyle = 'rgba(255,250,240,.10)';
  poly(ctx, [[1.6, -41.6], [2.5, -41.7], [2.2, -46.6], [1.6, -46.4]]); ctx.fill();
  /* 一绺头发顺着脖子垂到锁骨：既像贞子，也把脖子长度断开 */
  ctx.fillStyle = '#04060A';
  ctx.beginPath();
  ctx.moveTo(-1.2, -47.8);
  ctx.quadraticCurveTo(-2.6 + hairSwing * 0.3, -44.0, -2.2 + hairSwing * 0.4, -40.2);
  ctx.quadraticCurveTo(-1.4, -39.8, -0.6, -40.4);
  ctx.quadraticCurveTo(-1.0, -44.0, 0.2, -47.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#05070B';
  ctx.beginPath();
  ctx.moveTo(1.3, -47.0);
  ctx.quadraticCurveTo(2.9, -44.2, 2.4 + hairSwing * 0.3, -41.4);
  ctx.quadraticCurveTo(1.6, -41.2, 1.0, -41.6);
  ctx.quadraticCurveTo(1.9, -44.4, 0.6, -47.2);
  ctx.closePath();
  ctx.fill();
  /* 白领只留一条边 + 领结露半个 */
  ctx.fillStyle = 'rgba(226,224,214,.80)';
  poly(ctx, [[0.4, -41.4], [2.6, -40.9], [2.2, -42.2], [0.6, -42.0]]); ctx.fill();
  ctx.fillStyle = '#8E1120';
  poly(ctx, [[1.2, -42.0], [2.4, -41.7], [2.2, -41.0], [1.1, -41.2]]); ctx.fill();

  /* ---------- 7) 头：先铺一团黑发（颅顶＋后脑＋拖到背后的那一帘），脸再压在上面 ---------- */
  var hy2 = -52.4 + bob * 0.5;
  var hairSwing = Math.sin(t * 1.6) * 0.7 + drag * 0.45;
  ctx.save(); ctx.translate(0.4, hy2); ctx.scale(1.14, 1.10); ctx.translate(-0.4, -hy2);
  /* 发团：比头骨大一圈，前缘压到发际线 */
  var hbk = ctx.createLinearGradient(-6, hy2 - 8, 4, hy2 + 4);
  hbk.addColorStop(0, '#11161B'); hbk.addColorStop(0.55, '#070A0E'); hbk.addColorStop(1, '#020304');
  ctx.fillStyle = hbk;
  ctx.beginPath();
  ctx.moveTo(4.9, hy2 - 4.6);
  ctx.quadraticCurveTo(5.4, hy2 - 8.2, 0.8, hy2 - 9.0);
  ctx.quadraticCurveTo(-4.6, hy2 - 9.4, -6.2, hy2 - 5.4);
  ctx.quadraticCurveTo(-7.4, hy2 - 0.6, -6.4, hy2 + 4.0);
  ctx.quadraticCurveTo(-5.8, hy2 + 7.6, -3.4, hy2 + 8.6);
  ctx.quadraticCurveTo(-4.2, hy2 + 2.0, -4.0, hy2 - 1.6);
  ctx.quadraticCurveTo(-4.0, hy2 - 5.0, -1.2, hy2 - 6.6);
  ctx.quadraticCurveTo(2.0, hy2 - 7.6, 3.4, hy2 - 6.2);
  ctx.quadraticCurveTo(4.6, hy2 - 5.4, 4.9, hy2 - 4.6);
  ctx.closePath();
  ctx.fill();

  /* 脸：侧脸轮廓，鼻尖凸出脸线之外 */
  var hgd = ctx.createRadialGradient(3.0, hy2 - 2.4, 0.8, 2.0, hy2 + 1.6, 8.0);
  hgd.addColorStop(0, '#8C8A83'); hgd.addColorStop(0.42, '#625F5A'); hgd.addColorStop(1, '#232120');
  ctx.fillStyle = hgd;
  ctx.beginPath();
  ctx.moveTo(0.2, hy2 - 6.8);
  ctx.quadraticCurveTo(3.6, hy2 - 6.6, 4.4, hy2 - 5.2);   /* 额 */
  ctx.quadraticCurveTo(4.9, hy2 - 3.6, 4.8, hy2 - 2.4);   /* 眉骨 */
  ctx.quadraticCurveTo(4.9, hy2 - 1.7, 5.6, hy2 - 1.2);   /* 鼻梁 */
  ctx.quadraticCurveTo(6.7, hy2 - 0.7, 6.6, hy2 + 0.1);   /* 鼻头 */
  ctx.quadraticCurveTo(6.1, hy2 + 0.6, 5.3, hy2 + 0.5);   /* 鼻底 */
  ctx.quadraticCurveTo(5.2, hy2 + 0.9, 5.5, hy2 + 1.1);   /* 人中 */
  ctx.quadraticCurveTo(6.1, hy2 + 1.4, 5.9, hy2 + 1.9);   /* 上唇 */
  ctx.quadraticCurveTo(5.3, hy2 + 2.4, 5.6, hy2 + 3.1);   /* 下唇 */
  ctx.quadraticCurveTo(5.8, hy2 + 3.5, 5.2, hy2 + 4.0);   /* 下巴 */
  ctx.quadraticCurveTo(4.2, hy2 + 4.9, 2.6, hy2 + 4.8);   /* 颌 */
  ctx.quadraticCurveTo(-0.4, hy2 + 4.6, -1.6, hy2 + 2.6); /* 下颌角 */
  ctx.quadraticCurveTo(-2.6, hy2 + 0.4, -2.6, hy2 - 1.6); /* 后颈 */
  ctx.quadraticCurveTo(-2.6, hy2 - 4.8, -1.2, hy2 - 6.0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,38,36,.40)'; ctx.lineWidth = 0.45; ctx.stroke();
  /* 眼窝、颧骨、下颌背光 */
  ctx.fillStyle = 'rgba(26,24,22,.38)';
  poly(ctx, [[3.2, hy2 - 2.7], [4.9, hy2 - 2.5], [4.8, hy2 - 1.1], [3.2, hy2 - 1.3]]); ctx.fill();
  ctx.fillStyle = 'rgba(255,250,240,.13)';
  poly(ctx, [[1.4, hy2 - 6.2], [3.6, hy2 - 5.6], [3.2, hy2 - 3.6], [1.2, hy2 - 4.0]]); ctx.fill();
  ctx.fillStyle = 'rgba(20,18,16,.32)';
  poly(ctx, [[0.8, hy2 + 4.2], [3.8, hy2 + 4.0], [4.2, hy2 + 2.4], [1.0, hy2 + 2.2]]); ctx.fill();
  /* 颊线：从颧骨斜到颌角，脸才有侧面的转折 */
  ctx.strokeStyle = 'rgba(70,66,60,.34)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(4.5, hy2 + 0.2); ctx.quadraticCurveTo(4.0, hy2 + 2.6, 2.6, hy2 + 4.6); ctx.stroke();
  /* 下颌底的暗，把脸从脖子上分出来 */
  ctx.strokeStyle = 'rgba(12,10,10,.55)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(2.2, hy2 + 5.2); ctx.quadraticCurveTo(4.2, hy2 + 4.8, 5.2, hy2 + 4.4); ctx.stroke();
  /* 后脑到耳后这一大片：直接铺成头发，别让脸的背面白着露出来 */
  var curS = hairSwing * 0.5;
  ctx.fillStyle = '#04060A';
  ctx.beginPath();
  ctx.moveTo(1.6, hy2 - 7.2);
  ctx.quadraticCurveTo(-2.0, hy2 - 8.0, -6.6, hy2 - 5.0);
  ctx.quadraticCurveTo(-7.6, hy2 - 1.0, -5.2 + curS, hy2 + 4.6);
  ctx.quadraticCurveTo(-3.6 + curS, hy2 + 8.4, -1.0 + curS, hy2 + 8.8);
  ctx.quadraticCurveTo(-0.6, hy2 + 6.0, 0.2, hy2 + 3.2);
  ctx.quadraticCurveTo(0.9, hy2 + 0.4, 1.4, hy2 - 3.4);
  ctx.closePath();
  ctx.fill();
  /* 这一片里几道冷光，别是一整块死黑 */
  ctx.strokeStyle = 'rgba(120,150,180,.16)'; ctx.lineWidth = 0.5;
  for(var hi = 0; hi < 3; hi++){
    var hu = hi / 2;
    ctx.beginPath();
    ctx.moveTo(0.4 - hu * 2.2, hy2 - 6.6);
    ctx.quadraticCurveTo(-2.6 - hu * 2.0, hy2 - 0.6, -2.2 - hu * 2.4 + curS, hy2 + 6.4);
    ctx.stroke();
  }

  /* 嘴：侧着脸也能看见的豁口——上牙垂下来、下牙咬上来，舌头从缝里探出 */
  var mo2 = hy2 + 1.9;
  ctx.fillStyle = 'rgba(18,2,4,.95)';
  ctx.beginPath();
  ctx.moveTo(4.9, mo2 - 0.35);
  ctx.quadraticCurveTo(5.9, mo2 - 0.55, 6.35, mo2 + 0.2);
  ctx.quadraticCurveTo(6.2, mo2 + 1.5, 5.4, mo2 + 1.6);
  ctx.quadraticCurveTo(4.8, mo2 + 1.2, 4.8, mo2 + 0.4);
  ctx.closePath();
  ctx.fill();
  /* 上牙：垂下来，长短不齐 */
  ctx.fillStyle = 'rgba(238,234,220,.96)';
  for(var ti = 0; ti < 4; ti++){
    var u0 = ti / 4, u1 = (ti + 1) / 4;
    var ax = 4.95 + u0 * 1.35, bx2 = 4.95 + u1 * 1.35;
    var ay = mo2 - 0.3 + Math.sin(u0 * 2.2) * 0.10;
    var by = mo2 - 0.3 + Math.sin(u1 * 2.2) * 0.10;
    var ln = 0.62 + (ti % 2 ? 0.26 : 0);
    poly(ctx, [[ax, ay], [bx2 - 0.04, by], [bx2 - 0.15, by + ln], [ax + 0.1, ay + ln * 0.9]]); ctx.fill();
  }
  /* 下牙：短一点，咬合 */
  ctx.fillStyle = 'rgba(228,222,208,.92)';
  for(var tj = 0; tj < 3; tj++){
    var v0 = tj / 3, v1 = (tj + 1) / 3;
    var cx2 = 5.05 + v0 * 1.25, dx2 = 5.05 + v1 * 1.25;
    var cy2 = mo2 + 1.42 + Math.sin(v0 * 2.4) * 0.08, dy2 = mo2 + 1.42 + Math.sin(v1 * 2.4) * 0.08;
    poly(ctx, [[cx2, cy2], [dx2 - 0.04, dy2], [dx2 - 0.1, cy2 - 0.5], [cx2 + 0.08, cy2 - 0.46]]); ctx.fill();
  }
  /* 舌头：从牙缝里探出来一点 */
  ctx.fillStyle = 'rgba(148,22,26,.92)';
  ctx.beginPath();
  ctx.moveTo(5.15, mo2 + 0.55);
  ctx.quadraticCurveTo(6.05, mo2 + 0.5, 6.15, mo2 + 1.05);
  ctx.quadraticCurveTo(5.9, mo2 + 1.5, 5.3, mo2 + 1.32);
  ctx.closePath(); ctx.fill();
  /* 嘴角往下淌的血 */
  ctx.strokeStyle = 'rgba(158,18,20,.78)'; ctx.lineWidth = 0.45;
  ctx.beginPath(); ctx.moveTo(5.4, mo2 + 1.5); ctx.lineTo(5.3, hy2 + 4.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5.9, mo2 + 1.2); ctx.lineTo(5.85, hy2 + 3.6); ctx.stroke();
  ctx.fillStyle = 'rgba(158,18,20,.9)';
  ctx.beginPath(); ctx.arc(5.3, hy2 + 4.55, 0.3, 0, 6.3); ctx.fill();

  /* 贴着侧脸垂下来的整片长发：把脸的后三分之二盖住，只留鼻嘴那一窄条 */
  var lockSway = Math.sin(t * 1.4 + 0.6) * 0.6 + drag * 0.4;
  ctx.fillStyle = '#04060A';
  ctx.beginPath();
  ctx.moveTo(4.2, hy2 - 3.0);
  ctx.quadraticCurveTo(2.2, hy2 - 2.6, 1.2 + lockSway * 0.3, hy2 + 0.4);
  ctx.quadraticCurveTo(0.2 + lockSway * 0.4, hy2 + 3.4, 0.6 + lockSway * 0.5, hy2 + 7.2);
  ctx.quadraticCurveTo(2.4, hy2 + 6.8, 3.2, hy2 + 5.0);
  ctx.quadraticCurveTo(4.0, hy2 + 2.6, 4.2, hy2 - 3.0);
  ctx.closePath();
  ctx.fill();

  /* 从发际垂下来的几绺刘海，横过鼻梁和嘴边：脸被切碎，才不会像白蛋 */
  for(var si = 0; si < 6; si++){
    var su = si / 5;
    var sx0 = 1.6 + su * 3.0;
    var sEndY = hy2 + 2.2 + (si % 3) * 1.7;
    var sDrift = Math.sin(t * 1.9 + si * 1.3) * 0.5 + hairSwing * 0.55;
    var sw = 0.34 + (si % 2 ? 0.3 : 0);
    ctx.fillStyle = si % 2 ? '#06080C' : '#03050A';
    ctx.beginPath();
    ctx.moveTo(sx0, hy2 - 6.2);
    ctx.quadraticCurveTo(sx0 + 1.0 + sDrift * 0.4, hy2 - 2.0, sx0 + 1.5 + sDrift, sEndY);
    ctx.quadraticCurveTo(sx0 + 1.5 + sDrift - sw, sEndY + 0.5, sx0 + 1.1 + sDrift - sw, sEndY - 0.6);
    ctx.quadraticCurveTo(sx0 + 0.5 + sDrift * 0.4, hy2 - 2.4, sx0 - sw * 0.8, hy2 - 6.0);
    ctx.closePath();
    ctx.fill();
  }

  /* 颅顶的发帽：压住额头，只留眉骨以下 */
  ctx.fillStyle = '#05070B';
  ctx.beginPath();
  ctx.moveTo(5.0, hy2 - 2.2);
  ctx.quadraticCurveTo(5.1, hy2 - 7.8, 1.0, hy2 - 8.6);
  ctx.quadraticCurveTo(-4.2, hy2 - 8.8, -5.6, hy2 - 4.4);
  ctx.quadraticCurveTo(-6.2, hy2 - 1.0, -5.0, hy2 + 2.0);
  ctx.quadraticCurveTo(-4.4, hy2 - 1.2, -4.0, hy2 - 3.2);
  ctx.quadraticCurveTo(-3.2, hy2 - 5.4, 0.2, hy2 - 5.6);
  ctx.quadraticCurveTo(3.4, hy2 - 5.2, 5.0, hy2 - 2.2);
  ctx.closePath();
  ctx.fill();

  /* 刘海：三条垂下来的长绺，压住颊侧，鼻子与嘴要露在发外 */
  var bang = [[3.1, 3.6, 5.2, 1.0], [4.2, 4.8, 1.4, 0.6], [1.9, 2.1, 0.2, 0.55]];
  for(var bi = 0; bi < bang.length; bi++){
    var bx = bang[bi][0], bxe = bang[bi][1] - hairSwing * 0.35, bye = hy2 + bang[bi][2], bw = bang[bi][3];
    ctx.fillStyle = bi === 0 ? '#04060A' : '#0A0D12';
    ctx.beginPath();
    ctx.moveTo(bx, hy2 - 5.6);
    ctx.quadraticCurveTo(bxe + 0.6, hy2 - 1.8, bxe, bye);
    ctx.quadraticCurveTo(bxe - bw, bye - 0.4, bxe - bw * 0.9, hy2 - 1.4);
    ctx.quadraticCurveTo(bx - bw * 0.7, hy2 - 4.4, bx, hy2 - 5.6);
    ctx.closePath();
    ctx.fill();
  }
  /* 一条横跨鼻梁、垂到嘴边的长发：半边脸埋进发里 */
  ctx.fillStyle = '#05070B';
  ctx.beginPath();
  ctx.moveTo(4.9, hy2 - 3.2);
  ctx.quadraticCurveTo(6.4, hy2 - 1.2, 6.1 - hairSwing * 0.3, hy2 + 2.6);
  ctx.quadraticCurveTo(5.9, hy2 + 3.4, 5.4, hy2 + 3.2);
  ctx.quadraticCurveTo(5.6, hy2 - 0.2, 4.4, hy2 - 2.6);
  ctx.closePath();
  ctx.fill();
  /* 鼻梁的一道亮：侧脸靠它立起来 */
  ctx.strokeStyle = 'rgba(255,250,240,.20)'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(5.3, hy2 - 1.2); ctx.quadraticCurveTo(6.2, hy2 - 0.5, 6.2, hy2 + 0.2); ctx.stroke();
  /* 发丝高光 */
  ctx.strokeStyle = 'rgba(120,150,180,.22)'; ctx.lineWidth = 0.45;
  for(var li = 0; li < 4; li++){
    var lu = li / 3;
    ctx.beginPath();
    ctx.moveTo(-4.2 + lu * 1.2, hy2 - 6.6);
    ctx.quadraticCurveTo(-5.4 - hairSwing * 0.3, hy2 - 0.4, -5.0 - hairSwing * 0.35, hy2 + 6.0);
    ctx.stroke();
  }
  /* 发缝里渗出的红光眼 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var eg = ctx.createRadialGradient(3.9, hy2 - 1.9, 0.3, 3.9, hy2 - 1.9, 2.9);
  eg.addColorStop(0, 'rgba(255,90,58,' + (ch ? 0.85 : 0.58) + ')');
  eg.addColorStop(1, 'rgba(170,16,8,0)');
  ctx.fillStyle = eg;
  ctx.beginPath(); ctx.arc(3.9, hy2 - 1.9, 2.9, 0, 6.3); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,132,98,.95)';
  ctx.beginPath(); ctx.ellipse(4.0, hy2 - 1.9, 0.82, 0.6, 0.1, 0, 6.3); ctx.fill();
  ctx.restore();   /* 头/发的收束 */

  /* ---------- 9) 朝镜头的这侧手臂：右视图露右手（执戒尺），左视图露左手（抱试卷），另侧被身子挡掉 ---------- */
  var swing = Math.sin(ph + 0.6) * (ch ? 1.4 : 0.8);
  var shX = 2.6, shY = -38.4;
  /* 肩包：圆出来的肩，不能是方角 */
  var shg2 = ctx.createRadialGradient(shX + 1.0, shY - 0.9, 0.5, shX, shY, 3.0);
  shg2.addColorStop(0, '#D2414C'); shg2.addColorStop(0.62, '#A91726'); shg2.addColorStop(1, '#6E0A15');
  ctx.fillStyle = shg2;
  ctx.beginPath(); ctx.ellipse(shX + 0.2, shY + 0.4, 2.35, 2.15, -0.16, 0, 6.3); ctx.fill();

  /* 一条手臂：肩→肘→腕用一条平滑外轮廓画，肘在后、手在前；不是两个方块拼起来 */
  function armShape(sx, sy, ex, ey, wx, wy, ws, we, ww){
    var d1x = ex - sx, d1y = ey - sy, L1 = Math.hypot(d1x, d1y) || 1;
    var d2x = wx - ex, d2y = wy - ey, L2 = Math.hypot(d2x, d2y) || 1;
    var n1x = -d1y / L1, n1y = d1x / L1;       /* 指向背后：肘的凸侧 */
    var n2x = -d2y / L2, n2y = d2x / L2;
    ctx.beginPath();
    ctx.moveTo(sx + n1x * ws, sy + n1y * ws);
    ctx.quadraticCurveTo(ex + n1x * we, ey + n1y * we, wx + n2x * ww, wy + n2y * ww);
    ctx.lineTo(wx - n2x * ww, wy - n2y * ww);           /* 腕端（会被手盖住） */
    ctx.quadraticCurveTo(ex - n1x * we, ey - n1y * we, sx - n1x * ws, sy - n1y * ws);
    ctx.closePath();
    var ag = ctx.createLinearGradient(sx + n1x * ws, sy, sx - n1x * ws, sy);
    ag.addColorStop(0, '#5E0A15'); ag.addColorStop(0.55, '#7A1120'); ag.addColorStop(1, '#8C1826');
    ctx.fillStyle = ag; ctx.fill();
    /* 只在外缘描一道细线，内缘贴身子不描，才不像剪下来的贴片 */
    ctx.strokeStyle = 'rgba(26,0,5,.40)'; ctx.lineWidth = 0.45;
    ctx.beginPath();
    ctx.moveTo(sx + n1x * ws, sy + n1y * ws);
    ctx.quadraticCurveTo(ex + n1x * we, ey + n1y * we, wx + n2x * ww, wy + n2y * ww);
    ctx.stroke();
    return { n1x: n1x, n1y: n1y, n2x: n2x, n2y: n2y };
  }

  if(dir > 0){
    /* ===== 右视图：她的右手执戒尺 ===== */
    var e2x = 1.5 + swing * 0.18, e2y = -30.8;
    var h2x = 5.0 + swing * 0.45, h2y = -24.2 + Math.abs(swing) * 0.15;
    armShape(shX + 0.2, shY + 0.6, e2x, e2y, h2x, h2y, 2.3, 1.55, 1.15);
    /* 袖口的收口 */
    ctx.fillStyle = 'rgba(22,2,7,.40)';
    poly(ctx, [[h2x - 1.2, h2y - 1.8], [h2x + 0.6, h2y - 1.6], [h2x + 0.5, h2y - 0.5], [h2x - 1.2, h2y - 0.7]]); ctx.fill();
    /* 戒尺：从拳里穿出，尺尾露在手后 */
    var ang2 = 1.22 + swing * 0.05;
    ctx.save();
    ctx.translate(h2x, h2y); ctx.rotate(ang2);
    var rg2 = ctx.createLinearGradient(0, -1.0, 0, 1.0);
    rg2.addColorStop(0, '#9C723E'); rg2.addColorStop(0.5, '#6E4A27'); rg2.addColorStop(1, '#2C1B0B');
    ctx.fillStyle = rg2;
    poly(ctx, [[-3.6, -0.9], [12.8, -0.75], [13.1, 0.8], [-3.6, 1.0]]); ctx.fill();
    ctx.fillStyle = '#E4C079';
    poly(ctx, [[-3.4, -1.1], [-1.6, -1.0], [-1.6, 1.1], [-3.4, 1.2]]); ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,6,.40)'; ctx.lineWidth = 0.3;
    ctx.beginPath(); ctx.moveTo(2.0, -0.2); ctx.lineTo(12.2, -0.1); ctx.stroke();
    ctx.fillStyle = 'rgba(96,10,8,.66)';
    poly(ctx, [[7.4, 0.15], [10.4, 0.25], [10.2, 0.8], [7.2, 0.7]]); ctx.fill();
    ctx.restore();
    gripHand(ctx, h2x, h2y, ang2, '#A09B91', '#6C6860', 0.78);
  } else {
    /* ===== 左视图：她的左手把一叠试卷夹在肋下，右手在远侧看不见 ===== */
    var pSw = Math.sin(ph * 0.8) * 0.55;
    var e3x = 2.2 + swing * 0.16, e3y = -31.2;
    var h3x = 6.2 + swing * 0.30, h3y = -24.2 + Math.abs(swing) * 0.15;
    /* 上臂先画，再试卷压上去，最后小臂和手 */
    armShape(shX + 0.2, shY + 0.6, e3x, e3y, e3x + 0.4, e3y - 1.2, 2.3, 1.6, 1.5);
    for(var psi = 0; psi < 5; psi++){
      var pv = (psi - 2) * 0.76;
      var pkx = 6.6 + pv * 0.36 + pSw * 0.26, pky = -27.2 - pv * 0.30;
      ctx.fillStyle = psi % 2 ? 'rgba(232,228,216,.96)' : 'rgba(200,194,180,.96)';
      poly(ctx, [
        [pkx - 0.2, pky + 0.4],
        [pkx + 5.6, pky + 1.2],
        [pkx + 5.2, pky + 9.2],
        [pkx - 0.8, pky + 8.4]
      ]); ctx.fill();
      ctx.strokeStyle = 'rgba(92,86,78,.28)'; ctx.lineWidth = 0.28; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(186,30,32,.66)'; ctx.lineWidth = 0.38;
    ctx.beginPath(); ctx.moveTo(7.4, -25.4); ctx.lineTo(11.2, -25.0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7.3, -23.8); ctx.lineTo(11.1, -23.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(196,26,28,.8)'; ctx.lineWidth = 0.55;
    ctx.beginPath(); ctx.moveTo(7.7, -22.7); ctx.lineTo(10.1, -20.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10.1, -22.7); ctx.lineTo(7.7, -20.6); ctx.stroke();
    /* 纸上先落一道臂影，小臂再压下来，手捏住纸垛上缘 */
    ctx.fillStyle = 'rgba(40,20,18,.12)';
    ctx.beginPath(); ctx.ellipse(6.4, -25.0, 2.2, 1.9, 0.42, 0, 6.3); ctx.fill();
    armShape(e3x, e3y - 0.4, e3x + 1.0, e3y + 2.2, h3x, h3y, 1.6, 1.45, 1.15);
    gripHand(ctx, h3x, h3y, 0.52, '#A09B91', '#6C6860', 0.74);
  }

  /* 侧面的长发：后脑以下全是发缕，一整把垂到腰，走动时各飘各的 */
  var sAmp = 0.9 + (sp || 0) * 2.6;
  for(var si = 0; si < 24; si++){
    var su = si / 23;
    var sj = (hash2(si * 5 + 2, 3) - 0.5);
    var sax = -1.2 - su * 5.6 + drag * 0.18 + sj * 0.35;
    var say = -57.4 + su * 6.2 + sj * 0.75;
    var slen = 33 - su * 4.0 + sj * 11.0 + (si % 4 === 0 ? 5.0 : 0);
    var sdx = -0.09 - su * 0.10 + drag * 0.05;
    var swd = 2.05 + (1 - su) * 0.45 + sj * 0.25;
    var sph = si * 0.77 + 0.3 + sj;
    var samp = sAmp * (0.4 + su * 0.7) * (0.85 + 0.25 * sj);
    var scol = (si % 5 === 0) ? '#1A2434' : ((si % 5 === 1) ? '#0C1119' : ((si % 5 === 2) ? '#151D2A' : ((si % 5 === 3) ? '#05070B' : '#020305')));
    hairLock(ctx, sax, say, sdx, 1, slen, swd, sph, samp, t, scol, (si % 2 === 0) ? 'rgba(126,158,190,.17)' : null);
  }
  /* 里层补缝，别让背后透出来 */
  for(var sbi = 0; sbi < 8; sbi++){
    var sbu = sbi / 7;
    hairLock(ctx, -0.6 - sbu * 4.8, -56.6 + sbu * 6.0, -0.10, 1, 27 - sbu * 2.5, 2.1,
             sbi * 1.6, sAmp * 0.45, t, '#04060A', null);
  }
  for(var sf = 0; sf < 2; sf++){
    hairLock(ctx, -6.6 - sf * 1.4 + drag * 0.2, -48 + sf * 3.0,
             -0.08 - sf * 0.04, 1, 11 + sf * 2, 0.75,
             sf * 2.1, sAmp * 0.5, t, 'rgba(20,28,40,.38)', null);
  }
  /* 额前垂一缕，遮住眼角就好，别糊住整张脸 */
  hairLock(ctx, 1.9, -56.6, 0.05, 1, 13, 1.1, 2.4, sAmp * 0.6, t, '#06080C', 'rgba(120,150,180,.16)');
  hairLock(ctx, 3.0, -55.2, 0.08, 1, 9, 0.9, 4.1, sAmp * 0.5, t, '#04060A', null);

  ctx.restore();
}

function drawPatrolGhost(ctx, g){
  var fl = Math.sin(g.bob) * 2.7;
  var hot = g.alert > 0;
  var glit = !hot && (g.litT || 0) > 0;   /* v181：被手电照着——整体提亮、偏暖白，一眼看出"它被光照到了" */
  var a = hot ? 1.0 : (glit ? 0.78 : 0.58);   /* v183：3渲2 帧自己还烘了竖直 alpha，这里整体略提一点 */
  var tint = hot ? '255,128,104' : (glit ? '255,240,206' : '200,224,246');

  /* 速度做平滑，用来拖身后的残影；幽灵飘得太"实"就不像幽灵了 */
  var mvx = (g._lx == null) ? 0 : (g.x - g._lx), mvy = (g._ly == null) ? 0 : (g.y - g._ly);
  g._vx = (g._vx == null ? 0 : g._vx) * 0.70 + mvx * 0.30;
  g._vy = (g._vy == null ? 0 : g._vy) * 0.70 + mvy * 0.30;
  g._lx = g.x; g._ly = g.y;

  /* 地上的淡影：不是活人踩出来的那种实影 */
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = 'rgba(120,158,192,' + (hot ? 0.10 : 0.16) + ')';
  ctx.beginPath(); ctx.ellipse(g.x, g.y + 8, 11, 3.8, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  if(ROBE3D.ok){
    /* v183：3渲2 兜帽袍（三套配色帧 + 竖直 alpha 渐隐烘在图里），残影、体内冷光、眼窝光晕照旧 */
    drawPatrolGhost3D(ctx, g, {hot:hot, glit:glit, a:a, fl:fl});
    ctx.save();
    ctx.translate(g.x, g.y + fl);
    drawGhostMarks(ctx, g, hot);
    ctx.restore();
    return;
  }

  /* 袍子轮廓：兜帽 + 塌肩 + 一缕一缕散开的下摆（没有脚）
     v203 精修（幽灵回退 2D）：七缕长牙下摆 + 袍身明暗面 + 密排布纹 + 腰胯褶 + 兜帽分层（帽壳/帽里/帽檐光/帽顶缝） */
  function robePath(){
    ctx.beginPath();
    ctx.moveTo(-5.8, -28.2);
    /* 兜帽顶 */
    ctx.quadraticCurveTo(-7.4, -36.8, 0, -38.6);
    ctx.quadraticCurveTo(7.4, -36.8, 5.8, -28.2);
    /* 肩：斜下去，不是直角 */
    ctx.quadraticCurveTo(10.4, -26.2, 11.6, -18.2);
    /* 右侧摆，往下撕成七缕须（长短交错，像被风扯开） */
    ctx.quadraticCurveTo(13.2, -7.0, 10.8, 2.4);
    var hem = [[8.6, 6.6], [7.2, 10.8], [4.9, 6.0], [2.6, 12.8], [0.4, 6.6], [-2.0, 12.4], [-4.6, 5.8], [-7.2, 11.0], [-8.8, 6.2], [-10.8, 2.4]];
    for(var hm = 0; hm < hem.length; hm++){
      var hpx = hem[hm][0], hpy = hem[hm][1];
      var midx = (ctx._hx + hpx) / 2;
      ctx.quadraticCurveTo(midx, Math.min(ctx._hy, hpy) - 3.0, hpx, hpy);
      ctx._hx = hpx; ctx._hy = hpy;
    }
    ctx.quadraticCurveTo(-13.2, -7.0, -11.6, -18.2);
    ctx.quadraticCurveTo(-10.4, -26.2, -5.8, -28.2);
    ctx.closePath();
  }
  function robe(bx, by, s, al){
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(s, s);
    var grd = ctx.createLinearGradient(0, -38.6, 0, 12.8);
    grd.addColorStop(0, 'rgba(' + tint + ',' + (al * 1.00).toFixed(3) + ')');
    grd.addColorStop(0.42, 'rgba(' + tint + ',' + (al * 0.88).toFixed(3) + ')');
    grd.addColorStop(0.70, 'rgba(' + tint + ',' + (al * 0.62).toFixed(3) + ')');
    grd.addColorStop(0.88, 'rgba(' + tint + ',' + (al * 0.34).toFixed(3) + ')');
    grd.addColorStop(1, 'rgba(' + tint + ',' + (al * 0.08).toFixed(3) + ')');
    ctx.fillStyle = grd;
    ctx._hx = 10.8; ctx._hy = 2.4;
    robePath();
    ctx.fill();

    /* 袍身的两个明暗面：左半背光压暗、右肩扛一道冷光（布才有体积） */
    ctx.save();
    var dg2 = ctx.createLinearGradient(-12, 0, 12, 0);
    dg2.addColorStop(0, 'rgba(4,8,14,' + (al * 0.30).toFixed(3) + ')');
    dg2.addColorStop(0.46, 'rgba(4,8,14,0)');
    dg2.addColorStop(0.72, 'rgba(255,255,255,' + (al * 0.10).toFixed(3) + ')');
    dg2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = dg2;
    robePath(); ctx.fill();
    ctx.restore();

    /* 袍内细节一律裁在袍形里：密排布纹 + 腰胯两道横褶 */
    ctx.save();
    robePath(); ctx.clip();
    for(var pf = 0; pf < 13; pf++){
      var u = (pf - 6) / 6.2;
      var xt = u * 5.2, xb = u * 10.6 + Math.sin(g.bob * 0.9 + pf * 0.7) * 1.3;
      ctx.strokeStyle = (pf % 2) ? 'rgba(255,255,255,' + (al * 0.09).toFixed(3) + ')'
                                : 'rgba(6,12,20,' + (al * 0.26).toFixed(3) + ')';
      ctx.lineWidth = 0.62;
      ctx.beginPath(); ctx.moveTo(xt, -27);
      ctx.quadraticCurveTo(xt * 1.40 + Math.sin(g.bob * 0.9 + pf) * 0.8, -10, xb, 9); ctx.stroke();
    }
    /* 布褶：一道受光、一道背光，跟着浮动轻摆 */
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(255,255,255,' + (al * 0.15).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(-7.8, -13.2); ctx.quadraticCurveTo(0, -10.2 + Math.sin(g.bob) * 0.4, 8.0, -13.0); ctx.stroke();
    ctx.strokeStyle = 'rgba(4,8,14,' + (al * 0.32).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(-8.4, -11.2); ctx.quadraticCurveTo(0, -8.2 + Math.sin(g.bob) * 0.4, 8.6, -11.0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (al * 0.11).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(-8.8, -4.8); ctx.quadraticCurveTo(0, -1.8 + Math.sin(g.bob + 0.6) * 0.5, 9.0, -4.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(4,8,14,' + (al * 0.26).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(-9.2, -2.8); ctx.quadraticCurveTo(0, 0.2 + Math.sin(g.bob + 0.6) * 0.5, 9.4, -2.6); ctx.stroke();
    ctx.restore();

    /* 腰上那道折痕 + 摆下飘着的几片布屑（它在飘，所以下摆不齐） */
    ctx.strokeStyle = 'rgba(' + tint + ',' + (al * 0.42).toFixed(3) + ')';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(-5.4, -19.6); ctx.quadraticCurveTo(0, -17.4, 5.4, -19.6); ctx.stroke();
    for(var tf = 0; tf < 6; tf++){
      var tw = (tf - 2.5) * 3.6, tph = g.bob * 0.9 + tf * 1.3;
      ctx.fillStyle = 'rgba(' + tint + ',' + (al * (0.34 - tf * 0.03)).toFixed(3) + ')';
      poly(ctx, [[tw - 1.5, 9.4 + Math.sin(tph) * 1.6], [tw + 1.5, 10.8 + Math.sin(tph + 1) * 1.6],
                 [tw + 0.3, 15.8 + Math.sin(tph) * 2.4]]);
      ctx.fill();
    }

    /* 领口：袍子领子敞着，锁骨那块是黑的 + 一圈领缘冷光 */
    ctx.fillStyle = 'rgba(6,10,16,' + (al * 0.62).toFixed(3) + ')';
    poly(ctx, [[-3.2, -27.6], [0, -23.6], [3.2, -27.6], [0, -28.9]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(' + tint + ',' + (al * 0.52).toFixed(3) + ')';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-3.2, -27.6); ctx.lineTo(0, -23.6); ctx.lineTo(3.2, -27.6); ctx.stroke();

    /* 兜帽外壳：从两侧帽檐往上包的厚帽沿（中空，露出帽里） */
    var hoodG = ctx.createLinearGradient(0, -39.4, 0, -27.6);
    hoodG.addColorStop(0, 'rgba(' + tint + ',' + (al * 0.98).toFixed(3) + ')');
    hoodG.addColorStop(0.55, 'rgba(' + tint + ',' + (al * 0.84).toFixed(3) + ')');
    hoodG.addColorStop(1, 'rgba(' + tint + ',' + (al * 0.52).toFixed(3) + ')');
    ctx.fillStyle = hoodG;
    ctx.beginPath();
    ctx.moveTo(-6.8, -28.4);
    ctx.quadraticCurveTo(-7.8, -37.6, 0, -39.4);
    ctx.quadraticCurveTo(7.8, -37.6, 6.8, -28.4);
    ctx.quadraticCurveTo(6.4, -31.6, 4.7, -33.2);
    ctx.quadraticCurveTo(2.4, -35.8, 0, -35.9);
    ctx.quadraticCurveTo(-2.4, -35.8, -4.7, -33.2);
    ctx.quadraticCurveTo(-6.4, -31.6, -6.8, -28.4);
    ctx.closePath();
    ctx.fill();
    /* 帽里：深洞（上暗下透一点冷光），脸就埋在里头 */
    var holeG = ctx.createLinearGradient(0, -36.2, 0, -27.4);
    holeG.addColorStop(0, 'rgba(3,6,10,' + (al * 0.96).toFixed(3) + ')');
    holeG.addColorStop(0.68, 'rgba(7,12,19,' + (al * 0.90).toFixed(3) + ')');
    holeG.addColorStop(1, 'rgba(16,26,38,' + (al * 0.42).toFixed(3) + ')');
    ctx.fillStyle = holeG;
    ctx.beginPath();
    ctx.moveTo(-4.9, -30.1);
    ctx.quadraticCurveTo(0, -25.7, 4.9, -30.1);
    ctx.quadraticCurveTo(4.4, -33.6, 0, -35.5);
    ctx.quadraticCurveTo(-4.4, -33.6, -4.9, -30.1);
    ctx.closePath();
    ctx.fill();
    /* 帽檐冷光 + 帽顶两道折缝 + 帽壳侧棱 */
    ctx.strokeStyle = 'rgba(' + tint + ',' + (al * 0.68).toFixed(3) + ')';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(-6.4, -28.6); ctx.quadraticCurveTo(-7.6, -37.4, 0, -39.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(' + tint + ',' + (al * 0.38).toFixed(3) + ')';
    ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(-1.4, -39.0); ctx.quadraticCurveTo(-3.6, -35.4, -3.6, -31.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1.6, -38.8); ctx.quadraticCurveTo(3.8, -35.2, 3.8, -31.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.0, -32.2); ctx.quadraticCurveTo(-5.4, -35.6, -3.2, -37.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6.0, -32.2); ctx.quadraticCurveTo(5.4, -35.6, 3.2, -37.6); ctx.stroke();
    /* 帽檐下沿的投影：帽子压下来，脸上半部是暗的 */
    ctx.fillStyle = 'rgba(2,4,8,' + (al * 0.55).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(-5.1, -30.0); ctx.quadraticCurveTo(0, -26.3, 5.1, -30.0);
    ctx.quadraticCurveTo(0, -28.1, -5.1, -30.0); ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(g.x, g.y + fl);

  /* 残影：沿速度方向拖两层，越远越淡 */
  var tv = Math.hypot(g._vx, g._vy);
  if(tv > 0.35){
    var ux2 = g._vx / tv, uy2 = g._vy / tv;
    robe(-ux2 * 5.4, -uy2 * 3.2, 1.0, a * 0.16);
    robe(-ux2 * 10.2, -uy2 * 6.0, 0.97, a * 0.08);
  }

  /* 本体 */
  robe(0, 0, 1.0, a);

  /* 袍子里透出来的冷光：它自己是发光体，不是被照亮的 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var inner = ctx.createRadialGradient(0, -19, 1, 0, -19, 13);
  inner.addColorStop(0, 'rgba(' + tint + ',' + (a * 0.30).toFixed(3) + ')');
  inner.addColorStop(0.55, 'rgba(' + tint + ',' + (a * 0.10).toFixed(3) + ')');
  inner.addColorStop(1, 'rgba(' + tint + ',0)');
  ctx.fillStyle = inner;
  ctx.beginPath(); ctx.ellipse(0, -19, 13, 15, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  /* 两只垂着的手：细长、三根指，随浮动摆 */
  for(var aa = 0; aa < 2; aa++){
    var sg = aa ? 1 : -1;
    var swy = Math.sin(g.bob * 1.1 + aa * 1.7) * 1.5;
    ctx.strokeStyle = 'rgba(' + tint + ',' + (a * 0.70).toFixed(3) + ')';
    ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sg * 7.0, -23.4);
    ctx.quadraticCurveTo(sg * 9.8, -17.0 + swy, sg * 9.0, -8.0 + swy * 1.6);
    ctx.stroke();
    /* 指骨 */
    for(var fg = 0; fg < 3; fg++){
      var fAng = (fg - 1) * 0.42;
      ctx.beginPath();
      ctx.moveTo(sg * 9.0, -8.0 + swy * 1.6);
      ctx.lineTo(sg * 9.0 + Math.sin(fAng) * 3.6, -8.0 + swy * 1.6 + Math.cos(fAng) * 3.8);
      ctx.stroke();
    }
    /* 袖子是半透的，盖住手臂上半段 */
    ctx.fillStyle = 'rgba(' + tint + ',' + (a * 0.34).toFixed(3) + ')';
    poly(ctx, [[sg * 4.6, -24.0], [sg * 7.4, -24.6], [sg * 8.8, -16.4 + swy], [sg * 6.0, -15.4 + swy]]);
    ctx.fill();
  }

  /* 眼窝：两个空洞，深处有一点冷光；警戒时转红 */
  var ex = hot ? '255,96,78' : '150,214,238';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  /* 先挖两个眼窝的黑洞：眼睛是"穿过去"的，不是贴上去的 */
  ctx.fillStyle = 'rgba(3,5,9,' + (a * 0.95).toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(-1.95, -31.0, 1.65, 1.85, -0.16, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1.95, -31.0, 1.65, 1.85, 0.16, 0, 6.3); ctx.fill();
  /* 洞里那点冷光：窄长的，不是圆眼珠 */
  ctx.fillStyle = 'rgba(' + ex + ',' + (a * 0.92).toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(-1.95, -30.7, 0.86, 1.28, -0.16, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1.95, -30.7, 0.86, 1.28, 0.16, 0, 6.3); ctx.fill();
  var eg = ctx.createRadialGradient(0, -31.0, 1, 0, -31.0, 8.4);
  eg.addColorStop(0, 'rgba(' + ex + ',' + (a * 0.30).toFixed(3) + ')');
  eg.addColorStop(0.55, 'rgba(' + ex + ',' + (a * 0.10).toFixed(3) + ')');
  eg.addColorStop(1, 'rgba(' + ex + ',0)');
  ctx.fillStyle = eg;
  ctx.beginPath(); ctx.ellipse(0, -31.0, 8.4, 6.0, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  /* 轮廓光：给袍子描一道极淡的亮边，把形体从背景里拎出来 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(' + tint + ',' + (a * 0.26).toFixed(3) + ')';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-5.4, -26.4);
  ctx.quadraticCurveTo(-6.9, -34.2, 0, -35.8);
  ctx.quadraticCurveTo(6.9, -34.2, 5.4, -26.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10.6, -16.8);
  ctx.quadraticCurveTo(11.8, -6.2, 9.8, 1.2);
  ctx.moveTo(-10.6, -16.8);
  ctx.quadraticCurveTo(-11.8, -6.2, -9.8, 1.2);
  ctx.stroke();
  ctx.restore();

  drawGhostMarks(ctx, g, hot);
  ctx.restore();
}

/* 头顶状态标记（2D / 3D 两条路共用，调用前 ctx 已 translate 到幽灵身上） */
function drawGhostMarks(ctx, g, hot){
  if(hot){
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,110,88,.95)';
    ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('!', 0, -41);
    ctx.restore();
  }else if(g.lookT > 0){
    ctx.fillStyle = 'rgba(198,220,238,.8)';
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('?', 0, -40);
  }else if(g.warm > 0){
    ctx.fillStyle = 'rgba(255,178,132,.55)';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('…', 0, -39);
  }
}

/* v183：巡逻幽灵的 3渲2 帧（escape3d/robe3d.py → export_robe.py → assets/robe3d.png + 下面 meta）。
   只有正面一套：drift 6 帧 × 三套配色（cool 常态 / warm 被手电照到 / hot 起疑报警）。
   帧里的下摆须 / 兜帽 / 手会跟着 g.bob 摆；整身竖直 alpha 已经烘进图里。 */
var ROBE3D = { S:4, ok:false, img:null, anims:null };
ROBE3D.meta = {"S":4.0,"W":1024,"pals":["cool","warm","hot"],"anims":{"drift":[[[390,0,127,201,-64,-192],[518,0,128,201,-64,-192],[0,0,129,202,-65,-192],[129,405,130,198,-66,-191],[257,203,129,200,-66,-192],[387,203,128,200,-65,-192]],[[647,0,127,201,-64,-192],[775,0,128,201,-64,-192],[130,0,129,202,-65,-192],[260,405,130,198,-66,-191],[516,203,129,200,-66,-192],[646,203,128,200,-65,-192]],[[0,203,127,201,-64,-192],[128,203,128,201,-64,-192],[260,0,129,202,-65,-192],[391,405,130,198,-66,-191],[775,203,129,200,-66,-192],[0,405,128,200,-65,-192]]]},"H":605};
/* v203：巡逻幽灵不做 3渲2 立体模型了 —— 关掉 3D 帧加载，回退到下面 drawPatrolGhost 的 2D 程序化长袍
   （矢量每帧重绘、跟着 dpr 缩放，本身就是高清的；本版把袍子再精修了一层：帽里/布纹/下摆/袖口） */
ROBE3D.ok = false;

function drawRobeSprite(ctx, fr, S, dx, dy, sc, al){
  ctx.save();
  ctx.globalAlpha = al;
  ctx.translate(dx, dy);
  ctx.scale(sc, sc);
  ctx.translate(0, 10.2);          /* 3D 帧的最低点（须尖）对到 2D 的 y=+10.2 */
  ctx.drawImage(ROBE3D.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  ctx.restore();
}

function drawPatrolGhost3D(ctx, g, o){
  var S = ROBE3D.S, A = ROBE3D.anims;
  var pi = o.hot ? 2 : (o.glit ? 1 : 0);
  var frs = A && A.drift && A.drift[pi];
  if(!frs || !frs.length) return;
  var i = Math.floor(((((g.bob / 6.2832) % 1) + 1) % 1) * frs.length);
  if(i >= frs.length) i = frs.length - 1;
  var fr = frs[i], a = o.a;
  var tint = o.hot ? '255,128,104' : (o.glit ? '255,240,206' : '200,224,246');
  ctx.save();
  ctx.translate(g.x, g.y + o.fl);

  /* 残影：沿速度方向拖两层，越远越淡 */
  var tv = Math.hypot(g._vx, g._vy);
  if(tv > 0.35){
    var ux = g._vx / tv, uy = g._vy / tv;
    drawRobeSprite(ctx, fr, S, -ux * 5.4, -uy * 3.2, 1.0, a * 0.16);
    drawRobeSprite(ctx, fr, S, -ux * 10.2, -uy * 6.0, 0.97, a * 0.08);
  }
  drawRobeSprite(ctx, fr, S, 0, 0, 1.0, a);

  /* 袍子里透出来的冷光：它自己是发光体，不是被照亮的 */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var inner = ctx.createRadialGradient(0, -19, 1, 0, -19, 13);
  inner.addColorStop(0, 'rgba(' + tint + ',' + (a * 0.30).toFixed(3) + ')');
  inner.addColorStop(0.55, 'rgba(' + tint + ',' + (a * 0.10).toFixed(3) + ')');
  inner.addColorStop(1, 'rgba(' + tint + ',0)');
  ctx.fillStyle = inner;
  ctx.beginPath(); ctx.ellipse(0, -19, 13, 15, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  /* 眼窝的光晕（眼睛本体在图里）：警戒时转红 */
  var ex = o.hot ? '255,96,78' : '150,214,238';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var eg = ctx.createRadialGradient(0, -31.0, 1, 0, -31.0, 8.4);
  eg.addColorStop(0, 'rgba(' + ex + ',' + (a * 0.30).toFixed(3) + ')');
  eg.addColorStop(0.55, 'rgba(' + ex + ',' + (a * 0.10).toFixed(3) + ')');
  eg.addColorStop(1, 'rgba(' + ex + ',0)');
  ctx.fillStyle = eg;
  ctx.beginPath(); ctx.ellipse(0, -31.0, 8.4, 6.0, 0, 0, 6.3); ctx.fill();
  ctx.restore();

  ctx.restore();
}

/* v201：女鬼的 3渲2 帧 —— 改用 CC0 外部模型（Grab3D Character Mixer 拼的红裙黑长发女，escape3d/cc0/ghost_mixer.glb）
   → escape3d/export_cc0_ghost.py → out/ghost3d_cc0_atlas_q.png → assets/ghost3d.png + 下面的 meta。
   改造：惨白暖脸、刘海遮眼露红眼、裂口女大裂口贴片+长舌、披腰长发、红裙白领+裙摆血渍、试卷（右手画左）/戒尺（左手画右）。
   只出正面 yaw0 / 侧面 yaw90 两套：悬停 float 4 帧、滑行 glide 8 帧，向左走用镜像。图没就绪时走 2D 老画法。 */
var GHOST3D = { S:6, ok:false, img:null, anims:null };
GHOST3D.meta = {"S":6.0,"yaws":[0,90],"anims":{"float":[[[85,413,230,407,-140,-405],[247,0,224,410,-139,-406],[472,0,219,409,-140,-400],[316,413,225,407,-141,-399]],[[892,0,83,408,-38,-405],[0,413,84,408,-39,-406],[692,0,84,409,-38,-399],[542,413,84,407,-37,-397]]],"glide":[[[454,1229,232,402,-135,-399],[213,1229,240,404,-137,-398],[627,413,239,406,-143,-394],[453,822,236,405,-151,-395],[690,822,232,405,-154,-402],[0,822,227,406,-152,-401],[228,822,224,406,-146,-395],[687,1229,221,401,-137,-394]],[[909,1229,108,400,-54,-400],[111,1635,115,397,-61,-399],[0,1635,110,400,-56,-396],[0,1229,111,405,-57,-399],[124,0,122,411,-68,-407],[0,0,123,412,-69,-407],[777,0,114,409,-60,-399],[112,1229,100,405,-46,-396]]]},"W":1024,"H":2035};
(function(){
  var im = new Image();
  im.onload = function(){ GHOST3D.img = im; GHOST3D.anims = GHOST3D.meta.anims; GHOST3D.S = GHOST3D.meta.S; GHOST3D.ok = true; };
  im.src = 'assets/ghost3d.png?v=217';
})();

/* v201：处决特写用的模型动画帧 —— 同一套 CC0 女鬼（export_cc0_ghost.py → out/ghost3d_exec_cc0_atlas_q.png）→
   assets/ghost3d_exec.png + 下面的 meta。只出正面 yaw0：lunge 8（扑近举尺）/ swing 16（一抽一收的循环，
   第 8 帧落尺最低点 戒尺横扫过裙前，和闪白/抽打声对齐）/ loom 4（打完后举尺喘气）。S=9 单独大图集（v217 高清），够近景放大。 */
var GHOST3D_EXEC = { S:9, ok:false, img:null, anims:null };
GHOST3D_EXEC.meta = {"S":9.0,"yaws":[0],"anims":{"lunge":[[[1481,1468,397,635,-223,-625.5],[661,2166,398,628,-232,-622.5],[0,2800,377,620,-242,-619.5],[739,2800,353,618,-245,-619.5],[1390,2166,343,623,-239,-621.5],[331,2166,329,632,-226,-628.5],[766,1468,380,664,-221,-660.5],[0,1468,407,697,-220,-696.5]]],"swing":[[[424,0,337,737,-226,-728.5],[762,0,342,734,-231,-726.5],[1105,0,349,731,-237,-723.5],[1455,0,356,729,-241,-720.5],[871,746,359,717,-241,-708.5],[408,1468,357,694,-241,-687.5],[378,2800,360,619,-246,-620.5],[0,3421,397,591,-259,-604.5],[1248,3421,430,564,-265,-585.5],[826,3421,421,569,-257,-586.5],[398,3421,427,581,-246,-593.5],[1479,2800,422,602,-236,-608.5],[1093,2800,385,612,-230,-614.5],[1060,2166,329,628,-222,-624.5],[0,2166,330,633,-221,-626.5],[1147,1468,333,659,-223,-650.5]]],"loom":[[[0,746,434,721,-225,-707.5],[1231,746,449,699,-244,-688.5],[435,746,435,720,-235,-705.5],[0,0,423,745,-221,-723.5]]]},"W":2048,"H":4012};
(function(){
  var im = new Image();
  im.onload = function(){ GHOST3D_EXEC.img = im; GHOST3D_EXEC.anims = GHOST3D_EXEC.meta.anims; GHOST3D_EXEC.S = GHOST3D_EXEC.meta.S; GHOST3D_EXEC.ok = true; };
  im.src = 'assets/ghost3d_exec.png?v=217';
})();

/* v216：教导主任的 3渲2 帧 —— escape3d/dean3d.py（自建低模：胖男老师/眼镜/深渊巨口/秃顶地方支援中央/红袖章/大圆规）
   → export_dean.py → out/dean3d_atlas_q.png → assets/dean3d.png + 下面的 meta。
   常规图集：stand 4 / walk 8 / stab 8 × yaw[0,90]，向左走用镜像；图没就绪时 drawDean 走 2D 剪影兜底。 */
var DEAN3D = { S:6, ok:false, img:null, anims:null };
DEAN3D.meta = {"S":6.0,"yaws":[0,90],"anims":[{"name":"stand","n":4,"frames":[[[887,1244,301,376,-112,-364],[1482,1244,303,375,-114,-363],[1189,1244,292,376,-112,-364],[1247,860,290,377,-110,-365]],[[359,860,162,381,-51,-366],[198,860,160,382,-50,-367],[1714,449,161,384,-48,-369],[1876,449,162,383,-49,-368]]]},{"name":"walk","n":8,"frames":[[[1538,860,300,377,-109,-368],[0,1622,298,372,-101,-368],[826,1622,294,371,-98,-360],[0,1244,294,377,-104,-360],[295,1244,292,377,-114,-368],[299,1622,289,372,-120,-368],[1121,1622,291,371,-122,-360],[588,1244,298,377,-119,-360]],[[1337,449,187,388,-73,-373],[1525,449,188,386,-83,-372],[1786,1244,215,374,-103,-362],[1782,1622,201,368,-102,-362],[0,860,197,383,-73,-374],[777,860,228,380,-83,-374],[522,860,254,381,-103,-365],[1006,860,240,380,-102,-364]]]},{"name":"stab","n":8,"frames":[[[1059,0,357,420,-125,-410],[1417,0,371,417,-129,-408],[0,449,388,410,-133,-402],[964,449,372,400,-127,-389],[615,1995,364,357,-122,-342],[246,1995,368,360,-125,-344],[1413,1622,368,371,-126,-357],[597,449,366,402,-125,-390]],[[169,0,219,446,-110,-436],[561,0,240,439,-132,-431],[802,0,256,430,-152,-423],[389,0,171,445,-69,-438],[0,1995,245,368,-63,-360],[589,1622,236,372,-62,-362],[389,449,207,408,-63,-397],[0,0,168,448,-63,-437]]]}],"W":2048,"H":2363};
(function(){
  var im = new Image();
  im.onload = function(){ DEAN3D.img = im; DEAN3D.anims = {}; DEAN3D.meta.anims.forEach(function(a){ DEAN3D.anims[a.name] = a.frames; }); DEAN3D.S = DEAN3D.meta.S; DEAN3D.ok = true; };
  im.src = 'assets/dean3d.png?v=217';
})();
/* v216：教导主任处决特写 —— lunge 8（踱近）/ stab 16（举圆规一针一针扎下）/ loom 4（扎完喘气），
   只出正面 yaw0，S=8 单独大图集（v217 高清）（export_dean.py → out/dean3d_exec_atlas_q.png → assets/dean3d_exec.png） */
var DEAN3D_EXEC = { S:8, ok:false, img:null, anims:null };
DEAN3D_EXEC.meta = {"S":8.0,"yaws":[0],"anims":[{"name":"lunge","n":8,"frames":[[[490,2206,390,489,-147,-479],[1364,2206,399,487,-146,-479],[918,2700,416,485,-146,-480],[1335,2700,436,485,-150,-481],[465,2700,452,486,-157,-481],[0,2700,464,487,-165,-481],[984,1671,471,523,-169,-515],[1457,561,464,552,-168,-542]]]},{"name":"stab","n":16,"frames":[[[473,0,475,559,-166,-548],[949,0,480,558,-168,-550],[962,561,494,554,-171,-548],[1008,1118,508,549,-174,-544],[1517,1118,516,545,-176,-541],[0,1118,513,552,-174,-546],[488,1671,495,532,-169,-523],[881,2206,482,488,-164,-475],[1467,3188,483,474,-162,-458],[979,3188,487,477,-163,-459],[490,3188,488,479,-165,-460],[0,3188,489,485,-167,-466],[0,2206,489,493,-167,-476],[1456,1671,489,517,-167,-501],[0,1671,487,534,-166,-520],[0,561,481,556,-166,-543]]]},{"name":"loom","n":4,"frames":[[[0,0,472,560,-164,-551],[482,561,479,556,-162,-549],[514,1118,493,552,-169,-539],[1430,0,487,557,-171,-542]]]}],"W":2048,"H":3673};
(function(){
  var im = new Image();
  im.onload = function(){ DEAN3D_EXEC.img = im; DEAN3D_EXEC.anims = {}; DEAN3D_EXEC.meta.anims.forEach(function(a){ DEAN3D_EXEC.anims[a.name] = a.frames; }); DEAN3D_EXEC.S = DEAN3D_EXEC.meta.S; DEAN3D_EXEC.ok = true; };
  im.src = 'assets/dean3d_exec.png?v=217';
})();

/* ================= v216：教导主任的画法 ================= */
function drawDean3D(ctx, o){
  var A = DEAN3D.anims, S = DEAN3D.S;
  if(!A || !DEAN3D.img) return false;
  var side = !!o.side, frs, i;
  if(o.stabU != null){
    frs = A.stab && A.stab[side ? 1 : 0];
    if(!frs || !frs.length) return false;
    i = Math.floor(clamp(o.stabU, 0, 0.999) * frs.length);
  }else{
    var moving = o.speed > 0.10;
    var an = moving ? 'walk' : 'stand';
    frs = A[an] && A[an][side ? 1 : 0];
    if(!frs || !frs.length) return false;
    if(an === 'stand') i = Math.floor((((o.t / 2.6) + 0.13) % 1) * frs.length);
    else i = Math.floor(clamp(o.walkPh || 0, 0, 0.999) * frs.length);
  }
  if(i < 0) i = 0; else if(i >= frs.length) i = frs.length - 1;
  var fr = frs[i];
  ctx.save();
  ctx.scale(1.04, 1.04);
  if(side && o.sideDir < 0) ctx.scale(-1, 1);
  ctx.drawImage(DEAN3D.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  ctx.restore();
  return true;
}

function drawDean(ctx){
  if(DEAN.floor !== G.floor || G.state === 'winanim') return;
  var chase = DEAN.state === 'chase';
  var dxh = (DEAN._hx == null) ? 0 : (DEAN.x - DEAN._hx);
  var dyh = (DEAN._hy == null) ? 0 : (DEAN.y - DEAN._hy);
  DEAN._hx = DEAN.x; DEAN._hy = DEAN.y;
  DEAN._sdx = (DEAN._sdx || 0) + ((dxh || 0) - (DEAN._sdx || 0)) * 0.12;
  DEAN._sdy = (DEAN._sdy || 0) + ((dyh || 0) - (DEAN._sdy || 0)) * 0.12;
  var sMag = Math.abs(DEAN._sdx) + Math.abs(DEAN._sdy);
  var sideWant = DEAN._sideW || 0;
  if(sMag > 0.10){
    var sRat = Math.abs(DEAN._sdx) / (Math.abs(DEAN._sdy) + 0.001);
    if(sRat > 1.9) sideWant = 1; else if(sRat < 1.25) sideWant = 0;
  }
  DEAN._sideW = sideWant;
  DEAN._side = (DEAN._side || 0) + (sideWant - (DEAN._side || 0)) * 0.09;
  var sideDir = Math.abs(DEAN._sdx) > 0.05 ? (DEAN._sdx >= 0 ? 1 : -1)
    : (Math.cos(DEAN.face) >= 0 ? 1 : -1);
  /* 圆规进度：蓄力 0→0.25（举到最高）、扎下 0.25→0.5（0.5 落针）、收手 0.5→1 */
  var stabU = null;
  if(DEAN.state === 'stabWind') stabU = clamp(DEAN.stabT / 0.55, 0, 1) * 0.25;
  else if(DEAN.state === 'stabHit') stabU = 0.25 + clamp(DEAN.stabT / 0.30, 0, 1) * 0.25;
  else if(DEAN.state === 'stabRec') stabU = 0.5 + clamp(DEAN.stabT / 0.85, 0, 1) * 0.5;
  var speedN = clamp(DEAN.spd / 120, 0, 1);

  ctx.save();
  ctx.translate(DEAN.x, DEAN.y);
  drawShadow(ctx, 0, 7.5, 23, 8.6, (chase || stabU != null) ? 0.58 : 0.46);
  if(DEAN._lastSDir == null) DEAN._lastSDir = sideDir;
  if(DEAN._lastSDir !== sideDir){ DEAN._lastSDir = sideDir; DEAN._turnAt = G.elapsed; }
  var sqFlip = 1;
  if(DEAN._turnAt != null){
    var tu = (G.elapsed - DEAN._turnAt) / 0.26;
    if(tu < 1) sqFlip = 0.16 + 0.84 * Math.sin(Math.max(0.0, tu) * Math.PI / 2);
    else DEAN._turnAt = null;
  }
  var sqSide = 1, sd = DEAN._side;
  if(sd > 0.22 && sd < 0.78) sqSide = 0.46 + 0.54 * (Math.abs(sd - 0.5) / 0.28);
  var sq = Math.min(sqFlip, sqSide);
  if(sq < 0.985){ ctx.save(); ctx.scale(sq, 1); }
  var ok = false;
  if(DEAN3D.ok){
    ok = drawDean3D(ctx, {side: DEAN._side > 0.5, sideDir: sideDir, speed: speedN, walkPh: DEAN.walkPh || 0,
                          stabU: stabU, t: G.elapsed});
  }
  if(!ok){
    /* 图集没就绪的 2D 兜底：敦实西装剪影 + 秃顶脑袋 + 红袖章 + 一把圆规 */
    ctx.save();
    ctx.scale(1.04, 1.04);
    ctx.fillStyle = '#2E2A21';
    ctx.beginPath(); ctx.ellipse(0, -24, 15, 24, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#CBB89A';
    ctx.beginPath(); ctx.ellipse(0, -53, 7.4, 8, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#8E2222';
    ctx.fillRect(-15, -34, 5, 8);
    ctx.strokeStyle = '#9AA6B2'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(12, -16); ctx.lineTo(18, 0); ctx.moveTo(12, -16); ctx.lineTo(6, 0); ctx.stroke();
    ctx.restore();
  }
  if(sq < 0.985) ctx.restore();
  ctx.restore();

  /* 恶臭：一圈黄绿瘴气 + 往上飘的臭气波纹 + 绕着飞的小虫 */
  if(DEAN.stink > 0.02){
    var tt = G.elapsed;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var rg = ctx.createRadialGradient(DEAN.x, DEAN.y - 12, 4, DEAN.x, DEAN.y - 12, 74);
    rg.addColorStop(0, 'rgba(118,150,50,' + (0.30 * DEAN.stink).toFixed(3) + ')');
    rg.addColorStop(0.55, 'rgba(70,104,34,' + (0.16 * DEAN.stink).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(20,30,10,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.ellipse(DEAN.x, DEAN.y - 14, 74, 62, 0, 0, 6.3); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(168,190,92,' + (0.34 * DEAN.stink).toFixed(3) + ')';
    ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for(var si = 0; si < 3; si++){
      var ph = tt * (1.1 + si * 0.23) + si * 2.1;
      var bx0 = DEAN.x + (si - 1) * 11 + Math.sin(ph * 1.7) * 3;
      ctx.beginPath();
      for(var sj = 0; sj <= 7; sj++){
        var fy = DEAN.y - 48 - sj * 5.2 - ((ph % 1) * 8);
        var fx = bx0 + Math.sin(ph + sj * 0.9) * (2.4 + sj * 0.7);
        if(sj === 0) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,22,14,.9)';
    for(var fi = 0; fi < 5; fi++){
      var fa = tt * (2.6 + fi * 0.7) + fi * 1.9;
      var fr2 = 16 + (fi % 3) * 8 + Math.sin(tt * 5.1 + fi) * 5;
      var fx2 = DEAN.x + Math.cos(fa) * fr2, fy2 = DEAN.y - 34 - fi * 5 + Math.sin(fa * 1.6) * 8;
      ctx.fillRect(fx2, fy2, 2.1, 1.5);
    }
    ctx.restore();
  }
}

/* 恶臭沾满屏幕时：四周压一层病恹恹的黄绿，还有臭气云慢慢往上飘 */
function drawStink(ctx){
  var k = DEAN.stink || 0;
  if(k < 0.02 || DEAN.floor !== G.floor) return;
  var w = vw, h = vh, t = G.elapsed;
  ctx.save();
  var g = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.30, w * 0.5, h * 0.55, h * 0.86);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.72, 'rgba(96,120,40,' + (0.06 * k).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(74,98,30,' + (0.24 * k).toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for(var i = 0; i < 5; i++){
    var u = ((t * (0.09 + i * 0.013) + i * 0.23) % 1);
    var px = w * ((i * 0.37 + Math.sin(t * 0.6 + i) * 0.08 + 1) % 1);
    var py = h * (1.05 - u * 1.1);
    var rad = h * (0.10 + 0.05 * Math.sin(t + i));
    var cg = ctx.createRadialGradient(px, py, 2, px, py, rad);
    cg.addColorStop(0, 'rgba(130,160,60,' + (0.075 * k * Math.sin(u * Math.PI)).toFixed(3) + ')');
    cg.addColorStop(1, 'rgba(60,80,30,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(px, py, rad, 0, 6.3); ctx.fill();
  }
  ctx.restore();
}

/* ---------- 处决：教导主任的圆规 ----------
   节奏和女鬼处决一致（drawGhostExec）：T0=1.45 第一针、之后每 0.42 秒一针、4.60 后换成扎完喘气。 */
function drawDeanExecFrame(ctx, k, t){
  var X = DEAN3D_EXEC;
  if(!X || !X.ok || !X.anims || !X.img) return false;
  var A = X.anims, S = X.S;
  var T0 = 1.45, P = 0.42, T_IN = 1.05, LASTS = 4.60;
  var frs, u;
  if(t < T_IN){ frs = A.lunge[0]; u = t / T_IN; }
  else if(t < T0){ frs = A.stab[0]; u = (t - T_IN) / (T0 - T_IN) * 0.5; }
  else if(t < LASTS){ frs = A.stab[0]; var phE = (t - T0) / P; u = 0.5 + (phE - Math.floor(phE)); }
  else { frs = A.loom[0]; var q = (t - LASTS) / 1.25; u = q - Math.floor(q); }
  var n = frs.length, i = Math.floor(u * n);
  if(i < 0) i = 0; else if(i >= n) i = n - 1;
  var fr = frs[i];
  ctx.save();
  ctx.scale(k, k);
  ctx.drawImage(X.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  ctx.restore();
  return true;
}

function drawDeanExec(ctx, x, t){
  var w = vw, h = vh;
  var shk = x.shake * 8;
  var shx = Math.sin(t * 93) * shk, shy = Math.cos(t * 77) * shk;
  ctx.save();
  ctx.translate(shx, shy);

  /* 夜里的教导处：发绿的墙，一盏接触不良的灯管 */
  var bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070B06'); bg.addColorStop(0.45, '#0E150C'); bg.addColorStop(1, '#050805');
  ctx.fillStyle = bg; ctx.fillRect(-40, -40, w + 80, h + 80);
  var fl = 0.55 + 0.35 * Math.sin(t * 17) * Math.sin(t * 3.1);
  ctx.fillStyle = 'rgba(120,150,90,' + (0.05 * fl).toFixed(3) + ')';
  ctx.fillRect(-40, -40, w + 80, h + 80);

  /* 墙上的「教导处」木牌 + 一排名誉奖状 */
  var px0 = w * 0.5, py0 = h * 0.06;
  ctx.fillStyle = '#141008';
  roundRectPath(ctx, px0 - w * 0.115, py0, w * 0.23, h * 0.10, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(190,150,70,.35)'; ctx.lineWidth = 1.6;
  roundRectPath(ctx, px0 - w * 0.115, py0, w * 0.23, h * 0.10, 3); ctx.stroke();
  ctx.fillStyle = 'rgba(214,180,100,.72)';
  ctx.textAlign = 'center';
  ctx.font = '700 ' + Math.round(Math.min(w * 0.036, 21)) + 'px "Noto Serif CJK SC","Songti SC",serif';
  ctx.fillText('教 导 处', px0, py0 + h * 0.074);
  for(var qi = 0; qi < 5; qi++){
    var qx = w * (0.055 + qi * 0.045), qy = h * 0.085;
    ctx.fillStyle = 'rgba(170,60,44,.30)';
    ctx.fillRect(qx, qy, w * 0.024, h * 0.062);
  }

  /* 两侧书柜剪影 */
  ctx.fillStyle = 'rgba(8,10,6,.92)';
  ctx.fillRect(w * 0.02, h * 0.36, w * 0.17, h * 0.54);
  ctx.fillRect(w * 0.81, h * 0.40, w * 0.17, h * 0.50);
  ctx.fillStyle = 'rgba(120,110,70,.14)';
  for(var bi = 0; bi < 4; bi++){
    ctx.fillRect(w * 0.034, h * (0.40 + bi * 0.12), w * 0.142, h * 0.085);
    ctx.fillRect(w * 0.824, h * (0.44 + bi * 0.11), w * 0.142, h * 0.08);
  }

  /* 地板透视 */
  ctx.strokeStyle = 'rgba(130,150,110,.14)'; ctx.lineWidth = 1;
  for(var fi = -6; fi <= 6; fi++){
    ctx.beginPath(); ctx.moveTo(w * 0.5 + fi * w * 0.02, h * 0.42); ctx.lineTo(w * 0.5 + fi * w * 0.30, h); ctx.stroke();
  }
  for(var ri = 1; ri <= 5; ri++){
    var yy = h * 0.42 + (h - h * 0.42) * Math.pow(ri / 5, 1.8);
    ctx.fillStyle = 'rgba(130,150,110,' + (0.04 + ri * 0.012).toFixed(3) + ')';
    ctx.fillRect(-40, yy, w + 80, 1);
  }

  /* 他一步一步踱到镜头前 */
  var ap = clamp((t - 0.1) / 1.1, 0, 1);
  var ez = 1 - Math.pow(1 - ap, 3);
  var k = 2.15 + 4.25 * ez + 0.10 * Math.sin(t * 1.6);
  k *= Math.min(1, h / 640);
  var feetY = h * (1.065 - 0.11 * ez) + Math.sin(t * 2.1) * 2.0;
  var gx0 = w * (0.50 - 0.01 * ez);
  var since = t - (x.next - 0.42);
  var ph = clamp(since / 0.42, 0, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.ellipse(gx0, feetY + 2, 34 * k / 2.6, 8 * k / 2.6, 0, 0, 6.3); ctx.fill();
  ctx.restore();
  /* 身后一团黄绿色瘴气 */
  var halo = ctx.createRadialGradient(gx0, feetY - 27 * k * 0.62, 8, gx0, feetY - 27 * k * 0.62, 0.34 * w);
  halo.addColorStop(0, 'rgba(96,132,40,.44)');
  halo.addColorStop(0.45, 'rgba(56,84,26,.22)');
  halo.addColorStop(1, 'rgba(10,18,6,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);

  ctx.save();
  var lean = x.strikes ? 0.05 * Math.max(0, 1 - ph) : 0;
  var sink = 3 + Math.sin(t * 1.9) * 1.6 + (x.strikes ? 4 * Math.max(0, 1 - ph) : 0);
  ctx.translate(gx0 + Math.sin(t * 1.7) * 4 - shx * 1.5, feetY + sink);
  ctx.rotate(lean * 0.6);
  if(!drawDeanExecFrame(ctx, k, t)){
    /* 图集没就绪的兜底剪影 */
    ctx.save(); ctx.scale(k, k);
    ctx.fillStyle = '#2E2A21'; ctx.beginPath(); ctx.ellipse(0, -24, 15, 24, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#CBB89A'; ctx.beginPath(); ctx.ellipse(0, -53, 7.4, 8, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  /* 每一针的白光（偏黄绿）+ 针尖划过的一道亮线 */
  if(x.flash > 0.02){
    ctx.globalCompositeOperation = 'lighter';
    var fg = ctx.createRadialGradient(w * 0.5, h * 0.52, 10, w * 0.5, h * 0.52, w * 0.9);
    fg.addColorStop(0, 'rgba(232,244,200,' + (0.16 * x.flash) + ')');
    fg.addColorStop(0.5, 'rgba(120,150,40,' + (0.15 * x.flash) + ')');
    fg.addColorStop(1, 'rgba(20,40,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(246,255,224,' + (0.24 * x.flash) + ')';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    var sxx = w * (0.42 + 0.08 * Math.sin(t * 7)), syy = h * (0.30 + 0.05 * Math.cos(t * 5));
    ctx.beginPath(); ctx.moveTo(sxx, syy); ctx.lineTo(sxx + w * 0.16, syy + h * 0.30); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,255,210,' + (0.10 * x.flash) + ')';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sxx - 3, syy - 4); ctx.lineTo(sxx + w * 0.175, syy + h * 0.33); ctx.stroke();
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

  /* 上浮的臭气云与飞虫 */
  for(var gi2 = 0; gi2 < 22; gi2++){
    var gx = (Math.sin(gi2 * 37.7 + t * 1.1) * 0.5 + 0.5) * w;
    var gy = ((gi2 * 61.3 + t * 34) % (h + 60)) + 20;
    ctx.fillStyle = 'rgba(150,176,70,' + (0.035 + 0.025 * Math.sin(t * 2 + gi2)).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(gx, gy, 5 + (gi2 % 4) * 2.5, 0, 6.3); ctx.fill();
  }

  /* 边缘压黑 + 暗角 */
  var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.16, w * 0.5, h * 0.5, h * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,4,2,.94)');
  ctx.fillStyle = vg;
  ctx.fillRect(-40, -40, w + 80, h + 80);

  /* 那句台词 */
  if(x.said || t > 1.0){
    var said = clamp((t - 1.0) / 0.25, 0, 1);
    var jit = x.shake * 6;
    ctx.save();
    ctx.globalAlpha = said * (0.86 + 0.14 * Math.sin(t * 22));
    ctx.textAlign = 'left';
    var fs = Math.round(Math.min(w * 0.086, 36));
    ctx.font = '900 ' + fs + 'px -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif';
    var tx0 = w * 0.045, ty = h * 0.50;
    var l1 = '校服穿成这样，', l2 = '还像个学生吗？！';
    ctx.fillStyle = 'rgba(20,40,8,.7)';
    ctx.fillText(l1, tx0 + 3 + jit * 0.4, ty + 3);
    ctx.fillText(l2, tx0 + 3 + jit * 0.4, ty + fs * 1.16);
    ctx.fillStyle = '#EDF2DC';
    ctx.shadowColor = 'rgba(120,150,40,.7)'; ctx.shadowBlur = 12;
    ctx.fillText(l1, tx0 + (Math.random() - 0.5) * jit, ty);
    ctx.fillText(l2, tx0 + (Math.random() - 0.5) * jit, ty + fs * 1.16);
    ctx.shadowBlur = 0;
    ctx.font = '700 11.5px -apple-system,"PingFang SC",sans-serif';
    ctx.fillStyle = 'rgba(214,224,186,.62)';
    ctx.fillText('——教导主任的嘴裂到耳根，每个字都喷出一股腐臭', tx0, ty + fs * 1.16 + 24);
    ctx.restore();
  }

  if(x.shake > 0.05){
    ctx.fillStyle = 'rgba(70,96,20,' + (0.10 * x.shake) + ')';
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }
  ctx.restore();

  /* 第一人称：办公桌的台面压在下沿 */
  var dkg = ctx.createLinearGradient(0, h * 0.80, 0, h);
  dkg.addColorStop(0, '#4A3A26'); dkg.addColorStop(0.35, '#33261A'); dkg.addColorStop(1, '#17110C');
  ctx.fillStyle = dkg;
  poly(ctx, [[w * 0.012, h * 0.80], [w * 0.988, h * 0.80], [w + 26, h + 30], [-26, h + 30]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(22,15,9,.85)';
  poly(ctx, [[w * 0.012, h * 0.80], [w * 0.988, h * 0.80], [w * 0.99, h * 0.816], [w * 0.01, h * 0.816]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(214,196,150,.22)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(w * 0.012, h * 0.803); ctx.lineTo(w * 0.988, h * 0.803); ctx.stroke();
}

function drawHunter3D(ctx, o){
  var A = GHOST3D.anims, S = GHOST3D.S;
  if(!A || !GHOST3D.img) return false;
  var side = !!o.side;
  var moving = o.speed > 0.14;
  var an = moving ? 'glide' : 'float';
  var frs = A[an] && A[an][side ? 1 : 0];
  if(!frs || !frs.length) return false;
  var t = G.elapsed, i;
  if(an === 'float'){
    i = Math.floor((((t / 2.3) + 0.17) % 1) * frs.length);
  }else{
    /* 滑行：走得越快飘得越快，追人时几乎连成一片冲过来 */
    i = Math.floor((((t * (0.62 + 0.95 * o.speed)) % 1) + 1) % 1 * frs.length);
  }
  if(i < 0) i = 0; else if(i >= frs.length) i = frs.length - 1;
  var fr = frs[i];
  ctx.save();
  ctx.scale(1.05, 1.05);                         /* 和 2D 版同一个 k=1.05，身高对得上 */
  if(side && o.sideDir < 0) ctx.scale(-1, 1);    /* 侧面朝左：镜像 */
  ctx.drawImage(GHOST3D.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  ctx.restore();
  return true;
}

function drawHunter(ctx){
  /* 通关动画里不该有她——这几十秒是玩家自己的 */
  if(AI.floor !== G.floor || G.state === 'winanim') return;
  var chase = AI.state === 'chase';
  var t = G.elapsed * (chase ? 7 : 2.6);
  var d = Math.hypot(P.x - AI.x, P.y - AI.y);

  /* 头发跟人走：用她这一帧的实际位移算速度和方向 */
  var dxh = (AI._hx == null) ? 0 : (AI.x - AI._hx);
  var dyh = (AI._hy == null) ? 0 : (AI.y - AI._hy);
  AI._hx = AI.x; AI._hy = AI.y;
  AI._hv = (AI._hv || 0) * 0.80 + dxh * 0.20;
  /* 横着走的时候侧过身去；停下或上下走就转回正面盯着你 */
  /* 朝向用平滑后的速度判定 + 迟滞，避免横移/纵移交界处来回翻面 */
  AI._sdx = (AI._sdx || 0) + ((dxh || 0) - (AI._sdx || 0)) * 0.12;
  AI._sdy = (AI._sdy || 0) + ((dyh || 0) - (AI._sdy || 0)) * 0.12;
  var sMag = Math.abs(AI._sdx) + Math.abs(AI._sdy);
  var sideWant = AI._sideW || 0;
  if (sMag > 0.12) {
    var sRat = Math.abs(AI._sdx) / (Math.abs(AI._sdy) + 0.001);
    if (sRat > 1.9) sideWant = 1;
    else if (sRat < 1.25) sideWant = 0;
  }
  AI._sideW = sideWant;
  AI._side = (AI._side || 0) + (sideWant - (AI._side || 0)) * 0.09;
  var sideDir = Math.abs(AI._sdx) > 0.05 ? (AI._sdx >= 0 ? 1 : -1)
    : (AI.face != null ? (Math.cos(AI.face) >= 0 ? 1 : -1) : 1);
  var hsp = Math.min(1, Math.abs(AI._hv) * 0.55);
  var htr = Math.max(-3.4, Math.min(3.4, -AI._hv * 0.55));

  ctx.save();
  ctx.translate(AI.x, AI.y + Math.sin(t * 0.8) * 1.4);
  drawShadow(ctx, 0, 6.5, 17, 6.8, chase ? 0.6 : 0.44);
  /* 转身：方向一翻，先横向收窄再展开成新的侧面，别像照镜子一样硬切 */
  if(AI._lastSDir == null) AI._lastSDir = sideDir;
  if(AI._lastSDir !== sideDir){ AI._lastSDir = sideDir; AI._turnAt = G.elapsed; }
  var sqFlip = 1;
  if(AI._turnAt != null){
    var tu = (G.elapsed - AI._turnAt) / 0.26;
    if(tu < 1) sqFlip = 0.16 + 0.84 * Math.sin(Math.max(0.0, tu) * Math.PI / 2);
    else AI._turnAt = null;
  }
  /* 正面↔侧面之间也收一下，避免原地"啪"地换一张图 */
  var sqSide = 1, sd = AI._side;
  if(sd > 0.22 && sd < 0.78) sqSide = 0.46 + 0.54 * (Math.abs(sd - 0.5) / 0.28);
  var sq = Math.min(sqFlip, sqSide);
  if(GHOST3D.ok){
    /* v183：3渲2 帧（正面 / 侧面 + 镜像），转身时的横向收窄照旧 */
    if(sq < 0.985){ ctx.save(); ctx.scale(sq, 1); }
    drawHunter3D(ctx, {side: AI._side > 0.5, sideDir: sideDir, chase: chase, speed: hsp});
    if(sq < 0.985) ctx.restore();
  } else if(AI._side > 0.5){
    if(sq < 0.985){ ctx.save(); ctx.scale(sq, 1); }
    drawGhostSide(ctx, 1.05, {t:t, chase:chase, speed:hsp, trail:htr}, sideDir);
    if(sq < 0.985) ctx.restore();
  } else {
    drawGhost(ctx, 1.05, {t:t, chase:chase, sway:Math.sin(t) * (chase ? 2.6 : 1.2),
                          speed:hsp, trail:htr});
  }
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
}

/* ---------- 处决：第一人称，她按住你，戒尺一下一下落下来 ---------- */
/* ================= 受伤 =================
   不再有一条"生命条"：挨一下，屏幕四周的红就深一层（1/3、2/3），
   第三下才走处决。存档点的打印机顺便包扎，红会退掉。 */
function hitPlayer(kind, who){
  if(G.state !== 'play' || G.iframes > 0) return;
  var who0 = who || 'ghost';
  G.hits = (G.hits || 0) + 1;
  if(G.hits >= 3){ P.hurt = 1; startExec(who0); return; }
  P.hurt = G.hits / 3;
  G.iframes = 2.8;
  G.hurtPulse = 1;
  SND.stinger();
  try{ SND.growl(); }catch(e){}
  try{
    el.flash.classList.remove('hurtblink'); void el.flash.offsetWidth; el.flash.classList.add('hurtblink');
  }catch(e){}
  /* 她抽一下要收手，你趁这一下退开——两边都退半步，给一条活路 */
  if(who0 === 'dean'){
    if(DEAN.floor === G.floor){
      var dxd = P.x - DEAN.x, dyd = P.y - DEAN.y, dd = Math.hypot(dxd, dyd) || 1;
      var nxd = P.x + dxd / dd * 74, nyd = P.y + dyd / dd * 74;
      if(canBeAt(nxd, nyd)){ P.x = nxd; P.y = nyd; }
      DEAN.x -= dxd / dd * 54; DEAN.y -= dyd / dd * 54;
      DEAN.sight = 0; DEAN.state = 'stabRec'; DEAN.stabT = 0; DEAN.cd = 1.6; DEAN.chaseT = 0; DEAN.path = [];
    }
  }else if(AI.floor === G.floor){
    var dx = P.x - AI.x, dy = P.y - AI.y, d = Math.hypot(dx, dy) || 1;
    var nx = P.x + dx / d * 74, ny = P.y + dy / d * 74;
    if(canBeAt(nx, ny)){ P.x = nx; P.y = ny; }
    AI.x -= dx / d * 92; AI.y -= dy / d * 92;
  }
  G.hiding = false; G.hideKind = ''; P.hideSpot = null;
  if(who0 !== 'dean'){ AI.sight = 0; AI.state = 'patrol'; AI.path = []; AI.target = null; AI.waitT = 3.2; AI.chaseT = 0; }
  var left = 3 - G.hits;
  toast(who0 === 'dean'
    ? (kind === 'hide' ? '被一把从藏身处揪了出来，圆规针尖扎在肩上。还能撑 ' + left + ' 下——趁他拔针，跑。'
                       : '圆规针尖扎在肩上。还能撑 ' + left + ' 下——趁他收手，跑。')
    : (kind === 'hide'
       ? '柜门被一把掀开，戒尺抽在肩上。还能撑 ' + left + ' 下——趁她收手，跑。'
       : '戒尺抽在肩上。还能撑 ' + left + ' 下——趁她收手，跑。'), 3.2, 1);
  updateHud();
}

function startExec(who){
  if(G.state === 'exec' || G.state === 'lose') return;
  G.state = 'exec';
  G.exec = {t:0, strikes:0, next:1.45, shake:0, marks:[], said:false, flash:0, who:(who || 'ghost')};
  G.hiding = false;
  P.moving = false;
  SND.stinger();
  SND.growl();
  try{ el.hud.hidden = true; }catch(e){}
  try{ el.touch.hidden = true; }catch(e){}
  try{ el.guide.hidden = true; }catch(e){}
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
    /* 血溅到镜头上：擦不掉，会顺着镜面往下爬 */
    if(!x.blood) x.blood = [];
    if(x.blood.length < 13){
      x.blood.push({x:0.06 + Math.random() * 0.88, y:Math.random() * 0.52,
                    r:4.5 + Math.random() * 13, t0:x.t, d:Math.random() * 6.3});
    }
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

/* v195：处决特写里她由模型动画帧来演（GHOST3D_EXEC，S=6 大图集）。返回 false 表示图集没就绪 → 上层退回 2D 老画法 */
function drawGhostExec(ctx, k, t){
  var X = GHOST3D_EXEC;
  if(!X.ok || !X.anims || !X.img) return false;
  var A = X.anims, S = X.S;
  var T0 = 1.45;        /* 第一下戒尺落下的时刻（和 updateExec 的 next 初值一致） */
  var P = 0.42;         /* 之后每抽一下的间隔 */
  var T_IN = 1.05;      /* 开场扑近结束、开始举尺的切换点 */
  var LASTS = 4.60;     /* 第 8 下（4.39）收回到顶点的时刻 → 之后换成举尺喘气 */
  var frs, u;
  if(t < T_IN){
    frs = A.lunge[0];
    u = t / T_IN;
  }else if(t < T0){
    frs = A.swing[0];
    u = (t - T_IN) / (T0 - T_IN) * 0.5;   /* 顶点 u=0 → 落尺 u=0.5（正好和第一下闪白对齐） */
  }else if(t < LASTS){
    frs = A.swing[0];
    var phE = (t - T0) / P;
    u = 0.5 + (phE - Math.floor(phE));    /* 每一抽：落尺瞬间 u=0.5（最低点），之后收到顶点再劈下 */
  }else{
    frs = A.loom[0];
    var q = (t - LASTS) / 1.25;
    u = q - Math.floor(q);
  }
  var n = frs.length;
  var i = Math.floor(u * n);
  if(i < 0) i = 0; else if(i >= n) i = n - 1;
  var fr = frs[i];
  ctx.save();
  ctx.scale(k, k);
  ctx.drawImage(X.img, fr[0], fr[1], fr[2], fr[3], fr[4] / S, fr[5] / S, fr[2] / S, fr[3] / S);
  ctx.restore();
  return true;
}

function drawExec(ctx){
  var w = vw, h = vh, x = G.exec, t = x.t;
  if(x.who === 'dean'){ drawDeanExec(ctx, x, t); return; }
  var shk = x.shake * 7;
  var shx = Math.sin(t * 93) * shk, shy = Math.cos(t * 77) * shk;

  ctx.save();
  ctx.translate(shx, shy);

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
  ctx.fillStyle = 'rgba(6,9,13,.88)';
  for(var d = 0; d < 3; d++){
    var dx = w * (0.10 + d * 0.33), dy = h * (0.34 + d * 0.03), dw = w * 0.17, dh = h * 0.055;
    /* 桌板：前宽后窄的梯形 */
    poly(ctx, [[dx, dy + dh * 0.18], [dx + dw, dy], [dx + dw + dw * 0.03, dy + dh * 0.8],
               [dx - dw * 0.03, dy + dh]]);
    ctx.fill();
    /* 桌腿：两条内八的折腿 */
    poly(ctx, [[dx + dw * 0.07, dy + dh], [dx + dw * 0.07 + dw * 0.055, dy + dh],
               [dx + dw * 0.10, dy + dh + h * 0.10], [dx + dw * 0.045, dy + dh + h * 0.10]]);
    ctx.fill();
    poly(ctx, [[dx + dw * 0.90, dy + dh * 0.9], [dx + dw * 0.90 + dw * 0.055, dy + dh * 0.9],
               [dx + dw * 0.93, dy + dh + h * 0.10], [dx + dw * 0.875, dy + dh + h * 0.10]]);
    ctx.fill();
  }

  /* 她是主角：从走廊那头扑到镜头前 */
  var ap = clamp((t - 0.1) / 1.1, 0, 1);
  var ez = 1 - Math.pow(1 - ap, 3);
  /* 镜头停在她整个上半身都进画的位置：脸始终看得见，但不是糊满屏幕的贴脸 */
  var k = 2.2 + 3.60 * ez + 0.10 * Math.sin(t * 1.6);
  /* 矮屏（手机横屏 h≈390）上按高度收一点，别让她举起来的戒尺顶出屏幕 */
  k *= Math.min(1, h / 640);
  var feetY = h * (1.06 - 0.11 * ez) + Math.sin(t * 2.1) * 2.2;
  var gx0 = w * (0.66 - 0.05 * ez);
  /* 每一鞭的摆动（2D 兜底用；模型动画自带节奏，只借用 ph 做前压/下沉） */
  var since = t - (x.next - 0.42);
  var ph = clamp(since / 0.42, 0, 1);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,.50)';
  ctx.beginPath(); ctx.ellipse(gx0, feetY + 2, 26 * k / 2.6, 7 * k / 2.6, 0, 0, 6.3); ctx.fill();
  ctx.restore();
  /* 她身后的一团暗红光：黑头发压在纯黑背景上不至于糊成一团 */
  var halo = ctx.createRadialGradient(gx0, feetY - 25 * k * 0.62, 8, gx0, feetY - 25 * k * 0.62, 0.30 * w);
  halo.addColorStop(0, 'rgba(150,16,16,.42)');
  halo.addColorStop(0.45, 'rgba(96,10,12,.22)');
  halo.addColorStop(1, 'rgba(20,2,4,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  /* 每抽一下，她整个人往前压一点、往下沉一点，像真的俯身压过来 */
  var lean = x.strikes ? 0.045 * Math.max(0, 1 - ph) : 0;
  var sink = 3 + Math.sin(t * 1.9) * 1.6 + (x.strikes ? 4 * Math.max(0, 1 - ph) : 0);
  ctx.translate(gx0 + Math.sin(t * 1.7) * 5 - shx * 1.5, feetY + sink);
  ctx.rotate(lean * 0.6);
  /* v195：处决演出改用实机模型动画帧（GHOST3D_EXEC）；图集没加载到时退回 2D 老画法 */
  if(!drawGhostExec(ctx, k, t)){
  var strike = ph < 0.22 ? -0.18 + ph / 0.22 * 0.18 : (ph < 0.34 ? 0 : (ph < 0.52 ? (ph - 0.34) / 0.18 : 1 - (ph - 0.52) / 0.34 * 0.4));
  if(x.strikes === 0) strike = 0.1;
  drawGhost(ctx, k, {
    t: t * 1.6, chase: true, sway: Math.sin(t * 4) * 2,
    speed: 0.45 + 0.35 * Math.abs(Math.sin(t * 2.4)) + (x.strikes ? 0.25 * Math.max(0, 1 - ph) : 0),
    trail: Math.sin(t * 2.1) * 1.1 - shx * 0.35,
    strike: strike, smear: ph > 0.34 && ph < 0.62,
    mouth: (x.said || t > 1.0) ? (0.45 + 0.55 * Math.abs(Math.sin(t * 3.1))) : 0
  });

  /* 中段：头发被气浪拨开一线，露出里面那双红眼——只露一线，马上又盖回去 */
  var part = Math.max(0, 1 - Math.abs(t - 2.85) / 0.95);
  part = part * part * (3 - 2 * part);
  if(part > 0.02){
    ctx.save();
    ctx.scale(k, k);                       /* 和 drawGhost 内部同一套局部坐标 */
    var hcx = 0, hcy = -55.4;
    /* 脸的一线：发缝里透出来的那张脸 */
    var fg2 = ctx.createLinearGradient(hcx, hcy - 8, hcx, hcy + 9);
    fg2.addColorStop(0, 'rgba(226,220,206,' + (0.20 * part).toFixed(3) + ')');
    fg2.addColorStop(0.55, 'rgba(196,188,172,' + (0.30 * part).toFixed(3) + ')');
    fg2.addColorStop(1, 'rgba(90,80,70,0)');
    ctx.fillStyle = fg2;
    poly(ctx, [[hcx - 2.2, hcy - 8.4], [hcx + 2.4, hcy - 8.0], [hcx + 3.6, hcy + 4.0],
               [hcx + 0.6, hcy + 9.2], [hcx - 3.4, hcy + 5.0]]);
    ctx.fill();
    /* 那双眼睛：不是冷光，是血一样的红，在发缝里直勾勾看过来 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var eg2 = ctx.createRadialGradient(hcx, hcy, 1, hcx, hcy, 8.6);
    eg2.addColorStop(0, 'rgba(226,32,26,' + (0.34 * part).toFixed(3) + ')');
    eg2.addColorStop(0.5, 'rgba(150,10,10,' + (0.16 * part).toFixed(3) + ')');
    eg2.addColorStop(1, 'rgba(90,0,0,0)');
    ctx.fillStyle = eg2;
    ctx.beginPath(); ctx.ellipse(hcx, hcy - 0.6, 8.6, 6.4, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,86,72,' + (0.95 * part).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(hcx - 2.5, hcy - 0.8, 1.15, 0.82, -0.18, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hcx + 2.5, hcy - 0.8, 1.15, 0.82, 0.18, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,232,220,' + (0.9 * part).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(hcx - 2.35, hcy - 1.0, 0.4, 0.34, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hcx + 2.35, hcy - 1.0, 0.4, 0.34, 0, 0, 6.3); ctx.fill();
    ctx.restore();
    /* 拨开她头发的那几缕：被气浪掀到一边，还挂着 */
    ctx.strokeStyle = 'rgba(6,8,12,' + (0.85 * part).toFixed(3) + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hcx - 3.4, hcy - 9.4);
    ctx.quadraticCurveTo(hcx - 7.2, hcy - 4.0, hcx - 9.4, hcy + 2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hcx + 3.6, hcy - 9.0);
    ctx.quadraticCurveTo(hcx + 7.6, hcy - 3.4, hcx + 9.8, hcy + 3.0);
    ctx.stroke();
    ctx.restore();
  }
  }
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

  /* 边缘压黑 + 红晕 */
  var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.16, w * 0.5, h * 0.5, h * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,3,5,.94)');
  ctx.fillStyle = vg;
  ctx.fillRect(-40, -40, w + 80, h + 80);
  /* 那句台词 */
  if(x.said || t > 1.0){
    var said = clamp((t - 1.0) / 0.25, 0, 1);
    var jit = x.shake * 6;
    ctx.save();
    ctx.globalAlpha = said * (0.86 + 0.14 * Math.sin(t * 22));
    ctx.textAlign = 'left';
    var fs = Math.round(Math.min(w * 0.092, 38));
    ctx.font = '900 ' + fs + 'px -apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif';
    var tx0 = w * 0.055, ty = h * 0.58;
    var l1 = '做不完试卷，', l2 = '不准回家！';
    ctx.fillStyle = 'rgba(110,8,8,.6)';
    ctx.fillText(l1, tx0 + 3 + jit * 0.4, ty + 3);
    ctx.fillText(l2, tx0 + 3 + jit * 0.4, ty + fs * 1.16);
    ctx.fillStyle = '#F6EAE1';
    ctx.shadowColor = 'rgba(190,24,20,.65)'; ctx.shadowBlur = 12;
    ctx.fillText(l1, tx0 + (Math.random() - 0.5) * jit, ty);
    ctx.fillText(l2, tx0 + (Math.random() - 0.5) * jit, ty + fs * 1.16);
    ctx.shadowBlur = 0;
    ctx.font = '700 11.5px -apple-system,"PingFang SC",sans-serif';
    ctx.fillStyle = 'rgba(238,196,186,.62)';
    ctx.fillText('——是你班主任的声音，但比人低了两个八度', tx0, ty + fs * 1.16 + 10);
    ctx.restore();
  }

  if(x.shake > 0.05){
    ctx.fillStyle = 'rgba(150,12,10,' + (0.10 * x.shake) + ')';
    ctx.fillRect(-40, -40, w + 80, h + 80);
  }
  ctx.restore();

  /* 第一人称：你自己的两只手撑着桌面 */
  var dkg = ctx.createLinearGradient(0, h * 0.80, 0, h);
  dkg.addColorStop(0, '#5B4636'); dkg.addColorStop(0.35, '#432F22'); dkg.addColorStop(1, '#221A13');
  ctx.fillStyle = dkg;
  /* 桌面：上沿略窄、下沿铺满画面的梯形，角落是折角不是圆角 */
  poly(ctx, [[w * 0.012, h * 0.80], [w * 0.988, h * 0.80], [w + 26, h + 30], [-26, h + 30]]);
  ctx.fill();
  /* 台面前沿的厚度：一条窄折面 */
  ctx.fillStyle = 'rgba(28,18,12,.85)';
  poly(ctx, [[w * 0.012, h * 0.80], [w * 0.988, h * 0.80], [w * 0.99, h * 0.816], [w * 0.01, h * 0.816]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(214,190,160,.22)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(w * 0.012, h * 0.803); ctx.lineTo(w * 0.988, h * 0.803); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
  for(var gi3 = 1; gi3 < 7; gi3++){
    var gy3 = h * 0.80 + (h * 0.22) * (gi3 / 7);
    var spread = (0.012 + 0.026 * (gi3 / 7)) * w;
    ctx.beginPath();
    ctx.moveTo(spread * 0.6, gy3);
    ctx.quadraticCurveTo(w * 0.35, gy3 - 2.4, w * 0.5, gy3 - 0.6);
    ctx.quadraticCurveTo(w * 0.65, gy3 + 2.0, w - spread * 0.6, gy3 + 2.6);
    ctx.stroke();
  }
  ctx.save();
  function hand(hx, dir){
    /* 视线是低头看自己的手：腕在下、四指往上、拇指在掌心那侧 */
    var wristY = h * 1.02, knuckleY = h * 0.812;
    var pw = 0.118 * w, wrist = pw * 0.21;
    var lens = [0.072, 0.102, 0.094, 0.064];
    var fw = pw * 0.225;
    var f0 = -pw * 0.355;

    /* 桌面上的接触影 */
    ctx.save();
    ctx.fillStyle = 'rgba(10,6,4,.40)';
    ctx.beginPath(); ctx.ellipse(hx, wristY - h * 0.014, pw * 0.74, h * 0.046, 0, 0, 6.3); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(hx, 0);
    ctx.scale(dir, 1);      /* 左手右手只差一个镜像 */

    var pts = [[-wrist, wristY], [-pw * 0.45, h * 0.862], [-pw * 0.47, knuckleY + 2]];
    for(var f = 0; f < 4; f++){
      var x0 = f0 + f * fw, x1 = x0 + fw * 0.94, tipY = knuckleY - h * lens[f];
      pts.push([x0, knuckleY]);                       /* 指根的凹口 */
      pts.push([x0 + fw * 0.12, tipY + h * 0.013]);
      pts.push([x1 - fw * 0.14, tipY]);               /* 指尖 */
      pts.push([x1, knuckleY]);
    }
    pts.push([pw * 0.47, knuckleY + 2]);
    pts.push([pw * 0.45, h * 0.862]);
    /* 拇指：从掌心那侧斜挑出来 */
    pts.push([pw * 0.52, h * 0.884]);
    pts.push([pw * 0.63, h * 0.902]);
    pts.push([pw * 0.55, h * 0.936]);
    pts.push([pw * 0.26, h * 0.958]);
    pts.push([wrist, wristY]);

    var hg = ctx.createLinearGradient(-pw * 0.5, 0, pw * 0.5, 0);
    hg.addColorStop(0, '#8B7264'); hg.addColorStop(0.20, '#C0A28C');
    hg.addColorStop(0.52, '#EBD4BE'); hg.addColorStop(0.80, '#D6BAA4'); hg.addColorStop(1, '#A88D7C');
    ctx.fillStyle = hg;
    poly(ctx, pts); ctx.fill();
    ctx.strokeStyle = 'rgba(70,46,34,.45)'; ctx.lineWidth = 1.2;
    poly(ctx, pts); ctx.stroke();

    /* 指节折痕、指甲、掌心的一点硬光 */
    for(var f2 = 0; f2 < 4; f2++){
      var cx = f0 + f2 * fw + fw * 0.47, tipY2 = knuckleY - h * lens[f2];
      ctx.fillStyle = 'rgba(255,248,240,.30)';
      poly(ctx, [[cx - fw * 0.26, tipY2 + h * 0.014], [cx + fw * 0.24, tipY2 + h * 0.016],
                 [cx + fw * 0.20, tipY2 + h * 0.026], [cx - fw * 0.24, tipY2 + h * 0.024]]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(96,70,56,.30)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - fw * 0.36, knuckleY - h * 0.021);
      ctx.lineTo(cx + fw * 0.36, knuckleY - h * 0.023);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,246,236,.14)';
    poly(ctx, [[-pw * 0.34, h * 0.842], [-pw * 0.02, h * 0.830], [-pw * 0.02, h * 0.856],
               [-pw * 0.34, h * 0.872]]);
    ctx.fill();
    /* 虎口暗线 */
    ctx.strokeStyle = 'rgba(84,58,44,.42)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pw * 0.30, h * 0.884);
    ctx.quadraticCurveTo(pw * 0.18, h * 0.910, pw * 0.26, h * 0.946);
    ctx.stroke();
    /* 指根关节的一排小硬光，手不再是一块扁皮 */
    for(var f3 = 0; f3 < 4; f3++){
      ctx.fillStyle = 'rgba(255,250,242,.20)';
      ngon(ctx, f0 + f3 * fw + fw * 0.5, knuckleY + h * 0.004, fw * 0.20, h * 0.008, 6, 0.3, 0.15);
      ctx.fill();
    }
    /* 每根手指都当成一根圆柱来打光：一侧亮、一侧压暗，指与指之间才有缝 */
    for(var f4 = 0; f4 < 4; f4++){
      var gx0 = f0 + f4 * fw, gx1 = gx0 + fw * 0.94;
      var gtY = knuckleY - h * lens[f4];
      var fgr2 = ctx.createLinearGradient(gx0, 0, gx1, 0);
      fgr2.addColorStop(0, 'rgba(255,246,236,.11)');
      fgr2.addColorStop(0.34, 'rgba(255,246,236,.02)');
      fgr2.addColorStop(0.72, 'rgba(70,44,32,.13)');
      fgr2.addColorStop(1, 'rgba(52,32,24,.30)');
      ctx.fillStyle = fgr2;
      poly(ctx, [[gx0 + fw * 0.06, knuckleY - h * 0.004], [gx1 - fw * 0.06, knuckleY - h * 0.006],
                 [gx1 - fw * 0.14, gtY + h * 0.004], [gx0 + fw * 0.14, gtY + h * 0.006]]);
      ctx.fill();
      /* 两个指节的横纹：指头是分节的 */
      ctx.strokeStyle = 'rgba(92,64,50,.22)'; ctx.lineWidth = 0.9;
      for(var jn = 0; jn < 2; jn++){
        var jy = knuckleY - h * lens[f4] * (0.36 + jn * 0.34);
        ctx.beginPath();
        ctx.moveTo(gx0 + fw * 0.20, jy);
        ctx.quadraticCurveTo(gx0 + fw * 0.48, jy - h * 0.004, gx0 + fw * 0.76, jy + h * 0.001);
        ctx.stroke();
      }
      /* 指甲：甲床压暗，甲缘留一线白，指尖不再是一块圆头 */
      ctx.fillStyle = 'rgba(198,164,148,.24)';
      poly(ctx, [[gx0 + fw * 0.30, gtY + h * 0.010], [gx1 - fw * 0.30, gtY + h * 0.012],
                 [gx1 - fw * 0.26, gtY + h * 0.020], [gx0 + fw * 0.28, gtY + h * 0.018]]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,252,246,.26)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(gx0 + fw * 0.26, gtY + h * 0.021); ctx.lineTo(gx1 - fw * 0.22, gtY + h * 0.022); ctx.stroke();
    }
    /* 手背的三条伸肌腱：从腕子散到指根，手才有"背" */
    ctx.strokeStyle = 'rgba(120,86,68,.20)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for(var td = 0; td < 3; td++){
      var bx = -pw * 0.12 + td * pw * 0.22;
      ctx.beginPath();
      ctx.moveTo(bx, h * 0.955);
      ctx.quadraticCurveTo(bx + pw * 0.02, h * 0.90, f0 + fw * (0.9 + td * 1.0), knuckleY - h * 0.012);
      ctx.stroke();
    }
    /* 指关节骨头顶出来的四个小包 */
    for(var kb = 0; kb < 4; kb++){
      ctx.fillStyle = 'rgba(255,248,240,.16)';
      ctx.beginPath(); ctx.ellipse(f0 + fw * (kb + 0.5), knuckleY - h * 0.006, fw * 0.24, h * 0.009, 0, 0, 6.3); ctx.fill();
    }
    /* 腕上的一道横皱 + 尺骨小头的突起 */
    ctx.strokeStyle = 'rgba(120,88,70,.24)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(-wrist * 0.8, h * 0.985); ctx.quadraticCurveTo(0, h * 0.998, wrist * 0.85, h * 0.982); ctx.stroke();
    ctx.fillStyle = 'rgba(206,180,164,.32)';
    ctx.beginPath(); ctx.ellipse(wrist * 0.72, h * 0.972, pw * 0.09, h * 0.010, -0.4, 0, 6.3); ctx.fill();
    ctx.restore();

    /* 卷到腕上的校服袖子：袖口一圈白衬衫边 + 深色袖子 */
    ctx.save();
    ctx.translate(hx, 0);
    ctx.scale(dir, 1);
    var cuffTop = wristY - h * 0.020;
    var sg2 = ctx.createLinearGradient(-pw * 0.6, 0, pw * 0.6, 0);
    sg2.addColorStop(0, '#16202B'); sg2.addColorStop(0.45, '#2E4053'); sg2.addColorStop(1, '#0C141C');
    ctx.fillStyle = sg2;
    poly(ctx, [[-pw * 0.62, wristY + h * 0.006], [pw * 0.64, wristY + h * 0.004],
               [pw * 0.60, wristY - h * 0.055], [-pw * 0.58, wristY - h * 0.052]]);
    ctx.fill();
    /* 白衬衫袖口 */
    ctx.fillStyle = 'rgba(228,232,236,.90)';
    poly(ctx, [[-pw * 0.56, wristY - h * 0.050], [pw * 0.60, wristY - h * 0.048],
               [pw * 0.57, wristY - h * 0.078], [-pw * 0.53, wristY - h * 0.076]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,28,36,.55)'; ctx.lineWidth = 1.1;
    poly(ctx, [[-pw * 0.56, wristY - h * 0.050], [pw * 0.60, wristY - h * 0.048],
               [pw * 0.57, wristY - h * 0.078], [-pw * 0.53, wristY - h * 0.076]]);
    ctx.stroke();
    /* 袖口在腕上投的一道影 */
    ctx.fillStyle = 'rgba(60,40,30,.30)';
    poly(ctx, [[-pw * 0.60, wristY + h * 0.006], [pw * 0.62, wristY + h * 0.004],
               [pw * 0.60, wristY - h * 0.006], [-pw * 0.58, wristY - h * 0.004]]);
    ctx.fill();
    ctx.restore();
  }
  hand(w * 0.19, 1);
  hand(w * 0.81, -1);

  /* 她的第一下不是抽你，而是按住你的右手腕——从右上探进来，四根长指一根根扣下 */
  var grab = clamp((t - 0.90) / 0.50, 0, 1);
  if(grab > 0.01){
    var gwx = w * (0.95 - 0.05 * grab);
    var gwy = h * 0.828;
    var curl = clamp((t - 1.34) / 0.46, 0, 1);
    var gwid = w * 0.058;
    ctx.save();
    ctx.translate(gwx, gwy);
    ctx.rotate(-0.30);                     /* 手臂是从右上斜着下来的 */
    /* 按在腕上的那团暗 */
    ctx.fillStyle = 'rgba(8,4,4,' + (0.34 * grab).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(-gwid * 1.30, h * 0.014, gwid * 2.2, h * 0.026, 0, 0, 6.3); ctx.fill();
    /* 前臂：从画面右缘伸进来，暗处的手臂不是一块白板 */
    var hgG = ctx.createLinearGradient(0, -h * 0.034, 0, h * 0.034);
    hgG.addColorStop(0, 'rgba(46,30,32,.95)');
    hgG.addColorStop(0.34, 'rgba(96,40,42,.95)');
    hgG.addColorStop(1, 'rgba(20,12,14,.96)');
    ctx.fillStyle = hgG;
    poly(ctx, [[gwid * 0.20, -h * 0.030], [w * 0.34, -h * 0.062], [w * 0.335, h * 0.020], [gwid * 0.26, h * 0.030]]);
    ctx.fill();
    /* 前臂侧面的一道暗边，交代它是圆柱不是片 */
    ctx.fillStyle = 'rgba(20,18,18,.30)';
    poly(ctx, [[gwid * 0.22, h * 0.014], [w * 0.336, h * 0.002], [w * 0.335, h * 0.020], [gwid * 0.26, h * 0.030]]);
    ctx.fill();
    /* 掌：一块楔形，指根从它的左沿长出来 */
    var hgp = ctx.createLinearGradient(-gwid * 0.9, -h * 0.02, gwid * 0.3, h * 0.02);
    hgp.addColorStop(0, 'rgba(96,100,104,.96)');
    hgp.addColorStop(0.55, 'rgba(56,58,62,.96)');
    hgp.addColorStop(1, 'rgba(18,16,18,.97)');
    ctx.fillStyle = hgp;
    poly(ctx, [[-gwid * 0.86, -h * 0.020], [gwid * 0.30, -h * 0.028], [gwid * 0.34, h * 0.028], [-gwid * 0.74, h * 0.026]]);
    ctx.fill();
    /* 四根长指：长短不一、一根根错开扣下去 */
    var fL = [2.02, 1.86, 1.62, 1.34], fDrop = [0.026, 0.031, 0.034, 0.030];
    for(var gf = 0; gf < 4; gf++){
      var y0 = -h * 0.017 + gf * h * 0.0125;
      var L = gwid * fL[gf];
      var midY = y0 + curl * h * 0.012;
      var tipX = -L * 1.05, tipY = y0 + curl * h * fDrop[gf];
      /* 压下去的影 */
      ctx.strokeStyle = 'rgba(14,10,12,' + (0.45 * curl).toFixed(3) + ')';
      ctx.lineWidth = w * 0.0115; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gwid * 0.26, y0 + h * 0.004);
      ctx.quadraticCurveTo(-L * 0.45, midY + h * 0.006, tipX, tipY + h * 0.005);
      ctx.stroke();
      /* 指身：冷灰的死人手，和活人的暖手分得开 */
      ctx.strokeStyle = 'rgba(26,20,22,.97)';
      ctx.lineWidth = w * 0.0096;
      ctx.beginPath();
      ctx.moveTo(gwid * 0.28, y0);
      ctx.quadraticCurveTo(-L * 0.36, midY - h * 0.0015, -L * 0.68, midY + curl * h * 0.016);
      ctx.quadraticCurveTo(-L * 0.96, midY + curl * h * 0.028, tipX, tipY);
      ctx.stroke();
      /* 指背一线亮 */
      ctx.strokeStyle = 'rgba(158,190,220,.42)';
      ctx.lineWidth = w * 0.0024;
      ctx.beginPath();
      ctx.moveTo(gwid * 0.22, y0 - h * 0.0020);
      ctx.quadraticCurveTo(-L * 0.42, midY - h * 0.0040, tipX + w * 0.0016, tipY - h * 0.0016);
      ctx.stroke();
      /* 指节 */
      ctx.fillStyle = 'rgba(150,182,212,.30)';
      ctx.beginPath(); ctx.arc(-L * 0.36, midY - h * 0.0012, w * 0.0046, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(-L * 0.78, midY + curl * h * 0.020, w * 0.0042, 0, 6.3); ctx.fill();
      /* 指尖黑指甲 */
      ctx.fillStyle = 'rgba(196,198,196,.55)';
      ctx.beginPath(); ctx.ellipse(tipX + w * 0.0012, tipY + h * 0.0016, w * 0.0058, h * 0.0032, 1.2, 0, 6.3); ctx.fill();
      /* 指节发青 */
      ctx.fillStyle = 'rgba(92,116,140,.20)';
      ctx.beginPath(); ctx.ellipse(-L * 0.36, midY + h * 0.0012, w * 0.0066, h * 0.0044, 0, 0, 6.3); ctx.fill();
    }
    /* 拇指：从掌下反扣回腕上 */
    ctx.strokeStyle = 'rgba(30,22,24,.97)'; ctx.lineWidth = w * 0.0098; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gwid * 0.10, h * 0.028);
    ctx.quadraticCurveTo(-gwid * 0.50, h * 0.040 + curl * h * 0.004, -gwid * 0.98, h * 0.022 - curl * h * 0.006);
    ctx.stroke();
    ctx.fillStyle = 'rgba(198,200,198,.5)';
    ctx.beginPath(); ctx.ellipse(-gwid * 1.02, h * 0.022 - curl * h * 0.006, w * 0.0064, h * 0.0034, -0.5, 0, 6.3); ctx.fill();
    /* 腕上被掐住：两道发紫的勒痕横过腕子，越扣越深 */
    ctx.strokeStyle = 'rgba(118,22,26,' + (0.55 * curl).toFixed(3) + ')';
    ctx.lineWidth = 2.0; ctx.lineCap = 'round';
    for(var cr = 0; cr < 2; cr++){
      ctx.beginPath();
      ctx.moveTo(-gwid * (1.55 + cr * 0.22), -h * 0.020 + cr * h * 0.010);
      ctx.quadraticCurveTo(-gwid * (1.35 + cr * 0.22), h * 0.010, -gwid * (1.52 + cr * 0.22), h * 0.044 + cr * h * 0.004);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  /* 那张卷子：白纸一角被推到镜头边 */
  ctx.save();
  ctx.translate(w * 0.30, h * 0.885); ctx.rotate(-0.12);
  ctx.fillStyle = 'rgba(238,234,222,.92)';
  poly(ctx, [[0, h * 0.012], [w * 0.30, 0], [w * 0.305, h * 0.118], [w * 0.004, h * 0.134]]);
  ctx.fill();
  /* 纸角翘起一片 */
  ctx.fillStyle = 'rgba(206,200,186,.95)';
  poly(ctx, [[w * 0.30, 0], [w * 0.256, h * 0.004], [w * 0.262, h * 0.028], [w * 0.305, h * 0.02]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,75,65,.4)'; ctx.lineWidth = 1;
  for(var ql = 0; ql < 4; ql++){
    ctx.beginPath(); ctx.moveTo(10, 12 + ql * 12); ctx.lineTo(w * 0.30 - 14, 12 + ql * 12); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,30,26,.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.02); ctx.lineTo(w * 0.24, h * 0.09);
  ctx.moveTo(w * 0.24, h * 0.02); ctx.lineTo(w * 0.16, h * 0.09); ctx.stroke();
  ctx.restore();

  /* 血溅在镜头上：擦不掉，会顺着镜面往下爬 */
  var bl = x.blood || [];
  for(var bi = 0; bi < bl.length; bi++){
    var bp = bl[bi], age = Math.max(0, t - bp.t0);
    var pu = clamp(age / 0.16, 0, 1);
    var cx2 = bp.x * w, cy2 = bp.y * h;
    var rr = bp.r * (w / 900) * (0.55 + 0.45 * pu);
    ctx.save();
    /* 不规则血斑：按角度撒一圈半径抖动的点，才不是圆饼 */
    ctx.fillStyle = 'rgba(108,8,10,.76)';
    ctx.beginPath();
    for(var ai = 0; ai < 14; ai++){
      var an = ai / 14 * 6.2832;
      var rj = 0.60 + 0.40 * (0.5 + 0.5 * Math.sin(ai * 2.7 + bp.d * 5.0));
      var px2 = cx2 + Math.cos(an) * rr * rj, py2 = cy2 + Math.sin(an) * rr * rj;
      if(ai === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    }
    ctx.closePath(); ctx.fill();
    /* 往下流的血道：三条长度不一，流久了会分叉 */
    for(var di = 0; di < 3; di++){
      var dx2 = cx2 + (di - 1) * rr * 0.56;
      var len2 = Math.min(h * 0.34, age * (26 + di * 11) * (h / 540));
      var wig = Math.sin(age * 1.7 + di * 2.1) * rr * 0.18;
      ctx.fillStyle = 'rgba(94,6,8,.62)';
      ctx.beginPath();
      ctx.moveTo(dx2 - rr * 0.13, cy2);
      ctx.quadraticCurveTo(dx2 + wig, cy2 + len2 * 0.58, dx2 + wig * 1.4, cy2 + len2);
      ctx.lineTo(dx2 + wig * 1.4 + rr * 0.17, cy2 + len2);
      ctx.quadraticCurveTo(dx2 + wig + rr * 0.15, cy2 + len2 * 0.54, dx2 + rr * 0.14, cy2);
      ctx.closePath(); ctx.fill();
      /* 血滴的头：比血道粗一圈 */
      ctx.beginPath(); ctx.ellipse(dx2 + wig * 1.4 + rr * 0.02, cy2 + len2, rr * 0.19, rr * 0.22, 0, 0, 6.3); ctx.fill();
      /* 血道中间的一道亮边，血是有厚度的 */
      ctx.strokeStyle = 'rgba(196,52,44,.20)'; ctx.lineWidth = Math.max(1, rr * 0.07);
      ctx.beginPath();
      ctx.moveTo(dx2 - rr * 0.04, cy2 + len2 * 0.10);
      ctx.quadraticCurveTo(dx2 + wig * 0.9, cy2 + len2 * 0.6, dx2 + wig * 1.4, cy2 + len2 * 0.94);
      ctx.stroke();
    }
    /* 血斑的芯更深、边缘更亮：玻璃上的血是中间厚、边上薄 */
    ctx.fillStyle = 'rgba(56,3,5,.58)';
    ctx.beginPath();
    ctx.ellipse(cx2 + rr * 0.08, cy2 + rr * 0.10, rr * 0.58, rr * 0.50, 0.3, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(178,32,28,.34)'; ctx.lineWidth = Math.max(1, rr * 0.10);
    ctx.beginPath();
    ctx.ellipse(cx2, cy2, rr * 0.92, rr * 0.84, 0, 0, 6.3); ctx.stroke();
    /* 湿的高光：两道，说明血还没干 */
    ctx.fillStyle = 'rgba(255,168,152,.26)';
    ctx.beginPath(); ctx.ellipse(cx2 - rr * 0.34, cy2 - rr * 0.36, rr * 0.24, rr * 0.11, -0.6, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,196,180,.14)';
    ctx.beginPath(); ctx.ellipse(cx2 + rr * 0.26, cy2 - rr * 0.20, rr * 0.10, rr * 0.05, -0.4, 0, 6.3); ctx.fill();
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
    if(p.dust){
      /* v220：闪避带起的软尘——椭圆径向渐变晕开再散掉（旧烟圈只留给落地那一下） */
      var dr = 5 + k * 13, da = 0.22 * (1 - k) * (1 - k);
      var dg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, dr);
      dg.addColorStop(0, 'rgba(216,222,228,' + da.toFixed(3) + ')');
      dg.addColorStop(0.6, 'rgba(206,214,222,' + (da * 0.55).toFixed(3) + ')');
      dg.addColorStop(1, 'rgba(200,210,220,0)');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, dr * 1.3, dr * 0.8, 0, 0, 6.3); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(230,236,242,' + (0.30 * (1 - k)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 8 + k * 34, 0, 6.3); ctx.stroke();
    }
    ctx.restore();
  }
}

/* 打印机上的活气：屏幕绿光一闪一闪，走近了画一圈虚线提示「存档」 */
/* ================= 左上角小地图 =================
   和"探索记忆"不同：这是捡到的那张平面图，整层结构直接给你，不用自己摸黑画。 */
var MM = { base:{}, cell:6, t:0 };
function mmBase(f){
  if(MM.base[f]) return MM.base[f];
  var F = FLOORS[f], map = F.map, W2 = map[0].length, H2 = map.length;
  var cv = document.createElement('canvas');
  cv.width = W2 * MM.cell; cv.height = H2 * MM.cell;
  var g = cv.getContext('2d');
  var sg = SOLID[f] || buildSolidFor(F);
  g.fillStyle = '#080D13'; g.fillRect(0, 0, cv.width, cv.height);
  for(var y = 0; y < H2; y++){
    for(var x = 0; x < W2; x++){
      if(map[y].charAt(x) === '#') continue;               /* 墙留黑，一眼能看出走廊 */
      g.fillStyle = sg[y * W2 + x] ? 'rgba(112,136,158,.62)' : 'rgba(158,186,208,.26)';
      g.fillRect(x * MM.cell, y * MM.cell, MM.cell, MM.cell);
    }
  }
  MM.base[f] = cv;
  return cv;
}
function drawMinimap(){
  if(!el.mm || !el.mmCv) return;
  var has = !!(G.plans && G.plans[G.floor]);
  var show = has && G.state !== 'exec' && G.state !== 'winanim';
  el.mm.hidden = !show;
  if(!show) return;
  MM.t -= 1;
  if(MM.t > 0) return;
  MM.t = 3;                                              /* 不用每帧重画，够跟手了 */
  var fc = el.mmCv, g = fc.getContext('2d');
  var base = mmBase(G.floor);
  if(fc.width !== base.width || fc.height !== base.height){ fc.width = base.width; fc.height = base.height; }
  g.clearRect(0, 0, fc.width, fc.height);
  g.drawImage(base, 0, 0);
  var st = FLOORS[G.floor].stair;
  if(st){
    g.fillStyle = 'rgba(61,201,138,.95)';
    g.fillRect(st.x * MM.cell + 1, st.y * MM.cell + 1, MM.cell * 1.7, MM.cell * 1.7);
  }
  var pps = PRINTER_POS[G.floor] || [];
  for(var i = 0; i < pps.length; i++){
    g.fillStyle = 'rgba(242,169,59,.95)';
    g.beginPath();
    g.arc((pps[i][0] + 0.5) * MM.cell, (pps[i][1] + 0.5) * MM.cell, 2.4, 0, 6.3);
    g.fill();
  }
  var k = MM.cell / TILE, px = P.x * k, py = P.y * k;
  g.save();
  g.translate(px, py);
  g.rotate(P.face + Math.PI / 2);
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.moveTo(0, -6.4); g.lineTo(4.6, 4.2); g.lineTo(0, 2.1); g.lineTo(-4.6, 4.2); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(234,243,251,.45)'; g.lineWidth = 1;
  g.beginPath(); g.arc(px, py, 6.6, 0, 6.3); g.stroke();
  if(el.mmFloor) el.mmFloor.textContent = FLOORS[G.floor].tag;
}

/* ================= v227：左上角指南针 =================
   还没拿到这一层的平面图时，占着小地图的格位：金针一直指着那张图纸，下面写还剩多远。
   捡到图纸（G.plans[G.floor] 置 1）之后指南针自动收起，换成小地图。 */
var CMP = { on:false, show:false, ang:-Math.PI/2, want:-Math.PI/2, dist:0, tx:0, ty:0, lab:'', near:false };
function planOnFloor(){
  for(var i = 0; i < items.length; i++){
    var it = items[i];
    if(it && it.t === 'plan' && !it.taken) return it;
  }
  return null;
}
function drawCompass(){
  if(!el.mmc || !el.mmcCv) return;
  var active = G.state !== 'exec' && G.state !== 'winanim';
  var has = !!(G.plans && G.plans[G.floor]);
  var tgt = (active && !has) ? planOnFloor() : null;
  var show = !!tgt;
  el.mmc.hidden = !show;
  CMP.show = show;
  if(!show){ CMP.on = false; return; }
  var dx = tgt.x - P.x, dy = tgt.y - P.y;
  var dist = Math.hypot(dx, dy) || 1;
  var want = Math.atan2(dy, dx);
  CMP.dist = dist; CMP.tx = tgt.x; CMP.ty = tgt.y; CMP.want = want;
  if(!CMP.on){ CMP.on = true; CMP.ang = want; }
  else {
    var df = want - CMP.ang;                               /* 走最短弧，别转一整圈 */
    while(df > Math.PI) df -= Math.PI * 2;
    while(df < -Math.PI) df += Math.PI * 2;
    CMP.ang += df * 0.16;
  }
  var near = dist < 76;
  var lab = near ? '图纸就在附近' : ('找图纸 · 约 ' + Math.max(1, Math.round(dist / TILE)) + ' 米');
  if(lab !== CMP.lab || near !== CMP.near){
    CMP.lab = lab; CMP.near = near;
    if(el.mmcLab) el.mmcLab.textContent = lab;
    el.mmc.classList.toggle('near', near);
    el.mmc.setAttribute('aria-label', '指南针：' + lab);
  }
  if(el.mmcFloor) el.mmcFloor.textContent = FLOORS[G.floor].tag;

  var fc = el.mmcCv, g = fc.getContext('2d');
  var cx = 120, cy = 120, FR = 90, R = 103;
  g.clearRect(0, 0, 240, 240);
  var t = G.elapsed || 0;
  var pulse = 0.5 + 0.5 * Math.sin(t * (near ? 6.2 : 3.1));

  /* 1) 外圈暖光：离得越近、跳得越急 */
  var halo = g.createRadialGradient(cx, cy, R - 8, cx, cy, 120);
  halo.addColorStop(0, 'rgba(255,196,96,' + (0.10 + (near ? 0.24 : 0.06) * pulse).toFixed(3) + ')');
  halo.addColorStop(1, 'rgba(255,196,96,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, 120, 0, 6.3); g.fill();

  /* 2) 表壳投影 + 黄铜表圈（左上亮、右下暗） */
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(cx, cy + 3, R, 0, 6.3); g.fill();
  var bez = g.createLinearGradient(30, 24, 208, 214);
  bez.addColorStop(0, '#F8DA98'); bez.addColorStop(0.30, '#C99B4C'); bez.addColorStop(0.55, '#8B632A');
  bez.addColorStop(0.78, '#DDB56B'); bez.addColorStop(1, '#68491E');
  g.fillStyle = bez; g.beginPath(); g.arc(cx, cy, R, 0, 6.3); g.fill();
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(22,14,5,.72)'; g.beginPath(); g.arc(cx, cy, R - 0.8, 0, 6.3); g.stroke();
  g.fillStyle = '#0A121B'; g.beginPath(); g.arc(cx, cy, R - 7, 0, 6.3); g.fill();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,236,190,.34)'; g.beginPath(); g.arc(cx, cy, R - 7.4, 0, 6.3); g.stroke();

  /* 3) 表盘：深蓝玻璃径向渐变 + 内阴影 */
  var face = g.createRadialGradient(cx - 20, cy - 26, 4, cx, cy, FR);
  face.addColorStop(0, '#1C3044'); face.addColorStop(0.52, '#0E1A26'); face.addColorStop(1, '#050B11');
  g.fillStyle = face; g.beginPath(); g.arc(cx, cy, FR, 0, 6.3); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, FR, 0, 6.3); g.clip();
  g.lineWidth = 12; g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(cx, cy, FR - 3, 0, 6.3); g.stroke();
  g.restore();

  /* 4) 底纹八角罗盘花 */
  for(var k = 0; k < 8; k++){
    var a = k * Math.PI / 4, len = (k % 2 === 0) ? 56 : 38, wd = (k % 2 === 0) ? 9 : 6;
    g.save(); g.translate(cx, cy); g.rotate(a);
    g.fillStyle = (k % 2 === 0) ? 'rgba(150,190,222,.13)' : 'rgba(150,190,222,.07)';
    g.beginPath(); g.moveTo(0, -len); g.lineTo(wd, 0); g.lineTo(0, len * 0.28); g.lineTo(-wd, 0); g.closePath(); g.fill();
    g.restore();
  }

  /* 5) 刻度：48 格，每 90° 加长加亮 */
  for(var i = 0; i < 48; i++){
    var ang = i * Math.PI / 24;
    var major = i % 12 === 0, mid = i % 6 === 0;
    var r1 = FR - 4, r2 = r1 - (major ? 11 : (mid ? 8 : 4.5));
    g.strokeStyle = major ? 'rgba(255,222,152,.95)' : (mid ? 'rgba(188,214,234,.62)' : 'rgba(150,180,204,.34)');
    g.lineWidth = major ? 2.6 : (mid ? 1.8 : 1.2);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx + Math.sin(ang) * r1, cy - Math.cos(ang) * r1);
    g.lineTo(cx + Math.sin(ang) * r2, cy - Math.cos(ang) * r2);
    g.stroke();
  }
  /* 四方字：北在上（金色），其余三面压暗当底纹 */
  g.textAlign = 'center'; g.textBaseline = 'middle';
  var dirs = [['北', 0, '#F4CF8C', '700 15px "PingFang SC","Microsoft YaHei",sans-serif'],
              ['东', Math.PI / 2, 'rgba(146,178,203,.55)', '600 12px "PingFang SC","Microsoft YaHei",sans-serif'],
              ['南', Math.PI, 'rgba(146,178,203,.55)', '600 12px "PingFang SC","Microsoft YaHei",sans-serif'],
              ['西', Math.PI * 1.5, 'rgba(146,178,203,.55)', '600 12px "PingFang SC","Microsoft YaHei",sans-serif']];
  for(var d = 0; d < dirs.length; d++){
    var da = dirs[d][1];
    g.font = dirs[d][3]; g.fillStyle = dirs[d][2];
    g.fillText(dirs[d][0], cx + Math.sin(da) * 64, cy - Math.cos(da) * 64 + 0.5);
  }

  /* 6) 盘面玻璃高光 */
  g.save(); g.beginPath(); g.arc(cx, cy, FR - 0.5, 0, 6.3); g.clip();
  var sheen = g.createLinearGradient(cx - 60, cy - 86, cx + 26, cy + 18);
  sheen.addColorStop(0, 'rgba(255,255,255,.17)'); sheen.addColorStop(0.42, 'rgba(255,255,255,.03)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.beginPath(); g.ellipse(cx - 20, cy - 48, 66, 38, -0.5, 0, 6.3); g.fill();
  g.restore();

  /* 7) 指针：金头指图纸、蓝尾；针尖上是「图纸」小圆标（保持竖直） */
  var rot = CMP.ang + Math.PI / 2;
  g.save(); g.translate(cx, cy); g.rotate(rot);
  var tg = g.createLinearGradient(0, 4, 0, 44);
  tg.addColorStop(0, '#93B5D0'); tg.addColorStop(1, '#3C5A74');
  g.fillStyle = tg;
  g.beginPath(); g.moveTo(-5.4, 2); g.lineTo(-2.2, 43); g.lineTo(2.2, 43); g.lineTo(5.4, 2); g.closePath(); g.fill();
  g.lineWidth = 1.2; g.strokeStyle = 'rgba(5,11,17,.6)'; g.stroke();
  var hg = g.createLinearGradient(0, -56, 0, 6);
  hg.addColorStop(0, '#FFF2C6'); hg.addColorStop(0.35, '#F7C560'); hg.addColorStop(1, '#C4852A');
  g.fillStyle = hg;
  g.beginPath(); g.moveTo(0, -56); g.lineTo(9.8, -12); g.lineTo(0, 5); g.lineTo(-9.8, -12); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,252,230,.34)'; g.beginPath(); g.moveTo(0, -56); g.lineTo(0, 5); g.lineTo(-9.8, -12); g.closePath(); g.fill();
  g.fillStyle = 'rgba(96,54,10,.22)'; g.beginPath(); g.moveTo(0, -56); g.lineTo(9.8, -12); g.lineTo(0, 5); g.closePath(); g.fill();
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(28,17,4,.75)';
  g.beginPath(); g.moveTo(0, -56); g.lineTo(9.8, -12); g.lineTo(0, 5); g.lineTo(-9.8, -12); g.closePath(); g.stroke();
  g.save();
  g.translate(0, -63); g.rotate(-rot);
  var bgl = g.createRadialGradient(0, 0, 2, 0, 0, 22);
  bgl.addColorStop(0, 'rgba(255,204,108,' + (0.34 + 0.24 * pulse).toFixed(3) + ')');
  bgl.addColorStop(1, 'rgba(255,204,108,0)');
  g.fillStyle = bgl; g.beginPath(); g.arc(0, 0, 22, 0, 6.3); g.fill();
  g.fillStyle = 'rgba(9,15,22,.96)'; g.beginPath(); g.arc(0, 0, 12.6, 0, 6.3); g.fill();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,216,134,' + (0.80 + 0.20 * pulse).toFixed(3) + ')'; g.beginPath(); g.arc(0, 0, 12.6, 0, 6.3); g.stroke();
  g.fillStyle = '#EBF3FA';
  g.beginPath(); g.moveTo(-6.2, -7.8); g.lineTo(2.6, -7.8); g.lineTo(6.2, -4.2); g.lineTo(6.2, 7.8); g.lineTo(-6.2, 7.8); g.closePath(); g.fill();
  g.fillStyle = '#B4CBDD'; g.beginPath(); g.moveTo(2.6, -7.8); g.lineTo(2.6, -4.2); g.lineTo(6.2, -4.2); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(52,96,132,.9)'; g.lineWidth = 1.1; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-3.7, -2.8); g.lineTo(3.3, -2.8); g.moveTo(-3.7, 0.4); g.lineTo(1.2, 0.4); g.moveTo(-3.7, 3.6); g.lineTo(3.1, 3.6); g.stroke();
  g.restore();
  g.restore();

  /* 8) 轴心：黄铜小圆帽 */
  var hub = g.createRadialGradient(cx - 2.6, cy - 3.2, 1, cx, cy, 9.6);
  hub.addColorStop(0, '#FFF4CE'); hub.addColorStop(0.45, '#E0B15A'); hub.addColorStop(1, '#7A541D');
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(cx, cy + 1.2, 9.8, 0, 6.3); g.fill();
  g.fillStyle = hub; g.beginPath(); g.arc(cx, cy, 9.1, 0, 6.3); g.fill();
  g.lineWidth = 1.3; g.strokeStyle = 'rgba(28,17,4,.72)'; g.beginPath(); g.arc(cx, cy, 9.1, 0, 6.3); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.72)'; g.beginPath(); g.arc(cx - 2.4, cy - 2.8, 1.8, 0, 6.3); g.fill();
}

function drawPrinters(ctx){
  for(var i = 0; i < FURN.length; i++){
    var f = FURN[i];
    if(f.t !== 'printer') continue;
    var vv = furnVis(f);
    var x0 = f.x * TILE + vv.ox, y0 = f.y * TILE + vv.oy, Ht = vv.H, pw = vv.w, pd = vv.d;
    var cx0 = projX(x0 + pw / 2, y0 + pd / 2) - cam.x, cy0 = y0 + pd / 2 - cam.y;
    var on = 0.5 + Math.sin(G.elapsed * 3.1 + i * 1.7) * 0.34;
    /* 控制面板排灯：就在机顶右前方那条面板上，绿光一闪一闪（位置跟视觉盒走） */
    var lv = pd - 4.1, lu = pw * 0.60;
    var lx0 = projX(x0 + lu, y0 + lv) - cam.x, ly0 = y0 + lv - Ht - cam.y;
    var gr = Math.max(13, pw * 0.62);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(lx0, ly0, 1, lx0, ly0, gr);
    g.addColorStop(0, 'rgba(102,228,162,' + (0.34 * on).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(102,228,162,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx0, ly0, gr, 0, 6.3); ctx.fill();
    /* 出纸托盘里那张纸，顶上一道反光 */
    var pv = pd * 0.63, ppx = projX(x0 + pw / 2, y0 + pv) - cam.x, ppy = y0 + pv - Ht - cam.y;
    var phw = pw * 0.30, pdh = phw * SX;
    ctx.fillStyle = 'rgba(255,255,246,' + (0.08 + on * 0.08).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(ppx - phw, ppy - pdh * 0.55); ctx.lineTo(ppx + phw, ppy + pdh * 0.55);
    ctx.lineTo(ppx + phw, ppy + pdh * 0.55 + pdh * 0.62); ctx.lineTo(ppx - phw, ppy - pdh * 0.55 + pdh * 0.62);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    if(G.state === 'play' || G.state === 'winning'){
      var d = Math.hypot(P.x - (x0 + pw / 2), P.y - (y0 + pd / 2));
      if(d < 78){
        var rrx = pw * 0.86;
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(150,225,190,' + (d < 66 ? 0.55 : 0.3) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(cx0, cy0 + 2, rrx + Math.sin(G.elapsed * 3) * 1.6, rrx * 0.57 + Math.sin(G.elapsed * 3) * 1.0, 0, 0, 6.3); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 10px -apple-system,"PingFang SC",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(178,241,208,.92)';
        ctx.fillText('存档', cx0, cy0 - Ht - pd / 2 - 10);
        ctx.restore();
      }
    }
  }
}

function drawPuzzles(ctx){
  function PP(x, y, lift){ return [projX(x, y) - cam.x, y - cam.y - (lift || 0)]; }
  /* 总闸箱：还亮着一颗红灯，凑近才能看清「总闸」两个字（挂在墙上，按投影抬到半空） */
  if(!G.fused && G.floor === 0){
    var blink = 0.42 + Math.sin(G.elapsed * 3.4) * 0.28;
    var fp = PP(FUSE.px, FUSE.py, 17);
    ctx.save();
    ctx.translate(fp[0], fp[1]);
    ctx.fillStyle = 'rgba(17,23,30,.94)';
    ctx.strokeStyle = 'rgba(150,178,200,.6)';
    ctx.lineWidth = 2;
    ctx.fillRect(-15, -15, 30, 32);
    ctx.strokeRect(-15, -15, 30, 32);
    ctx.fillStyle = 'rgba(242,169,59,' + blink.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(0, -8, 3, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(150,178,200,.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(9, 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 12); ctx.stroke();
    ctx.font = 'bold 9px -apple-system,"PingFang SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(198,214,230,.85)';
    ctx.fillText('总闸', 0, -20);
    ctx.restore();
  }
  var sp = (G.state === 'play' && !G.hiding) ? hideSpot() : null;
  if(sp){
    var spq = PP(sp.x, sp.y, 0);
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = 'rgba(130,190,215,.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(spq[0], spq[1], 27 + Math.sin(G.elapsed * 3) * 2, 15 + Math.sin(G.elapsed * 3) * 1.2, 0, 0, 6.3); ctx.stroke();
    ctx.restore();
  }
  for(var i = 0; i < PUZZLES.length; i++){
    var pz = PUZZLES[i];
    if(G.solved[pz.id]) continue;
    if((pz.floor || 0) !== G.floor) continue;
    if(pz.gate && !G.hasKey && Math.hypot(P.x - (35.5 * TILE), P.y - (24.6 * TILE)) > 220) continue;
    var qx, qy;
    if(pz.gate){
      /* 校门：标记挂在门楣上方（门高 46，再往上留 24） */
      qx = projX(35.5 * TILE, 25 * TILE) - cam.x;
      qy = 25 * TILE - cam.y - 46 - 34;
    }else{
      /* 标记浮在家具顶面上方：按压在下面的家具高度抬起来，不再贴在台面中间 */
      var lfz = 0, ftz = Math.floor(pz.py / TILE), fuz = Math.floor(pz.px / TILE);
      for(var fzi = 0; fzi < FURN.length; fzi++){
        var fzq = FURN[fzi];
        if(FURN_H[fzq.t] && fuz >= fzq.x && fuz < fzq.x + fzq.w && ftz >= fzq.y && ftz < fzq.y + fzq.h) lfz = Math.max(lfz, FURN_H[fzq.t]);
      }
      var qp = PP(pz.px, pz.py, lfz ? lfz + 15 : 15);
      qx = qp[0]; qy = qp[1];
    }
    var jamming = (G.jam[pz.id] || 0) > 0;
    var col = jamming ? '224,90,69' : '242,169,59';
    var pulse = 0.55 + Math.sin(G.elapsed * 2.2 + i * 1.7) * 0.28;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(qx, qy, 2, qx, qy, pz.gate ? 78 : 50);
    g.addColorStop(0, 'rgba(' + col + ',' + (0.2 * pulse) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(qx, qy, pz.gate ? 78 : 50, 0, 6.3); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(qx, qy);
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
  /* v178：pk 现在是「开闸进度」：0 = 关闸（默认状态，整层几乎全黑），1 = 开闸（整层灯全亮） */
  var pk = (G.powerK == null ? 0 : G.powerK);
  /* 关闸时把整屏压到 0.94（只有手电那一束和身边一小圈是亮的）；开闸后掉到 0.30 —— 一切变得明亮 */
  var darkA = 0.94 - 0.72 * pk;
  lx.fillStyle = 'rgba(3,6,10,' + darkA.toFixed(3) + ')';
  lx.fillRect(0, 0, vw, vh);
  lx.globalCompositeOperation = 'destination-out';

  /* v203：下面所有"挖亮"的图形都用世界坐标 + 地面投影矩阵来画（光斑跟着斜俯视压成斜椭圆） */
  lx.save();
  lx.setTransform(dpr, 0, SX * dpr, dpr, -cam.x * dpr, -cam.y * dpr);

  /* 走过的记忆：关闸时只留一层很淡的轮廓（认得路，但看不清）；开闸后才有余力看清全貌 */
  lx.globalAlpha = 0.20 + 0.45 * pk;
  lx.drawImage(exploredCv, 0, 0);
  lx.globalAlpha = 1;

  var lit = P.light && P.bat > 0;
  var bgk = lit ? batGlowK() : 1;   /* v225：低电时身体周围那圈和环境光也跟着变弱 */
  var px = P.x, py = P.y;
  var hideK = G.hiding ? 0.42 : 1;   /* 躲进去以后，能看见的那一小块也缩掉 */

  /* v178：跟着人物走的那一圈遮罩——以人为圆心的柔光（人物在哪，这块亮区就在哪）。 */
  var ambR = ((lit ? 178 * (0.86 + 0.14 * bgk) : 146) * (0.55 + 0.45 * hideK)) + 86 * pk;
  var ambA = ((lit ? 0.62 * (0.76 + 0.24 * bgk) : 0.50) * (0.72 + 0.28 * hideK)) + 0.10 * pk;
  var amb = lx.createRadialGradient(px, py, 10, px, py, Math.max(2, ambR));
  amb.addColorStop(0, 'rgba(0,0,0,' + Math.min(0.92, ambA).toFixed(3) + ')');
  amb.addColorStop(0.52, 'rgba(0,0,0,' + (ambA * 0.55).toFixed(3) + ')');
  amb.addColorStop(1, 'rgba(0,0,0,0)');
  lx.fillStyle = amb;
  lx.beginPath(); lx.arc(px, py, Math.max(2, ambR), 0, 6.3); lx.fill();

  var R = (lit ? 118 * (0.86 + 0.14 * bgk) : 78) * hideK;
  var g = lx.createRadialGradient(px, py, 6, px, py, R);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.6, 'rgba(0,0,0,.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lx.fillStyle = g;
  /* 身周这一圈也按墙挡：贴着墙站，光不会漏进隔壁房间（世界坐标，交给投影矩阵） */
  var ap = fanPoints(P.x, P.y, P.face, Math.PI - 0.002, R, 44);
  fanPath(lx, px, py, ap);
  lx.fill();

  /* 手电：唯一真正「照亮」的那一束（多层柔边挖洞，边缘不再是一刀切的三角形） */
  if(lit){
    var reach = 315 * hideK * (0.74 + 0.26 * bgk), sp = 0.56 * (G.hiding ? 0.62 : 1);
    var bc = BEAMCACHE;
    var wo = bc ? [bc.ox, bc.oy] : [P.x, P.y];
    var ga = 0.46 + 0.54 * bgk;   /* v225：低电时光锥挖出的亮区也变浅 */
    var gc = lx.createRadialGradient(wo[0], wo[1], 20, wo[0], wo[1], reach);
    gc.addColorStop(0, 'rgba(0,0,0,' + (0.98 * ga).toFixed(3) + ')');
    gc.addColorStop(0.5, 'rgba(0,0,0,' + (0.93 * ga).toFixed(3) + ')');
    gc.addColorStop(0.8, 'rgba(0,0,0,' + (0.58 * ga).toFixed(3) + ')');
    gc.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = gc;
    softFan(lx, wo[0], wo[1], P.face, sp * 1.22, reach, 44, 9, 1.5, wo[0], wo[1], 0, 0);
  }

  /* 走廊应急灯：关闸时几乎不发光（只留一丝丝微光）；开闸后整排都亮 */
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var flick = 0.7 + Math.sin(G.elapsed * (1.7 + i * 0.4) + i) * 0.22 + (Math.random() < 0.03 ? -0.35 : 0);
    var lwx = (L.x + 0.5) * TILE, lwy = (L.y + 0.5) * TILE;
    var lxp = projX(lwx, lwy) - cam.x, lyp = lwy - cam.y;
    if(lxp < -140 || lyp < -140 || lxp > vw + 140 || lyp > vh + 140) continue;
    var lr = 96 + 52 * pk;
    var lA = clamp(flick, 0, 1) * (0.05 + 0.93 * pk);
    if(lA <= 0.02) continue;
    var gg = lx.createRadialGradient(lwx, lwy, 2, lwx, lwy, lr + 22);
    gg.addColorStop(0, 'rgba(0,0,0,' + lA.toFixed(3) + ')');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = gg;
    lx.beginPath(); lx.arc(lwx, lwy, lr, 0, 6.3); lx.fill();
  }

  /* 它自带一小圈光，你才能在黑里认出它 */
  var hx = projX(AI.x, AI.y) - cam.x, hy = AI.y - cam.y;
  if(hx > -80 && hy > -80 && hx < vw + 80 && hy < vh + 80){
    var hg = lx.createRadialGradient(AI.x, AI.y, 2, AI.x, AI.y, 68);
    hg.addColorStop(0, 'rgba(0,0,0,.55)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = hg;
    lx.beginPath(); lx.arc(AI.x, AI.y, 68, 0, 6.3); lx.fill();
  }
  lx.restore();

  lx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(lightCv, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* 有电时头顶那排灯是亮的：整屏一层很淡的暖光雾，灯下再亮一圈 */
function drawPowerHaze(ctx, cxx, cyy){
  var pk = (G.powerK == null ? 1 : G.powerK);
  if(pk <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var g = ctx.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, 'rgba(255,240,216,' + (0.062 * pk).toFixed(3) + ')');
  g.addColorStop(0.55, 'rgba(255,236,212,' + (0.040 * pk).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(206,222,240,' + (0.022 * pk).toFixed(3) + ')');
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  for(var i = 0; i < LAMPS.length; i++){
    var L = LAMPS[i];
    var x = projX((L.x + 0.5) * TILE, (L.y + 0.5) * TILE) - cxx, y = (L.y + 0.5) * TILE - cyy;
    if(x < -200 || y < -200 || x > vw + 200 || y > vh + 200) continue;
    var rg = ctx.createRadialGradient(x, y, 8, x, y, 200);
    rg.addColorStop(0, 'rgba(255,242,214,' + (0.10 * pk).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.ellipse(x, y + 10, 200, 150, 0, 0, 6.3); ctx.fill();
  }
  ctx.restore();
}

function drawWarm(ctx, cxx, cyy){
  var px = projX(P.x, P.y) - cxx, py = P.y - cyy;
  var lit = P.light && P.bat > 0;
  var pk2 = (G.powerK == null ? 1 : G.powerK);
  var g = ctx.createRadialGradient(px, py, 6, px, py, lit ? 250 : 90);
  g.addColorStop(0, lit ? ('rgba(255,222,168,' + (0.055 + 0.03 * pk2).toFixed(3) + ')')
                        : ('rgba(150,175,200,' + (0.03 + 0.02 * pk2).toFixed(3) + ')'));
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
  var x = projX(figure.x, figure.y) - cxx, y = figure.y - cyy;
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1) * 0.55;
  ctx.fillStyle = '#05080c';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 10, 26, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - 20, 7, 0, 6.3); ctx.fill();
  ctx.restore();
}

function drawVignette(ctx){
  /* v178：暗角不再钉在屏幕正中——它跟着人物走（聚焦人物的移动遮罩），人在哪，视野中心就在哪；
     处决 / 结算这类没有「当前人物位置」的状态才退回屏幕中心 */
  var vcx = vw / 2, vcy = vh / 2;
  if(G.state === 'play' || G.state === 'winning' || G.state === 'quiz' || G.state === 'paused'){
    vcx = projX(P.x, P.y) - cam.x; vcy = P.y - cam.y;
  }
  var g = ctx.createRadialGradient(vcx, vcy, Math.min(vw, vh) * 0.30, vcx, vcy, Math.max(vw, vh) * 0.84);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,.24)');
  g.addColorStop(1, 'rgba(0,0,0,.72)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  if(G.tension > 0.35){
    ctx.fillStyle = 'rgba(120,24,16,' + (G.tension - 0.35) * 0.22 + ')';
    ctx.fillRect(0, 0, vw, vh);
  }
  /* 伤势：红只从边缘往里压，中间留着看得清路。挨完还有心跳似的起伏 */
  var hurt = P.hurt || 0;
  if(G.iframes > 0){
    var beat = 0.5 + 0.5 * Math.sin(G.elapsed * 8.5);
    hurt = Math.min(1, hurt + (0.05 + beat * 0.11) * (G.iframes / 2.8));
  }
  if(hurt > 0.01){
    /* 拉成椭圆，四周都吃到红，中央留一块干净的可视区 */
    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(1, vh / vw);
    var rr = vw * 0.74;
    var hv = Math.pow(hurt, 0.6);           /* 抬一下低档，第一道伤就能看出来 */
    var rg = ctx.createRadialGradient(0, 0, vw * 0.17, 0, 0, rr);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(0.55, 'rgba(146,22,14,' + (0.26 * hv).toFixed(3) + ')');
    rg.addColorStop(0.82, 'rgba(178,20,10,' + (0.58 * hv).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(202,16,8,' + (0.94 * hv).toFixed(3) + ')');
    ctx.fillStyle = rg;
    ctx.fillRect(-vw, -vw, vw * 2, vw * 2);
    ctx.restore();
  }
  drawPantMask(ctx);
}

/* v225：气喘吁吁时的黄色呼吸遮罩——四周往中间压的黄，跟着喘气（0.70s 一圈，和 pant 动作同拍）一收一放，中间留出看得清路的一块 */
function drawPantMask(ctx){
  var k = G.pantK || 0;
  if(k <= 0.01) return;
  var beat = 0.5 + 0.5 * Math.sin(G.elapsed * 8.976);
  var amp = k * (0.50 + 0.50 * beat);
  ctx.save();
  ctx.fillStyle = 'rgba(255,204,58,' + (0.075 * amp).toFixed(3) + ')';
  ctx.fillRect(0, 0, vw, vh);
  ctx.translate(vw / 2, vh / 2);
  ctx.scale(1, vh / vw);
  var rr = vw * 0.78;
  var g = ctx.createRadialGradient(0, 0, vw * 0.22, 0, 0, rr);
  g.addColorStop(0, 'rgba(255,214,70,0)');
  g.addColorStop(0.56, 'rgba(250,190,44,' + (0.17 * amp).toFixed(3) + ')');
  g.addColorStop(0.82, 'rgba(252,176,34,' + (0.40 * amp).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(255,166,24,' + (0.72 * amp).toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(-vw, -vw, vw * 2, vw * 2);
  ctx.restore();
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
  if(!el.chipCard) return;   /* v226：左上角 meters（觉条 + 粉笔数字）整块撤掉——条类 HUD 清零；粉笔支数只在按住瞄准时显示（触屏：粉笔键正上方；键鼠/手柄：角色头顶） */
  el.chipCard.classList.toggle('on', G.hasCard);
  el.chipKey.classList.toggle('on', G.hasKey);
  el.clock.textContent = fmtTime(G.elapsed);
  if(el.chipFloor) el.chipFloor.textContent = FLOORS[G.floor] ? FLOORS[G.floor].tag : '1F';
  var away = AI.floor !== G.floor;
  if(el.chipAI){
    var stTxt = {patrol:'巡逻', investigate:'循声', search:'搜索', chase:'追你', sweep:'逐屋查', sweepWalk:'上楼梯', sweepOff:'查房'}[AI.state] || '巡逻';
    var hAd = powerAdapt();
    var daz = !away && G.fused && AI.dazzleT > 0;
    var adp = !away && G.fused && !daz && hAd < 0.999;   /* v180：开闸后她还在适应灯光——面板上看得见进度 */
    if(daz) stTxt = '被灯晃到';
    else if(adp) stTxt = '适应灯光 ' + Math.round(hAd * 100) + '%';
    el.chipAI.textContent = away ? ('她：' + (AI.floor > G.floor ? '楼上' : '楼下')) : '她：' + stTxt;
    el.chipAI.classList.toggle('chase', !away && AI.state === 'chase');
    el.chipAI.classList.toggle('alert', !away && (AI.state === 'investigate' || AI.state === 'search' || AI.state === 'sweep' || AI.state === 'sweepWalk'));
    el.chipAI.classList.toggle('dazzle', !!(daz || adp));
  }
  drawMinimap();
  drawCompass();                                         /* v227：没有平面图时同一格位显示指南针 */
  syncStance();

  var h = '', pz = null, sp = null;
  if(G.state === 'play' || G.state === 'winning'){
    if(G.hiding) h = 'E 起身（' + (HIDE[G.hideKind] ? HIDE[G.hideKind].label : '藏着') + '）' + (hideOk(G.hideKind) ? '' : ' · 灯全亮，藏不住了');
    else if(stairDir() !== 0){
      var sq = G.floor + stairDir();
      h = (stairDir() > 0 ? 'E 上楼 → ' : 'E 下楼 → ') + FLOORS[sq].tag + ' ' + FLOORS[sq].name;
    }
    else if(G.climbing) h = '正在拉开门闩……';
    else if(onGate()){
      if(!G.hasKey) h = '门锁着：先拿校门钥匙';
      else if((G.jam.gate || 0) > 0) h = '门禁锁死了，' + Math.ceil(G.jam.gate) + ' 秒后才能按';
      else h = 'E 解 ' + QUIZ.n + ' 题，开门出去';
    }
    if(!h){
      var prn = printerNear();
      if(prn) h = 'E 存档 · 打印机（' + fmtTime(G.elapsed) + '）';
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
    if(!h && !G.fused && G.floor === 0 && nearPoint(FUSE.px, FUSE.py, FUSE.r)){
      h = G.hasFuse ? 'E 装上保险丝、合上总闸：全楼灯亮、校门通电（她会看得更远）' : '闸刀箱缺一根保险丝——二楼档案室的配电柜';
    }
    if(!h && P.crouch) h = coarsePointer() ? '蹲行：脚步没声，但走得慢（把左侧开关往上推到「走」起身）' : '蹲行：脚步没声，但走得慢（松开 Ctrl / C 起身）';
    if(!h){
      for(var hi = 0; hi < GHOSTS.length; hi++){
        if(GHOSTS[hi].lookT > 0){
          h = GHOSTS[hi].litLure
            ? '它被手电的光引过来了 —— 别一直照着，趁它转圈时绕过去'
            : '它被声音引走了 —— 趁现在过走廊';
          break;
        }
      }
    }
    if(!h && nearLockedDoor() && !G.doorOpen) h = G.hasCard ? 'E 刷卡开门' : '门锁着，先找门禁卡';
    if(!h){
      var stn = nearestStash();
      if(stn) h = 'E 拉开' + stn.label;
    }
    if(!h){
      var it = nearestItem();
      if(it) h = 'E 拾取' + (it.t === 'battery' ? '电池' : '粉笔');
    }
    if(!h){
      sp = hideSpot();
      if(sp) h = 'E 躲进' + HIDE[sp.kind].label;
      else if(G.fused){
        sp = hideSpot(true);
        if(sp && !hideOk(sp.kind)) h = '灯全亮着：' + HIDE[sp.kind].label + '藏不住了';
      }
    }
  }
  if(!h && G.state === 'play'){
    if(!G.hasCard) h = '目标：1F 教导处抽屉（答题取门禁卡）';
    else if(!G.hasKey) h = '目标：1F 门卫室保险柜（答题取钥匙）';
    else if(!G.fused && !G.hasFuse) h = '目标：2F 档案室配电柜（答题取保险丝）';
    else if(!G.fused) h = '目标：1F 楼梯间：把保险丝装进闸刀箱、合闸开灯（在闸刀箱边按 E）';
    else h = '目标：1F 校门（答题开锁，出去）';
  }
  /* 手机上没有 E 键，把开头的 "E " 换成"点互动"；手柄在用时换成手柄的 X 键说法（v221 起互动＝X） */
  if(h && coarsePointer()) h = h.replace(/^E /, '点「互动」');
  else if(h && usingPad()){
    h = h.replace(/^E /, 'X ');
    h = h.replace(/按 E/g, '按 X');
    h = h.replace('松开 Ctrl / C 起身', '再按 Y 切回走');
  }
  if(el.hint.textContent !== h){
    el.hint.textContent = h;
    el.hint.classList.toggle('show', !!h);
  }
  /* v212：有东西可以互动时，右下角互动主键金色脉冲（像技能亮了） */
  if(el.bAct) el.bAct.classList.toggle('hot', !!(h && coarsePointer() && h.indexOf('点「互动」') === 0));
}

var toastTimer = null, toastHold = 0;
function toast(text, secs, pri){
  if(!el.toast) return;
  /* 优先级：存档这种"一定要看见"的提示，别被远处的脚步声顶掉 */
  if(!pri && Date.now() < toastHold) return;
  if(pri) toastHold = Date.now() + 1500;
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ el.toast.classList.remove('show'); }, (secs || 3) * 1000);
}

/* ================= 小工具 ================= */
/* ================= 触屏手柄布局（局外可调） =================
   joy/btn = 摇杆与按键的直径；jx/jy = 摇杆离左（或右）下角的内缩；
   bx/by = 按键区离右（或左）下角的内缩；lefty = 左手模式；inv = 左右反向（个别机型兜底） */
var CTRL_KEY = 'esc_ctrl_v1';
var CTRL_DEF = {joy:132, btn:58, jx:14, jy:26, bx:12, by:20, lefty:0, inv:0};
var CTRL = null;

function ctrlClamp(v, lo, hi){ return v < lo ? lo : (v > hi ? hi : v); }
function ctrlLoad(){
  var d = {}, k;
  for(k in CTRL_DEF) d[k] = CTRL_DEF[k];
  try{
    var raw = JSON.parse(localStorage.getItem(CTRL_KEY) || 'null');
    if(raw && typeof raw === 'object'){
      for(k in CTRL_DEF){
        if(raw[k] == null) continue;
        var v = +raw[k];
        if(isFinite(v)) d[k] = v;
      }
    }
  }catch(e){}
  d.joy = ctrlClamp(d.joy, 84, 172); d.btn = ctrlClamp(d.btn, 42, 82);
  d.jx = ctrlClamp(d.jx, 0, 90); d.jy = ctrlClamp(d.jy, 0, 120);
  d.bx = ctrlClamp(d.bx, 0, 90); d.by = ctrlClamp(d.by, 0, 140);
  d.lefty = d.lefty ? 1 : 0; d.inv = d.inv ? 1 : 0;
  CTRL = d;
  return d;
}
function ctrlSave(){ try{ localStorage.setItem(CTRL_KEY, JSON.stringify(CTRL)); }catch(e){} }
function applyCtrl(){
  if(!CTRL) ctrlLoad();
  var t = el.touch;
  if(t){
    t.style.setProperty('--joy', CTRL.joy + 'px');
    t.style.setProperty('--tb', CTRL.btn + 'px');
    t.classList.toggle('lefty', !!CTRL.lefty);   /* v212：左手模式整组按键镜像到左下 */
  }
  if(el.joyzone){
    el.joyzone.style.left = CTRL.lefty ? 'auto' : 'calc(' + CTRL.jx + 'px + env(safe-area-inset-left))';
    el.joyzone.style.right = CTRL.lefty ? 'calc(' + CTRL.jx + 'px + env(safe-area-inset-right))' : 'auto';
    el.joyzone.style.bottom = 'calc(' + CTRL.jy + 'px + env(safe-area-inset-bottom))';
  }
  if(el.tbtns){
    el.tbtns.style.left = CTRL.lefty ? 'calc(' + CTRL.bx + 'px + env(safe-area-inset-left))' : 'auto';
    el.tbtns.style.right = CTRL.lefty ? 'auto' : 'calc(' + CTRL.bx + 'px + env(safe-area-inset-right))';
    el.tbtns.style.bottom = 'calc(' + CTRL.by + 'px + env(safe-area-inset-bottom))';
  }
  refreshCtrlPanel();
}
function refreshCtrlPanel(){
  if(!CTRL || !el.cJoy) return;
  var rows = [['cJoy', 'joy'], ['cBtn', 'btn'], ['cJx', 'jx'], ['cJy', 'jy'], ['cBx', 'bx'], ['cBy', 'by']];
  for(var i = 0; i < rows.length; i++){
    var inp = el[rows[i][0]], lb = el[rows[i][0] + 'V'];
    if(inp) inp.value = CTRL[rows[i][1]];
    if(lb) lb.textContent = CTRL[rows[i][1]];
  }
  if(el.cLefty) el.cLefty.classList.toggle('on', !!CTRL.lefty);
  if(el.cInv) el.cInv.classList.toggle('on', !!CTRL.inv);
  /* 小屏预览：同一套数值按比例缩小画一遍。v212：矮屏（preview 框会被媒体查询压矮）按框高自动缩，别让躲闪/摇杆顶出框 */
  var boxH = (el.padPreview && el.padPreview.clientHeight) || 150;
  var sc = Math.min(0.42, (boxH - 32) / Math.max(CTRL.joy, CTRL.btn * 2.385, 1));
  if(el.pvJoy){
    var d = Math.round(CTRL.joy * sc);
    el.pvJoy.style.width = d + 'px'; el.pvJoy.style.height = d + 'px';
    el.pvJoy.style.left = CTRL.lefty ? 'auto' : Math.round(CTRL.jx * 0.7) + 'px';
    el.pvJoy.style.right = CTRL.lefty ? Math.round(CTRL.jx * 0.7) + 'px' : 'auto';
    el.pvJoy.style.bottom = Math.round(CTRL.jy * 0.5 + 14) + 'px';
  }
  if(el.pvBtns){
    var b = Math.round(CTRL.btn * sc);
    el.pvBtns.style.setProperty('--b', b + 'px');   /* v212：预览 = 大主键 + 两个附键，按同一套比例缩放 */
    el.pvBtns.classList.toggle('lefty', !!CTRL.lefty);
    el.pvBtns.style.left = CTRL.lefty ? Math.round(CTRL.bx * 0.7) + 'px' : 'auto';
    el.pvBtns.style.right = CTRL.lefty ? 'auto' : Math.round(CTRL.bx * 0.7) + 'px';
    el.pvBtns.style.bottom = Math.round(CTRL.by * 0.5 + 14) + 'px';
  }
}
function openCtrl(){
  applyCtrl();
  showOverlay('ovCtrl');
  try{ el.ovCtrl.scrollTop = 0; }catch(e){}
  refreshCtrlPanel();   /* v212：面板显示出来后再量一次预览框高度（隐藏时 clientHeight=0） */
}
function ctrlReset(){
  var k;
  for(k in CTRL_DEF) CTRL[k] = CTRL_DEF[k];
  ctrlSave();
  applyCtrl();
  toast('手柄恢复默认了。', 2.2);
}

/* ================= 横版锁定 =================
   Web 里没法真的"锁死"屏幕方向：能申请就申请（全屏 + Screen Orientation API），
   申请不到的机型就用竖屏挡板——竖着的时候整个画面盖住、游戏冻住，转回横屏自动继续。 */
function isPortraitView(){ return window.innerHeight > window.innerWidth + 6; }
function lockScreenOrientation(){
  try{
    if(screen.orientation && screen.orientation.lock){
      var pr = screen.orientation.lock('landscape');
      if(pr && pr.catch) pr.catch(function(){});
    }
  }catch(e){}
}
function lockLandscape(){
  try{
    var d = document.documentElement;
    var req = d.requestFullscreen || d.webkitRequestFullscreen;
    if(req && !document.fullscreenElement && !document.webkitFullscreenElement){
      var r = req.call(d);
      if(r && r.then) r.then(lockScreenOrientation).catch(function(){});
      else lockScreenOrientation();
    }else{
      lockScreenOrientation();
    }
  }catch(e){}
}
function syncOrientation(){
  var hot = G.state === 'play' || G.state === 'winning' || G.state === 'exec';
  var block = hot && isPortraitView() && coarsePointer() && el.touch && !el.touch.hidden;
  G.rotHold = !!block;
  if(el.ovRotate) el.ovRotate.classList.toggle('show', !!block);
  if(el.touch) el.touch.style.opacity = block ? '0' : '';
}

function coarsePointer(){
  /* 只在真正的手持设备上挂手柄：PC 有 hover + 精细指针，一律不显示 */
  var q = (location.search || '');
  if(/[?&]touch=1/.test(q)) return true;
  if(/[?&]touch=0/.test(q)) return false;
  var m = window.matchMedia;
  if(!m) return false;
  var coarse = m('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !m('(hover: hover)').matches);
  var fine = m('(hover: hover) and (pointer: fine)').matches;
  return !!coarse && !fine;
}

/* v176：现在是不是在用手柄（手柄在线、且不是手机触屏）。
   底部提示 / 暂停面板 / 键位面板 / 答题选项目牌都按它切，不再拿鼠键文案糊弄手柄玩家。 */
function usingPad(){ return !!(PAD.on && !coarsePointer()); }
function syncDeviceUI(){
  var p = usingPad();
  if(el.ovKeys) el.ovKeys.classList.toggle('padmode', p);
  if(el.pauseKeysKb) el.pauseKeysKb.style.display = p ? 'none' : '';
  if(el.pauseKeysPad) el.pauseKeysPad.style.display = p ? '' : 'none';
  if(el.btnKeysClose) el.btnKeysClose.textContent = p ? '知道了（B）' : '知道了（H）';
  if(el.quizTip) el.quizTip.textContent = p ? '按 A B X Y 选。一整组答完才判对错。' : '按 1 2 3 4 选。一整组答完才判对错。';
  if(el.homePad) el.homePad.hidden = !p;                        /* v178：首页也认手柄——接上就亮手柄提示 */
  if(G.state === 'menu'){ try{ refreshHome(); }catch(e){} }     /* 首页里「按 E / 按 X 存档」的文案跟着设备换 */
  if(!p && padNav.sig){ try{ padMenuClear(); }catch(e){} }      /* 拔了手柄就把选中环去掉 */
}
function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
/* 慢慢转向：不瞬移，每帧最多转 rate*dt 弧度 */
function turnToward(o, target, rate, dt){
  var d = angDiff(target, o.face || 0), m = rate * dt;
  o.face = (o.face || 0) + (Math.abs(d) <= m ? d : (d > 0 ? m : -m));
  o.face = Math.atan2(Math.sin(o.face), Math.cos(o.face));
}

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

/* 调试口子：给内部手动验流程用，也给 assets/teacher-gate.js 的老师测试入口用。
   只是一个引用集合，本身不会自动跑任何流程；入口要输对老师密码才打得开。 */
(function(){
  window.__esc = {
    G:G, P:P, AI:AI, QUIZ:QUIZ, PUZZLES:PUZZLES, HIDE:HIDE, SND:SND,
    in:function(k, v){ input[k] = v; }, inputRef:function(){ return input; },
    solid:function(tx, ty){ return !!(solidGrid && solidGrid[ty * 40 + tx]); },
    pad:function(){ return PAD; },
    floor:function(f){ changeFloor(f); },
    rooms:function(){ return ROOMS; }, roomAt:function(tx, ty){ return roomAt(tx, ty); },
    items:function(){ return items; },
    stashes:function(){ return STASH; },
    cam:function(){ return cam; }, vp:function(){ return {w:vw, h:vh, dpr:dpr}; },
    interact:function(){ interact(); },
    tp:function(tx, ty){ G.fade = 0; P.x = (tx + 0.5) * TILE; P.y = (ty + 0.5) * TILE; },
    card:function(){ G.hasCard = true; G.doorOpen = true; G.doorK = 0; updateHud(); },
    /* 自测用：把铁门摆到某个开启进度（冻结，方便逐帧截图） */
    dk:function(v){ G.doorOpen = false; G.doorK = v; },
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
    fuse:function(){ G.fused = true; G.powerK = 1; G.powerT = 999; AI.dazzleT = 0; updateHud(); },
    power:function(t){ G.powerT = t; updateHud(); },
    adapt:function(){ return +powerAdapt().toFixed(3); },
    dazzle:function(){ return +AI.dazzleT.toFixed(2); },
    dodge:function(){ P.dashCd = 0; doDodge(); },
    dash:function(){ var d = P.dash; return d ? {dx:+d.dx.toFixed(2), dy:+d.dy.toFixed(2), back:!!d.back, anim:d.anim, yi:d.yi, flip:!!d.flip, t:+d.t.toFixed(3), dist:+d.dist.toFixed(1), moved:+d.moved.toFixed(1)} : null; },
    face:function(){ return +P.face.toFixed(3); },
    trail:function(){ return DASH_TRAIL; },
    /* v196：粉笔瞄准自测口 */
    aim:function(){ return AIM; }, shots:function(){ return SHOTS; }, rest:function(){ return CHALK_REST; },
    ray:function(a, m){ return rayDist(P.x, P.y, a, m || 600); }, mouse:function(){ return {x:+MOUSE.x.toFixed(1), y:+MOUSE.y.toFixed(1), t:+MOUSE.t.toFixed(2), on:MOUSE.on}; },
    chalkDown:function(s){ chalkAimStart(s || 'kb'); }, chalkUp:function(s){ chalkAimRelease(s || 'kb'); },
    light:function(v){ P.light = v === undefined ? !P.light : !!v; syncStance(); },
    diff:function(k){ QUIZ.hard = k; G.hard = k; },
    ai:function(st){ AI.state = st; AI.peeking = null; AI.peekT = 0; AI.path = []; AI.sight = 0; AI.lostT = 0; if(st === 'search') AI.waitT = 0.12; },
    ghosts:function(){ return GHOSTS; },
    dean:function(){ return DEAN; },
    deanStab:function(){ DEAN.state = 'stabWind'; DEAN.stabT = 0; DEAN.path = []; DEAN.face = Math.atan2(P.y - DEAN.y, P.x - DEAN.x); },
    deanExec:function(){ startExec('dean'); },
    safe:function(){ return SAFE_SPOT; },
    reveal:function(){ exploredCx.fillStyle = 'rgba(236,244,252,0.46)'; exploredCx.fillRect(0, 0, WW, WH); },
    los:function(ax, ay, bx, by){ return hasLOS(ax, ay, bx, by); },   /* 自测用：两点之间有没有被墙挡 */
    info:function(){ return { ai:AI.state, sight:+AI.sight.toFixed(2), peeking:AI.peeking, peekKey:AI.peekKey, power:G.fused, pk:+(G.powerK||0).toFixed(2), adapt:+powerAdapt().toFixed(2), dazzle:+(AI.dazzleT||0).toFixed(2), winded:!!G.winded, sta:+P.sta.toFixed(1), crouch:P.crouch, run:P.run, noise:P.noise, spotted:G.spotted, peeks:Object.keys(G.peeks).length, litT:+(AI.litT||0).toFixed(2), bat:+P.bat.toFixed(1), batLow:+(G.batLowK||0).toFixed(2), glow:(P.light && P.bat > 0) ? +batGlowK().toFixed(2) : 0, pantK:+(G.pantK||0).toFixed(2) }; },
    start:startGame,
    exec:startExec,
    ghost:function(ctx, k, o){ drawGhost(ctx, k, o); },
    ghostside:function(ctx, k, o, dir){ drawGhostSide(ctx, k, o, dir); },
    pfront:function(ctx){ drawPlayer(ctx); },
    h3d:HERO3D,
    g3d:GHOST3D,
    gx3d:GHOST3D_EXEC,
    d3d:DEAN3D,
    dx3d:DEAN3D_EXEC,
    r3d:ROBE3D,
    pside:function(ctx, dir, ph, run, crouch){
      ctx.save(); ctx.translate(0, 0); drawPlayerSide(ctx, dir||1, ph||0, !!run, !!crouch); ctx.restore();
    },
    /* 首页 / 存档 / 胜利：给自动化测试留的口子 */
    home:goHome,
    cont:continueGame,
    saves:function(){ openSaves(); return true; },
    win:function(sec){ if(sec !== undefined) G.elapsed = sec; winGame(); },
    run:function(){ return getRun(); },
    ctrl:function(){ return {CTRL:CTRL, el:{cLefty:!!el.cLefty, cJoy:!!el.cJoy, pvJoy:!!el.pvJoy}}; },
    plans:function(){ return G.plans; },
    giveplan:function(f){ G.plans[f === undefined ? G.floor : f] = 1; updateHud(); },
    compass:function(){ return {on:!!(CMP.show && el.mmc && !el.mmc.hidden && el.hud && !el.hud.hidden), ang:+CMP.ang.toFixed(3), want:+CMP.want.toFixed(3), dist:+CMP.dist.toFixed(1),
      target:[+CMP.tx.toFixed(1), +CMP.ty.toFixed(1)], label:el.mmcLab ? el.mmcLab.textContent : '', near:!!CMP.near,
      mapOn:!!(el.mm && !el.mm.hidden && el.hud && !el.hud.hidden), mmcHidden:el.mmc ? el.mmc.hidden : true,
      floor:el.mmcFloor ? el.mmcFloor.textContent : '', px:+P.x.toFixed(1), py:+P.y.toFixed(1)}; },
    hurt:function(k, w){ hitPlayer(k || 'chase', w || 'ghost'); },
    free:function(tx, ty){ return canBeAt((tx + 0.5) * TILE, (ty + 0.5) * TILE); },
    heal:function(){ G.hits = 0; P.hurt = 0; G.iframes = 0; updateHud(); },
    printers:function(){
      var out = [];
      for(var i = 0; i < FURN.length; i++) if(FURN[i].t === 'printer') out.push([FURN[i].x, FURN[i].y, roomAt(FURN[i].x, FURN[i].y)]);
      return out;
    }
  };
})();})();
