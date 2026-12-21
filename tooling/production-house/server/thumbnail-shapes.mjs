// PH-UI-001 · Original illustrations. Only author-controlled drawing instructions enter SVG.
// The palettes here are artwork, independent of the app chrome and the user's theme.
export const ink='#141521',milk='#fff8e8',red='#ff4b34',gold='#ffce38',blue='#304cf5',mint='#83efc4',lilac='#c9b6ff',pink='#ff79ac';
export const repeat=(n,paint)=>Array.from({length:n},(_,i)=>paint(i)).join('');
export const group=(transform,art,opacity=1)=>`<g transform="${transform}" opacity="${opacity}">${art}</g>`;
export const at=(x,y,art,angle=0,scale=1)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,art);
export const rect=(x,y,w,h,c,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
export const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
export const path=(d,c)=>`<path d="${d}" fill="${c}"/>`;
export const line=(d,c,w=3)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const text=(v,x,y,size,color=ink,face='Arial, sans-serif',weight=900)=>`<text x="${x}" y="${y}" font-family="${face}" font-weight="${weight}" font-size="${size}" text-anchor="middle" fill="${color}">${String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</text>`;
export const mono='Courier New, monospace',serif='Georgia, serif';
export const star=(x,y,r,c,n=12,ratio=.64)=>at(x,y,path('M'+Array.from({length:2*n},(_,i)=>{
 const a=i*Math.PI/n,s=i%2?r*ratio:r; return [Math.round(Math.cos(a)*s),Math.round(Math.sin(a)*s)].join(' ');
}).join('L')+'Z',c));
export const grid=(c,step=24)=>group('',repeat(1+Math.ceil(400/step),i=>line(`M${i*step} 0v225M0 ${i*step}h400`,c,1)),.2);
export const ring=(x,y,r,c,w=3)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
export const poster=(bg,art,accent=bg)=>`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 400 225"><defs>
<linearGradient id="sky" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="${accent}"/></linearGradient>
<radialGradient id="light" cx=".34" cy=".23" r=".82"><stop stop-color="white" stop-opacity=".85"/><stop offset=".36" stop-color="white" stop-opacity=".1"/><stop offset=".76" stop-opacity=".12"/><stop offset="1" stop-opacity=".55"/></radialGradient>
<pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" opacity=".38"/></pattern>
</defs>${rect(0,0,400,225,'url(#sky)')}${art}</svg>`;
export const ball=(x,y,r,c)=>circle(x,y,r,c)+circle(x,y,r,'url(#light)');
export const face=(x,y,r,c=gold)=>at(x,y,circle(0,0,40,c)+circle(-12,-6,4,ink)+circle(12,-6,4,ink)+line('M-17 7Q0 28 17 7',ink,4),0,r/40);
export const person=(x,y,c,s=1)=>at(x,y,circle(0,-32,24,c)+path('M-48 44Q-45 -7 0 -5Q45 -7 48 44Z',c),0,s);
export const sun=(x,y,r,c)=>circle(x,y,r,c)+repeat(12,i=>at(x,y,line(`M0 ${-r-6}v-8`,c),i*30));
export const page=(c=milk,mark=blue)=>rect(-46,-60,92,120,c,6)+rect(-32,-42,31,9,mark,2)+repeat(5,i=>rect(-32,-18+i*13,i===4?38:64,4,ink,2));
export const arrow=(x,y,c=ink,angle=0,s=1)=>at(x,y,line('M-38 0H31M6 -24L33 0 6 24',c,9),angle,s);
export const burst=c=>repeat(24,i=>at(200,112,path('M0 -28L-7 -270H7Z',c),15*i));
export const cursor=(x,y,s=1)=>at(x,y,path('M0 0L5 75 22 56 38 88 58 77 42 48 68 45Z',ink)+path('M6 12L10 62 23 47 40 80 50 75 33 43 54 41Z',milk),0,s);
