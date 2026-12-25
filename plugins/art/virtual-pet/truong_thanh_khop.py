"""Khung khop cho moc truong thanh (6 loai), theo hinh mau cua Nhat. Tung bo phan ve rieng, chi mot vien toi quanh ca dang."""
import sys
from be_nhi_gia_canh import *
PA=dict(
 mon=P(ol='#271f42',inn='#3a4a58',b='#74b260',l='#9ccf80',s='#4f8a5c',bel='#8a60a6',bels='#674d8f',eye='#4a2f78',fur='#7a56a0',furl='#a57cbc',furs='#4f3c78',horn='#9a74b4',horns='#5e4688'),
 rad=P(ol='#6b3a2c',inn='#c47a5a',b='#fecd89',l='#fff0b8',s='#ee9c6c',bel='#fecd89',bels='#ee9c6c',eye='#4a2a22',leaf='#76ad62',leafl='#c9dc86',leafs='#41684c'),
 sea=P(ol='#183e5a',inn='#3d7e9a',b='#5bbbcb',l='#a2e2ea',s='#3f8fae',bel='#e9f8f7',bels='#bcd9e2',eye='#14344e'),
 dog=P(ol='#4b2420',inn='#a85c3c',b='#f6b965',l='#ffdb9a',s='#cf8450',bel='#fff0d2',bels='#edcba0',eye='#2e1a1c',nose='#2e1a1c',mk='#f0ab5c',ear='#b4663f'),
 cat=P(ol='#5a2c1c',inn='#b8693a',b='#fdb75c',l='#ffd998',s='#e18a48',bel='#fff2d4',bels='#f0cfa2',eye='#4a2016',nose='#b0685a',mk='#dc7038',ear='#fbe0c0'),
 ga=P(ol='#47201a',inn='#93482c',b='#dc7f3c',l='#f0a25c',s='#ad5532',bel='#f9c65f',bels='#dc9a48',eye='#33120e',beak='#fbcd65',beaks='#c97f34',leg='#eba046',legs='#96502e',comb='#c93c42',combs='#8a2230'))
GA_=dict(mon=(9.6,8.2,7.,19.2,10.2,7.9,9.4,12.8),rad=(10.2,10.2,7.8,18.4,10.4,8.4,9.6,11.8),sea=(10.6,9.8,8.,18.8,10.2,8.8,9.2,12.),dog=(8.6,8.8,7.2,19.4,10.8,8.,6.8,11.6),cat=(8.6,8.8,7.2,19.4,10.8,7.8,6.8,11.8),ga=(11.2,10.8,8.4,19.4,8.8,8.2,9.6,12.8))
AB=dict(mon=dict(lh=(-13.,-5.),rh=(13.,-5.)),rad=dict(lh=(-13.4,-7.),rh=(13.4,-7.)),sea=dict(lh=(-13.4,-7.4),rh=(13.4,-7.4)),dog=dict(lh=(-5.4,-2.4),rh=(5.4,-2.4)),cat=dict(lh=(-5.2,-2.4),rh=(5.2,-2.4)),ga=dict(lh=(-13.,-8.),rh=(13.,-8.)))
AU=dict(mon=dict(lh=(-14.,-22.),rh=(14.,-22.)),rad=dict(lh=(-15.,-20.),rh=(15.,-20.)),sea=dict(lh=(-15.,-20.),rh=(15.,-20.)),dog=dict(lh=(-14.,-16.),rh=(14.,-16.)),cat=dict(lh=(-14.,-16.),rh=(14.,-16.)),ga=dict(lh=(-19.,-18.),rh=(19.,-18.)))
FX={**F0,'cane':None,'flower':0.,'back':0,'gleam':0}
def posea(ks,t,k):
  cur={**FX,**AB[k]};st=[]
  for a,d in ks:cur={**cur,**d};st.append((a,cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=(t-a)/(b-a);u=u*u*(3-2*u);return {n:(p[n] if n in DISC+('back','gleam') or p[n] is None or q[n] is None else tween(p[n],q[n],u)) for n in q}
  return dict(st[-1][1])
def figa(bg,k,p,t):
  c=L(PA[k]);q=c.q;hy,hrx,hry,ky,krx,kry,shx,AL=GA_[k];X=p['x'];Y=GY+p['y'];sq=p['sq'];T=p['turn'];b=math.sin(t/6.4)*.5;pf=p['puff'];sep=k in('dog','cat','mon');bk=p['back']
  hip=(X+p['lean']*.25,Y-hy+sq*hy*.26);hc=(X+p['lean']+p['hd'][0],Y-ky+sq*ky*.27+p['hd'][1]-b*.7);th=p['tilt']+p['lean']*.035;hrx+=sq*1.2;hry-=sq*1.1
  ro=lambda x,y:(hc[0]+x*math.cos(th)-y*math.sin(th),hc[1]+x*math.sin(th)+y*math.cos(th))
  hands=[(X+p['lh'][0],Y+p['lh'][1]),(X+p['rh'][0],Y+p['rh'][1])];sh=[(hip[0]+s*(shx+sq*.8)+T*.7,hip[1]-(3.2 if k!='mon' else 3.6)) for s in(-1,1)];far=None if abs(T)<.5 or bk else (1 if T>0 else 0);w=p['tail'];out=1 if T<=.3 else -1
  def arm(i,dk=False):
    s=-1 if i==0 else 1;a,h=sh[i],hands[i];dx,dy=h[0]-a[0],h[1]-a[1];d=math.hypot(dx,dy)
    if d>AL:h=(a[0]+dx*AL/d,a[1]+dy*AL/d);d=AL
    e_=max(0,AL*.8-d)*.5+.4;e=((a[0]+h[0])/2+s*e_,(a[1]+h[1])/2+e_*.3);r0,r1=dict(mon=(2.7,2.9),rad=(2.5,2.2),sea=(2.9,1.6),ga=(3.5,1.8)).get(k,(2.5,2.2));skip=(XX-a[0])**2+(YY-a[1])**2<=(r0+1.2)**2
    m=rbez(a,e,h,lambda u:r0+(r1-r0)*u+(.5*math.sin(u*3.1) if k in('ga','sea') else 0));c.g(m,'s' if dk else 'b',None if dk else ell(a[0]*.5+h[0]*.5-.7,a[1]*.5+h[1]*.5-1,1.1,1.4),'inn' if dk else 's','inn',skip)
    if k=='mon':   # long tim o vai va co tay
      c.fill(m&((XX-a[0])**2+(YY-a[1])**2<=3.4**2),q['furs' if dk else 'fur']);v=((XX-(e[0]*.45+h[0]*.55))**2+(YY-(e[1]*.45+h[1]*.55))**2<=2.6**2)&m&((XX-h[0])**2+(YY-h[1])**2>2.5**2);c.fill(v,q['furs' if dk else 'fur']);c.fill(v&(XX<h[0]-1),q['fur' if dk else 'furl'])
    if k in('dog','cat') and not dk:c.fill(m&((XX-h[0])**2+(YY-h[1])**2<=(r1+.2)**2),q['bel'])
    if k=='ga' and not dk:   # long canh
      for u in(.55,.8):x_,y_=a[0]+(h[0]-a[0])*u,a[1]+(h[1]-a[1])*u;c.px(x_,y_+1,q['s'],True);c.px(x_+s,y_+1,q['s'],True)
      c.fill(m&((XX-a[0])**2+(YY-a[1])**2<=2.4**2),q['bel'])
    if k=='cat' and not dk:c.fill(m&(np.abs((XX-a[0])*(h[0]-a[0])/max(d,.1)+(YY-a[1])*(h[1]-a[1])/max(d,.1)-d*.5)<=.6)&~skip,q['mk'])
  # ---- duoi
  if k=='sea':a=(hip[0]+out*(hrx-3),hip[1]+3.4);z=(a[0]+out*9,a[1]-3.4+w);c.g(rbez(a,(a[0]+out*6,a[1]+2),z,lambda u:2.9-1.5*u));c.g(poly([(z[0]-out*1.6,z[1]+1.4),(z[0]+out*3.6,z[1]-6.6),(z[0]+out*3.6,z[1]-1),(z[0]+out*3.4,z[1]+5.6),(z[0]+out*.4,z[1]+2.4)]),'b',None,'s','inn')
  if k in('dog','cat'):
    a=(hip[0]+out*(hrx-2),hip[1]+3)
    if k=='cat':tp=(a[0]+out*8+w*1.6,a[1]-9.5);m=rbez(a,(a[0]+out*8.6,a[1]+1.6),tp,lambda u:1.9-.2*u)
    else:tp=(a[0]+out*6.4+w*2,a[1]-8.6+abs(w)*.7);m=rbez(a,(a[0]+out*7,a[1]),tp,lambda u:1.9+.7*math.sin(u*3))
    c.g(m);c.fill(m&((XX-tp[0])**2+(YY-tp[1])**2<=3.2**2),q['bel'])
    if k=='cat':c.fill(m&(np.abs(YY-tp[1]-5.6)<=.8),q['mk'])
  if k=='ga':
    for i,(dx,dy) in enumerate(((5.4,-8.4),(8.6,-5.4),(9,-1.2))):a=(hip[0]+out*(hrx-2.4),hip[1]-.6);m=rbez(a,(a[0]+out*dx*.5,a[1]+dy*.9),(a[0]+out*dx,a[1]+dy-w),lambda u:1.5+.9*math.sin(u*2.6));c.g(m,('s','b','s')[i],None,'combs' if i==1 else 'inn','inn')
  # ---- chan
  for i in(0,1):
    s=-1 if i==0 else 1;f=p['lf'] if i==0 else p['rf'];lx=(4.9 if k!='rad' else 5.4)+sq*1.2;fx,fy=X+s*lx+f[0],Y+f[1];r=3.;dk=i==far
    if k=='ga':m=cap((hip[0]+s*lx*.8,hip[1]+hry-2),(fx,fy-1.4),1.3)|((np.abs(XX-fx-T*.8)<=3)&(YY>fy-2.2)&(YY<=fy-.1));c.g(m,'legs' if dk else 'leg',None,'legs','legs');[c.px(fx+T*.8+j,fy-1,q['legs'],True) for j in(-1,1)]
    elif k=='rad':m=cap((hip[0]+s*lx*.8,hip[1]+2.6),(fx+s*.4,fy-1.6),r+1,1.9)&(YY<=fy);c.g(m,'s',None,'s','inn')
    else:
      m=(cap((hip[0]+s*lx*.8,hip[1]+2.4),(fx,fy-r*.8),r,r)|((np.abs(XX-fx-T*.7)<=r+.4)&(YY>fy-r)))&(YY<=fy);c.g(m,'s' if dk else 'b',None,'s','inn')
      if k=='mon':c.fill(m&(YY>fy-2.2),q['fur' if not dk else 'furs']);[c.px(fx+T*.7+j,fy-1,(236,230,240),True) for j in(-2,0,2)]
      elif not dk:c.fill(m&(YY>fy-2.2),q['bel' if k!='sea' else 'l'])
  if far is not None and not p['front']:arm(far,True)
  body=ell(hip[0],hip[1],hrx+pf*.5,hry,0,2.4 if k!='ga' else 2.2);head_=ell(hc[0],hc[1],krx+pf*.7,kry,th,2.5)
  # ---- do tren dau
  def tops():
    e=p['ear'];tp=p['top']
    if k=='mon':
      for s in(-1,1):   # bom long hai ben + sung
        kf=1-.2*T*s
        for x,y,l in((9.4,-3,4),(9.8,.8,4.6),(8.6,4.4,4.2)):c.g(poly([ro(s*(x-3)*kf,y-2),ro(s*(x+l+e)*kf,y-1.4+tp*.4),ro(s*(x-2)*kf,y+3)]),'fur',None,'furs','furs')
        m=bez(ro(s*7*kf,-5.),ro(s*13.4*kf,-6.),ro(s*11.4*kf,-13.6+e*2),2.9,.8);c.g(m,'horn',None,'horns','furs');c.fill(bez(ro(s*10.4*kf-.6,-7),ro(s*12.4*kf-.6,-8),ro(s*11.2*kf-.4,-13+e*2),.8,.4)&m,(238,230,242))
    elif k=='rad':
      for s,dx,dy in((-1,-10.5,-9.4),(1,10.5,-9.4),(0,0,-14.4)):
        r0=ro(T,-7);z1=ro(dx+T-tp*(1. if s else 1.4),dy+(e*4 if s else 0));md=ro(dx*.55+T-tp*.5,(-13.8+e if s else -11));m=rbez(r0,md,z1,lambda u:1.+(2.7 if s else 2.2)*math.sin(min(1,u*1.05)*3)**.8 if u<.98 else .8);c.g(m,'leaf',None,'leafs','leafs');c.fill(m&ell((r0[0]+z1[0])/2+s*1.4-.4,(md[1]+z1[1])/2-.2,2.4 if s else 1.1,.9,0,2),q['leafl'])
      if p['flower']>.2:
        fx,fy=ro(T-tp*1.4,-15.4);r=p['flower']
        for j in range(5):an=j*1.257-1.57;c.g(ell(fx+2.5*r*math.cos(an),fy+2.5*r*math.sin(an),1.7*r,1.7*r,0,2),(250,170,195),None,None,None)
        [c.px(fx+i,fy+j,(255,220,90)) for i in(0,1) for j in(0,1)]
    elif k=='sea':c.g(poly([ro(-4.4+T,-6),ro(-1.6+T-tp*.4,-10.6),ro(3.4+T-tp,-15),ro(3.6+T-tp*.4,-10),ro(4+T,-6)]),'b',None,'s','inn')
    elif k=='ga':
      for x,h,r in((3.6,9.8,2.3),(.4,12.4,2.4),(-2.4,10.2,1.9)):c.g(cap(ro(x+T,-6.4),ro(x+1+T-tp*(.8 if h>12 else .5),-h),r+.3,r-.5),'comb' if x<3 else 'combs',None,'combs','combs')
    elif k=='cat':
      for s in(-1,1):kf=1-.18*T*s;tip=ro(s*(10+2.4*max(0,e))*kf,-12.6+4.6*max(0,e));c.g(poly([ro(s*10.2*kf,-1.6),ro(s*2.8,-6.6),tip]),'b',None,'s','inn');c.fill(poly([ro(s*8.8*kf,-4.8),ro(s*5.6,-6.4),(tip[0]-s*.7,tip[1]+3)])&c.occ,q['ear'])
  if sep:
    c.g(body,l=ell(hip[0]-hrx*.6,hip[1]-1,1.2,2.6))
    if not bk:c.fill(ell(hip[0]+T*1.6,hip[1]+.6,hrx*.64+pf*.5,hry*.66,0,2.4)&body,q['bel']);c.fill(ell(hip[0]+T*1.6,hip[1]+.6,hrx*.64,hry*.66,0,2.4)&body&(YY>hip[1]+3.2),q['bels'])
    if k=='cat':[c.px(hip[0]+s*(hrx-1.4-i),hip[1]-1+j,q['mk'],True) for s in(-1,1) for j in(0,3) for i in(0,1)]
    if not p['front']:
      for i in(0,1):
        if i!=far and hands[i][1]>hc[1]+2:arm(i)
    neck=ell(hc[0],hc[1]+1.4,krx-.6,kry,th,2.4)&c.occ;lt=(c.a[neck]==np.array(q['bel'])).all(1);c.a[neck]=np.where(lt[:,None],q['bels'],q['s' if k!='mon' else 'furs'])
    if k=='dog':m=ell(hc[0]*.5+hip[0]*.5,hip[1]-3.4+sq*2,8.4,2.7,0,2.4)&c.occ;c.fill(m,(196,78,54));c.fill(m&(YY>hip[1]-2.+sq*2),(140,46,38))
    tops();c.g(head_,l=ell(*ro(-krx*.34+T,-kry*.6),krx*.42,1.5,th,2))
    if k=='mon' and not bk:   # toc mai chu V
      o=T*2;hl=p['top'];m=poly([ro(-5.6+o,-7),ro(-4+o-hl*.5,-10.4),ro(-2+o,-9),ro(.4+o-hl,-13.6),ro(2+o,-9.4),ro(4.6+o-hl*.5,-10.8),ro(5.8+o,-7)]);c.g(m,'fur',None,'furs','furs');v=poly([ro(-5+o,-7.8),ro(5.4+o,-7.8),ro(.6+o,-2.8)]);c.fill(v&c.occ,q['fur']);c.fill(ell(*ro(-1.4+o,-8.2),1.2,1.8,0,2)&c.occ,q['furl'])
  else:
    mid=((hip[0]+hc[0])/2,(hip[1]+hc[1])/2);tops();m=body|head_|bez(hip,mid,hc,min(hrx,hry)*.9,krx*.86)|poly([(hip[0]-hrx+.6,hip[1]),ro(-krx+.4,0),ro(krx-.4,0),(hip[0]+hrx-.6,hip[1])]);c.g(m);c.fill(ell(*ro(-krx*.36+T,-kry*.56),krx*.4,1.8,th,2)&m,q['l'])
    low=m&~ell(hip[0]-.4,hip[1]-2.4,hrx-.2,hry+.8,0,2.4)&(YY>hip[1]);c.fill(low,q['s'])
    if k=='rad':[c.px(hip[0]+dx+i,hip[1]+dy,q['s'],True) for dx,dy,n in((-7,3.4,2),(5.6,1.6,2),(1,5.4,3)) for i in range(n)]
    if k=='sea':
      if not bk:c.fill(ell(hc[0]*.4+hip[0]*.6+T*2,(hc[1]+hip[1])/2+3.4,9.2-abs(T),8.2,th*.5,2.1)&m&(YY>hc[1]+.6),q['bel'])
      m2=m&(YY>hip[1]+hry*.36);c.fill(m2,(222,108,156));c.fill(m2&(XX>hip[0]+hrx*.5),(178,74,120));c.fill(m2&(YY<=hip[1]+hry*.36+1),(250,176,206))
    if k=='ga':
      if not bk:
        rr=np.hypot((XX-hip[0]-T*2)/(9.6+pf*.5),(YY-hip[1]+3.4)/(7.6));c.fill(m&(rr<=1.02)&(YY>hip[1]-2.4+np.abs(XX-hip[0]-T*2)*-.34),q['bel']);c.fill(m&(rr<=1.02)&(rr>.84)&(YY>hip[1]),q['bels'])
  if not bk:facea(c,k,p,ro,T,t)
  else:
    if k=='sea':c.fill(cap(ro(0,-3),ro(0,3),1.),q['s'])
  if k=='dog':   # tai cup ra ngoai
    e=p['ear']
    for s in(-1,1):kf=1-.22*T*s;m=poly([ro(s*5.4+T,-8.4),ro(s*9.6*kf+T,-10.4-e*1.6),ro(s*(14.2+e*.6)*kf+T,-6-e*4),ro(s*(14.4+e)*kf+T,-.8-e*6),ro(s*10.4*kf+T,-.6-e*3.4)]);c.g(m,'mk',None,'ear','inn')
  hs=[i for i in(0,1) if p['front'] or i!=far]
  if sep and not p['front']:hs=[i for i in hs if hands[i][1]<=hc[1]+2]
  if p['prop']:p['prop'](c,(hands[0][0]+hands[1][0])/2,(hands[0][1]+hands[1][1])/2,p,hands)
  for i in hs:arm(i)
  return c.done(bg,1)
def facea(c,k,p,ro,T,t):
  q=c.q;K_=q['eye'];o=T*3;sp=dict(mon=5.,rad=5.2,sea=5.4,dog=4.9,cat=5.1,ga=4.8)[k];ey0=dict(mon=-.6,rad=.6,sea=-2.,dog=-1.,cat=-.4,ga=-.6)[k];kr=GA_[k][4];kry=GA_[k][5]
  if k=='cat':
    for x,n in((-4,2),(-3,2),(0,4),(1,3),(4,2),(3,2)):[c.px(*ro(x+o*.6,-kry+.8+j),q['mk'],True) for j in range(n)]
    for s in(-1,1):[c.px(*ro(s*(kr-1-i),2+j*2.2),q['mk'],True) for j in(0,1) for i in(0,1)]
  if k in('dog','cat'):
    m=(ell(*ro(o*1.1,4.),(7.8 if k=='dog' else 7.),(4. if k=='dog' else 3.3),0,2.2)|(ell(*ro(o*1.1,1.6),2.6,2.4,0,2)))&ell(*ro(0,0),kr-.8,kry-.6,p['tilt'],2.5);c.fill(m,q['bel'])
    if k=='dog':[c.px(*ro(s*4.6+o*.9+i,-4.6+j-p['brow']*-.0-(1 if p['open']>1.05 else 0)),q['bel'],True) for s in(-1,1) for i in(-1,0,1) for j in(0,1)]
  for s in(-1,1):
    ff=abs(T)>.5 and s*T>0;w_=(3 if ff else 4) if k=='mon' else (2 if ff else 3);st=p['eye'];op=p['open'];h_=4
    ex,ey=ro(s*sp+o,ey0);ex=math.floor(ex-(w_-1)/2+p['pu'][0]*(.9 if k!='mon' else .2)+.5);ey=int(round(ey-1.5+p['pu'][1]*(.8 if k!='mon' else .2)));px=lambda x,y,col:c.px(x,y,col,True)
    if st=='w':st='h' if s>0 else 'n'
    if st=='h':[px(ex+i,ey+(1 if 0<=i<w_ else 2),K_ if k!='mon' else q['ol']) for i in range(-1,w_+1)]
    elif st=='c' or op<.2:[px(ex+i,ey+(3 if 0<=i<w_ else 2),K_ if k!='mon' else q['ol']) for i in range(-1,w_+1)]
    elif st=='x':[(px(ex+i,ey+i,q['ol']),px(ex+i,ey+2-i,q['ol'])) for i in range(3)]
    else:
      cut=int(round((1-min(op,1))*4));big=int(op>1.05)
      if k=='mon':
        for j in range(cut-big,h_):
          for i in range(w_):
            if not(j==h_-1 and i in(0,w_-1)):px(ex+i,ey+j,EYEW)
        px0=ex+(w_-2)/2+p['pu'][0]-s*(.6 if abs(p['pu'][0])<.3 else 0);py0=max(ey+cut,ey+1+p['pu'][1])
        [px(round(px0)+i,round(py0)+j,q['eye']) for i in(0,1) for j in((0,1) if cut>1 else (0,1,2)) if ex<=round(px0)+i<ex+w_ and round(py0)+j<ey+h_]
        br=p['brow']+.0
        for i in range(-1,w_+1):
          u=(i-(w_-1)/2)*-s;y=round(ey+cut-1-big+u*(.55*br));px(ex+i,y,q['ol']);[px(ex+i,yy,q['b']) for yy in range(ey-big,y)] if br>.3 else 0
          if u>0:px(ex+i,y-1,q['ol'])
      else:
        for j in range(cut-big,h_):
          for i in range(w_):px(ex+i,ey+j,K_)
        if cut<3:px(ex+(0 if p['pu'][0]<=.3 else w_-1),ey+max(cut,0)-big,WHT if k not in('rad','ga') else (255,240,170))
        if big:px(ex+w_-1,ey+2,(235,235,245))
        if k in('ga','sea') and cut<2:px(ex-1 if s<0 else ex+w_,ey+2,(235,240,245) if k=='sea' else q['l'])
        if p['brow']>.3:
          for i in range(-1,w_+1):
            y=round(ey+cut-1+(i-(w_-1)/2)*-s*.7*p['brow']);px(ex+i,y,K_);[px(ex+i,yy,q['b']) for yy in range(ey-1,y)]
    if p['brow']<-.2 and st in 'n':[px(ex+i,round(ey-2.4+(i-1)*-s*p['brow']),q['inn']) for i in range(3)]
  if p['blush'] or k=='rad':[c.px(*ro(s*(sp+2.6)+o*.6+i-.5,ey0+4),(242,136,120),True) for s in(-1,1) for i in(0,1)]
  m=p['mouth'];nx,ny=ro(o*1.2,dict(mon=4.6,rad=5.4,sea=4.6,dog=1.8,cat=2.,ga=2.6)[k]);nx,ny=int(round(nx)),int(round(ny));px=lambda x,y,col:c.px(nx+x,ny+y,col,True);MC=K_ if k!='mon' else q['ol']
  if k=='ga':   # mo + yem do
    op=dict(open=2,yell=3,yawn=3,O=1,chew=1).get(m,0);dd=1 if T>.3 else -1 if T<-.3 else 0
    for i in(-2,-1,1,2):[px(i+round(p['top']*.4),2+op+j,q['comb'] if j<3 and i!=2 else q['combs']) for j in range(4)]
    px(0,2+op,q['combs'])
    if op:
      for j in range(op+1):[px(i+dd,j,RED if j<op else q['beaks']) for i in(-1,0,1)]
    for j,hw in enumerate((1,2) if op else (1,2,1)):[px(i+(dd if j else 0),-2+j,q['beak'] if i<hw and j<2 else q['beaks']) for i in range(-hw,hw+1)]
    return
  if k in('dog','cat'):
    nw=1
    for i in ((-1,0,1) if k=='dog' else (-1,0)):px(i,0,q['nose']);(px(i,-1,q['nose']) if k=='dog' else 0)
    if k=='dog':px(0,1,q['nose'])
    ny+=2 if k=='cat' else 3
  LM={'flat':((-2,0),(-1,0),(0,0),(1,0),(2,0)),'smile':((-3,-1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,-1)),'frown':((-3,1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,1)),'smirk':((-2,0),(-1,0),(0,0),(1,0),(2,-1),(3,-2)),'wavy':((-3,0),(-2,1),(-1,0),(0,1),(1,0),(2,1),(3,0)),'chew':((-1,0),(0,1),(1,0)),'chew0':((-2,0),(-1,0),(0,0),(1,0))}
  if k=='cat':LM['flat']=((-2,0),(-1,0),(0,0),(1,0));LM['smile']=((-3,0),(-2,1),(-1,1),(0,0),(1,1),(2,1),(3,0))
  if m in LM:
    [px(x,y,MC) for x,y in LM[m]]
    if k=='mon' and m in('flat','smirk','frown'):px(2,1,WHT);px(-2,1,WHT) if m!='smirk' else 0
  elif m=='grin':   # cuoi khoe rang
    w_=6 if k=='mon' else 6;[px(x,-2 if abs(x)==w_ else -1,MC) for x in range(-w_,w_+1)]
    for x in range(-w_+1,w_):
      px(x,0,WHT);px(x,1,(WHT if x%2 else (196,204,220)));
      if abs(x)<w_-1:px(x,2,MC)
    px(-w_+1,1,MC);px(w_-1,1,MC)
    if k=='mon':px(4,-1,WHT);px(4,-2,WHT)
  else:
    r={'open':(4.2,2.5) if k=='sea' else (3.,2.1),'yell':(4.8,3.) if k in('mon','sea') else (3.2,2.6),'O':(1.4,1.6),'yawn':(3.,3.)}[m];cy=ny+(.8 if k in('dog','cat') else .4);mm=ell(nx,cy,*r,0,2.3 if m=='yell' else 2)&c.occ&(YY>=ny-(1.4 if k not in('dog','cat') else .4));c.fill(c.nb(mm)&c.occ,MC) if k=='sea' and m!='O' else 0;c.fill(mm,RED)
    if m!='O':
      c.fill(mm&(YY>cy+.5),TNG)
      if k in('mon','sea') :
        tp_=mm&~np.roll(mm,1,0);c.fill(tp_&((XX.astype(int)%2==0)|(k=='sea')),WHT)
def spra(k,p,t):
  v=[figa(np.full((H,W,3),u,'uint8'),k,p,t) for u in(0,255)];return v[0],(v[0]==v[1]).all(2)
def ad(a,k,p,t):im,m=spra(k,p,t);put(a,im,m);return a
