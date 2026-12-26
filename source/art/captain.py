# Renders the game picture with Blender (pip install bpy): python captain.py out.png width height samples icon|mask|wide|tall
# /tmp/hull.glb is the ship from src/hull.js, saved with the three.js GLTFExporter.
import bpy, sys, math, random
from mathutils import Vector as V, Matrix, Euler
a=sys.argv; OUT=a[1]; W,H,SPP=int(a[2]),int(a[3]),int(a[4]); SHOT=a[5] if len(a)>5 else 'icon'
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; random.seed(4)
lin=lambda h:tuple(((int(h[i:i+2],16)/255)/12.92 if int(h[i:i+2],16)/255<=.04045 else ((int(h[i:i+2],16)/255+.055)/1.055)**2.4) for i in (1,3,5))+(1,)
def mat(name,col,rough=.4,metal=0,coat=0,emit=0,wear=0,edge='#b9b4ae',bump=0,bs=60,vcol=False,dirt=.35):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=next(x for x in n if x.type=='BSDF_PRINCIPLED'); I=b.inputs
    I['Base Color'].default_value=lin(col); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.12
    if emit: I['Emission Color'].default_value=lin(col); I['Emission Strength'].default_value=emit
    out=None
    if vcol: a=n.new('ShaderNodeVertexColor'); out=a.outputs[0]
    if wear:
        g=n.new('ShaderNodeNewGeometry'); r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.0; r.color_ramp.elements[1].position=.01; r.inputs[0].default_value=1
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=26; t.inputs['Detail'].default_value=12; t.inputs['Roughness'].default_value=.62; c=n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'],t.inputs['Vector']); r2=n.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position=.665; r2.color_ramp.elements[1].position=.685; l.new(t.outputs[0],r2.inputs[0])
        mu=n.new('ShaderNodeMath'); mu.operation='MULTIPLY'; l.new(r.outputs[0],mu.inputs[0]); l.new(r2.outputs[0],mu.inputs[1]); k=n.new('ShaderNodeMath'); k.operation='MULTIPLY'; k.inputs[1].default_value=wear; l.new(mu.outputs[0],k.inputs[0])
        # dust, thicker low down
        d=n.new('ShaderNodeMix'); d.data_type='RGBA'; d.inputs[6].default_value=lin(col); d.inputs[7].default_value=lin('#8a4a32'); t3=n.new('ShaderNodeTexNoise'); t3.inputs['Scale'].default_value=5; t3.inputs['Detail'].default_value=10; t3.inputs['Roughness'].default_value=.7; l.new(c.outputs['Object'],t3.inputs['Vector']); r3=n.new('ShaderNodeValToRGB'); r3.color_ramp.elements[0].position=.5; r3.color_ramp.elements[1].position=.8; r3.color_ramp.elements[1].color=(dirt,)*3+(1,); l.new(t3.outputs[0],r3.inputs[0]); l.new(r3.outputs[0],d.inputs[0])
        x=n.new('ShaderNodeMix'); x.data_type='RGBA'; l.new(k.outputs[0],x.inputs[0]); l.new(d.outputs[2],x.inputs[6]); x.inputs[7].default_value=lin(edge); l.new(x.outputs[2],I['Base Color'])
        rr=n.new('ShaderNodeMath'); rr.operation='MULTIPLY_ADD'; l.new(t3.outputs[0],rr.inputs[0]); rr.inputs[1].default_value=.55; rr.inputs[2].default_value=rough-.24; l.new(rr.outputs[0],I['Roughness'])
    elif out: l.new(out,I['Emission Color' if emit else 'Base Color'])
    if bump:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bs; t.inputs['Detail'].default_value=6; b2=n.new('ShaderNodeBump'); b2.inputs['Strength'].default_value=bump; b2.inputs['Distance'].default_value=.01; l.new(t.outputs[0],b2.inputs['Height']); l.new(b2.outputs[0],I['Normal'])
        if not wear: c=n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'],t.inputs['Vector'])
    return m
WHITE=mat('white','#e9e6e0',.38,0,.5,wear=.9,edge='#5a5a60'); RED=mat('red','#d3200f',.32,0,.8,wear=.9,edge='#c9c2ba',dirt=.25); NAVY=mat('navy','#141a3a',.4,.1,.5,wear=.8,edge='#8a8fa8'); STEEL=mat('steel','#5d6068',.33,1,wear=.6,edge='#c9ccd2'); BLACK=mat('black','#101014',.55,.2,wear=.5,edge='#6a6a70',dirt=.3); CLOTH=mat('cloth','#17171d',.85,bump=.7,bs=130); GOLD=mat('gold','#e08a1a',.28,.9,wear=.5,edge='#ffe0a0')
VISOR=mat('visor','#ff4a08',.06,.85,1); GLOW=mat('glow','#5fd8ff',.3,emit=9); HOT=mat('hot','#ff5a20',.3,emit=10)
ROOT=[]
def fin(o,m,bev=0,sub=0,smooth=True,seg=3):
    o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=.6
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=sub
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
        if bev: w=o.modifiers.new('w','WEIGHTED_NORMAL'); w.keep_sharp=True
    ROOT.append(o); return o
def frame(p,z,up=(0,-1,0)):
    z=V(z).normalized(); y=-V(up); y=(y-z*y.dot(z)); y=y.normalized() if y.length>1e-4 else V((0,1,0)); x=y.cross(z); return Matrix.Translation(V(p))@Matrix((x,y,z)).transposed().to_4x4()
def box(p,s,m,rot=(0,0,0),bev=.02,taper=1,ty=None,M=None,sub=0,shear=0):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object
    for v in o.data.vertices:
        k=1 if v.co.z<0 else taper; k2=1 if v.co.z<0 else (ty if ty else taper); v.co=(v.co.x*s[0]*k,v.co.y*s[1]*k2+(shear if v.co.z>0 else 0),v.co.z*s[2])
    o.matrix_world=(M or Matrix.Translation(V(p))@Euler(rot).to_matrix().to_4x4()) if M is None else M@Matrix.Translation(V(p))@Euler(rot).to_matrix().to_4x4(); return fin(o,m,bev,sub)
def tube(p,q,r1,r2,m,bev=.01,n=40,cap=False,ex=0,up=(0,-1,0),sx=1):
    p,q=V(p),V(q); L=(q-p).length+ex*2; bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r1,radius2=r2,depth=L); o=bpy.context.object; o.data.transform(Matrix.Diagonal((sx,1,1,1))); o.matrix_world=frame((p+q)/2,q-p,up); return fin(o,m,bev)
def ball(p,r,m,s=(1,1,1),rot=(0,0,0),M=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r); o=bpy.context.object; o.data.transform(Matrix.Diagonal((*s,1))); o.matrix_world=(M or Matrix())@Matrix.Translation(V(p))@Euler(rot).to_matrix().to_4x4(); return fin(o,m)
def ring(p,axis,R,r,m,s=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=64,minor_segments=16); o=bpy.context.object; o.data.transform(Matrix.Diagonal((*s,1))); o.matrix_world=frame(p,axis); return fin(o,m)
def cut(r,s,m,c,cs,cbev=.05,rot=(0,0,0),M=Matrix(),thick=0,bev=.004,at=(0,0,0)):
    """the part of an ellipsoid that is inside a rounded box: curved plates"""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=64,radius=r); o=bpy.context.object; o.data.transform(Matrix.Diagonal((*s,1))); o.data.transform(Matrix.Translation(V(at)))
    bpy.ops.mesh.primitive_cube_add(size=1); k=bpy.context.object; k.data.transform(Matrix.Diagonal((*cs,1))); k.data.transform(Matrix.Translation(V(c))@Euler(rot).to_matrix().to_4x4())
    b=k.modifiers.new('b','BEVEL'); b.width=cbev; b.segments=8; o.matrix_world=k.matrix_world=M; d=o.modifiers.new('i','BOOLEAN'); d.operation='INTERSECT'; d.object=k; d.solver='EXACT'; k.hide_render=k.hide_viewport=True
    bpy.context.view_layer.update(); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=bpy.data.meshes.new_from_object(e); o.modifiers.clear(); o.data=me; me.materials.clear(); bpy.data.objects.remove(k)
    return fin(o,m,bev,0,seg=2)
T=lambda x,y,z,rx=0,ry=0,rz=0:Matrix.Translation(V((x,y,z)))@Euler((rx,ry,rz)).to_matrix().to_4x4()
# ================= the captain, facing -Y
# legs
def leg(hip,knee,foot,out):
    hip,knee,foot=V(hip),V(knee),V(foot); tube(hip,knee,.135,.1,CLOTH,ex=.03); ball(knee,.1,CLOTH); tube(knee,foot+V((0,0,.1)),.098,.08,CLOTH)
    d=(knee-hip).normalized(); M=frame(hip+d*.24,hip-knee); box((0,-.075,0),(.25,.17,.3),WHITE,M=M,bev=.05,taper=1.08); box((0,-.166,.0),(.12,.03,.24),RED,M=M,bev=.012); box((out*.135,0,-.02),(.05,.16,.2),NAVY,M=M,bev=.018)
    K=frame(knee,(hip-foot),(0,-1,0)); box((0,-.085,0),(.19,.11,.19),RED,M=K,bev=.045); box((0,-.142,0),(.1,.03,.1),STEEL,M=K,bev=.012)
    s=(foot+V((0,0,.1))-knee); M=frame(knee+s*.56,-s); box((0,-.04,0),(.21,.19,.31),WHITE,M=M,bev=.05,taper=1.1); box((0,-.14,.02),(.09,.03,.25),NAVY,M=M,bev=.012); ring(knee+s*.93,s,.1,.03,BLACK)
    F=T(*foot,0,0,out*-.0+out*.35); box((0,-.09,.075),(.2,.4,.15),NAVY,M=F,bev=.05,taper=.85); box((0,-.1,.015),(.23,.45,.06),BLACK,M=F,bev=.018); box((0,-.23,.09),(.18,.13,.11),STEEL,M=F,bev=.04)
leg((-.15,0,1.0),(-.27,-.16,.56),(-.36,.02,0),-1); leg((.15,0,1.0),(.3,-.1,.55),(.42,.16,0),1)
# hips and belt
box((0,0,1.0),(.4,.28,.2),NAVY,bev=.07,taper=1.05); box((0,0,1.1),(.44,.32,.085),BLACK,bev=.03); box((0,-.165,1.1),(.13,.04,.1),GOLD,bev=.015); box((0,-.13,.97),(.17,.08,.2),WHITE,bev=.03,taper=1.3)
for x in(-.19,.19): box((x,-.12,1.08),(.1,.1,.12),STEEL if x<0 else RED,bev=.02,rot=(0,0,x*2)); 
box((.25,0,.98),(.07,.2,.2),WHITE,bev=.03,rot=(0,-.25,0)); box((-.25,0,.98),(.07,.2,.2),WHITE,bev=.03,rot=(0,.25,0))
# belly and chest, turned a little
C=T(0,0,1.12,-.06,0,.1)
for i in range(4): box((0,0,.06+i*.055),(.33+.02*i,.26,.06),CLOTH if i%2 else BLACK,M=C,bev=.022)
box((0,0,.38),(.44,.31,.34),NAVY,M=C,bev=.09,taper=1.28,ty=1.05)
for s in(-1,1):
    box((s*.125,-.155,.43),(.235,.12,.23),WHITE,M=C,bev=.045,taper=1.1,rot=(-.12,0,s*-.22)); box((s*.13,-.222,.48),(.17,.02,.05),RED,M=C,bev=.008,rot=(-.12,0,s*-.22)); box((s*.1,-.14,.255),(.15,.09,.1),RED,M=C,bev=.028,rot=(.12,0,s*-.2))
    box((s*.2,0,.62),(.12,.3,.07),WHITE,M=C,bev=.03,rot=(0,s*.3,0)); box((s*.215,-.02,.3),(.09,.22,.18),STEEL,M=C,bev=.03,rot=(0,s*.15,0))
tube(C@V((0,-.2,.4)),C@V((0,-.255,.4)),.062,.055,STEEL,.008); tube(C@V((0,-.25,.4)),C@V((0,-.262,.4)),.042,.04,GLOW,.004); ring(C@V((0,0,.645)),C.to_3x3()@V((0,-.12,1)),.15,.042,BLACK); ring(C@V((0,0,.69)),C.to_3x3()@V((0,-.12,1)),.135,.026,STEEL)
# jetpack
box((0,.24,.42),(.4,.2,.46),NAVY,M=C,bev=.06); 
for s in(-1,1): tube(C@V((s*.2,.27,.16)),C@V((s*.2,.27,.74)),.105,.09,WHITE,.03); tube(C@V((s*.2,.27,.72)),C@V((s*.2,.27,.8)),.08,.045,RED,.02); tube(C@V((s*.2,.27,.16)),C@V((s*.2,.27,.03)),.06,.1,STEEL,.01); ring(C@V((s*.2,.27,.55)),C.to_3x3()@V((0,0,1)),.1,.014,RED)
# ---- helmet
HM=C@T(0,-.02,.86,.03,0,-.22); e=(1,1.12,1.06); R=.215
cut(R,e,WHITE,(0,0,.03),(1,1,.42),.03,M=HM,bev=.01); ball((0,.0,-.01),R*.955,BLACK,e,M=HM)
cut(R*1.035,e,BLACK,(0,-.2,.012),(.41,.3,.235),.075,M=HM,rot=(-.08,0,0)); cut(R*1.055,(1,1.13,1.05),VISOR,(0,-.2,.018),(.362,.3,.175),.062,M=HM,rot=(-.08,0,0))
cut(R*1.045,e,RED,(0,.05,.2),(.105,.46,.34),.012,M=HM); 
for s in(-1,1): cut(R*1.03,e,RED,(s*.135,.02,.17),(.04,.5,.3),.01,M=HM)
box((0,-.205,-.145),(.2,.1,.085),WHITE,M=HM,bev=.03,rot=(.25,0,0),taper=1.25)
for i in(-1,0,1): box((i*.05,-.256,-.142),(.03,.02,.045),BLACK,M=HM,bev=.006,rot=(.25,0,0))
for s in(-1,1):
    box((s*.15,-.14,-.13),(.08,.17,.1),RED,M=HM,bev=.03,rot=(.1,0,s*.55)); tube(HM@V((s*.195,.02,-.01)),HM@V((s*.25,.02,-.01)),.085,.07,NAVY,.015); tube(HM@V((s*.248,.02,-.01)),HM@V((s*.262,.02,-.01)),.045,.042,GOLD,.005)
box((0,-.235,.135),(.25,.12,.028),RED,M=HM,bev=.012,rot=(.3,0,0),taper=.95); tube(HM@V((.245,.05,.03)),HM@V((.27,.09,.3)),.009,.005,BLACK,.001); ball(HM@V((.27,.09,.3)),.016,HOT)
# ---- the blaster, across the chest
GA,GB=V((-.3,-.40,1.17)),V((.52,-.60,1.66)); gd=(GB-GA).normalized(); B=frame(GA,gd,(0,-1,.0)); L=(GB-GA).length   # local z along the barrel, -y to the camera, x sideways
UPX=1 if (B.to_3x3()@V((1,0,0))).z>0 else -1
g=lambda x,y,z:(UPX*x,y,z)
box(g(.02,0,.2),(.15,.11,.5),WHITE,M=B,bev=.03); box(g(.02,-.057,.2),(.08,.02,.38),RED,M=B,bev=.008); box(g(.0,0,-.16),(.12,.085,.3),NAVY,M=B,bev=.03); box(g(-.02,0,-.32),(.17,.09,.06),BLACK,M=B,bev=.02); box(g(.02,0,.53),(.125,.12,.2),NAVY,M=B,bev=.025)
P=lambda x,y,z:B@V(g(x,y,z)); tube(P(.02,0,.6),P(.02,0,1.0),.046,.04,STEEL,.006); tube(P(.02,0,.98),P(.02,0,1.1),.062,.07,BLACK,.012); tube(P(.02,0,1.095),P(.02,0,1.104),.045,.045,GLOW,.001)
for i in range(4): ring(P(.02,0,.68+i*.075),gd,.053,.0125,GLOW)
box(g(.125,0,.24),(.05,.05,.3),BLACK,M=B,bev=.012); tube(P(.165,0,.12),P(.165,0,.36),.036,.042,BLACK,.008); tube(P(.165,0,.355),P(.165,0,.364),.034,.034,VISOR,.001); box(g(-.12,0,.1),(.13,.07,.1),BLACK,M=B,bev=.02); box(g(-.11,0,.33),(.12,.075,.12),GOLD,M=B,bev=.02); box(g(.02,-.062,.44),(.05,.02,.03),GLOW,M=B,bev=.004)
# ---- arms
def arm(sh,el,ha,s):
    sh,el,ha=V(sh),V(el),V(ha); ball(sh,.12,CLOTH); tube(sh,el,.095,.08,CLOTH,ex=.02); ball(el,.088,CLOTH); tube(el,ha,.08,.06,CLOTH)
    d=el-sh; M=frame(sh+d*.62,-d,(s,-1,0)); box((0,-.03,0),(.17,.15,.15),NAVY,M=M,bev=.045); K=frame(el,(sh-ha),(s*.6,.6,-.3)); box((0,-.06,0),(.12,.09,.13),RED,M=K,bev=.035)
    d=ha-el; M=frame(el+d*.55,-d,(s*.5,-1,.1)); box((0,-.01,0),(.185,.18,.25),WHITE,M=M,bev=.05,taper=1.15); box((0,-.115,.01),(.075,.025,.19),RED,M=M,bev=.01); ring(el+d*.92,d,.068,.022,BLACK)
    # shoulder plate
    A=T(*(sh+V((s*.035,-.005,.045))),0,s*.42,0); cut(.19,(1.02,1.05,.98),RED,(0,0,.115),(1,1,.24),.02,M=A,bev=.012); cut(.198,(1.02,1.05,.98),WHITE,(0,0,-.002),(1,1,.062),.012,M=A,bev=.01); cut(.178,(1.02,1.05,.98),NAVY,(0,0,-.05),(1,1,.07),.01,M=A,bev=.008)
    star=[]; n=10
    for i in range(n): r=.062 if i%2==0 else .027; t=i/n*6.2832+1.5708; star.append((r*math.cos(t),0,r*math.sin(t)))
    me=bpy.data.meshes.new('star'); me.from_pydata(star,[],[list(range(n))]); o=bpy.data.objects.new('star',me); S.collection.objects.link(o); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.02; q.offset=0
    n3=V((s*.3,-.86,.42)).normalized(); o.matrix_world=Matrix.Translation(A@V((0,0,0))+n3*.192)@V((0,-1,0)).rotation_difference(n3).to_matrix().to_4x4(); fin(o,WHITE,0,0,False)
def hand(c,ax,side,s):
    """a fist round something that runs along ax. side: where the knuckles are"""
    c=V(c); ax=V(ax).normalized(); side=(V(side)-ax*V(side).dot(ax)).normalized(); f=ax.cross(side); box((0,0,0),(.1,.075,.115),BLACK,M=frame(c+side*.05,ax,side),bev=.03); box((0,-.03,0),(.085,.035,.09),RED,M=frame(c+side*.055,ax,side),bev=.014)
    for i in range(4):
        z=c+ax*(-.045+i*.03); p=[z+side*.075+f*.04*s,z+side*.04+f*.078*s,z-side*.03+f*.074*s]
        for u,v in zip(p,p[1:]): tube(u,v,.0175,.0165,BLACK,.003,16)
        for u in p: ball(u,.018,BLACK)
sR,sL=C@V((-.335,0,.545)),C@V((.335,0,.545)); hR=P(-.13,-.01,.1); hL=P(-.03,-.02,.53)
arm(sR,(-.56,-.14,1.32),hR+V((-.05,.03,-.02)),-1); arm(sL,(.55,-.25,1.27),hL+V((.03,.02,-.09)),1)
hand(hR,B.to_3x3()@V((UPX,0,.25)),(-.5,-.7,-.2),1); hand(hL,gd,(.25,-.55,-.8),1)
for x in(-1,1):  # hoses
    c=bpy.data.curves.new('h','CURVE'); c.dimensions='3D'; c.bevel_depth=.017; sp=c.splines.new('BEZIER'); sp.bezier_points.add(1); a0,a1=sp.bezier_points; a0.co=HM@V((x*.1,-.17,-.18)); a1.co=C@V((x*.2,.18,.6)); a0.handle_left=a0.handle_right=a0.co+V((x*.09,-.1,-.12)); a1.handle_left=a1.handle_right=a1.co+V((x*.03,-.14,.06)); o=bpy.data.objects.new('h',c); S.collection.objects.link(o); c.materials.append(BLACK); ROOT.append(o)
def word(t,M,size,m,depth=.003):
    c=bpy.data.curves.new('w','FONT'); c.body=t; c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=depth; c.offset=size*.035; o=bpy.data.objects.new('w',c); S.collection.objects.link(o); o.matrix_world=M@Euler((1.5708,0,0)).to_matrix().to_4x4(); c.materials.append(m); ROOT.append(o)
def bolt(M,p,r=.011): q=M@V(p); d=M.to_3x3()@V((0,-1,0)); tube(q-d*.004,q+d*.006,r,r*.85,STEEL,.002,16)
for hip,knee in(((-.15,0,1.0),(-.27,-.16,.56)),((.15,0,1.0),(.3,-.1,.55))):
    hip,knee=V(hip),V(knee); d=(knee-hip).normalized(); M=frame(hip+d*.24,hip-knee)
    word('07',M@T(0,-.183,.055),.085,WHITE)
    for x in(-.095,.095):
        for z in(-.11,.11): bolt(M,(x,-.158,z))
    box((0,-.183,-.075),(.075,.006,.012),WHITE,M=M,bev=.002); box((0,-.183,-.095),(.075,.006,.012),WHITE,M=M,bev=.002)
CP=C
for s in(-1,1):
    M=C@T(s*.125,-.155,.43,-.12,0,s*-.22)
    for x in(-.085,.085): bolt(M,(x,-.063,-.08),.009)
    box((0,-.062,-.055),(.1,.008,.012),BLACK,M=M,bev=.003); box((0,-.062,-.08),(.1,.008,.012),BLACK,M=M,bev=.003)
word('CREW',B@Matrix.Rotation(-1.5708*UPX,4,'Y')@T(-.2*UPX if False else 0,0,0)@T((.2),-.0705,.02*UPX) if False else B@T(UPX*.02,-.07,.2)@Matrix.Rotation(1.5708 if UPX>0 else -1.5708,4,'Y'),.066,WHITE)
for z in(.02,.38): bolt(B,(UPX*.075,-.055,z),.009); bolt(B,(UPX*-.035,-.055,z),.009)
for i in range(3): box((UPX*.02,-.063,.49+i*.03),(.08,.01,.012),BLACK,M=B,bev=.003)
hero=bpy.data.objects.new('hero',None); S.collection.objects.link(hero)
for o in ROOT: m=o.matrix_world.copy(); o.parent=hero; o.matrix_world=m
hero.rotation_euler=(0,0,-.32)
# ================= the world
from mathutils import noise
def terrain():
    n=260; vs=[]; fs=[]
    for i in range(n+1):
        for j in range(n+1):
            u,v=i/n*2-1,j/n; x=u*(6+v*v*400); y=-6+v*v*600; d=math.hypot(x,y); z=0
            z+=noise.noise(V((x*.5,y*.5,0)))*.12*min(1,d/2.5)+noise.noise(V((x*1.9,y*1.9,3)))*.03
            if d>9: z+=(noise.noise(V((x*.05,y*.05,8)))*2.2-.6)*min(1,(d-9)/30)
            if y>120: r=noise.ridged_multi_fractal(V((x*.012,y*.012,2)),1,2.1,6,1,2); z+=max(0,r-.6)*20*min(1,(y-120)/160)*(.35+min(1,abs(x-20)/140))
            vs.append((x,y,z)); 
    for i in range(n):
        for j in range(n): a=i*(n+1)+j; fs.append((a,a+n+1,a+n+2,a+1))
    me=bpy.data.meshes.new('t'); me.from_pydata(vs,[],fs); o=bpy.data.objects.new('t',me); S.collection.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    m=mat('sand','#a8472a',.92); N=m.node_tree.nodes; l=m.node_tree.links; b=next(x for x in N if x.type=='BSDF_PRINCIPLED'); c=N.new('ShaderNodeTexCoord'); h=[]
    t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=1.2; t.inputs['Detail'].default_value=12; l.new(c.outputs['Object'],t.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=lin('#6e2a1e'); r.color_ramp.elements[1].color=lin('#d2703c'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72; l.new(t.outputs[0],r.inputs[0]); l.new(r.outputs[0],b.inputs['Base Color'])
    w=N.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value=1.6; w.inputs['Distortion'].default_value=7; w.inputs['Detail'].default_value=3; w.inputs['Detail Scale'].default_value=1; l.new(c.outputs['Object'],w.inputs['Vector']); g2=N.new('ShaderNodeTexNoise'); g2.inputs['Scale'].default_value=60; g2.inputs['Detail'].default_value=6; l.new(c.outputs['Object'],g2.inputs['Vector']); ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.5; l.new(g2.outputs[0],ad.inputs[0]); l.new(w.outputs[1],ad.inputs[2]); bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.6; bu.inputs['Distance'].default_value=.035; l.new(ad.outputs[0],bu.inputs['Height']); l.new(bu.outputs[0],b.inputs['Normal']); o.data.materials.append(m)
terrain(); ROCK=mat('rock','#6a3226',.9,bump=1,bs=9)
for i in range(60):
    a=random.uniform(-1,1); y=random.uniform(1.5,60)*random.random()+1.6; x=a*(1.2+y*.8)+(.9 if a>0 else -.9); r=random.uniform(.04,.22)*(1+y*.05); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4,radius=r,location=(x,y,r*.2)); o=bpy.context.object
    for v in o.data.vertices: v.co*=1+noise.noise(v.co/r*.9+V((i,0,0)))*.55+noise.noise(v.co/r*3+V((i,0,0)))*.12
    o.scale=(1.2,1,.75); o.data.materials.append(ROCK)
# the ship
bpy.ops.import_scene.gltf(filepath='/tmp/hull.glb'); SK=mat('skin','#ffffff',.32,.15,.6,vcol=True); GL=mat('win','#ffd9a0',.3,emit=3,vcol=True); GS=mat('glass','#16305c',.05,.6,1); FI=mat('fire','#8fd8ff',.3,emit=30)
ship=bpy.data.objects.new('ship',None); S.collection.objects.link(ship); parts=[o for o in bpy.context.selected_objects if o.type=='MESH']
for o in parts:
    n=o.name; big=len(o.data.vertices); print('part',n,big)
    if n.startswith('glowT') : o.hide_render=True; continue
    o.data.materials.clear(); o.data.materials.append(SK if n.startswith('lit1') or n.startswith('lit0') else GL if n.startswith('glow2') else GS if n.startswith('lit3') else FI if n.startswith('glow') else SK)
    m=o.matrix_world.copy(); o.parent=ship; o.matrix_world=m
# ---- light, sky, camera
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; N=w.node_tree.nodes; l=w.node_tree.links; bg=next(x for x in N if x.type=='BACKGROUND'); c=N.new('ShaderNodeTexCoord'); sp=N.new('ShaderNodeSeparateXYZ'); l.new(c.outputs['Generated'],sp.inputs[0]); r=N.new('ShaderNodeValToRGB'); E=r.color_ramp.elements; E[0].position=0; E[0].color=lin('#ff9a4a'); E[1].position=.75; E[1].color=lin('#0b0f2e')
for p,k in((.07,'#f0683c'),(.17,'#a83a5c'),(.34,'#3c2566')): q=E.new(p); q.color=lin(k)
l.new(sp.outputs[2],r.inputs[0]); st=N.new('ShaderNodeTexVoronoi'); st.inputs['Scale'].default_value=130; l.new(c.outputs['Generated'],st.inputs['Vector']); sr=N.new('ShaderNodeValToRGB'); sr.color_ramp.elements[0].position=.02; sr.color_ramp.elements[0].color=(1.6,1.6,2,1); sr.color_ramp.elements[1].position=.06; sr.color_ramp.elements[1].color=(0,0,0,1); l.new(st.outputs[0],sr.inputs[0]); hi=N.new('ShaderNodeMapRange'); hi.inputs[1].default_value=.15; hi.inputs[2].default_value=.5; l.new(sp.outputs[2],hi.inputs[0]); mu=N.new('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='ADD'; l.new(hi.outputs[0],mu.inputs[0]); l.new(r.outputs[0],mu.inputs[6]); l.new(sr.outputs[0],mu.inputs[7]); l.new(mu.outputs[2],bg.inputs[0]); bg.inputs[1].default_value=.75
def sun(rot,e,col,ang): d=bpy.data.lights.new('s','SUN'); d.energy=e; d.color=lin(col)[:3]; d.angle=ang; o=bpy.data.objects.new('s',d); S.collection.objects.link(o); o.rotation_euler=V(rot).to_track_quat('Z','Y').to_euler(); return o
sun((-1,-.5,.72),7.5,'#ffcf9c',.012); sun((.9,.8,.4),6,'#ff7a4a',.02)
def area(p,t,e,col,sz): d=bpy.data.lights.new('a','AREA'); d.energy=e; d.color=lin(col)[:3]; d.size=sz; o=bpy.data.objects.new('a',d); S.collection.objects.link(o); o.location=p; o.rotation_euler=(V(p)-V(t)).to_track_quat('Z','Y').to_euler()
area((2.6,-2.4,2.2),(0,0,1.3),48,'#5a9aff',1.6)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co
def look(p,t,lens,dof=None): co.location=p; co.rotation_euler=(V(p)-V(t)).to_track_quat('Z','Y').to_euler(); cam.lens=lens; cam.clip_end=5000
def planet(p,r,ring=True):
    m=mat('pl','#d98a5a',.9); N=m.node_tree.nodes; l=m.node_tree.links; b=next(x for x in N if x.type=='BSDF_PRINCIPLED'); c=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs[3].default_value=(.8,.8,5); l.new(c.outputs['Object'],mp.inputs[0]); t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=1.6; t.inputs['Detail'].default_value=8; t.inputs['Distortion'].default_value=.5; l.new(mp.outputs[0],t.inputs['Vector']); r2=N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].color=lin('#5a2a5c'); r2.color_ramp.elements[0].position=.32; r2.color_ramp.elements[1].color=lin('#ffd2a0'); r2.color_ramp.elements[1].position=.68; q=r2.color_ramp.elements.new(.5); q.color=lin('#d9603c'); l.new(t.outputs[0],r2.inputs[0]); l.new(r2.outputs[0],b.inputs['Base Color'])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=64,radius=1); o=bpy.context.object; o.location=p; o.scale=(r,)*3; o.rotation_euler=(.35,.4,0); o.data.materials.append(m); [setattr(f,'use_smooth',True) for f in o.data.polygons]; o.visible_shadow=False
    if ring:
        m=mat('ri','#ffd9b0',.8); N=m.node_tree.nodes; l=m.node_tree.links; b=next(x for x in N if x.type=='BSDF_PRINCIPLED'); c=N.new('ShaderNodeTexCoord'); ln=N.new('ShaderNodeVectorMath'); ln.operation='LENGTH'; l.new(c.outputs['Object'],ln.inputs[0]); t=N.new('ShaderNodeTexNoise'); t.noise_dimensions='1D'; t.inputs['Scale'].default_value=9; t.inputs['Detail'].default_value=4; l.new(ln.outputs['Value'],t.inputs['W']); q=N.new('ShaderNodeMapRange'); q.inputs[1].default_value=.38; q.inputs[2].default_value=.62; l.new(t.outputs[0],q.inputs[0]); l.new(q.outputs[0],b.inputs['Alpha'])
        n=160; vs=[(k*math.cos(i/n*6.28319),k*math.sin(i/n*6.28319),0) for i in range(n) for k in(1.35,2.2)]; me=bpy.data.meshes.new('r'); me.from_pydata(vs,[],[(2*i,2*i+1,(2*i+3)%(2*n),(2*i+2)%(2*n)) for i in range(n)]); o=bpy.data.objects.new('r',me); S.collection.objects.link(o); o.location=p; o.scale=(r,)*3; o.rotation_euler=(.35,.4,0); me.materials.append(m); o.visible_shadow=False
if SHOT=='icon': look((-.35,-4.3,.8),(.05,0,1.385),80); ship.scale=(.8,)*3; ship.location=(-78,420,142); ship.rotation_euler=(-.1,.2,-.95); planet((430,1800,560),200)
elif SHOT=='mask': look((-.35,-4.3,.8),(.05,0,1.3),62); ship.scale=(.9,)*3; ship.location=(-88,420,150); ship.rotation_euler=(-.1,.2,-.95); planet((560,1800,620),200)
elif SHOT=='tall': look((-.5,-6.2,.75),(.02,0,1.62),34); ship.location=(-28,230,78); ship.rotation_euler=(-.1,.2,-.95); planet((330,1800,1050),200)
else: look((-.9,-5.2,.75),(-1.2,0,1.4),44); ship.location=(-62,150,36); ship.rotation_euler=(-.1,.2,-.95); planet((-1500,2600,950),330)
S.render.engine='CYCLES'; cy=S.cycles; cy.samples=SPP; cy.use_denoising=True; cy.max_bounces=6; cy.use_adaptive_sampling=True; S.render.resolution_x=W; S.render.resolution_y=H; S.render.image_settings.file_format='PNG'; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Punchy'; S.view_settings.exposure=.4; S.render.filepath=OUT; S.render.threads_mode='AUTO'
bpy.ops.render.render(write_still=True)
