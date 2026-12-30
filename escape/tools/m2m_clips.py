#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 Mesh2Motion / Quaternius 的人形动画 GLB（CC0）烘成引擎 17 骨的逐帧欧拉角。
用法：m2m_clips.py <anim目录> --out escape/assets/models/clips.json
       --take walk=walk --take crouch=crouch-walk ...
"""
import sys, os, json, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig2char, clipbake

def bake_one(path, fps, maxf):
    js, bin_ = rig2char.read_glb(path)
    names = [n.get('name', '') for n in js['nodes']]
    depth = {}
    def _walk(i, d):
        depth[i] = d
        for c in js['nodes'][i].get('children', []):
            _walk(c, d + 1)
    for r in js['scenes'][0]['nodes']:
        _walk(r, 0)
    joints = js['skins'][0]['joints'] if js.get('skins') else list(range(len(js['nodes'])))
    tracks = clipbake.bake(js, bin_, joints, depth, rig2char.bone_of,
                           rig2char.PARENT_OF, rig2char.PIVOT, names, None,
                           fps=fps, max_frames=maxf)
    return tracks

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dir')
    ap.add_argument('--out', required=True)
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--maxf', type=int, default=64)
    ap.add_argument('--take', action='append', default=[])
    a = ap.parse_args()
    takes = []
    for t in a.take:
        k, v = t.split('=')
        takes.append((k, v))
    out = {}
    if os.path.exists(a.out):
        out = json.load(open(a.out))
    for key, fname in takes:
        p = os.path.join(a.dir, fname + '.glb')
        tr = bake_one(p, a.fps, a.maxf)
        if not tr:
            print('!! %s 无动画' % fname); continue
        name, frames = list(tr.items())[0]
        out[key] = frames
        print('%-8s <- %-14s %2d 帧' % (key, name, len(frames)))
    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print('写入 %s %d KB, 片段 %s' % (a.out, os.path.getsize(a.out)//1024, list(out.keys())))

if __name__ == '__main__':
    main()
