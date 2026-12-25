import sys
from ga_cu_cai_ca_khop import *
def zz(a,t,x,y0,st):
  if t>st:
    for i in range(2):
      k=(t-st+i*11)%22;stamp(PXs(a),["zzzz","..z.",".z..","zzzz"] if i or k>8 else ["zzz",".z.","zzz"],x+k*.35,y0-k*.9,dict(z=(170,190,235)))
  return a
N=96;S,Co=math.sin,math.cos
HIPS=dict(lh=(-8.4,-7.),rh=(8.4,-7.))
def line(c,x0,y0,x1,y1,k):
  n=int(max(abs(x1-x0),abs(y1-y0)))+1
  for i in range(n):c.px(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,k)
def star(c,x,y,r,k=(255,240,150)):
  for i in range(-r,r+1):c.px(x+i,y,k);c.px(x,y+i,k)
  c.px(x,y,WHT)
def ring(a,x,y,r,k,k2=None):
  d=np.hypot(XX-x,YY-y);m=np.abs(d-r)<=.55;a[m]=k
  if k2:
    c=PXs(a);c.px(x-r*.55,y-r*.55,k2);c.px(x-r*.55+1,y-r*.55-1,k2);c.px(x-r*.55-1,y-r*.55+1,k2)
def hand(a,t,x,off,s=1,y=0):
  stamp(PXs(a),HAND,x-4+off,max(3,3+s*4)+y,PAL)
def hearts(a,t,st,n=3,end=99):
  for i in range(n):
    k=t-st-i*10
    if 0<=k<17 and t<end:stamp(PXs(a),HEART,(24,64,26)[i%3],33-k,PAL)
# ================= GA nong tinh
G1=[(0,dict(**HIPS,brow=1.,open=.8)),(30,{}),(34,dict(turn=.7,pu=(.5,0.))),(44,{}),(48,dict(turn=-.7,pu=(-.5,0.))),(58,{}),(62,dict(turn=0.,pu=(0.,0.),puff=1.4,lh=(-13.,-13.),rh=(13.,-13.),hd=(0.,-1.),mouth='open',open=1.)),(74,{}),(79,dict(puff=0.,**HIPS,hd=(0.,0.),mouth='flat',open=.8)),(95,{})]
def g_idle(t):
  p=pose3(G1,t)
  if t<60 or t>80:p['rf']=(3.8,-2. if t%7<3 else 0.)
  if 62<=t<76:a=S(t*2.2);p['lh']=(-13+a,-13-a*2.4);p['rh']=(13-a,-13-a*2.4);p['x']+=a*.5;p['tail']=a*1.5
  p['top']=S(t*.9)*(.9 if t<60 else 1.6);return p
def g_idlefx(a,t):
  if 63<=t<78:
    c=PXs(a)
    for s in(-1,1):
      k=(t-63)%8;stamp(c,["ww.","www",".ww"],46+s*(13+k)-1,24-k*.7,dict(w=(225,230,240)))
  return a
def g_walk(t):
  d=1 if t<48 else -1;q=t%48;p=dict(B);u=q/47;n=5;f=(u*n)%1
  # ga di: than troi deu, dau dung yen roi giat toi
  p.update(d=d,x=(20+52*u) if d>0 else (72-52*u),turn=.8,brow=.8,open=.85)
  h=2.6-f/.6*4.2 if f<.6 else -1.6+(f-.6)/.4*4.2;ph=u*n*math.pi
  p.update(hd=(h,-.4+abs(h)*.15),lf=(-.6+5*S(ph),-max(0,Co(ph))*3.4),rf=(1.6-5*S(ph),-max(0,-Co(ph))*3.4),y=-abs(Co(ph))*.8,lh=(-10-S(ph)*1.2,-8.),rh=(9.,-8.),top=-h*.5,tail=S(ph*2)*.9);return p
SEED=[(60,54),(64,55),(57,55),(68,54),(62,53),(71,55)]
G3=[(0,dict(x=40.,turn=.6,brow=.5,open=.9)),(6,{}),(10,dict(turn=.85)),(58,{}),(62,dict(turn=0.,hd=(0.,0.),puff=1.,eye='c')),(70,dict(eye='n',turn=.8,open=1.15,brow=0.,pu=(.4,.6))),(76,{}),(95,dict(turn=0.,puff=.6,pu=(0.,0.),open=.7,brow=.6))]
PK=[14,21,28,35,42,49,79]
def g_eat(t):
  p=pose3(G3,t)
  if 11<=t<56:
    k=(t-11)%7;u=(0,.5,1,1,.6,.2,0)[k];p['hd']=(9.5*u,10.5*u);p['tail']=u*2.4;p['lh']=(-10-u*3,-8-u*4);p['top']=-u*1.2;p['mouth']='open' if k in(2,5) else 'flat';p['x']+=(t-11)*.1
  elif 56<=t<77:p['x']+=4.5;p['mouth']='open' if 60<t<69 and t%4<2 else 'flat'
  elif t>=77:
    k=t-77;u=(0,.6,1,1,.5,0)[k] if k<6 else 0;p['x']+=4.5;p['hd']=(10*u,10.5*u);p['tail']=u*2.4;p['mouth']='open' if k==2 else 'flat';p['turn']=.85 if k<6 else p['turn']
    if t>86:p['brow']=1.;p['open']=.75;p.update(**HIPS)
  return p
def g_eatfx(a,t):
  c=PXs(a)
  for i,(x,y) in enumerate(SEED):
    x+=-1+i*.3
    if t<PK[i]+(0 if i<5 else 30):
      yy=min(y,20+t*7-i*6)
      if yy>8:
        for dx,dy,k in((0,0,(250,214,120)),(1,0,(226,170,80)),(0,-1,(255,240,180))):c.px(x+dx,yy+dy,k)
  return a
G4=[(0,dict(brow=.8,open=.8,**HIPS)),(10,dict(pu=(0.,-1.))),(16,dict(puff=1.4,lh=(-13.,-12.),rh=(13.,-12.),mouth='open')),(20,dict(hd=(1.,-4.),puff=0.)),(22,dict(hd=(0.,0.),mouth='flat')),(26,dict(hd=(1.,-4.))),(28,dict(hd=(0.,0.),pu=(0.,0.))),(36,dict(open=.5,brow=.2,**HIPS)),(44,dict(eye='h',brow=0.,blush=1,y=3.,lf=(-4.,-3.),rf=(4.,-3.),sq=.5,lh=(-10.,-6.),rh=(10.,-6.))),(78,{}),(81,dict(eye='n',open=1.15,y=0.,lf=(-3.6,0.),rf=(3.6,0.),sq=0.,hd=(0.,-1.))),(86,dict(turn=-.8,brow=1.,open=.7,pu=(-.4,0.),hd=(0.,0.),**HIPS)),(95,{})]
def g_pet(t):
  p=pose3(G4,t)
  if 44<=t<78:a=S(t/4);p['hd']=(2*a,.6);p['tail']=S(t*.9)*1.5;p['top']=a*1.6
  return p
def g_petfx(a,t):
  if 5<t<78:
    up=-5 if t in(20,21,26,27) or 28<=t<33 else 0;hand(a,t,46,(3.4*S(t/4) if t>42 else 0)+(3 if up else 0),0 if up or t<14 else min(1,(t-14)/6),max(up,-3) if up else (1 if t>40 else 0)+(2.6*min(1,(t-40)/5) if t>40 else 0))
    if t in(20,21,26,27):star(PXs(a),50,14,2)
  hearts(a,t,48,3)
  return a
G5=[(0,dict(open=.5,brow=0.)),(8,dict(y=3.5,lf=(-4.,-3.5),rf=(4.,-3.5),sq=.6,lh=(-9.6,-6.),rh=(9.6,-6.),open=.35)),(24,dict(hd=(1.,3.),open=.25)),(26,dict(hd=(0.,-.6),open=1.1)),(30,dict(open=.4)),(42,dict(hd=(-2.,3.),eye='c',turn=-.4)),(95,{})]
def g_sleep(t):
  p=pose3(G5,t)
  if t>42:
    p['puff']=1+S(t/5)*.8;p['sq']=.6-S(t/5)*.12
    if 70<=t<78:p['mouth']='open' if t%4<2 else 'flat';p['brow']=.9;p['rh']=(12.,-10-S(t*2)*2)
  return p
def g_sleepfx(a,t):return zz(a,t,58,28,46)
G6=[(0,dict(open=.8,brow=.5,**HIPS)),(8,dict(sq=.5,puff=1.6,hd=(0.,1.),eye='c',lh=(-11.,-9.),rh=(11.,-9.))),(16,{}),(20,dict(sq=-.7,puff=0.,hd=(0.,-3.),lh=(-14.,-15.),rh=(14.,-15.),mouth='yell',tilt=-.1)),(50,{}),(54,dict(sq=.1,hd=(0.,0.),tilt=0.,mouth='flat',lh=(-9.,-6.),rh=(9.,-6.),eye='x')),(58,dict(hd=(3.,3.),rh=(3.,-14.))),(74,{}),(78,dict(eye='n',open=1.1,hd=(0.,0.),brow=0.,pu=(-1.,0.),rh=(9.,-6.))),(84,dict(pu=(1.,0.))),(88,dict(pu=(0.,0.),brow=1.,open=.75,**HIPS)),(95,{})]
def g_crow(t):
  p=pose3(G6,t)
  if 20<=t<50:a=S(t*2.4);p['hd']=(a*.5,-3+a*.3);p['lh']=(-14.,-15-a*2);p['rh']=(14.,-15-a*2);p['tail']=2+a;p['top']=a*1.4
  if 58<=t<74:k=t%6;p['hd']=(3.,3+(1.6 if k<2 else 0));p['mouth']='open' if k<2 else 'flat'
  p['blush']=1 if t>=78 else 0;return p
def g_crowfx(a,t):
  c=PXs(a)
  if 20<=t<50:
    for i in range(3):
      r=13+((t+i*4)%12);k=(255,225,120) if r<21 else (190,170,110)
      for s in(-1,1):
        for an in(-.5,-.25,0,.25,.5):c.px(46+s*r*Co(an)*1.15,30+r*S(an)*1.2,k)
  return a
# ================= CU CAI hien ngo
R1=[(0,dict(open=1.,mouth='flat')),(16,{}),(22,dict(pu=(0.,-1.),hd=(0.,-.6),mouth='O')),(44,{}),(48,dict(pu=(0.,-1.),open=1.15)),(66,{}),(70,dict(pu=(0.,0.),mouth='smile',eye='h',blush=1)),(84,{}),(88,dict(eye='n',open=1.,mouth='flat',blush=0)),(95,{})]
def bug(t):
  if t<44:return 84-(t*.86)+3*S(t/3),20+5*S(t/4)+t*.0
  if t<70:return 46+S(t/6)*1.3,18.
  return 46+(t-70)*1.3,18-(t-70)*.6+2*S(t/2)
def r_idle(t):
  p=pose3(R1,t);a=S(t/7);p['lean']=a*1.4;p['top']=a*1.5
  if t<16 or t>86:p['rf']=(3.6+max(0,a)*1.5,-max(0,S(t/3.5))*1.6)
  if 16<=t<70:p['pu']=(max(-1.,min(1.,(bug(t)[0]-46)/12)),-1.)
  if 44<=t<70:p['top']=S(t/6)*1.2;p['lean']=S(t/6)*.6
  return p
def r_idlefx(a,t):
  x,y=bug(t);x,y=round(x),round(y);c=PXs(a);w=2 if (t//2)%2 else 1
  if 44<=t<70:w=2 if (t//6)%2 else 1
  for s in(-1,1):
    for i in range(1,w+1):
      for j in(-1,0,1):c.px(x+s*i,y+j-(1 if i==2 else 0),(255,170,90) if j<1 else (225,120,70))
  c.px(x,y-1,(190,110,90));c.px(x,y,(190,110,90));return a
def r_walk(t):
  p=dict(B);p.update(turn=.75,mouth='flat')
  w=lambda ph:dict(lean=S(ph)*1.6,top=-S(ph)*1.8,lf=(-3.4+2.6*Co(ph),-max(0,S(ph))*2.4),rf=(3.4-2.6*Co(ph),-max(0,-S(ph))*2.4),lh=(-10.,-8-S(ph)*2.4),rh=(10.,-8+S(ph)*2.4))
  if t<34:p.update(x=18+t*.8,**w(t*.62))
  elif t<38:u=(t-34)/4;p.update(x=45+u*3,hd=(u*9,u*8),lh=(-9-u*2,-10-u*4),rh=(12.,-10+u*4),open=1.15,mouth='O',lf=(-5.,-u*2),rf=(1.,0.),top=-u*2)
  elif t<54:p.update(x=48.,hd=(12.,13.),lh=(-9.,-6.),rh=(14.,-2.),lf=(-8.,-1.),rf=(-6.,0.),eye='x' if t<46 else 'n',open=.6,mouth='flat',top=2*S((t-38)*1.4)*math.exp(-(t-38)/5))
  elif t<62:u=(t-54)/8;p.update(x=48.,hd=(12*(1-u),13*(1-u)),lf=(-8+4.4*u,0.),rf=(-6+9.6*u,0.),open=.9)
  elif t<72:p.update(x=48.,turn=0. if t>64 else .4,lh=(-6.,-7+S(t*1.4)*1.6),rh=(6.,-7-S(t*1.4)*1.6),eye='h',mouth='smile',blush=1)
  else:p.update(x=48+(t-72)*.95,eye='h' if t<80 else 'n',mouth='smile',**w((t-72)*.62))
  return p
def r_walkfx(a,t):
  if 38<=t<44:
    c=PXs(a);k=t-38
    for s in(-1,1):
      for i in(0,1):c.px(60+s*(9+k+i*2),54-k*.8-i,(195,190,205))
  if 40<=t<54:
    for i in range(3):
      an=t/3+i*2.1;star(PXs(a),61+7*Co(an),32+2*S(an),1,(255,215,90))
  return a
R3=[(0,dict(open=.6,mouth='flat',fold=.3,top=0.,sq=.15)),(12,{}),(20,dict(rh=(11.,-20.),open=.9,pu=(.6,-.8))),(26,dict(rh=(9.5,-22.),fold=.2)),(34,dict(eye='c',mouth='smile')),(54,dict(fold=0.,perk=1.,sq=-.1)),(60,dict(eye='n',open=1.1,rh=(11.,-9.),pu=(0.,0.),mouth='open')),(66,dict(eye='h',mouth='smile',blush=1)),(95,{})]
def r_eat(t):
  p=pose3(R3,t)
  if 28<=t<56:p['top']=S(t*1.8)*.6
  if t>=66:a=abs(S((t-66)*.45));p['y']=-a*4;p['lh']=(-12.,-10-a*4);p['rh']=(12.,-10-a*4) if t>70 else p['rh'];p['top']=S(t*.9)*.8
  return p
CAN=["....kkkk..",".k.kbbbbk.","kbkkbbbbbk",".kbbbbbbbk","..kbbbbbbk","...kkkkkk."]
def r_eatfx(a,t):
  c=PXs(a)
  if t<70:
    p=r_eat(t);x,y=46+p['rh'][0],GY+p['rh'][1]
    pal=dict(k=(35,60,95),b=(105,165,220));tip=24<=t<58
    if t<12:x,y=62.,52.
    elif t<17:x,y=62+(x-62)*(t-12)/5,52+(y-52)*(t-12)/5
    rows=CAN if not tip else ["......kkk.","..kkkkbbbk",".kbbbbbbbk","kbkkbbbbk.",".k..kbbk..","....kkk..."]
    stamp(c,rows,x-3 if not tip else x-5,y-4 if not tip else y-9,pal)
    if 27<=t<57:
      for i in range(5):
        k=(t*1.1+i*1.7)%6;xx=x-6-i%2*1.6-k*.7;c.px(xx,y-6+k,(130,205,250));c.px(xx,y-5+k,(190,235,255))
        if k>4.4:c.px(xx-3,y-3-i%2,(190,235,255));c.px(xx+3,y-4,(130,205,250))
  if 60<=t<84:
    for i,(x,y) in enumerate(((30,22),(62,18),(66,32))):
      if (t+i*4)%9<5:star(c,x,y,1)
  return a
R4=[(0,dict()),(8,dict(pu=(0.,-1.),mouth='O')),(16,dict(eye='h',mouth='smile',blush=1,pu=(0.,0.),fold=.2)),(34,dict(perk=.4,fold=0.)),(46,dict(flower=1.1)),(70,{}),(74,dict(eye='n',pu=(0.,-1.),open=1.15,mouth='O')),(84,dict(mouth='smile',lh=(-7.,-15.),rh=(7.,-15.),eye='h',pu=(0.,0.))),(95,{})]
def r_pet(t):
  p=pose3(R4,t)
  if 16<=t<70:a=S(t/3.8);p['lean']=2.2*a;p['top']=-a*1.6;p['lh']=(-10.,-8-a*2);p['rh']=(10.,-8+a*2);p['lf']=(-3.6,-max(0,a)*1.4);p['rf']=(3.6,-max(0,-a)*1.4)
  return p
def r_petfx(a,t):
  if 4<t<72:hand(a,t,46,3.5*S(t/3.8) if t>16 else 0,min(1,max(0,(t-6)/10)),-3 if t>34 else 0)
  elif 72<=t<82:hand(a,t,46,(t-72)*4,0,-(t-72))
  hearts(a,t,22,3);return a
R5=[(0,dict(open=.55)),(8,dict(mouth='yawn',eye='c',lh=(-13.,-17.),rh=(13.,-17.),hd=(0.,-1.),perk=.6)),(20,{}),(26,dict(mouth='flat',eye='n',open=.3,lh=(-9.,-5.),rh=(9.,-5.),hd=(0.,0.),perk=0.,sq=.8,lf=(-6.,0.),rf=(6.,0.))),(36,{}),(44,dict(fold=1.,eye='c',mouth='smile')),(95,{})]
def r_sleep(t):
  p=pose3(R5,t)
  if t>44:
    p['sq']=.8+S(t/5)*.12;p['lean']=S(t/10)*1.2
    if 72<=t<80:p['fold']=.75;p['eye']='n';p['open']=.4;p['mouth']='flat'
  return p
def r_sleepfx(a,t):return a if 72<=t<80 else zz(a,t,58,28,48)
def r_dig(t):
  p=dict(B)
  if t<8:p.update(pu=(.6,0.),mouth='smile')
  elif t<22:u=(t-8)/14;p.update(y=u*21,x=26+S(t*2.2)*.8,open=.9,mouth='flat',lh=(-11.,-14.),rh=(11.,-14.),top=S(t*2.2)*1.2)
  elif t<58:p.update(y=24.5,x=26+(t-22)/36*42,top=-1.6+S(t)*.5,eye='c')
  elif t<62:p.update(y=24.5,x=68.,top=S(t*2)*1.5)
  elif t<70:u=(t-62)/8;p.update(x=68-u*4,y=24.5-24.5*min(1,u*1.6)-S(min(1,u)*math.pi)*9,eye='h',mouth='open',lh=(-13.,-18.),rh=(13.,-18.),perk=.8)
  else:
    a=t-70;p.update(x=64.,y=0.,sq=.7*math.exp(-a/3)*Co(a),eye='h' if a>4 else 'n',mouth='smile',blush=1,lh=(-12.,-14-S(t)*1.5),rh=(12.,-14+S(t)*1.5),turn=0.,top=S(a*1.3)*2*math.exp(-a/7))
  if t<8:p['x']=26.
  return p
DIRT=((122,84,58),(92,60,44),(158,114,78))
def r_digfx(a,t):
  c=PXs(a)
  def mound(x,w,h):
    m=ell(x,GY+.5,w,h,0,2)&(YY<GY);a[m]=DIRT[0];a[m&(YY>GY-2)]=DIRT[1];a[m&((XX*3+YY*5).astype(int)%7==0)]=DIRT[2]
  if 8<=t<62:
    x=26 if t<22 else 26+(min(t,58)-22)/36*42
    if t>=22:
      for k in range(4):
        xx=x-9-k*5
        if xx>26:mound(xx,2.8,2-k*.3)
    mound(x,9.5,3.4)
    for i in range(4):
      k=(t+i*3)%8
      if t<58:c.px(x+(i-1.5)*(3+k*.9),52-k*1.6+k*k*.22,DIRT[i%3])
  elif 62<=t:
    mound(68,8,2.6);k=t-62
    if k<10:
      for i in range(8):c.px(68+(i-3.5)*(1+k*.55),52-k*(3+i%3*.6)+k*k*.4,DIRT[i%3])
  return a
# ================= BIEN SAU khoai khoe
FLX=dict(lh=(-10.4,-15.),rh=(10.4,-15.))
F1=[(0,dict(mouth='smirk',brow=.7,open=.85,lh=(-7.4,-6.),rh=(7.4,-6.))),(8,{}),(13,dict(rh=(10.4,-15.5),turn=.3,mouth='grin',lean=1.)),(26,{}),(31,dict(rh=(7.4,-6.),lh=(-10.4,-15.5),turn=-.3,lean=-1.)),(44,{}),(50,dict(**FLX,turn=0.,lean=0.,puff=1.4,sq=-.15,gill=1.5)),(66,{}),(70,dict(eye='w',brow=0.,rh=(6.,-13.),lh=(-7.4,-6.),puff=0.,sq=0.,tilt=.12,gill=0.)),(86,{}),(95,dict(eye='n',mouth='smirk',brow=.7,rh=(7.4,-6.),tilt=0.))]
def f_idle(t):
  p=pose3(F1,t);a=S(t*1.1)
  if 13<=t<27:p['rh']=(10.4,-15.5+a*1.2)
  if 31<=t<45:p['lh']=(-10.4,-15.5+a*1.2)
  if 50<=t<66:p['lh']=(-10.4,-15+a*1.4);p['rh']=(10.4,-15+a*1.4)
  p['tail']=S(t/4)*1.6;p['top']=S(t/5)*.8;p['gill']+=S(t/4)*.5;return p
def f_idlefx(a,t):
  c=PXs(a)
  for st,x,y in((16,60,34),(36,32,34),(54,62,30),(58,30,30),(72,53,36),(74,56,34)):
    if st<=t<st+6:star(c,x,y,1+(t-st)%3%2+0)
  return a
def f_walk(t):
  d=1 if t<48 else -1;q=t%48;p=dict(B);p.update(d=d,mouth='smirk',brow=.6,open=.8)
  if 18<=q<34:
    p['x']=20+52*.45 if d>0 else 72-52*.45;a=min(1,(q-18)/3)
    p.update(turn=.75-.5*a,mouth='grin',eye='w' if q>22 else 'n',brow=0.,rh=(12.,-12-a*3),lh=(-6.,-7.),lean=-1.2*a,tilt=-.1*a,rf=(5.,0.),tail=S(t/2)*1.5,gill=1.);return p
  u=q/18*.45 if q<18 else .45+(q-34)/14*.55;ph=q/10*2*math.pi*(1 if q<18 else 1)
  p.update(x=20+52*u if d>0 else 72-52*u,turn=.8,lf=(-1+4.6*S(ph),-max(0,Co(ph))*2.8),rf=(1-4.6*S(ph),-max(0,-Co(ph))*2.8),lh=(-6-3.6*S(ph),-7-abs(S(ph))),rh=(6+3.6*S(ph),-7-abs(S(ph))),y=-(.5+.5*Co(2*ph))*1.4,hd=(.5,-Co(2*ph+.6)*.7),tilt=.08*S(ph),top=S(ph)*1.1+.6,tail=S(ph+1)*2);return p
def f_walkfx(a,t):
  q=t%48;d=1 if t<48 else -1;x=20+52*.45 if d>0 else 72-52*.45
  if 23<=q<32:star(PXs(a),x+d*16,38,1+(q//2)%2)
  return a
F3=[(0,dict(mouth='smirk',rh=(10.,-10.),brow=.5,open=.9)),(8,dict(rh=(9.,-6.),sq=.25)),(11,dict(rh=(11.,-21.),sq=-.2,pu=(.4,-1.),brow=0.)),(26,dict(hd=(0.,-.6),mouth='open',pu=(0.,-1.),open=1.1)),(31,dict(mouth='chew',eye='h',pu=(0.,0.),rh=(8.,-6.),sq=.1,hd=(0.,.6),puff=1.)),(48,{}),(52,dict(mouth='grin',eye='n',brow=.6,open=.9,lh=(-12.,-15.),rh=(12.,-15.),puff=0.,sq=0.,hd=(0.,-.6))),(64,{}),(70,dict(hd=(3.,5.),lean=2.,rh=(3.,-7.),lh=(-11.,-10.),eye='c',mouth='smile')),(80,{}),(86,dict(hd=(0.,0.),lean=0.,eye='w',mouth='grin',brow=0.,rh=(7.4,-6.),lh=(-7.4,-6.))),(95,{})]
def f_eat(t):
  p=pose3(F3,t)
  if 31<=t<48:p['mouth']='chew' if t%4<2 else 'flat';p['hd']=(0.,.6+(.8 if t%4<2 else 0))
  p['tail']=S(t/3)*1.6;p['top']=S(t/4)*.7;return p
FISH=["..kkk..k",".kooook.k","kowooookk","koooookok",".kkkkk..k"]
SHR=[".kkkk...","koooook.","kowoooak",".kkkoaok","...kaok.","..kkkk.."]
def f_eatfx(a,t):
  c=PXs(a);pal=dict(k=(120,45,45),o=(255,140,100),a=(255,190,150),w=(40,20,30))
  if t<11:p=f_eat(t);stamp(c,SHR,46+p['rh'][0]-3,GY+p['rh'][1]-6,pal)
  elif t<30:
    u=(t-11)/19;x=57+(46-57)*u;y=33-88*u*(1-u)*1.15+u*8;rows=SHR if (t//2)%2 else [r[::-1] for r in SHR[::-1]];stamp(c,rows,x-4,max(-6,y-4),pal)
  if 53<=t<66:
    for i,(x,y) in enumerate(((28,26),(64,24),(66,38))):
      if (t+i*3)%7<4:star(c,x,y,1)
  return a
F4=[(0,dict(mouth='smirk',brow=.6,open=.85,lh=(-7.4,-6.),rh=(7.4,-6.))),(10,dict(pu=(0.,-1.),brow=0.)),(16,dict(mouth='grin',eye='h',pu=(0.,0.),gill=1.5)),(40,dict(blush=1,mouth='smile')),(70,{}),(74,dict(eye='n',open=1.1,mouth='O',gill=0.,blush=0)),(80,dict(rh=(11.,-17.5),mouth='smirk',open=.7,brow=.6,tilt=-.1)),(95,{})]
def f_pet(t):
  p=pose3(F4,t)
  if 16<=t<70:
    a=S(t/3.6);p['hd']=(2*a,1.);p['tilt']=.14*a;p['gill']=1.2+S(t*1.6)*1.3;p['lh']=(-9.,-8+S(t*.9)*2);p['rh']=(9.,-8-S(t*.9)*2);p['top']=a
  if t>=81:p['rh']=(11+S(t*.6)*1.2,-17.5+S(t*.6)*2.4);p['top']=S(t*.6)*1.6
  p['tail']=S(t/(1.4 if 16<=t<70 else 4))*2;return p
def f_petfx(a,t):
  if 4<t<70:hand(a,t,46,3.5*S(t/3.6) if t>16 else 0,min(1,max(0,(t-6)/10)))
  elif 70<=t<80:hand(a,t,46,(t-70)*4,0,-(t-70)*.6)
  for i in range(4):
    k=t-20-i*11
    if 0<=k<22 :ring(a,(28,65,31,62)[i]+S(k/3),40-k*1.3,2.4+i%2*.9,(150,225,240))
  hearts(a,t,36,2);return a
F5=[(0,dict(open=.5,mouth='flat')),(6,dict(mouth='O',eye='c',sq=.1)),(24,dict(mouth='O')),(30,dict(eye='c',mouth='smile',sq=.7,lf=(-4.,-1.),rf=(4.,-1.),lh=(-6.,-6.),rh=(6.,-6.))),(95,{})]
def f_sleep(t):
  p=pose3(F5,t);p['tail']=S(t/7)*1.2
  if 30<=t<78:
    u=min(1,(t-30)/12);p['y']=-u*9-S(t/5)*1.6*u;p['tilt']=S(t/9)*.12;p['lean']=S(t/9)*1;p['mouth']='O' if t%16<6 else 'smile'
  elif 78<=t<84:k=t-78;p.update(y=min(0.,-9+k*k*.7),eye='n',open=1.2,mouth='open',lh=(-13.,-18.),rh=(13.,-18.),sq=0.,gill=2.)
  elif t>=84:p.update(y=0.,sq=.7,eye='x' if t<89 else 'n',open=.6,mouth='flat' if t>88 else 'wavy',lf=(-6.,0.),rf=(6.,0.),lh=(-9.,-4.),rh=(9.,-4.),brow=0.)
  return p
def f_sleepfx(a,t):
  k=(150,225,240)
  if 7<=t<28:u=(t-7)/21;ring(a,46+u*0,44-u*8,1.5+u*16,k,WHT)
  elif 28<=t<78:p=f_sleep(t);ring(a,46+S(t/9),39+max(-4,p['y']*.75),17.5+S(t/5)*.5,k,WHT);zz(a,t,66,24,36)
  elif t<82:
    c=PXs(a);j=t-78
    for i in range(12):an=i*.524;c.px(46+(19+j*2)*Co(an),32+(19+j*2)*S(an),k)
  return a
def f_swim(t):
  p=dict(B);p.update(mouth='smirk',brow=.6)
  if t<44:
    u=t/44;p.update(x=16+u*42,y=20+S(t/3)*.6,turn=.8,top=1.+S(t/2)*.4,lh=(-5.,-4.),rh=(5.,-4.))
    if 20<=t<30:p['y']=16-3.*S((t-20)/10*math.pi);p['open']=.9
  elif t<64:
    u=(t-44)/20;p.update(x=58-u*20,d=1,y=20-4*u*(1-u)*33,mouth='grin' ,brow=0.,open=1.1,lh=(-12.,-19.),rh=(12.,-19.),lf=(-5.,-2.),rf=(5.,-1.),lean=-1.5+u*3,gill=1.6,tail=S(t)*2,eye='w' if u>.4 else 'n')
  elif t<70:p.update(x=38.,y=24.,eye='c')
  else:
    u=min(1,(t-70)/8);p.update(x=38.,y=24-u*20.5,mouth='smirk' if t<80 else 'grin',open=.85,lh=(-9.,-15.),rh=(9.,-15.),tail=0.,top=S(t/3)*.6,eye='w' if 84<=t<92 else 'n',brow=0. if t>=84 else .6)
  return p
def f_swimfx(a,t):
  lvl=GY-10*min(1,t/5+.2)*(1 if t<92 else max(.2,(96-t)/4));s=lvl+np.sin(XX/4+t/3)*.8;m=(YY>=s)&(YY<GY)
  w=np.array((58,140,200));a[m]=(a[m]*.3+w*.7).astype('uint8');a[(np.abs(YY-s)<.6)&(YY<GY)]=(190,235,250)
  c=PXs(a);c.px=(lambda g:lambda x,y,k:g(x,y,k) if y<GY-1 else None)(c.px);p=f_swim(t)
  if t<44:
    for k in range(5):c.px(p['x']-5-k*2,lvl-1-(k<2)+k*.4,(220,245,255));c.px(p['x']+4+k%2,lvl-1,(220,245,255))
  for st,x in((46,57),(63,38)):
    k=t-st
    if 0<=k<11:
      for i in range(9):c.px(x+(i-4)*(1+k*.5),lvl-k*(3-abs(i-4)*.35)+k*k*.3,(200,238,252));c.px(x+(i-4)*(1+k*.5),lvl+1-k*(3-abs(i-4)*.35)+k*k*.3,(120,195,235))
  return a
CELLS=dict(
 ga=("ga",[("Đứng chờ: chống cánh, giậm chân, xù lông",g_idle,g_idlefx),("Đi: gật đầu từng bước",g_walk,None),("Ăn: mổ thóc lia lịa, canh hạt cuối",g_eat,g_eatfx),("Vuốt ve: mổ tay bạn, rồi mềm lòng",g_pet,g_petfx),("Ngủ: thu thành cục bông, nói mớ vẫn cáu",g_sleep,g_sleepfx),("Gáy hết hơi rồi ho sặc",g_crow,g_crowfx)]),
 rad=("do-an",[("Đứng chờ: đung đưa, ngắm bướm đậu lên lá",r_idle,r_idlefx),("Đi: lạch bạch, vấp ngã, cười rồi đi tiếp",r_walk,r_walkfx),("Ăn: tự tưới nước, lá tươi lại",r_eat,r_eatfx),("Vuốt ve: nở một bông hoa",r_pet,r_petfx),("Ngủ: lấy lá làm chăn",r_sleep,r_sleepfx),("Chui xuống đất, trồi lên chỗ khác",r_dig,r_digfx)]),
 sea=("bien-sau",[("Đứng chờ: khoe cơ bắp, nháy mắt",f_idle,f_idlefx),("Đi: nhún nhảy, dừng lại tạo dáng",f_walk,f_walkfx),("Ăn: tung tôm lên đớp, cúi chào",f_eat,f_eatfx),("Vuốt ve: vẫy mang, xong vuốt lại vây",f_pet,f_petfx),("Ngủ: bay trong bong bóng tới khi nó vỡ",f_sleep,f_sleepfx),("Bơi chỉ thấy vây, rồi nhảy vọt lên",f_swim,f_swimfx)]))
def frame3(bg,kind,f,fx,t):
  a=draw3(bg,kind,f(t),t);return fx(a,t) if fx else a
