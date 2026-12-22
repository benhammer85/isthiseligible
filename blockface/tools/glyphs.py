# Pull outline (stroked) glyph diagrams and solid glyphs out of a TypeBook page SVG.
import svgelements as se, sys, json
def load(fn):
    svg=se.SVG.parse(fn)
    strokes=[];fills=[]
    for el in svg.elements():
        if not isinstance(el,se.Path) or len(el)==0: continue
        st=el.stroke; fi=el.fill
        sw=el.stroke_width if st is not None and st.value is not None else 0
        if st is not None and st.value is not None and (fi is None or fi.value is None) and sw and sw<1:
            strokes.append(el)
        elif fi is not None and fi.value is not None:
            fills.append(el)
    return strokes,fills
def subpaths(el,tol=0.15):
    out=[]
    for sp in el.as_subpaths():
        p=se.Path(sp)
        L=p.length(error=1e-3)
        n=max(4,int(L/tol))
        pts=[(pt.x,pt.y) for pt in (p.point(i/n) for i in range(n+1)) ]
        closed=any(isinstance(s,se.Close) for s in p) or (abs(pts[0][0]-pts[-1][0])<0.05 and abs(pts[0][1]-pts[-1][1])<0.05)
        out.append({'pts':pts,'closed':closed})
    return out
if __name__=='__main__':
    s,f=load(sys.argv[1]); print(len(s),len(f))
    for el in s[:3]:
        sp=subpaths(el); print([ (len(x['pts']),x['closed']) for x in sp]); print(el.bbox())
