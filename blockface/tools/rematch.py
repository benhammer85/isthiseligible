# Re-match the outlines no single piece fits, as two overlapping pieces anywhere in the outline's box.
import sys, json; sys.path.insert(0,'tools'); sys.argv=['x','pieces_raw.json']
import match as M
from shapely.geometry import Polygon
from shapely.affinity import translate
from shapely.validation import make_valid
T=json.load(open('templates_raw.json'))
def pairs(P):
    b=P.bounds; W=b[2]-b[0]; H=b[3]-b[1]; q=translate(P,-b[0],-b[1])
    inside=[]
    for o in M.ORIENTS:
        if o['w']>W+1.5 or o['h']>H+1.5: continue
        xs=[i*1.0 for i in range(0,int(W-o['w']+1.5)+1)] or [0]
        ys=[i*1.0 for i in range(0,int(H-o['h']+1.5)+1)] or [0]
        for dx in xs:
            for dy in ys:
                pp=translate(o['poly'],dx,dy)
                if pp.intersection(q).area/pp.area>=0.93: inside.append((o,dx,dy,pp))
    best=None
    # single piece first (looser threshold), then pairs
    for o,dx,dy,pp in inside:
        iou=pp.intersection(q).area/pp.union(q).area
        if iou>0.8 and (not best or iou>best[0]): best=(iou,[(o,dx,dy)])
    for i,(o1,x1,y1,p1) in enumerate(inside):
        for (o2,x2,y2,p2) in inside[i+1:]:
            if o1['piece']==o2['piece']: continue
            u=p1.union(p2)
            if u.area<0.85*q.area: continue
            iou=u.intersection(q).area/u.union(q).area
            if iou>0.9 and (not best or iou>best[0]+0.01): best=(iou,[(o1,x1,y1),(o2,x2,y2)])
    return b,best
for t in T['templates']:
    if not t['unmatched']: continue
    left=[]
    for u in t['unmatched']:
        P=make_valid(Polygon(u))
        b,best=pairs(P)
        if best:
            print(t['style'],t['char'],'matched',len(best[1]),'piece(s) iou %.2f'%best[0],[o['piece']+1 for o,_,_ in best[1]])
            for o,dx,dy in best[1]:
                t['pieces'].append({'piece':o['piece'],'rot':o['rot'],'flip':o['flip'],'x':b[0]+dx,'y':b[1]+dy,'iou':round(best[0],3)})
        else:
            print(t['style'],t['char'],'still unmatched, box %.0fx%.0f area %.0f'%(b[2]-b[0],b[3]-b[1],P.area)); left.append(u)
    t['unmatched']=left
json.dump(T,open('templates_raw.json','w'))
