#!/usr/bin/env python3
"""把《边境守城》的题库导出成独立 JS，供站内其它游戏复用。

守城的题目以 `const QUESTIONS = [ ... ];` 直接内联在 bjsc/assets/app.js 里，
不做二次加工、不手抄——这里读原文、解析 JSON、按 escape 的短字段重新序列化，
保证两边永远是同一份数据、同一套答案。

用法（在仓库根目录）：
    python3 tools/export_questions.py

输出：
    escape/assets/questions.js   window.ESCAPE_QUESTIONS = [...]

字段映射（守城 → 短字段）：
    科目→s  年级→g  单元→u  题干→q  选项A-D→a/b/c/d  答案→k  解析→e  难度→lv
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "bjsc", "assets", "app.js")
OUT = os.path.join(ROOT, "escape", "assets", "questions.js")


def main():
    with open(SRC, encoding="utf-8") as fh:
        src = fh.read()
    head = "const QUESTIONS = ["
    i = src.find(head)
    if i < 0:
        sys.exit("没在 bjsc/assets/app.js 里找到 QUESTIONS 数组，守城那边结构可能改了")
    j = src.find("];", i)
    raw = json.loads(src[i + len("const QUESTIONS = "): j + 1])

    out = []
    for q in raw:
        out.append({
            "s": q["科目"], "g": q["年级"], "u": q.get("单元", ""),
            "q": q["题干"], "a": q["选项A"], "b": q["选项B"],
            "c": q["选项C"], "d": q["选项D"],
            "k": q["答案"], "e": q.get("解析", ""), "lv": q["难度"],
        })

    banner = ("/* 题库：从《边境守城》bjsc/assets/app.js 的 QUESTIONS 原样导出"
              "（{} 道，同一份数据、同一套答案）\n"
              "   字段：s 科目 / g 年级 / u 单元 / q 题干 / a-d 选项 / k 答案 / e 解析 / lv 难度\n"
              "   守城改题库后，在仓库根目录跑 python3 tools/export_questions.py 重新导出 */\n"
              ).format(len(out))
    body = "window.ESCAPE_QUESTIONS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(banner + body)
    print("导出 {} 道 → {} （{:.0f} KB）".format(len(out), os.path.relpath(OUT, ROOT), len((banner + body).encode()) / 1024))


if __name__ == "__main__":
    main()
