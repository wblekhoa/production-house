// Study frames for the offline catalogue. Each composition illustrates the visual treatment.
import {poster,rect,circle,ring,line,path,text,mono,serif,star,repeat,grid,group,at,face,person,arrow,page,ball,sun,burst,cursor,ink,milk,red,gold,mint,lilac,blue,pink} from './thumbnail-shapes.mjs';
const ivory='#eee1be',sea='#164262',rust='#c54326',black='#09090d';
const hills=(x,y)=>path('M-9 188L114 64 139 85 208 23 387 208Z',x)+path('M-8 147L83 98 155 155 305 82 423 159V232H-8Z',y);
const trees=c=>repeat(9,i=>at(i*54,183+i*23%35,path('M-24 0L0 -77 24 0Z',c),0,.55+i*7%5*.22));
const skyline=(c,w)=>repeat(13,i=>{
 const h=60+(79*i)%126;
 return rect(31*i,225-h,32,h,c)+repeat(8,j=>rect(31*i+5+j%2*12,232-h+13*Math.floor(j/2),6,6,w));
});
const scar=rect(0,0,400,225,'url(#dots)');
const frame=rect(-65,-73,130,146,milk)+rect(-57,-65,114,109,sea)+circle(18,-25,26,gold)+path('M-57 26L-17 -19 57 15V44H-57Z',mint);
const horizon=(bg,sky,sun,a,b)=>poster(bg,circle(257,73,55,sun)+hills(a,b)+trees(b),sky);
const mug=(c)=>line('M253 91C340 51 332 153 241 141',c,16)+path('M115 73H266Q271 188 193 188Q108 186 115 73Z',c)+line('M153 48Q137 34 155 17M189 48Q173 34 191 17',c,6);
const wave=line('M-10 161C80 171 74 105 121 130S169 139 187 109S248 98 265 105 316 15 393 45',red,7);
const cube=(x,y,a,b,c,s=1)=>at(x,y,path('M0 -45L70 -10 0 25 -70 -10Z',a)+path('M0 25L70 -10V48L0 83Z',b)+path('M0 25L-70 -10V48L0 83Z',c),0,s);
const lamp=(x,y,c)=>at(x,y,rect(-6,-73,12,152,ink,5)+rect(-40,-61,80,126,c,35)+repeat(7,i=>line(`M-34 ${i*15-45}h68`,rust,1)));
const planet=(base,c)=>circle(200,110,84,base)+repeat(9,i=>at(200,110,`<ellipse rx="84" ry="${12+i*8}" fill="none" stroke="${c}" stroke-width="1.5"/>`,65));
const cut=(c)=>path('M-10 225Q0 45 143 42L98 118 228 89 176 176 301 90 160 45 292 12 414 59V235Z',c);
const box=(x,y,s,c)=>rect(x,y,s,s,c);
const pixel=(rows,size,colors)=>rows.map((row,y)=>[...row].map((v,x)=>v==='.'?'':box(x*size,y*size,size,colors[v])).join('')).join('');
const hero=pixel(['...11...','..1221..','.121121.','12222221','.233332.','..2442..','.114411.','1.4444.1','..1111..','..1..1..','.22..22.'],13,{1:ink,2:gold,3:milk,4:red});
const scan=repeat(45,i=>rect(0,i*5,400,1,'#ffffff40'));
const globe=(c)=>ring(200,112,80,c)+line('M120 112H280M136 65Q200 83 264 65M136 159Q200 141 264 159M200 32Q120 111 200 192Q280 111 200 32',c,3);
const chart=(c)=>repeat(6,i=>rect(43+i*54,172-[43,61,110,79,97,144][i],38,[43,61,110,79,97,144][i],c,5));
const pupil=(x,y)=>circle(x,y,27,milk)+circle(x+5,y+3,15,ink)+circle(x+10,y-5,5,milk);
const cat=(c)=>path('M110 98L105 24 161 57Q195 46 234 56L295 22 286 108C317 219 82 217 110 98Z',c)+pupil(160,104)+pupil(235,104)+path('M189 132H212L201 146Z',ink);
const still=path('M0 169Q122 108 209 179T411 128V225H0Z',sea);
const film=repeat(12,i=>rect(i*36,5,23,13,milk,3)+rect(i*36,207,23,13,milk,3));
export const filmArt={
 'brick-toy':()=>poster('#a5c4e7',repeat(3,i=>at(200,168-i*55,rect(-70,-26,140,52,[blue,red,gold][i],7)+repeat(4,j=>rect(j*33-58,-37,20,12,[blue,red,gold][i],4)),i*12-10)),milk),
 'swiss-motion':()=>poster(milk,rect(35,25,5,175,ink)+text('Aa',124,146,118)+circle(295,96,63,red)+rect(206,174,155,10,ink)),
 'archive-lighttable':()=>poster('#b89e79',at(122,123,frame,-11)+at(227,111,frame,4)+at(310,102,frame,14,.9)+group('',rect(0,0,400,225,'#785f37'),.34)),
 'art-deco':()=>poster('#132621',repeat(13,i=>at(200,179,line('M0 24L0 -218',gold,2),i*12-72))+repeat(4,i=>rect(144+i*12,94+i*20,112-i*24,152,gold))+rect(0,134,400,56,'#132621')+text('DECO',200,175,42,gold,serif)),
 'ascii-crt':()=>poster(black,repeat(9,i=>text(['01..::+=<>./   0011','///   ++++==  .//','001>>.. SYSTEM 01'][i%3],200,24+i*24,21,'#357c57',mono))+rect(0,74,400,80,black)+text('> RUN_',199,132,53,mint,mono)+scan),
 'backrooms':()=>poster('#afa055',path('M0 0L132 58V157L0 225Z','#82713c')+path('M400 0L264 58V157L400 225Z','#6a5227')+rect(132,58,132,99,'#c7b15b')+rect(168,71,49,86,'#322516')+path('M143 6H263L241 29H165Z',milk)),
 'blueprint':()=>poster('#103788',grid(milk,20)+globe(milk)+line('M86 21V202M312 21V202M67 32H330M67 192H330',milk,1)+text('A1',354,120,23,milk,mono)),
 'briefing-board':()=>poster('#a27959',at(103,110,page(milk,ink),-9)+at(285,106,frame,8,.94)+line('M105 61L225 155 298 51',red,5)+circle(105,61,7,red)+circle(298,51,7,red)),
 'caption-news':()=>poster(sea,skyline('#152533','#ccbb88')+rect(0,141,400,54,milk)+rect(16,99,101,42,red)+text('LIVE',66,128,27,milk)+text('BREAKING',200,182,47)),
 'cel-anime-80s':()=>poster('#613778',circle(288,97,67,pink)+skyline(ink,gold)+path('M0 225L200 114 400 225Z',blue)+repeat(8,i=>at(197,116,line('M0 40V151',mint,2),i*10-35)),pink),
 'city-symphony':()=>poster('#a4c7da',circle(278,71,53,milk)+skyline(sea,gold)+rect(0,191,400,34,ink)+line('M0 203H400',gold,4),ivory),
 countdown:()=>poster('#bfb6a0',ring(200,112,91,milk)+ring(200,112,81,milk)+line('M0 112H400M200 0V225',ink,1)+path('M200 112V0H301Z','#0004')+text('3',200,167,156)),
 'crayon-book':()=>poster(ivory,sun(310,57,28,gold)+repeat(24,i=>line(`M${58+i*8} 192l13 -80`,i%3?red:rust,9))+path('M35 118L161 32 281 112Z',blue)+rect(125,129,54,67,gold)+scar),
 'dark-keynote':()=>poster(black,at(52,28,rect(28,24,220,146,'#2b2f45',13)+rect(36,32,204,130,milk,7)+rect(36,32,46,130,'#dfe4ff',7)+repeat(4,i=>rect(46,50+i*22,26,7,i?'#a9b4ee':blue,3))+rect(96,48,130,40,blue,7)+repeat(2,i=>rect(96+i*68,98,62,50,[mint,lilac][i],7))+rect(262,62,86,146,'#2b2f45',16)+rect(268,68,74,134,milk,11)+rect(278,84,54,44,pink,8)+repeat(3,i=>rect(278,140+i*14,54-i*12,7,'#c5cbe0',3))+rect(278,184,54,10,blue,5),0,.78)),
 'data-physical':()=>poster(ivory,repeat(5,i=>cube(72+63*i,174-i*25,gold,rust,red,.47)+repeat(i,j=>cube(72+63*i,148-i*25-j*14,mint,sea,blue,.47)))),
 dataviz:()=>poster('#f6f0dc',grid(sea,32)+chart('#b3c6e9')+wave+circle(264,104,10,red)+text('+42%',97,64,40)),
 engraving:()=>poster(ivory,repeat(33,i=>at(200,112,line('M-32 0Q0 -157 32 0Q0 157 -32 0',ink,1),i*5.5))+circle(200,112,25,ink)+ring(200,112,97,ink,1)),
 'game-show':()=>poster(blue,burst('#4e6ff8')+rect(77,45,246,135,gold,23)+rect(88,55,224,115,ink,17)+text('WIN!',200,137,75,milk)+star(77,52,31,pink)+star(316,163,39,mint)),
 'glass-product':()=>poster('#121627',rect(120,196,160,5,'#758de5',2)+rect(182,22,36,27,gold,5)+rect(188,46,24,26,'#a9bbf6')+path('M188 68H212Q214 82 236 88Q250 93 250 108V182Q250 196 236 196H164Q150 196 150 182V108Q150 93 164 88Q186 82 188 68Z','#758de5')+path('M150 128H250V182Q250 196 236 196H164Q150 196 150 182Z','#4e6ff8')+rect(162,104,9,76,'#ffffff80',4)+star(243,80,22,milk,4,.16),black),
 'halftone-dossier':()=>poster(ivory,person(196,132,ink,2.35)+rect(124,52,142,28,red)+scar+text('CASE 01',200,202,32,milk,mono)),
 'hd-2d':()=>poster('#292952',circle(263,85,65,pink)+hills('#653851',ink)+at(150,64,hero,0,.85)),
 'hologram-hud':()=>poster('#081828',grid(mint)+globe(mint)+ring(200,112,97,mint,1)+line('M42 104H122M278 104H357',mint,2)+scan),
 impasto:()=>poster('#4366b4',circle(301,60,41,gold)+hills('#435326','#252961')+repeat(190,i=>at(i*49%400,i*61%234,line('M-9 0Q0 5 13 0',[gold,'#fab838','#7297bf',mint][i%4],6),25*Math.sin(i)))),
 'ink-wash':()=>poster('#edeadd',circle(101,83,37,rust)+group('',hills('#bbc2bb','#737c79'),.75)+trees('#282d31')+line('M-30 210Q200 165 463 215',ink,7)),
 'iso-infographic':()=>poster('#cff3f1',cube(111,113,mint,sea,blue,.81)+cube(275,113,ivory,rust,gold,.81)+cube(193,67,milk,blue,lilac,.82)),
 'kino-montage':()=>poster(ivory,at(118,112,rect(-175,-32,496,68,red),-23)+circle(269,114,91,ink)+at(180,112,text('1929',0,29,95,milk),-23)),
 'lidar-survey':()=>poster(black,repeat(28,i=>repeat(22,j=>circle(12+i*14,71+j*6+Math.sin(i*.25+j*.17)*31,2,j>10?mint:lilac)))),
 'living-screencast':()=>poster('#e1daff',rect(38,21,324,184,milk,15)+repeat(3,i=>circle(57+13*i,38,4,[red,gold,mint][i]))+text('Hello|',166,139,59,ink,serif)+cursor(252,114)),
 'lowpoly-island':()=>poster('#163652',cube(200,113,'#74c367','#724738','#b07b5d',1.3)+path('M133 128L208 30 247 124Z',mint)+path('M208 30L269 135 220 123Z','#18836a')+ball(154,87,20,gold)),
 microgame:()=>poster('#7f47c5',at(166,55,hero,0,.9)+repeat(3,i=>star(64+i*134,i===1?36:108,25,gold,5,.51))+rect(0,192,400,33,ink)),
 microscope:()=>poster('#173441',repeat(18,i=>at(i*71%418,i*51%230,ring(0,0,i%5*6+11,mint,2)+circle(5,3,7,pink),i*19))+ball(224,109,59,'#4eac93')+ball(242,113,25,'#b74b71')),
 'midcentury-toon':()=>poster('#b7d4c3',star(92,62,45,gold,6,.18)+cat('#dd7647')+star(316,146,33,milk,4,.22)),
 'news-package':()=>poster('#10205d',globe('#5a78b7')+rect(26,77,348,75,blue)+text('NEWS',202,137,72,milk)+rect(0,163,400,17,red)),
 newsreel:()=>poster('#c9c4ad',skyline('#393632',ivory)+scar+film),
 'one-line':()=>poster(milk,line('M0 167C63 125 120 197 233 169C312 128 211 54 243 103C279 141 245 163 207 163Q146 163 148 109L286 109C279 213 93 192 130 80C145 45 240 56 192 26Q220 67 171 66C155 93 329 171 400 163',ink,4)),
 'paper-lantern':()=>poster('#13172e',circle(100,79,56,milk)+still+lamp(281,98,red)+at(146,130,lamp(0,0,gold),0,.55)),
 'paper-popup':()=>poster(mint,path('M13 166L155 120 200 160 279 120 389 174 204 220Z',milk)+rect(146,80,108,94,gold)+path('M122 88L198 23 278 88Z',red)+rect(183,121,29,55,sea)),
 'papercut-red':()=>poster('#891729',circle(201,114,91,ivory)+hills(red,'#71172d')+trees('#bf2020')),
 'pictogram-motion':()=>poster('#65d686',person(127,117,milk,1.34)+arrow(265,111,milk,0,1.56)),
 'pixel-rpg':()=>poster('#66ace9',repeat(12,i=>rect(i*35,171-i%4*10,36,100,'#449455'))+at(141,31,hero)+at(269,73,star(0,0,36,gold,4,.41))),
 risograph:()=>poster('#ffdf94',circle(150,109,86,pink)+circle(249,109,86,blue)+cut('#fb6541')+scar),
 'rubber-hose':()=>poster('#e0dccc',circle(197,109,85,ink)+face(197,116,68,'#fef4de')+pupil(170,97)+pupil(225,97)+line('M108 133Q72 93 42 146M284 125Q330 80 358 117',ink,11)),
 'satellite-briefing':()=>poster('#203653',hills('#7b9379','#527459')+line('M12 211Q113 18 203 130T378 39',milk,5)+ring(198,125,35,gold,4)+circle(198,125,8,gold)),
 'scifi-toon':()=>poster(lilac,circle(200,112,93,blue)+circle(202,108,73,mint)+cat('#6fbe48')+star(314,62,24,milk,5,.4)),
 'shadow-puppet':()=>poster('#e6984a',circle(200,104,96,gold)+path('M127 183L162 113 147 33 178 80 215 79 237 14 250 114 275 184Z',ink)+circle(186,104,6,gold)+circle(213,104,6,gold)+rect(0,180,400,45,ink)),
 'silent-film':()=>poster('#231f1c',ring(200,112,86,ivory,1)+text('Fin.',200,139,81,ivory,serif)+film),
 'silkscreen-poster':()=>poster('#cfe3cb',circle(190,100,82,'#f96433')+hills('#13836c','#142c49')+scar),
 'spy-titles':()=>poster('#ae251e',repeat(11,i=>ring(225,104,i*23+61,ink,9))+person(231,119,ink,1.45)+rect(181,64,99,12,milk)),
 'stained-glass':()=>poster(ink,repeat(12,i=>at(200,112,path('M0 -98L23 -50 0 -16 -22 -51Z',[blue,red,gold,mint][i%4]),i*30))+circle(200,112,18,gold)+ring(200,112,103,gold)),
 teardown:()=>poster(black,repeat(4,i=>at(130+i*47,155-i*30,cube(0,0,milk,'#66667f','#bcbcca',.7),0,1))+line('M55 64H116L160 122',gold,2)),
 telestrator:()=>poster('#358455',line('M0 38H400M0 191H400M201 38V191',milk,2)+ring(200,114,52,milk,2)+repeat(12,i=>circle(i*127%395,i*37%129+51,10,i%2?red:blue))+arrow(193,95,gold,-20,1.65)),
 'tilt-shift':()=>poster('#c1dcd6',repeat(12,i=>at(43+i%6*61,76+Math.floor(i/6)*77,cube(0,0,ivory,red,blue,.44)+path('M-30 -4L0 -41 30 -4 0 11Z',gold),0,1))),
 ukiyoe:()=>poster(ivory,circle(294,75,42,rust)+hills('#b8c6b8','#94a99a')+repeat(7,i=>at(0,i*12,path('M0 87Q160 252 180 94C197 -33 318 4 303 89Q240 22 249 137Q255 235 400 111V225H0Z',i%2?sea:milk)))),
 'urban-sketch':()=>poster(ivory,skyline('#936e55',milk)+repeat(10,i=>at(i*48,80,line('M-11 135V-13H23V153',ink,1),i%4-2))),
 'visual-investigation':()=>poster('#1c2024',at(90,109,page(milk,rust),-11)+at(280,117,frame,8)+line('M92 95L186 159 282 81',red,4)+ring(285,82,47,milk)+line('M319 118l44 45',milk,8)),
 watercolor:()=>poster('#f9eacf',group('',circle(146,84,72,pink)+hills('#91bbbc','#638878'),.62)+group('',trees('#27695d'),.65)),
 'white-model':()=>poster('#d4d5d8',cube(117,130,milk,'#888991','#b8babe')+cube(207,69,'white','#aaaab3','#cfced1')+ball(264,139,64,'white')),
 whiteboard:()=>poster('#fffefa',text('Idea!',187,133,75,ink,serif)+line('M68 154Q175 138 292 159L125 173',blue,4)+star(321,65,29,red,5,.32)),
 woodcut:()=>poster(ivory,circle(200,110,94,ink)+path('M113 140L201 39 279 138Z',milk)+trees(ink)+repeat(23,i=>line(`M${52+i*14} 29l-38 161`,ivory,1.5)))
};
