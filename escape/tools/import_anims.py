#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把一堆 Mixamo 动作 zip / dae 一次性收进 clips.json。

用法：
    python3 escape/tools/import_anims.py <文件夹或zip> [...] [--out clips.json] [--dry]

做的事：
  1. 递归解压（支持 zip 套 zip），把所有 .dae 摊平到一个临时目录
  2. 按文件名关键词归类到 idle / walk / run / attack / float
  3. 打包成 dae2clip 的 --map，一次转完并合并进 clips.json
  4. 打印清单：认出来的、认不出来的（认不出来的要人指定归类，脚本不动它）

设计原则：名字对不上就停下来问人，不猜。骨架基准差异由 dae2clip 的
"每段自己的第 0 帧做基准"处理，所以混着不同来源的动作也不会翻跟头。
"""
import os, re, sys, json, shutil, zipfile, subprocess, tempfile, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# 关键词 -> 引擎里的片段名。顺序有意义：先匹配到的赢。
RULES = [
    ('float',  ['float', 'hover', 'levitat', 'flyin', 'drift', 'glide', 'suspend']),
    ('attack', ['attack', 'punch', 'slash', 'stab', 'strike', 'swing', 'shoot', 'cast']),
    ('crawl',  ['crawling', 'crawl']),
    ('crouch', ['crouch', 'sneaking', 'sneak', 'crouchedwalking']),
    ('run',    ['running', 'jog', 'sprint', 'dash', 'charge', 'run']),
    ('walk',   ['walking', 'walk', 'creep', 'stride']),
    ('idle',   ['idle', 'breath', 'wait', 'zombieidle']),
]
# 顺序有讲究：'walking up the stairs' 里也有 walking，先按具体动作判，
# 判不出才落到通用词 */
SKIP = ['stairs', 'ladder', 'door', 'death', 'dying', 'dodge', 'jump',
        'stunned', 'tripping', 'injured', 'react', 'thriller', 'pose', 'pack']


def unzip_all(src, dst):
    """把 src（zip 或目录）里的所有 .dae 摊到 dst，返回路径列表"""
    found = []

    def eat(path, depth=0):
        if depth > 3:
            return
        try:
            with zipfile.ZipFile(path) as z:
                z.extractall(os.path.join(dst, 'x%d_%s' % (depth, os.path.basename(path)[:12])))
                inner = os.path.join(dst, 'x%d_%s' % (depth, os.path.basename(path)[:12]))
            for r, _, fs in os.walk(inner):
                for f in fs:
                    p = os.path.join(r, f)
                    if f.lower().endswith('.zip'):
                        eat(p, depth + 1)
                    elif f.lower().endswith('.dae'):
                        found.append(p)
        except zipfile.BadZipFile:
            pass

    if os.path.isdir(src):
        for r, _, fs in os.walk(src):
            for f in fs:
                p = os.path.join(r, f)
                if f.lower().endswith('.zip'):
                    eat(p)
                elif f.lower().endswith('.dae'):
                    found.append(p)
    else:
        eat(src)
    return found


def classify(dae_path):
    """按文件名（含父目录名）判片段名，判不出返回 None"""
    raw = dae_path.replace('\\', '/')
    stems = [os.path.splitext(os.path.basename(raw))[0]]
    stems.append(os.path.basename(os.path.dirname(raw)))
    for s in stems:
        s = s.lower()
        s = re.sub(r'[^a-z0-9]+', ' ', s)          # "Zombie Idle" -> "zombie idle"
        flat = s.replace(' ', '')
        for k in SKIP:
            if k in flat:
                return None                        # 明确不用的（楼梯/开门/死亡/受击）
        for name, keys in RULES:
            for k in keys:
                if k in flat:
                    return name
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src', nargs='+', help='文件夹或 zip')
    ap.add_argument('--out', default=os.path.join(ROOT, 'assets', 'models', 'clips.json'))
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--max', type=int, default=48)
    ap.add_argument('--dry', action='store_true', help='只归类不写文件')
    a = ap.parse_args()

    tmp = tempfile.mkdtemp(prefix='anim_')
    daes = []
    for s in a.src:
        daes += unzip_all(s, tmp)
    daes = sorted(set(daes))
    if not daes:
        print('没找到任何 .dae，检查一下输入')
        return

    hit, miss = {}, []
    for d in daes:
        n = classify(d)
        if n:
            # 同名片段只留第一条（避免 idle 被后面某条覆盖）
            hit.setdefault(n, d)
        else:
            miss.append(d)

    print('=== 认出 %d 条，未归类 %d 条 ===' % (len(hit), len(miss)))
    for n in ['idle', 'walk', 'run', 'attack', 'float', 'crouch', 'crawl']:
        print('  %-7s %s' % (n, os.path.basename(hit[n]) if n in hit else '（这次没有，沿用旧的）'))
    for m in miss:
        print('  ? 无法归类: %s' % os.path.relpath(m, tmp))

    if a.dry or not hit:
        shutil.rmtree(tmp, ignore_errors=True)
        return

    mp = ','.join('%s:%s' % (p, n) for n, p in hit.items())
    cmd = [sys.executable, os.path.join(HERE, 'dae2clip.py'),
           '--map', mp, '--fps', str(a.fps), '--max', str(a.max),
           '--merge', a.out, '--out', a.out]
    print('-> 转换中 …')
    r = subprocess.run(cmd, capture_output=True, text=True)
    print(r.stdout.rstrip() or r.stderr[-800:])
    shutil.rmtree(tmp, ignore_errors=True)
    print('\n提醒：clips.json 只是源；引擎运行时读的是烘进模型里的副本，'
          '所以还要重跑 dae2char 把新片段烘进 m_ghost.js / m_student.js')


if __name__ == '__main__':
    main()
