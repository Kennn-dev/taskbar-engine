
from quai_vat_khop import *
N=96
cross=dict(lh=(-5.2,-6.4),rh=(5.2,-6.4),front='b',al=11.)
hip_=dict(lh=(-8.2,-5.6),rh=(8.2,-5.6),front='b',al=8.5)
def seq(k):return lambda t:pose(k,t)
blink=lambda p,t,at:({**p,'open':.1} if t in at and p['eye']=='n' else p)
# 1 idle: chống nạnh, nhịp chân, liếc, thở dài
IK=[(0,{**cross,'open':.6,'brow':.6,'mouth':'flat'}),(18,{}),(23,dict(turn=-.7,pu=(-1.,0.),hd=(-1.,0.),brow=.2,browy=1.)),(36,{}),(41,dict(turn=.7,pu=(1.,0.),hd=(1.,0.),mouth='smirk',brow=.7,browy=0.)),(54,{}),(59,dict(turn=0.,pu=(0.,-1.),hd=(0.,-1.),mouth='O',open=.5,sq=-.25)),(66,dict(sq=-.3,open=.3)),(74,dict(sq=.35,hd=(0.,1.5),mouth='wavy',open=.35,pu=(0.,1.),ear=.8)),(84,{}),(95,dict(sq=0.,hd=(0.,0.),mouth='flat',open=.6,pu=(0.,0.),ear=0.))]
def idle(t):
  p=blink(pose(IK,t),t,(10,11,48,49));p['tail']=math.sin(t/7)*.8
  if t<56:p['rf']=(4.6,-1.7 if t%8<3 else 0.)
  return p
# 2 đi nghênh ngang
def walk(t):
  d=1 if t<48 else -1;q=t%48;u=q/47;p=dict(D);ph=t/12*2*math.pi
  if q<4 or q>43:
    p.update(x=(20 if (t<4 or t>91) else 72),turn=0. ,**hip_,mouth='smirk',open=.7,brow=.7);return p
  p['x']=20+52*((q-4)/39) if d>0 else 72-52*((q-4)/39)
  s=math.sin(ph);cs=math.cos(ph)
  p.update(turn=.85*d,lean=.8*d,y=-abs(s)*1.3*0-(.5+.5*math.cos(2*ph))*1.2,hd=(d*.5,-math.cos(2*ph+.6)*.7),tilt=.06*s,lf=(-1+5*s*d,-max(0,cs)*3.),rf=(1-5*s*d,-max(0,-cs)*3.),lh=(-6-3.6*s*d,-6-abs(s)*1.2),rh=(6+3.6*s*d,-6-abs(s)*1.2),mouth='smirk',brow=.7,open=.65,pu=(d*.6,0.),tail=math.sin(ph+1)*1.2);return p
# 3 ăn
hold=dict(lh=(-6.2,-7.4),rh=(6.2,-7.4),front='f');bite=dict(lh=(-6.2,-12.4),rh=(6.2,-12.4))
EK=[(0,{**hold,'prop':('b0',),'pu':(0.,1.),'open':1.1,'brow':-.3,'browy':1.,'mouth':'O'}),(8,dict(mouth='open')),(13,dict(**bite,hd=(0.,1.5),mouth='open',open=.9,eye='n')),(16,dict(prop=('b1',),mouth='chew0',eye='h')),(20,dict(lh=(-6.2,-7.4),rh=(6.2,-7.4),hd=(0.,0.))),(34,dict(eye='n',mouth='open',brow=.6,browy=0.)),(39,dict(**bite,hd=(0.,1.5))),(41,dict(prop=('b2',),mouth='chew0')),(45,dict(lh=(-4.8,-7.4),rh=(4.8,-7.4),hd=(0.,0.))),(56,dict(mouth='open')),(60,dict(lh=(-4.6,-12.8),rh=(4.6,-12.8),hd=(0.,-.5))),(62,dict(prop=None,mouth='chew0',eye='h',puff=1.)),(66,dict(lh=(-4.,-8.),rh=(4.,-8.))),(74,dict(mouth='smile',brow=-.4,puff=1.4,sq=.2)),(95,{})]
def eat(t):
  p=pose(EK,t);ch=17<=t<33 or 42<=t<55 or 62<=t<73
  if ch:p['mouth']='chew0' if t%5<3 else 'chew1';p['hd']=(p['hd'][0],p['hd'][1]+(.9 if t%5<3 else 0))
  if t>=74:
    p['rh']=(3+1.6*math.sin(t/2.2),-8+1.4*math.cos(t/2.2));p['lh']=(-6.5,-7.);p['blush']=1
  p['tail']=math.sin(t/3)*1.4;return p
# 4 vuốt ve: khó chịu -> tan chảy -> chối
PK=[(0,{**cross,'mouth':'flat','open':.6}),(10,dict(pu=(0.,-1.),open=.9,brow=.2)),(16,dict(open=.5,brow=1.,mouth='frown',tilt=-.12,hd=(-1.5,1.),pu=(1.,-1.))),(28,{}),(34,dict(open=.35,brow=0.,mouth='wavy',tilt=0.,hd=(0.,1.),blush=1)),(40,dict(eye='h',mouth='smile',brow=-.5,browy=1.,lh=(-8.,-6.),rh=(8.,-6.),front='b',al=8.5,tilt=.14,ear=.9)),(68,{}),(71,dict(eye='n',open=1.15,mouth='O',tilt=0.,hd=(0.,-1.5),pu=(0.,0.),ear=-.3,brow=-.4,sq=-.2)),(76,{}),(81,dict(**cross,turn=-.8,pu=(-1.,0.),open=.55,mouth='flat',brow=.8,browy=0.,hd=(-1.,0.),sq=0.,ear=0.)),(95,dict(pu=(1.,0.)))]
def pet(t):
  p=pose(PK,t)
  if 40<=t<68:p['tail']=math.sin(t*1.1)*2;p['tilt']=.13*math.sin(t/5);p['hd']=(1.5*math.sin(t/5),1.5);p['rf']=(4.,-2. if t%4<2 else 0.)
  else:p['tail']=math.sin(t/8)*.6
  return p
def petfx(c,t):
  if 6<t<68:
    s=1 if t>16 else (t-6)/10;x=46+(4*math.sin(t/5) if t>16 else 0);stamp(c,HAND,x-4,max(4,4+s*7)+math.sin(t/2.5)*.8+1,PAL)
  elif 68<=t<74:stamp(c,HAND,42+(t-68)*4,11-(t-68)*2,PAL)
  for i in range(3):
    a=t-42-i*8
    if 0<=a<17:stamp(c,HEART,26+i*18,32-a,PAL)
# 5 buồn ngủ
SK=[(0,{'open':.45,'brow':-.2,'mouth':'flat',**hip_}),(8,dict(rh=(6.,-18.),front='r',al=12.,hd=(.8,0.),open=.3)),(24,{}),(30,dict(rh=(11.5,-22.),lh=(-11.5,-21.),front='b',al=11.,mouth='yawn',eye='c',hd=(0.,-1.5),sq=-.45,tilt=-.08,brow=-.9,browy=1.)),(46,dict(rh=(12.,-23.),lh=(-12.,-23.))),(53,dict(rh=(8.,-5.),lh=(-8.,-5.),al=8.5,mouth='flat',eye='n',open=.35,sq=.1,hd=(0.,0.),tilt=0.,browy=0.)),(60,dict(sq=1.,lf=(-6.,0.),rf=(6.,0.),rh=(8.,-3.),lh=(-8.,-3.),front='b',y=1.)),(95,{})]
def sleepy(t):
  p=pose(SK,t)
  if 9<t<24:p['rh']=(5.6+1.2*math.sin(t*1.2),-18.5+math.cos(t*1.2));p['eye']='c'
  if t>60:
    a=t-60
    if a<22:p['hd']=(0.,a*.16);p['open']=max(.1,.4-a*.02);p['tilt']=a*.008;p['ear']=a*.04
    elif a<27:p['hd']=(0.,-1.);p['open']=1.15;p['mouth']='O';p['ear']=-.4;p['brow']=-.5
    else:p['hd']=(0.,min(3.,(a-27)*.5));p['open']=.1;p['tilt']=.15;p['ear']=.8;p['mouth']='O' if t%8<4 else 'flat'
  p['tail']=math.sin(t/12)*.5;return p
def sleepfx(c,t):
  pass
# 6 dỗi
FK=[(0,{'lh':(-8.,-5.),'rh':(8.,-5.),'brow':1.,'open':.7,'mouth':'frown','pu':(0.,0.)}),(8,dict(sq=.1,lh=(-9.,-9.),rh=(9.,-9.))),(32,{}),(36,dict(turn=.9,**{'lh':(-8.,-6.),'rh':(8.,-6.)},front='b')),(39,dict(back=1,turn=0.,lh=(-5.2,-6.4),rh=(5.2,-6.4),al=11.,front='b')),(58,{}),(62,dict(back=0,turn=.95,pu=(1.,0.),open=.8,brow=.3,browy=1.,mouth='flat',lh=(-6.,-9.),rh=(4.,-9.))),(72,{}),(74,dict(open=1.1,mouth='O',brow=-.3)),(78,dict(back=1,turn=0.,hd=(0.,-1.))),(82,dict(hd=(0.,0.))),(95,{})]
def sulk(t):
  p=pose(FK,t)
  if 8<=t<32:
    q=(t-8)%12;p['rf']=(4.5,-4.5 if 2<=q<6 else 0.);p['sq']=.25 if q in(6,7) else 0.;p['hd']=(0.,.8 if q in(6,7) else 0.);p['mouth']='open' if q<6 else 'frown'
  if 40<t<58 or t>82:p['hd']=(0.,-.6 if (t//5)%4==0 else 0.)
  p['tail']=(2. if (t//4)%2 else -1.) if t>36 else math.sin(t)*1.5
  return p
def sulkfx(c,t):
  if 14<=t<32 and (t-8)%12 in(6,7,8):
    for s in(-1,1):
      for i in(0,1):c.px(47+s*(10+i*2+(t%3)),54-i-(t%3),(190,190,210))
