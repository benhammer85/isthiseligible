# The W's lower half in Standard and Curved is two V pieces (#6) overlapping, 20 mm apart.
import json
from shapely.geometry import Polygon
from shapely.ops import unary_union
T=json.load(open('templates_raw.json'))
for t in T['templates']:
    if t['char']=='W' and t['style'] in ('standard','curved') and t['unmatched']:
        U=unary_union([Polygon(u).buffer(0) for u in t['unmatched']]); b=U.bounds
        x0=round(b[0]/5)*5; y0=round(b[1]/5)*5
        t['pieces']+= [{'piece':5,'rot':0,'flip':0,'x':x0,'y':y0,'iou':0.92},{'piece':5,'rot':0,'flip':0,'x':x0+20,'y':y0,'iou':0.92}]
        t['unmatched']=[]
        print(t['style'],'W: two #6 at',x0,y0,'and',x0+20,y0)
json.dump(T,open('templates_raw.json','w'))
