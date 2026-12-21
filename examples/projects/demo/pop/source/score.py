"""An original 14-bar miniature in F, generated at 48 kHz. No sampled media."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
from math import sin, cos, pi
import json,re
root=Path(__file__).resolve().parent
(root/'sounds').mkdir(exist_ok=True)
sr=48000
rng=np.random.default_rng(866)
beat=60/96
N=35*sr
music=np.zeros((N,2))
effects=np.zeros_like(music)
cues=[]
def clock(d):return np.arange(int(sr*d))/sr
def tone(n):return 440*2**((n-69)/12)
def sine(hz,t,phase=0):return np.sin(2*pi*hz*t+phase)
def attack(t,d):return 1-np.exp(-t/d)
def noise(t,lo,hi):
 v=sosfilt(butter(2,[lo,hi],fs=sr,btype='bandpass',output='sos'),rng.normal(size=len(t)))
 return v/(np.std(v)+.0001)
def add(dst,at,v,gain,pan=0):
 i=round(at*sr);n=min(N-i,len(v))
 if n<=0:return
 dst[i:i+n]+=v[:n,None]*gain*np.array([cos((1+pan)*pi/4),sin((1+pan)*pi/4)])
def tap(n,kind='bell',size=1):
 t=clock(1.32*size);f=tone(n)
 ratios={'bell':[(1,1,.36),(2.002,.23,.159),(3.01,.07,.105),(4.16,.07,.045)],'wood':[(1,1,.157),(3.92,.28,.045),(8.63,.058,.031)],'key':[(1,1,.32),(1.997,.18,.245),(4.02,.22,.084),(9.32,.043,.027)],'block':[(1,1,.073),(1.5,.36,.038),(3.05,.15,.019)]}
 a=sum(g*sine(f*k,t,.42*np.exp(-t/.004))*np.exp(-t/(d*size)) for k,g,d in ratios[kind])
 a+=.12*noise(t,1040,7000)*np.exp(-t/.008)
 return a*attack(t,.0016)*np.minimum(1,(t[-1]-t)*85)
def pluck(n,d):
 t=clock(d+.29);f=tone(n)
 p=2*pi*f*t-.31*np.exp(-t/.023)
 v=np.sin(p)+.47*np.sin(2*p)*np.exp(-t/.17)+.18*np.sin(3*p)*np.exp(-t/.13)+.09*np.sin(5*p)*np.exp(-t/.065)
 return v*attack(t,.006)*np.exp(-t/.39)*np.exp(-np.maximum(0,t-d)*25)
def tine(n,d):
 t=clock(d+.55);f=tone(n)
 v=sine(f,t,.45*np.exp(-t/.13)*sine(f*2,t))+.14*sine(2.002*f,t)
 return v*attack(t,.009)*np.exp(-t/.44-10*np.maximum(t-d,0))
def drum():
 t=clock(.36)
 return sine(58,t,-5.2*np.exp(-t/.016))*attack(t,.001)*np.exp(-t/.071)+.072*noise(t,450,5000)*np.exp(-t/.007)
def fx(time,label,v,g,pan=0):
 # A short unpitched attack distinguishes the pawl and middle letter from the same pitch in the chord.
 if (label=='ratchet' and abs(time-1.7)<.01) or (label=='letter' and abs(time-31.25)<.01):
  local=np.random.default_rng(542)
  z=clock(.055)
  knock=sosfilt(butter(2,[1450,6400],fs=sr,btype='bandpass',output='sos'),local.normal(size=len(z)))
  v[:len(z)]+=.96*knock*np.exp(-z/.015)*attack(z,.0003)
  g*=1.23
 at=round(time*60)/60
 name=f'sounds/{len(cues):02d}-{label}.wav'
 v=v/(np.max(abs(v))+.00001)*.88
 sf.write(root/name,v,sr,subtype='PCM_24')
 add(effects,at,v,g,pan)
 cues.append(dict(t=at,file=name,gainDb=round(20*np.log10(g),3),role={'ratchet':'click','running-rail':'texture','rush':'whoosh','fall':'whoosh','wink':'pop','peg':'pop','mallet':'click','letter':'pop'}.get(label,'impact'),event=label))
def springy(n,d=.4,rise=False):
 t=clock(d);f=tone(n)
 ph=2*pi*f*t+(-1 if rise else 1)*2*pi*.049*f*(1-np.exp(-t/.053))
 return (np.sin(ph)+.21*np.sin(2*ph))*np.exp(-t*6.3/d)*attack(t,.002)
def zipup(d):
 t=clock(d);u=t/d
 return (noise(t,390,4100)*.46+np.sin(2*pi*(130*t+540*t*t/d)))*np.sin(pi*u)**2
# Chords, bass line, brushes and staccato responses.
harmony=[(41,[57,60,64,67]),(38,[53,57,60,64]),(34,[53,57,60,62]),(36,[52,55,60,62]),
 (41,[53,57,60,67]),(38,[53,57,60,64]),(34,[53,57,62,65]),(36,[55,58,60,64]),
 (38,[53,57,60,64]),(34,[53,57,60,62]),(43,[53,58,62,65]),(36,[52,55,58,62]),(36,[53,55,58,62]),(41,[53,57,60,67])]
for bar,(rootn,chord) in enumerate(harmony):
 start=bar*4*beat
 intensity=[.58,.73,.99,1,.9,.92,.64,.63,1,1,.58,.68,.81,.48][bar]
 for b,n,d in [(0,rootn,.41),(1.52,rootn+7,.19),(2,rootn+12,.28),(3.28,rootn+7,.19)]:
  if bar==13 and b:continue
  add(music,start+b*beat,pluck(n,d),.231*intensity)
 for b in ([0] if bar==13 else [.02,1.003,2.56,3.018]):
  if bar in (0,10) and b>2: continue
  for j,n in enumerate(chord):
   add(music,start+b*beat+j*.009,tine(n,1.25 if bar==13 else .167),.061*intensity,[-.44,.35,-.15,.45][j])
 if bar==13:continue
 for b in [0,2,2.76]:
  if b>2 and bar%2==0:continue
  add(music,start+b*beat,drum(),.224*intensity)
 for b in (1,3):
  t=clock(.20);v=(.31*noise(t,780,5100)*np.exp(-t/.039)+.62*sine(202,t)*np.exp(-t/.043))*attack(t,.001)
  add(music,start+b*beat+.011,v,.155*intensity,.09)
 for b in range(8):
  if bar in (0,10) and not b%2:continue
  t=clock(.145)
  v=noise(t,5600,13300)*np.exp(-t/(.018+.009*(b%2)))*attack(t,.003)
  add(music,start+(b*.5+.037*(b%2))*beat,v,(.016 if b%2 else .009)*intensity,(-1)**b*.43)
# Pentatonic motif and its answer. The xylophone takes the lead in bars 7 and 8.
phrases=[
 [(0,72),(1,69),(1.5,72),(2.5,77),(3,79)],
 [(.5,81),(1.5,77),(2,74)],
 [(0,74),(.5,77),(1,81),(2,84),(3.5,81)],
 [(0,79),(1,76),(1.5,72),(2,74),(2.5,76),(3,79)],
 [(.5,81),(1.5,84),(2.5,81),(3.5,79)],
 [(.5,77),(1.5,74),(2.5,72),(3.5,69)],[],[],
 [(0,77),(.5,81),(2.5,84),(3,81)],
 [(0,77),(.5,74),(2,70),(2.5,72),(3.5,74)],
 [(0,70),(1,74),(2,77)],
 [(.5,76),(1,79),(1.5,82),(2,84)],[],
 [(0,77),(.5,81),(1,84)]]
for j,notes in enumerate(phrases):
 for k,(b,n) in enumerate(notes):
  at=(4*j+b)*beat+.018*(b%1!=0)
  add(music,at,tap(n,'bell',1.26 if j==13 else .91),.098 if j<12 else .081,.30*sin(2*k))
  add(music,at+.012,tap(n-12,'wood'),.061,-.17)
# Winding spring with individually pitched teeth.
for j in range(8):fx(.45+j*.25,'ratchet',tap(74+j%2*3,'block',.42),.092,.19)
fx(2.8,'lock',springy(62,.33),.162)
fx(4.13,'pop-out',springy(65,.62,True),.241)
fx(4.38,'rush',zipup(.62),.123)
t=clock(5)
roll=noise(t,130,450)*.23+noise(t,900,1700)*.028
for z in np.arange(-9.88,10,.76):
 k=round((z+10)*sr/4);v=tap(54+rng.uniform(0,3),'block',.4)
 nn=min(len(t)-k,len(v));roll[k:k+nn]+=v[:nn]*.83
fx(5,'running-rail',roll*np.minimum(1,t*9)*np.minimum(1,(5-t)*9),.106)
for j in range(4):fx(10+1.25*j,'dial',springy([72,69,65,62][j],.32),.19)
keys=json.loads(re.search(r'const keyFrames=(\[[\d,]+\])',(root/'scene.mjs').read_text())[1])
for j,k in enumerate(keys):
 fx(15+k/60,'mallet',tap([65,69,72,74,76,79,82,84][j],'key',1.23),.225,.38*sin(j*1.55))
for j in range(4):
 time=20.625+1.25*j
 fx(time,'peg',springy([57,62,65,70][j],.37),.196,(-1)**(j+1)*.15)
 for k in range(3):
  add(music,time+(k+1)*beat/4,tap([69,72,77,81,84,89][k+j],'wood',.74),.061,.6*sin(k+j))
fx(25.42,'fall',zipup(.86)[::-1],.092)
fx(26.875,'catch',springy(54,.36),.253)
fx(28.11,'wink',tap(88,'bell',.74),.117)
fx(29.125,'toss',springy(67,.53,True),.21)
fx(29.32,'rush',zipup(.67),.137)
for i,n in enumerate([65,67,72,77]):
 fx(30.625+i*.625,'letter' if i<3 else 'stop',tap(n,'key',1.22),.236,(i-1.5)*.18)
fx(33.125,'rebound',springy(81,.26),.131,.24)
fx(33.515,'settle',tap(89,'bell',.84),.104,.30)
t=clock(1.475)
add(music,33.515,(sine(tone(77),t)+.41*sine(tone(84),t))*attack(t,.045)*np.exp(-t/.65),.053,-.08)
# Short stereo room with a soft tail and no pre-echo.
dry=effects+music
out=dry.copy()
for c in range(2):
 t=clock(.83)
 ir=noise(t,200,6300)*np.exp(-t*7.9)*attack(t,.011)
 ir[:round(.018*sr)]=0
 ir*=.175/np.linalg.norm(ir)
 out[:,c]+=fftconvolve(dry[:,c]*.77+dry[:,1-c]*.23,ir)[:N]
out=np.tanh(out*1.87)*.83
out[-sr:]*=(.5+.5*np.cos(np.linspace(0,pi,sr)))[:,None]
sf.write(root/'mix.wav',out,sr,subtype='PCM_24')
sf.write(root/'effects.wav',effects,sr,subtype='PCM_24')
(root/'cues.json').write_text(json.dumps({'fps':60,'cues':cues},indent=2))
print(len(cues),'synthesized cues, sample peak',np.max(np.abs(out)))
