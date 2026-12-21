// Time is in seconds on the presentation clock. Keep the first target
// crossing explicit: it is the contact for sound and dependent states.
function tail(u:number){
  const x=Math.max(0,Math.min(1,(u-2.08)/.76));
  return 1-x*x*(3-2*x);
}
export const damping={playful:.55,precise:.68,heavy:.76} as const;
export function land(time:number,start:number,contact:number,zeta:number=damping.playful){
  if(!(contact>start&&zeta>=.5&&zeta<1))throw new Error('Invalid spring contact or damping ratio');
  const phaseTime=(time-start)/(contact-start);
  // Preserve velocity through first contact, then shorten the settling
  // phase. Accelerating this clock leaves the peak travel unchanged.
  const u=phaseTime+2.6*Math.max(0,phaseTime-1)**2;
  if(u<=0)return 0;
  if(u>=3||u===1)return 1;
  const q=zeta/Math.sqrt(1-zeta*zeta);
  const phase=(Math.PI/2+Math.atan(q))*u;
  return 1-tail(u)*Math.exp(-q*phase)*(Math.cos(phase)+q*Math.sin(phase));
}

// Signed travelling pressure: one compression, a smaller recoil, then rest.
// A smooth attack at the origin avoids a velocity kick on the parent.
export function pressure(elapsed:number,halfPeriod=.105){
  if(!(halfPeriod>0))throw new Error('Expected positive half-period');
  const u=elapsed/halfPeriod;
  if(u<=0||u>=3)return 0;
  return 2.18*Math.sin(Math.PI*u)*Math.exp(-1.55*u)*(1-Math.exp(-9*u))*tail(u);
}
export function squash(elapsed:number,amount=.085){
  const x=1+amount*pressure(elapsed);
  return {x,y:1/x};
}
