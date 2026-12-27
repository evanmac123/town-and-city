# Draws the base map for the site from Overture Maps (OpenStreetMap data). One unit is about 10 metres.
import pyarrow.parquet as pq, json, math, re
from shapely import wkb
from shapely.geometry import box, LineString, MultiLineString
from shapely.ops import unary_union, linemerge, transform
W,S,E,N=-122.54,37.69,-122.13,37.925
K=11132;C=math.cos(math.radians(37.8))
X=lambda x,y,z=None:((x-W)*C*K,(N-y)*K)
B=box(0,0,(E-W)*C*K,(N-S)*K)
load=lambda k:pq.read_table(k+'.parquet').to_pylist()
G=lambda r:transform(X,wkb.loads(r['geometry']))
name=lambda r:(r['names'] or {}).get('primary') or ''
def ring(c,close):
    p=[(round(x),round(y)) for x,y in c]; o=[p[0]]
    for q in p[1:]:
        if q!=o[-1]: o.append(q)
    if close and o[0]==o[-1]: o.pop()
    if len(o)<(3 if close else 2): return ''
    s=f'M{o[0][0]} {o[0][1]}l'; a=[]
    for i in range(1,len(o)): a+= [o[i][0]-o[i-1][0],o[i][1]-o[i-1][1]]
    return re.sub(r' -','-',s+' '.join(map(str,a)))+('z' if close else '')
def poly(g):
    o='';gs=getattr(g,'geoms',[g])
    for p in gs:
        if p.geom_type!='Polygon':continue
        o+=ring(p.exterior.coords,1)+''.join(ring(i.coords,1) for i in p.interiors if abs(LineString(i.coords).envelope.area)>150)
    return o
def lines(g): return ''.join(ring(l.coords,0) for l in getattr(g,'geoms',[g]) if l.length>14)
water=[]
for r in load('water'):
    if r['subtype'] in('ocean',) or (r['subtype'] in('physical','lake','reservoir','river','water','canal') and wkb.loads(r['geometry']).area>2e-6):
        g=G(r)
        if g.geom_type in('Polygon','MultiPolygon'): water.append(g.buffer(0).intersection(B))
wa=unary_union(water);wa=wa.buffer(1.5).buffer(-1.5)
wa=wa.simplify(1.6)
wa=type(wa)([p for p in wa.geoms if p.area>130]) if hasattr(wa,'geoms') else wa
parks=unary_union([G(r).buffer(0).intersection(B) for r in load('landuse') if r['subtype'] in('park','protected','golf','cemetery') and r['class'] not in('bunker','tee','green','fairway','rough','driving_range','pin','lateral_water_hazard','water_hazard') and G(r).area>700 and G(r).geom_type.endswith('Polygon')])
parks=parks.buffer(2).buffer(-2).difference(wa).simplify(2.4);parks=type(parks)([p for p in parks.geoms if p.area>700])
R={k:[] for k in('hi','p','s','bart')}
for r in load('seg'):
    c={'motorway':'hi','trunk':'hi','primary':'p','secondary':'s','subway':'bart'}.get(r['class'])
    if c:
        g=G(r).intersection(B)
        if not g.is_empty:R[c].append(g)
def merge(L,t):
    F=[]
    for g in L: F+= [x for x in getattr(g,'geoms',[g]) if x.geom_type=='LineString']
    m=linemerge(MultiLineString(F)).simplify(t); 
    # drop the second carriageway of divided roads
    out=[];used=None
    for l in sorted(m.geoms,key=lambda l:-l.length):
        if used is not None and l.within(used):continue
        out.append(l);b=l.buffer(3.2,cap_style=2);used=b if used is None else used.union(b)
    return linemerge(MultiLineString(out)) if len(out)>1 else out[0]
out={'w':round((E-W)*C*K),'h':round((N-S)*K),'west':W,'north':N,'water':poly(wa),'park':poly(parks)}
for k,t in(('hi',1.6),('p',1.4),('s',1.5),('bart',2)):out[k]=lines(merge(R[k],t))
st={}
for r in load('infra'):
    if r['class'] in('subway_station','railway_station') and name(r):
        g=G(r).centroid
        if B.contains(g):st.setdefault(name(r),[round(g.x),round(g.y),r['class'][:3]])
out['st']=st
hood=[]
for r in load('div'):
    g=G(r)
    if r['subtype']!='county' and B.contains(g):hood.append([name(r),r['subtype'],round(g.x),round(g.y)])
out['hood']=hood
json.dump(out,open('map.json','w'))
print({k:len(v) for k,v in out.items() if isinstance(v,(str,list,dict))});print(st)
