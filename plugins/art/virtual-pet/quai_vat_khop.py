from PIL import Image,ImageDraw,ImageFont
import numpy as np,math,glob
W,H,GY,K=92,60,56,4
YY,XX=np.mgrid[0:H,0:W].astype(float)
hx=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
OL,BASE,LT,SH,BEL,BELS=map(hx,('#291a5a','#8876da','#ab99f0','#6555b6','#d9b6ea','#b793d6'))
HORN,HORNS,HAIR,HAIRL=map(hx,('#f3e4e2','#c39fb4','#5644a6','#7462c8'))
WHT,DK,RED,PINK,TNG=map(hx,('#ffffff','#1d1233','#7a1f45','#f08fb8','#f0708f'))
INN,TIP,EYEW=map(hx,('#49398f','#fff6f4','#f6ecf6'))
class C:
  """occ = moi diem thuoc con thu. Vien toi chi ve MOT lan quanh ca dang (finish), ben trong chi dung net mem."""
  def __init__(s,bg):s.a=bg.copy();s.occ=np.zeros((H,W),bool)
  def nb(s,m):
    o=np.zeros_like(m);o[1:]|=m[:-1];o[:-1]|=m[1:];o[:,1:]|=m[:,:-1];o[:,:-1]|=m[:,1:];return o&~m
  def part(s,m,b=BASE,l=None,d=SH,inn=INN,skip=None):
    m=m.copy();m[GY:]=False
    if inn is not None:
      e=s.nb(m)&s.occ
      if skip is not None:e&=~skip
      s.a[e]=inn
    p=np.pad(m,2);n=lambda dy,dx:p[2+dy:2+dy+H,2+dx:2+dx+W]
    s.a[m]=b
    if d is not None:s.a[m&~(n(1,0)&n(0,1))]=d
    if l is not None:s.a[m&l]=LT
    s.occ|=m
  def finish(s):s.a[s.nb(s.occ)]=OL
  def px(s,x,y,c,own=False):
    x,y=int(round(x)),int(round(y))
    if 0<=x<W and 0<=y<H and (not own or s.occ[y,x]):s.a[y,x]=c
  def fill(s,m,c):s.a[m]=c
def bez(a,e,b,r0,r1):
  m=np.zeros((H,W),bool)
  for i in range(13):
    u=i/12;x=(1-u)**2*a[0]+2*u*(1-u)*e[0]+u*u*b[0];y=(1-u)**2*a[1]+2*u*(1-u)*e[1]+u*u*b[1];r=r0+(r1-r0)*u
    m|=(XX-x)**2+(YY-y)**2<=r*r
  return m
def ell(cx,cy,rx,ry,rot=0,p=2.3):
  c,n=math.cos(rot),math.sin(rot);x=(XX-cx)*c+(YY-cy)*n;y=-(XX-cx)*n+(YY-cy)*c
  return (np.abs(x/rx)**p+np.abs(y/ry)**p)<=1
def cap(a,b,r0,r1=None):
  r1=r0 if r1 is None else r1;dx,dy=b[0]-a[0],b[1]-a[1];L=dx*dx+dy*dy+1e-9
  t=np.clip(((XX-a[0])*dx+(YY-a[1])*dy)/L,0,1);return (XX-a[0]-t*dx)**2+(YY-a[1]-t*dy)**2<=(r0+(r1-r0)*t)**2
def poly(pts):
  im=Image.new('1',(W,H));ImageDraw.Draw(im).polygon([(round(x),round(y)) for x,y in pts],fill=1);return np.array(im)
def limb(a,b,L,side):
  dx,dy=b[0]-a[0],b[1]-a[1];d=max(.1,math.hypot(dx,dy));h=math.sqrt(max(0,(L/2)**2-(d/2)**2)) if d<L else 0
  mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2;return (mx-dy/d*h*side,my+dx/d*h*side)
D=dict(x=46.,y=0.,lean=0.,sq=0.,hd=(0.,0.),tilt=0.,turn=0.,open=.75,eye='n',pu=(0.,0.),brow=.6,browy=0.,mouth='smirk',lh=(-8.2,-5.6),rh=(8.2,-5.6),lf=(-4.,0.),rf=(4.,0.),ear=0.,tail=0.,blush=0,back=0,front='b',puff=0.,prop=None,al=8.5)
def pose(keys,t):
  st=[];cur=dict(D)
  for k in keys:cur={**cur,**k[1]};st.append((k[0],cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=(t-a)/(b-a);u=u*u*(3-2*u);r={}
      for k in q:
        v,w=p[k],q[k]
        if isinstance(w,tuple) and isinstance(v,tuple) and k!='prop':r[k]=tuple(i+(j-i)*u for i,j in zip(v,w))
        elif isinstance(w,(int,float)) and not isinstance(w,bool) and k not in('blush','back'):r[k]=v+(w-v)*u
        else:r[k]=v
      return r
  return dict(st[-1][1])
def draw(c,p,t,lag=0.,br=1.):
  b=math.sin(t/15*2*math.pi/2.6)*br
  X=p['x'];Y=GY+p['y'];sq=p['sq'];ln=p['lean'];T=p['turn'];bk=p['back'];th=p['tilt'];fr=p['front']
  bc=(X+ln*.4,Y-9.2+sq*3.2);hcx,hcy=X+ln*1.3+p['hd'][0],Y-19.6+sq*4.6+p['hd'][1]-b*.5
  ro=lambda x,y:(hcx+x*math.cos(th)-y*math.sin(th),hcy+x*math.sin(th)+y*math.cos(th))
  hands=[(X+p['lh'][0],Y+p['lh'][1]),(X+p['rh'][0],Y+p['rh'][1])];sh=[(bc[0]-4.9+T*.5,bc[1]-2.6),(bc[0]+4.9+T*.5,bc[1]-2.6)]
  far=None if abs(T)<.5 or bk else (1 if T>0 else 0)
  def arm(i,dark=False):
    sd=-1 if i==0 else 1;a,h=sh[i],hands[i];dx,dy=h[0]-a[0],h[1]-a[1];d=math.hypot(dx,dy)
    if d>11.5:h=(a[0]+dx*11.5/d,a[1]+dy*11.5/d);d=11.5
    q=max(0.,(p['al']-d))*.75+.4;e=((a[0]+h[0])/2+sd*q,(a[1]+h[1])/2+q*.25)
    m=bez(a,e,h,1.7,2.15);skip=(XX-a[0])**2+(YY-a[1])**2<=2.9**2
    c.part(m,SH if dark else BASE,None if dark else bez((a[0]-.6,a[1]-.2),(e[0]-.6,e[1]-.4),(h[0]-.6,h[1]-.6),.5,.75),INN if dark else SH,INN,skip)
  def leg(i,dark=False):
    sd=-1 if i==0 else 1;f=p['lf'] if i==0 else p['rf'];h=(bc[0]+sd*2.9,Y-5.4+sq*3);ft=(X+f[0],Y+f[1]-1.6)
    return (cap(h,(ft[0],ft[1]-.4),2.4,2.1)&(YY<=ft[1]+1.1))|((np.abs(XX-ft[0]-T*.7)<=2.5)&(YY>ft[1]-1)&(YY<=ft[1]+1.1))
  order=[0,1]
  if far is not None:
    c.part(leg(far),SH,None,INN);arm(far,True)
  behind=[i for i in(0,1) if i!=far and hands[i][1]<Y-19 and fr=='b']   # tay gio cao: sau dau
  # than + chan lien mot khoi
  body=ell(bc[0],bc[1],5.9+sq*.9,5.3-sq*.7,ln*.04,2.6)|ell(bc[0],bc[1]+2,6.2+sq*.9,3.6-sq*.5,0,2.6)
  for i in(0,1):
    if i!=far:body|=leg(i)
  c.part(body,BASE,ell(bc[0]-3.6,bc[1]-1,1.3,3.2),SH,INN)
  if not bk:
    m=ell(bc[0]+T*1.5,bc[1]+.7,3.9+p['puff']*.7,3.4+p['puff']*.4,0,2.8);c.fill(m,BEL);c.fill(m&(YY>bc[1]+2.6),BELS)
  for i in behind:arm(i)
  if fr=='b':
    for i in(0,1):
      if i!=far and i not in behind:arm(i)
  # bong co
  neck=ell(hcx,hcy+1.3,8.4,7.6,th,2.4)&c.occ;c.a[neck]=np.where((c.a[neck]==BEL).all(1)[:,None],BELS,SH)
  e=p['ear']-lag*.5
  for sd in(-1,1):
    k=1-.45*T*sd
    if k<.65:continue
    c.part(poly([ro(sd*7,-2.6),ro(sd*7,2.4),ro(sd*(8.6+4.8*k),-2.8+e*4)]),BASE,None,SH)
    c.px(*ro(sd*(8.8+2*k),-.9+e*1.8),PINK if not bk else SH,True)
  def horn(sd):
    o=T*1.3;q0,q1,q2=ro(sd*6.6+o,-4.6),ro(sd*12+o,-7.6),ro(sd*8.6+o,-13.4)
    m=bez(q0,q1,q2,2.5,.55);c.part(m,HORN,None,HORNS,INN)
    c.fill(m&bez((q0[0]-.7,q0[1]),(q1[0]-.7,q1[1]),(q2[0]-.3,q2[1]),.7,.3),TIP)
  horn(-1);horn(1)
  head=ell(hcx,hcy,9.4+p['puff']*.4,7.5,th,2.35)
  o=T*1.4;hl=lag*.4-T*1.2
  tuft=poly([ro(-3.6+o,-6),ro(-3.2+o+hl*.6,-8.8),ro(-1.7+o,-8.2),ro(-.2+o+hl,-12),ro(1.4+o,-8.6),ro(3.2+o+hl*.7,-9.6),ro(3.6+o,-6)])
  hx0,hy0=ro(-1.8+T*1.4,-3.6)
  c.part(head|tuft,BASE,ell(hx0,hy0,5.8,2.2,th,2)&(head),SH,INN)
  # chom toc: mau toi hon o goc phai, chu V tren tran
  c.fill(tuft&~head,HAIRL);c.fill(tuft&~head&(XX>hcx+o+1),HAIR)
  for x,y in((-2,-6.4),(-1,-5.4),(0,-4.6),(1,-5.4),(2,-6.4),(0,-6),(-1,-6.6),(1,-6.6),(0,-7)):c.px(*ro(x+o,y),HAIRL,True)
  if bk:
    for yy in(-3,0,3):
      for dx,dy in((-1,1),(0,0),(0,1),(1,1)):c.px(*ro(dx,yy+dy),SH)
    for i in range(3):c.px(bc[0],bc[1]-1+i*2,SH)
    c.finish();return
  # face
  fx=T*2.5
  for sd in(-1,1):
    far=abs(T)>.55 and sd*T>0;w=3 if far else 4;ex,ey=ro(sd*4.6+fx,-.5);ex=int(round(ex-(w-1)/2));ey=int(round(ey))
    st=p['eye'];op=p['open']
    if st=='h':
      for i,dy in enumerate((2,1,1,2)[:w]):c.px(ex+i,ey+dy-1+(0),DK)
      for i in(0,w-1):c.px(ex+i,ey+2,DK)
    elif st=='c' or op<.2:
      for i in range(w):c.px(ex+i,ey+2+(0 if i in(0,w-1) else 1)-1,DK)
    elif st=='x':
      for i in range(3):
        c.px(ex+i,ey+i-1 if sd<0 else ey+1-i,DK);c.px(ex+i,ey+i-1 if sd<0 else ey+1-i,DK)
      c.px(ex,ey+3-1,DK) if sd<0 else c.px(ex+2,ey+2,DK);c.px(ex+1,ey+2-1,DK)
    else:
      rows=4 if op<1.05 else 5;cut=int(round((1-min(op,1))*4))
      for j in range(rows):
        for i in range(w):
          y=ey-1+j-(rows-4)
          if (i in(0,w-1)) and j in(0,rows-1) and rows>4:continue
          c.px(ex+i,y,EYEW if j>=cut else SH)
      px0=ex+(w-2)/2+(p['pu'][0] if abs(p['pu'][0])>.3 else -sd*(.9 if p['brow']>.4 else 0));py0=ey+p['pu'][1]
      for i in(0,1):
        for j in(0,1,2):
          y=round(py0)+j-(0 if rows==4 else 1);x=round(px0)+i
          if ex<=x<ex+w and ey-1+cut-(rows-4)<=y<=ey+2:c.px(x,y,DK)
      if op>.95:c.px(round(px0),max(ey-1+cut,round(py0)-1),EYEW)
      if p['brow']<=.3:
        for i in range(w):c.px(ex+i,ey-2+cut-(rows-4),OL)
    ang=st=='n' and op>=.2 and p['brow']>.3
    for i in(range(0,w+1) if sd<0 else range(-1,w)) if ang else range(0,w):
      u=(i-(w-1)/2)*(-sd)
      y=ey-2-(1 if op>1.05 else 0)-p['browy']*1.4+u*p['brow']*.75-(1.5 if st in'hc' or op<.2 else 0)
      if ang:y=ey-2+round((1-min(op,1))*4)*.6+u*p['brow']*.8
      y=int(round(y))
      if ang:
        for yy in range(ey-2,y):
          if 0<=i<w:c.px(ex+i,yy,BASE)
      c.px(ex+i,y,OL)
      if u>0 and p['brow']>.3:c.px(ex+i,y-1,OL)
  if p['blush']:
    for sd in(-1,1):
      for i in(0,1):c.px(*ro(sd*7.4+fx*.4+i-.5,3),PINK,True)
  mx,my=ro(fx*1.05,4.9);mx,my=int(round(mx)),int(round(my));m=p['mouth']
  if m=='smirk':
    for i,dy in((-3,-1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,-1)):c.px(mx+i,my+dy,DK)
    c.px(mx+2,my+1,EYEW)
  elif m=='flat':
    for i in range(-2,3):c.px(mx+i,my,DK)
  elif m=='frown':
    for i,dy in((-3,1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,1)):c.px(mx+i,my+dy,DK)
    c.px(mx-2,my+1,WHT)
  elif m=='wavy':
    for i in range(-3,4):c.px(mx+i,my+(i%2),DK)
  elif m=='smile':
    for i,dy in((-3,-1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,-1)):c.px(mx+i,my+dy,DK)
    c.px(mx-2,my-1+0,WHT) if 0 else None;c.px(mx+1,my+1,WHT)
  elif m in('open','grin','yawn','O'):
    r={'open':(3,1.8),'grin':(3.6,1.6),'yawn':(3.2,3),'O':(1.6,1.6)}[m]
    mm=ell(mx,my+(.6 if m=='yawn' else 0),*r,0,2);c.fill(mm,RED)
    if m!='O':c.fill(mm&(YY>my+(1 if m!='yawn' else 2)),TNG)
    if m!='O':
      c.px(mx-2,my-r[1]+1,WHT);c.px(mx+2,my-r[1]+1,WHT)
  elif m=='chew0':
    for i in range(-1,3):c.px(mx+i,my,DK)
    for i in range(2):c.px(mx-5+i,my-1,LT);c.px(mx+5+i,my-1,LT)
  elif m=='chew1':
    for i,dy in((-2,0),(-1,1),(0,1),(1,0)):c.px(mx+i,my+dy,DK)
  if fr!='b':
    ii=[0,1] if fr=='f' else [0] if fr=='l' else [1]
    for i in(0,1):
      if i in ii:arm(i)
    if p['prop']:
      PROPS[p['prop'][0]](c,p,X,Y,hands,(mx,my))
      for h,sd in zip(hands,(1,-1)):c.part(ell(h[0]+sd*.8,h[1],1.5,1.7,0,2),BASE,ell(h[0]+sd*.8-.5,h[1]-.6,.8,.8),SH)
  c.finish()
def burger(k):
  def f(c,p,X,Y,h,m):
    cx,cy=(h[0][0]+h[1][0])/2,(h[0][1]+h[1][1])/2-1.5
    mm=ell(cx,cy+.2,5.3 if k<2 else 3.6,3.4,0,3.6)
    if k:
      for q in range(1):mm&=~ell(cx-2+q*2.6,cy-3.4+q*.7,2.3,2.2+q*.6)
    c.part(mm,(232,160,74),None,(196,122,50),INN);c.fill(mm&(YY<cy-1.6),(252,196,112));c.fill(mm&(np.round(YY)==round(cy)),(120,190,80));c.fill(mm&(np.round(YY)==round(cy)+1),(130,62,40))
  return f
PROPS={'b0':burger(0),'b1':burger(1),'b2':burger(2),'b3':burger(3)}
def stamp(c,rows,x,y,pal):
  x,y=math.floor(x+.5),math.floor(y+.5)
  for j,r in enumerate(rows):
    for i,ch in enumerate(r):
      if ch in pal:c.px(x+i,y+j,pal[ch])
HAND=["..kk....","..kwk...","..kwkk..","kkkwwwk.","kwwwwwwk",".kwwwwwk","..kwwwk.","..kkkkk."]
PAL=dict(k=(25,22,35),w=WHT,r=(240,80,110),y=(255,215,90),c=(140,215,250))
HEART=[".r.r.","rrrrr",".rrr.","..r.."]
