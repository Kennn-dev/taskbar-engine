"""6 canh cho moc truong thanh x 6 loai: cho, di, an, vuot ve, ngu va mot canh rieng."""
import sys
from truong_thanh_khop import *
Q=lambda k,ks,t:posea(ks,t,k)
HP=dict(mon=dict(lh=(-9.5,-9.),rh=(9.5,-9.)),rad=dict(lh=(-11.,-9.),rh=(11.,-9.)),sea=dict(lh=(-10.5,-9.),rh=(10.5,-9.)),ga=dict(lh=(-11.,-9.),rh=(11.,-9.)),dog=AB['dog'],cat=AB['cat'])
FLEX=dict(lh=(-14.5,-19.),rh=(14.5,-19.))
def outl(a,m,col):
  e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];e&=~m;e[GY+1:]=False;a[e]=col
def shape(a,m,b,o,s=None,l=None):
  m=m.copy();m[GY:]=False;outl(a,m,o);a[m]=b
  if s is not None:a[m&~(np.roll(m,-1,0)&np.roll(m,-1,1))]=s
  if l is not None:a[m&l[0]]=l[1]
def rays(a,x,y,t,s=(-1,1),r=15):[PXs(a).px(x+i*(r+j+t%3),y-j*2+n*5,(255,220,130)) for i in s for j in(0,1,2) for n in(0,)]
def gleam(a,x,y,u):   # tia sang rang
  if 0<=u<10:star(PXs(a),x,y,1 if u<3 or u>6 else 2)
def dust(a,x,t0,t,n=7):
  j=t-t0
  if 0<=j<n:[PXs(a).px(x+s*(7+j*1.6+i*2),GY-1-j*.5-i,(150,160,182)) for s in(-1,1) for i in(0,1)]
def burg(a,x,y):
  m=ell(x,y,4.6,3.3,0,3.2);shape(a,m,(232,160,74),(70,36,24));a[m&(YY<y-1.4)]=(252,196,112);a[m&(np.round(YY)==round(y))]=(120,190,80);a[m&(np.round(YY)==round(y)+1)]=(130,62,40)
def fishy(a,x,y,rot=0.,bone=False):
  c_,n=math.cos(rot),math.sin(rot);u=(XX-x)*c_+(YY-y)*n;v=-(XX-x)*n+(YY-y)*c_
  if bone:
    m=((np.abs(v)<=.6)&(np.abs(u)<=4))|((np.abs(v)<=1.7)&((np.abs(u)<=.5)|(np.abs(u-2)<=.5)|(np.abs(u+2)<=.5)))|((u+4.4)**2+v*v<=3);a[m&(YY<GY)]=(236,240,246);return
  m=((u/4.6)**2+(v/2.7)**2<=1)|((u>3.4)&(u<7)&(np.abs(v)<=(u-3)*.8));shape(a,m,(255,158,90),(120,54,30),(222,110,62));e=((u+2.6)**2+(v+.6)**2<=.4);a[e]=DK
def bowla(a,x,n):
  c=PXs(a);m=poly([(x-7,GY-5),(x+7,GY-5),(x+5,GY-1),(x-5,GY-1)])
  if n>0:f=ell(x,GY-5,5.6,2.8*n,0,2)&(YY<GY-4);shape(a,f,FOOD,(70,36,24));a[f&(((XX+YY)%3)<1)]=(200,130,80)
  shape(a,m,BOWL,(28,58,78),BOWLS)
# ============ 1 CHO
def a_idle(k):
  B_=AB[k];U=AU[k];T={
  'mon':[(0,dict(mouth='smirk',brow=.8)),(10,dict(tilt=-.2,hd=(-1.,0.),eye='c')),(17,dict(tilt=.2,hd=(1.,0.))),(25,dict(tilt=0.,hd=(0.,0.),eye='n',lh=(-4.,-9.),rh=(4.,-9.),front=1)),(44,dict(mouth='grin',**HP[k])),(66,{}),(70,dict(front=0,turn=.8,mouth='flat',brow=.2,open=1.1,pu=(1.,0.),**B_)),(80,dict(turn=-.8,pu=(-1.,0.))),(90,dict(turn=0.,pu=(0.,0.),brow=.8,open=1.,mouth='smirk')),(95,{})],
  'rad':[(0,dict(mouth='smile')),(12,dict(eye='c',lh=(-14.,-14.),rh=(14.,-14.),hd=(0.,-1.))),(56,{}),(60,dict(eye='n',pu=(0.,-1.),open=1.1,mouth='O',**B_)),(70,dict(eye='h',mouth='open',pu=(0.,0.),open=1.)),(88,{}),(95,dict(eye='n',mouth='smile'))],
  'sea':[(0,dict(mouth='flat',rh=(12.5,-9.))),(8,dict(brow=.6,mouth='flat')),(56,dict(mouth='wavy')),(62,dict(**FLEX,mouth='grin',brow=.4,puff=1.)),(86,{}),(95,dict(puff=0.,brow=0.,mouth='flat',lh=B_['lh'],rh=(12.5,-9.)))],
  'dog':[(0,dict(mouth='open')),(24,{}),(28,dict(mouth='flat',turn=.8,ear=.8,open=1.1,hd=(1.,-1.))),(44,dict(tilt=.2)),(52,dict(turn=0.,tilt=0.,hd=(0.,0.),mouth='open',ear=0.,open=1.)),(56,dict(eye='h')),(95,{})],
  'cat':[(0,dict(open=.8)),(12,dict(lh=(-3.,-12.),eye='c',hd=(0.,1.),tilt=-.08)),(44,{}),(50,dict(**B_,eye='n',hd=(0.,0.),tilt=0.,open=1.)),(60,dict(open=.5)),(68,dict(eye='c')),(76,dict(eye='n',open=.7,mouth='smile')),(95,{})],
  'ga':[(0,dict(turn=.6)),(26,dict(turn=.6)),(34,dict(turn=-.9,brow=.7,open=.9)),(48,{}),(52,dict(turn=.9)),(64,{}),(68,dict(turn=0.,**HP[k],puff=.8,brow=1.)),(95,{})]}[k]
  def f(a,t):
    p=Q(k,T,t);p['tail']=S(t/5)*1.;p['top']=S(t/6)*.5
    if p['eye']=='n' and t in(4,5,90,91):p['eye']='c'
    if k=='mon' and 28<=t<44:u=abs(S((t-28)*.4));p['lh']=(-4-u*5,-9.);p['rh']=(4+u*5,-9.)
    if k=='rad':
      p['lean']=S(t/7)*1.4;p['top']=-S(t/7)*1.4;p['flower']=clamp((t-56)/8)*(1-clamp((t-90)/5))
      if 10<=t<60:
        s_=ez((t-10)/8)*(1-ez((t-54)/6));m=ell(72,24-6*s_+6,4.4,4.4,0,2)
        if s_>.1:a[m]=(255,214,100);[PXs(a).px(72+(7+j)*Co(i*.785+t*.04),30-6*s_+(7+j)*S(i*.785+t*.04),(255,214,100)) for i in range(8) for j in(0,1)]
    if k=='sea':
      if t<56:
        u=(S(t*.42)+1)/2;p['rh']=(13.4,-9-10*u);p['mouth']='grin' if u>.6 else 'flat';p['eye']='c' if u>.75 else 'n';x,y=46+16.,GY-9-10*u
        for s in(-1,1):shape(a,(np.abs(XX-x-s*5)<=1.6)&(np.abs(YY-y)<=3.3),(120,128,150),(34,38,54),(84,92,112))
        a[(np.abs(YY-y)<=.6)&(np.abs(XX-x)<=3.4)]=(190,196,212)
        im,m=spra(k,p,t);put(a,im,m)
        for s in(-1,1):shape(a,(np.abs(XX-x-s*5)<=1.6)&(np.abs(YY-y)<=3.3),(120,128,150),(34,38,54),(84,92,112))
        if t%20<12:sweat(a,30,22+t%20*.6)
        return a
      if t<95:shape(a,((np.abs(XX-74)<=1.6)|(np.abs(XX-84)<=1.6))&(np.abs(YY-GY+4)<=3.3),(120,128,150),(34,38,54));a[(np.abs(YY-GY+4)<=.6)&(np.abs(XX-79)<=3.4)]=(190,196,212)
    if k=='dog':
      p['tail']=S(t*(1.3 if not 28<=t<52 else .3))*1.6
      if 56<=t<92:p['y'],p['sq']=hop(t,56,9,5);p['mouth']='yell' if t%9<5 else 'open';p['ear']=max(0,-p['y']/4)
    if k=='cat':
      if 14<=t<44:u=S(t*.55);p['lh']=(-4+u*1.4,-14-abs(u)*4)
    if k=='ga':
      if t<26 and t%13>=6:u=S((t%13-6)/7*math.pi);p['hd']=(7*u,11*u);p['lean']=2.6*u;p['tilt']=.55*u;p['tail']=1.6*u;p['mouth']='open' if t%13>10 else 'flat'
      if t>=70:p['rf']=(0,-2.2 if t%7<3 else 0)
    ad(a,k,p,t)
    if k=='mon':gleam(a,52,31,t-50);[PXs(a).px(46+s*(3+j),GY-17-j,(255,225,130)) for s in(-1,1) for j in(0,1) if 28<=t<44 and abs(S((t-28)*.4))<.3]
    if k=='sea':gleam(a,54,36,t-66);
    if k=='dog' and 56<=t<92 and t%9<4:rays(a,46,30,t)
    return a
  return f
# ============ 2 DI
def a_walk(k):
  B_=AB[k];sp=dict(mon=.42,rad=.5,sea=.46,dog=.8,cat=.42,ga=.8)[k];st=dict(mon=4.,rad=3.4,sea=3.4,dog=4.,cat=3.2,ga=4.)[k]
  def f(a,t):
    p={**FX,**B_};go=t<40 or 54<=t<94;d=1 if t<48 else -1;u=t/40 if t<40 else 1. if t<54 else 1-(t-54)/40 if t<94 else 0.;p['x']=20+52*u;s,c_=S(t*sp),Co(t*sp)
    if go:
      p.update(turn=.8*d,lean=.8*d,lf=(st*s*d,-max(0,c_*d)*3),rf=(-st*s*d,-max(0,-c_*d)*3),y=-abs(c_)*1.2,tilt=.05*s,lh=(B_['lh'][0]-2.4*s,B_['lh'][1]-abs(s)),rh=(B_['rh'][0]-2.4*s,B_['rh'][1]-abs(s)),top=-S(t*sp*2)*1.1,tail=S(t*sp)*1.4)
      if k=='mon':p.update(mouth='smirk',brow=.8,open=.8,lh=(-14-2*s,-6-abs(s)*1.4),rh=(14-2*s,-6-abs(s)*1.4))
      elif k=='rad':p.update(eye='h' if t%24<14 else 'n',mouth='open' if t%12<6 else 'smile',y=-abs(c_)*4.,lh=(-14,-11-s*4),rh=(14,-11+s*4))
      elif k=='sea':p.update(mouth='smirk',brow=.3,**HP[k]);p['tilt']=.1*s;p['lean']+=s*1.4
      elif k=='dog':p.update(eye='h',mouth='open',y=-abs(s)*3.,ear=.3+.8*abs(s),tail=S(t*1.5)*1.8)
      elif k=='cat':p.update(open=.7,mouth='smirk',tail=.6*S(t/4),lf=(st*s*d+1.6*d,-max(0,c_*d)*2.4),rf=(-st*s*d-1.6*d,-max(0,-c_*d)*2.4),y=0.,hd=(0.,-.6))
      else:h=(t%8)/8;p.update(hd=((3.4*h-1.4)*d if h<.75 else (3.4*(1-h)*3-1.4)*d,0.),brow=.6,tilt=0.)
    else:
      j=t-40 if t<54 else 13
      if k=='mon':p.update(turn=0.,mouth='grin',brow=.9,**HP[k]);
      elif k=='rad':p.update(eye='h',mouth='smile',lean=S(j*.8)*2,top=-S(j*.8)*2)
      elif k=='sea':p.update(**FLEX,mouth='grin',eye='w',puff=1.)
      elif k=='dog':p['y'],p['sq']=hop(j,0,7,6);p.update(mouth='open',ear=.6,tail=S(t*1.5)*2)
      elif k=='cat':p.update(turn=-.7 if j<9 else 0.,pu=(-1.,0.) if j<9 else (0.,0.),open=.6,mouth='flat')
      else:p.update(turn=0.,open=1.1,mouth='yell' if j%6<4 else 'flat',brow=1.,**(AU[k] if j%6<4 else {}))
      if t>=94:p={**FX,**B_,'x':20.,'turn':-.3}
    ad(a,k,p,t)
    if k=='mon' and go and abs(c_)<.3:[PXs(a).px(p['x']+i*(8+n*2),GY-1-n,(150,160,182)) for i in(-1,1) for n in(0,1)]
    if k=='rad' and go:[note(a,p['x']-d*(12+i*7),30-((t+i*9)%18)*.8,((255,225,120),(170,230,160))[i]) for i in(0,1)]
    if k=='sea' and 42<=t<52:gleam(a,80,34,t-42)
    if k=='dog' and go:[PXs(a).px(p['x']-d*(11+((t+i*2)%6)*2),GY-1-((t+i*2)%6)*.5,(150,160,182)) for i in range(3)]
    if k=='ga' and 42<=t<54 and t%6<4:rays(a,p['x'],28,t,(-1,),17)
    return a
  return f
# ============ 3 AN
def pour(a,x,y,u,t):   # binh tuoi
  c_,n=math.cos(u),math.sin(u);X=(XX-x)*c_+(YY-y)*n;V=-(XX-x)*n+(YY-y)*c_
  h=(np.abs(np.hypot(X-6.4,V)-3.)<=.8)&(X>5);sp=(X<-4)&(X>-10)&(np.abs(V-(-(X+4)*-.0)-(X+4)*.5-1.)<=.9);b=(np.abs(X)<=4.6)&(np.abs(V)<=3.8);m=h|sp|b|((np.abs(X+10)<=1)&(np.abs(V+2)<=2.2));shape(a,m,(236,104,104),(96,30,44),(188,66,76));a[b&(V<-2.6)]=(255,160,150)
def a_eat(k):
  B_=AB[k]
  if k=='mon':
    T=[(0,dict(rh=(13.,-14.),mouth='smirk',brow=.7)),(10,dict(rh=(13.,-8.))),(14,dict(rh=(14.,-22.),pu=(0.,-1.),mouth='O',brow=0.,open=1.1)),(24,dict(hd=(0.,1.),mouth='yell',**B_)),(33,dict(mouth='chew',eye='h',puff=1.8,hd=(0.,0.))),(54,dict(puff=0.,eye='n',open=1.,mouth='flat',pu=(0.,0.),brow=.3)),(62,dict(rh=(3.,-8.),front=1)),(72,dict(mouth='yell',eye='c',hd=(0.,-1.))),(80,dict(mouth='O',eye='n',blush=1,open=1.1,hd=(0.,0.))),(87,dict(front=0,mouth='smirk',brow=.7,open=.8,**HP[k])),(95,{})]
  elif k=='rad':T=[(0,dict(rh=(14.,-20.),mouth='smile',pu=(.6,-.8))),(16,dict(eye='c',ear=.5)),(24,dict(eye='h',mouth='smile')),(58,dict(ear=-.4)),(66,dict(**B_)),(70,dict(**AU[k],mouth='open')),(90,{}),(95,dict(**B_))]
  elif k=='sea':T=[(0,dict(rh=(13.,-10.),mouth='smirk')),(9,dict(rh=(12.,-7.),sq=.15)),(14,dict(rh=(14.,-22.),sq=-.1,pu=(0.,-1.),mouth='open')),(26,dict(mouth='yell',hd=(0.,-1.),**B_)),(35,dict(mouth='chew',eye='h',puff=1.6,sq=.2)),(58,dict(puff=0.,eye='n',sq=0.,mouth='O',hd=(0.,-.6),pu=(0.,0.))),(66,dict(**FLEX,mouth='grin',eye='w',puff=1.)),(95,{})]
  elif k=='dog':T=[(0,dict(mouth='open',eye='h',turn=.5)),(12,dict(turn=.9,eye='n',pu=(1.,1.))),(16,dict(hd=(9.,10.),tilt=.3,lean=2.,eye='c')),(58,{}),(64,dict(hd=(0.,0.),tilt=0.,lean=0.,eye='n',mouth='smile',turn=.4,open=1.)),(74,dict(turn=0.,brow=-.7,open=1.1,mouth='flat',tilt=.15,pu=(0.,0.))),(95,{})]
  elif k=='cat':T=[(0,dict(turn=.8,pu=(1.,1.))),(10,dict(hd=(4.,4.),lean=1.)),(20,dict(hd=(0.,0.),lean=0.,mouth='frown',open=.5)),(28,dict(turn=-.8,pu=(-1.,0.),mouth='flat')),(38,{}),(42,dict(pu=(1.,0.),open=1.)),(50,dict(turn=.9,pu=(1.,1.))),(54,dict(hd=(9.,10.),tilt=.3,lean=2.,eye='c')),(80,{}),(84,dict(hd=(0.,0.),lean=0.,tilt=0.,turn=-.8,eye='n',open=.6,pu=(-1.,0.),mouth='flat')),(95,{})]
  else:T=[(0,dict(turn=.6)),(72,dict()),(78,dict(turn=0.,puff=1.4,eye='c',**HP[k])),(95,{})]
  def f(a,t):
    p=Q(k,T,t);p['tail']=S(t*(1.2 if k=='dog' else .3))*1.5
    if k in('mon','sea'):
      if 33<=t<54:p['mouth']='chew' if t%5<3 else 'chew0';p['hd']=(0.,.8 if t%5<3 else 0.)
      ad(a,k,p,t);it=burg if k=='mon' else fishy
      if t<14:it(a,46+p['rh'][0]+(0 if k=='mon' else 1),GY+p['rh'][1]-4)
      elif t<32:
        u=(t-14)/18;x=60-14*u;y=GY-26-S(u*math.pi)*9+u*(6 if k=='mon' else 5)
        if k=='mon':it(a,x,max(4,y))
        else:it(a,x,max(5,y),u*5.5)
      if k=='sea' and 58<=t<72:j=t-58;fishy(a,50+j*1.8,max(20,33-j*2.2+j*j*.25),j*.5,True)
      if k=='mon' and 72<=t<80:rays(a,46,34,t);[PXs(a).px(58+i*2+(t-72),30-i,(190,215,170)) for i in range(3)]
      if k=='sea':gleam(a,54,36,t-74)
      return a
    if k=='rad':
      if 16<=t<62:p['top']=S(t/3)*.6
      if t>=70:p['y'],p['sq']=hop(t,70,8,5) if t<90 else (0,0);p['flower']=clamp((t-68)/6)*(1-clamp((t-91)/4))
      ad(a,k,p,t);u=ez((t-6)/8)*(1-ez((t-58)/6))
      if t<68:pour(a,46+p['rh'][0]+2-u*1,GY+p['rh'][1]-6-(0 if t<62 else 0),-.55*u,t)
      if 14<=t<60:
        for i in range(9):j=(t*1.3+i*3)%14;PXs(a).px(48-(i%3)*1.6-j*.12,24+j*.9-3,(150,215,250))
        for i in range(5):j=(t+i*3)%8;PXs(a).px(46+(-1)**i*(7+j),26+j*j*.3,(190,232,252))
      return a
    if k in('dog','cat'):
      g=(16,60) if k=='dog' else (54,82);n=1-clamp((t-g[0])/(g[1]-g[0]));e=g[0]+2<=t<g[1]-2
      if e:p['hd']=(p['hd'][0],p['hd'][1]+S(t*(1.7 if k=='dog' else 1.9))*1.4);p['ear']=.3*abs(S(t*1.7))
      if k=='dog' and 64<=t<74:p['mouth']='open' if t%5<3 else 'smile'
      bowla(a,67,n);im,m=spra(k,p,t);put(a,im,m)
      if e:[PXs(a).px(67+i*(4+(t+n_)%4*1.5),GY-7-((t+n_)%4),(214,146,88)) for n_,i in enumerate((-1,1,1))]
      if k=='cat' and 84<=t:think(a,'cat',74,18,0)
      return a
    G_=[62,67,59,71,64,68];pk=t//12;q=(t%12)/12
    if t<72:
      u=S(clamp((q-.25)/.75)*math.pi);p['hd']=(8*u,11.5*u);p['lean']=3*u;p['tilt']=.55*u;p['tail']=1.8*u;p['mouth']='open' if .4<q<.62 else 'flat';p['x']=46-3+pk%2*4*0
    for i,x in enumerate(G_):
      if i>pk or (i==pk and q<.62):
        for dx in(0,3):PXs(a).px(x+dx-3,GY-1,(255,214,90));PXs(a).px(x+dx-2,GY-1,(230,170,60))
    p['top']=S(t/2)*.6;return ad(a,k,p,t)
  return f
# ============ 4 VUOT VE
def a_pet(k):
  B_=AB[k];U=AU[k];ty=dict(mon=29,rad=24,sea=25,dog=28,cat=29,ga=25)[k]
  T={
  'mon':[(0,dict(brow=1.,mouth='flat')),(12,dict(mouth='grin',open=.7)),(26,dict(brow=0.,mouth='wavy',open=1.,ear=.4)),(34,dict(eye='h',mouth='smile',blush=1)),(74,{}),(78,dict(eye='n',open=1.1,mouth='O',blush=0)),(84,dict(brow=.9,open=.7,mouth='flat',turn=-.8,pu=(-1.,0.),**HP[k])),(95,{})],
  'cat':[(0,dict(open=.7)),(12,dict(eye='c',mouth='smile')),(54,{}),(58,dict(eye='n',open=.5,ear=.7,mouth='flat')),(65,dict(lh=(-10.,-20.))),(68,dict(lh=(-4.,-31.),mouth='open',brow=.8)),(74,dict(**B_,mouth='flat',ear=.3)),(80,dict(turn=-.7,pu=(-1.,0.),brow=0.)),(95,{})],
  'ga':[(0,dict(brow=.9,open=.8)),(12,dict(puff=1.6,mouth='yell',**U)),(28,{}),(34,dict(puff=1.,mouth='flat',brow=0.,open=.5,**B_)),(44,dict(eye='c',sq=.3)),(76,{}),(82,dict(eye='n',open=1.,brow=.8,sq=0.,puff=0.)),(95,{})],
  'sea':[(0,dict(mouth='smirk',brow=.4)),(12,dict(eye='h',mouth='open',blush=1,brow=0.)),(60,{}),(74,dict(eye='n',mouth='smile')),(80,dict(**FLEX,mouth='grin',eye='w')),(95,{})],
  'dog':[(0,dict(pu=(0.,-1.),mouth='open')),(12,dict(eye='h')),(74,{}),(78,dict(eye='n',open=1.1,brow=-.6,mouth='flat')),(84,dict(rh=(12.,-20.),mouth='open',brow=0.)),(95,{})],
  'rad':[(0,dict(mouth='smile',pu=(0.,-1.))),(12,dict(eye='h',blush=1)),(74,{}),(80,dict(**U,mouth='open')),(95,{})]}[k]
  def f(a,t):
    p=Q(k,T,t);e_=70 if k!='cat' else 66;on=ez((t-3)/8)*(1-ez((t-e_)/6));q=S(t*.38);soft=(34 if k=='mon' else 44 if k=='ga' else 14)<=t<(e_ if k!='cat' else 56)
    if soft:p['x']=46+q*1.2;p['lean']=q;p['tilt']=.08*q;p['sq']=max(p['sq'],.1+.05*abs(q));p['tail']=S(t*(1.4 if k=='dog' else .4))*1.8;p['top']=q;p['ear']=p['ear'] if k=='mon' else .4+.4*S(t*1.2) if k=='dog' else .5 if k=='cat' else 0.
    else:p['tail']=S(t*(1.3 if k=='dog' else .3))*1.3
    if k in('mon','dog') and soft:p['rf']=(1.,-2.6*(t%4<2))
    if k=='rad':p['flower']=clamp((t-20)/8)
    if k=='ga' and 12<=t<30:q2=S(t*1.5);p['lh']=(-19,-15+q2*4);p['rh']=(19,-15+q2*4)
    if k=='dog' and t>=84:p['rh']=(12.,-19+S(t*.8)*2.4)
    ad(a,k,p,t)
    if on>0:handat(a,p['x']+(q*3 if t>=12 else 0)+(4 if k in('sea',) else 0),ty-9-(1-on)*18+p['sq']*4)
    if k=='cat' and 68<=t<72:[PXs(a).px(44+i*3,14+i%2*2,(255,240,170)) for i in range(4)]
    st0=36 if k=='mon' else 46 if k=='ga' else 16;heartsat(a,t,st0,46,30);heartsat(a,t,st0+22,46,30) if k!='cat' else 0
    if k=='sea':gleam(a,54,36,t-84)
    return a
  return f
# ============ 5 NGU
def teddy(c,x,y,p,h):
  for s in(-1,1):c.g(ell(x+s*2.8,y-5.6,1.5,1.5,0,2),(240,196,140),None,(200,146,98),(96,60,48))
  c.g(ell(x,y+2,3.6,3.4,0,2.2),(240,196,140),None,(200,146,98),(96,60,48));c.g(ell(x,y-3,3.6,3.1,0,2.2),(252,214,160),None,(214,160,110),(96,60,48))
  [c.px(x+s*1.4,y-3.4,DK) for s in(-1,1)];c.px(x,y-2,DK)
def a_sleep(k):
  B_=AB[k];z=dict(sq=.55,lf=(-1.6,0.),rf=(1.6,0.))
  T={'mon':[(0,dict(open=.5,brow=.4)),(8,dict(turn=-.8,pu=(-1.,0.),open=1.)),(15,dict(turn=.8,pu=(1.,0.))),(23,dict(turn=0.,pu=(0.,0.),front=1,prop=teddy,lh=(-4.5,-8.),rh=(4.5,-8.),mouth='smile',blush=1,brow=0.)),(36,dict(eye='c',**z)),(95,{})],
   'rad':[(0,dict(open=.5,mouth='flat')),(10,dict(mouth='yawn',eye='c',**AU[k])),(22,dict(**B_,mouth='flat')),(95,{})],
   'cat':[(0,dict(open=.7,turn=.6)),(20,dict()),(34,dict(turn=0.,mouth='smile')),(42,dict(eye='c',mouth='flat')),(95,{})]}.get(k,[(0,dict(open=.5)),(10,dict(mouth='yawn',eye='c',hd=(0.,-1.),**(AU[k] if k!='dog' else {}))),(24,dict(mouth='flat',hd=(0.,0.),**B_)),(34,dict(**z,hd=(0.,1.6))),(95,{})])
  def f(a,t):
    p=Q(k,T,t);br=S(t/6)
    if t>=36:p['sq']+=.04*br;p['puff']=.5*br if k!='cat' else 0.
    if k=='mon' and t>=40:p['mouth']='O' if br>0 else 'smile'
    if k=='rad':
      u=ez((t-24)/16);p['ear']=1.6*u;p['top']=.5*br
      wg=S(t*1.6)*1.2 if 24<=t<40 else 0;p['x']+=wg;im,m=spra(k,p,t);dy=int(round(u*9));im,m=np.roll(im,dy,0),np.roll(m,dy,0);m[:dy]=False;m[GY:]=False;put(a,im,m)
      if u>.02:
        g=ell(46,GY+1,19*u+2,6.4*u,0,2.2)&(YY<GY);shape(a,g,DIRT[0],(52,32,26),DIRT[1]);a[g&(((XX*3+YY*7).astype(int)%11)==0)]=DIRT[2]
        if t<40:[PXs(a).px(46+s*(12+j*1.6),GY-6-j*2+j*j*.4,DIRT[2]) for s in(-1,1) for j in((t+s)%6,)]
      zz(a,t,60,34,44);return a
    if k=='cat':   # chui vao hop giay
      if t<20:p['x']=20+8*t/20;s=S(t*.5);p.update(lf=(3*s,-max(0,Co(t*.5))*2),rf=(-3*s,-max(0,-Co(t*.5))*2),turn=.8)
      elif t<34:u=(t-20)/14;p['x']=28+20*ez(u);p['y']=-S(u*math.pi)*16+0;p['turn']=.6
      else:p['x']=48
      dn=0 if t<27 else int(round(ez((t-27)/7)*(3+2.6*ez((t-42)/8)+.6*br)))
      if t>=27:
        bx=(np.abs(XX-48)<=15)&(YY>=GY-12)&(YY<GY-8);shape(a,bx,(150,104,66),(74,46,30))
      im,m=spra(k,p,t);im,m=np.roll(im,dn,0),np.roll(m,dn,0);m[:dn]=False;m[GY:]=False
      f_=(np.abs(XX-48)<=15.4)&(YY>=GY-10)&(YY<GY)
      if t<27:shape(a,f_,(206,156,104),(74,46,30),(170,122,78));put(a,im,m)
      else:put(a,im,m);sh_=.8 if 30<=t<36 and t%2 else 0;f2=np.roll(f_,int(round(sh_)),1);shape(a,f2,(206,156,104),(74,46,30),(170,122,78))
      a[(np.abs(XX-48)<=2.4)&(YY>=GY-10)&(YY<GY)]=(226,186,136);[PXs(a).px(57+i,GY-5+j,(150,104,66)) for i,j in((0,0),(2,0),(1,1),(0,2),(2,2))]
      zz(a,t,62,32,50);return a
    if k=='ga':   # o rom
      if t>=22:
        n=ez((t-22)/8);g=(np.abs((XX-46)/(17.5))**2.4+np.abs((YY-GY)/(6.5*n+.1))**2<=1)&(YY<GY)
        im,m=spra(k,{**p,'y':-2.},t);put(a,im,m);shape(a,g,(214,170,92),(86,52,30),(164,118,60));a[g&(((XX*2+YY*3).astype(int)%7)<2)]=(240,204,126);a[g&(((XX*2-YY*3).astype(int)%9)<1)]=(164,118,60);zz(a,t,62,30,42);return a
    ad(a,k,p,t)
    if k=='sea' and t>=40:r=1.4+1.8*(1+br);ring(a,50+r,42-r*.4,r,(170,230,240),WHT)
    if k=='dog':
      if 44<=t:   # mo thay xuong
        think(a,'dog',72,20,min(3,(t-44)//3+1))
        if 60<=t<84:PXs(a)
      return a
    zz(a,t,62,30,42);return a
  return f
# ============ 6 CANH RIENG
def cupb(a,x,y,rot=0.):
  c_,n=math.cos(rot),math.sin(rot);u=(XX-x)*c_+(YY-y)*n;v=-(XX-x)*n+(YY-y)*c_;m=(np.abs(u)<=2.8)&(np.abs(v)<=3.4)|((np.abs(np.hypot(u-3.2,v)-1.8)<=.6)&(u>2.6));shape(a,m,(120,190,230),(30,58,92),(80,142,190));a[(np.abs(u+1.6)<=.6)&(np.abs(v)<=2.2)]=(190,228,246)
def a_spec(k):
  B_=AB[k];U=AU[k]
  def mon(a,t):   # gam rung man hinh, buom dau len mui, tan chay
    T=[(0,dict(brow=.9,mouth='flat')),(8,dict(hd=(0.,1.5),sq=.2,mouth='grin')),(14,dict(hd=(0.,-1.),sq=-.1,mouth='yell',puff=1.4,**U)),(34,{}),(40,dict(puff=0.,mouth='flat',brow=.2,open=1.1,hd=(0.,0.),sq=0.,**B_)),(50,dict(pu=(0.,1.),brow=-.2,mouth='O')),(60,dict(lh=(-4.5,-9.),rh=(4.5,-9.),front=1,blush=1,mouth='smile',open=1.1)),(82,{}),(86,dict(front=0,pu=(.6,-1.),**B_)),(95,{})]
    p=Q(k,T,t);ro_=14<=t<34
    if ro_:p['x']+=S(t*2.6)*.8;p['lh']=(-14+S(t),-22);p['rh']=(14-S(t),-22)
    ad(a,k,p,t)
    if ro_:rays(a,46,34,t,r=17);rays(a,46,42,t+1,r=17);a[:]=np.roll(a,int(round(S(t*3))),1);[PXs(a).px(20+i*17,GY-1-(t*2+i)%5,(150,160,182)) for i in range(4)]
    if t>=30:
      u=ez((t-30)/18);x,y=(84-38*u,16+14*u+S(t/2)*2*(1-u)) if t<48 else (46+(0 if t<82 else (t-82)*2.4),31.5-(0 if t<82 else (t-82)*1.4));fly2(a,x-1,y,t if not 48<=t<82 else (t//5)*2)
    heartsat(a,t,62,46,30);return a
  def rad(a,t):   # trong hat, tuoi, cay moc
    T=[(0,dict(turn=.7,rh=(13.,-10.),mouth='smile')),(12,dict(lean=3.,hd=(2.,4.),sq=.4,rh=(15.,-3.),pu=(1.,1.))),(24,dict(lean=0.,hd=(0.,0.),sq=0.,**B_)),(30,dict(pu=(1.,1.),mouth='flat')),(46,dict(sq=.35,hd=(1.,2.),open=1.1,mouth='O')),(62,dict(sq=0.,hd=(0.,0.),turn=.5,eye='h',mouth='open',pu=(0.,0.),blush=1)),(95,{})]
    p=Q(k,T,t);p['top']=S(t/6)*.8
    if t>=62:p['y'],p['sq']=hop(t,62,9,6);p.update(**U)
    p['x']-=12;x=66;g=ell(x,GY+.5,6.5,3.2*ez((t-12)/8),0,2)&(YY<GY)
    if t>=13:shape(a,g,DIRT[0],(52,32,26),DIRT[1])
    ad(a,k,p,t);c=PXs(a)
    if t<14:c.px(x-6+t*.4,GY-14+t*.8,(240,210,150));c.px(x-5+t*.4,GY-14+t*.8,(200,160,100))
    if t>=40:
      u=ez((t-40)/20);h=int(round(12*u));[c.px(x+S(t/6)*(j/12)*1.,GY-3-j,(96,160,86)) for j in range(h)];tx=x+S(t/6)*h/12
      if u>.3:[shape(a,ell(tx+s*2.6*u,GY-3-h*.7,2.4*u,1.2*u,-s*.5,2),(130,190,100),(50,92,58)) for s in(-1,1)]
      if t>=60:
        r=ez((t-60)/6);y=GY-4-h
        for j in range(5):an=j*1.257-1.57;a[ell(tx+2.7*r*Co(an),y+2.7*r*S(an),1.8*r+.1,1.8*r+.1,0,2)]=(250,170,195)
        a[ell(tx,y,1.3*r+.1,1.3*r+.1,0,2)]=(255,220,90)
    if t>=66:[star(c,x0,y0,1) for i,(x0,y0) in enumerate(((56,26),(78,30),(74,20))) if (t+i*3)%9<4]
    return a
  def sea(a,t):   # luot song
    x=46;wv=S(t*.13);lv=ez(t/14)*(1-ez((t-84)/10));p=Q(k,[(0,dict(mouth='smirk')),(14,dict(turn=.8,mouth='open',lh=(-15.,-13.),rh=(15.,-15.))),(44,{}),(50,dict(turn=0.,mouth='grin',eye='w',**FLEX)),(70,{}),(76,dict(turn=.8,eye='n',open=1.1,mouth='open',lh=(-15.,-16.),rh=(15.,-12.))),(95,{})],t)
    y0=GY-9*lv;hj=S(clamp((t-46)/24)*math.pi)*7 if 46<=t<70 else 0;p['y']=-(9*lv+3)-hj+S(t*.3)*1.4*lv;p['lean']=wv*2.4;p['tilt']=.1*wv;p['tail']=S(t*.8)*1.6;p['sq']=.2 if not hj else 0.;yb=GY+p['y']
    ad(a,k,p,t);bd=ell(46+wv,yb+1,15,1.5,.06*wv,2.2);shape(a,bd,(255,206,96),(110,62,30),(230,140,70))
    for i,(col,h,sp_,am) in enumerate((((64,140,196),0,.33,2.),((96,184,226),3.4,.42,1.5))):
      if lv<.05:break
      cr=GY-9*lv+h+am*lv*np.sin(XX/7.5-t*sp_+i*2);m=(YY>=cr)&(YY<GY);a[m]=col;a[m&(YY<cr+1)]=(214,240,250)
    if lv>.5:[PXs(a).px(32-((t*1.7+i*5)%22),GY-10-S(((t*1.7+i*5)%22)/22*math.pi)*9+i%3,(200,236,250)) for i in range(7)]
    gleam(a,54,int(yb)-20,t-54);return a
  def dog(a,t):   # nhat bong
    x=lambda u:20+44*u
    if t<18:p=dict(x=22.,turn=.8,pu=(1.,0.),mouth='open',sq=.2+.1*S(t),tail=S(t*1.6)*2);bx,by=26+t*3.2,max(8,40-S(clamp(t/18)*math.pi)*28)
    elif t<46:
      u=(t-18)/28;s=S(t*.85);p=dict(x=22+42*ez(u),turn=.9,lean=2.,y=-abs(s)*4,lf=(4*s,-2.*max(0,-s)),rf=(-4*s,-2.*max(0,s)),ear=.4+abs(s),eye='h',mouth='open',tail=S(t*1.6)*2);j=t-18;bx,by=min(80,78+j*.0+S(j)*0),GY-3-abs(S(j*.5))*9*math.exp(-j/9)
    elif t<74:
      u=(t-46)/28;s=S(t*.7);p=dict(x=64-18*ez(u),turn=-.9 if u<.85 else 0.,lean=-1.6 if u<.85 else 0.,y=-abs(s)*3 if u<.95 else 0.,lf=(-4*s,-2.*max(0,-s)),rf=(4*s,-2.*max(0,s)),ear=.4+abs(s)*.8,eye='h',mouth='flat',tail=S(t*1.6)*2);bx=by=None
    else:p=dict(x=46.,mouth='open',eye='n' if t<84 else 'h',open=1.1,tail=S(t*1.6)*2,ear=.3);j=t-74;p['y'],p['sq']=hop(t,80,8,5) if t>=80 else (0.,.2);bx,by=46+min(j,14)*1.6,GY-3-abs(S(j*.45+.9))*8*math.exp(-j/7)
    P_={**FX,**B_,**p};im,m=spra(k,P_,t);put(a,im,m)
    if bx is None:T_=P_['turn'];bx,by=P_['x']+P_['lean']*1.6+T_*4.,GY+P_['y']-14.
    m=ell(bx,by,2.7,2.7,0,2);shape(a,m,(236,84,84),(92,26,40),(184,54,64));PXs(a).px(bx-1,by-1,(255,190,180));a[m&(np.abs(YY-by-.4)<=.4)]=(250,236,220)
    if t>=84:heartsat(a,t,82,46,28,2)
    return a
  def cat(a,t):   # nhin ban, day coc roi
    ed=70;p=Q(k,[(0,dict(open=.7,rh=B_['rh'])),(10,dict(rh=(12.,-7.),turn=.4,pu=(.6,0.))),(16,dict(turn=0.,pu=(0.,0.),open=.6)),(60,dict(mouth='smirk')),(66,dict(turn=.7,pu=(1.,1.),open=1.,**B_)),(80,dict(turn=-.7,pu=(-1.,0.),open=.5,mouth='flat')),(95,{})],t);p['x']=40;p['tail']=S(t/3)*1.6
    ps=[(16,2),(30,2),(44,3)];cx=62;rx=12.
    for s0,am in ps:u=ez((t-s0)/5);cx+=am*u;rx+=am*u;rx-=0
    if 12<=t<60:p['rh']=(min(17.,rx-1.4)+0,-7.)
    H0=GY-6   # ban go
    shape(a,(XX>=20)&(XX<=ed)&(YY>=H0+0)&(YY<H0+2.5),(170,118,76),(66,40,28),(134,88,56));[shape(a,(np.abs(XX-x_)<=1)&(YY>=H0+3.5)&(YY<GY),(134,88,56),(66,40,28)) for x_ in(24,66)]
    p['y']=-6.;im,m=spra(k,p,t);put(a,im,m)
    if t<54:cupb(a,cx,H0-3.6,0. if t<49 else (t-49)*.12)
    elif t<60:j=t-54;cupb(a,cx+j*1.2,min(GY-3,H0-3.6+j*j*.5),.6+j*.4)
    else:
      j=t-60;[PXs(a).px(76+(i-3)*min(2.4,.6+j*.4),GY-1-max(0,S(min(1,j/7)*math.pi)*(4+i%3*2)),((120,190,230),(190,228,246))[i%2]) for i in range(7)]
      if j<5:[star(PXs(a),76,GY-8,2)]
    if t<54 and t%28<12 and t>16:stamp(PXs(a),["k.k.k"],64,20,dict(k=(200,206,224)))
    return a
  def ga(a,t):   # de trung, het hon, roi canh trung
    T=[(0,dict(open=1.)),(10,dict(sq=.5,puff=1.4,eye='c',brow=.6)),(38,{}),(41,dict(sq=-.25,puff=0.,eye='n',open=1.15,mouth='yell',**U)),(52,dict(sq=0.,turn=.8,pu=(1.,1.),mouth='open',**B_)),(64,dict(eye='h',mouth='flat',blush=1)),(72,dict(eye='n',turn=0.,brow=1.,open=.9,pu=(0.,0.),rh=(19.,-14.),lh=(-11.,-9.))),(95,{})]
    p=Q(k,T,t);p['top']=S(t/2)*.6
    if 12<=t<38:p['x']+=S(t*2.6)*(.3+(t-12)/26)
    if 41<=t<52:p['y']=-S((t-41)/11*math.pi)*12;p['lh']=(-19,-16+S(t*2)*4);p['rh']=(19,-16+S(t*2)*4)
    if t>=48:p['x']=46-8*ez((t-46)/8)
    elif t>=41:p['x']=46-3*ez((t-41)/7)
    if t>=41:ex=46+14*ez((t-43)/10);m=ell(ex,GY-4.6,3.9,4.8,.12*S(t*.7)*math.exp(-(t-41)/14),2)&(YY<GY);shape(a,m,(255,240,214),(120,78,52),(230,196,156));PXs(a).px(ex-1,GY-7,WHT)
    ad(a,k,p,t)
    if 12<=t<38 and t%10<6:sweat(a,58,24+t%10*.7)
    if 41<=t<50:excl(a,66,18)
    if t>=74 and t%10<6:rays(a,38,26,t,(-1,),15)
    heartsat(a,t,62,52,34,2);return a
  return dict(mon=mon,rad=rad,sea=sea,dog=dog,cat=cat,ga=ga)[k]
SC=(a_idle,a_walk,a_eat,a_pet,a_sleep,a_spec)
LA=dict(
 mon=["Chờ: bẻ cổ, bẻ tay, khoe răng nanh","Đi: bước nặng, nghênh ngang","Ăn: tung burger rồi đớp gọn","Vuốt ve: gằm ghè rồi tan chảy","Ngủ: lén ôm gấu bông","Riêng: gầm rung đất, gặp bướm thì mềm lòng"],
 rad=["Chờ: phơi nắng tới lúc nở hoa","Đi: vừa nhảy chân sáo vừa hát","Ăn: tự tưới nước cho mình","Vuốt ve: vui quá nở hoa","Ngủ: chui xuống đất, lá cụp lại","Riêng: gieo hạt rồi chờ cây lớn"],
 sea=["Chờ: nâng tạ rồi khoe cơ","Đi: ưỡn ngực, nháy mắt","Ăn: tung cá, nhả lại bộ xương","Vuốt ve: cười tít, xong lại khoe cơ","Ngủ: bong bóng mũi","Riêng: lướt sóng tạo dáng"],
 dog=["Chờ: vểnh tai nghe rồi sủa mừng","Đi: chạy tung tăng, tai bay","Ăn: úp mặt vào bát, xin thêm","Vuốt ve: giậm chân, giơ tay đòi tiếp","Ngủ: mơ thấy khúc xương","Riêng: đuổi bóng rồi tha về cho bạn"],
 cat=["Chờ: rửa mặt, chớp mắt chậm với bạn","Đi: đi kiểu người mẫu, liếc lại","Ăn: chê, đợi bạn quay đi mới ăn","Vuốt ve: thích, đủ rồi thì tát","Ngủ: chui vào hộp giấy","Riêng: nhìn bạn rồi đẩy cốc rơi"],
 ga=["Chờ: mổ đất, liếc hai bên đề phòng","Đi: gật gù, dừng lại quát","Ăn: mổ từng hạt bắp","Vuốt ve: xù lông cãi rồi lim dim","Ngủ: nằm ổ rơm","Riêng: đẻ trứng, hết hồn, rồi canh trứng"])
