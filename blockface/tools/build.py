# Build templates.json for all six TypeBook styles.
import sys, json; sys.path.insert(0,'tools'); sys.argv=['x','pieces_raw.json']
import match as M
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.affinity import translate
STY=[('standard','Standard',4,7.95,80),('grotesque','Grotesque',5,10.55,40),('slab','Slab',6,8.2,60),('curved','Curved',7,7.95,80),('bauhaus','Bauhaus',8,10.6,50),('lowercase','Lowercase',9,9.38,None)]
UP=list('ABCDEFGHIJKLMNOPQRSTUVWXYZ')+list('1234567890'); LO=[c.lower() for c in UP[:26]]+list('1234567890')
out={'styles':[],'templates':[]}
for sid,name,p,est,H in STY:
    M.USE_COVER2=False
    gl,_=M.glyph_list(f'svg/p{p}.svg'); gl=M.order(gl)
    sample=gl[::3]
    c=max(((M.score_page(sample,est*(1+k*0.02)),est*(1+k*0.02)) for k in range(-5,6)),key=lambda t:t[0][0])[1]
    u=max(((M.score_page(gl,c*(1+k*0.004)),c*(1+k*0.004)) for k in range(-5,6)),key=lambda t:t[0][0])[1]
    chars=LO if sid=='lowercase' else UP
    M.USE_COVER2=True
    assert len(gl)==36,(sid,len(gl))
    out['styles'].append({'id':sid,'name':name,'height':H,'scale':u})
    for ch,g in zip(chars,gl):
        placed,fails=M.match_glyph(g,u)
        # snap placements to 0.5 mm, they sit on a 10 mm grid in the book
        for q in placed:
            q['x']=round(q['x']*2)/2; q['y']=round(q['y']*2)/2; q['iou']=round(q['iou'],3)
        # outline of the drawn diagram for reference/validation
        regions=[]
        for s in M.to_mm(g,u):
            P=M.make_valid(Polygon(s['pts']))
            if P.area>5: regions.append(P)
        target=unary_union(regions)
        counts={}
        for q in placed: counts[q['piece']]=counts.get(q['piece'],0)+1
        dup=[k for k,v in counts.items() if v>1]
        out['templates'].append({'style':sid,'char':ch,'pieces':placed,
            'unmatched':[f['pts'] for f in fails if f['pts']],
            'repeats':dup,'w':round((g['bb'][2]-g['bb'][0])/u*10,1),'h':round((g['bb'][3]-g['bb'][1])/u*10,1)})
    print(sid,round(u,3))
json.dump(out,open('templates_raw.json','w'))
