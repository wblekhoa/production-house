"""BLOOM. D major, fourteen bars. Original arrangement with the oscillator toolkit from POP, generated at 48 kHz. No sampled media."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
from math import sin, cos, pi
import json
root=Path(__file__).resolve().parent
(root/'sounds').mkdir(exist_ok=True)
sr=48000
rng=np.random.default_rng(2311)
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
 # Tiny independent clay transients, aligned with the first frame of contact.
 if label!='rush':
  z=clock(.064)
  v[:len(z)]+=.47*noise(z,880,4900)*np.exp(-z/.011)*attack(z,.00034)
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
# D6/9, Bm7, Gmaj9, A13. Short picked answers and brushed offbeats.
D=(38,[54,57,62,64,71])
B=(35,[54,57,62,66])
G=(43,[55,59,62,69])
A=(33,[55,61,64,66])
Em=(40,[55,59,62,66])
bars=[D,B,G,A,D,B,Em,A,G,D,Em,A,G,D]
def reed(n,d):
 t=clock(d+.22)
 p=2*pi*t*tone(n)+.22*sine(5.6,t)*attack(t,.145)
 return (np.sin(p)+.136*np.sin(2*p)+.04*np.sin(3*p)+noise(t,1550,3100)*.033)*attack(t,.021)*np.exp(-t*.82-19*np.maximum(0,t-d))
motif=[[74,78,81,83],[81,78,76,74],[71,74,78,81],[76,73,69,71],
       [74,78,81,86],[83,81,78,74],[71,76,78,79],[81,79,76,73],
       [74,78,79,83],[81,78,76,74],[76,79,83,86],[85,81,79,76],[83,81,79,78],[74,81,86,90]]
for j,(rootn,chord) in enumerate(bars):
 start=j*4*beat
 power=[.55,.8,.92,1,.76,.76,.86,.94,.8,1,.46,.79,.99,.71][j]
 for k,(b,n,d) in enumerate([(0,rootn,.5),(1.34,rootn+12,.12),(2,rootn+7,.34),(3.5,rootn+12,.18)]):
  if j==13 and k:continue
  add(music,start+b*beat,pluck(n,d),.205*power)
 for b in ([0] if j==13 else [0,1.52,2.54,3.18]):
  for k,n in enumerate(chord):
   add(music,start+beat*b+.016*k,tine(n,1.77 if j==13 else (.56 if not b else .12)),.058*power,.43*(-1)**k)
 for k,n in enumerate(motif[j]):
  at=start+beat*([.54,1.06,2.03,2.56] if j%2==0 else [.02,.54,1.21,2.07])[k]
  if j in (2,3,6,10):
   add(music,at,tap(n-12,'wood',.72),.061,.32)
  elif j in (1,5,9,12):
   add(music,at,reed(n,[.21,.29,.136,.46][k]),.105,.18)
  else:
   add(music,at,tap(n,'bell',1.34 if j==13 else .74),.084,-.28)
   add(music,at+.008,pluck(n-12,.15),.052,.25)
 if j in (10,13):continue
 for b in [0,2,2.75] if j%2 else [0,2]:
  add(music,start+beat*b,drum(),.211*power)
 for b in [1,3]:
  t=clock(.165)
  swish=(noise(t,700,4600)*.42+.58*sine(227,t))*np.exp(-t/.041)*attack(t,.002)
  add(music,start+b*beat+.014,swish,.137*power,.11)
 for b in range(8):
  t=clock(.166)
  v=noise(t,6800,14300)*np.exp(-t/(.014+.017*(b%2)))*attack(t,.002)
  add(music,start+beat*(.5*b+.046*(b%2)),v,.018*power,(-1)**b*.37)
# Presentation times follow each collision and stop-motion landing in scene.mjs.
fx(.68,'wink',springy(83,.24,True),.109)
for k,t in enumerate([1.875,2.95,3.78,4.42]):
 fx(t,'seed',springy([57,62,66,69][k],.37),.175)
fx(4.47,'rush',zipup(.51),.083)
for k,n in enumerate([59,62,66,69,73,76,81,85]):
 fx(5+.625*k,'step',tap(n,'wood',1.19),.215,.32*sin(k*1.94))
for k,t in enumerate([0,.625,1.25,1.875,2.5,3.125,3.75,4.23333,4.61667,4.91667]):
 fx(10+t,'spin',springy([69,74,78,81,83,81,74,71,66,62][k],.285),.173-.006*k,.38*sin(k*1.047))
for k,t in enumerate([.28,.91,1.25,1.82,2.19,2.79,3.15]):
 fx(15+t,'brick',tap([52,55,59,62,67,69,73][k],'block',1.29),.212,(-1)**k*.27)
for k,t in enumerate([3.35,3.54,3.73,4.08,4.8]):
 fx(15+t,'stud',springy([73,76,81,69,64][k],.257,True),.124)
for k,n in enumerate([59,62,67,71,74]):
 fx(20+np.ceil((.67+k*.608)*12)/12,'stem',springy(n,.37,True),.174,(-1)**k*.18)
fx(24.14,'rush',zipup(.861),.079)
for k,n in enumerate([64,67,71,74,76,79,83,86,88,90]):
 fx(25+np.ceil((.392+.155*k)*12)/12,'petal',tap(n,'key',.66),.148,-.47*sin(k*.628))
fx(27.4,'wink',springy(81,.24,True),.128)
for k,n in enumerate([67,71,74,78,79,83]):
 fx(30+np.ceil((.23+k*.27)*12)/12,'garden',tap(n,'wood',.84),.159,(-1)**k*.45)
fx(32.12,'title',tap(74,'key',1.14),.201)
fx(33.7,'wink',springy(86,.31,True),.113)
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
