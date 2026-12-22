# Extract the 24 BlockFace pieces from the laser-cut DXF into normalised mm outlines (y down, origin at bbox top-left).
import ezdxf, sys, json
from ezdxf import path as P
doc=ezdxf.readfile(sys.argv[1]); blk=doc.blocks.get('Block_0')
out=[]
for e in blk:
    if e.dxftype()=='HATCH': continue
    pts=[(v.x,-v.y) for v in P.make_path(e).flattening(0.02)]
    if pts[0]==pts[-1]: pts=pts[:-1]
    mx=min(p[0] for p in pts); my=min(p[1] for p in pts)
    pts=[(round(x-mx,2),round(y-my,2)) for x,y in pts]
    w=max(p[0] for p in pts); h=max(p[1] for p in pts)
    out.append({'pts':pts,'w':round(w,2),'h':round(h,2),'sheet':[round(mx,2),round(my,2)]})
json.dump(out,open(sys.argv[2],'w'))
print(len(out))
