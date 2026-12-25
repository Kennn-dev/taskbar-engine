"""5 canh hang ngay (cho, di, an, vuot ve, ngu) x 3 moc (be, nhi, gia) x 6 loai."""
import sys
from be_nhi_gia_khop import *
clamp=lambda v:max(0.,min(1.,v))
ez=lambda v:(lambda u:u*u*(3-2*u))(clamp(v))
def hop(t,st,n,h):   # nay tai cho: tra (y,sq)
  u=((t-st)%n)/n;y=-max(0,S(u*math.pi))*h;return y,(.45 if u<.12 or u>.9 else -.2)
def handat(a,x,y):stamp(PXs(a),HAND,x-4,max(2,y),PAL)
def heartsat(a,t,st,x=46,y=34,n=3):
  for i in range(n):
    k=t-st-i*7
    if 0<=k<17:stamp(PXs(a),HEART,x-2+(-15,14,-9)[i%3]+S(k/3)*1.5,y-k,PAL)
def excl(a,x,y):[PXs(a).px(x+i,y+j,(255,225,110)) for i in(0,1) for j in(0,1,2,3,5)]
def note(a,x,y,c=(255,225,120)):stamp(PXs(a),["..kk","..k.","..k.","kkk.","kkk."],x,y,dict(k=c))
def fly2(a,x,y,t):   # buom
  w=t%4<2;stamp(PXs(a),["o.o","oko","o.o"] if w else [".o.",".k.",".o."],x,y,dict(o=(255,170,200),k=(250,240,250)))
def flip(im,m,x):   # lat quanh x
  ix=np.clip((2*int(round(x))-np.arange(W)),0,W-1);return im[:,ix],m[:,ix]
def bspr(k,x,y,**p):
  v=[]
  for u in(0,255):b=np.full((H,W,3),u,'uint8');baby(b,k,x,y,**p);v.append(b)
  return v[0],(v[0]==v[1]).all(2)
bl=lambda t,*at:'c' if t in at or t-1 in at else 'n'
# =================== BE
def b_idle(k):
  def f(a,t):
    p=dict(eye=bl(t,12,40,70),sq=.06*S(t/5),look=0.);x,y=46,0.
    if k=='mon':   # gam, giat minh vi tieng minh
      if 20<=t<38:p.update(eye='a',mouth='open' if t>26 else 'flat',sq=.3 if t<26 else -.3+.1*S(t*2));x+=S(t*2)*.6 if t>26 else 0
      if 30<=t<38:[PXs(a).px(46+s*(13+(t-30)+j),44+j*3-3,(255,220,130)) for s in(-1,1) for j in(0,1,2)]
      if 38<=t<48:y,p['sq']=-abs(S((t-38)*.31))*6,-.25;p.update(eye='n',mouth='open',ear=1.);excl(a,60,26)
      if 48<=t<74:p['look']=(-1. if t<60 else 1.);p['sq']=.3;x+=S(t*2.5)*.4
      if t>=74:p.update(mouth='smile',eye='h')
    elif k=='rad':   # buom dau len la
      u=ez(t/30) if t<60 else 1-ez((t-60)/30)
      bx=8+38*u if t<60 else 46+40*ez((t-60)/30);by=30+S(t/3)*3 if not 30<=t<60 else 30.5
      p.update(wig=S(t/7)*1.2 if not 28<t<62 else .2*S(t),look=max(-1,min(1,(bx-46)/14)),mouth='smile' if t>30 else 'flat',eye='h' if 40<=t<58 else p['eye'])
    elif k=='sea':   # thoi bong bong, bong vo
      if 10<=t<44:p.update(mouth='open',sq=.1+.06*S(t/2),eye='c' if t<30 else 'n');r=1+(t-10)*.17;by=43-max(0,t-34)*1.1;ring(a,46+13+min(4,(t-10)*.2),by,r,(150,225,240),WHT)
      elif 44<=t<50:[PXs(a).px(63+5*(1+(t-44)*.3)*Co(i),32+5*(1+(t-44)*.3)*S(i),(200,240,250)) for i in range(7)];p.update(eye='n',sq=-.3,mouth='open')
      elif 50<=t<66:p.update(mouth='flat',look=1.,sq=.25)
      else:p.update(eye='h',mouth='smile',wig=S(t*.9)*1.2,ear=S(t*.9)*.6)
    elif k=='dog':   # duoi cai tai minh, nhay cang
      if 16<=t<46:y,p['sq']=hop(t,16,7.5,4);p.update(eye='h',mouth='open',ear=max(0,-y/4))
      elif 50<=t<72:p.update(look=S((t-50)*.55)*1.2,ear=.4,mouth='flat')
      elif t>=72:p.update(mouth='smile',eye='h' if t>80 else 'n',wig=S(t)*.5)
    elif k=='cat':   # gat gu roi giat minh, gia vo tinh
      if 14<=t<56:p.update(eye='c',sq=.1+((t-14)%14)/14*.45)
      elif 56<=t<62:p.update(eye='n',sq=-.35,mouth='open',ear=.6);excl(a,60,28)
      elif 62<=t<80:p.update(look=-1. if t<71 else 1.)
      else:p.update(eye='c',sq=.35)
    else:   # ga: phong to vi tuc, chiep chiep
      if t<30:p.update(eye='a',sq=.1+.1*(t%8<3));
      elif t<60:p.update(eye='a',mouth='open' if t%6<3 else 'flat',ear=1.3*(t%6<3),sq=-.15 if t%6<3 else .25);y=-2.5*(t%6<3)
      else:p.update(eye='c' if t<74 else 'a',sq=.3 if t<74 else .1,look=0 if t<74 else -.8)
      if 30<=t<60 and t%6<3:[PXs(a).px(46+s*(13+j),36-j*2,(255,220,130)) for s in(-1,1) for j in(0,1,2)]
    baby(a,k,x,y,**p)
    if k=='rad':fly2(a,bx-1,by-(4 if 30<=t<60 else 0),t if not 34<t<56 else (t//4)*2)
    return a
  return f
def b_walk(k):
  def f(a,t):
    p=dict(eye='n',look=.8,mouth='flat');y=0.;u=t/95
    if k in('rad','mon') and t>=(44 if k=='mon' else 24):
      s0=44 if k=='mon' else 24
      if k=='mon':x=16+26*(1-0)*min(1,t/44)
      if t<s0+30:   # vap roi lan tron
        j=t-s0;x0=42 if k=='mon' else 30;x=x0+32*ez(j/30);baby(a,k,x,0,eye='x' if k=='mon' else 'h',mouth='open',rot=ez(j/30)*2*math.pi+1e-6);return a
      x=74 if k=='mon' else 62
      if k=='mon':
        p.update(eye='x' if t<82 else 'a',look=0.,sq=.35 if t<82 else -.1,mouth='open' if t<82 else 'flat');baby(a,k,x,0,**p)
        if t<82:[star(PXs(a),x+10*Co(t*.5+i*2.1),35+2.5*S(t*.5+i*2.1),1) for i in range(3)]
        return a
      p.update(eye='h',mouth='smile',look=0.,wig=S(t/3)*1.5);baby(a,k,x+min(12,(t-54)*.0),0,**p);return a
    if k=='mon':
      n=9;x=16+26*((t//n)+ez((t%n)/n*1.2))/(44/n);y,p['sq']=hop(t,0,n,4.5);p['eye']='a'
    elif k=='rad':x=14+16*t/24;y,p['sq']=hop(t,0,8,3);p.update(eye='h',mouth='smile',wig=y*.4)
    elif k=='sea':   # truon bung nhu hai cau
      q=S(t*.45);x=14+64*u+q*1.5;p.update(sq=.2+q*.28,wig=-q*1.6,ear=q*1.,mouth='smile');[PXs(a).px(x-14-i*4,GY-1-(t+i)%2,(110,180,210)) for i in range(4)]
    elif k=='dog':n=8;x=12+68*((t//n)+ez((t%n)/n*1.15))/12;y,p['sq']=hop(t,0,n,8);p.update(eye='h',mouth='open',ear=-y/6)
    elif k=='cat':   # le vai buoc roi nam uon
      if t<46:q=(t%12)/12;x=16+26*((t//12)+ez(q))/(46/12);p.update(sq=.1+.25*S(q*math.pi*2),eye='n')
      else:
        x=42;p.update(sq=min(.55,(t-46)*.06),eye='n' if t<60 else 'c',look=.8 if t<56 else 0.)
        if 60<=t<74:p.update(mouth='open',sq=.2)
        if t>=78:zz(a,t,54,38,78)
    else:n=4;x=12+68*u;y,p['sq']=hop(t,0,n,2.4);p.update(eye='a',ear=.8*(t%4<2));
    if k=='dog' and t%8<2:[PXs(a).px(x+s*(10+t%8*2),GY-1-t%8,(150,160,180)) for s in(-1,1)]
    baby(a,k,x,y,**p);return a
  return f
def bottle(a,x,y,lv,rot):
  """binh sua: num vu o (x,y)"""
  c_,n=math.cos(rot),math.sin(rot);u=(XX-x)*c_+(YY-y)*n;v=-(XX-x)*n+(YY-y)*c_
  m1=(u>=0)&(u<2.6)&(np.abs(v)<=1.1);m2=(u>=2.6)&(u<4.4)&(np.abs(v)<=2.9);m3=(u>=4.4)&(u<13.5)&(np.abs(v)<=3.3);m=m1|m2|m3
  a[m3]=(214,232,246);mi=GY-1-0;top=np.percentile(YY[m3],100*(1-lv)) if lv>0 else 999;a[m3&(YY>=top)]=(255,252,240);a[m2]=(110,170,230);a[m1]=(240,190,150)
  e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];e&=~m&~((u<1));e[GY:]=False;a[e]=(60,90,130)
def b_eat(k):
  def f(a,t):
    lv=max(0,1-max(0,t-14)/44);sk=14<=t<58;inn=ez(t/12);out=ez((t-58)/8);p=dict(eye='n',mouth='open' if t<14 else 'flat',look=.25,sq=.1);x,y=46,0.
    if sk:q=S(t*(.9 if k in('dog','mon','ga') else .55));p.update(sq=.12+.13*q,eye='c' if k in('cat','rad') else 'h' if k in('dog','sea') else 'n',wig=.3*q,ear=.4*q if k in('sea','dog') else 0)
    if t>=62:
      j=t-62
      if k=='mon':p.update(look=0,mouth='open' if 4<=j<12 else 'flat',eye='c' if j<12 else 'n',sq=-.3 if 4<=j<12 else .15);y=-2 if j in(4,5,6) else 0
      elif k=='rad':p.update(look=0,eye='h',mouth='smile',ear=1.6*S(min(1,j/8)*1.57),wig=S(t/3)*.8)
      elif k=='sea':p.update(look=0,eye='h',mouth='open' if j<14 else 'smile',sq=.3);[ring(a,56+i*5,42-(j-i*4)*1.1,1.6+i%2,(150,225,240)) for i in range(3) if 0<=j-i*4<20]
      elif k=='dog':y,s_=hop(j,0,8,5);p.update(look=0,sq=s_,eye='h',mouth='open',ear=-y/5)
      elif k=='cat':p.update(look=0,eye='c',mouth='flat',sq=min(.5,.1+j*.03));zz(a,t,56,38,74)
      else:p.update(look=.6,eye='a',mouth='open' if t%5<3 else 'flat',ear=1.2*(t%5<3),sq=-.1 if t%5<3 else .2)
    im,m=bspr(k,x,y,**p);put(a,im,m)
    if t<68:
      bx=50+(1-inn)*24+out*26;by=GY-5.2-(1-inn)*14-out*12-(1.5 if k=='rad' else 0);bottle(a,bx,by,lv,-.42)
    if k=='mon' and 66<=t<76:stamp(PXs(a),[".kkkk.","kwwwwk","k.ww.k",".kkkk."][:0] or ["ww..","www.",".ww."],57+(t-66)*.7,40-(t-66)*.6,dict(w=(190,215,190)))
    if k=='ga' and t>=70 and t%5<3:[PXs(a).px(46+s*(14+j),38-j*2,(255,220,130)) for s in(-1,1) for j in(0,1,2)]
    if k in('dog','rad','sea') and t>=70:heartsat(a,t,70,46,34,2)
    return a
  return f
def b_pet(k):
  def f(a,t):
    on=ez((t-4)/8)*(1-ez((t-70)/6));q=S(t*.42);p=dict(eye='n',mouth='flat',look=0.,sq=.05);x,y=46,0.
    if 12<=t<70:
      p.update(sq=.22+.1*abs(q),wig=q*.8,eye='h',mouth='smile');x=46+q*1.4
      if k=='ga' and t<34:p.update(eye='a',mouth='open' if t%6<3 else 'flat',wig=-1.2)
      if k=='mon' and t<30:p.update(eye='a',mouth='flat',wig=0.);
      if k=='cat':p.update(eye='c',mouth='flat',sq=.4+.08*q)
      if k=='dog':p['ear']=.5+.5*S(t*1.3);p['mouth']='open'
      if k=='sea':p['ear']=S(t)*.7
      if k=='rad':p['ear']=-1.4;
    elif t>=70:   # roi tay ra
      j=t-70
      if k in('dog','sea','rad'):y,p['sq']=hop(j,0,9,7);p.update(eye='n',mouth='open',ear=-y/5 if k!='rad' else 0)
      elif k=='mon':p.update(look=1. if j<12 else 0.,eye='n' if j<12 else 'a',mouth='flat')
      elif k=='cat':p.update(eye='n' if 6<j<16 else 'c',sq=.4)
      else:p.update(eye='c' if j<8 else 'h',mouth='open' if j>8 else 'flat',ear=.6*S(t))
    baby(a,k,x,y,**p);tp=GY-(16 if k!='rad' else 18)-(p['sq']*-4)
    if 0<on:handat(a,x+(q*3 if t>=12 else 0),tp-9-(1-on)*16)
    st=36 if k in('ga','mon') else 22;heartsat(a,t,st);heartsat(a,t,st+22);return a
  return f
def b_sleep(k):
  def f(a,t):
    u=ez((t-10)/14);br=S(t/6);p=dict(eye='n' if t<6 else 'c',mouth='open' if 6<=t<16 else 'flat',sq=.2*u+.07*br*u,look=0.);x,y=46,0.;w=k!='cat' and 78<=t
    if k=='mon' and t>28:p['mouth']='open' if br>0 else 'flat'
    if k=='rad':p.update(ear=-3.6*u,wig=.3*br)
    if k=='dog' and 46<=t<62:x+=S(t*2.4)*.7;p.update(ear=.5*abs(S(t*1.2)),mouth='smile')
    if k=='ga':p['sq']=.2*u+.08*br*u;p['ear']=.5*u
    if k=='sea' and t>26:p['ear']=-.3
    # khan nho dap
    baby(a,k,x,y,**p)
    if k=='sea' and t>26:r=1.6+1.6*(1+S(t/6));ring(a,49+r,46-r*.6,r,(150,225,240),WHT)
    if t>24:
      b,l=BLK[k];v=ez((t-24)/8);top=GY-3.4*v-.4*br;m=(np.abs((XX-46)/12.6)**3+np.abs((YY-GY)/(GY-top+.01))**2.4<=1)&(YY<GY);a[m]=b;a[m&((XX.astype(int)//4+YY.astype(int)//3)%2==0)]=l;e=np.zeros_like(m);e[1:]|=m[:-1];e[:-1]|=m[1:];e[:,1:]|=m[:,:-1];e[:,:-1]|=m[:,1:];e&=~m;e[GY+1:]=False;a[e]=tuple(int(q*.36) for q in b)
    zz(a,t,57,34,32);return a
  return f
# =================== NHI
KB=dict(mon=dict(lh=(-8.6,-4.4),rh=(8.6,-4.4)),rad=dict(lh=(-9.4,-4.6),rh=(9.4,-4.6)),sea=dict(lh=(-8.6,-4.),rh=(8.6,-4.)),dog=dict(lh=(-4.4,-2.6),rh=(4.4,-2.6)),cat=dict(lh=(-4.6,-2.6),rh=(4.6,-2.6)),ga=dict(lh=(-10.4,-5.4),rh=(10.4,-5.4)))
UP=lambda k:dict(ga=dict(lh=(-14.,-15.),rh=(14.,-15.)),dog=dict(lh=(-10.5,-10.5),rh=(10.5,-10.5)),cat=dict(lh=(-10.5,-11.5),rh=(10.5,-11.5))).get(k,dict(lh=(-9.,-17.),rh=(9.,-17.)))
def Kp(k,ks,t):return posef(ks,t,KB[k])
def kd(a,k,p,t):im,m=sprf(k,0,p,t);put(a,im,m);return a
def k_idle(k):
  R=KB[k];T={
  'mon':[(0,{}),(10,dict(lh=(-9,-15.),rh=(9,-15.),brow=1.,mouth='yell',sq=-.15)),(32,{}),(36,dict(**R,brow=0.,mouth='flat',open=1.1,sq=0.,turn=.7,pu=(.6,0.))),(48,{}),(52,dict(turn=-.7,pu=(-.6,0.))),(62,{}),(66,dict(turn=0.,pu=(0.,0.),eye='h',mouth='smile',blush=1,rh=(8.,-14.),lh=(-7.,-3.),sq=.15)),(95,{})],
  'rad':[(0,dict(mouth='smile')),(95,{})],
  'sea':[(0,dict(turn=.4)),(10,dict(lh=(-9.5,-14.),rh=(9.5,-14.),mouth='smirk',brow=.5,turn=0.)),(26,{}),(30,dict(turn=.8,rh=(9.,-16.),pu=(.6,-.6))),(44,{}),(48,dict(turn=-.8,lh=(-9.,-16.),pu=(-.6,-.6))),(62,{}),(68,dict(turn=0.,pu=(0.,0.),eye='w',mouth='open',brow=0.,lh=(-9.5,-14.),rh=(9.5,-14.))),(95,{})],
  'dog':[(0,dict(mouth='open',eye='h')),(16,{}),(20,dict(turn=.8,pu=(.8,.8),eye='n',mouth='flat',open=1.1)),(66,{}),(70,dict(turn=0.,eye='x',mouth='wavy',pu=(0.,0.),open=1.,sq=.4)),(84,{}),(88,dict(eye='h',mouth='open',sq=0.)),(95,{})],
  'cat':[(0,dict(open=.7)),(10,dict(lh=(-2.,-8.),eye='c',hd=(0.,1.),tilt=-.1)),(40,{}),(46,dict(**R,eye='n',open=1.,tilt=0.,hd=(0.,0.),turn=.6,pu=(.6,0.))),(56,{}),(60,dict(turn=0.,pu=(0.,0.),open=.6,mouth='smirk')),(95,{})],
  'ga':[(0,dict(brow=1.,lh=(-4.5,-6.),rh=(4.5,-6.),front=1)),(34,{}),(38,dict(**UP(k),front=0,mouth='yell',puff=1.2,sq=-.1)),(62,{}),(66,dict(**R,puff=0.,mouth='flat',turn=-.7,pu=(-.5,0.))),(95,{})]}[k]
  def f(a,t):
    p=Kp(k,T,t);fx=None
    if k=='mon' and 12<=t<32:p['x']+=S(t*2.2)*.6;p['lh']=(-9,-15+S(t)*1.2);p['rh']=(9,-15-S(t)*1.2);[PXs(a).px(46+s*(13+j),32+j*3,(255,220,130)) for s in(-1,1) for j in(0,1,2) if t%6<4]
    if k=='rad':   # tung hat la minh, mua xoe
      q=S(t*.33);p.update(lean=q*2.4,top=-q*2.4,lh=(-9,-10+q*5),rh=(9,-10-q*5),lf=(0,-max(0,q)*2.4),rf=(0,-max(0,-q)*2.4),eye='h' if t%48>14 else 'n',mouth='open' if t%16<8 else 'smile');
      for i in range(3):j=(t+i*32)%96;note(a,20+i*24+S(j/5)*2,34-j*.3,((255,225,120),(170,230,160),(250,180,210))[i]) if j<64 else 0
    if k=='sea':p['tail']=S(t/2)*1.4;p['ear']=.6*S(t/3);[star(PXs(a),x0,y0,1) for i,(x0,y0) in enumerate(((28,28),(64,24),(66,38))) if t>=12 and (t+i*4)%10<4]
    if k=='dog':
      if 22<=t<68:   # quay vong duoi duoi
        ph=(t-22)*.42;d=1 if Co(ph)>=0 else -1;p['turn']=.9*d;p['pu']=(.8*d,.8);p['x']=46+S(ph)*3;p['y']=-abs(S(ph*2))*1.6;p['tail']=2*S(t);p['lf']=(S(t*1.3)*2.4,-max(0,S(t*1.3))*2);p['rf']=(-S(t*1.3)*2.4,-max(0,-S(t*1.3))*2);p['ear']=.5*abs(S(ph*2))
      else:p['tail']=S(t*1.1)*1.5
      if 70<=t<84:p['x']+=S(t*.9)*1.6;[star(PXs(a),p['x']+10*Co(t*.45+i*2.1),32+2.5*S(t*.45+i*2.1),1) for i in range(3)]
    if k=='cat':
      p['tail']=S(t/4)*1.6
      if 12<=t<40:p['lh']=(-2.4+S(t*.7)*.8,-8.6+S(t*.7)*2.2)
    if k=='ga':
      if t<34:p['rf']=(0.,-2.2 if t%7<3 else 0.)
      if 38<=t<62:q=S(t*1.5);p['lh']=(-14,-13+q*3.4);p['rh']=(14,-13+q*3.4);p['y']=-max(0,S(t*.6))*2.6;[PXs(a).px(46+s*(16+j),30-j*2,(255,220,130)) for s in(-1,1) for j in(0,1,2) if t%6<4]
      p['top']=S(t/3)*.8
    return kd(a,k,p,t)
  return f
def gaitk(p,t,d=1,w=.9,st=2.6,lift=2.2):
  s,c_=S(t*w),Co(t*w);p.update(lf=(st*s*d,-max(0,c_)*lift),rf=(-st*s*d,-max(0,-c_)*lift),y=-abs(c_)*1.,tilt=.09*s);return p
def k_walk(k):
  R=KB[k]
  def f(a,t):
    p={**F0,**R};r=dict(R)
    def sw(am):q=S(t*.9);p.update(lh=(R['lh'][0]-am*q,R['lh'][1]-abs(q)),rh=(R['rh'][0]+am*q,R['rh'][1]-abs(q)))
    if k in('mon','rad','ga'):   # chay lon ton, vap nga sap mat, phan ung theo tinh
      if t<38:p['x']=12+34*t/38;gaitk(p,t);sw(2.4);p.update(turn=.8,**({'eye':'h','mouth':'open'} if k=='rad' else {'brow':.8 if k=='ga' else .4,'mouth':'smirk'}));p['top']=-S(t*.9)*1.4;return kd(a,k,p,t)
      if t<62:
        j=t-38;u=min(1,j/6);x=46+10*u;v=1. if j<20 else 1-(j-20)/4;p.update(x=x,y=-S(u*math.pi)*4 if j<6 else 0,lie=ez(u) if j<20 else ez(v),turn=0.,lh=(9*u-9,-15+9*u),rh=(9+3*u,-15+12*u),eye='n' if j<5 else 'x',mouth='O' if j<5 else 'wavy',open=1.1,top=1.5*S(j)*math.exp(-j/6))
        if j>=10:p['lf']=(0.,-1.6 if t%8<3 else 0.);p['rf']=(0.,-1.6 if t%8>=4 else 0.)
        kd(a,k,p,t)
        if 6<=j<14:[PXs(a).px(x+s*(8+j*1.2),GY-1-(j-6)*.7-i,(160,168,188)) for s in(-1,1) for i in(0,2)]
        return a
      p.update(x=56)
      if k=='mon':
        if t<76:p.update(open=1.,turn=-.8 if t<69 else .8,pu=(-.6 if t<69 else .6,0.),blush=1,mouth='flat')
        else:p.update(brow=.6,mouth='smirk',lh=(-5.,-5.6),rh=(5.,-5.6),front=1)
      elif k=='rad':
        if t<76:p.update(eye='n',open=1.1,mouth='O',top=S(t)*1.5)
        else:p.update(eye='h',mouth='open',**UP(k));p['y'],p['sq']=hop(t,76,9,4)
      else:p.update(brow=1.,mouth='yell' if t%8<5 else 'flat',turn=-.5,puff=1.,rf=(0,-2.4 if t%6<3 else 0),pu=(-.4,.6),**(UP(k) if t%8<5 else {}))
      return kd(a,k,p,t)
    if k=='sea':
      p['x']=12+68*t/95;gaitk(p,t,1,.8,2.4,2.4);q=S(t*.8);p.update(turn=.7,tilt=.16*q,lh=(-10,-7+q*3),rh=(10,-7-q*3),mouth='open' if t%30<16 else 'smile',eye='h' if t%30<16 else 'n',tail=q*2,ear=q*.8)
      for i in range(5):
        j=(t+i*3)%8
        if t>6:PXs(a).px(p['x']+(-6+i*3)*1.2-j*.8,GY-1-j*1.3+j*j*.18,(150,215,240))
      return kd(a,k,p,t)
    if k=='dog':   # chay qua chay lai
      d=1 if t%48<24 else -1;u=(t%48)/24 if d>0 else 1-((t%48)-24)/24;p['x']=16+60*ez(u);q=S(t*.95);p.update(turn=.9*d,lean=1.6*d,y=-abs(q)*4.,lf=(3.6*q*d,-max(0,-q)*2),rf=(-3.6*q*d,-max(0,q)*2),lh=(R['lh'][0]-q*3,R['lh'][1]-2),rh=(R['rh'][0]+q*3,R['rh'][1]-2),ear=.2+abs(q)*.9,mouth='open',eye='h',tail=S(t*1.6)*2)
      for i in range(3):j=(t+i*2)%6;PXs(a).px(p['x']-d*(9+j*2+i),GY-1-j*.6,(150,160,182))
      return kd(a,k,p,t)
    # meo: ren ren roi vo con bo
    bx=76 if t<66 else 76+(t-66)*.0
    if t<50:p['x']=14+34*ez(t/50);s=S(t*.5);p.update(turn=.8,sq=.3,lf=(2*s,-max(0,Co(t*.5))*1.4),rf=(-2*s,-max(0,-Co(t*.5))*1.4),pu=(.6,.4),open=1.,ear=-.2,tail=S(t/3))
    elif t<60:p.update(x=48+S(t*2.4)*.7,turn=.8,sq=.5,pu=(.6,.4),open=1.15,tail=S(t*1.4)*2)
    elif t<70:u=(t-60)/10;p.update(x=48+22*u,y=-S(u*math.pi)*13,turn=.8,lh=(3,-14.),rh=(9,-14.),mouth='open',lean=2.,tail=1.)
    else:p.update(x=70,sq=.3 if t<74 else 0.,turn=0. if t>80 else .6,open=.6 if t>80 else 1.,mouth='smirk' if t>80 else 'flat',pu=(0.,1.) if t<80 else (0.,0.),tail=S(t/3)*1.6)
    im,m=sprf(k,0,p,t)
    if t<68:fly2(a,75+S(t/4),(48+S(t/3)*1.5),t)
    put(a,im,m)
    if t>=74:fly2(a,60-(t-74)*1.4,32-(t-74)*.5+S(t)*1.5,t)
    return a
  return f
def k_eat(k):
  h=dict(lh=(-4.6,-5.8),rh=(4.6,-5.8),front=1);bt=dict(lh=(-4.6,-9.4),rh=(4.6,-9.4));R=KB[k]
  T=[(0,dict(**h,prop='f',pu=(0.,.8),open=1.1,mouth='O')),(10,dict(mouth='yell',**{} )),(14,dict(**bt,mouth='open')),(16,dict(bite=1.,mouth='chew',eye='h')),(20,dict(**h)),(32,dict(eye='n',mouth='open')),(36,dict(**bt)),(38,dict(bite=2.,mouth='chew')),(42,dict(**h)),(54,dict(mouth='open')),(58,dict(**bt)),(60,dict(prop=None,mouth='chew',eye='h',puff=1.6)),(64,dict(**R,front=0)),(74,dict(puff=.6,mouth='smile')),(95,{})]
  def f(a,t):
    p=Kp(k,T,t);p['bite']=math.floor(p['bite']+.02)
    if k=='rad' and t<60:   # hut ong hut
      p.update(mouth='O' if t>=14 else 'smile',eye='h' if t>=14 else 'n',top=0.,ear=-.5+max(0,.5-t/60),prop='f',bite=0,lh=(-3.4,-4.4),rh=(3.4,-4.4));p['sq']=.05*S(t*1.2) if t>14 else 0
    elif any(s<=t<e for s,e in((17,32),(39,54),(60,73))):p['mouth']='chew' if t%5<3 else 'chew0';p['hd']=(0.,.7 if t%5<3 else 0.)
    if k in('dog','cat'):p['tail']=S(t*(1.1 if k=='dog' else .35))*1.8
    if t>=74:
      j=t-74
      if k=='mon':p.update(rh=(3+S(t*.6)*1.4,-5+Co(t*.6)),eye='c' if j<8 else 'n',brow=.4 if j>8 else 0,mouth='open' if j<8 else 'smirk')
      elif k=='rad':p.update(ear=-1.,top=S(t/2)*1.2,eye='h',**UP(k));p['y'],p['sq']=hop(j,0,8,3)
      elif k=='sea':p.update(**dict(lh=(-9.5,-14.),rh=(9.5,-14.)),mouth='open',eye='w')
      elif k=='dog':p['y'],p['sq']=hop(j,0,7,3.4);p.update(eye='h',mouth='open',ear=.6*(p['y']<-1.5))
      elif k=='cat':p.update(lh=(-2.,-8+S(t*.7)*2.),eye='c',mouth='flat')
      else:p.update(brow=1.,eye='n',mouth='yell' if t%8<5 else 'flat',rh=(9.,-11.),turn=.4)
    kd(a,k,p,t)
    for s,e in((15,24),(37,46),(59,68)):
      if s<=t<e and k!='rad':j=t-s;[PXs(a).px(46+(i-1.5)*(2+j*.6),46+j*1.1+i%2,(236,196,120)) for i in range(4)]
    return a
  return f
def k_pet(k):
  R=KB[k];ty={'mon':34,'rad':33,'sea':33,'dog':36,'cat':36,'ga':36}[k]-2
  T={
  'mon':[(0,dict(brow=.6)),(14,dict(brow=1.,open=.7,lh=(-5.,-5.6),rh=(5.,-5.6),front=1)),(28,{}),(34,dict(eye='h',mouth='smile',brow=0.,blush=1,**R)),(70,{}),(74,dict(eye='n',open=1.1,mouth='O',pu=(.4,-.8))),(84,dict(brow=.7,mouth='flat',turn=-.7,pu=(-.5,0.),open=.8)),(95,{})],
  'ga':[(0,dict(brow=1.)),(12,dict(**UP(k),mouth='yell',puff=1.)),(30,{}),(36,dict(**R,mouth='flat',brow=0.,open=.5,puff=.4)),(46,dict(eye='h',blush=1)),(70,{}),(76,dict(eye='n',brow=.8,open=.9,puff=0.,turn=.6)),(95,{})],
  'cat':[(0,dict(open=.6)),(14,dict(eye='c',hd=(0.,-1.),mouth='smile')),(70,{}),(74,dict(eye='n',open=1.,hd=(0.,0.),pu=(0.,-.8),mouth='flat')),(82,dict(**UP(k),sq=-.2,mouth='open')),(95,{})]}.get(k,[(0,dict(pu=(0.,-.9),open=1.1,mouth='open',**UP(k))),(14,dict(eye='h',mouth='smile' if k!='dog' else 'open',blush=1,**R)),(70,{}),(74,dict(eye='n',open=1.1,pu=(0.,-.9),mouth='O')),(80,dict(**UP(k),mouth='open')),(95,{})])
  def f(a,t):
    p=Kp(k,T,t);on=ez((t-3)/9)*(1-ez((t-70)/7));q=S(t*.4);lv=on
    if 14<=t<70:p['x']=46+q*1.3;p['tilt']=.1*q;p['sq']=.16+.06*abs(q);p['ear']=.7 if k in('mon','cat') else -.6 if k=='rad' else .5+.4*S(t*1.3) if k=='dog' else .5*S(t);p['tail']=S(t*(1.4 if k=='dog' else .5))*2
    if k=='mon' and 36<=t<70:p['rf']=(0.,-1.8 if t%4<2 else 0.)
    if k=='ga' and 12<=t<32:p['lh']=(-14,-13+S(t*1.6)*3);p['rh']=(14,-13+S(t*1.6)*3)
    if k in('rad','sea','dog') and (t<12 or t>=80):p['y'],p['sq']=hop(t,0 if t<12 else 80,6,4)
    if k=='cat' and t>=80:p['lh']=(-10.5+S(t)*.8,-11.5-Co(t)*1.4);p['rh']=(10.5,-12.);p['tail']=1.
    kd(a,k,p,t)
    if on>0:handat(a,p['x']+(q*3 if t>=14 else 0),ty-9+(1-on)*-15+p['sq']*4)
    if t>=78 and k in('cat','rad','sea','dog'):handat(a,52,12+S(t/3))
    st=38 if k=='mon' else 48 if k=='ga' else 20;heartsat(a,t,st,46,32);heartsat(a,t,st+24,46,32) if st<40 else 0;return a
  return f
def k_sleep(k):
  R=KB[k];sit=dict(sq=.55,lf=(-2.4,0.),rf=(2.4,0.))
  T=[(0,dict(open=.6)),(8,dict(rh=(3.6,-12.6) if k!='ga' else (4.,-12.),front=1,eye='c',tilt=.1)),(22,dict()),(26,dict(**R,front=0,eye='n',open=.35,tilt=0.)),(34,dict(hd=(0.,2.),open=.2)),(37,dict(hd=(0.,-.6),open=1.1,mouth='O')),(44,dict(hd=(0.,0.),open=.5,mouth='flat')),(54,dict(eye='c',**sit,hd=(0.,1.4),mouth='flat')),(95,{})]
  def f(a,t):
    p=Kp(k,T,t);br=S(t/6)
    if 9<=t<22:p['rh']=(p['rh'][0]+S(t*1.1),p['rh'][1]+Co(t*1.1)*.8)
    if t>=54:
      p['sq']=.55+.05*br;p['ear']=.6 if k not in('dog','rad') else 0.
      if k=='mon':p['mouth']='yawn' if br>.2 else 'flat'
      elif k=='rad':p['ear']=.9*min(1,(t-54)/8);p['top']=br*.5
      elif k=='dog' and 70<=t<86:p['lf']=(-2.4+S(t*1.6)*1.2,-abs(S(t*1.6))*1.4);p['ear']=.4*abs(S(t*1.6));p['mouth']='smile';p['x']+=S(t*2)*.4
      elif k=='sea':r=1.4+1.5*(1+br)
      elif k=='ga':p['puff']=1.+.6*br;p['mouth']='flat'
      elif k=='cat':p['tail']=-1.+.3*br
      if k!='cat':p['tilt']=.1*min(1,(t-54)/8)
    kd(a,k,p,t)
    if k=='sea' and t>=58:ring(a,50+r,43-r*.5,r,(150,225,240),WHT)
    if 37<=t<42:excl(a,58,26)
    zz(a,t,57,32,60);return a
  return f
# =================== GIA
OB=dict(mon=dict(lh=(-13.4,-6.)),rad=dict(lh=(-13.4,-6.5)),sea=dict(lh=(-13.,-6.5)),dog=dict(lh=(-9.6,-5.)),cat=dict(lh=(-9.6,-5.)),ga=dict(lh=(-14.,-7.)))
def Op(k,ks,t):return posef(ks,t,dict(open=.95,**OB[k]))
def od(a,k,p,t):im,m=sprf(k,1,p,t);put(a,im,m);return a
STR=dict(mon=(-4.4,-17.),rad=(-3.6,-12.),sea=(-1.4,-9.6),dog=(-3.,-13.),cat=(-4.8,-15.),ga=(-1.6,-12.))
def o_idle(k):
  B_=OB[k];T={
  'mon':[(0,{}),(14,dict(lh=(-5.6,-17.),front=1,hd=(0.,.6))),(28,dict(hd=(0.,0.))),(32,dict(**B_,front=0,turn=.6,pu=(.6,0.),open=.6,brow=.8)),(48,{}),(54,dict(turn=0.,pu=(0.,0.),mouth='frown'))  ,(66,dict(mouth='flat')),(95,{})],
  'cat':[(0,dict(open=.6)),(16,dict(turn=.7,pu=(.6,0.),open=.7,brow=.6)),(36,{}),(42,dict(turn=-.7,pu=(-.6,0.))),(60,{}),(66,dict(turn=0.,pu=(0.,0.),eye='c',mouth='flat',brow=0.)),(80,dict(eye='c')),(95,{})],
  'dog':[(0,dict(mouth='smile')),(20,dict(eye='c')),(34,dict(eye='n',turn=-.6,ear=.6,open=1.1,mouth='O')),(50,{}),(56,dict(turn=0.,ear=0.,eye='h',mouth='smile',open=1.)),(95,{})],
  'ga':[(0,dict(brow=1.)),(24,dict(turn=.6,mouth='yell')),(54,{}),(60,dict(turn=0.,mouth='flat',eye='c',puff=.8,sq=.1)),(74,dict(eye='n',puff=0.,sq=0.,brow=.8)),(95,{})]}.get(k,[(0,{}),(12,dict(lh=STR[k],front=1,eye='c')),(54,{}),(60,dict(**B_,front=0,eye='h',mouth='smile')),(78,{}),(84,dict(eye='n',mouth='flat')),(95,{})])
  def f(a,t):
    p=Op(k,T,t);p['lean']=S(t/15)*.5;p['tail']=S(t/5)*1.2
    if t in(9,10,88,89) and p['eye']=='n':p['eye']='c'
    if k=='mon':
      if 16<=t<28:p['lh']=(-5.6,-17-(t%6<3))
      if 54<=t<66:p['x']+=S(t*2.4)*.5;p['cane']=(13.6,-11.5-2*(t%6<3),14.,-2.*(t%6<3))
    if k in('rad','sea') and 14<=t<54:u=((t-14)%13)/13;p['lh']=(STR[k][0]-(1.4 if k=='rad' else 0)*u,STR[k][1]+(5 if k=='sea' else 1.2)*u);p['top']=.8*S(t/3) if k=='sea' else S(t/8)
    if k=='dog':p['tail']=S(t*(.5 if t<56 else 1.))*1.8;p['ear']=p['ear']+(.3*abs(S(t)) if 36<=t<50 else 0)
    if k=='ga' and 26<=t<54:p['cane']=(14.6,-13.5-3*(t%7<3),15.,-3.6*(t%7<3));p['mouth']='yell' if t%7<4 else 'flat';p['lh']=(-14.5,-14+S(t))
    if k=='cat' and 80<=t:p['mouth']='yawn' if t<90 else 'flat'
    od(a,k,p,t)
    if k=='mon' and 16<=t<30 and t%8<4:star(PXs(a),39,33,1)
    if (k=='ga' and 26<=t<54 and t%7>=3) or (k=='mon' and 54<=t<66 and t%6>=3):[PXs(a).px((61 if k=='ga' else 60)+s*(3+t%3),GY-1-i*2,(220,226,240)) for s in(-1,1) for i in(0,1)]
    if k=='cat' and 20<=t<60 and t%20<12:stamp(PXs(a),["k.k.k"],66,24,dict(k=(200,206,224)))
    return a
  return f
def o_walk(k):
  cyc=16
  def f(a,t):
    p={**F0,'open':.9,**OB[k]};n=16+24*min(1,t/46) if t<48 else 40 if t<72 else 40+13*(t-72)/23
    # gay di truoc, roi hai chan
    def step(tt):
      i,q=divmod(tt,cyc);return i*5.5,q/cyc
    if t<48 or t>=72:
      tt=t if t<48 else t-72;b0,q=step(tt);x0=24 if t<48 else 40.5;cu=ez(q/.3);l1=ez((q-.3)/.3);l2=ez((q-.6)/.35);bodyx=b0+5.5*(.5*l1+.5*l2);X=x0+bodyx
      p.update(x=X,turn=.7,lean=1.6-.6*S(q*math.pi),y=-.7*max(0,S((q-.3)*math.pi*1.5)),cane=(12.6+b0+5.5*cu-bodyx*1.,-10.6-1.4*S(cu*math.pi),14.+b0+5.5*cu-bodyx,-2.6*S(cu*math.pi)),lf=(b0+5.5*l1-bodyx-0,-2.*S(l1*math.pi)),rf=(b0+5.5*l2-bodyx-0,-2.*S(l2*math.pi)),tail=S(t/4),top=-S(q*6)*.8)
      if k=='ga':p['brow']=1.
    else:   # dung nghi
      j=t-48;p.update(x=40.5,turn=.0 if j>4 else .5,cane=(12.6,-10.6,14.,0.),sq=.1+.05*S(j*.8),mouth='O' if j%8<4 else 'flat',eye='c' if j<8 else 'n')
      if k in('mon','ga','cat'):
        if j>10:p.update(brow=.8,mouth='flat',turn=-.6,pu=(-.5,0.))
      elif k=='rad':p.update(lh=(-6+S(j*.9)*2.,-21.) if j>5 else OB[k]['lh'],front=1)
      elif k=='dog':p.update(tail=S(t)*1.6,mouth='open',eye='h')
      else:p.update(lh=(-12.,-19.) if j>6 else OB[k]['lh'],mouth='smirk' if j>6 else 'O',eye='w' if j>8 else 'n')
    od(a,k,p,t)
    if 50<=t<70:sweat(a,p['x']+11,20+(t-50)%10*.9) if k!='sea' or t<56 else (star(PXs(a),28,30,1) if t%8<4 else 0)
    return a
  return f
def o_eat(k):
  d=dict(lh=(-4.6,-9.4),front=1,prop='cup');s=dict(lh=(-4.6,-13.4 if k not in('sea','ga') else -14.6))
  if k in('dog','cat'):s=dict(lh=(-4.6,-14.6))
  T=[(0,dict(**d,pu=(-.4,.8))),(14,dict(mouth='O',hd=(-.6,1.),eye='c',open=.9)),(26,{}),(32,dict(**s,eye='c',mouth='flat')),(40,dict(hd=(0.,-.8),tilt=-.05)),(48,{}),(54,dict(**d,hd=(0.,0.),tilt=0.,eye='h',mouth='open',blush=1)),(70,dict(mouth='smile')),(95,{})]
  E_={'mon':(72,dict(eye='n',mouth='flat',brow=.6,blush=0)),'ga':(72,dict(eye='n',brow=1.,mouth='flat',blush=0)),'cat':(72,dict(eye='c',mouth='smirk',blush=0))}.get(k)
  if E_:T=T[:-2]+[E_,(95,{})]
  def f(a,t):
    p=Op(k,T,t);p['bite']=1. if t>=48 else 0.;p['tail']=S(t/(1.4 if k=='dog' else 5))*1.4
    if 14<=t<27:p['lh']=(p['lh'][0]+S(t)*.3,p['lh'][1])
    if 34<=t<50:p['hd']=(0.,p['hd'][1]+.5*S(t*1.2))
    if k=='rad' and t>=54:p['top']=S(t/4)*1.4
    if k=='ga' and t>=78:p['mouth']='yell' if t%8<4 else 'flat';p['cane']=(14.6,-13.5-2.4*(t%8<4),15.,-3*(t%8<4))
    od(a,k,p,t)
    cx,cy=46+p['lh'][0]+2.6,GY+p['lh'][1]-6
    if t<48:
      dr=(t-14)*.6 if 14<=t<27 else 0
      for i in range(2):
        for j in range(4):PXs(a).px(cx-1.5+i*3+S(t/3+j+i*2)*1.-dr*(j/3),cy-j-(t//5)%2,(226,232,242)) if (j+t//4)%4 else 0
    if 54<=t<68 and k!='sea':u=t-54;stamp(PXs(a),["ww..","wwww",".ww."],56+u*.7,33-u*.7,dict(w=(214,224,238)))
    if k=='mon' and 26<=t<48:   # hoi nuoc lam mo kinh
      for s_ in(-1,1):m=(np.abs(XX-46-s_*4.9)<=2)&(np.abs(YY-39)<=2);a[m]=(a[m]*.35+np.array((226,234,240))*.65).astype('uint8')
    return a
  return f
def o_pet(k):
  B_=OB[k];g={'mon':20,'ga':26,'cat':18}.get(k,10);ty={'mon':30,'rad':25,'sea':25,'dog':28,'cat':28,'ga':26}[k]
  T=[(0,dict(open=.8,brow=.8 if k in('mon','ga') else 0.)),(10,dict(pu=(0.,-.8),mouth='frown' if k in('mon','ga') else 'flat')),(10+g,dict(eye='h' if k!='cat' else 'c',mouth='smile',brow=0.,pu=(0.,0.),blush=1)),(56,{}),(62,dict(lh=(-6.,-29. if k not in('mon',) else -26.),front=1)),(80,{}),(88,dict(**B_,front=0)),(95,{})]
  def f(a,t):
    p=Op(k,T,t);on=ez((t-3)/8)*(1-ez((t-86)/8));q=S(t*.3)
    if 10+g<=t<86:p['x']=46+q*.8;p['lean']=q*.8;p['tilt']=.05*q;p['sq']=.07;p['ear']=.4 if k!='dog' else .3+.3*S(t);p['tail']=S(t*(1. if k=='dog' else .35))*1.7;p['top']=q*1.4
    if 64<=t<80:p['lh']=(p['lh'][0],p['lh'][1]+(1.4 if t%6<3 else 0))
    if k=='ga' and t<30:p['puff']=1.;p['lh']=(-14.4,-13+S(t*1.4)*2)
    im,m=sprf(k,1,p,t)
    hx_=p['x']+(q*3 if 12<=t<58 else 1.);hy=ty-8-(1-on)*18+p['sq']*4
    if t<58:put(a,im,m);handat(a,hx_,hy)
    else:handat(a,hx_,hy) if on>.02 else 0;put(a,im,m)
    heartsat(a,t,14+g,46,30);heartsat(a,t,66,46,30);
    if k in('rad','sea','dog') and 40<=t<58:   # rung rung nuoc mat
      PXs(a).px(p['x']-6.4,GY-15+(t-40)%9,(150,215,250));PXs(a).px(p['x']-6.4,GY-14+(t-40)%9,(190,232,252))
    return a
  return f
def o_sleep(k):
  B_=OB[k];T=[(0,dict(open=.6)),(10,dict(eye='c',mouth='yawn',hd=(0.,-1.))),(22,dict(mouth='flat',hd=(0.,.5))),(32,dict(sq=.5,lf=(-2.,0.),rf=(2.,0.),hd=(0.,2.),cane=(12.4,-9.,14.4,0.))),(64,{}),(67,dict(hd=(0.,-.6),eye='n',open=1.1,mouth='O',brow=.4)),(76,dict(mouth='flat',turn=.6,pu=(.5,0.),open=.8,brow=.8)),(84,dict(turn=0.,eye='c',brow=0.,hd=(0.,2.),pu=(0.,0.))),(95,{})]
  def f(a,t):
    p=Op(k,T,t);br=S(t/5.5);sl=30<=t<64 or t>=86
    if sl:p['sq']=.5+.05*br;p['mouth']='O' if br>0 else 'flat';p['tilt']=.05+.03*br;p['top']=br*.8;p['tail']=0.;p['puff']=.5*br
    if k=='dog' and t>=67 and t<84:p['tail']=S(t)*1.8;p['brow']=0.;p['mouth']='smile'
    od(a,k,p,t)
    if k=='sea' and sl:r=1.2+1.5*(1+br);ring(a,49+r,41-r*.4,r,(170,225,240),WHT)
    if k=='mon' and sl:   # kinh truot
      pass
    if 65<=t<71:excl(a,62,18)
    if t<66:zz(a,t,61,35,34)
    return a
  return f
AGE=(("Bé",(b_idle,b_walk,b_eat,b_pet,b_sleep)),("Nhí",(k_idle,k_walk,k_eat,k_pet,k_sleep)),("Già",(o_idle,o_walk,o_eat,o_pet,o_sleep)))
LB=dict(
 mon=(["Chờ: gầm rồi giật mình","Đi: hùng hổ, vấp lăn quay","Ăn: bú sữa, ợ một cái","Vuốt ve: gồng rồi tan chảy","Ngủ: ngáy trong chăn"],["Chờ: dọa người rồi ngượng","Đi: ngã, giả vờ không sao","Ăn: burger to hơn mặt","Vuốt ve: khoanh tay chịu","Ngủ: cố thức, gục luôn"],["Chờ: chỉnh kính, soi bạn","Đi: chống gậy, dừng thở","Ăn: uống trà, mờ kính","Vuốt ve: vỗ lại tay bạn","Ngủ: \"có ngủ đâu!\""]),
 rad=(["Chờ: bướm đậu lên lá","Đi: nhảy rồi lăn tròn","Ăn: bú no, lá bung ra","Vuốt ve: lá dựng lên","Ngủ: lá cụp xuống"],["Chờ: hát và nhún nhảy","Đi: ngã rồi vẫn vui","Ăn: hút nước ép","Vuốt ve: với lấy tay bạn","Ngủ: dụi mắt, gục luôn"],["Chờ: vuốt ria mép","Đi: chống gậy, lau trán","Ăn: thổi trà cho nguội","Vuốt ve: rưng rưng","Ngủ: ngáy phập phù"]),
 sea=(["Chờ: thổi bong bóng","Đi: trườn bằng bụng","Ăn: bú xong ợ bong bóng","Vuốt ve: quẫy đuôi","Ngủ: bong bóng mũi"],["Chờ: tập khoe cơ","Đi: lạch bạch, bắn nước","Ăn: cơm nắm rồi khoe cơ","Vuốt ve: với lấy tay bạn","Ngủ: bong bóng mũi"],["Chờ: vuốt chòm râu","Đi: nghỉ, vẫn khoe cơ","Ăn: nhâm nhi trà","Vuốt ve: rưng rưng","Ngủ: bong bóng mũi"]),
 dog=(["Chờ: nhảy cẫng","Đi: nhảy tưng tưng","Ăn: bú xong nhảy tiếp","Vuốt ve: vẫy tai","Ngủ: mơ, giật giật"],["Chờ: đuổi cái đuôi, choáng","Đi: chạy loạn qua lại","Ăn: gặm đùi thịt, vẫy đuôi","Vuốt ve: chồm lên đòi thêm","Ngủ: chạy trong mơ"],["Chờ: nghe ngóng, vẫy đuôi","Đi: chống gậy, thở rồi cười","Ăn: uống trà, vẫy đuôi","Vuốt ve: rưng rưng","Ngủ: giật mình, vẫy đuôi"]),
 cat=(["Chờ: gật gù rồi giật mình","Đi: vài bước là nằm","Ăn: bú xong ngủ luôn","Vuốt ve: bẹp ra","Ngủ: kệ mọi thứ"],["Chờ: liếm chân, liếc bạn","Đi: rón rén, vồ hụt bướm","Ăn: cá, xong liếm chân","Vuốt ve: đi thì níu lại","Ngủ: cố thức, gục luôn"],["Chờ: liếc xét nét, ngáp","Đi: dừng nghỉ, không nhận","Ăn: nhấp trà, ra vẻ sành","Vuốt ve: miễn cưỡng rồi thích","Ngủ: \"có ngủ đâu!\""]),
 ga=(["Chờ: cáu, kêu chiếp chiếp","Đi: hấp tấp, mặt cau","Ăn: hết sữa là đòi thêm","Vuốt ve: cãi rồi chịu","Ngủ: xù tròn"],["Chờ: khoanh cánh, giậm chân","Đi: ngã rồi mắng cái đất","Ăn: dưa hấu, vẫn chê","Vuốt ve: quạt cánh rồi xuôi","Ngủ: xù tròn"],["Chờ: gõ gậy mắng mỏ","Đi: chống gậy, vẫn cau có","Ăn: uống trà rồi càm ràm","Vuốt ve: cãi rồi vỗ lại","Ngủ: \"có ngủ đâu!\""]))
