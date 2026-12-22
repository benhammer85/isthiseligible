import json, math, sys
sys.path.insert(0, sys.argv[0].rsplit('/',1)[0])
from glyphs import load, subpaths
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.validation import make_valid
PIECES=json.load(open(sys.argv[1]))

def orient(pts,w,h,rot,flip):
    # convention shared with the web app: flip horizontally within the piece box, rotate about origin, then shift bbox to (0,0)
    p=[(w-x,y) if flip else (x,y) for x,y in pts]
    a=math.radians(rot); c,s=math.cos(a),math.sin(a)
    p=[(x*c-y*s,x*s+y*c) for x,y in p]
    mx=min(q[0] for q in p); my=min(q[1] for q in p)
    return [(x-mx,y-my) for x,y in p]
def snap_angles(pts):
    angs=set(range(0,360,45))
    n=len(pts)
    for k in range(n):
        (x0,y0),(x1,y1)=pts[k],pts[(k+1)%n]
        L=math.hypot(x1-x0,y1-y0)
        if L<5: continue
        a=math.degrees(math.atan2(y1-y0,x1-x0))%90
        if 1<a<89 and abs(a-45)>1:
            for q in range(4): angs.add(round((q*90-a)%360,2))
    out=[]
    for a in sorted(angs):
        if not out or a-out[-1]>1: out.append(a)
    return out
ORIENTS=[]
for i,pc in enumerate(PIECES):
    seen=[]
    pc['angles']=snap_angles(pc['pts'])
    for rot in pc['angles']:
        for flip in (0,1):
            o=orient(pc['pts'],pc['w'],pc['h'],rot,flip)
            P=make_valid(Polygon(o))
            if any(q.symmetric_difference(P).area<1 for q in seen): continue
            seen.append(P)
            b=P.bounds
            ORIENTS.append({'piece':i,'rot':rot,'flip':flip,'poly':P,'w':b[2],'h':b[3]})

def unit_for(glyph_sps):
    # pt per 10mm: choose u so axis-aligned segment lengths are near integer multiples
    L=[]
    for sp in glyph_sps:
        pts=sp['pts']
        for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
            pass
    best=None
    return best

def bestmatch(poly):
    b=poly.bounds; w=b[2]-b[0]; h=b[3]-b[1]
    from shapely.affinity import translate
    q=translate(poly,-b[0],-b[1])
    res=[]
    for o in ORIENTS:
        if abs(o['w']-w)>2 or abs(o['h']-h)>2: continue
        inter=o['poly'].intersection(q).area; uni=o['poly'].union(q).area
        res.append((inter/uni,o))
    res.sort(key=lambda r:-r[0])
    return res

def glyph_list(fn):
    strokes,fills=load(fn)
    gl=[]
    for el in strokes:
        sps=[s for s in subpaths(el) if len(s['pts'])>6]
        if not sps: continue
        xs=[x for s in sps for x,y in s['pts']]; ys=[y for s in sps for x,y in s['pts']]
        gl.append({'sps':sps,'bb':(min(xs),min(ys),max(xs),max(ys))})
    return gl,fills

def merge(gl):
    par=list(range(len(gl)))
    def f(i):
        while par[i]!=i: i=par[i]
        return i
    for i,a in enumerate(gl):
        for j,b in enumerate(gl[:i]):
            A,B=a['bb'],b['bb']
            ox=min(A[2],B[2])-max(A[0],B[0]); mw=min(A[2]-A[0],B[2]-B[0])
            gy=max(A[1],B[1])-min(A[3],B[3])
            oy=min(A[3],B[3])-max(A[1],B[1])
            if (ox>0.3*mw and gy<15) or (ox>-3 and oy>0.3*min(A[3]-A[1],B[3]-B[1])): par[f(i)]=f(j)
    groups={}
    for i,g in enumerate(gl): groups.setdefault(f(i),[]).append(g)
    out=[]
    for gs in groups.values():
        sps=[s for g in gs for s in g['sps']]
        out.append({'sps':sps,'bb':(min(g['bb'][0] for g in gs),min(g['bb'][1] for g in gs),max(g['bb'][2] for g in gs),max(g['bb'][3] for g in gs))})
    return out

def order(gl):
    gl=merge(gl)
    # rows by vertical overlap of bbox centres, then left to right
    gl=sorted(gl,key=lambda g:(g['bb'][1]+g['bb'][3])/2)
    rows=[]
    for g in gl:
        cy=(g['bb'][1]+g['bb'][3])/2
        if rows and abs(cy-rows[-1][0])<45: rows[-1][1].append(g)
        else: rows.append([cy,[g]])
    out=[]
    for _,r in rows: out+=sorted(r,key=lambda g:g['bb'][0])
    return out

if __name__=='__main__':
    fn=sys.argv[2]; H=float(sys.argv[3]) if len(sys.argv)>3 else None
    gl,fills=glyph_list(fn); gl=order(gl)
    hs=sorted(g['bb'][3]-g['bb'][1] for g in gl)
    print('glyphs',len(gl),'median h pt',hs[len(hs)//2], 'pt/10mm', hs[len(hs)//2]/(H/10) if H else '')

def to_mm(g,u):
    x0,y0=g['bb'][0],g['bb'][1]
    out=[]
    for s in g['sps']:
        out.append({'pts':[((x-x0)/u*10,(y-y0)/u*10) for x,y in s['pts']],'closed':s['closed']})
    return out

USE_COVER2=False
def match_glyph(g,u,thr=0.85):
    placed=[];fails=[]
    for s in to_mm(g,u):
        if len(s['pts'])<4: continue
        P=make_valid(Polygon(s['pts']))
        if P.area<5: continue
        r=bestmatch(P)
        b=P.bounds
        if r and r[0][0]>=thr:
            o=r[0][1]; placed.append({'piece':o['piece'],'rot':o['rot'],'flip':o['flip'],'x':b[0],'y':b[1],'iou':r[0][0]})
        else:
            c2=cover2(P) if USE_COVER2 else None
            if c2: placed+=c2; continue
            fails.append({'pts':[(round(x,1),round(y,1)) for x,y in (P.simplify(0.2).exterior.coords if P.geom_type=='Polygon' else [])],'bounds':b,'area':P.area,'best':(r[0][0],r[0][1]['piece']) if r else None})
    return placed,fails

def score_page(gl,u):
    ok=0;tot=0
    for g in gl:
        p,f=match_glyph(g,u); ok+=len(p); tot+=len(p)+len(f)
    return ok,tot

def cover2(P):
    # try to explain one unmatched outline as two pieces placed at opposite corners of its box
    from shapely.affinity import translate
    b=P.bounds; W=b[2]-b[0]; H=b[3]-b[1]
    q=translate(P,-b[0],-b[1]); A=q.area
    cands=[o for o in ORIENTS if o['w']<=W+1 and o['h']<=H+1 and o['poly'].area<A]
    best=None
    inside=[]
    for o in cands:
        for dx,dy in ((0,0),(W-o['w'],H-o['h']),(0,H-o['h']),(W-o['w'],0)):
            pp=translate(o['poly'],dx,dy)
            if pp.intersection(q).area/pp.area>=0.95: inside.append((o,(dx,dy),pp))
    for i,(o1,d1,p1) in enumerate(inside):
        for (o2,d2,p2) in inside[i+1:]:
            if o2['piece']==o1['piece'] or d1==d2: continue
            u=p1.union(p2); iou=u.intersection(q).area/u.union(q).area
            if iou>0.93 and (best is None or iou>best[0]): best=(iou,o1,d1,o2,d2)
    if False:
      for o2 in []:
            if o2['piece']==o1['piece']: continue
            for dx,dy in ((W-o2['w'],H-o2['h']),(0,H-o2['h']),(W-o2['w'],0)):
                p2=translate(o2['poly'],dx,dy)
                if p2.intersection(q).area/p2.area<0.95: continue
                u=p1.union(p2); iou=u.intersection(q).area/u.union(q).area
                if iou>0.93 and (best is None or iou>best[0]): best=(iou,o1,(0,0),o2,(dx,dy))
    if not best: return None
    iou,o1,d1,o2,d2=best
    return [{'piece':o['piece'],'rot':o['rot'],'flip':o['flip'],'x':b[0]+d[0],'y':b[1]+d[1],'iou':iou,'cover2':True} for o,d in ((o1,d1),(o2,d2))]
