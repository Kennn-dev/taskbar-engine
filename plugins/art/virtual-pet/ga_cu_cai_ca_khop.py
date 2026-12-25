"""Khung ga, do an (cu cai), bien sau. Ga va cu cai: dau lien than, than uon theo truc hong -> dau. Bien sau: dau + than nho."""
from meo_cho_khop import *
GA=P(ol='#56231e',inn='#c9893a',b='#fcdc58',l='#fff09a',s='#f0a848',comb='#c23340',combs='#86202f',beak='#e58d36',beaks='#ad5426',leg='#dd8f3c',legs='#a8592b',eye='#451818',bel='#feee8c',bels='#f6c95a')
RAD=P(ol='#4f3933',inn='#b08a72',b='#fdebbd',l='#fffae3',s='#e2bd98',leaf='#78b562',leafl='#a9d580',leafs='#43734f',eye='#43222c',bel='#fdebbd',bels='#e2bd98')
SEA=P(ol='#123f60',inn='#287f95',b='#68d3d9',l='#a4efec',s='#3c9fb2',bel='#e0f8f6',bels='#a9dbe2',eye='#103858')
B=dict(x=46.,y=0.,d=1,sq=0.,lean=0.,hd=(0.,0.),tilt=0.,turn=0.,eye='n',open=1.,pu=(0.,0.),brow=0.,mouth='flat',lh=(-10.,-7.),rh=(10.,-7.),lf=(-3.6,0.),rf=(3.6,0.),top=0.,fold=0.,perk=0.,tail=0.,blush=0,back=0,puff=0.,gill=0.,flower=0.,legs=1)
def pose3(keys,t):
  st=[];cur=dict(B)
  for k in keys:cur={**cur,**k[1]};st.append((k[0],cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=(t-a)/(b-a);u=u*u*(3-2*u)
      return {k:(p[k] if k in('d','eye','mouth','blush','back','legs') else tween(p[k],q[k],u)) for k in q}
  return dict(st[-1][1])
def rbez(a,e,b,rf,n=16):
  m=np.zeros((H,W),bool)
  for i in range(n+1):
    u=i/n;x=(1-u)**2*a[0]+2*u*(1-u)*e[0]+u*u*b[0];y=(1-u)**2*a[1]+2*u*(1-u)*e[1]+u*u*b[1];r=rf(u);m|=(XX-x)**2+(YY-y)**2<=r*r
  return m
def face(c,kind,p,ro,T):
  q=c.q;K_=q['eye'];o=T*2.6;sp=4.9 if kind!='sea' else 4.8;ey0={'ga':-1.2,'rad':-.6,'sea':-.4}[kind]
  for sd in(-1,1):
    far=abs(T)>.5 and sd*T>0;w=2 if far else 3;st=p['eye'];op=p['open']
    if st=='w':st='h' if sd>0 else 'n'
    ex,ey=ro(sd*sp+o,ey0);ex=int(round(ex-(w-1)/2+p['pu'][0]*.9));ey=int(round(ey-1.5+p['pu'][1]));px=lambda x,y,k:c.px(x,y,k,True)
    if st=='h':
      for i in range(-1,w+1):px(ex+i,ey+(1 if 0<=i<w else 2),K_)
    elif st=='c' or op<.2:
      for i in range(-1,w+1):px(ex+i,ey+(3 if 0<=i<w else 2),K_)
    elif st=='x':
      for i in range(3):px(ex+i,ey+i,K_);px(ex+i,ey+2-i,K_)
    else:
      cut=int(round((1-min(op,1))*4));big=1 if op>1.1 else 0;W_=w+big
      for j in range(cut-big,4):
        for i in range(W_):px(ex+i,ey+j,K_)
      if kind!='rad' and not far:   # long trang o phia ngoai
        x=ex-1 if sd<0 else ex+W_
        for j in range(max(cut,1),4):px(x,ey+j,EYEW)
      px(ex+(0 if p['pu'][0]<=.3 else w-1),ey+cut-big+(0 if big else 0),WHT)
      if big:px(ex+W_-1,ey+2,WHT)
      br=p['brow']
      if cut or br>.3:
        for i in range(-1,W_+1):
          u=(i-(W_-1)/2)*-sd;y=ey+max(cut-1,-1)+(u*br*.7 if br>0 else 0);px(ex+i,round(y),K_)
          if br>.3:
            for yy in range(ey-1,int(round(y))):px(ex+i,yy,q['b'])
    if p['brow']<-.2 or (st in'hc' and p['brow']>.3):
      for i in range(3):
        u=(i-1)*-sd;px(ex+i,ey-2.3+u*p['brow'],q['inn'])
  if p['blush']:
    for sd in(-1,1):
      for i in(0,1):c.px(*ro(sd*7.3+o*.4+i-.5,3),(242,140,130),True)
  m=p['mouth']
  if kind=='ga':
    bx,by=ro(o*2,2.4);bx,by=int(round(bx)),int(round(by));op={'flat':0,'open':2,'yell':4,'O':1,'smile':0,'frown':0}.get(m,0)
    dd=1 if T>.3 else -1 if T<-.3 else 0
    if op:
      for j in range(op+1):
        for i in range(-1-(op>2),2+(op>2)):c.px(bx+i+dd,by+1+j,RED if j<op else q['beaks'],True)
      if op>1:c.px(bx+dd,by+op,TNG,True)
    for j,hw in enumerate((1,2,1) if not op else (1,2)):
      for i in range(-hw,hw+1):c.px(bx+i+(dd if j else 0),by-1+j,q['beak'] if (i<hw and j<2) else q['beaks'])
    c.px(bx-1,by-1,(252,190,110))
    if not op:
      for i in(-1,0,1):c.px(bx+i+dd,by+1,q['beaks'])
    return
  mx,my=ro(o*1.15,4.4 if kind=='sea' else 4.2);mx,my=int(round(mx)),int(round(my));px=lambda x,y,k:c.px(mx+x,my+y,k,True)
  L_={'flat':((-1,0),(0,0),(1,0)),'smile':((-3,-1),(-2,0),(-1,0),(0,0),(1,0),(2,0),(3,-1)),'smirk':((-2,0),(-1,0),(0,0),(1,0),(2,-1),(3,-1)),'frown':((-2,1),(-1,0),(0,0),(1,0),(2,1)),'wavy':((-3,0),(-2,1),(-1,0),(0,1),(1,0),(2,1),(3,0)),'chew':((-1,0),(0,1),(1,0))}
  if m in L_:
    for x,y in L_[m]:px(x,y,K_)
  elif m=='grin':   # cuoi khoe rang
    for x in range(-5,6):px(x,-2 if abs(x)==5 else -1,K_)
    for x in range(-4,5):px(x,0,WHT)
    for x in range(-3,4):px(x,1,WHT if x%2 else (190,215,225))
    for x in range(-3,4):px(x,2,K_)
    px(-4,1,K_);px(4,1,K_)
  elif m in('open','O','yawn'):
    r={'open':(2.8,2),'O':(1.3,1.5),'yawn':(2.6,2.7)}[m];mm=ell(mx,my+.3,*r,0,2)&c.occ;c.fill(mm,RED)
    if m!='O':c.fill(mm&(YY>my+.8),TNG)
def draw3(bg,kind,p,t):
  c=L(dict(ga=GA,rad=RAD,sea=SEA)[kind]);q=c.q;b=math.sin(t/6.2)*.5;X=p['x'] if p['d']>0 else 92-p['x'];Y=GY+p['y'];sq=p['sq'];T=p['turn'];bk=p['back']
  hands=[(X+p['lh'][0],Y+p['lh'][1]),(X+p['rh'][0],Y+p['rh'][1])];feet=[(X+p['lf'][0],Y+p['lf'][1]),(X+p['rf'][0],Y+p['rf'][1])]
  far=None if abs(T)<.5 or bk else (1 if T>0 else 0)
  if kind=='sea':
    hip=(X+p['lean']*.4,Y-8+sq*2.6);hc=(X+p['lean']*1.3+p['hd'][0],Y-17.6+sq*4.4+p['hd'][1]-b*.5);th=p['tilt'];sh=[(hip[0]-4.4+T*.5,hip[1]-2.4),(hip[0]+4.4+T*.5,hip[1]-2.4)]
  else:
    hip=(X+p['lean']*.3,Y-(11.4 if kind=='ga' else 11)+sq*3.4);hc=(X+p['lean']+p['hd'][0],Y-(18.6 if kind=='ga' else 18.8)+sq*5.3+p['hd'][1]-b*.6)
    th=math.atan2(hc[0]-hip[0],max(.01,hip[1]-hc[1])) if hip[1]>hc[1] else math.copysign(math.pi/2+math.atan2(hc[1]-hip[1],abs(hc[0]-hip[0])),hc[0]-hip[0]);th=th*.8;th=(max(-.75,min(.75,th)) if kind=='ga' else th)+p['tilt']
    s_=8.2 if kind=='ga' else 7.8;sh=[(hip[0]-s_+T,hip[1]-2.6+(0 if kind=='ga' else -1)),(hip[0]+s_+T,hip[1]-2.6+(0 if kind=='ga' else -1))]
  ro=lambda x,y:(hc[0]+x*math.cos(th)-y*math.sin(th),hc[1]+x*math.sin(th)+y*math.cos(th))
  def arm(i,dark=False):
    sd=-1 if i==0 else 1;a,h=sh[i],hands[i];dx,dy=h[0]-a[0],h[1]-a[1];d=math.hypot(dx,dy);mx_=12.5 if kind=='ga' else 11
    if d>mx_:h=(a[0]+dx*mx_/d,a[1]+dy*mx_/d);d=mx_
    k=max(0,8-d)*.55+.4;e=((a[0]+h[0])/2+sd*k,(a[1]+h[1])/2+k*.2);skip=(XX-a[0])**2+(YY-a[1])**2<=3.2**2
    if kind=='ga':
      m=rbez(a,e,h,lambda u:2.5+.5*math.sin(u*3)-1.1*u);c.g(m,'s' if dark else 'b',None,'inn' if dark else 's','inn',skip)
      if not dark:c.fill(m&((XX-h[0])**2+(YY-h[1])**2<=2.3**2),q['s'])
    else:
      m=rbez(a,e,h,(lambda u:2.1-.3*u) if kind=='rad' else (lambda u:1.6+.5*u+.5*p['puff']*math.sin(u*3)));c.g(m,'s' if dark else 'b',None if dark else ell(a[0]*.5+h[0]*.5-.7,a[1]*.5+h[1]*.5-.7,1.2,1.4),'inn' if dark else 's','inn',skip)
  # duoi
  if kind=='ga':
    for k,(dx,dy) in enumerate(((5.5,-8),(8.5,-4.6),(7,-.8))):
      a=(hip[0]+5.5-T*3,hip[1]-.5);w=p['tail'];m=rbez(a,(a[0]+dx*.8,a[1]+dy*.3),(a[0]+dx+w*.6,a[1]+dy-w),lambda u:1.5+.5*math.sin(u*3.1));c.g(m,('b','s','b')[k])
  elif kind=='sea':
    w=p['tail'];a=(hip[0]+3-T*5,hip[1]+3);e=(a[0]+6,a[1]+2.4);z=(a[0]+9.6,a[1]-1+w);c.g(rbez(a,e,z,lambda u:2.3-1.1*u))
    c.g(poly([(z[0]-1.5,z[1]+.5),(z[0]+2.4,z[1]-5.6),(z[0]+3.4,z[1]-1),(z[0]+6,z[1]+.4),(z[0]+3,z[1]+2.8)]),'b',None,'s','inn')
  # chan
  if p['legs']:
    for i in(0,1):
      sd=-1 if i==0 else 1;f=feet[i];dk=i==far
      if kind=='ga':
        m=cap((hip[0]+sd*3,hip[1]+6),(f[0],f[1]-1.4),1.0)|((np.abs(XX-f[0]-T*.9)<=2.6)&(YY>f[1]-1.9)&(YY<=f[1]-.1));c.g(m,'legs' if dk else 'leg',None,'legs','legs')
        for k in(-2,0,2):c.px(f[0]+T*.9+k*1.0,f[1]-1,q['legs'] if k else (250,185,95),True)
      elif kind=='rad':
        m=cap((hip[0]+sd*3.8,hip[1]+4.6),(f[0]+sd*.4,f[1]-1.6),3.2,1.5)&(YY<=f[1]);c.g(m,'s' if dk else 'b',None,'s','inn');c.fill(m&(YY>f[1]-3),q['s' if not dk else 'inn'])
      else:
        m=(cap((hip[0]+sd*2.7,hip[1]+3.4),(f[0],f[1]-2),2.3,2)|((np.abs(XX-f[0]-T*.7)<=2.5)&(YY>f[1]-2.6)))&(YY<=f[1]-.4);c.g(m,'s' if dk else 'b',None,'inn' if dk else 's','inn')
  if far is not None:arm(far,True)
  hi=[i for i in(0,1) if i!=far and p[('lh','rh')[i]][1]<-12]
  if kind=='sea':
    body=ell(hip[0],hip[1],5.7+sq*.8,5.2-sq*.7,0,2.6)
    c.g(body,l=ell(hip[0]-3.6,hip[1]-1,1.2,3),inn=None if far is None else 'inn')
    if not bk:c.fill(ell(hip[0]+T*1.4,hip[1]+.6,3.8+p['puff']*.6,3.4,0,2.5)&c.occ,q['bel'])
    for i in(0,1):
      if i!=far and i not in hi:arm(i)
    neck=ell(hc[0],hc[1]+1.4,8.4,7.4,th,2.4)&c.occ;lt=(c.a[neck]==np.array(q['bel'])).all(1);c.a[neck]=np.where(lt[:,None],q['bels'],q['s'])
    for sd in(-1,1):   # mang xoe
      k=1-.45*T*sd
      if k<.65:continue
      g=p['gill']*.7;R=lambda x,y:ro(sd*(7.6+x*k),y+.4)
      m=poly([R(-.6,-3.6),R(3.4+g*.4,-5.6-g),R(3.2,-3),R(6+g*.6,-1.8-g*.4),R(3.9,-.4),R(5.8+g*.6,2+g*.5),R(2.8,1.9),R(2.8+g*.4,4.6+g),R(-.6,3)]);c.g(m,'b',None,'s','inn')
      for x,y in((1.8,-3),(2.6,-.6),(1.8,1.8)):c.px(*R(x,y),q['s'],True);c.px(*R(x+1,y*1.25),q['s'],True)
    lag=p['top'];c.g(poly([ro(-2.4+T,-6),ro(-.8+T-lag*.4,-9.6),ro(1.2+T*.3-lag,-13.2),ro(2+T-lag*.3,-9),ro(2.6+T,-6)]),'b',None,'s','inn')
    hm=ell(hc[0],hc[1],9.2+p['puff']*.4,7.3,th,2.4);c.g(hm,l=ell(*ro(-3+T,-3.6),4,1.8,th,2))
    for y in(-7,-6,-5):c.px(*ro(T*1.3,y),q['s'],True)
    c.px(*ro(T*1.3+1,-6),q['s'],True)
  else:
    top_r=8.3 if kind=='ga' else 8.1;bot=8.5 if kind=='ga' else 7.9;mid=((hip[0]+hc[0])/2,(hip[1]+hc[1])/2)
    if kind=='ga':   # mao
      l=p['top']
      for (x,h,r),col in zip(((2.8,9.4,1.9),(.4,11.2,2.1),(-1.6,9.6,1.5)),('combs','comb','comb')):c.g(cap(ro(x+T,-6.5),ro(x+T-l*(.8 if h>11 else .5),-h),r+.3,r-.5),col,None,'combs','combs')
    else:   # la
      for sd in(-1,1):
        l=p['top'];pk=p['perk'];fo=p['fold'];r0=ro(T,-7.2);e=ro(sd*(4.5+fo*3)+T,-12.6-pk*2.4+fo*1.5);z=ro(sd*(10.4-pk*2.4-fo*.2)+T-l,-8.6-pk*4.4+fo*9+abs(l)*.3)
        if fo<.35:
          m=rbez(r0,e,z,lambda u:.9+2.2*math.sin(min(1,u*1.05)*3.1)**.8 if u<.97 else .8);c.g(m,'leaf',None,'leafs','leafs');c.fill(m&rbez(r0,(e[0],e[1]-.8),(z[0],z[1]-.6),lambda u:.9),q['leafl'])
    body=bez(hip,mid,hc,bot+sq*.8+p['puff']*.5,top_r)|ell(hip[0],hip[1]+.8,bot+.7+sq*.9,7.2-sq*.8,0,2.4)
    if kind=='rad':body|=ell(hc[0],hc[1]+.6,8.4,7.4,th,2.7)
    c.g(body,inn='inn')
    hl=ell(*ro(-3+T,-3.4),4,2.2,th,2);c.fill(hl&body,q['l'])
    if kind=='ga':
      if not bk:c.fill(ell(hip[0]+T*2,hip[1]+1,6,5,0,2.2)&body,q['l'])
      low=body&~ell(hip[0]+T*.5,hip[1]-1.4,9.6+sq,8,0,2.3)&(YY>hip[1]+1)&(np.abs(XX-hip[0])<9.6+sq);c.fill(low,q['s'])
    else:
      low=body&~ell(hip[0]-.6,hip[1]-2,8.6+sq,8.2,0,2.5)&(YY>hip[1])&(np.abs(XX-hip[0])<9+sq);c.fill(low,q['s'])
      for x,y,n in((-7,2.5,2),(5.2,6,3),(-6,7.4,2)):
        for k in range(n):c.px(hip[0]+x+k,hip[1]+y-6,q['s'],True)
      for x,y in((-1,-7),(0,-7),(1,-7),(0,-6)):c.px(*ro(x+T,y),q['leafs'] if y>-7 else q['leaf'],True)
  if not bk:face(c,kind,p,ro,T)
  if kind=='sea':
    for i in hi:arm(i)
  if kind!='sea':
    for i in(0,1):
      if i!=far:arm(i)
  if kind=='rad' and p['fold']>=.35:   # la rem xuong nhu chan
    for sd in(-1,1):
      fo=p['fold'];r0=ro(T,-7.4);e=ro(sd*8.4,-10.4);z=ro(sd*(8.6-fo*4.2),-6+fo*7.5);m=rbez(r0,e,z,lambda u:1+2.3*math.sin(min(1,u*1.02)*2.7)**.8);c.g(m,'leaf',None,'leafs','leafs');c.fill(m&rbez(r0,(e[0],e[1]-.8),(z[0]-.6,z[1]-1),lambda u:.8),q['leafl'])
  if p['flower']>.2:
    fx,fy=ro(T,-9.6);fx,fy=round(fx),round(fy)+.4;r=p['flower']
    for k in range(5):
      an=k*1.257-1.57;c.g(ell(fx+2.3*r*math.cos(an),fy-1.6+2.3*r*math.sin(an),1.5*r,1.5*r,0,2),(250,170,195),None,None,None)
    c.px(fx,fy-1.6,(255,220,90));c.px(fx+1,fy-1.6,(255,220,90))
  return c.done(bg,p['d'])
