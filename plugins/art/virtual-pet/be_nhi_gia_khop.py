"""Cu dong hang ngay cua 3 moc: be, nhi, gia (6 loai). Be dung ham baby() trong vong_doi_canh.py; nhi va gia dung khung fig() o day."""
import sys
from vong_doi_canh import *
PK=dict(
 mon=P(ol='#291b4f',inn='#54457a',b='#b29def',l='#d0c2fb',s='#7e6ab5',bel='#b29def',bels='#957fd2',eye='#22123f',horn='#b29def',horns='#7e6ab5'),
 rad=P(ol='#4d3a33',inn='#aa8a72',b='#fdebc4',l='#fffaea',s='#dab291',bel='#fdebc4',bels='#dab291',eye='#2c1c20',leaf='#7fb860',leafl='#a9d580',leafs='#3f6f42'),
 sea=P(ol='#174560',inn='#2d7489',b='#77ddd9',l='#b4f6ee',s='#3d9fb2',bel='#c0fcee',bels='#86d8d4',eye='#0f3354'),
 dog=P(ol='#381818',inn='#734738',b='#e5a76e',l='#f8c89a',s='#b67e59',bel='#fbd9ae',bels='#dfa36c',eye='#2c1214',nose='#2c1214',mk='#a96c48',ear='#7a4535'),
 cat=P(ol='#432e39',inn='#786a6e',b='#d7c6b1',l='#ece0cd',s='#a99a93',bel='#f8ead2',bels='#d5c3b0',eye='#35222c',nose='#a8655f',mk='#978584',ear='#d29b95'),
 ga=P(ol='#6b3a22',inn='#b9824b',b='#fee463',l='#fff3a0',s='#eea54a',bel='#fee463',bels='#eea54a',eye='#451818',beak='#e58d36',beaks='#ad5426',leg='#e58d36',legs='#a8592b',comb='#c8452f',combs='#89322a'))
PG=dict(
 mon=P(ol='#27232f',inn='#4a5a52',b='#95b882',l='#b4d09f',s='#6d8c68',bel='#95b882',bels='#789477',eye='#27232f',horn='#dfe3cc',horns='#97a08c',brow='#e6ead6',brows='#a9b39b'),
 rad=P(ol='#502c22',inn='#a97157',b='#e7b57a',l='#f6d09a',s='#c48660',bel='#e7b57a',bels='#c48660',eye='#3a1d18',leaf='#898262',leafl='#aba47c',leafs='#55503a',brow='#f5ead2',brows='#cbb89a'),
 sea=P(ol='#2a3c41',inn='#5c7a80',b='#a1c0c0',l='#ccdadd',s='#769095',bel='#a1c0c0',bels='#7a9ea2',eye='#10181c',brow='#eaf6f6',brows='#b4cbd0'),
 dog=P(ol='#392723',inn='#7a5347',b='#dfab76',l='#f0c896',s='#b98360',bel='#eadfc5',bels='#c9b497',eye='#2e1a18',nose='#2e1a18',mk='#dfab76',ear='#b57a56',brow='#f3ead4',brows='#cdb797'),
 cat=P(ol='#452624',inn='#876453',b='#ca9871',l='#dfb48e',s='#99715d',bel='#f5e0c7',bels='#d3b195',eye='#38201f',nose='#8d5148',mk='#80594a',ear='#e0b08c',brow='#fbeedd',brows='#d3b195'),
 ga=P(ol='#402624',inn='#825e55',b='#c0977a',l='#d8b496',s='#94695a',bel='#c79c7f',bels='#9f7e6e',eye='#301a18',beak='#c98a55',beaks='#7f4c34',leg='#c79c7f',legs='#7c5648',comb='#a9695c',combs='#6e3a38',brow='#eee0cc',brows='#c4ad97'))
F0=dict(x=46.,y=0.,sq=0.,lean=0.,hd=(0.,0.),tilt=0.,turn=0.,eye='n',open=1.,pu=(0.,0.),brow=0.,mouth='flat',lh=(-9.,-5.),rh=(9.,-5.),lf=(0.,0.),rf=(0.,0.),ear=0.,top=0.,tail=0.,blush=0,puff=0.,front=0,cane=(13.6,-11.5,14.,0.),prop=None,bite=0.,lie=0.)
DISC=('eye','mouth','blush','front','prop')
def posef(keys_,t,base):
  cur={**F0,**base};st=[]
  for k in keys_:cur={**cur,**k[1]};st.append((k[0],cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=(t-a)/(b-a);u=u*u*(3-2*u);return {k:(p[k] if k in DISC or p[k] is None or q[k] is None else tween(p[k],q[k],u)) for k in q}
  return dict(st[-1][1])
#      than cy rx ry | dau cy rx ry | vai x,y | ban kinh tay, dai | chan x
G={(k,o):v for o,d in((0,dict(mon=(7.2,8.4,5.6,12.2,7.9,6.6,7.,8.2),rad=(8.,7.4,5.8,12.4,7.4,6.6,6.4,8.6),sea=(6.8,7.2,5.2,13.,8.2,6.4,6.,8.),dog=(5.4,5.8,4.6,13.6,8.2,6.2,4.6,6.8),cat=(5.6,5.8,4.8,13.8,8.2,6.,4.6,7.),ga=(7.4,8.8,5.6,12.6,7.6,6.8,7.4,9.))),
 (1,dict(mon=(10.4,10.8,8.2,17.6,10.6,8.4,9.6,12.6),rad=(11.,10.2,8.4,17.4,9.8,8.2,9.,12.8),sea=(10.,10.4,8.,18.,9.8,8.4,9.,12.6),dog=(8.8,9.4,7.2,19.,10.2,8.,8.,11.6),cat=(8.8,9.6,7.2,19.4,10.4,7.6,8.2,11.8),ga=(10.4,11.4,8.2,18.,9.4,8.8,9.8,12.6)))) for k,v in d.items()}
def food(c,k,x,y,bite,big=1.):
  """mon an rieng tung loai, bite 0..3 mieng can o canh tren"""
  cut=np.zeros((H,W),bool)
  for i in range(int(bite)):cut|=ell(x+(-1.8,2.4,.2)[i],y-2.9+(.3,1.4,2.6)[i],2.3,2.3,0,2)
  def g(m,col,d=None):
    m=m&~cut;c.g(m,col,None,d,'inn');return m
  if k=='mon':
    m=g(ell(x,y,5,3.4,0,3.2),(232,160,74),(196,122,50));c.fill(m&(YY<y-1.6),(252,196,112));c.fill(m&(np.round(YY)==round(y)),(120,190,80));c.fill(m&(np.round(YY)==round(y)+1),(130,62,40))
  elif k=='rad':   # nuoc ep: hop giay co ong hut
    m=(np.abs(XX-x)<=2.9)&(np.abs(YY-y)<=3.8);c.g(m,(120,196,240),None,(70,140,200),'inn');c.fill(m&(np.abs(YY-y)<=1.2),WHT);c.fill(m&(np.abs(YY-y)<=.6)&(np.abs(XX-x)<=1),(110,180,90))
    for i in range(3):c.px(x+(0 if i<2 else -1),y-5-i,(240,90,110)) if 1 else 0
  elif k=='sea':   # com nam
    m=g(poly([(x,y-4.6),(x+4.8,y+3.2),(x-4.8,y+3.2)]),(250,250,250),(205,214,226));c.fill(m&(YY>y+.6)&(np.abs(XX-x)<=2),(44,60,60))
  elif k=='dog':   # dui thit
    c.g(cap((x+2,y+.4),(x+6,y+1.6),1.),(250,240,220),None,None,'inn');c.g(ell(x+6.4,y+1.8,1.6,1.6,0,2),(250,240,220),None,(208,190,164),'inn');m=g(ell(x-1,y,4.6,3.3,.15,2.1),(176,74,58),(128,46,42));c.fill(m&ell(x-2.4,y-1.2,1.6,.9,0,2),(222,126,96))
  elif k=='cat':
    m=g(ell(x-.8,y,4.4,2.6,0,2)|poly([(x+2.4,y),(x+6,y-2.6),(x+6,y+2.6)]),(110,170,214),(72,120,166));c.px(x-3.4,y-.6,DK)
  else:   # mieng dua hau
    m=g(ell(x,y-2.4,5.8,6,0,2)&(YY>=y-2.6),(232,72,84),None);c.fill(m&~ell(x,y-2.4,4.8,5,0,2),(226,246,206));c.fill(m&~ell(x,y-2.4,5.2,5.4,0,2),(70,150,84))
    for dx,dy in((-2,-1),(1,-1),(-1,1),(2,1)):
      if m[int(y+dy)%H,int(x+dx)%W]:c.px(x+dx,y+dy,DK)
def cup(c,x,y,tip=0.):
  m=(np.abs(XX-x)<=2.7)&(np.abs(YY-y)<=2.6);c.g(m,(236,240,246),None,(178,188,206),'inn');c.fill(m&(YY<y-1.4),(120,170,90) if tip<.8 else (210,218,230));c.fill(m&(np.round(YY)==round(y)+1),(90,140,200))
def fig(bg,k,old,p,t):
  c=L((PG if old else PK)[k]);q=c.q;hy,hrx,hry,ky,krx,kry,shx,AL=G[k,old];X=p['x'];Y=GY+p['y'];sq=p['sq'];T=p['turn'];b=math.sin(t/(8. if old else 5.6))*.5;pf=p['puff']
  sep=k in('dog','cat');sl=old*.7
  hip=(X+p['lean']*.25,Y-hy+sq*hy*.26);hc=(X+p['lean']+p['hd'][0],Y-ky+sq*ky*.27+p['hd'][1]-b*(.8 if old else .6));th=p['tilt']+p['lean']*.035;hrx+=sq*1.2;hry-=sq*1.1;li=p['lie']
  if li:   # nga sap: hong va dau nam ngang, van la cung bo khop
    mx_=lambda a,b_:a+(b_-a)*li;hip=(mx_(hip[0],X-5),mx_(hip[1],Y-hrx+1.6));hc=(mx_(hc[0],X+4.5),mx_(hc[1],Y-krx+.8));th+=1.5*li;hrx,hry=mx_(hrx,hry),mx_(hry,hrx)-.8*li
  ro=lambda x,y:(hc[0]+x*math.cos(th)-y*math.sin(th),hc[1]+x*math.sin(th)+y*math.cos(th))
  hands=[(X+p['lh'][0],Y+p['lh'][1]),(X+p['rh'][0],Y+p['rh'][1])]
  if p['cane'] and old:   # tay phai cam gay
    cx,cy,bx,by=p['cane'];cx+=X;bx+=X;cy+=Y;by+=GY;hands[1]=(cx,cy)
  sh=[(hip[0]+s*(shx+sq*.8)+T*(1.4 if old else 1.)*.6,hip[1]-(3.4 if old else 1.8)) for s in(-1,1)];far=None if abs(T)<.5 else (1 if T>0 else 0)
  if li>.4:sh[0]=(X-.5,Y-7.);hands[0]=(X-4.5+S(t*.8)*.6,Y-1.6)
  def arm(i,dk=False):
    if li>.4 and i==1:return
    s=-1 if i==0 else 1;a,h=sh[i],hands[i];dx,dy=h[0]-a[0],h[1]-a[1];d=math.hypot(dx,dy)
    if d>AL:h=(a[0]+dx*AL/d,a[1]+dy*AL/d);d=AL
    e_=max(0,AL*.8-d)*.5+.3;e=((a[0]+h[0])/2+s*e_,(a[1]+h[1])/2+e_*.3);r0,r1=((2.7,2.3) if old else (1.9,1.6)) if k!='ga' else ((3.,1.7) if old else (2.3,1.2));skip=(XX-a[0])**2+(YY-a[1])**2<=(r0+1.2)**2
    if i==1 and p['cane'] and old:
      m=cap((cx,cy+1),(bx,by-.6),1.05);c.g(m,(122,82,62) if k!='mon' else (92,88,92),None,(76,48,40) if k!='mon' else (54,50,58),'inn');c.g(cap((cx-2.4,cy-.4),(cx+1.8,cy-.4),1.2),(122,82,62) if k!='mon' else (92,88,92),None,None,'inn')
    m=rbez(a,e,h,lambda u:r0+(r1-r0)*u+(.4*math.sin(u*3.1) if k=='ga' else 0));c.g(m,'s' if dk else 'b',None if dk else ell(a[0]*.5+h[0]*.5-.6,a[1]*.5+h[1]*.5-.8,1.,1.2),'inn' if dk else 's','inn',skip)
    if sep and not dk:c.fill(m&((XX-h[0])**2+(YY-h[1])**2<=(r1+.1)**2),q['bel'])
    return h
  # duoi
  w=p['tail']
  if k=='sea' and not old:a=(hip[0]+4-T*7,hip[1]+2.6);s=1 if T<=.3 else -1;c.g(rbez(a,(a[0]+s*5,a[1]+2),(a[0]+s*8,a[1]-1+w),lambda u:2.1-u));z=(a[0]+s*8,a[1]-1+w);c.g(poly([(z[0]-s,z[1]+1),(z[0]+s*1.6,z[1]-3.6),(z[0]+s*4.4,z[1]+.8),(z[0]+s*1.4,z[1]+2)]),'b',None,'s','inn')
  if sep:
    s=(1 if T<=.3 else -1)*(-1 if old else 1);a=(hip[0]+s*(hrx-2),hip[1]+1.6);n=1.25 if old else 1.
    if k=='cat':m=rbez(a,(a[0]+s*5.5*n,a[1]+1),(a[0]+s*(5.4*n)+w*1.4,a[1]-7*n),lambda u:1.6*n-.3*u);c.g(m);[c.fill(m&(np.abs(YY-a[1]+v*n)<=.7),q['mk']) for v in(2,5)]
    else:c.g(rbez(a,(a[0]+s*3.4*n,a[1]),(a[0]+s*4.2*n+w*1.8,a[1]-4.6*n+abs(w)*.5),lambda u:1.3*n+.3*u))
  if k=='ga':
    s=1 if T<=.3 else -1
    for dx,dy in((3.4,-3.4),(4.6,-.6)):a=(hip[0]+s*(hrx-2),hip[1]);c.g(cap(a,(a[0]+s*dx,a[1]+dy-w),1.6,.9),'s')
  # chan
  def leg(i):
    s=-1 if i==0 else 1;f=p['lf'] if i==0 else p['rf'];lx=(5. if old else 3.6)+sq*(1.6 if not old else 1.2);fx,fy=X+s*lx+f[0],Y+f[1];fx,fy=(fx,fy) if not li else (fx+(hip[0]-hrx-2.6-fx)*li,fy+(hip[1]+s*3.4+1.6-fy)*li);r=(3.1 if old else 2.2);dk=i==far
    if k=='ga':
      m=cap((hip[0]+s*lx*.8,hip[1]+hry-2),(fx,fy-1.2),1.1)|((np.abs(XX-fx-T*.8)<=(3 if old else 2.1))&(YY>fy-2)&(YY<=fy-.1));c.g(m,'legs' if dk else 'leg',None,'legs','legs')
    elif k=='rad':m=cap((hip[0]+s*lx*.8,hip[1]+2.6),(fx+s*.4,fy-1.4),r+.5,r*.62)&(YY<=fy);c.g(m,'s' if dk else 'b',None,'s','inn')
    else:
      m=(cap((hip[0]+s*lx*.8,hip[1]+2.4),(fx,fy-r*.8),r,r)|((np.abs(XX-fx-T*.7)<=r+.3)&(YY>fy-r)))&(YY<=fy);c.g(m,'s' if dk else 'b',None,'s','inn')
      if (old or sep) and not dk:c.fill(m&(YY>fy-(2 if old else 1.4)),q['bel' if sep else 'l'])
  for i in(0,1):leg(i)
  if far is not None and not p['front']:arm(far,True)
  body=ell(hip[0],hip[1],hrx+pf*.5,hry,0,2.4 if k!='ga' else 2.2)
  def tops():
    e=p['ear'];tp=p['top'];z=1.32 if old else 1.
    if k=='mon':
      for s in(-1,1):
        kf=1-.2*T*s
        if old:
          m=bez(ro(s*7.4*kf,-5.2),ro(s*12.6*kf,-6.6),ro(s*10.6*kf,-13.+e*2),2.5,.7);c.g(m,'horn',None,'horns','inn')
          for dy in(-1.6,1.4):c.g(cap(ro(s*9.6*kf,dy),ro(s*(13.2+e)*kf,dy-1.4+e*2.4),1.5,.8),'horn',None,'horns','inn')
        else:c.g(poly([ro(s*7.6*kf,-3),ro(s*3.4*kf,-6),ro(s*(7.4-e*.5)*kf,-11.4+e*3)]),'b',None,'s','inn')
    elif k=='rad':
      if old:
        for i,(dx,dy) in enumerate(((-11,-8.4),(11,-8.4),(-7.4,-12.6),(7.2,-12.8),(-2.6,-13.4),(3.4,-13.2))):
          r0=ro(dx*.16+T,-7);z1=ro(dx+T-tp*(.6+abs(dy)*.03),dy+e*2.4);md=ro(dx*.6+T,-13.4+e);c.g(rbez(r0,md,z1,lambda u:1.1+.7*math.sin(u*3.1)),'leaf',None,'leafs','leafs');c.fill(rbez(r0,md,z1,lambda u:.45)&c.occ,q['leafl' if i%2 else 'leafs'])
      else:
        c.g(cap(ro(T,-6),ro(T-tp*.3,-9),1.,.9),'leafs',None,None,'leafs')
        for s in(-1,1):m=rbez(ro(T,-8.6),ro(s*3+T-tp*.5,-11.6+e),ro(s*(6.6-e)+T-tp,-12+e*4.4),lambda u:.9+1.7*math.sin(min(1,u*1.05)*3));c.g(m,'leaf',None,'leafs','leafs');c.fill(m&ell(*ro(s*4+T-tp*.7,-11.6+e*2),1.6,.8,0,2),q['leafl'])
    elif k=='sea':
      n=z*.95;c.g(poly([ro(-2.6*n+T,-5*n),ro(-1.2*n+T-tp*.4,-8*n),ro(.4+T-tp,-11.4*n),ro(1.8*n+T-tp*.4,-7.6*n),ro(2.6*n+T,-5*n)]),'b',None,'s','inn');
      if not old:
        for s in(-1,1):
          kf=1-.4*T*s
          if kf>.65:R=lambda x,y:ro(s*(6.6+x*kf),y);g=e;m=poly([R(0,-2.6),R(3.4,-4.4-g),R(3.6,-1.8),R(6-g*.3,-.6-g*.5),R(4,1),R(4.8,3.2+g*.4),R(0,3.4)]);c.g(m,'b',None,'s','inn');c.px(*R(2.4,-1.4),q['s'],True);c.px(*R(2.4,1.2),q['s'],True)
    elif k=='ga':
      if old:c.g(bez(ro(-1.6+T,-7),ro(.4+T,-13.),ro(4.6+T-tp,-8.6+e),2.8,1.7),'comb',None,'combs','combs')
      else:
        for x,h in((1.6,8.),(-.2,9.6)):c.g(cap(ro(x+T,-5.6),ro(x+T-tp*.6,-h),1.2,.6),'comb',None,'combs','combs')
    elif k=='cat':
      for s in(-1,1):kf=1-.18*T*s;tip=ro(s*(7.6+2.4*max(0,e))*kf*z*.95,((-10.2 if old else -10.4)+4.2*max(0,e))*z*.95);c.g(poly([ro(s*7.9*kf*z*.98,-1.5),ro(s*2.4*z,-5.*z),tip]),'b',None,'s','inn');c.fill(poly([ro(s*6.7*kf*z,-3.8*z),ro(s*4.6*z,-5*z),(tip[0]-s*.5,tip[1]+2.6)])&c.occ,q['ear'])
  def dogears():
    e=p['ear'];z=1.18 if old else 1.
    for s in(-1,1):
      kf=1-.22*T*s;a=ro(s*5.6*z+T,-4.6*z)
      if old:m=poly([ro(s*4.4+T,-8.4),ro(s*10.8*kf+T,-8.6-e),ro(s*(12.4+e)*kf+T,-2.6-e*4),ro(s*9.2*kf+T,-2.2-e*3)])
      else:m=bez(a,ro(s*(10.6+e)*kf+T,-6.4-e*3),ro(s*(10.4+e*1.6)*kf+T,.8-e*5.4),1.9,2.7)
      c.g(m,'mk',None,'ear','inn')
  head_=ell(hc[0],hc[1],krx+pf*.7,kry,th,2.5)
  if sep:
    c.g(body,l=ell(hip[0]-hrx*.55,hip[1]-1,1.2,2.4));c.fill(ell(hip[0]+T*1.6,hip[1]+.8,hrx*.62,hry*.62,0,2.4)&body,q['bel'])
    if k=='cat':
      for s in(-1,1):
        for j in(0,3):c.px(hip[0]+s*(hrx-1.4),hip[1]-1+j,q['mk'],True);c.px(hip[0]+s*(hrx-2.4),hip[1]-1+j,q['mk'],True)
    if not p['front']:
      for i in(0,1):
        if i!=far and hands[i][1]>hc[1]:arm(i)
    neck=ell(hc[0],hc[1]+1.3,krx-.8,kry,th,2.4)&c.occ;lt=(c.a[neck]==np.array(q['bel'])).all(1);c.a[neck]=np.where(lt[:,None],q['bels'],q['s'])
    if old and k=='dog':m=ell(hc[0]*.5+hip[0]*.5,hip[1]-3.6+sq*2,8.2,2.6,0,2.4)&body;c.fill(m,COL);c.fill(m&(YY>hip[1]-2.2+sq*2),COLS)
    tops();c.g(head_,l=ell(*ro(-krx*.3+T,-kry*.55),krx*.45,1.5,th,2))
  else:
    mid=((hip[0]+hc[0])/2,(hip[1]+hc[1])/2);tops()
    m=body|head_|bez(hip,mid,hc,min(hrx,hry)*.9,krx*.86)|(poly([(hip[0]-hrx+.6,hip[1]),ro(-krx+.4,0),ro(krx-.4,0),(hip[0]+hrx-.6,hip[1])]) if li<.4 else poly([(hip[0],hip[1]-hry+.6),ro(-krx+.4,0),ro(krx-.4,0),(hip[0],hip[1]+hry-.6)]));c.g(m)
    c.fill(ell(*ro(-krx*.34+T,-kry*.5),krx*.42,1.9,th,2)&m,q['l'])
    low=m&~ell(hip[0]-.4,hip[1]-2,hrx-.2,hry+.6,0,2.4)&(YY>hip[1]);c.fill(low,q['s'])
    if k=='sea' and not old:c.fill(ell(hip[0]+T*1.6,hip[1]+1.4,hrx*.72,hry*.8,0,2.4)&m,q['bel'])
    if k=='sea' and old:   # quan hong
      m2=m&(YY>hip[1]+hry*.42);c.fill(m2,(224,104,148));c.fill(m2&(XX>hip[0]+hrx*.45),(184,74,116));[c.px(hip[0]+T+i,hip[1]+hry*.42+1+j,(250,190,214)) for i,j in((-1,0),(1,0),(0,1))]
    if old and k in('rad','mon'):
      for dx,dy in((-6,4.4),(5.4,2.6),(1,6)):[c.px(hip[0]+dx+i,hip[1]+dy,q['s'],True) for i in(0,1,2)]
  # ---- mat
  o=T*(3. if old else 2.4);K_=q['eye'];sp=(4.9 if old else 4.) if not sep else (5. if old else 4.2);ey0=(-.4 if old else (.6 if not sep else -.4))
  if k in('cat',):
    for x,n in((-3,2),(0,3),(3,2)):[c.px(*ro(x*(1.1 if old else .9)+o*.6,-kry+.8+j),q['mk'],True) for j in range(n)]
  if sep:
    m=ell(*ro(o*1.15,3.4 if not old else 3.6),(5.6 if not old else 5.8),(2.4 if not old else 3.8),th,2.2)&ell(hc[0],hc[1],krx-.8,kry-.6,th,2.5);c.fill(m,q['bel'])
  if old and k=='sea':   # rau
    pts=[ro(-5.4+o,2.6),ro(5.4+o,2.6),ro(5.8+o,6),ro(3+o,9.4),ro(.4+o+tpw(p),12.4),ro(-2.6+o,9.6),ro(-5.8+o,6)];m=poly(pts)&(c.occ);c.fill(m,q['brow']);e_=m&(~np.roll(m,-1,0));c.fill(e_,q['brows']);[c.px(*ro(x+o,y),q['brows']) for x,y in((-3,6),(-3,7),(2.6,6),(2.6,7),(0,8),(0,9))]
  if old and k=='ga':m=ell(*ro(o,6.4),4.2,3.2,th,2)&c.occ;c.fill(m,q['brow']);c.fill(m&(YY>ro(o,8)[1]),q['brows'])
  for s in(-1,1):
    ff=abs(T)>.5 and s*T>0;w_=(2 if ff else 3) if old or (sep and k=='cat') else 2;st=p['eye'];op=p['open']*(.78 if old else 1);h_=3
    ex,ey=ro(s*sp+o,ey0);ex=math.floor(ex-(w_-1)/2+p['pu'][0]*.9+.5);ey=int(round(ey-1+p['pu'][1]*.8));px=lambda x,y,col:c.px(x,y,col,True)
    if st=='w':st='h' if s>0 else 'n'
    if st=='h':
      for i in range(-1,w_+1):px(ex+i,ey+(1 if 0<=i<w_ else 2),K_)
    elif st=='c' or op<.2:
      for i in range(-1,w_+1):px(ex+i,ey+(2 if 0<=i<w_ else 1),K_)
    elif st=='x':
      for i in range(3):px(ex+i,ey+i,K_);px(ex+i,ey+2-i,K_)
    else:
      cut=int(round((1-min(op,1))*3));big=int(op>1.05)
      for j in range(cut-big,h_):
        for i in range(w_):px(ex+i,ey+j,K_)
      if cut<2:px(ex+(0 if p['pu'][0]<=.3 else w_-1),ey+cut-big,WHT)
      if big:px(ex+w_-1,ey+2,(230,230,240))
      if old:[px(ex+i,ey+cut-1,q['inn']) for i in range(-1,w_+1)];px(ex+(-1 if s<0 else w_),ey+3,q['s'])
      if not old and p['brow']>.3:
        for i in range(-1,w_+1):px(ex+i,round(ey+cut-1+(i-(w_-1)/2)*-s*.7*p['brow']),K_)
    if old:   # long may bac
      by_=ey-3-(p['open']>1.05)-p['brow']*-.0
      for i in range(-2,w_+1):
        u=(i-(w_-1)/2)*-s;y=round(by_+u*(p['brow']*.7-.25)-(1 if st in'hc' and p['mouth']!='flat' else 0));px(ex+i,y,q['brow']);px(ex+i,y+1,q['brows' if u<-1.2 else 'brow'])
    elif p['brow']<-.2:
      for i in range(3):px(ex+i-(w_<3),round(ey-2+(i-1)*-s*p['brow']),q['inn'])
    if old and k=='mon':   # kinh
      e1=ro(s*sp+o,ey0);r=np.maximum(np.abs(XX-round(e1[0]))/1.,np.abs(YY-round(e1[1])-.0)/1.);m=(r>2.6)&(r<=3.4)&~((np.abs(XX-round(e1[0]))>2.6)&(np.abs(YY-round(e1[1]))>2.6))&c.occ;c.fill(m,q['ol']);[c.px(e1[0]-s*4,e1[1]-1,q['ol'],True)]
  if p['blush'] or (old and k=='sea'):
    for s in(-1,1):[c.px(*ro(s*(sp+2)+o*.6+i-.5,ey0+3),(240,130,140),True) for i in(0,1)]
  m=p['mouth'];nx,ny=ro(o*1.2,(4.2 if not old else 5.2) if not sep else (1.6 if not old else 1.4));nx,ny=int(round(nx)),int(round(ny));px=lambda x,y,col:c.px(nx+x,ny+y,col,True)
  if k=='ga':
    op=dict(open=2,yell=3,yawn=3,O=1,chew=1).get(m,0);ny-=1;dd=1 if T>.3 else -1 if T<-.3 else 0
    if op:
      for j in range(op+1):[px(i+dd,1+j,RED if j<op else q['beaks']) for i in(-1,0,1)]
    for j,hw in enumerate((1,2) if op else (1,2,1)):[px(i+(dd if j else 0),-1+j,q['beak'] if i<hw and j<2 else q['beaks']) for i in range(-hw,hw+1)]
  else:
    if sep:
      nw=2 if old and k=='dog' else 1
      for i in range(-nw,nw+1) if k=='dog' else (0,-1):px(i,0,q['nose'])
      if k=='dog':[px(i,1,q['nose']) for i in range(-nw+1,nw)];px(0,2,q['nose'])
      ny+=3 if k=='dog' else 2
    if old and k=='rad':   # ria mep
      f_=S(t*.9)*.7 if p['eye']=='c' and m=='O' else 0
      for x in range(-5,6):
        yy=-2+round(abs(x)*.42-(f_*(abs(x)>3)));px(x,yy,q['brow']);px(x,yy+1,q['brow' if abs(x)<4 else 'brows'])
      ny+=1
    if old and k=='sea':ny+=1
    LM={'flat':((-1,0),(0,0),(1,0)) if not old else ((-2,0),(-1,0),(0,0),(1,0),(2,0)),'smile':((-2,-1),(-1,0),(0,0),(1,0),(2,-1)),'frown':((-2,1),(-1,0),(0,0),(1,0),(2,1)),'smirk':((-1,0),(0,0),(1,0),(2,-1)),'wavy':((-2,0),(-1,1),(0,0),(1,1),(2,0)),'chew':((-1,0),(0,1),(1,0)),'chew0':((-1,0),(0,0),(1,0))}
    if m in LM:[px(x,y,K_) for x,y in LM[m]]
    else:
      r={'open':(2.2,1.6),'yell':(2.8,2.1),'O':(1.1,1.3),'yawn':(2.3,2.4)}[m];mm=ell(nx,ny+.4,*r,0,2)&c.occ;c.fill(mm,RED)
      if m!='O':c.fill(mm&(YY>ny+.6),TNG)
  if k=='dog':dogears()
  # ---- tay truoc
  hs=[i for i in(0,1) if p['front'] or i!=far]
  if sep and not p['front']:hs=[i for i in hs if hands[i][1]<=hc[1]]
  if p['prop'] and p['prop']!='cup' :
    c.g(ell(-9,-9,1,1),'b');food(c,k,(hands[0][0]+hands[1][0])/2,(hands[0][1]+hands[1][1])/2-1.6,p['bite'])
  if p['prop']=='cup':cup(c,hands[0][0]+2.6,hands[0][1]-1.6,p['bite'])
  for i in hs:arm(i)
  return c.done(bg,1)
def tpw(p):return -p['top']*.8
def sprf(k,old,p,t):
  v=[fig(np.full((H,W,3),u,'uint8'),k,old,p,t) for u in(0,255)];return v[0],(v[0]==v[1]).all(2)
