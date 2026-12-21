// Small, original teaching diagrams for text-only lessons. No downloaded media or vendor UI.
import {
  poster, rect, circle, ring, line, path, text, mono, serif, star, repeat, grid, group,
  at, person, arrow, page, ball, cursor, ink, milk, red, gold, mint, lilac, blue, pink
} from './thumbnail-shapes.mjs';

const paper = '#f3ebd8', pine = '#114840', rust = '#ba4226', navy = '#1b274c';
const frame = (x,y,w,h,c) => line(`M${x} ${y}h${w}v${h}h-${w}Z`,c,2);
const pin = (x,y,c) => circle(x,y,9,milk)+circle(x,y,6,c);
const label = (s,x,y,c=ink,size=20) => text(s,x,y,size,c,mono,700);
const spark = (x,y,c=gold) => star(x,y,19,c,4,.22);
const crop = c => line('M24 59V23H61M339 23H376V59M376 166V202H339M61 202H24V166',c,4);
const wave = (x,w,c,s=1) => repeat(w,i=>{
  const h = s*(5+40*Math.sin((i+2)*.35)**2*(.54+.46*Math.cos(i*1.4)));
  return rect(x+i*6,-h,4,h*2,c,2);
});
const scene = (sky,sun,back,rock) => rect(0,0,140,100,sky,6)+circle(93,32,20,sun)
  +path('M0 72L39 26 81 75 111 47 140 80V100H0Z',back)+path('M0 98L56 73 88 87 140 63V100H0Z',rock);
const dawn = scene('#ffb58a',gold,rust,ink), dusk = scene('#6376c8',milk,navy,ink);
const shot = (x,y,art,s=1,a=0) => at(x,y,rect(-76,-56,152,112,milk,7)+at(-70,-50,art),a,s);
const cast = (c,hair=ink) => circle(0,0,44,c)+path('M-42 0A42 42 0 0 1 42 0Q26 -5 22 -24Q8 -6 -42 0Z',hair)
  +circle(-13,4,3,ink)+circle(13,4,3,ink)+line('M-8 18Q0 24 9 18',ink,2);
const actor = (x,y,c,s=1) => at(x,y,person(0,24,c,1.35)+at(0,-19,cast('#ffc595'),0,.86),0,s);
const track = (x,y,c,w) => rect(x,y,w,29,c,5);
const head = (x,y,h,c=red) => line(`M${x} ${y}v${h}`,c,3)+at(x,y,path('M-8 0H8L0 12Z',c));
const timeline = (a,b) => track(36,65,pink,a)+track(41+a,65,mint,323-a)+track(36,101,pink,b)+track(41+b,101,mint,323-b);
const papers = [blue,red,pine];
export const practices = {
  'single-face-sheet':()=>poster(paper,crop(ink)+at(200,116,cast('#fac489'),0,1.8)+spark(305,69,blue)),
  'layout-first-face-edit':()=>poster(navy,frame(32,53,124,121,lilac)+person(96,126,lilac)+arrow(198,113,milk,0,.7)+actor(299,103,red)),
  'cast-from-character-system':()=>poster(paper,repeat(3,i=>at(85+i*115,113,rect(-51,-70,102,140,papers[i],8)+actor(0,6,[lilac,gold,mint][i],.72)+label('0'+(i+1),-31,-47,milk,14)))),
  'no-still-after-character-clip':()=>poster(pine,repeat(3,i=>at(82+i*118,112,rect(-54,-68,108,136,paper,5)+actor(i*9-12,12,blue,.65)))+line('M271 48L369 176M369 48L271 176',red,7)),
  'higgsfield-element-vs-soul':()=>poster(ink,ball(101,110,58,lilac)+at(300,110,cast('#ffc087'),0,1.37)+label('vs',201,118,milk,22)),
  'blocking-map-color-labels':()=>poster(paper,grid('#ad9066')+rect(97,58,206,111,pine,49)+repeat(4,i=>at(200,113,circle(0,-80,19,[blue,red,gold,pink][i])+label(i+1,0,-74,milk,17),90*i))+line('M154 113H246',milk,2)),
  'seat-landmarks-wide-keyframe':()=>poster('#dce6f4',rect(40,23,115,87,blue)+circle(98,57,21,milk)+rect(260,25,108,84,rust)+actor(101,143,mint,.85)+actor(304,143,gold,.85)+rect(23,174,354,20,pine,5)),
  'hidden-cut-foreground-wipe':()=>poster(ink,at(3,40,dawn,0,1.44)+at(199,40,dusk,0,1.44)+at(202,112,rect(-29,-128,58,256,ink),13)+arrow(197,112,gold,0,1.15)),
  'sfx-opening-high-pitch-hook':()=>poster(ink,at(24,113,wave(0,58,lilac))+star(86,106,77,gold,13,.33)+label('!',86,121,ink,49)),
  'sfx-plausible-not-literal':()=>poster('#efca9a',shot(116,109,dusk)+at(215,113,wave(0,25,pine,1.2))),
  'benchmark-learn-dont-take':()=>poster('#c7bcf3',shot(119,111,dawn,1.13,-7)+at(279,108,page(),6,1.25)+line('M211 161L249 184 321 94',pine,8)),
  'native-move-at-peak':()=>poster(pine,line('M19 179Q136 183 201 76Q281 170 380 170',mint,5)+star(201,76,57,gold,8,.46)+circle(201,76,12,milk)),
  'two-real-silences':()=>poster(ink,at(21,112,wave(0,13,mint)+wave(133,15,mint)+wave(278,13,mint))+line('M99 112H149M246 112H295',milk,2)+repeat(2,i=>label('Ⅱ',124+i*147,80,gold,23))),
  'sound-bridge-cuts':()=>poster(navy,timeline(130,195)+head(168,40,114)+at(37,164,wave(0,55,milk,.52))),
  'not-the-reference-again':()=>poster(paper,repeat(6,i=>at(56+(i%2)*64,49+Math.floor(i/2)*63,i<4?star(0,0,29,blue,5,.56):circle(0,0,21,lilac)))+text('4/6',270,148,103,ink)),
  'text-hold-by-length':()=>poster(paper,text('Aa',121,118,104,ink,serif)+label('+1.5 s',296,105,blue,37)+rect(40,151,320,15,'#c5bfae',7)+rect(40,151,216,15,blue,7)+head(256,133,53,rust))
};


const camera = (x,y,s=1) => at(x,y,rect(-46,-26,66,56,milk,9)
  +path('M21 -10L49 -26V29L21 14Z',milk)+circle(-24,0,9,red),0,s);
const triangle = c => path('M-16 -25L25 0 -16 25Z',c);
const cube = (x,y,s=1) => at(x,y,path('M-55 -29L0 -57 55 -29 0 0Z',milk)
  +path('M0 0L55 -29V31L0 63Z',blue)+path('M0 0L-55 -29V31L0 63Z',lilac),0,s);
const orbit = (angle,c) => group(`translate(200 112) rotate(${angle}) scale(1 .36)`,ring(0,0,102,c,6));
const palette = (x,y,c,light) => at(x,y,rect(-70,-80,140,160,light,9)+circle(0,-10,48,c)
  +text('Aa',0,4,56,light,serif)+repeat(3,i=>rect(-51+i*36,50,30,12,[c,ink,red][i],2)));
const panel = (x,y,w,h,c) => at(x,y,rect(0,0,w,h,c,9)+repeat(3,i=>circle(14+i*12,14,3.4,[red,gold,mint][i])));
const curve = line('M49 166C164 166 126 52 257 52H352',mint,6);
const chart = (x,y) => at(x,y,repeat(4,i=>rect(27*i,-30-i*i*11,20,30+i*i*11,[pink,blue,lilac,gold][i],5)));
const viewfinder = group('',grid(milk,45),.45)+crop(milk);
export const resources = {
  camerabench:()=>poster(navy,grid(milk)+line('M53 177Q166 22 357 63',mint,3)+pin(53,177,gold)+camera(166,91,.94)+arrow(331,60,mint,12,.82)),
  directorskill:()=>poster('#667aca',viewfinder+actor(259,136,red,1.38)+line('M126 22V202M278 22V202M24 83H375M24 143H375',milk,1)),
  sequencing:()=>poster(ink,shot(72,112,dawn,.8)+shot(199,112,rect(0,0,140,100,lilac)+actor(69,52,blue,.57),.8)+shot(327,112,rect(0,0,140,100,gold)+at(70,50,cast('#ffcb9f'),0,1.1),.8)),
  storyboarder:()=>poster(paper,repeat(3,i=>at(23+122*i,54,frame(0,0,107,91,ink)+person(49,56,ink,.61)+line('M1 74L64 17 105 65',blue,2)+label(i+1,53,120)))+at(307,126,rect(-8,-76,16,128,gold,4)+path('M-8 52L0 74 8 52Z',ink),34)),
  asc:()=>poster(ink,ring(200,112,93,lilac,2)+ring(200,112,83,milk,2)+repeat(8,i=>at(200,112,path('M-24 -75H24L57 -17 8 -30Z',i%2?lilac:milk),i*45))+ball(200,112,24,blue)+label('ƒ/2',55,118,milk)),
  adobe:()=>poster(navy,timeline(112,190)+head(149,40,110)+label('J',115,171,pink,36)+label('L',286,171,mint,36)),
  motionmaxxing:()=>poster('#272642',grid(milk)+curve+repeat(5,i=>pin([49,106,151,198,257][i],[166,150,106,67,52][i],ink))+label('240 ms',279,165,gold,26)),
  'lemo-opuscar':()=>poster(paper,shot(99,121,dawn,.9,-11)+shot(300,116,dusk,.93,10)+shot(200,110,scene(mint,milk,pine,blue),1.1)),
  'video-shotcraft':()=>poster(navy,viewfinder+at(200,110,rect(-32,-55,64,126,milk,15)+rect(-21,-72,42,24,gold,5)+circle(0,11,23,blue),-11)+line('M89 119C66 204 321 195 316 119',gold,4)+arrow(313,120,gold,-90,.45)),
  snapcn:()=>poster('#d6d2fc',panel(44,35,312,155,milk)+rect(62,67,80,102,lilac,6)+rect(155,67,179,35,ink,5)+rect(155,112,80,56,mint,5)+at(291,147,rect(-49,-32,98,64,blue,8)+label('+',0,12,milk,41),9)+cursor(302,146,.68)),
  'mg-styles-15':()=>poster(paper,repeat(15,i=>at(76+i%5*62,50+Math.floor(i/5)*62,[circle(0,0,23,red),star(0,0,29,blue,7,.5),rect(-21,-21,42,42,pine,4),ring(0,0,19,ink,10),star(0,0,29,gold,4,.35)][(i+Math.floor(i/5))%5]))),
  earshot:()=>poster(pine,at(30,107,wave(0,38,mint,1.6))+circle(307,109,51,gold)+line('M280 108L300 128 335 87',ink,8)),
  codex:()=>poster('#b8e5d9',panel(31,32,270,156,ink)+label('> render',133,109,mint,32)+rect(61,133,85,6,lilac,3)+rect(154,133,28,6,gold,3)+at(304,132,rect(-67,-47,134,94,blue,12)+triangle(milk),-7)),
  'openai-plugins':()=>poster(navy,at(115,111,rect(-47,-53,94,106,mint,13)+path('M47 -19H65V19H47Z',mint)+label('{ }',-1,10,ink,33))+line('M179 113H246',gold,5)+panel(235,61,108,101,lilac)+at(287,118,triangle(ink),0,.75)),
  'openai-skills':()=>poster(paper,repeat(3,i=>at(131+69*i,108,page(milk,papers[i]),i*9-11,1.16))+at(258,146,rect(-63,-19,126,38,rust,5)+label('ARCHIVE',0,6,milk,21),-10)),
  'taste-skill':()=>poster(paper,rect(43,29,313,167,milk,7)+text('Aa',117,128,83,ink,serif)+circle(268,111,51,red)+rect(70,148,95,6,ink)+line('M58 44H342M58 174H342M196 34V190',blue,1)),
  'open-design':()=>poster('#dbd9d1',palette(115,113,blue,milk)+palette(285,113,gold,pine)),
  hyperframes:()=>poster(ink,panel(67,21,266,123,paper)+label('</>',200,107,blue,51)+track(34,158,lilac,162)+track(201,158,gold,83)+track(289,158,mint,77)+head(154,140,64)),
  remotion:()=>poster(navy,orbit(-52,lilac)+orbit(52,lilac)+orbit(0,lilac)+at(200,112,triangle(mint),0,.84)+label('f 24',348,195,milk,20)),
  'rea-video':()=>poster(ink,repeat(3,i=>shot(76+i*124,100,[dusk,dawn,scene(mint,gold,pine,ink)][i],.75))+at(36,173,wave(0,55,mint,.49))+head(183,28,172)),
  openmontage:()=>poster(pine,line('M61 112H341',gold,4)+at(68,112,page(),-10,.83)+shot(204,112,dawn,.73)+at(333,112,circle(0,0,42,gold)+triangle(ink),0,.94)),
  manimgl:()=>poster(ink,grid(milk,22)+line('M42 178H224L42 42Z',mint,5)+line('M42 149H71V178',gold,3)+text('a² + b²',285,93,39,milk,serif)+text('= c²',291,146,43,gold,serif)),
  comfyui:()=>poster(navy,grid(milk,19)+line('M101 70C151 70 112 115 173 115M104 162C136 162 126 136 174 136M204 116H290',mint,3)+panel(25,39,77,59,lilac)+panel(25,130,77,58,pink)+panel(147,77,85,77,blue)+shot(311,114,dusk,.8)),
  'three-js':()=>poster('#142d41',grid(milk,36)+line('M52 176H346M123 180L278 38M199 183V29',mint,2)+cube(199,112,1.28)+spark(293,66)+spark(313,82,milk)),
  'blender-mcp':()=>poster(navy,grid(milk)+camera(75,114)+line('M127 94L242 42M127 133L242 185',gold,2)+cube(285,111,.98)),
  'blender-skills':()=>poster('#c4d2e5',cube(178,103,1.24)+line('M111 68L246 68 178 180Z',ink,2)+repeat(3,i=>pin([111,246,178][i],[68,68,180][i],ink))+circle(284,152,31,pine)+line('M269 151L280 163 300 141',milk,5)),
  sculta:()=>poster(pine,repeat(3,i=>line(`M38 ${70+i*44}h105`,milk,3)+circle([116,70,96][i],70+i*44,11,gold))+repeat(6,i=>at(265,164-i*21,rect(-52,-10,104,20,[mint,lilac,milk][i%3],8),i*7-18))),
  spark:()=>poster('#202241',repeat(280,i=>{const a=i*2.4,r=6+5.15*Math.sqrt(i);return circle(200+1.52*r*Math.cos(a),112+r*Math.sin(a),1+i%5,[mint,pink,lilac,gold][i%4])})+spark(200,111,milk)),
  'cpp-3d-styles':()=>poster('#efbcc3',group('',rect(0,152,400,73,milk),.48)+cube(198,115,1.14)+ball(122,136,48,red)+ball(252,135,46,gold)+ball(204,59,31,mint)+spark(302,58,milk),'#efe2b4'),
  motion:()=>poster(paper,line('M33 184Q100 -104 185 168Q230 13 294 168Q327 81 364 168',blue,4)+line('M29 187H371',ink,2)+ball(184,160,26,red)+ball(295,170,16,gold)),
  gsap:()=>poster('#192e25',grid(mint,33)+curve+line('M50 165H144M255 52H330',milk,2)+pin(144,165,gold)+pin(255,52,gold)+rect(32,148,34,34,mint,4)+circle(352,52,20,gold)),
  'motion-design-skill':()=>poster('#e8ddf9',repeat(3,i=>at(83+i*116,113,circle(0,0,28+i*14,[lilac,blue,ink][i])+text(i+1,0,12,35,i?milk:ink)))),
  'motion-skills':()=>poster(ink,chart(234,177)+text('84%',118,137,67,mint)+line('M46 160H187',pink,4)),
  'miller-h3-short-drama':()=>poster('#f99a74',actor(92,151,navy,1.6)+actor(292,148,rust,1.26)+crop(milk)),
  'miller-script-storyboard':()=>poster(paper,at(84,112,page(milk,blue),-6,1.22)+arrow(175,112,ink,0,.61)+shot(273,65,dawn,.7,-4)+shot(308,156,dusk,.74,4))
};
