"""歩きの動きを確認するGIFを作る： python walk_preview.py rpg/images 5 -o walk_05.gif"""
import argparse, os
from PIL import Image, ImageDraw
ap=argparse.ArgumentParser(); ap.add_argument('folder'); ap.add_argument('id',type=int); ap.add_argument('-o','--output',default=None)
ap.add_argument('--label',default=''); a=ap.parse_args()
seq=['idle','walk1','idle','walk2']; dirs=['down','left','up','right']; S=256
frames=[]
for k in range(len(seq)*3):
    an=seq[k%4]; fr=Image.new('RGB',(S*4,S+20),(236,232,222)); d=ImageDraw.Draw(fr)
    for i,dr in enumerate(dirs):
        im=Image.open(os.path.join(a.folder,f'chara_{a.id:02d}_{dr}_{an}.webp')).convert('RGBA').resize((S,S),Image.LANCZOS)
        fr.paste(im,(i*S,0),im); d.text((i*S+6,S+4),f'{dr} {an}',fill=(80,70,60))
    if a.label: d.text((S*4-120,4),a.label,fill=(160,40,40))
    frames.append(fr)
out=a.output or f'walk_{a.id:02d}.gif'
frames[0].save(out,save_all=True,append_images=frames[1:],duration=160,loop=0)
print('✓',out)
