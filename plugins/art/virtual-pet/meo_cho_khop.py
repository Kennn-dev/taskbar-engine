"""Khung meo va cho: dang ngoi (nhin thang), dang di 4 chan (nghieng), dang cuon ngu. Dung chung ham ve voi quai vat."""
from quai_vat_khop import *
def P(**k):return {a:hx(b) for a,b in k.items()}
CAT=P(ol='#33272f',inn='#76646a',b='#cdbba6',l='#e0d0ba',s='#a7928c',bel='#f7e9d2',bels='#dcc8b0',mk='#8d7b7c',ear='#d29b95',nose='#a8655f',eye='#2c2028')
DOG=P(ol='#431f1f',inn='#8a4a38',b='#e3a266',l='#f3c28c',s='#ba7d56',bel='#fee8c5',bels='#edc797',mk='#b26f47',ear='#8f553d',nose='#3a1a1c',eye='#3a1a1c')
COL,COLS=hx('#b23a35'),hx('#7d2528')
BOWL,BOWLS,FOOD=hx('#5aa9c9'),hx('#3b7d9c'),hx('#a5653a')
A=dict(x=46.,y=0.,mode='sit',d=1,sq=0.,lean=0.,hd=(0.,0.),tilt=0.,turn=0.,eye='n',open=1.,pu=(0.,0.),brow=0.,mouth='w',tongue=0.,el=0.,er=0.,tail=(0.,0.),lp=(0.,0.),rp=(0.,0.),
 hip=(0.,0.),sho=(0.,0.),f=((0.,0.),(0.,0.),(0.,0.),(0.,0.)),blush=0,back=0,puff=0.)
def tween(v,w,u):
  if isinstance(w,tuple):return tuple(tween(i,j,u) for i,j in zip(v,w))
  return v+(w-v)*u
def pose2(keys,t):
  st=[];cur=dict(A)
  for k in keys:cur={**cur,**k[1]};st.append((k[0],cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=(t-a)/(b-a);u=u*u*(3-2*u)
      return {k:(p[k] if k in('mode','d','eye','mouth','blush','back') else tween(p[k],q[k],u)) for k in q}
  return dict(st[-1][1])
class L(C):
  def __init__(s,pal):s.a=np.zeros((H,W,3),'uint8');s.occ=np.zeros((H,W),bool);s.q=pal
  def g(s,m,b='b',l=None,d='s',inn='inn',skip=None):
    q=s.q;t=lambda k:None if k is None else q[k] if isinstance(k,str) else k
    m=m.copy();m[GY:]=False
    s.part(m,t(b),None,t(d),t(inn),skip)
    if l is not None:s.a[m&l]=q['l']
  def done(s,bg,d):
    o=s.nb(s.occ);o[GY+1:]=False;s.a[o]=s.q['ol'];m=s.occ|o;a=s.a
    if d<0:   # lat quanh x=46
      ix=np.clip(92-np.arange(W),0,W-1);m=m[:,ix];a=a[:,ix]
    out=bg.copy();out[m]=a[m];return out
def head(c,cat,p,hx_,hy,b):
  T=p['turn'];th=p['tilt'];bk=p['back'];q=c.q
  ro=lambda x,y:(hx_+x*math.cos(th)-y*math.sin(th),hy+x*math.sin(th)+y*math.cos(th))
  PX=lambda x,y,k:c.px(*ro(x,y),q[k] if isinstance(k,str) else k,True)
  rx,ry=(9.3,6.7) if cat else (8.6,7.2)
  rx+=p['puff']*.4
  if cat:
    for sd,e in((-1,p['el']),(1,p['er'])):
      o=T*1.2;k=1-.18*T*sd   # e>0: cup ra ngoai
      tip=ro(sd*(8.4+2.6*max(0,e))*k+o,-11.8+4*max(0,e)+(-.6 if e<0 else 0))
      c.g(poly([ro(sd*8.8*k+o*.5,-1.5),ro(sd*2.4+o,-5.4),tip]))
      if not bk:c.fill(poly([ro(sd*7.6*k+o*.6,-4.6),ro(sd*4.9+o,-5.6),(tip[0]-sd*.6,tip[1]+2.8)]),q['ear'])
  hm=ell(hx_,hy,rx,ry,th,2.5)
  if cat:   # tua ma hai ben
    for sd in(-1,1):hm|=poly([ro(sd*7,-.5),ro(sd*(10.6-.8*T*sd),1.2),ro(sd*9,2.4),ro(sd*(10.2-.8*T*sd),3.8),ro(sd*6,5)])
  c.g(hm,l=ell(*ro(-2.5+T,-3.4),5,1.9,th,2),inn='inn')
  if bk:
    if cat:
      for y in(-4,-1,2):
        for x in(-2,-1,0,1,2):PX(x,y+abs(x)*.4,'mk')
  else:
    o=T*2.4
    if cat:
      for x,n in((-3,2),(0,3),(3,2)):
        for j in range(n):PX(x+o*.7,-6+j,'mk');
        PX(x+1+o*.7,-6,'mk')
      m=(ell(*ro(o*1.1,4.2),6.4,3.1,th,2.1)|ell(*ro(o*1.1,2.2),2.3,2.6,th,2))&ell(hx_,hy,rx-.7,ry-.6,th,2.5);c.fill(m,q['bel'])
    else:
      m=(ell(*ro(o*1.15,3.6),7.2,3.9,th,2.2)|poly([ro(-1.2+o*.6,-7),ro(1.4+o*.6,-7),ro(2.4+o,2),ro(-2.4+o,2)]))&ell(hx_,hy,rx-.6,ry-.4,th,2.5);c.fill(m,q['bel'])
    # mat
    for sd in(-1,1):
      far=abs(T)>.5 and sd*T>0;w=(3 if far else 4) if cat else (2 if far else 3);h=4
      ex,ey=ro(sd*(5 if cat else 4.7)+o,-.6 if cat else -1.1);ex=int(round(ex-(w-1)/2+p['pu'][0]));ey=int(round(ey-1.5+p['pu'][1]));st=p['eye'];op=p['open'];K_=q['eye']
      if st=='w' :st='h' if sd<0 else 'n'
      if st=='h':
        for i in range(w):c.px(ex+i,ey+(1 if 0<i<w-1 else 2),K_)
        if w<4:c.px(ex-1,ey+3,K_) if 0 else None
      elif st=='c' or op<.2:
        for i in range(w):c.px(ex+i,ey+(3 if 0<i<w-1 else 2),K_)
      elif st=='x':
        for i in range(3):c.px(ex+i,ey+i,K_);c.px(ex+i,ey+2-i,K_)
      else:
        cut=int(round((1-min(op,1))*4));big=1 if op>1.1 else 0
        for j in range(cut-big,h):
          for i in range(w):
            if j==h-1 and i in(0,w-1) and w>2:continue
            if j==-big and cut==0 and i in(0,w-1) and w>2:continue
            c.px(ex+i,ey+j,K_)
        gx=ex+(1 if p['pu'][0]<=.3 else w-2);c.px(gx if cat else gx-(1 if w>2 else 0),ey+max(cut,0)+(1 if cut<1 else 0)-big,WHT)
        if big:c.px(ex+w-2,ey+2,WHT)
        if cut:
          for i in range(-1 if sd<0 else 0,w+(1 if sd>0 else 0)):c.px(ex+i,ey+cut-1,q['ol'])
      br=p['brow']
      if abs(br)>.2:
        for i in range(3):
          u=(i-1)*-sd;c.px(ex+i+(w-3)/2,ey-2.4+u*br+(0 if br<0 else .6),q['ol'] if br>0 else q['inn'])
    if p['blush']:
      for sd in(-1,1):
        for i in(0,1):PX(sd*7.2+o*.4+i-.5,2.4,(240,140,140))
    # mui, mieng
    nx,ny=ro(o*1.35,1.4 if cat else 1.7);nx,ny=int(round(nx)),int(round(ny));m=p['mouth'];K_=q['eye']
    if cat:c.px(nx,ny,q['nose']);c.px(nx-1,ny,q['nose'])if m!='x' else None;y=ny+2
    else:
      for i in(-1,0,1):c.px(nx+i,ny,K_)
      c.px(nx,ny+1,K_);c.px(nx-1,ny,(120,80,80)) if 0 else None;y=ny+2
    c0=nx-(.5 if cat else 0)
    if m=='w':
      if cat:
        for x,dy in((-2,0),(-1,1),(0,0),(1,1),(2,0)):c.px(nx+x,ny+1+dy,q['inn'] if dy==0 and x else K_)
      else:
        for x,dy in((-3,-1),(-2,0),(-1,0),(0,-1),(1,0),(2,0),(3,-1)):c.px(nx+x,y+1+dy,K_)
    elif m=='flat':
      for x in(-2,-1,0,1):c.px(nx+x,y+(0 if cat else 1),K_)
    elif m=='smug':
      for x,dy in((-2,0),(-1,0),(0,0),(1,0),(2,-1),(3,-2)):c.px(nx+x,y+(0 if cat else 1)+dy,K_)
    elif m=='frown':
      for x,dy in((-2,1),(-1,0),(0,0),(1,0),(2,1)):c.px(nx+x,y+(0 if cat else 1)+dy,K_)
    elif not cat and m in('open','pant'):
      n=3+(1 if p['tongue']>.85 else 0)
      for j,hw in enumerate((3,2,2,1)[:n] if n==4 else (3,2,1)):
        for x in range(-hw,hw+1):c.px(nx+x,y+j,K_ if j==0 and abs(x)==3 else TNG if j>0 and abs(x)<=1 else RED,True)
      for x in(-4,4):c.px(nx+x,y-1,K_,True)
    elif m in('open','pant','yawn','O'):
      r={'open':(2.6,1.7),'pant':(3.2,2.1),'yawn':(3,2.9),'O':(1.3,1.4)}[m]
      cy=y+r[1]-(.6 if cat else .3);mm=ell(nx+(0 if not cat else -.3),cy,*r,0,2)&(YY>=y-(.5 if cat else .2));c.fill(mm&c.occ,RED)
      if m!='O':c.fill(mm&c.occ&(YY>cy+(.2 if m!='yawn' else 1)),TNG)
      if m in('yawn',) or (cat and m=='open'):c.px(nx-2,y,WHT);c.px(nx+1,y,WHT)
    if p['tongue']>.3 and (cat or m not in('open','pant')):
      n=int(round(p['tongue']*2.4))
      for j in range(n):
        for x in(0,1):c.px(nx+x-(0 if cat else 0),y+1+j+(1 if not cat else 0),TNG)
  if not cat:   # tai cup, ban le o goc tren dau
    for sd,e in((-1,p['el']),(1,p['er'])):
      o=T*1.1;k=1-.25*T*sd;a=ro(sd*5.6+o,-6.2);an=.95-e   # goc so voi phuong ngang; e>0 vay len
      ln=6.8*k;e1=(a[0]+sd*3.4*k,a[1]-.6-e*1.2);e2=(e1[0]+sd*ln*math.cos(an)*.72,e1[1]+ln*math.sin(an))
      m=bez(a,e1,e2,1.6,2.6);c.g(m,'mk',None,'ear','inn')
  return
def leg4(c,a,f,dark,paw=True,r=1.75):
  mid=((a[0]+f[0])/2,(a[1]+f[1])/2);m=bez(a,mid,f,r+.35,r)|((np.abs(XX-f[0]-.5)<=2.2)&(YY>f[1]-.6)&(YY<=f[1]+1.4))
  sk=(XX-a[0])**2+(YY-a[1])**2<=3.2**2
  c.g(m,'s' if dark else 'b',None,'inn' if dark else 's','inn',None if dark else sk)
  if paw:c.fill(m&(YY>f[1]-.6),c.q['bels' if dark else 'bel'])
def tailm(c,a,e,b,cat,r0=1.5,r1=1.3):
  m=bez(a,e,b,r0,r1) if cat else bez(a,e,b,1.3,1.7);c.g(m)
  c.fill(m&((XX-b[0])**2+(YY-b[1])**2<=(3.1 if cat else 2.5)**2),c.q['bel'])
  if cat:
    for u in(.35,.6):
      x=(1-u)**2*a[0]+2*u*(1-u)*e[0]+u*u*b[0];y=(1-u)**2*a[1]+2*u*(1-u)*e[1]+u*u*b[1];c.fill(m&((XX-x)**2+(YY-y)**2<=1.1),c.q['mk'])
def draw2(bg,cat,p,t):
  c=L(CAT if cat else DOG);b=math.sin(t/6.2)*.5;q=c.q;X=p['x'] if p['d']>0 else 92-p['x'];Y=GY+p['y'];sq=p['sq'];ta,tb=p['tail'];mode=p['mode'];T=p['turn']
  if mode=='sit':
    bx,by=X+p['lean']*.5,Y-7.6+sq*2.4;hx_,hy=X+p['lean']*1.4+p['hd'][0],Y-(17.4 if cat else 18.6)+sq*4+p['hd'][1]-b*.6
    # ta: vung ngang, tb: dung len
    a=(X+4,Y-3)
    if cat:tailm(c,a,(X+13.5,Y-1.2),(X+12.5+ta*1.8,Y-9.5-tb*3),True)
    else:tailm(c,(X+4,Y-5),(X+9.5,Y-5),(X+10.5+ta*2.6,Y-11-tb*2+abs(ta)*.8),False)
    body=ell(bx,by-.6,5.2+sq*.8,5.8-sq,0,2.4)|ell(X,Y-3.7,6.9+sq,3.9,0,2.5)
    c.g(body,l=ell(bx-3.2,by-1.5,1.2,3))
    for sd in(-1,1):   # dui sau
      m=ell(X+sd*(5.3+sq*.6),Y-3,2.7,3.1,0,2.2);c.g(m,'b',None,'s','s')
      f=(np.abs(XX-X-sd*(6+sq*.6))<=2)&(YY>Y-1.9)&(YY<=Y-.2);c.fill(f&c.occ,q['bel'])
      if cat:c.px(X+sd*7.1,Y-5,q['mk']);c.px(X+sd*6.1,Y-5,q['mk'])
    if not p['back']:c.fill(ell(bx+T,by-1,3.7+p['puff']*.6,4.3-sq*.8,0,2.2)&c.occ,q['bel'])
    paws=[]
    for i,(sd,f) in enumerate(((-1,p['lp']),(1,p['rp']))):
      a=(bx+sd*2.9,by-1.4);g=(X+sd*2.5+f[0],Y-1.4+f[1]);paws.append((a,g,sd))
    def fr(a,g,sd):
      up=g[1]<Y-4;d=math.hypot(g[0]-a[0],g[1]-a[1]);e=((a[0]+g[0])/2+sd*(max(0,7-d)*.8 if up else .2),(a[1]+g[1])/2+(max(0,6-d)*.4 if up else 0))
      m=bez(a,e,g,1.75,1.8)
      if not up:m|=(np.abs(XX-g[0])<=2)&(YY>g[1]-.6)&(YY<=g[1]+1.3)
      c.g(m,'b',None,'s','inn',(XX-a[0])**2+(YY-a[1])**2<=3**2);c.fill(m&(((XX-g[0])**2+(YY-g[1])**2<=1.9**2) if up else (YY>g[1]-.6)),q['bel'])
    if not p['back']:
      for s in paws:
        if s[1][1]>=Y-11:fr(*s)
    neck=ell(hx_,hy+1.5,7.6,6.8,p['tilt'],2.4)&c.occ
    lite=(c.a[neck]==np.array(q['bel'])).all(1);c.a[neck]=np.where(lite[:,None],q['bels'],q['s'])
    if not cat:
      m=ell(hx_*.5+bx*.5,by-3.9+sq*1.2,5.4,2.5,0,2.4)&c.occ;c.fill(m,COL);c.fill(m&(YY>by-2.5+sq*1.2),COLS)
      if not p['back']:c.px(bx+T,by-1+sq,(250,205,90));c.px(bx+T,by+sq,(215,160,60))
    head(c,cat,p,hx_,hy,b)
    if not p['back']:
      for s in paws:
        if s[1][1]<Y-11:fr(*s)
  elif mode=='side':
    hp=(X-6+p['hip'][0],Y-7.4+p['hip'][1]);so=(X+4.5+p['sho'][0],Y-7.8+p['sho'][1]-b*.2);hx_,hy=so[0]+4.4+p['hd'][0],so[1]-6+p['hd'][1];ff=p['f']
    F=lambda i,x:(X+x+ff[i][0],Y-1.4+ff[i][1])
    leg4(c,(hp[0]+1.8,hp[1]+1.6),F(1,-3.6),True);leg4(c,(so[0]+1.8,so[1]+1.6),F(3,7.4),True)
    a=(hp[0]-3,hp[1]-1)
    if cat:tailm(c,a,(hp[0]-8.5,hp[1]-2-tb*2),(hp[0]-6.5+ta*1.6,hp[1]-10-tb*2.5) if tb>-2 else (hp[0]-12,hp[1]+3+ta),True)
    else:tailm(c,a,(hp[0]-6,hp[1]-2),(hp[0]-6.5+ta*2.6,hp[1]-7-tb*2+abs(ta)*.6) if tb>-2 else (hp[0]-10,hp[1]+2.5+ta),False)
    mid=((hp[0]+so[0])/2,(hp[1]+so[1])/2);m=bez(hp,mid,so,4.1,4.2)
    c.g(m,l=bez((hp[0],hp[1]-2),(mid[0],mid[1]-2),(so[0]-1,so[1]-2),.8,.8))
    c.fill(bez((hp[0]+2,hp[1]+3.2),(mid[0],mid[1]+3.2),(so[0]+1,so[1]+2.4),.8,2)&m,q['bel'])
    if cat:
      for x in(-3,0.5,4):
        for j in range(3):c.px(hp[0]+x+j*.3+1,hp[1]-3.4+j+(so[1]-hp[1])*(x+3)/11,q['mk'],True)
    leg4(c,(hp[0]-.8,hp[1]+1.4),F(0,-7),False);leg4(c,(so[0]-.6,so[1]+1.6),F(2,4),False)
    neck=ell(hx_-.4,hy+1.6,7.4,6.4,p['tilt'],2.4)&c.occ;c.a[neck]=q['s']
    if not cat:
      m=ell(so[0]+2.6,so[1]-1.6,4.6,3.8,.5,2.2)&c.occ&(YY>hy+4);c.fill(m,COL)
    p={**p,'turn':p['turn'] if p['turn'] else .75};head(c,cat,p,hx_,hy,b)
  else: # curl
    br=math.sin(t/7)*.5
    m=ell(X-3,Y-4.9-br*.3,11.4,4.9+br*.4,0,2.4);c.g(m,l=ell(X-4,Y-7.6-br*.4,4.5,1.1,-.1,2))
    if cat:
      for x in(-9,-6,-3):
        for j in range(3):c.px(X+x+j*.4,Y-8.6+abs(x+5)*.25+j-br*.3,q['mk'],True)
    c.g(ell(X-8.5,Y-3.4,4,3.2,0,2.2),'b',None,'s','s')
    hx_,hy=X+6.5+p['hd'][0],Y-7.2+p['hd'][1]
    neck=ell(hx_-.8,hy+.6,9.4,6.8,p['tilt'],2.4)&c.occ;c.a[neck]=q['s'];head(c,cat,p,hx_,hy,b)
    # duoi quan ra truoc
    m=bez((X-13,Y-3),(X-7,Y+.4),(X+1.5+ta*.8,Y-1.6-abs(ta)*1.2),1.5,1.4);c.g(m);c.fill(m&(XX>X-.9),q['bel']);[c.px(X-8+k*3,Y-1+j,q['mk'],True) for k in(0,1) for j in(-1,0)] if cat else 0
  return c.done(bg,p['d'])
def bowl(im,x,full,y=0):
  c=L(CAT);c.q=dict(c.q,ol=(28,40,58));m=poly([(x-6,GY-4),(x+6,GY-4),(x+4.6,GY-1),(x-4.6,GY-1)])
  if full>0:
    f=ell(x,GY-4.6,4.8,2.1*full+.4,0,2)&(YY<GY-4);c.occ|=f;c.a[f]=FOOD;c.a[f&((XX+YY)%3==0)]=(200,135,80)
  c.occ|=m;c.a[m]=BOWL;c.a[m&(YY>GY-3)]=BOWLS;o=c.nb(c.occ);o[GY+1:]=False;im[o]=c.q['ol'];im[c.occ]=c.a[c.occ];return im
class PXs:
  def __init__(s,a):s.a=a
  def px(s,x,y,c):
    x,y=int(round(x)),int(round(y))
    if 0<=x<W and 0<=y<H:s.a[y,x]=c
