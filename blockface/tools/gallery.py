import sys,json,math; SID=sys.argv[1]; sys.path.insert(0,'tools'); sys.argv=['x','pieces_raw.json']
import match as M
from PIL import Image, ImageDraw
T=json.load(open('templates_raw.json'))
sid=SID
ts=[t for t in T['templates'] if t['style']==sid]
S=2; cw=100*S//1; im=Image.new('RGB',(9*cw,4*cw+40),'white'); d=ImageDraw.Draw(im)
cols=[(230,60,60),(60,120,230),(40,160,90),(200,140,20),(150,70,200),(20,160,170),(220,90,160),(120,120,120)]
for k,t in enumerate(ts):
    ox=(k%9)*cw+10; oy=(k//9)*cw+10
    d.text((ox,oy),t['char'],fill='black')
    for j,q in enumerate(t['pieces']):
        pc=M.PIECES[q['piece']]; pts=M.orient(pc['pts'],pc['w'],pc['h'],q['rot'],q['flip'])
        d.polygon([(ox+10+(x+q['x'])*S,oy+10+(y+q['y'])*S) for x,y in pts],fill=cols[j%8]+(0,),outline='black')
    for u in t['unmatched']:
        d.polygon([(ox+10+x*S,oy+10+y*S) for x,y in u],outline='red',width=3)
im.save(f'gallery_{sid}.png')
