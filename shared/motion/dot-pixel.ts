// Local output units. Sample absolute presentation seconds, including on reverse seeks.
type Point={x:number;y:number};
type Mark=Point&{size:number};
export type Ink='dot'|'pixel';
const smooth=(t:number)=>{const u=Math.max(0,Math.min(1,t));return u*u*(3-2*u)};
const finite=(...xs:number[])=>xs.every(Number.isFinite);

// A finite wave on fixed cell centres. Reserve space around the glyph, even at peak.
export function contactField(ink:Ink,pitch=15,clear=54,extent=110) {
  if(!finite(pitch,clear,extent)||pitch<=0||clear<0||extent<clear+pitch||extent/pitch>32)
    throw RangeError('Invalid field dimensions');
  const cells:(Point&{phase:number})[]=[];
  const n=Math.floor(extent/pitch);
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){
    const x=i*pitch,y=j*pitch;
    const d=ink==='dot'?Math.hypot(x,y):Math.max(Math.abs(x),Math.abs(y))+.24*Math.min(Math.abs(x),Math.abs(y));
    if(Math.hypot(x,y)<clear+pitch*.48||d>extent)continue;
    cells.push({x,y,phase:(d-clear)/(extent-clear)});
  }
  return (age:number):Mark[]=>{
    if(!Number.isFinite(age))throw RangeError('Invalid age');
    if(age<=0||age>=.68)return [];
    const marks:Mark[]=[];
    for(const {x,y,phase} of cells){
      const local=age-.138*phase;
      const size=pitch*.64*(1-.43*phase)*smooth(local/.079)*(1-smooth((local-.12)/.42));
      if(size>0)marks.push({x,y,size});
    }
    return marks;
  };
}

// The head flies a parabola. Sample its actual past path and absorb the tail at contact.
export function hop(from:Point,to:Point,lift:number,duration:number,diameter=31){
  if(!finite(from.x,from.y,to.x,to.y,lift,duration,diameter)||duration<=0||lift<0||diameter<=0)
    throw RangeError('Invalid hop');
  const at=(u:number)=>({x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u-4*lift*u*(1-u)});
  return (age:number):Mark[]=>{
    if(!Number.isFinite(age))throw RangeError('Invalid age');
    const u=age/duration;
    if(u<0||u>1)return [];
    const out:Mark[]=[];
    for(let i=0;i<=6;i++){
      const lag=i*Math.min(.023/duration,.048)*smooth((1-u)/.11);
      if(u<lag)break;
      const p=at(u-lag);
      const size=diameter*(1-.147*i)*(i?smooth(u/.12)*smooth((1-u)/.1):1);
      const prev=out.at(-1);
      if(size>0&&(!prev||Math.hypot(prev.x-p.x,prev.y-p.y)>.37*prev.size))out.push({...p,size});
    }
    return out;
  };
}

// A determinate progress row. Partial fill is continuous within the current cell.
export function pixelRow(progress:number,count:number){
  if(!Number.isSafeInteger(count)||count<1||count>512||!Number.isFinite(progress))throw RangeError('Invalid row');
  return Array.from({length:count},(_,i)=>Math.max(0,Math.min(1,progress*count-i)));
}
