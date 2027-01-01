#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
站点守卫：把"按老结构写到根目录"的提交自动归位。

背景
----
站点结构是「根目录 = 游戏大厅，游戏本体在 bjsc/」。
但自动迭代流程仍按老结构往根目录写：
    index.html            游戏入口
    assets/app.js        游戏主程序
    assets/style.css     样式
它并不知道自己在顶掉大厅，而且游戏在根目录还缺 art/（940 张图），
页面会白屏或满屏裂图。

本脚本在每次推送后运行：
1) 若根目录 index.html 不是大厅（没有 SITE:LOBBY 标记）→ 认为被游戏入口顶掉了，
   把它挪进 bjsc/index.html（保留它这次的新代码），再把大厅放回根目录。
2) 若根目录出现 assets/ art/ videos/ saves/ → 逐个文件覆盖进 bjsc/ 对应目录后删掉根目录那份，
   保证只有 bjsc/ 一份真身，不产生两份会分叉的副本。
3) 什么都没发生 → 静默退出（正常发版）。

用法：python3 .github/scripts/site_guard.py   （在仓库根目录执行）
退出码：0 正常（无论是否改动）；1 出错
"""

import os
import shutil
import subprocess
import sys


def repo_root():
    """优先问 git，退化到脚本相对位置（.github/scripts/.. -> 仓库根）。"""
    try:
        out = subprocess.check_output(['git', 'rev-parse', '--show-toplevel'],
                                      stderr=subprocess.DEVNULL)
        return out.decode('utf-8').strip()
    except Exception:
        return os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


ROOT = repo_root()
LOBBY_SRC = os.path.join(ROOT, 'site', 'lobby.html')
GAME_DIR = 'bjsc'
MARK = 'SITE:LOBBY'
# 老结构可能写在根目录的这些目录，统一并进 bjsc/
# 注意：根目录 assets/ 是 cards/escape/runner 等游戏共用的账号门/全屏/离线/老师权限公共库（被 /assets/... 引用），
# 不能当成老结构并入 bjsc/ 后删掉，否则全站这些页面会 404。
LEGACY_DIRS = ['art', 'videos', 'saves']

changed = []


def read(path):
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        return f.read()


def write(path, text):
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def is_lobby(path):
    return os.path.isfile(path) and MARK in read(path)


def merge_dir(src, dst):
    """把 src 里每个文件覆盖进 dst（保留 dst 里 src 没有的文件），然后删掉 src。"""
    os.makedirs(dst, exist_ok=True)
    count = 0
    for name in sorted(os.listdir(src)):
        s = os.path.join(src, name)
        d = os.path.join(dst, name)
        if os.path.isdir(s):
            count += merge_dir(s, d)
        else:
            shutil.copy2(s, d)
            count += 1
    shutil.rmtree(src)
    return count


def main():
    if not os.path.isfile(LOBBY_SRC):
        print('!! 找不到大厅正本 site/lobby.html，跳过守卫')
        return 1

    lobby_text = read(LOBBY_SRC)
    root_index = os.path.join(ROOT, 'index.html')
    game_index = os.path.join(ROOT, GAME_DIR, 'index.html')

    # ---- 1. 根目录入口被游戏顶掉 ----
    if os.path.isfile(root_index) and not is_lobby(root_index):
        text = read(root_index)
        # 只有确实是游戏入口才接手，避免误伤别人放的其它页面
        if 'assets/app.js' in text or '边境守城' in text:
            os.makedirs(os.path.join(ROOT, GAME_DIR), exist_ok=True)
            shutil.copy2(root_index, game_index)
            changed.append('根目录 index.html（游戏入口）→ 归位到 %s/index.html' % GAME_DIR)
            print('· 根目录入口是游戏页，已归位到 %s/index.html' % GAME_DIR)
        else:
            print('· 根目录 index.html 不是游戏页也不是大厅，保持原样不动')
            return 0

    # ---- 2. 大厅必须是根目录入口 ----
    if not os.path.isfile(root_index) or read(root_index) != lobby_text:
        write(root_index, lobby_text)
        changed.append('根目录 index.html ← 用 site/lobby.html 恢复大厅')
        print('· 已把大厅恢复到根目录')

    # ---- 3. 老结构的资源目录并进 bjsc/ ----
    for d in LEGACY_DIRS:
        src = os.path.join(ROOT, d)
        if not os.path.isdir(src):
            continue
        n = merge_dir(src, os.path.join(ROOT, GAME_DIR, d))
        changed.append('根目录 %s/（%d 个文件）→ 并入 %s/%s/' % (d, n, GAME_DIR, d))
        print('· 根目录 %s/ 已并入 %s/%s/（%d 个文件）' % (d, GAME_DIR, d, n))

    if changed:
        print('--- 本次归位 ---')
        for c in changed:
            print('  ' + c)
    else:
        print('· 结构正常，无需处理')
    return 0


if __name__ == '__main__':
    sys.exit(main())
