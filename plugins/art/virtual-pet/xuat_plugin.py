"""Xuat moi canh thanh dai webp trong suot cho plugin: <out>/<loai>/<canh>.webp (96 khung 92x60 xep doc) va scenes.js.

python3 xuat_plugin.py <thu muc art cua plugin> [--meta]
Moi canh ve hai lan, tren nen den va nen trang, de tinh lai do trong suot."""
import json,os,sys
from truong_thanh_canh import *
import be_nhi_gia_canh as B, ga_cu_cai_ca_canh as G3, meo_cho_canh as M, quai_vat_canh as Q0, vong_doi_canh as V
STAGES=('baby','kid','teen','adult','old')
OUT=dict(mon='monster',rad='food',sea='sea',dog='dog',cat='cat',ga='chicken')
# ---- mot dang bat ky cua mot moc: tra (anh, mat na)
def lagged(f,t):
  p=f(t);q=f(max(0,t-2));return p,max(-3,min(3,(p['y']+p['hd'][1]+p['sq']*5)-(q['y']+q['hd'][1]+q['sq']*5)))
def body(k,st,t,**p):
  """p: x,y,sq,lean,hd,tilt,turn,eye,open,brow,mouth,hands('rest'|'belly'|'up'|'wave'),ear,look"""
  hn=p.pop('hands','rest');mo=p.get('mouth','flat')
  if st=='baby':
    q=dict(eye=p.get('eye','n') if p.get('open',1)>.45 or p.get('eye','n')!='n' else 'c',mouth={'wavy':'flat','frown':'flat','O':'open','yell':'open'}.get(mo,mo),sq=p.get('sq',0.),look=p.get('turn',0.),ear=p.get('ear',0.)*.4)
    return bspr(k,p.get('x',46.),p.get('y',0.),**q)
  if st=='teen':
    s={a:p[a] for a in('eye','open','brow','turn','tilt','hd','pu','ear') if a in p};s['mouth']={'frown':'sad','yell':'yell','O':'O'}.get(mo,mo)
    s['sit']=min(1.,p.get('sq',0.)*1.6);s['l']='belly' if hn=='belly' else 'up' if hn=='up' else 'rest';s['r']='belly' if hn=='belly' else 'up' if hn in('up','wave') else 'rest'
    q=V.REAL[k](V.keys(k,[(0,s)]),0);q['x']=p.get('x',46.);return V.spr0(k,q,t)
  a={'kid':KID,'old':OLD,'adult':ADU}[st][k];h=dict(a['rest'])
  if hn=='belly' and k not in('dog','cat'):h=dict(lh=(-4.,a['by']),rh=(4.,a['by']),front=1)
  elif hn=='belly':h=dict(lh=(-3.,a['by']),rh=(3.,a['by']),front=1)
  elif hn=='up':h=dict(a['up'])
  elif hn=='wave':h['rh']=(a['up']['rh'][0]+S(t*.7)*1.6,a['up']['rh'][1]+S(t*.7)*1.4)
  base={**p,**h};base.setdefault('open',1.)
  if st=='adult':return spra(k,{**FX,**AB[k],**base},t)
  f={**F0,**base}
  if st=='kid':f['cane']=F0['cane']
  return sprf(k,int(st=='old'),f,t)
KID={k:dict(rest=B.KB[k],up=B.UP(k),by=-6.) for k in KIND}
OLD={k:dict(rest=B.OB[k],up=dict(lh=B.OB[k]['lh'],rh=(12.,-19.)),by=-9.) for k in KIND}
ADU={k:dict(rest=AB[k],up=AU[k],by=-9.) for k in KIND}
def key(ks,t):   # noi suy so va cap so, chu thi doi ngay
  cur={};st=[]
  for a,d in ks:cur={**cur,**d};st.append((a,cur))
  if t<=st[0][0]:return dict(st[0][1])
  for (a,p),(b,q) in zip(st,st[1:]):
    if a<=t<b:
      u=ez((t-a)/(b-a));return {n:(tween(p[n],q[n],u) if n in p and not isinstance(q[n],str) else p.get(n,q[n])) for n in q}
  return dict(st[-1][1])
# mieng cach dinh dau bao nhieu diem (de ngam nhiet ke)
MY=dict(baby=10,kid=12,adult=20,old=16)
def hungry(k,st):
  T=[(0,dict(open=1.,mouth='flat',hd=(0.,0.),sq=0.,turn=0.,hands='rest',ear=0.)),(10,dict(hands='belly',turn=.5,hd=(1.,1.),open=.8)),(16,dict(mouth='wavy')),(40,{}),(48,dict(turn=0.,hd=(0.,0.),open=1.1,mouth='frown',ear=.6)),(60,dict(sq=.35)),(84,{}),(92,dict(sq=0.,hands='rest',ear=0.,mouth='flat',open=1.))]
  def f(a,t):
    p=key(T,t);r=16<=t<40
    p['x']=46+(S(t*2.6)*.6 if r else 0)
    if t in(6,7,54,55,76,77):p['eye']='c'
    im,m=body(k,st,t,**p);bowl0(a,66);put(a,im,m)
    if r and t%2:rumble(a,t,46,49 if st in('baby','kid') else 46)
    if 52<=t<92:think(a,k,72,24,min(3,(t-52)//3+1))
    return a
  return f
def sick(k,st):
  T=[(0,dict(open=.55,mouth='wavy',sq=.35,hd=(0.,1.),ear=.8,turn=0.)),(18,dict(hd=(0.,-1.),mouth='O',eye='c')),(24,dict(hd=(1.4,2.4),mouth='open')),(31,dict(hd=(0.,1.),eye='n',mouth='wavy',open=.5)),(95,{})]
  def f(a,t):
    p=key(T,t);p['x']=46+S(t*2.7)*(.5 if t>34 or t<14 else 0)
    if t%40 in(5,6):p['eye']='c'
    im,m=body(k,st,t,**p);dark=im.sum(2)<190;j=tint(im,GRN,.3);j[dark]=im[dark];put(a,j,m)
    ty=topof(m,46);my=ty+MY[st]+(6 if k=='ga' and st!='baby' else 5 if k in('rad',) and st!='baby' else 0)
    if not 14<=t<34:thermo(a,49+S(t*2.7)*.4,min(my,GY-5),.55+.35*S(t/12)**2)
    if 24<=t<31:sneeze(a,52,min(my,GY-6),t-24)
    if t%24<14 and t>34:sweat(a,30,24+t%24*.7)
    return a
  return f
def sad(k,st):
  T=[(0,dict(open=.6,mouth='frown',sq=.4,hd=(0.,1.6),ear=.9,brow=-.6,turn=0.)),(12,{}),(20,dict(turn=-.8,hd=(-1.4,1.8))),(46,{}),(52,dict(eye='c',hd=(-1.,.2),mouth='flat')),(58,dict(hd=(-1.4,2.4),mouth='O')),(66,dict(eye='n',mouth='frown',turn=0.,hd=(0.,1.6))),(95,{})]
  def f(a,t):
    p=key(T,t)
    if t in(8,9,34,35,84,85):p['eye']='c'
    im,m=body(k,st,t,**p);put(a,im,m);c=PXs(a)
    if 58<=t<70:   # tho dai
      j=t-58
      for i in range(3):c.px(36-j*.9-i*2,46-i-j*.25,(205,215,235))
    if 24<=t<48:   # chong chong tren dau
      for i in range(3):
        if t-24>i*5:c.px(66+i*4,24,(190,198,220));c.px(67+i*4,24,(190,198,220));c.px(66+i*4,25,(190,198,220));c.px(67+i*4,25,(190,198,220))
    return a
  return f
def eggs(k,crack):
  def f(a,t):
    r=0.
    for s0,n,am in(((30,14,.09),(70,12,.07)) if not crack else ((6,14,.14),(30,14,.16),(52,12,.13),(74,16,.2))):
      if s0<=t<s0+n:r=am*S((t-s0)*1.7)*(1-(t-s0)/n*.4)
    egg(a,k,46,0,r,crack);return a
  return f
def mon6(f,fx):
  def g(a,t):
    c=C(a);p,l=lagged(f,t);rig.draw(c,p,t,l)
    if fx:fx(c,t)
    return c.a
  return g
def six(k):
  if k=='mon':
    return [mon6(f,fx) for f,fx in((Q0.idle,None),(Q0.walk,None),(Q0.eat,None),(Q0.pet,Q0.petfx),(Q0.sleepy,Q0.sleepfx),(Q0.sulk,Q0.sulkfx))]
  if k in('cat','dog'):return [(lambda a,t,f=f,fx=fx:M.frame(a,k=='cat',f,fx,t)) for _,f,fx in(M.CATS if k=='cat' else M.DOGS)]
  return [(lambda a,t,f=f,fx=fx:G3.frame3(a,k,f,fx,t)) for _,f,fx in G3.CELLS[k][1]]
def everyday(k,st):
  if st=='teen':return six(k)
  if st=='adult':return [f(k) for f in SC]
  return [f(k) for f in dict(B.AGE)[{'baby':'Bé','kid':'Nhí','old':'Già'}[st]]]
def dual(f,t):
  v=[f(np.full((H,W,3),u,'uint8'),t) for u in(0,255)];return v[0],(v[0]==v[1]).all(2)
def staged(make,k,st,pick):   # lon len / chet: canh goc ve con thieu nien, thay bang dang cua dung moc
  if st=='teen':return make(k)
  g=make(k)
  def f(a,t):
    V.spr=lambda k_,p,u:pick(k_,st,t,u,p)
    try:return g(a,t)
    finally:V.spr=V.spr0
  return f
def grow_pick(k,st,t,u,p):
  return body(k,st,t,**key([(0,dict(open=.6,mouth='flat',hd=(0.,0.),sq=0.,hands='rest')),(6,dict(eye='c',mouth='yell' if st!='baby' else 'open',hands='up' if st!='old' else 'rest',hd=(0.,-1.))),(18,{}),(24,dict(eye='n',open=.4,mouth='flat',hands='rest',hd=(0.,1.),sq=.4)),(40,{})],t))
def death_pick(k,st,t,u,p):
  if t<36 or (u==30 and t<48 and p.get('eye')=='c'):return body(k,st,min(t,30),**key([(0,dict(open=.5,mouth='flat',sq=.4,hd=(0.,1.),ear=.8)),(12,dict(mouth='smile')),(22,dict(eye='c',hd=(0.,2.4))),(40,{})],min(t,30)))
  j=t-36;return body(k,st,t,x=p['x'],eye='h' if j>12 else 'n',mouth='smile',hands='wave' if j>10 else 'rest')
V.spr0=V.spr;V.REAL=dict(V.POSE)
def scenes(k):
  o={'egg':eggs(k,0.),'egg-crack':eggs(k,.35),'hatch':V.hatch(k)}
  for st in STAGES:
    e=everyday(k,st)
    for n,f in zip(('idle','walk','eat','pet','sleep','special'),e):o[f'{st}-{n}']=f
    if st=='teen':o['teen-hungry'],o['teen-sick'],o['teen-dirty']=V.hungry(k),V.sick(k),V.dirty(k)
    else:o[f'{st}-hungry'],o[f'{st}-sick']=hungry(k,st),sick(k,st)
    o[f'{st}-sad']=sad(k,st)
    if st!='old':o[f'{st}-grow']=staged(V.grow,k,st,grow_pick)
    o[f'{st}-death']=staged(V.death,k,st,death_pick)
  return o
def render(f):
  fr=[]
  for t in range(N):
    v=[np.asarray(f(np.full((H,W,3),u,'uint8'),t)).astype(int) for u in(0,255)]
    al=255-(v[1]-v[0]).max(2).clip(0,255);al[al<8]=0
    rgb=np.where(al[...,None]>0,(v[0]*255/np.maximum(al,1)[...,None]).clip(0,255),0)
    fr.append(np.dstack([rgb,al]).round().astype('uint8'))
  return np.stack(fr)
def feet(f):   # tam ngang cua phan sat dat o mot khung
  xs=np.where(f[GY-22:GY-2,:,3]>200)[1];return int(round(float(np.median(xs)))) if len(xs) else 46
def loop(fr,lo,hi,n=14):   # doan [a,b) lap lai em nhat: khung b giong khung a nhat
  f=fr.astype(int);best=(1e18,lo,hi)
  for a in range(lo,hi-n):
    for b in range(a+n,hi+1):
      d=np.abs(f[a]-f[b]).sum()+np.abs(f[a+1]-f[min(b+1,N-1)]).sum()-(b-a)*400
      if d<best[0]:best=(d,a,b)
  return [best[1],best[2]]
SLEEP={'kid':(64,94),'old':(34,64),'mon/teen':(62,82)}   # doan ngu say, khong lan luc giat minh
META='--meta' in sys.argv   # chi tinh lai scenes.js tu anh da xuat
def job(a):
  out,k,n=a;d=f'{out}/{OUT[k]}';os.makedirs(d,exist_ok=True)
  if META:fr=np.array(Image.open(f'{d}/{n}.webp').convert('RGBA')).reshape(N,H,W,4)
  else:fr=render(scenes(k)[n]);Image.fromarray(fr.reshape(N*H,W,4),'RGBA').save(f'{d}/{n}.webp',lossless=True,quality=100,method=5,exact=False)
  m=dict(x=[feet(fr[t]) for t in (*range(0,N,8),N-1)])
  if n.endswith('-sleep'):m['loop']=loop(fr,*(SLEEP.get(f'{k}/{n[:-6]}') or SLEEP.get(n[:-6],(44,82))))
  if n.endswith('-grow'):m['loop']=loop(fr,46,74)
  return OUT[k],n,m
if __name__=='__main__':
  import multiprocessing as mp
  out=sys.argv[1];only=[a for a in sys.argv[2:] if a!='--meta'] or KIND
  jobs=[(out,k,n) for k in only for n in scenes(k)]
  with mp.get_context('fork').Pool() as pool:r=pool.map(job,jobs,chunksize=2)
  print(len(r),'canh')
  f=f'{out}/../scenes.js'
  o={}
  for k,n,m in r:o.setdefault(k,{})[n]=m
  with open(f,'w') as h:
    h.write('// File sinh tu dong boi plugins/art/virtual-pet/xuat_plugin.py, dung sua tay.\n// x: tam ngang cua thu tai khung 0, 8, 16, ..., 88, 95. loop: doan khung lap lai khi ngu.\nglobalThis.PetScenes = {\n')
    for k in o:
      h.write(f'  {k}: {{\n');[h.write(f'    {json.dumps(n)}: {json.dumps(o[k][n])},\n') for n in o[k]];h.write('  },\n')
    h.write('};\n')
