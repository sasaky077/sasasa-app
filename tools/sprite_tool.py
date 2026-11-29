#!/usr/bin/env python3
"""
ZERAPHIA RPG キャラ画像ツール

  1) 変換（生成した画像 → ゲーム用のNPC立ち絵）
     python sprite_tool.py normalize 生成画像.png --id 39
       → chara_39_down_idle.webp（512×512・背景透過・足元 y=480・エリと同じ背の高さ）
     背の高さを少し変えたい時：--scale 1.05（5%大きく）/ --scale 0.95（5%小さく）
     出力先を変える時：--out rpg/images/

  3) 歩行シート（3行×3列）→ ゲーム用12枚
     python sprite_tool.py sheet 歩行シート.png --id 3 [--scale 1.05] --out rpg/images/
       1行目＝正面、2行目＝後ろ、3行目＝左向き。列は 立ち／歩き1／歩き2
       → chara_03_{down,up,left,right}_{idle,walk1,walk2}.webp（右向きは左向きを反転して作る）
       向きごとに「立ち」の背をそろえ、歩きは同じ倍率で縮める（歩きの上下の揺れが残る）
       歩きの2コマが同じような絵の時：--walk2 mirror（正面・後ろは反転で反対の足を作る）
                                     --walk2 same  （2コマとも同じ絵）
       2コマのうち良いほうを元にする：--use-walk 2

  4) 1コマだけ差し替え（GPTで直したコマを、手本のコマと同じ大きさ・位置にそろえる）
     python sprite_tool.py frame 直した絵.png --like rpg/images/chara_05_down_walk1.webp --out rpg/images/chara_05_down_walk2.webp

  2) 並べて確認（エリの横に並べて、頭身・大きさが合っているか見る）
     python sprite_tool.py lineup rpg/images/chara_03_down_idle.webp rpg/images/chara_39_down_idle.webp
       → lineup.png（ゲーム内と同じ縮尺・足元をそろえて並べる。青線＝エリの頭の高さ）
     エリの画像の場所が違う時：--player rpg/images/chara_01_down_idle.webp

  必要なもの：Python 3 と Pillow・numpy（pip install pillow numpy）
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# ---- ゲーム側の表示ルール（rpg/rpg.js の SPRITE と同じ） ----
CANVAS = 512            # NPC画像の大きさ
FOOT_Y = 480            # NPC画像の足元の位置
NPC_DRAW = 272          # NPCを画面に描く大きさ（512px → 272px）
PLAYER_DRAW = 218       # 主人公を画面に描く大きさ（500px → 218px）
PLAYER_FOOT = 0.93      # 主人公画像の足元の位置（高さに対する割合）
# 画面上でエリと同じ背の高さ（約186px）になるNPC画像内の高さ
TARGET_HEIGHT = 350


def load_rgba(path):
    im = Image.open(path)
    im.load()
    return im.convert("RGBA")


def has_real_alpha(im):
    """背景がきちんと透明になっているか。ふちが半透明（GPTがよく出す）の時は False＝背景を抜き直す。"""
    a = np.array(im.getchannel("A"))
    if (a < 250).mean() <= 0.02:
        return False
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    if (border > 24).mean() > 0.05:
        return False
    # キャラの周りにもやが残っていないか（透明でも不透明でもない画素が多すぎないか）
    return ((a > 24) & (a < 170)).mean() < 0.08


def remove_white_background(im, tol=14):
    """周りの背景（白〜うすい灰色）だけを透過にする（キャラの中の白は残す）。
    背景の色は画像のふちから測るので、真っ白でない背景（生成り・うすい灰色）にも対応する。"""
    if im.mode == "RGBA":
        al = np.array(im.getchannel("A"))
        if (al < 250).mean() > 0.02:
            # 半透明のもやがかかった背景（GPTがよく出す）：透明度で切り分ける。
            # 外側からつながっている「透明度170未満」を背景として消し、キャラの縁は透明度に合わせてなめらかに
            m = Image.fromarray(np.pad(al < 170, 1, constant_values=True).astype(np.uint8) * 255, "L").copy()
            ImageDraw.floodfill(m, (0, 0), 128)
            bgm = (np.array(m)[1:-1, 1:-1] == 128)
            na = np.where(bgm, 0, np.clip((al.astype(np.float32) - 150) / 90.0, 0, 1) * 255)
            na = np.where(~bgm & (al >= 170), np.maximum(na, al), na)
            arr = np.array(im)
            arr[..., 3] = na.astype(np.uint8)
            return Image.fromarray(arr, "RGBA")
        im = im.convert("RGB")
    rgb = np.array(im.convert("RGB")).astype(np.int16)
    h, w = rgb.shape[:2]
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bgc = np.median(border, axis=0)
    dist = np.abs(rgb - bgc).max(axis=2)
    # 背景にムラがある時（GPTのうすい灰色の背景など）は、ふちのムラに合わせて許容範囲を広げる（最大28）
    bd = np.abs(border - bgc).max(axis=1)
    tol = int(min(28, max(tol, np.percentile(bd, 98) + 4)))
    near_bg = dist <= tol
    # 1px の背景色の枠を足して、外側からつながっている部分だけを背景とみなす
    mask = Image.fromarray(np.pad(near_bg, 1, constant_values=True).astype(np.uint8) * 255, "L").copy()  # copy：numpy と共有のままだと塗れない
    ImageDraw.floodfill(mask, (0, 0), 128)
    bg = (np.array(mask)[1:-1, 1:-1] == 128)
    alpha = np.where(bg, 0, 255).astype(np.float32)
    # 縁のにじみをなめらかに抜く（背景から2pxの帯だけ）
    band = np.array(Image.fromarray((bg * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(5))) > 0
    band &= ~bg
    edge_a = np.clip((dist.astype(np.float32) - tol * 0.5) / 60.0, 0, 1) * 255
    alpha = np.where(band, np.minimum(alpha, edge_a), alpha)
    a = alpha / 255.0
    out = rgb.astype(np.float32)
    safe = np.maximum(a, 1e-3)[..., None]
    out = np.clip((out - bgc[None, None, :] * (1 - a[..., None])) / safe, 0, 255)  # 背景色が混ざった色を元に戻す
    res = np.dstack([out, alpha]).astype(np.uint8)
    return Image.fromarray(res, "RGBA")


def content_bbox(im, thr=24):
    a = np.array(im.getchannel("A"))
    m = a > thr
    rows = np.where(m.sum(axis=1) >= 2)[0]   # 1px のゴミは無視
    cols = np.where(m.sum(axis=0) >= 2)[0]
    if not len(rows) or not len(cols):
        raise ValueError("キャラが見つかりませんでした（全部透明？）")
    return cols[0], rows[0], cols[-1] + 1, rows[-1] + 1


def normalize(path, out_path, scale=1.0, height=TARGET_HEIGHT):
    im = load_rgba(path)
    if not has_real_alpha(im):
        im = remove_white_background(im)
    x0, y0, x1, y1 = content_bbox(im)
    char = im.crop((x0, y0, x1, y1))
    th = max(8, round(height * scale))
    s = th / char.height
    tw = max(1, round(char.width * s))
    if tw > CANVAS - 8:  # 横に広すぎる時は横幅に合わせる
        s = (CANVAS - 8) / char.width
        tw, th = CANVAS - 8, max(8, round(char.height * s))
        print(f"  ※横幅が広いので少し小さくしました：{path}")
    if th > FOOT_Y - 4:
        s = (FOOT_Y - 4) / char.height
        tw, th = max(1, round(char.width * s)), FOOT_Y - 4
        print(f"  ※背が高すぎるので上が切れないよう縮めました：{path}")
    char = char.resize((tw, th), Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.alpha_composite(char, ((CANVAS - tw) // 2, FOOT_Y - th))
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    canvas.save(out_path, "WEBP", quality=92, method=6)
    shown = round(th * NPC_DRAW / CANVAS)
    print(f"✓ {out_path}  （画面での背の高さ 約{shown}px／エリは約186px）")


def _bands(profile, n, min_gap):
    """profile（各行/列に何かあるか）から、空白で区切られた n 個の帯を探す。うまくいかなければ均等割り。"""
    L = len(profile)
    runs, start, gap = [], None, 0
    for i, v in enumerate(profile):
        if v:
            if start is None:
                start = i
            gap = 0
            end = i
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                runs.append((start, end + 1)); start = None
    if start is not None:
        runs.append((start, end + 1))
    runs = [r for r in runs if r[1] - r[0] > L * 0.05]   # 小さなゴミは無視
    if len(runs) == n:
        return runs
    return [(round(L * k / n), round(L * (k + 1) / n)) for k in range(n)]


def split_sheet(im):
    if not has_real_alpha(im):
        im = remove_white_background(im)
    a = np.array(im.getchannel("A")) > 24
    H, W = a.shape
    rows = _bands(a.sum(axis=1) >= 2, 3, max(4, H // 120))
    cells = []
    for (y0, y1) in rows:
        band = a[y0:y1]
        cols = _bands(band.sum(axis=0) >= 2, 3, max(4, W // 120))
        cells.append([im.crop((x0, y0, x1, y1)) for (x0, x1) in cols])
    return cells


def sheet(path, cid, out_dir, scale=1.0, height=TARGET_HEIGHT, walk2="keep", use_walk=1):
    im = load_rgba(path)
    cells = split_sheet(im)
    dirs, anims = ["down", "up", "left"], ["idle", "walk1", "walk2"]
    crops = {}
    for r, d in enumerate(dirs):
        for c, an in enumerate(anims):
            cell = cells[r][c]
            x0, y0, x1, y1 = content_bbox(cell)
            crops[(d, an)] = cell.crop((x0, y0, x1, y1))
    # 歩きの2コマ目の作り方（GPTは2コマを同じような足で描きがちなため）
    #  keep  : シートのまま
    #  same  : 2コマとも同じ絵（idle→歩き→idle→歩き で歩いて見える。左右反転のちらつきなし）
    #  mirror: 正面・後ろは1コマ目を左右反転して反対の足にする。横向きは same と同じ
    if walk2 != "keep" or use_walk != 1:
        for d in dirs:
            src = crops[(d, f"walk{use_walk}")]
            crops[(d, "walk1")] = src
            if walk2 == "mirror" and d in ("down", "up"):
                crops[(d, "walk2")] = src.transpose(Image.FLIP_LEFT_RIGHT)
            elif walk2 in ("same", "mirror"):
                crops[(d, "walk2")] = src
    # 向きごとに「立ち」の背の高さをそろえる（GPTは横向きだけ大きく描くことがあるため）。
    # 同じ向きの歩き2コマは、その向きの「立ち」と同じ倍率にする（上下の揺れが残る）
    target = max(8, round(height * scale))
    scales = {d: target / crops[(d, "idle")].height for d in dirs}
    os.makedirs(out_dir, exist_ok=True)
    report = []
    for (d, an), ch in crops.items():
        s = scales[d]
        # 歩きのコマだけ極端に小さく描かれている時は、立ちの98%までそろえる（向きを変えずに縮んで見えるのを防ぐ）
        if an != "idle" and ch.height * s < target * 0.97:
            s = target * 0.98 / ch.height
            print(f"  ※{d}_{an} が小さく描かれていたので、立ちに近い大きさにそろえました")
        tw, th = max(1, round(ch.width * s)), max(1, round(ch.height * s))
        if th > FOOT_Y - 4 or tw > CANVAS - 8:
            k = min((FOOT_Y - 4) / th, (CANVAS - 8) / tw)
            tw, th = max(1, round(tw * k)), max(1, round(th * k))
            print(f"  ※{d}_{an} が大きすぎるので縮めました")
        sm = ch.resize((tw, th), Image.LANCZOS)
        canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
        canvas.alpha_composite(sm, ((CANVAS - tw) // 2, FOOT_Y - th))
        name = f"chara_{int(cid):02d}_{d}_{an}.webp"
        canvas.save(os.path.join(out_dir, name), "WEBP", quality=92, method=6)
        if d == "left":
            canvas.transpose(Image.FLIP_LEFT_RIGHT).save(
                os.path.join(out_dir, f"chara_{int(cid):02d}_right_{an}.webp"), "WEBP", quality=92, method=6)
        report.append(f"{d}_{an}:{round(th * NPC_DRAW / CANVAS)}px")
    print(f"✓ chara_{int(cid):02d} の12枚を {out_dir} に書き出しました（画面での背：{' '.join(report)}）")
    # 確認用：12枚を4行×3列に並べた画像
    prev = Image.new("RGB", (CANVAS * 3 // 2, CANVAS * 4 // 2), (236, 232, 222))
    for r, d in enumerate(["down", "up", "left", "right"]):
        for c, an in enumerate(anims):
            f = Image.open(os.path.join(out_dir, f"chara_{int(cid):02d}_{d}_{an}.webp")).resize((CANVAS // 2, CANVAS // 2), Image.LANCZOS)
            prev.paste(f, (c * CANVAS // 2, r * CANVAS // 2), f)
    pv = os.path.join(out_dir, f"chara_{int(cid):02d}_sheet_check.png")
    prev.save(pv)
    print(f"✓ 確認用：{pv}")


def fit_frame(path, like, out_path):
    """GPTで直した1コマを、手本（同じキャラの別のコマ）と同じ背の高さ・足元・横位置で書き出す。"""
    ref = load_rgba(like)
    rx0, ry0, rx1, ry1 = content_bbox(ref)
    im = load_rgba(path)
    if not has_real_alpha(im):
        im = remove_white_background(im)
    x0, y0, x1, y1 = content_bbox(im)
    ch = im.crop((x0, y0, x1, y1))
    s = (ry1 - ry0) / ch.height
    ch = ch.resize((max(1, round(ch.width * s)), max(1, round(ch.height * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", ref.size, (0, 0, 0, 0))
    cx = (rx0 + rx1) // 2
    canvas.alpha_composite(ch, (cx - ch.width // 2, ry1 - ch.height))
    canvas.save(out_path, "WEBP", quality=92, method=6)
    print(f"✓ {out_path}（{like} と同じ大きさ・位置）")


def find_font(size):
    for f in ["/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
              "/System/Library/Fonts/Hiragino Sans GB.ttc",
              "C:/Windows/Fonts/meiryo.ttc", "C:/Windows/Fonts/msgothic.ttc",
              "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"]:
        if os.path.exists(f):
            try:
                return ImageFont.truetype(f, size)
            except Exception:
                pass
    return ImageFont.load_default()


def place(im, draw_size, foot_ratio):
    s = draw_size / im.width
    sm = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    return sm, foot_ratio * im.height * s


def lineup(paths, player, out_path):
    cell, base, H = 160, 290, 330
    items = []
    if player and os.path.exists(player):
        items.append((player, "エリ（基準）", True))
    else:
        print("※エリの画像が見つからないので、基準なしで並べます（--player で場所を指定）")
    items += [(p, os.path.splitext(os.path.basename(p))[0], False) for p in paths]
    out = Image.new("RGB", (cell * len(items), H), (236, 232, 222))
    d = ImageDraw.Draw(out)
    font = find_font(13)
    erie_top = None
    for i, (p, label, is_player) in enumerate(items):
        im = load_rgba(p)
        if not has_real_alpha(im):
            im = remove_white_background(im)
        if is_player:
            sm, foot = place(im, PLAYER_DRAW * im.width / 500, PLAYER_FOOT)
        else:
            sm, foot = place(im, NPC_DRAW * im.width / CANVAS, FOOT_Y / CANVAS)
        x = i * cell + cell // 2 - sm.width // 2
        y = round(base - foot)
        out.paste(sm, (x, y), sm)
        try:
            bx0, by0, _, _ = content_bbox(sm)
            top = y + by0
            if is_player:
                erie_top = top
            d.text((i * cell + 8, base + 8), f"{label}\n背 {round(base - top)}px", fill=(60, 50, 40), font=font)
        except ValueError:
            d.text((i * cell + 8, base + 8), label, fill=(60, 50, 40), font=font)
    d.line([(0, base), (out.width, base)], fill=(190, 70, 70))
    if erie_top is not None:
        d.line([(0, erie_top), (out.width, erie_top)], fill=(70, 120, 200))
    out.save(out_path)
    print(f"✓ {out_path}")


def main():
    ap = argparse.ArgumentParser(description="ZERAPHIA RPG キャラ画像ツール")
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("normalize", help="生成画像をゲーム用のNPC立ち絵に変換")
    n.add_argument("inputs", nargs="+")
    n.add_argument("--id", help="キャラ番号（例 39 → chara_39_down_idle.webp）。複数画像の時は使えない")
    n.add_argument("--out", default=".", help="出力フォルダ（既定：今のフォルダ）")
    n.add_argument("--scale", type=float, default=1.0, help="背の高さの倍率（例 1.05）")
    sh = sub.add_parser("sheet", help="歩行シート（3行×3列）をゲーム用12枚に分ける")
    sh.add_argument("input")
    sh.add_argument("--id", required=True, help="キャラ番号（例 3）")
    sh.add_argument("--out", default=".", help="出力フォルダ")
    sh.add_argument("--scale", type=float, default=1.0, help="背の高さの倍率（長身は 1.05）")
    sh.add_argument("--walk2", choices=["keep", "same", "mirror"], default="keep",
                    help="歩き2コマ目：keep=シートのまま / same=1コマ目と同じ / mirror=正面・後ろは全身を反転")
    sh.add_argument("--use-walk", type=int, choices=[1, 2], default=1, help="元にする歩きのコマ（シートの2列目=1、3列目=2）")
    fr = sub.add_parser("frame", help="GPTで直した1コマを、手本のコマと同じ大きさ・位置で書き出す")
    fr.add_argument("input")
    fr.add_argument("--like", required=True, help="手本にするコマ（例 rpg/images/chara_05_down_walk1.webp）")
    fr.add_argument("--out", required=True, help="書き出すファイル（例 rpg/images/chara_05_down_walk2.webp）")
    l = sub.add_parser("lineup", help="エリの横に並べて確認画像を作る")
    l.add_argument("inputs", nargs="+")
    l.add_argument("--player", default="rpg/images/chara_01_down_idle.webp", help="エリの画像")
    l.add_argument("-o", "--output", default="lineup.png")
    a = ap.parse_args()

    if a.cmd == "normalize":
        if a.id and len(a.inputs) > 1:
            sys.exit("--id は画像1枚の時だけ使えます")
        for p in a.inputs:
            name = f"chara_{int(a.id):02d}_down_idle.webp" if a.id else os.path.splitext(os.path.basename(p))[0] + "_npc.webp"
            normalize(p, os.path.join(a.out, name), a.scale)
    elif a.cmd == "frame":
        fit_frame(a.input, a.like, a.out)
    elif a.cmd == "sheet":
        sheet(a.input, a.id, a.out, a.scale, walk2=a.walk2, use_walk=a.use_walk)
    else:
        lineup(a.inputs, a.player, a.output)


if __name__ == "__main__":
    main()
