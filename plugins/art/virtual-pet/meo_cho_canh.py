import sys
from meo_cho_khop import *
N=96
S=math.sin
ARROW=["k.....","kk....","kwk...","kwwk..","kwwwk.","kwwwwk","kwwkk.","kk.kk."]
def blink(p,t,*at):
  if t in at and p['eye']=='n':p['open']=.1
  return p
def gait(p,ph,st,lift,offs=(0,.5,.25,.75)):
  p['f']=tuple((st*S(ph+o*2*math.pi),-max(0,math.cos(ph+o*2*math.pi))*lift) for o in offs);return p
# ---------------- MEO
K1=[(0,dict(open=.55,mouth='w')),(10,{}),(16,dict(lp=(-1.,-11.),hd=(-1.,1.),tilt=-.1,eye='c')),(38,{}),(44,dict(lp=(0.,0.),hd=(0.,0.),tilt=0.,eye='n',open=.6)),(50,dict(turn=.7,pu=(1.,0.),mouth='smug')),(62,{}),(67,dict(turn=-.8,pu=(-1.,0.),hd=(-.6,-1.),open=.35,mouth='flat')),(84,{}),(95,dict(turn=0.,pu=(0.,0.),hd=(0.,0.),open=.55,mouth='w'))]
def c_idle(t):
  p=pose2(K1,t)
  if 17<=t<38:
    a=S(t*.75)
    if t<27:p['tongue']=.9 if a>0 else 0.;p['hd']=(-1.2,1.2+a*.7);p['lp']=(-1.,-10.2);p['el']=.15
    else:p['lp']=(-2.6+a*.8,-15.4+a*2);p['hd']=(-.6,1+a*.6);p['tilt']=-.16
  p['tail']=(S(t/6)*1.0,(1.2 if t%24<4 else 0.));p['er']=.55 if t in(47,48,57,58) else p['er'];return blink(p,t,4,5,56,57)
def c_walk(t):
  d=1 if t<48 else -1;q=t%48
  p=dict(A);p.update(mode='side',d=d,open=.5,mouth='smug',turn=.8)
  if 18<=q<30:   # dung lai liec nguoi xem
    p['x']=20+52*.42 if d>0 else 72-52*.42;p.update(turn=.1 if 20<=q<28 else .5,open=.45 if q!=24 else .1,hd=(-.6,-.6),mouth='flat');p['tail']=(S(t/2)*.9,1.)
    return p
  u=(q/18*.42) if q<18 else .42+(q-30)/18*.58
  p['x']=20+52*u if d>0 else 72-52*u;ph=q/9*2*math.pi*.9
  gait(p,ph,3.,2.6);p['y']=-abs(S(ph))*.7;p['hd']=(0.,S(ph*2)*.4-.6);p['hip']=(0.,S(ph)*.6);p['tail']=(S(ph)*.8,1.);return p
KE=[(0,dict(mode='side',x=36.,open=1.,mouth='w')),(8,dict(hd=(1.,3.),open=.8)),(14,{}),(19,dict(hd=(-1.,-1.),turn=-.5,open=.3,mouth='frown')),(32,{}),(37,dict(turn=.2,pu=(-1.,0.),open=.8,mouth='flat')),(43,dict(turn=.3,pu=(1.,0.))),(48,dict(turn=.85,pu=(0.,0.),hd=(3.,6.4),sho=(1.,1.6),open=.3,mouth='open')),(76,{}),(81,dict(hd=(0.,-.6),sho=(0.,0.),turn=.3,open=1.15,mouth='w')),(86,dict(turn=-.4,open=.35,mouth='smug',pu=(-1.,0.))),(95,{})]
def c_eat(t):
  p=pose2(KE,t)
  if 50<=t<76:p['hd']=(3+S(t*.5)*.4,6.4+S(t*1.3)*1.1);p['eye']='c'
  if 8<t<14:p['hd']=(1+S(t*2)*.3,3.)
  if 81<=t<86:p['tongue']=.8
  p['tail']=(S(t/5),0.6 if t<48 or t>78 else -.4+S(t/2)*.5);return p
def c_eatfx(a,t):return bowl(a,60,1. if t<52 else max(0.,1-(t-52)/20))
KP=[(0,dict(open=.55)),(10,dict(pu=(0.,-1.),open=.9)),(16,dict(open=.4,hd=(0.,1.5),el=.8,er=.8,mouth='flat')),(26,{}),(32,dict(eye='h',mouth='w',el=.25,er=.25,blush=1)),(60,{}),(63,dict(eye='n',open=1.15,el=-.2,er=-.2,mouth='flat',tilt=0.,hd=(0.,0.),blush=0)),(66,dict(rp=(8.,-17.),el=.9,er=.9,mouth='open',open=.6,hd=(-1.,0.))),(69,dict(rp=(4.,-9.))),(72,dict(rp=(9.,-18.))),(76,dict(rp=(0.,0.),mouth='frown',brow=0.,open=.5)),(82,dict(turn=-.85,pu=(-1.,0.),hd=(-.6,-1.),el=.2,er=.2,open=.3)),(95,{})]
def c_pet(t):
  p=pose2(KP,t)
  if 32<=t<60:a=S(t/4.5);p['tilt']=.16*a;p['hd']=(1.8*a,1.2);p['lp']=(0.,-1.2 if t%8<4 else 0.);p['rp']=(0.,0. if t%8<4 else -1.2)
  p['tail']=(S(t/5) if t<60 else S(t/1.8)*1.3,.5);return p
def c_petfx(a,t):
  c=PXs(a)
  if 6<t<66:
    s=1 if t>16 else (t-6)/10;x=46+(4*S(t/4.5) if t>30 else 0);stamp(c,HAND,x-4,max(3,3+s*6)+S(t/2.5)*.8+1,PAL)
  elif 66<=t<76:stamp(c,HAND,42+(t-66)*4,10-(t-66)*1.6,PAL)
  for i in range(2):
    k=t-36-i*11
    if 0<=k<17:stamp(c,HEART,26+i*34,32-k,PAL)
  return a
KS=[(0,dict(mode='side',x=46.,open=.5,mouth='w',tail=(0.,1.))),(6,{}),(16,dict(hip=(-1.,-1.4),sho=(3.,4.),hd=(2.,2.),f=((-1.,0.),(0.,0.),(8.,0.),(7.,0.)),eye='c',mouth='yawn',el=.6,er=.6)),(28,{}),(35,dict(hip=(0.,0.),sho=(0.,0.),hd=(0.,0.),f=((0.,0.),)*4,eye='n',open=.3,mouth='w',el=0.,er=0.)),(38,dict(mode='curl',turn=.2,hd=(0.,-2.),open=.3)),(46,dict(hd=(0.,1.),eye='c',tilt=.12)),(95,{})]
def c_sleep(t):
  p=pose2(KS,t)
  if 14<=t<29:p['tail']=(S(t/2),1.4)
  if t>=46:
    p['tail']=(1.4 if t%22<5 else 0.,0.);p['er']=.7 if t in(58,59,62,63) else 0.
    if 72<=t<82:p['eye']='n' ;p['open']=.35;p['pu']=(-1. if t<77 else 1.,0.)
  return p
def zz(a,t,x,y0,st):
  if t>st:
    for i in range(2):
      k=(t-st+i*11)%22;c=PXs(a);xx=round(x+k*.35);yy=round(y0-k*.9)
      for dx,dy in((0,0),(1,0),(2,0),(1,1),(0,2),(1,2),(2,2)):c.px(xx+dx,yy+dy,(170,190,235))
  return a
def c_sleepfx(a,t):return a if 72<=t<82 else zz(a,t,62,38,48)
KH=[(0,dict(mode='side',x=26.,open=1.,turn=.8)),(6,dict(hip=(0.,1.),sho=(0.,4.),hd=(1.,1.6),open=1.15,mouth='flat',tail=(0.,-3.),el=-.2,er=-.2)),(38,{}),(41,dict(hip=(-1.,2.6),sho=(-1.,4.))),(44,dict(x=36.,y=-9.,hip=(-1.,2.),sho=(2.,-1.),hd=(0.,0.),f=((-5.,-1.),(-5.,-1.),(6.,-7.),(6.,-6.)),mouth='open')),(49,dict(x=52.,y=-7.)),(53,dict(x=57.,y=0.,hip=(0.,-1.),sho=(1.,3.4),hd=(1.,2.),f=((0.,0.),(0.,0.),(4.,0.),(5.,0.)))),(58,{}),(64,dict(hip=(0.,0.),sho=(0.,0.),hd=(0.,1.),f=((0.,0.),)*4,mouth='w',pu=(0.,1.))),(72,dict(turn=.2,pu=(0.,0.),open=1.15,mouth='O')),(78,{}),(82,dict(turn=-.4,pu=(-1.,0.),open=.35,mouth='smug',hd=(-1.,-.8),tail=(0.,1.))),(95,{})]
def c_hunt(t):
  p=pose2(KH,t)
  if 6<=t<18:p['x']=26+(t-6)*.0
  if 20<=t<38:p['hip']=(S(t*1.5)*1.3,.8-abs(S(t*1.5))*.5);p['f']=((S(t*1.5)*.5,0.),(0.,0.),(0.,0.),(0.,0.))
  if t<44:p['tail']=(S(t/2.2)*1.6,-3.)
  return p
def c_huntfx(a,t):
  c=PXs(a)
  if t<50:x,y=70+S(t/5)*2.5,46+S(t/3.3)
  elif t<54:x,y=70+(t-50)*3,46-(t-50)*6
  else:x,y=82+S(t/5),22+S(t/4)
  stamp(c,ARROW,x,y,PAL);return a
# ---------------- CHO
D1=[(0,dict(mouth='pant',tongue=1.)),(24,{}),(28,dict(mouth='w',tongue=0.,tilt=.26,hd=(1.5,0.),el=.5,er=.7,open=1.15)),(40,{}),(44,dict(tilt=-.26,hd=(-1.5,0.),el=.7,er=.5)),(56,{}),(60,dict(tilt=0.,hd=(0.,0.),el=0.,er=0.,mouth='pant',tongue=1.,open=1.)),(95,{})]
def d_idle(t):
  p=pose2(D1,t)
  if p['mouth']=='pant':
    a=S(t*1.3);p['hd']=(p['hd'][0],p['hd'][1]+a*.6);p['tongue']=.8+.25*a
    if t>62 or t<22:
      k=t%8;p['lp']=(0.,-2.4 if k<3 else 0.);p['rp']=(0.,-2.4 if 4<=k<7 else 0.);p['y']=-1.6 if 70<=t<74 or 80<=t<84 else 0.;p['eye']='h' if t>66 and t<90 else 'n'
    p['el']=p['er']=.25*a+(.5 if p['y'] else 0)
  p['tail']=(S(t*1.15)*(1.5 if t<24 or t>60 else .4),.4);return blink(p,t,12,13,35,50)
def d_run(t):
  d=1 if t<48 else -1;q=t%48;p=dict(A);u=q/47;ph=q/8*2*math.pi;s,k=S(ph),math.cos(ph)
  p.update(mode='side',d=d,x=22+47*u if d>0 else 69-47*u,turn=.8,mouth='pant',tongue=1.,eye='h' if 14<q<34 else 'n')
  p.update(y=-max(0,s)*3.6,hip=(-.3*k,-k*1.2),sho=(.3*k,k*1.2),hd=(.4,k*.9),el=.5+k*.7,er=.5+k*.7,tail=(S(t*1.2)*1.4,.4))
  p['f']=((-1+4.6*-k,-max(0,s)*1.6),(-.4+4.6*-k,-max(0,s)*2.2),(1+4.6*k,-max(0,s)*2.2),(1.6+4.6*k,-max(0,s)*1.6));return p
DE=[(0,dict(mode='side',x=35.,mouth='open',open=1.15,el=.5,er=.5)),(8,{}),(12,dict(hd=(3.,6.2),sho=(1.2,1.6),turn=.85,mouth='open',eye='c',el=.1,er=.1)),(56,{}),(60,dict(hd=(0.,-1.),sho=(0.,0.),eye='n',open=1.15,mouth='w',turn=.5)),(66,dict(turn=.2,tilt=.2,el=.5,er=.6)),(76,{}),(80,dict(tilt=0.,el=0.,er=0.,eye='h',mouth='pant',tongue=1.)),(95,{})]
def d_eat(t):
  p=pose2(DE,t)
  if t<9:p['y']=-abs(S(t*.8))*2.4
  if 13<=t<56:p['hd']=(3+S(t*.6)*.8,5.8+S(t*2.0)*1.8);p['hip']=(0.,-.6-abs(S(t))*.6);p['el']=p['er']=.2+S(t*2)*.3
  if 60<=t<76:p['tongue']=1. if t%6<3 else 0.
  p['tail']=(S(t*1.3)*1.6,.4);return p
def d_eatfx(a,t):
  x=60+(max(0,min(t,56)-20)*.14 if t>20 else 0)
  if 14<=t<54:
    c=PXs(a)
    for i in range(3):
      k=(t+i*4)%10;c.px(x+(i-1)*4+(i-1)*k*.6,48-k*1.1+k*k*.13,FOOD)
  return bowl(a,x,max(0.,1-max(0,t-14)/38))
DP=[(0,dict(mouth='w',open=1.)),(8,dict(pu=(0.,-1.),mouth='pant',tongue=.8,el=.4,er=.4)),(16,dict(eye='h',hd=(0.,1.5),blush=1,pu=(0.,0.),el=-.1,er=-.1)),(62,{}),(66,dict(eye='n',open=1.15,mouth='w',tongue=0.,tilt=0.,hd=(0.,-1.),el=.5,er=.5,blush=0)),(72,dict(brow=-.8,pu=(0.,-1.),rp=(4.,-11.))),(95,{})]
def d_pet(t):
  p=pose2(DP,t)
  if 16<=t<62:
    a=S(t/3.4);p['tilt']=.2*a;p['hd']=(2.2*a,1.4);p['tongue']=1.;p['lean']=a*.6
    if 30<=t<62:p['lp']=(-1.,-2.6 if t%4<2 else 0.)
  if t>=74:a=S(t*.75);p['rp']=(4+a*.4,-10.5-a*2.6);p['tilt']=.12
  p['tail']=(S(t*(1.5 if 16<=t<62 else .9))*1.6,.5);return p
def d_petfx(a,t):
  c=PXs(a)
  if 5<t<64:
    s=1 if t>15 else (t-5)/10;stamp(c,HAND,42+(5*S(t/3.4) if t>16 else 0),max(3,3+s*7)+1,PAL)
  elif 64<=t<74:stamp(c,HAND,42+(t-64)*4,11-(t-64)*1.6,PAL)
  for i in range(4):
    k=t-20-i*9
    if 0<=k<17:stamp(c,HEART,(26,62,24,63)[i],33-k,PAL)
  return a
DS=[(0,dict(mode='side',x=44.,open=.5,mouth='w')),(6,dict(mouth='yawn',eye='c',hd=(0.,-1.5),el=.3,er=.3)),(16,{}),(20,dict(mouth='flat',eye='n',open=.3,hd=(0.,0.),el=0.,er=0.)),(27,dict(hip=(0.,3.4),sho=(0.,3.8),hd=(2.4,3.),f=((3.,0.),(3.,0.),(6.,0.),(5.,0.)),eye='c',tail=(0.,-3.),open=.1)),(82,{}),(84,dict(eye='n',open=1.15,hd=(1.,-.6),el=.6,er=.6,mouth='O')),(90,{}),(95,dict(eye='c',hd=(2.4,3.),el=0.,er=0.,mouth='flat'))]
def d_sleep(t):
  p=pose2(DS,t)
  if t>27:p['sho']=(0.,3.8+S(t/6)*.3);p['tail']=(0.,-3.)
  if 46<=t<82:   # mo dang chay
    a=S(t*1.4);p['f']=((3+a*1.6,-max(0,a)*1.4),(3-a*1.6,0.),(6+a*1.8,-max(0,-a)*1.4),(5-a*1.8,0.));p['tail']=(S(t*1.2)*1.6,-3.);p['mouth']='pant' if t%16<8 else 'w';p['er']=.35 if t%10<3 else 0.
  return p
def d_sleepfx(a,t):return a if t>82 else zz(a,t,68,36,30)
def d_chase(t):
  if t<14:
    p=dict(A);p.update(mode='side',x=46.,turn=.75 if t<6 else -.55,open=1.15,mouth='w' if t<8 else 'O',pu=(0.,0.) if t<6 else (-1.,0.),tail=(S(t*1.1)*1.6,.6),el=.5 if t>7 else 0.,er=.5 if t>7 else 0.);return p
  if t<62:
    k=(t-14)//(3 if t<26 else 2)%4;a=S(t*1.6);p=dict(A);p.update(x=46+(-1,0,1,0)[k]*3.,mouth='pant',tongue=1.,open=1.15,y=-abs(a)*1.8,el=.7,er=.7)
    if k in(0,2):p.update(mode='side',d=1 if k==0 else -1,turn=.9,hd=(-1.,2.),hip=(3.,0.),sho=(-1.,0.),f=((3.+a*2,0.),(2-a*2,-1.),(a*2,-1.),(-a*2,0.)),tail=(1.5,.6))
    else:p.update(back=1 if k==1 else 0,lean=1.,tail=(a*1.5,0.))
    return p
  p=dict(A);a=S((t-62)/3.4);w=max(.25,1-(t-62)/34);p.update(eye='x',mouth='pant',tongue=1.,tilt=.3*a*w,hd=(3*a*w,1.),lean=1.2*a*w,sq=.2,el=-.1+a*.3,er=-.1-a*.3,tail=(.3*a,0.))
  if t>86:p.update(eye='h' ,tail=(S(t*1.2)*1.5,.4))
  return p
def d_chasefx(a,t):
  c=PXs(a)
  if 26<=t<62:
    for i in(-1,1):
      k=(t+i)%5;c.px(46+i*(15+k),54-k*.8,(190,190,210));c.px(46+i*(17+k),54-k*.4,(190,190,210))
  if 63<=t<86:
    for i in range(3):
      an=t/3+i*2.1;x,y=46+11*math.cos(an),26+2.6*S(an)
      for dx,dy in((0,0),(1,0),(-1,0),(0,1),(0,-1)):c.px(x+dx,y+dy,(255,215,90))
  return a
CATS=[("Ngồi chờ: liếm tay, rửa mặt, liếc rồi quay đi",c_idle,None),("Đi khoan thai, dừng lại nhìn bạn",c_walk,None),("Ăn: ngửi, chê, rồi lén ăn hết",c_eat,c_eatfx),("Vuốt ve: gừ gừ, đủ rồi thì tát tay bạn",c_pet,c_petfx),("Ngủ: vươn vai, cuộn tròn, hé mắt canh",c_sleep,c_sleepfx),("Rình, lắc mông, vồ hụt, làm như không có gì",c_hunt,c_huntfx)]
DOGS=[("Ngồi chờ: thở lè lưỡi, nghiêng đầu nghe",d_idle,None),("Chạy tung tăng",d_run,None),("Ăn ngấu nghiến, đẩy cả bát",d_eat,d_eatfx),("Vuốt ve: lắc theo tay, giơ chân đòi nữa",d_pet,d_petfx),("Ngủ: nằm bẹp, mơ đang chạy",d_sleep,d_sleepfx),("Đuổi đuôi tới chóng mặt",d_chase,d_chasefx)]
def frame(bg,cat,f,fx,t):
  a=draw2(bg,cat,f(t),t);return fx(a,t) if fx else a
