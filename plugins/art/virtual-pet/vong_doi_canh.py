"""Canh vong doi cho 6 loai: doi, om, ban, no trung, lon len, chet."""
import sys
import quai_vat_khop as rig
from ga_cu_cai_ca_canh import *
from meo_cho_canh import pose2,draw2
MON=P(ol='#291a5a',inn='#49398f',b='#a692ea',l='#c6b6fb',s='#7b67c4',bel='#d9b6ea',bels='#b793d6',eye='#1d1233')
BABY=dict(mon=MON,rad=RAD,sea=SEA,ga=GA,cat=P(ol='#4a393a',inn='#b89a8c',b='#f7e6ca',l='#fff6e2',s='#dcbda4',ear='#e0a79c',eye='#2c2028',nose='#b0685f',mk='#c7a798',bel='#fff6e2',bels='#e6cdb2'),dog=P(ol='#431f1f',inn='#9a5a44',b='#e8ac74',l='#f9cf9f',s='#bd7f57',ear='#7a4535',mk='#a3654a',eye='#3a1a1c',nose='#3a1a1c',bel='#fee8c5',bels='#edc797'))
KIND=('mon','rad','sea','dog','cat','ga')
HANDS=dict(mon=dict(rest=(-8.2,-5.6),hip=(-5.2,-6.4),belly=(-3.4,-7.6),nose=(-2.,-13.2),up=(-11.5,-20.),out=(-12.,-10.)),
 sea=dict(rest=(-7.4,-6.),hip=(-6.,-7.),belly=(-3.,-7.),nose=(-2.4,-13.6),up=(-10.4,-15.5),out=(-11.,-10.)),
 ga=dict(rest=(-8.4,-7.),hip=(-8.4,-7.),belly=(-4.6,-8.),nose=(-3.,-14.),up=(-14.,-16.),out=(-13.,-11.)),
 rad=dict(rest=(-10.,-7.),hip=(-8.,-8.),belly=(-4.4,-8.),nose=(-3.,-13.5),up=(-13.,-17.),out=(-12.,-11.)),
 cat=dict(rest=(0.,0.),hip=(0.,0.),belly=(.5,-4.8),nose=(1.6,-10.4),up=(-6.,-14.),out=(-4.,-7.)))
HANDS['dog']=HANDS['cat']
MOUTH=dict(mon=dict(sad='frown',yell='open',w='smile'),cat=dict(sad='frown',smile='w',wavy='frown',smirk='smug',yell='open'),dog=dict(sad='frown',smile='w',wavy='frown',smirk='smug',yell='open'),ga=dict(sad='flat',wavy='flat',smirk='flat',yawn='yell',smile='flat'),rad=dict(sad='frown',yell='open',smirk='smile'),sea=dict(sad='frown',yell='open'))
def conv(k,s):
  o={}
  for a,v in s.items():
    if a in('l','r'):
      h=HANDS[k][v] if isinstance(v,str) else v
      if a=='r' and isinstance(v,str):h=(-h[0],h[1])
      o[{'mon':a+'h','cat':a+'p','dog':a+'p'}.get(k,a+'h')]=h
      if k=='mon':
        if a=='l':o['front']='b'
        if v in('nose','belly'):o['front']='f' if o.get('front')=='f' else ('l' if a=='l' else 'r');o['al']=11.
        if v=='hip':o['al']=11.
    elif a=='sit':
      if k=='mon':o.update(sq=v*.95,y=v*1.,lf=(-4.-2*v,0.),rf=(4.+2*v,0.))
      elif k=='sea':o.update(sq=.7*v,lf=(-3.6-2.4*v,0.),rf=(3.6+2.4*v,0.))
      elif k=='ga':o.update(sq=.6*v,y=3.5*v,lf=(-3.6-.4*v,-3.5*v),rf=(3.6+.4*v,-3.5*v))
      elif k=='rad':o.update(sq=.8*v,lf=(-3.6-2.4*v,0.),rf=(3.6+2.4*v,0.))
      else:o.update(sq=.35*v)
    elif a=='ear':
      if k=='mon':o['ear']=v*.9
      elif k=='cat':o['el']=o['er']=v*.8
      elif k=='dog':o['el']=o['er']=-v*.3
      elif k=='rad':o.update(perk=-v*.75,fold=.3*max(v,0.))
      elif k=='sea':o['gill']=-v*1.2
    elif a=='mouth':o['mouth']=MOUTH[k].get(v,v)
    elif a=='raw':o.update(v)
    else:o[a]=v
  return o
POSE=dict(mon=rig.pose,cat=pose2,dog=pose2,ga=pose3,rad=pose3,sea=pose3)
def keys(k,ks):
  base=(0,conv(k,dict(l='rest',r='rest',open=.8 if k in('mon','cat') else 1.,brow=0.,mouth='flat')))
  ks=[(t,conv(k,s)) for t,s in ks];return [(ks[0][0],{**base[1],**ks[0][1]})]+ks[1:]
def spr(k,p,t):
  """tra ve (anh, mat na) cua con thu"""
  r=[]
  for v in(0,255):
    bg=np.full((H,W,3),v,'uint8')
    if k=='mon':c=C(bg);rig.draw(c,p,t);r.append(c.a)
    elif k in('cat','dog'):r.append(draw2(bg,k=='cat',p,t))
    else:r.append(draw3(bg,k,p,t))
  return r[0],(r[0]==r[1]).all(2)
def put(a,im,m,al=1.):
  a[m]=im[m] if al>=1 else (a[m]*(1-al)+im[m]*al).astype('uint8');return a
def tint(im,col,u):return (im*(1-u)+np.array(col)*u).astype('uint8')
def topof(m,x=46):
  ys=np.where(m[:,max(0,int(x)-3):int(x)+4].any(1))[0];return ys[0] if len(ys) else GY
# ---- do vat
def bowl0(a,x,y=0.,rot=0):
  if rot:
    c=PXs(a);stamp(c,["kkkkkkkk","kccccccd","kkccccdk",".kkkkkk."] if rot%2 else [".kkk.","kcdk.","kccdk","kccdk","kccdk","kcdk.",".kkk."],x-4,GY-5+y,dict(k=(28,40,58),c=BOWL,d=BOWLS));return a
  if abs(y)<.5:return bowl(a,x,0.)
  t=a.copy();bowl(t,x,0.);d=(t!=a).any(2);dy=int(round(y));ys,xs=np.where(d);ok=(ys+dy>=0)&(ys+dy<H);a[ys[ok]+dy,xs[ok]]=t[ys[ok],xs[ok]];return a
ICON=dict(mon=([".oooo.","oyyyyo","gggggg","rrrrrr",".oooo."],dict(o=(232,160,74),y=(252,196,112),g=(120,190,80),r=(130,62,40))),
 rad=(["..b..",".bbb.","bbbbb","bwbbb",".bbb."],dict(b=(110,185,240),w=WHT)),sea=(["oo...",".ooo.","..ooo",".oooo","oo.o."],dict(o=(255,140,100))),
 dog=(["w...w","wwwww",".www.","wwwww","w...w"],dict(w=(170,150,125))),cat=([".bbb.b","bwbbbb","bbbbbb",".bbb.b"],dict(b=(90,150,190),w=DK)),ga=(["..y..",".yoy.","yoyoy",".yoy.","..y.."],dict(y=(235,180,70),o=(200,130,50))))
def think(a,k,x,y,n=3):
  c=PXs(a)
  if n>0:c.px(x-8,y+9,WHT)
  if n>1:
    for i,j in((0,0),(1,0),(0,1),(1,1)):c.px(x-7+i,y+6+j,WHT)
  if n>2:
    m=ell(x,y,7,5.4,0,2.4);o=np.hypot(0,0);e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];a[e&~m]=(70,78,100);a[m]=(250,250,253);r,pal=ICON[k];stamp(c,r,x-len(r[0])/2+.5,y-len(r)/2+.5,pal)
def rumble(a,t,x=46,y=47):
  c=PXs(a)
  for s in(-1,1):
    for i in range(4):c.px(x+s*(12+(t%4))+(i%2)*s,y-3+i*2,(255,220,130))
def sweat(a,x,y):stamp(PXs(a),[".b.","bbb","bwb",".b."],x,y,dict(b=(120,190,240),w=WHT))
def poop(a,x,t):
  stamp(PXs(a),["...k....","..kbk...",".kbbbk..",".kblbbk.","kbbbbbbk","kblbbbbk",".kkkkkk."],x-4,GY-7,dict(k=(62,38,30),b=(134,86,56),l=(172,120,84)))
  for i in(-1,1):
    for j in range(4):PXs(a).px(x+i*2.5+S(t/3+j*1.3)*.9,GY-10-j-(t//6)%2,(150,190,110))
def fly(a,x,y,t):
  c=PXs(a);c.px(x,y,(120,122,140));c.px(x+1,y,(84,86,104));w=-1 if t%2 else 0;c.px(x-1,y+w,(200,215,235));c.px(x+2,y+w,(200,215,235))
def mud(im,m,x,y0,amt=1.):
  for dx,dy,r in((-6.5,-17,2.3),(5.6,-7.5,2.6),(-3.6,-4.8,2.1),(6.8,-20.5,1.5),(1.2,-10.2,1.2)):
    if r*amt<.7:continue
    e=ell(x+dx,y0+dy,r*amt*1.25,r*amt,0,2)&m&(im.sum(2)>220);im[e]=(im[e]*.3+np.array((104,78,58))*.7).astype('uint8')
def thermo(a,x,y,u):
  c=PXs(a)
  for i in range(8):
    c.px(x+i,y-i*.22,(238,244,250));c.px(x+i,y-1-i*.22,(238,244,250))
    if i/8<u:c.px(x+i,y-i*.22,(235,70,80))
  c.px(x+8,y-2,(235,70,80));c.px(x+8,y-3,(235,70,80))
def icepack(a,x,y):stamp(PXs(a),["...kk...","..kbbk..",".kbwbbk.","kbwbbbbk",".kkkkkk."],x-4,y-4,dict(k=(50,90,140),b=(150,205,245),w=WHT))
def sneeze(a,x,y,k,d=1):
  c=PXs(a)
  for i in range(7):an=-.7+i*.23;r=3+k*2.4;c.px(x+d*r*Co(an),y+r*S(an)+k*.3,(205,235,225))
# ---- 1. DOI
def hungry(k):
  T={
  'mon':[(0,dict(l='hip',r='hip',brow=.7,open=.65,mouth='smirk')),(20,{}),(23,dict(pu=(0.,1.),brow=0.,open=.9,mouth='flat',hd=(0.,1.5))),(38,dict(r='belly',l='rest',blush=1,mouth='wavy')),(52,{}),(56,dict(r='rest',turn=-.8,pu=(-1.,0.),hd=(-1.,-.5),mouth='flat',brow=.5)),(72,{}),(76,dict(turn=.6,pu=(1.,.6),open=1.,brow=-.4,ear=.8,mouth='sad',hd=(0.,1.))),(95,{})],
  'cat':[(0,dict(open=.55,mouth='smile')),(12,dict(pu=(1.,1.),turn=.4)),(20,dict(r=(5.,-3.))),(26,dict(r=(9.,-1.),open=.4)),(34,dict(r=(5.,-3.))),(40,dict(r=(10.,-1.))),(48,dict(r='rest',turn=0.,pu=(0.,0.),open=1.15)),(58,dict(mouth='open',hd=(0.,-1.2),open=.6)),(66,dict(mouth='sad',hd=(0.,0.))),(72,dict(mouth='open',hd=(0.,-1.2))),(80,dict(mouth='sad',hd=(0.,1.),ear=.7)),(95,{})],
  'dog':[(0,dict(mouth='smile',open=1.,pu=(1.,1.),turn=.4)),(14,dict(tilt=.2,ear=.6)),(26,dict(turn=0.,pu=(0.,0.),open=1.15,brow=-.8,ear=1.,mouth='sad',tilt=0.)),(42,dict(r='out',tilt=.15)),(60,{}),(66,dict(r='rest',hd=(0.,2.6),raw=dict(sq=.35),tilt=0.,pu=(0.,-1.))),(95,{})],
  'ga':[(0,dict(turn=.8,brow=.9,open=.8)),(10,dict(hd=(9.,10.),raw=dict(tail=2.))),(13,dict(hd=(0.,0.),raw=dict(tail=0.))),(18,dict(hd=(9.,10.))),(21,dict(hd=(0.,0.))),(30,dict(l='out',r='out',mouth='yell',puff=1.4)),(42,dict(mouth='flat',puff=0.)),(46,dict(raw=dict(rf=(1.,-1.)),lean=-1.5)),(49,dict(raw=dict(rf=(9.,-4.)),lean=-2.)),(54,dict(raw=dict(rf=(3.6,0.)),lean=0.,l='hip',r='hip')),(66,dict(turn=0.,mouth='flat')),(76,dict(sit=1.,brow=0.,open=.6,pu=(0.,1.),r='belly',l='belly')),(95,{})],
  'rad':[(0,dict(ear=.6,open=.8,mouth='flat')),(12,dict(l='belly',r='belly',pu=(0.,1.),mouth='wavy')),(30,{}),(38,dict(pu=(0.,-1.),open=1.1,mouth='O',l='rest',r='rest')),(48,dict(r=(5.,-23.),mouth='open',open=1.15)),(60,{}),(64,dict(brow=-.5,mouth='sad',r='rest',ear=1.,pu=(0.,0.),open=.9)),(76,dict(sit=1.,hd=(0.,1.))),(95,{})],
  'sea':[(0,dict(l='up',r='up',mouth='grin',brow=.6,open=.9,puff=1.2,ear=-1.)),(20,{}),(28,dict(l='rest',r='rest',puff=0.,mouth='wavy',ear=.9,brow=-.4,hd=(0.,1.5),open=.8)),(38,dict(l='up',r='up',mouth='grin',brow=.6,hd=(0.,0.),ear=-.6)),(48,{}),(56,dict(l='belly',r='belly',mouth='sad',ear=1.,brow=-.5,sit=1.,blush=1)),(95,{})]}[k]
  ks=keys(k,T)
  def f(a,t):
    p=POSE[k](ks,t);rb={'mon':(20,38),'cat':(0,0),'dog':(26,38),'ga':(66,86),'rad':(10,30),'sea':(22,40)}[k]
    r=rb[0]<=t<rb[1] or (t>82 and k in('mon','sea','rad'))
    if r:p['x']=46+S(t*2.6)*.6
    if k=='dog':p['tail']=(S(t*.9)*(1.4 if t<26 else .5),0. if t>26 else .4);p['r']=0
    if k=='dog' and 42<=t<62:p['rp']=(4.,-8-S(t*.7)*2)
    if k=='cat':p['tail']=(S(t/3)*1.4,.4)
    if k=='rad':p['top']=S(t/8)*.8
    im,m=spr(k,p,t);bx={'cat':62+(4 if t>=26 else 0)*min(1,max(0,(t-22)/4))+(5*min(1,max(0,(t-36)/4))),'dog':63,'ga':61,'sea':22}.get(k,66)
    if k=='ga' and t>=48:
      j=t-48;y=-j*4.2+j*j*.32
      if j<14:bowl0(a,61+j*1.6,min(0,y),1+j//2%2+0)
      else:bowl0(a,61+14*1.4,0,1)
      put(a,im,m)
    else:bowl0(a,bx);put(a,im,m)
    if r and t%2:rumble(a,t)
    st={'mon':76,'cat':50,'dog':44,'ga':70,'rad':66,'sea':60}[k]
    if t>=st:think(a,k,72,24,min(3,(t-st)//3+1))
    return a
  return f
# ---- 2. OM
GRN=(140,185,120)
def sick(k):
  T={
  'mon':[(0,dict(l='hip',r='hip',brow=.6,open=.55,mouth='smirk')),(16,{}),(24,dict(hd=(0.,-1.6),mouth='O',open=.3,brow=0.)),(30,dict(hd=(1.5,3.),eye='c',mouth='open')),(35,dict(l='rest',r='rest',hd=(0.,1.),eye='n',open=.4,mouth='wavy',sit=1.,ear=.9)),(95,{})],
  'cat':[(0,dict(open=.4,mouth='flat',ear=.5)),(14,dict(hd=(0.,-1.4),eye='c')),(20,dict(hd=(1.4,2.6),mouth='open',eye='c')),(26,dict(hd=(0.,1.),eye='n',open=.35,mouth='sad')),(40,dict(turn=-.7,pu=(-1.,0.),mouth='flat',ear=.2)),(56,dict(turn=.0,pu=(0.,0.),mouth='sad',ear=.8,hd=(0.,2.))),(95,{})],
  'dog':[(0,dict(open=.5,mouth='sad',raw=dict(mode='side',x=42.,hip=(0.,3.4),sho=(0.,3.8),hd=(2.4,3.),f=((3.,0.),(3.,0.),(6.,0.),(5.,0.)),tail=(0.,-3.),turn=.5))),(18,dict(eye='c')),(26,dict(hd=(2.,0.),mouth='O',eye='c')),(31,dict(hd=(4.,3.4),mouth='open')),(36,dict(hd=(2.4,3.),eye='n',open=.6,brow=-.6,mouth='sad')),(95,{})],
  'ga':[(0,dict(sit=1.,puff=1.2,brow=.8,open=.55)),(20,dict(hd=(-1.,-2.),eye='c')),(27,dict(hd=(3.,3.),mouth='yell',l='out',r='out')),(32,dict(hd=(0.,0.),l='rest',r='rest',mouth='flat',eye='n',open=.7,brow=1.)),(52,dict(brow=0.,open=.4)),(95,{})],
  'rad':[(0,dict(ear=1.,open=.5,mouth='wavy',sit=.4)),(18,dict(hd=(0.,-1.),mouth='O',eye='c')),(25,dict(hd=(2.,3.),mouth='open')),(31,dict(hd=(0.,1.),eye='n',mouth='sad',open=.5,sit=1.)),(95,{})],
  'sea':[(0,dict(l='up',r='rest',mouth='grin',open=.6,ear=.4)),(16,dict(l='rest',hd=(0.,-1.4),mouth='O',eye='c')),(24,dict(hd=(1.5,2.6),mouth='open')),(30,dict(eye='n',open=.45,mouth='wavy',hd=(0.,1.),sit=1.,ear=1.)),(95,{})]}[k]
  ks=keys(k,T);sn={'mon':28,'cat':19,'dog':30,'ga':26,'rad':24,'sea':23}[k]
  def f(a,t):
    p=POSE[k](ks,t)
    if t>40:p['x']+=S(t*2.7)*.55;p['tilt']=p.get('tilt',0)+S(t/9)*.06
    if k=='dog' and t>50:p['tail']=(S(t*.8)*1.2 if t%30<16 else 0.,-3.)
    if k=='rad':p['top']=S(t/9)*1.2
    im,m=spr(k,p,t);u=min(.34,.12+t/200);dark=im.sum(2)<190;j=tint(im,GRN,u);j[dark]=im[dark];put(a,j,m)
    hx0=p['x']+p['hd'][0]*.9;ty=topof(m,hx0)
    dx,my={'mon':(0,49),'cat':(0,46),'dog':(10.5,52),'ga':(0,48),'rad':(-1,48),'sea':(0,49)}[k]
    if t>=46:
      u2=min(1,(t-46)/6);thermo(a,hx0+dx+3+(1-u2)*14,my-(1-u2)*10+0,min(.95,max(0,(t-54)/26)))
    if t>=60:
      ix=hx0+(9 if k=='dog' else 0);ty=topof(m,ix);y=ty+1+{'mon':3,'rad':8,'sea':6,'ga':4}.get(k,1);icepack(a,ix,min(y,8+(t-60)*4))
      if t>70 and (t//8)%2:
        for s in(-1,1):PXs(a).px(ix+s*7,y-6-(t%8)*.5,(235,240,250));PXs(a).px(ix+s*7+1,y-7-(t%8)*.5,(235,240,250))
    if sn<=t<sn+7:sneeze(a,hx0+5+dx,my,t-sn)
    if k=='ga' and sn<=t<sn+26:
      j=t-sn;stamp(PXs(a),[".yy","yy.","w.."],58+j*.6+S(j/3)*3,22+j*1.1,dict(y=GA['b'],w=GA['s']))
    if k=='sea' and sn<=t<sn+20:
      for i in range(4):ring(a,54+i*5+(t-sn)*.7,42-(t-sn)*(1+.2*i)+i*2,1.8+i%2,(150,225,240))
    return a
  return f
# ---- 3. BAN
def dirty(k):
  T={
  'mon':[(0,dict(l='rest',r='rest',open=.7,mouth='flat',brow=.3)),(14,dict(l='up',turn=-.4,hd=(-1.5,.5),pu=(-1.,0.))),(24,dict(eye='c',mouth='O',hd=(-2.4,0.))),(28,dict(eye='x',mouth='wavy',l='rest',hd=(2.,-1.),turn=0.,ear=.8,pu=(0.,0.))),(44,dict(r='nose',eye='n',open=.6,pu=(1.,.6),mouth='flat',hd=(0.,0.))),(74,{}),(80,dict(r='hip',l='hip',brow=.7,mouth='smirk',pu=(0.,0.),ear=0.,blush=1)),(95,{})],
  'cat':[(0,dict(open=.8,mouth='flat',pu=(1.,1.),turn=.5)),(14,dict(mouth='sad',ear=.8,open=.35,hd=(-1.6,-.6))),(26,dict(turn=-.6,pu=(-1.,0.))),(34,dict(l='out',turn=-.3,pu=(-1.,1.),open=.9)),(58,dict(l='rest',turn=.4,pu=(1.,1.),open=.4)),(62,dict(r=(5.,-3.))),(88,{}),(95,dict(r='rest'))],
  'dog':[(0,dict(raw=dict(mode='side',x=40.,mouth='pant',tongue=1.,tail=(0.,.4)))),(10,dict(raw=dict(hip=(0.,3.),sho=(0.,3.6),hd=(1.,3.)),eye='h')),(44,{}),(50,dict(raw=dict(hip=(0.,0.),sho=(0.,0.),hd=(0.,0.)),eye='c',mouth='smile')),(74,{}),(78,dict(eye='n',open=1.15,mouth='smile',raw=dict(turn=.2,tilt=.18))),(95,{})],
  'ga':[(0,dict(brow=.6,open=.8)),(10,dict(pu=(1.,-1.),turn=.4)),(18,dict(turn=-.5,pu=(-1.,-1.),brow=1.)),(26,dict(turn=0.,pu=(0.,0.),l='out',r='out',puff=1.3,mouth='yell')),(66,{}),(70,dict(puff=0.,l='rest',r='rest',mouth='flat',eye='x')),(82,dict(eye='n',open=.6,brow=1.,l='hip',r='hip')),(95,{})],
  'rad':[(0,dict(mouth='smile',eye='h')),(24,dict(eye='n',mouth='O',pu=(0.,1.))),(36,dict(r='out',pu=(1.,.4))),(46,dict(l='out',pu=(-1.,.4))),(58,dict(l='rest',r='rest',pu=(0.,0.),mouth='smile',eye='h',blush=1)),(95,{})],
  'sea':[(0,dict(mouth='smirk',brow=.5,open=.85)),(12,dict(pu=(0.,1.),brow=0.,open=1.1,mouth='O')),(22,dict(l='up',r='up',mouth='yell',open=1.15,ear=-1.5,pu=(0.,0.),hd=(0.,-1.))),(36,dict(l='rest',r='rest',mouth='wavy',ear=.8,hd=(0.,0.),open=.8)),(46,dict(r=(8.,-10.),pu=(1.,.6),turn=.3)),(70,dict(r='nose',turn=0.,pu=(1.,.4),mouth='sad',brow=-.4)),(95,{})]}[k]
  ks=keys(k,T)
  def f(a,t):
    p=POSE[k](ks,t);amt=1.
    if k=='cat':
      p['tail']=(S(t/2.5)*1.5,.6)
      if 34<=t<58:p['lp']=(-4+S(t*2.4)*1.6,-7.)
      if 62<=t<88:p['rp']=(6+3*S(t*1.1),-2-max(0,Co(t*1.1))*2)
    if k=='dog':
      p['tail']=(S(t*1.2)*1.5,.4)
      if 12<=t<44:q=S(t*.9);p['x']=42+q*3;p['f']=((q*4,-max(0,q)*5),(-q*4,-max(0,-q)*5),(q*4,-max(0,-q)*5),(-q*4,-max(0,q)*5));p['tilt']=q*.35
      if 50<=t<74:q=S(t*2.6);p['x']=41+q*1.3;p['tilt']=q*.3;p['el'],p['er']=.6+q*.7,.6-q*.7;p['hd']=(q*1.2,0.)
      amt=min(1.2,t/30) if t<52 else max(.45,1.2-(t-52)/24)
    if k=='ga' and 26<=t<66:q=S(t*1.7);p['lh']=(-13.,-11-q*4);p['rh']=(13.,-11+q*4);p['hd']=(q*1.4,-.6);p['turn']=.4*S(t*.5)
    if k=='mon' and 28<=t<42:p['x']=46+S(t*2.2)*.8
    if k=='sea' and 46<=t<70:p['rh']=(9+S(t*1.6)*1.6,-10+Co(t*1.6)*1.6)
    if k=='rad':p['top']=S(t/6)*1.2;p['lean']=S(t/6)*.8
    px_=22 if k in('mon','sea','rad') else 70
    if k in('mon','sea') :px_=72
    if k=='rad':px_=74
    if k=='dog':
      m0=ell(42,GY+.4,17,2.6,0,2)&(YY<GY);a[m0]=(104,78,58);a[m0&(YY<GY-1.6)]=(134,104,78)
    else:
      if k=='cat' and t>=62:
        u=min(1,(t-62)/24);
        if u<.8:poop(a,72,t)
        m0=ell(72,GY+.4,8,7.6*u,0,2)&(YY<GY);a[m0]=DIRT[0];a[m0&(((XX*3+YY*5).astype(int)%6)==0)]=DIRT[2]
        if t<88:
          for i in range(3):j=(t+i*3)%7;PXs(a).px(60+j*1.7+i,52-j*1.8+j*j*.3,DIRT[i])
      else:poop(a,px_,t)
    im,m=spr(k,p,t);mud(im,m,p['x']+(6 if k=='dog' else 0),GY+(6 if k=='dog' else 0),amt);put(a,im,m)
    if k=='dog' and 50<=t<76:
      for i in range(12):
        j=(t+i*3)%9;an=i*.55+3.3;PXs(a).px(44+(10+j*2.6)*Co(an),40+(8+j*1.8)*S(an)+j*j*.14,(120,90,66) if i%2 else (150,116,88))
    for i in range(2 if k!='dog' else 0):
      an=t/4.5*(1 if i else -1)+i*2.4;r=1. if not(k=='ga' and 26<=t<66) else 1.35;fly(a,46+17*r*Co(an),26+(6+2*i)*S(an*1.6),t)
    if k=='rad' and t>60:pass
    return a
  return f
# ---- 4. NO TRUNG
EGG=dict(mon=('#d8ccfd','#ebe3ff','#9f8fd5','#2c1f58'),rad=('#fef6cf','#fffdec','#e0bd90','#6d4f41'),sea=('#97f5e3','#d6fff4','#46b3c4','#1f5a72'),dog=('#fdf0cb','#fffaea','#dfb991','#69493c'),cat=('#f9e7c9','#fff6e4','#d7bba2','#614847'),ga=('#fee46b','#fff6b8','#f5ae3b','#8a4a1c'))
def egg(a,k,x,y,rot,crack=0.,part=0,al=1.):
  """part 0: ca qua, 1: nua tren, 2: nua duoi"""
  b,l,s,o=map(hx,EGG[k]);c_,n=math.cos(rot),math.sin(rot);piv=GY+y
  LX=(XX-x)*c_+(YY-piv)*n;LY=-(XX-x)*n+(YY-piv)*c_+.5
  v=LY+11;r=np.where(v<0,15.5,11.);full=(np.abs(LX/11.2)**2.1+np.abs(v/r)**2.1)<=1;full&=np.abs(v)<r-.7
  zz_=-13.2+1.5*np.abs(((LX+22)%5)-2.5)-.8
  m=full if part==0 else full&(LY<zz_) if part==1 else full&(LY>=zz_)
  im=np.zeros((H,W,3),'uint8');im[m]=b
  im[m&((np.abs((LX+1)/9.4)**2.1+np.abs((v+1.6)/(r-.6))**2.1)>1)]=s;im[m&((LX+3.6)**2/6+(LY+19.5)**2/13<=1)]=l
  G=lambda e,c:im.__setitem__(m&e,c)
  if k=='rad':
    e=np.abs(LY+13+.9*np.sin(LX*1.3))<=1.9;G(e,hx('#6fb052'));G(e&(np.sin(LX*2.1)>.2)&(LY>-12.6),hx('#3f6b3c'))
  elif k=='sea':
    for y0 in(-19.5,-12.5,-6):G(np.abs(LY-y0+1.4*np.abs(((LX+20)%5)-2.5)-1.6)<=.95,hx('#53c0d0'))
  elif k=='dog':
    for ex,ey,r_ in((-5,-18,2.3),(4.6,-10,2.7),(-7,-8,1.3),(3,-20,.9),(0,-13.5,.8),(-2,-5.5,1)):G((LX-ex)**2+(LY-ey)**2<=r_*r_,hx('#cb9c76'))
  elif k=='ga':
    for ex,ey,r_ in((3.6,-20,1.5),(-5.5,-13.5,1.2),(5.6,-13.5,1),(1.2,-7.8,2.1),(-6,-6,.9)):G((LX-ex)**2+(LY-ey)**2<=r_*r_,hx('#f3ab3a'))
  elif k=='cat':
    for ex,ln in((-3.4,3.4),(0,5.6),(3.4,3.4)):G((np.abs(LX-ex)<=.9)&(LY<-24.4+ln),hx('#b8a093'))
    for ey in(-15,-11):G((np.abs(LX)>6.6)&(np.abs(LY-ey)<=.7),hx('#b8a093'))
  elif k=='mon' and part!=1 or k=='mon':
    for s_ in(-1,1):G((np.abs(LX-s_*5)<=1.6)&(np.abs(LY+13)<=.5),hx('#8776bd'))
    G((np.abs(LX)<=1.3)&(np.abs(LY+8)<=.5),hx('#6f5fa8'))
    if part!=2:
      for s_ in(-1,1):
        e=(np.abs(LX-s_*(8.4-(LY+20)*.15))<=1.5+(LY+20)*.16)&(LY>-25)&(LY<-18)&~full;im[e]=hx('#b5a5eb');m=m|e
  if crack>0 and part==0:im[m&(np.abs(LY-zz_)<=.62)&(LX<-11+22*crack)]=o
  if crack>.6 and part==0:im[m&(np.abs(LX-2-.4*np.sin(LY*2))<=.5)&(LY<zz_)&(LY>-20)]=o
  e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];im[e&~m]=o;m=m|e;m[GY+1:]=False;put(a,im,m,al);return a
def baby(a,k,x,y,sq=0.,look=0.,eye='n',mouth='flat',ear=0.,cap_=0,wig=0.,rot=0.):
  c=L(BABY[k]);q=c.q;X=x;Y=GY+y;rx,ry=9.2+sq*2,(7.2 if k!='rad' else 7.6)-sq*2;cy=Y-ry;R=lambda dx,dy:(X+dx*rx/9.2+wig*(-dy)/9,cy+dy*ry/7.2)
  if rot:
    cy=Y-(ry+rx)/2+(rx-ry)/2*math.cos(2*rot);cr,sr=math.cos(rot),math.sin(rot);R=lambda dx,dy:(X+dx*rx/9.2*cr-dy*ry/7.2*sr,cy+dx*rx/9.2*sr+dy*ry/7.2*cr)
  if k=='mon':
    for s in(-1,1):c.g(poly([R(s*8.2,-3),R(s*3.6,-6),R(s*(7.4+ear),-11.4)]),'b',None,'s','inn')
  elif k=='cat':
    for s in(-1,1):c.g(poly([R(s*8.4,-3),R(s*3.,-6),R(s*(7.4+ear),-11.2)]),'b',None,'s','inn');c.fill(poly([R(s*7.2,-5),R(s*5,-6),R(s*(6.8+ear),-8.8)]),q['ear'])
  elif k=='sea':
    c.g(cap(R(7,2),R(13,-1+wig),1.7,1.));c.g(poly([R(12,-.6+wig),R(16,-4.6+wig),R(15.4,2.4+wig)]))
    for s in(-1,1):c.g(cap(R(s*8,3.6),R(s*(12+abs(ear)),5.2-ear*3),1.8,1.))
    c.g(poly([R(-2.4,-6),R(wig*.6,-11.4),R(2.6,-6)]))
  elif k=='rad':
    c.g(cap(R(0,-6),R(wig*.8,-9),.9,.8),'leafs',None,None,'leafs')
    for s in(-1,1):c.g(ell(*R(s*3.6+wig,-10.6-ear),2.9,1.7,s*-.45,2),'leaf',None,'leafs','leafs')
  m=ell(X,cy,rx,ry,rot,2.35);c.g(m);c.fill(ell(*R(-3.2,-3.4),3,1.5,rot,2)&m,q['l'])
  if k=='dog':
    c.fill(ell(*R(look*1.4,4),5,3,0,2)&m,q['bel'])
    for s in(-1,1):e1=R(s*9.5,-7-ear);c.g(bez(R(s*5,-5.6),e1,R(s*11.4,1.4-ear*5),1.7,2.4),'mk',None,'ear','inn')
  if k=='ga':
    for s in(-1,1):c.g(cap(R(s*8.4,1.4),R(s*(10.6+ear),3-ear*4),1.9,1.1),'b',None,'s','s')
    c.g(cap(R(0,-6.4),R(wig*.5+.6,-9.4),1,.6),'b',None,'s','inn')
  K_=q['eye'];o=look*2
  for s in(-1,1):
    ex,ey=R(s*4.6+o,-.6);ex,ey=math.floor(ex+.1),int(round(ey))
    if eye=='h':
      for i,j in((-1,1),(0,0),(1,0),(2,1)):c.px(ex+i,ey+j,K_)
    elif eye=='c':
      for i in(-1,0,1,2):c.px(ex+i,ey+1,K_)
    else:
      for j in(-1,0,1):
        for i in(0,1):c.px(ex+i,ey+j,K_)
      c.px(ex,ey-1,WHT)
      if eye=='a':
        for i in(-1,0,1,2):c.px(ex+i,round(ey-2+(i-.5)*-s*.6),K_)
  mx,my=R(o*1.2,2.6);mx,my=int(round(mx)),int(round(my))
  if k=='ga':
    for i in(-1,0,1):c.px(mx+i,my-1,q['beak'])
    if mouth=='open':
      c.px(mx,my,RED);c.px(mx,my+1,q['beaks'])
    else:c.px(mx,my,q['beaks'])
  else:
    if k in('cat','dog'):
      for i in((-1,0,1) if k=='dog' else (0,)):c.px(mx+i,my-1,q['nose'])
      my+=1
    if mouth=='open':
      for i,j in((-1,0),(0,0),(1,0),(0,1)):c.px(mx+i,my+j,RED if j==0 else TNG)
    elif mouth=='smile':
      for i,j in((-2,-1),(-1,0),(0,0),(1,0),(2,-1)):c.px(mx+i,my+j,K_)
    else:
      for i in(-1,0,1):c.px(mx+i,my,K_)
  a[:]=c.done(a,1)
  if cap_:
    b,l,s_,ol=map(hx,EGG[k]);tx,ty=R(0,-7.4);g=PXs(a)
    stamp(g,["...kkkk...",".kkbbbbkk.","kbllbbbbsk","kblbbbbbsk","kbkbbkbbks","k.k.kk.k.k"][:6],tx-4.5+wig,ty-4,dict(k=ol,b=b,l=l,s=s_))
  return a
def hatch(k):
  def f(a,t):
    if t<50:
      sh_=0.
      for s0,s1,am in((8,16,.1),(24,33,.15),(37,50,.2)):
        if s0<=t<s1:sh_=am*S((t-s0)*1.7)
      cr=0 if t<16 else .35 if t<33 else .7 if t<42 else 1.
      y=-abs(S((t-37)*.85))*2.2 if 37<=t<50 else 0
      egg(a,k,46,y,sh_,cr);
      if t in(16,17,33,34,42,43):
        for i in range(4):PXs(a).px(46+(i-1.5)*8,38-(t%2)*3-(i%2)*2,hx(EGG[k][0]))
      return a
    j=t-50;u=j/10
    if j<16:   # hai nua vo bay ra
      yy=-j*3.4+j*j*.24;egg(a,k,46-j*1.7,yy-(3 if j<2 else 0),-.13*j,0,1,1 if j<10 else .5);egg(a,k,46+j*1.7,min(0,-j*1.3+j*j*.16),.1*j,0,2,1 if j<10 else .5)
    jump=max(0,S(min(1,j/9)*math.pi))*11;sq=.8*math.exp(-(j-9)/4)*Co((j-9)*1.1) if j>=9 else -.35
    pr=dict(eye='c' if j<18 else 'n',mouth='flat',cap_=j<34,sq=sq,look=0.,ear=0.,wig=0.)
    if 18<=j<30:pr['look']=-1. if j<24 else 1.
    y=-jump
    if j>=30:   # tinh cach
      q=j-30;b=abs(S(q*.62))
      if k=='mon':pr.update(eye='a',mouth='open' if q%8<5 else 'flat',sq=-.2 if q%8<5 else .3,cap_=q<6)
      elif k=='cat':pr.update(eye='n' if q<4 else 'c',mouth='open' if 0<=q<7 else 'flat',sq=.35 if q>7 else -.2,ear=0.,cap_=1)
      elif k=='dog':pr.update(eye='h',mouth='open',ear=b*.9,wig=S(q*1.2)*.6,cap_=0,sq=.35-b*.6);y=-b*5
      elif k=='ga':pr.update(eye='a',mouth='open' if q%4<2 else 'flat',ear=1.2 if q%4<2 else 0,sq=.2 if q%4<2 else 0,cap_=q<5)
      elif k=='rad':pr.update(eye='n' if q<3 else 'h',mouth='smile',wig=S(q/2.2)*1.6,cap_=0)
      else:pr.update(eye='h',mouth='open',ear=S(q*1.1)*.8,wig=S(q*1.1)*1.4,cap_=0,sq=.2+.2*S(q*1.1));y=-max(0,S(q*.45))*4
    baby(a,k,46,y,**pr)
    if j>=30 and k in('dog','sea') and True:
      for i,(x0,y0) in enumerate(((28,34),(64,32))):
        if (t+i*4)%8<4:star(PXs(a),x0,y0,1)
    if 10<=j<46:
      for i,(x0,g) in enumerate(((27,0),(31,1),(62,0),(66,1))):PXs(a).px(x0,GY-1,hx(EGG[k][g]));PXs(a).px(x0+1,GY-1,hx(EGG[k][2]))
    return a
  return f
# ---- 5. LON LEN
BLK=dict(mon=((222,120,150),(250,170,190)),rad=((112,160,96),(160,200,130)),sea=((236,150,96),(252,196,140)),dog=((86,130,190),(136,178,226)),cat=((150,104,168),(196,152,210)),ga=((196,74,74),(236,124,110)))
def grow(k):
  ks=keys(k,[(0,dict(open=.5,mouth='flat')),(6,dict(eye='c',mouth='yawn',l='up' if k not in('cat','dog') else 'rest',r='up' if k not in('cat','dog') else 'rest',hd=(0.,-1.2))),(18,{}),(24,dict(l='rest',r='rest',eye='n',open=.3,mouth='flat',hd=(0.,1.),sit=1.)),(40,{})])
  b,l=BLK[k];d=tuple(int(v*.68) for v in b);ol=tuple(int(v*.34) for v in b)
  def f(a,t):
    if 34<=t<84:   # trang di qua, roi mat troi
      u=(t-34)/50;x=8+76*u;y=24-9*S(u*math.pi)
      if t<74:m=ell(x,y,4,4,0,2)&~ell(x+2.2,y-1.2,3.6,3.6,0,2);a[m]=(245,235,180)
      for i,(sx,sy) in enumerate(((20,20),(36,15),(58,17),(76,22))):
        if t<72 and (t+i*5)%14<9:PXs(a).px(sx,sy,(220,226,250))
    if t>=74:
      y=26-min(1,(t-74)/8)*8;m=ell(80,y,3.6,3.6,0,2);a[m]=(255,205,90)
      for i in range(8):an=i*.785+t*.05;PXs(a).px(80+6*Co(an),y+6*S(an),(255,205,90))
    im=None
    if t<34:
      p=POSE[k](ks,t);im,m=spr(k,p,t);put(a,im,m)
    if t>=22:
      u=min(1,(t-22)/12);g=0 if t<44 else min(1,(t-44)/34);puls=S(t/4)*.35
      hop=S((t-44)*1.9)*.7 if any(s<=t<s+5 for s in(46,56,66)) else 0
      rx=12.5+g*3.6+puls*.4+abs(hop);top=10.5+g*11.5+puls+hop
      if t<34:top=11+18*S(u*math.pi*.5) if u<1 else 14;top=11+(1-abs(u*2-1))*14
      m=(np.abs((XX-46)/rx)**2.6+np.abs((YY-GY)/top)**2.2<=1)&(YY<GY)
      if t<34:m&=(YY>GY-32*u)
      a[m]=b;a[m&((XX.astype(int)//5+YY.astype(int)//5)%2==0)]=l
      a[m&(np.abs((XX-45)/(rx-1.4))**2.6+np.abs((YY-GY+.0)/(top-1.4))**2.2>1)&(XX>46)]=d
      for s_ in(-.45,.4):   # nep chan
        for j in range(int(top*.55)):PXs(a).px(46+s_*rx+j*.18*(1 if s_<0 else -1),GY-1-j,d)
      e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];e&=~m;e[GY+1:]=False;a[e]=ol
      if 36<=t<74:zz(a,t,62,34-g*8,34)
      if t>=80:   # he chan: chi thay doi mat
        o=min(1,(t-80)/4);gy=GY-9.5-g*1.;h=ell(46,gy,9.4,4.2*o+.4,0,2.3)&m;a[h]=(18,16,26)
        if o>=1 and t not in(88,89):
          kq=dict(mon=MON,cat=CAT,dog=DOG,ga=GA,rad=RAD,sea=SEA)[k];pu=-1 if t<87 else 1 if t<92 else 0
          for s_ in(-1,1):
            ex=46+s_*4;gy2=round(gy);w=(np.abs(XX-ex-.5)<=1.6)&(np.abs(YY-gy2)<=2)&~((np.abs(XX-ex-.5)>1)&(np.abs(YY-gy2)>1.5));a[w]=(250,248,240);q=(np.abs(XX-ex-.5-pu)<=.6)&(YY-gy2>=-1)&(YY-gy2<=2);a[q&w]=kq['eye'];PXs(a).px(ex+pu,gy2-1,WHT)
        for i,(sx,sy) in enumerate(((26,34),(66,30),(62,20),(30,22))):
          if (t+i*3)%8<4:star(PXs(a),sx,sy,1)
    return a
  return f
# ---- 6. CHET
STONE=(150,156,172);STL=(186,192,206);STD=(108,114,132);STO=(48,52,68)
EMB=dict(mon=["r...r","rr.rr",".rrr."],rad=["rr.rr",".rrr.","..r.."],sea=["..r..",".rr..","rrrr."],dog=["r...r","rrrrr","r...r"],cat=["r...r","rrrrr",".rrr."],ga=["r.r.r","rrrrr",".rrr."])
def tomb(a,k,u,x=46):
  top=17*u;m=(np.abs(XX-x)<=7)&(YY<GY)&(YY>=GY-top+7)|(ell(x,GY-top+7,7.4,7,0,2.1)&(YY<GY))
  if top<2:return
  a[m]=STONE;a[m&(XX<x-4.6)]=STL;a[m&(XX>x+4.6)]=STD;e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];e&=~m;e[GY+1:]=False;a[e]=STO
  if u>=1:stamp(PXs(a),EMB[k],x-2,GY-13,dict(r=STD));[PXs(a).px(x-3+i,GY-7,STD) for i in range(7)]
  for i,g in enumerate((-10,-8,8,9,11)):
    for j in range(1+(i%2)+1):PXs(a).px(x+g,GY-1-j,(96,150,84) if j else (70,116,66))
def death(k):
  lie=dict(cat=dict(mode='curl',turn=.2,hd=(0.,1.),tilt=.12),dog=dict(mode='side',x=42.,hip=(0.,3.4),sho=(0.,3.8),hd=(2.4,3.),f=((3.,0.),(3.,0.),(6.,0.),(5.,0.)),tail=(0.,-3.),turn=.5)).get(k)
  T=[(0,dict(open=.45,mouth='flat',ear=.7,**({'raw':lie} if lie else {'sit':1.}))),(12,dict(mouth='smile',open=.4)),(22,dict(eye='c',**({} if lie else {'hd':(0.,2.4)}))),(40,{})]
  ks=keys(k,T)
  G=dict(mon=[(0,dict(l='rest',r='rest',open=.8,mouth='flat')),(10,dict(l='hip',r='hip',brow=.5,mouth='smirk')),(22,dict(r='up',brow=0.,mouth='smile',eye='h')),(50,{})],
   cat=[(0,dict(open=.6,mouth='flat')),(12,dict(turn=-.7,pu=(-1.,0.),open=.35)),(24,dict(turn=0.,pu=(0.,0.),open=.8,mouth='smile')),(30,dict(eye='h')),(50,{})],
   dog=[(0,dict(open=1.,mouth='smile')),(8,dict(eye='h',mouth='pant',raw=dict(tongue=1.))),(50,{})],
   ga=[(0,dict(open=.8,brow=.8)),(16,dict(l='hip',r='hip')),(24,dict(l='out',r='up',brow=0.,eye='h')),(50,{})],
   rad=[(0,dict(open=1.,mouth='O')),(10,dict(mouth='smile',eye='h',r='up')),(50,{})],
   sea=[(0,dict(open=.9,mouth='smirk')),(10,dict(l='up',r='up',mouth='grin')),(24,dict(l='rest',r='up',eye='w')),(50,{})])[k];gk=keys(k,G)
  def f(a,t):
    if t<48:
      p=POSE[k](ks,t);im,m=spr(k,p,t if t<30 else 30);u=max(0,min(1,(t-26)/10));g=im.mean(2,keepdims=True).repeat(3,2);j=(im*(1-u*.75)+g*u*.75).astype('uint8');put(a,j,m,1. if t<36 else max(0,1-(t-36)/12))
    if t>=40:tomb(a,k,min(1,(t-40)/9))
    if t>=36:
      j=t-36;p=POSE[k](gk,min(50,j));w=S(j*.6)
      hand_={'mon':'rh','ga':'rh','rad':'rh','sea':'rh','cat':'rp','dog':'rp'}[k]
      if k=='mon' and j>=22:p['rh']=(11.5+w*1.5,-20.)
      if k in('ga','rad') and j>=(24 if k=='ga' else 12):p['rh']=(p['rh'][0]+w,p['rh'][1]+w*1.6)
      if k=='sea' and j>=24:p['rh']=(10.4+w,-15+w)
      if k=='dog':p['tail']=(S(j*1.2)*1.5,.4);p['rp']=(4.,-10-w*2) if j>12 else p['rp']
      p['x']=46+S(j/9)*2.5
      im,m=spr(k,p,t);y=int(round(min(j,46)*.44+(max(0,j-46)*1.1)));al=min(.86,j/12)*(1 if t<86 else max(0,1-(t-86)/9))
      g=np.array((205,228,250));im2=(im*.42+g*.58).astype('uint8')
      sh=lambda q:np.concatenate([q[y:],np.zeros_like(q[:y])]) if y>0 else q
      im2,m2=sh(im2),sh(m);x=p['x'];cy=GY-y
      wg=S(j*.8)*2
      for s_ in(-1,1):   # canh
        w0=np.zeros((H,W,3),'uint8');w0[:]=(238,246,255);mm=np.zeros((H,W),bool)
        for q,(dx,dy,r) in enumerate(((13.5,-13,2.3),(16.5,-15-wg*.6,2.1),(19,-17.4-wg,1.6))):mm|=ell(x+s_*dx,cy+dy,r+1,r,0,2)
        put(a,w0,mm&~m2,al)
      fade=np.clip((GY-y-YY)/7,0,1)*al if False else al
      put(a,im2,m2,al)
      ty=topof(m2,x)+(0 if k!='ga' else 0);r0=np.hypot((XX-x)/5.4,(YY-ty+4)/1.8);h=np.abs(r0-1)<.26;hal=np.zeros((H,W,3),'uint8');hal[:]=(255,222,110);put(a,hal,h,min(1,al*1.4))
    if t>=80:   # hoa moc canh bia
      u=min(1,(t-80)/8);c=PXs(a);n=int(5*u)
      for i in range(n):c.px(58,GY-1-i,(96,150,84))
      if u>=1:
        col=BABY[k]['b'] if k not in('rad','cat') else (250,170,195)
        for dx,dy in((-1,0),(1,0),(0,-1),(0,1)):c.px(58+dx,GY-7+dy,col)
        c.px(58,GY-7,(255,220,90))
    return a
  return f
TITLE=dict(
 mon=("quai-vat",["Đói: bụng réo, đỏ mặt, giả vờ không","Ốm: ra vẻ khỏe rồi hắt hơi","Bẩn: tự ngửi mình, choáng"]),
 rad=("do-an",["Đói: định ăn luôn cái lá của mình","Ốm: lá héo rũ, hắt hơi","Bẩn: dính đất mà vẫn vui"]),
 sea=("bien-sau",["Đói: cố khoe cơ nhưng hết hơi","Ốm: hắt hơi ra bong bóng","Bẩn: hoảng hốt, lau mãi không sạch"]),
 dog=("cho",["Đói: ngồi cạnh bát, xin bằng mắt","Ốm: nằm bẹp, vẫn ráng vẫy đuôi","Bẩn: lăn trong bùn rồi rũ tung tóe"]),
 cat=("meo",["Đói: đẩy bát về phía bạn, kêu","Ốm: hắt hơi, dỗi, ngồi chịu trận","Bẩn: rũ chân ghê tởm, lấp đất"]),
 ga=("ga",["Đói: mổ bát rỗng, đá bay cái bát","Ốm: xù lông, hắt hơi bay cả lông","Bẩn: quạt cánh đuổi ruồi"]))
LAST=dict(mon="tập gầm",rad="lá đung đưa",sea="quẫy đuôi",dog="nhảy cẫng",cat="ngáp rồi ngủ",ga="cáu ngay từ đầu")
def cells(k):
  n,l=TITLE[k];return n,[(l[0],hungry(k)),(l[1],sick(k)),(l[2],dirty(k)),("Nở trứng: "+LAST[k],hatch(k)),("Lớn lên: trùm chăn qua đêm, hé mắt nhìn",grow(k)),("Chết: chào bạn rồi bay lên, để lại bia",death(k))]
