"""Buergerbus Wehr als 3D-Modell, nach Foto nachgebaut (Heck und Tuerseite angenommen, Masse geschaetzt).
blender -b --factory-startup -P bus_blender.py -- <aufkleber.png> <ziel.glb> <ziel.blend> [vorschau-ordner]
Meter, Front -Y (im GLB +Z), Fahrerseite +X. Teile heissen lack_/glas_/licht_vorn/licht_hinten/rad_*, die App greift darauf zu."""
import bpy,bmesh,sys,math,os
from mathutils import Vector,Matrix
from mathutils.geometry import tessellate_polygon
AUF,GLB,BLEND,*VOR=map(os.path.abspath,sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True); C=bpy.context
def mat(n,c,r=.4,m=0.,e=None,clear=0.):
    x=bpy.data.materials.new(n); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; I=b.inputs; I['Base Color'].default_value=(*c,1); I['Roughness'].default_value=r; I['Metallic'].default_value=m
    if clear: I['Coat Weight'].default_value=clear; I['Coat Roughness'].default_value=.05
    if e: I['Emission Color'].default_value=(*e,1); I['Emission Strength'].default_value=.25
    return x
ROT=mat('lack_rot',(.72,.012,.010),.26,0,None,0); WEISS=mat('lack_weiss',(.83,.84,.84),.28); GLAS=mat('glas',(.012,.016,.020),.05,.0); SCHEIBE=mat('glas_scheibe',(.030,.040,.048),.04,.0)
SCHWARZ=mat('kunststoff',(.018,.018,.020),.55); FUGE=mat('fuge',(.05,.05,.055),.8); GUMMI=mat('gummi',(.016,.016,.017),.9); FELGE=mat('felge',(.52,.53,.55),.35,.7); CHROM=mat('chrom',(.80,.81,.83),.14,.9)
VORN=mat('licht_vorn',(.42,.46,.50),.06,.3,(1,.94,.82)); HINT=mat('licht_hinten',(.50,.010,.012),.18,0,(1,.06,.03)); ORANGE=mat('blinker',(.95,.28,.02),.25)
AUFK=mat('aufkleber',(1,1,1),.45); nt=AUFK.node_tree; t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(AUF); b=nt.nodes['Principled BSDF']; nt.links.new(t.outputs['Color'],b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'],b.inputs['Alpha'])
HW,RD,SCHNITT=1.02,.062,-1.44
# Laengsschnitt (y,z), im Uhrzeigersinn ab unten vorn; wird geglaettet
ECK=[(-2.86,.30,.16),(-3.05,.42,.16),(-3.06,.72,.2),(-2.99,.99,.16),(-2.80,1.11,.2),(-2.26,1.31,.1),(-1.63,2.53,.2),(-1.36,2.69,.2),(-.6,2.72,.3),(2.90,2.71,.2),(3.05,2.52,.2),(3.06,.62,.2),(2.94,.31,.16)]
def rund(P,n=5):                                                               # Ecken mit Radius versehen
    out=[]; N=len(P)
    for i,(y,z,r) in enumerate(P):
        p=Vector((y,z)); a=(Vector(P[i-1][:2])-p); b=(Vector(P[(i+1)%N][:2])-p); r=min(r,a.length*.45,b.length*.45); a=p+a.normalized()*r; b=p+b.normalized()*r
        for k in range(n+1): t=k/n; out.append(a*(1-t)**2+p*2*t*(1-t)+b*t*t)
    q=[]                                                                      # lange Stuecke unterteilen
    for a,b in zip(out,out[1:]+out[:1]):
        m=max(1,int((b-a).length/.16)); q+=[a.lerp(b,k/m) for k in range(m)]
    return q
PR=rund(ECK); NP=len(PR)
def norm(i): t=(PR[(i+1)%NP]-PR[i-1]).normalized(); return Vector((-t.y,t.x))     # zeigt nach aussen
if norm(0).x>0 and PR[0].x<-2.8 and norm(NP//2).y<0: raise SystemExit('Umlaufsinn')
NO=[norm(i) for i in range(NP)]
def breite(z): return HW-.055*max(0,(z-1.25)/1.45)**1.7-.02*max(0,(.75-z)/.45)     # Seiten oben leicht eingezogen
def vorne(y,s): k=min(max((-1.35-y)/1.2,0),1); return .30*k*abs(s)**3.2          # Front in der Draufsicht gewoelbt
def haut(y,z,n,s,off=0.):                                                      # Punkt der Aussenhaut quer ueber den Bus, s=-1..1
    ax=abs(s)*HW; q=max(0,(ax-(HW-RD))/RD); d=RD*(1-math.sqrt(max(0,1-q*q))); py,pz=y-n.x*(d-off),z-n.y*(d-off)
    hw=breite(pz)-.10*min(max((-2.0-py)/1.05,0),1)**1.5; return Vector((s*hw,py+vorne(y,s),pz))
S=[-1+2*k/36 for k in range(37)]; S=sorted(set(S+[x*g for g in(-1,1) for x in(.905,.925,.96,.985,.995)]))
def objekt(n,V,F,M,mi=None,glatt=True,uv=None):
    me=bpy.data.meshes.new(n); me.from_pydata([tuple(v) for v in V],[],F); [me.materials.append(m) for m in M]
    if mi: me.polygons.foreach_set('material_index',mi)
    if uv: l=me.uv_layers.new(name='UVMap'); [l.data.__getitem__(i).__setattr__('uv',uv[v.vertex_index]) for i,v in enumerate(me.loops)]
    me.polygons.foreach_set('use_smooth',[glatt]*len(me.polygons)); me.update(); o=bpy.data.objects.new(n,me); C.collection.objects.link(o); return o
# --- Karosserie
V=[haut(p.x,p.y,NO[i],s) for i,p in enumerate(PR) for s in S]; K=len(S); F=[(i*K+j,((i+1)%NP)*K+j,((i+1)%NP)*K+j+1,i*K+j+1) for i in range(NP) for j in range(K-1)]
bm=bmesh.new(); vs=[bm.verts.new(v) for v in V]; [bm.faces.new([vs[a] for a in f]) for f in F]
for j in(0,K-1):
    r=[vs[i*K+j] for i in range(NP)]
    fa=bm.faces.new(r if j else r[::-1])
bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
def schnitt(co,no): bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co,plane_no=no,dist=1e-5)
schnitt((0,SCHNITT,0),(0,1,0))
for z in(.5,.75,1.25,1.5,1.75,2.,2.25,2.45): schnitt((0,0,z),(0,0,1))
for v in bm.verts:
    if abs(v.co.x)>HW*.93 and v.co.y>-2: v.co.x=math.copysign(breite(v.co.z),v.co.x) if abs(v.co.x)>breite(v.co.z)-.004 else v.co.x
for f in bm.faces: f.material_index=0 if f.calc_center_median().y<SCHNITT else 1; f.smooth=True
me=bpy.data.meshes.new('karosserie'); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in(ROT,WEISS,SCHWARZ)]
K0=bpy.data.objects.new('karosserie',me); C.collection.objects.link(K0)
def pruefe(wo):
    b=bmesh.new(); b.from_mesh(K0.data); print('Karosserie',wo,'Flaechen',len(b.faces),'offene Kanten',sum(not x.is_manifold for x in b.edges),'Volumen',round(b.calc_volume(signed=True),2)); b.free()
pruefe('roh')
AV,AH,RR=-2.08,2.02,.335
def akt(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
for y in(AV,AH):
    for sx in(-1,1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.425,depth=.42,location=(sx*(HW-.10),y,RR+.025),rotation=(0,math.pi/2,0)); c=C.object; [c.data.materials.append(m) for m in(ROT,WEISS,SCHWARZ)]; c.data.polygons.foreach_set('material_index',[2]*len(c.data.polygons))
        m=K0.modifiers.new('b','BOOLEAN'); m.object=c; m.operation='DIFFERENCE'; m.solver='EXACT'; m.use_self=True; m.material_mode='INDEX'; akt(K0); bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(c)
pruefe('mit Radkaesten')
# --- Flaechen auf der Haut
def flaeche(n,P,karte,M,gx=None,gy=None,uv=None,dicke=0):                         # Vieleck in Parametern, unterteilt, auf die Haut gelegt
    b=bmesh.new(); f=b.faces.new([b.verts.new((x,y,0)) for x,y in P]); x0,x1=min(p[0] for p in P),max(p[0] for p in P); y0,y1=min(p[1] for p in P),max(p[1] for p in P)
    for g,a0,a1,no in((gx,x0,x1,(1,0,0)),(gy,y0,y1,(0,1,0))):
        if not g: continue
        k=max(1,math.ceil((a1-a0)/g))
        for i in range(1,k): q=a0+(a1-a0)*i/k; bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(q*no[0],q*no[1],0),plane_no=no,dist=1e-6)
    b.verts.index_update(); W=[v.co.copy() for v in b.verts]; Q=[karte(v.x,v.y) for v in W]; FF=[[v.index for v in f.verts] for f in b.faces]; b.free()
    c=sum(Q,Vector())/len(Q); nn=sum(((Q[f[1]]-Q[f[0]]).cross(Q[f[2]]-Q[f[0]]) for f in FF),Vector()); aus=Vector((c.x,c.y,c.z-1.4)) if abs(c.y)<2.7 else Vector((c.x*.3,c.y,.2)); 
    if nn.dot(aus)<0: FF=[f[::-1] for f in FF]
    u=[((v.x-x0)/(x1-x0),(v.y-y0)/(y1-y0)) for v in W]
    if uv: a,o,w,h,sp=uv; u=[((a+(1-p if sp else p)*w)/1024,1-(o+(1-q)*h)/512) for p,q in u]
    return objekt(n,Q,FF,[M],uv=u)
def eckig(P,r,n=4): return [tuple(v) for v in rund_nur([(*p,r) for p in P],n)]
def rund_nur(P,n):
    o=[]; N=len(P)
    for i,(y,z,r) in enumerate(P):
        p=Vector((y,z)); a=Vector(P[i-1][:2])-p; b=Vector(P[(i+1)%N][:2])-p; q=min(r,a.length*.45,b.length*.45); a=p+a.normalized()*q; b=p+b.normalized()*q
        o+=[a*(1-k/n)**2+p*2*k/n*(1-k/n)+b*(k/n)**2 for k in range(n+1)]
    return o
rk=lambda x0,y0,x1,y1,r=.02:eckig([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],r)
VO=[i for i in range(NP) if PR[i].x<-1.3 and NO[i].x<-.05]; VO.sort(key=lambda i:PR[i].y)
def front(off):                                                               # Parameter (s, z)
    def k(s,z):
        z=min(max(z,PR[VO[0]].y),PR[VO[-1]].y)
        for a,b in zip(VO,VO[1:]):
            if PR[a].y<=z<=PR[b].y+1e-9: t=(z-PR[a].y)/max(PR[b].y-PR[a].y,1e-9); p=PR[a].lerp(PR[b],t); return haut(p.x,z,NO[a].lerp(NO[b],t).normalized(),s,off)
    return k
def seite(sx,off): return lambda y,z:Vector((sx*(breite(z)+off),y,z))
heck=lambda off:lambda x,z:Vector((x,3.055+off,z))
flaeche('frontscheibe',eckig([(-.955,1.37),(.955,1.37),(.945,2.53),(-.945,2.53)],.07),front(.006),GLAS,.08,.07)
flaeche('frontglas',eckig([(-.88,1.42),(.88,1.42),(.87,2.17),(-.87,2.17)],.05),front(.010),SCHEIBE,.08,.07)
flaeche('anzeige',[(-.52,2.24),(.52,2.24),(.52,2.40),(-.52,2.40)],front(.014),AUFK,.1,.05,(180,2,664,78,False))
for sx in(-1,1):
    q=lambda P:[(sx*a,b) for a,b in P]
    flaeche(f'scheinwerfer_rand{sx}',eckig(q([(.43,.80),(.965,.84),(.975,1.045),(.50,.985)]),.03),front(.004),SCHWARZ,.05,.03)
    flaeche(f'licht_vorn{sx}',eckig(q([(.455,.818),(.945,.855),(.952,1.025),(.515,.968)]),.03),front(.012),VORN,.05,.03)
    for a,z,r in((.60,.895,.050),(.76,.925,.055)): flaeche(f'reflektor{sx}{a}',[(sx*a+math.cos(k*math.pi/10)*r/.95,z+math.sin(k*math.pi/10)*r) for k in range(20)],front(.018),CHROM)
    flaeche(f'blinker{sx}',eckig(q([(.875,.875),(.940,.88),(.945,1.0),(.885,.985)]),.015),front(.018),ORANGE,.04,.04)
    flaeche(f'nebel{sx}',[(sx*.70+math.cos(k*math.pi/10)*.055,.475+math.sin(k*math.pi/10)*.045) for k in range(20)],front(.008),SCHWARZ); flaeche(f'nebel2{sx}',[(sx*.70+math.cos(k*math.pi/8)*.036,.475+math.sin(k*math.pi/8)*.030) for k in range(16)],front(.014),CHROM)
flaeche('grill',eckig([(-.44,.825),(.44,.825),(.50,.978),(-.50,.978)],.02),front(.006),SCHWARZ,.06,.04)
for z in(.862,.90,.938): flaeche(f'lamelle{z}',[(-.44,z),(.44,z),(.44,z+.008),(-.44,z+.008)],front(.016),CHROM if z==.90 else FUGE,.08)
o=[(math.cos(k*math.pi/16)*.072,.902+math.sin(k*math.pi/16)*.068) for k in range(32)]; flaeche('emblem',o,front(.022),CHROM); flaeche('emblem2',[(x*.80,.902+(z-.902)*.80) for x,z in o],front(.027),SCHWARZ)
flaeche('lufteinlass',rk(-.56,.565,.56,.655,.025),front(.006),SCHWARZ,.07,.05)
for z in(.588,.612,.636): flaeche(f'einlass{z}',[(-.54,z),(.54,z),(.54,z+.007),(-.54,z+.007)],front(.013),ROT,.08)
flaeche('fuge_stoss',[(-.93,.775),(.93,.775),(.93,.782),(-.93,.782)],front(.003),FUGE,.06)
flaeche('schild_vorn',rk(-.27,.40,.27,.515,.01),front(.016),AUFK,.09,.06,(560,240,260,60,False)); flaeche('lippe',[(-.78,.335),(.78,.335),(.78,.368),(-.78,.368)],front(.006),SCHWARZ,.07,.03)
def haube(s,t): i=[k for k in range(NP) if -2.84<PR[k].x<-2.29 and NO[k].y>.6]; i.sort(key=lambda k:PR[k].x); f=min(max(t,0),1)*(len(i)-1); a=min(int(f),len(i)-2); f-=a; p=PR[i[a]].lerp(PR[i[a+1]],f); return haut(p.x,p.y,NO[i[a]].lerp(NO[i[a+1]],f).normalized(),s,.005)
flaeche('haube_schrift',[(-.36,.25),(.42,.25),(.42,.72),(-.36,.72)],haube,AUFK,.1,.12,(528,92,480,116,False))
for sx in(-1,1): flaeche(f'fuge_haube{sx}',[(sx*.80,0),(sx*.812,0),(sx*.862,1),(sx*.85,1)],haube,FUGE,None,.1)
flaeche('cowl',[(-.90,1.325),(.90,1.325),(.90,1.385),(-.90,1.385)],front(.004),SCHWARZ,.07,.03)
def kasten(n,m,g,M,rot=(0,0,0),bv=.0,seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1,location=m,rotation=rot); o=C.object; o.name=n; o.scale=g; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.data.materials.append(M)
    if bv: x=o.modifiers.new('r','BEVEL'); x.width=bv; x.segments=seg; bpy.ops.object.modifier_apply(modifier='r')
    bpy.ops.object.shade_smooth_by_angle(angle=.7); return o
def rohr(n,P,r,M):
    cu=bpy.data.curves.new(n,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=2; cu.resolution_u=6; sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(P)-1)
    for b,p in zip(sp.bezier_points,P): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new(n,cu); C.collection.objects.link(o); akt(o); bpy.ops.object.convert(target='MESH'); o=C.object; o.data.materials.append(M); return o
for a,b,l in((-.62,.02,1),(.10,.70,1)):                                           # Scheibenwischer
    p=[front(.024)(a+(b-a)*k/4,1.40+.13*math.sin(k/4*math.pi/2)) for k in range(5)]; rohr(f'wischer{a}',p,.009,SCHWARZ)
# --- Seiten
for sx in(-1,1):
    f=lambda n,P,off,M,gx=None,gy=.16,uv=None:flaeche(f'{n}{sx}',P,seite(sx,off),M,gx,gy,uv)
    f('band',eckig([(-2.15,1.40),(2.66,1.40),(2.66,2.42),(-1.62,2.42)],.05),.006,GLAS)
    f('dreieck',eckig([(-1.93,1.46),(-1.50,1.46),(-1.50,2.30)],.03),.011,SCHEIBE)
    if sx>0: SF=[(-1.42,-.72),(-.60,.42),(.50,1.50),(1.58,2.58)]
    else: SF=[(-1.42,-1.18),(.22,1.20),(1.28,1.96),(2.04,2.58)]
    for a,b in SF: f(f'fenster{a}',rk(a,1.47,b,2.35,.05),.011,SCHEIBE)
    if sx>0:
        f('klapp',[(-.52,2.08),(.34,2.08),(.34,2.092),(-.52,2.092)],.014,SCHWARZ,None,None); f('klapp2',[(.58,2.08),(1.42,2.08),(1.42,2.092),(.58,2.092)],.014,SCHWARZ,None,None)
        T=((-1.43,.50,1.40),(-.66,.50,1.40),(1.52,.42,1.40))                       # Fugen: Fahrertuer, Aufbau
        f('schwelle',[(-1.43,.500),(-.66,.500),(-.66,.508),(-1.43,.508)],.003,FUGE,None,None)
        kasten('griff',(breite(1.2)+.018,-.78,1.22),(.03,.17,.035),SCHWARZ,bv=.01)
        f('klappe',rk(-.60,1.10,-.40,1.34,.02),.003,FUGE); f('klappe2',rk(-.592,1.108,-.408,1.332,.018),.005,WEISS); f('schloss',[(-.50+math.cos(k*math.pi/8)*.028,1.25+math.sin(k*math.pi/8)*.028) for k in range(16)],.008,SCHWARZ,None,None)
        f('zeichen',[(-1.30,.90),(-.74,.90),(-.74,1.29),(-1.30,1.29)],.007,AUFK,None,.13,(0,228,262,170,False)); f('fahrer',[(-1.28,.66),(-.72,.66),(-.72,.88),(-1.28,.88)],.007,AUFK,None,.13,(280,254,262,98,False))
        f('stadt',[(1.62,.98),(2.92,.98),(2.92,1.29),(1.62,1.29)],.007,AUFK,None,.13,(0,92,488,116,False))
    else:
        T=((-1.43,.50,1.40),(1.52,.42,1.40)); f('tuer',rk(-1.10,.40,.12,2.44,.05),.013,GLAS)                 # Einstieg mit zwei Glasfluegeln
        for a,b in((-1.04,-.52),(-.46,.06)): f(f'tuerglas{a}',rk(a,.55,b,2.36,.05),.020,SCHEIBE); rohr(f'stange{a}',[(sx*(breite(1.1)+.035),(b if a<-1 else a)+(-.05 if a<-1 else .05),z) for z in(.95,1.25,1.55)],.011,CHROM)
        f('stadt',[(1.62,.98),(2.92,.98),(2.92,1.29),(1.62,1.29)],.007,AUFK,None,.13,(0,92,488,116,True)); f('zeichen',[(.42,.92),(.98,.92),(.98,1.31),(.42,1.31)],.007,AUFK,None,.13,(0,228,262,170,True))
    for y,a,b in T: f(f'fuge{y}',[(y-.004,a),(y+.004,a),(y+.004,b),(y-.004,b)],.003,FUGE)
    f('leiste',[(-1.60,.36),(1.55,.36),(1.55,.44),(-1.60,.44)],.008,SCHWARZ,None,None)
    for y,z in((-1.53,1.02),(-.30,.72),(1.40,.72),(2.72,.80)): kasten(f'marke{y}{sx}',(sx*(breite(z)+.004),y,z),(.014,.07,.032),ORANGE,bv=.004)
    # Radlauf, Rad
    for y in(AV,AH):
        P=[(math.cos(a)*.44+y,math.sin(a)*.44+RR+.025) for a in[math.pi*(k/24*1.06-.03) for k in range(25)]]; Q=[(math.cos(a)*.418+y,math.sin(a)*.418+RR+.025) for a in[math.pi*(k/24*1.06-.03) for k in range(25)]]
        g=lambda p,o:Vector((sx*((breite(p[1])-(.10*min(max((-2.0-p[0])/1.05,0),1)**1.5 if y<0 else 0))+o),p[0],p[1])); VV=[g(p,.004) for p in P]+[g(p,.016) for p in Q]+[g(p,-.06) for p in Q]; FF=[(r*25+k,r*25+k+1,(r+1)*25+k+1,(r+1)*25+k) for r in(0,1) for k in range(24)]; FF=FF if sx<0 else [f[::-1] for f in FF]
        objekt(f'radlauf{y}{sx}',VV,FF,[ROT if y<0 else WEISS])
        prof=[(.0,.075,FELGE),(.055,.075,FELGE),(.075,.055,FELGE),(.13,.035,FELGE),(.175,.050,FELGE),(.195,.085,FELGE),(.212,.100,FELGE),(.222,.096,GUMMI),(.262,.112,GUMMI),(.315,.106,GUMMI),(.332,.082,GUMMI),(.335,.0,GUMMI),(.332,-.082,GUMMI),(.30,-.105,GUMMI),(.20,-.09,SCHWARZ),(.0,-.06,SCHWARZ)]; n=40
        VV=[(x*sx,math.cos(2*math.pi*k/n)*r,math.sin(2*math.pi*k/n)*r) for r,x,_ in prof for k in range(n)]; FF=[];MI=[]; ML=[FELGE,GUMMI,SCHWARZ]
        for r in range(len(prof)-1):
            for k in range(n): q=(r*n+k,r*n+(k+1)%n,(r+1)*n+(k+1)%n,(r+1)*n+k); FF.append(q if sx<0 else q[::-1]); MI.append(ML.index(prof[r+1][2]))
        w=objekt(f'rad_{"v" if y<0 else "h"}{"l" if sx>0 else "r"}',VV,FF,ML,MI); VV=[];FF=[]
        for h in range(10):                                                    # Luftloecher der Stahlfelge
            a=2*math.pi*h/10; c=Vector((0,math.cos(a)*.152,math.sin(a)*.152)); b0=len(VV); VV+=[(sx*.0478,c.y+math.cos(k*math.pi/5)*.019,c.z+math.sin(k*math.pi/5)*.019) for k in range(10)]; FF.append(list(range(b0,b0+10))[::sx])
        l=objekt('loch',VV,FF,[SCHWARZ]); bpy.ops.object.select_all(action='DESELECT'); l.select_set(True); w.select_set(True); C.view_layer.objects.active=w; bpy.ops.object.join(); w.location=(sx*(HW-.155),y,RR)
        w.data.set_sharp_from_angle(angle=.8)
    # Spiegel: grosse Arme wie am Vorbild
    x0=breite(1.5); y0=-2.02
    rohr(f'arm{sx}',[(sx*(x0-.10),y0-.10,1.36),(sx*(x0+.10),y0-.36,1.33),(sx*(x0+.22),y0-.44,1.45),(sx*(x0+.23),y0-.42,1.70)],.014,SCHWARZ); rohr(f'arm2{sx}',[(sx*(x0-.10),y0-.02,1.48),(sx*(x0+.12),y0-.30,1.46),(sx*(x0+.23),y0-.42,1.55)],.011,SCHWARZ)
    kasten(f'spiegel{sx}',(sx*(x0+.235),y0-.41,1.80),(.20,.10,.36),SCHWARZ,(0,0,sx*.18),.035,3); kasten(f'spiegelglas{sx}',(sx*(x0+.226),y0-.358,1.80),(.155,.006,.30),CHROM,(0,0,sx*.18),.003,1)
# --- Heck
flaeche('heckscheibe',rk(-.80,1.42,.80,2.36,.07),heck(.006),GLAS); flaeche('heckglas',rk(-.74,1.48,.74,2.30,.06),heck(.011),SCHEIBE)
for sx in(-1,1):
    kasten(f'licht_hinten{sx}',(sx*.875,3.052,1.12),(.13,.05,.44),HINT,bv=.018); kasten(f'blinker_h{sx}',(sx*.875,3.072,1.24),(.10,.03,.09),ORANGE,bv=.01); kasten(f'rueck{sx}',(sx*.875,3.072,1.00),(.10,.03,.07),CHROM,bv=.01)
    flaeche(f'fuge_heck{sx}',[(sx*.80,.62),(sx*.806,.62),(sx*.806,1.42),(sx*.80,1.42)],heck(.003),FUGE)
kasten('stoss_hinten',(0,3.045,.47),(1.86,.12,.22),SCHWARZ,bv=.04,seg=3); flaeche('schild_hinten',rk(-.27,.78,.27,.895,.01),heck(.010),AUFK,None,None,(560,240,260,60,True)); flaeche('schrift_hinten',[(-.5,1.06),(.5,1.06),(.5,1.32),(-.5,1.32)],heck(.008),AUFK,None,None,(0,92,488,116,True))
kasten('bremslicht',(0,3.03,2.46),(.40,.03,.035),HINT,bv=.008)
# --- Dach
kasten('klima',(0,.55,2.755),(1.22,1.75,.13),WEISS,bv=.05,seg=3); kasten('klima_gitter',(0,.55,2.822),(.80,1.05,.008),SCHWARZ); kasten('luke',(0,-.75,2.728),(.62,.55,.035),SCHWARZ,bv=.015)
for sx in(-1,1): kasten(f'regenrinne{sx}',(sx*(HW-.10),.90,2.700),(.018,3.5,.016),WEISS,bv=.004)
rohr('antenne',[(.35,-1.25,2.70),(.35,-1.16,2.82),(.35,-1.05,2.96)],.006,SCHWARZ); kasten('boden',(0,0,.30),(1.70,5.5,.10),SCHWARZ)
# --- zusammenfassen: je Material ein Netz, Raeder einzeln
akt(K0); m=K0.modifiers.new('n','WEIGHTED_NORMAL'); m.keep_sharp=True; K0.data.set_sharp_from_angle(angle=.65); bpy.ops.object.modifier_apply(modifier='n')
R=[o for o in C.scene.objects if not o.name.startswith('rad_')]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in R]; C.view_layer.objects.active=K0; bpy.ops.object.join(); K0.name='bus'
for l in list(K0.data.uv_layers)[1:]: K0.data.uv_layers.remove(l)
C.scene.world=bpy.data.worlds.new('w'); bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=GLB,use_selection=True,export_image_format='WEBP',export_image_quality=88,export_animations=False,export_yup=True)
print('FERTIG Dreiecke',sum(len(p.vertices)-2 for o in C.scene.objects for p in o.data.polygons),'Masse',[round(v,2) for v in K0.dimensions])
bpy.ops.wm.save_as_mainfile(filepath=BLEND,compress=True)
if VOR:
    w=C.scene.world; w.use_nodes=True; nt=w.node_tree; sky=nt.nodes.new('ShaderNodeTexSky'); types=[i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items]; sky.sky_type='HOSEK_WILKIE' if 'HOSEK_WILKIE' in types else types[0]; nt.links.new(sky.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=.55
    bpy.ops.mesh.primitive_plane_add(size=60); C.object.data.materials.append(mat('strasse',(.16,.16,.165),.8)); l=bpy.data.lights.new('s','SUN'); l.energy=3; l.angle=.03; q=bpy.data.objects.new('s',l); q.rotation_euler=(.75,.25,-.5); C.collection.objects.link(q)
    ca=bpy.data.cameras.new('k'); ca.lens=55; k=bpy.data.objects.new('k',ca); C.collection.objects.link(k); C.scene.camera=k; s=C.scene; s.render.engine='CYCLES'; s.cycles.samples=10; s.cycles.use_denoising=True; s.render.resolution_x,s.render.resolution_y=760,500; s.view_settings.view_transform='AgX'; s.render.image_settings.file_format='JPEG'
    for n,p in(('vorn',(5.6,-9.0,2.5)),('hinten',(-6.5,8.6,3.2)),('oben',(-6.0,-7.5,6.5))):
        k.location=p; k.rotation_euler=(Vector((0,-.1,1.25))-Vector(p)).to_track_quat('-Z','Y').to_euler(); s.render.filepath=f'{VOR[0]}/{n}.jpg'; bpy.ops.render.render(write_still=True)
