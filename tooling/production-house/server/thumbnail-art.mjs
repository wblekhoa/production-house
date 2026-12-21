// Original preview artwork for editing patterns. The request can only select a known key.
import {poster,rect,circle,ring,line,path,text,mono,serif,star,repeat,grid,group,at,face,person,arrow,page,ball,sun,burst,cursor,ink,milk,red,gold,mint,lilac,blue,pink} from './thumbnail-shapes.mjs';
import {practices, resources} from './lesson-art.mjs';
import {filmArt} from './film-art.mjs';

const check=(x,y,c)=>at(x,y,line('M-13 0L-5 9 15 -11',c,6));
const widget=(x,y,w,label,c,fg=ink)=>at(x,y,rect(-w/2,-22,w,44,c,12)+text(label,0,8,23,fg));
const ping=(x,y,c)=>ring(x,y,25,c)+ring(x,y,36,c,1)+circle(x,y,7,c);
const stack=(x,y,i)=>at(x,y,rect(-108,-23,216,46,milk,13)+circle(-84,0,13,[mint,gold,red][i])+text(['✓','!','×'][i],-84,6,18)+rect(-59,-9,112,6,ink,2)+rect(-59,4,68,5,'#b6b3bf',2)+text(['1h','5m','now'][i],77,4,13,ink,mono));
const city=path('M0 200V116H35V62H72V127H106V80H154V153H193V122H222V78H263V144H292V98H325V36H370V127H400V225H0Z',ink);
const note=(x,y,c,a,label)=>at(x,y,rect(-42,-42,84,84,c)+path('M42 42H17L42 17Z','#0002')+text(label,0,9,26,ink,mono),a);
const web=(x,y,c)=>at(x,y,rect(-136,-78,272,156,c,14)+repeat(3,i=>circle(-114+i*14,-60,4,[red,gold,mint][i]))+line('M-136 -42h272','#0003',1));
const network=(color,nodes)=>line('M200 108L91 51M200 108L93 168M200 108L309 52M200 108L309 168M91 51H309',color,2)+[[91,51],[93,168],[309,52],[309,168],[200,108]].map(([x,y],i)=>nodes(x,y,i)).join('');
const paperFlight=repeat(4,i=>at(71+i*82,110+32*Math.sin(i*2),page(milk,[pink,blue,mint,red][i]),i*25-37,.8));
const phone=(content)=>rect(140,12,120,205,ink,21)+rect(145,17,110,195,milk,16)+rect(181,21,38,8,ink,5)+content;
const calendar=repeat(7,i=>at(44+i*52,i===3?95:115,rect(-22,-36,44,72,i===3?gold:milk,8)+text('MTWTFSS'[i],0,-12,14)+text(14+i,0,18,24),i===3?-6:0));
const loop=line('M97 98C122 5 280 4 301 98M278 80L302 100 314 71M303 130C280 220 125 224 99 130M122 148L98 128 86 158',ink,10);
const hill=path('M-20 205Q72 85 155 140T454 103V238H-20Z','#21584f');
const credits=rect(0,0,400,42,ink)+rect(0,178,400,47,ink)+text('A   S H O R T   F I L M',200,204,12,milk,mono);
const edit={
 'battery-drain':()=>poster(ink,rect(76,61,236,104,milk,21)+rect(83,68,222,90,ink,14)+rect(317,90,12,46,milk,6)+rect(91,76,41,74,red,8)+text('12%',213,132,58,red,mono),'#42131e'),
 'beat-punch-cut':()=>poster(ink,repeat(44,i=>{const h=8+Math.abs(Math.sin(i*.53)*Math.cos(i*.12))*142;return rect(i*9,112-h/2,5,h,milk,2)})+at(200,112,star(0,0,96,red,9,.55)+text('BAM',0,14,45,milk),-11)),
 'bento-split':()=>poster(milk,rect(24,22,182,181,blue,20)+face(115,113,58)+rect(215,22,158,85,ink,18)+text('01',294,88,67,milk)+rect(215,116,74,87,pink,16)+star(253,158,32,red,8)+rect(297,116,76,87,mint,16)+arrow(334,158,ink,-45,.66)),
 'blueprint-org-chart':()=>poster('#113cb0',grid(milk,20)+line('M200 63V105M84 145V105H316V145M200 105V145',milk)+widget(200,55,112,'TEAM',milk,blue)+repeat(3,i=>widget(84+116*i,166,88,['A','B','C'][i],i===1?mint:milk,blue))),
 'buffer-wheel':()=>poster('#240b52',repeat(12,i=>at(200,112,circle(0,-70,i+3,i<7?lilac:mint),i*30))+text('76%',200,124,36,milk,mono),blue),
 'cage-open':()=>poster(gold,circle(200,117,83,milk)+person(200,153,ink)+repeat(6,i=>rect(i<3?15+i*40:300+(i-3)*40,0,14,225,ink))+arrow(105,110,red,180,.7)+arrow(295,110,red,0,.7)),
 'calendar-week-strip':()=>poster(blue,calendar+line('M178 150q16 30 49 2',gold,5)),
 'card-pick':()=>poster('#117b58',repeat(5,i=>at(83+i*59,136,rect(-46,-68,92,136,milk,10)+text(i%2?'♥':'♠',0,15,44,i%2?red:ink),i*9-19))+at(200,87,rect(-48,-65,96,130,gold,12)+text('A',-28,-36,21)+text('♦',0,22,70,red),9)+cursor(218,122,.8)),
 'chalk-math-board':()=>poster('#173731',at(200,100,text('x² + y²',0,12,55,milk,serif)+line('M-112 39Q39 27 105 38',milk,3)+text('= 25',26,85,43,gold,serif),-6)+line('M34 140L73 55 105 140Z',mint,2)+rect(0,214,400,11,'#ab724f')),
 'checklist-ticks':()=>poster(lilac,rect(78,22,244,181,milk,17)+repeat(3,i=>circle(113,62+i*51,16,i<2?mint:'#dedbe7')+(i<2?check(113,62+i*51,ink):'')+rect(147,57+i*51,137-24*i,10,ink,5))+cursor(243,134,.8),pink),
 'clone-crowd':()=>poster(milk,repeat(7,i=>person(28+i*57,148,[lilac,'#9587bd','#676882',ink,'#676882','#9587bd',lilac][i],1.5))+person(200,137,red,2.1)+text('×7',200,188,30,milk)),
 'comic-panel':()=>poster(gold,burst(red)+rect(0,0,400,225,'url(#dots)')+at(200,115,star(0,0,110,ink,13)+star(0,0,101,milk,13)+text('POW!',3,19,61,ink),-11)),
 'confetti-reply':()=>poster('#2a1952',repeat(44,i=>at(i*83%400,i*41%225,rect(-3,-8,7,16,[red,mint,lilac,gold][i%4],2),i*77))+at(200,111,rect(-98,-42,196,84,mint,25)+path('M-70 34v30l42 -30Z',mint)+text('YES!',0,19,56),-5)),
 'corporate-peel':()=>poster(red,face(275,117,76)+path('M0 0H361L143 225H0Z','#dadbd9')+text('BIZ',120,131,67,ink)+path('M361 0L143 225 189 61Z',milk)),
 'cursor-clicks':()=>poster(blue,web(200,112,milk)+widget(200,130,155,'CLICK',blue,milk)+ping(239,134,red)+cursor(237,130,.95)),
 'dissolve-dust':()=>poster('#331031',at(139,111,page(milk,red),-8,1.35)+repeat(146,i=>rect(166+(i*47%215),24+i*73%179,3+i%9,3+i%9,i%3?milk:red)),'#0b0b10'),
 'docs-fly':()=>poster(mint,web(242,117,blue)+paperFlight),
 'donut-chart-morph':()=>poster(ink,ring(136,113,70,lilac,32)+line('M136 43A70 70 0 1 1 66 113',mint,32)+text('75%',303,128,53,milk)),
 'dot-reveal':()=>poster('#ff773f',circle(202,112,87,gold)+repeat(20,i=>repeat(12,j=>circle(10+20*i,20*j,i*.93,ink)))),
 'film-light-leak':()=>poster('#1b1932',circle(260,84,47,gold)+city+group('',circle(12,105,180,red)+circle(0,147,115,gold),.65)+repeat(10,i=>rect(i*43,8,22,12,milk,3)+rect(i*43,205,22,12,milk,3)),'#fe6952'),
 'form-fill':()=>poster('#f5ad86',web(200,110,milk)+rect(95,88,206,32,lilac,6)+text('ALEX |',151,111,20,ink,mono)+rect(95,133,147,30,ink,6)+rect(251,133,50,30,mint,6)+check(275,148,ink)),
 'game-level-up':()=>poster('#331760',grid(lilac)+text('LEVEL  UP',200,94,52,gold,mono)+repeat(10,i=>rect(61+28*i,133,23,36,i<8?mint:'#7956af',2))+star(337,36,22,milk,4,.3),ink),
 'glass-counter':()=>poster('#163f93',ball(292,76,72,pink)+ball(112,191,101,blue)+group('',rect(63,49,274,128,'#162550',27),.47)+line('M67 93Q65 52 93 52H298',milk,2)+text('$129',200,140,79,milk),lilac),
 'glass-glint-sweep':()=>poster('#4e6278',ball(200,114,91,'#8dabc7')+group('rotate(23 200 112)',rect(165,19,22,190,'#fff')+rect(197,22,7,179,milk),.73)+star(211,80,51,'white',4,.15),ink),
 'glitch-drop':()=>poster('#10101a',group('translate(16 0) skewX(-8)',text('DROP',191,145,107,'#ff134d')+text('DROP',209,140,107,'#00eaff')+text('DROP',200,142,107,milk))+rect(23,98,354,6,ink)+rect(82,119,124,6,red)+rect(234,145,136,3,mint)+rect(33,64,86,3,red)),
 'label-morph':()=>poster('#ebdfcb',at(123,113,rect(-78,-64,156,128,blue,17)+text('A',0,27,85,milk),-8)+at(277,113,rect(-78,-64,156,128,red,17)+text('B',0,27,85,milk),8)+circle(200,110,32,gold)+arrow(200,110,ink,0,.55)),
 'leader-callout-notes':()=>poster('#203b2b',ball(147,136,69,'#ed4428')+star(139,78,30,'#76ab45',6,.3)+ball(69,179,29,'#efa82b')+ring(171,111,14,milk,2)+line('M183 103L238 48H356',milk,2)+text('FRESH',297,38,22,milk,mono)+circle(171,111,4,milk)),
 'lights-out-neon':()=>poster('#070917',group('',rect(35,49,330,127,'#ff137b',28),.24)+rect(45,58,310,109,'#1f0925',19)+text('ON AIR',200,140,77,'#ff168d')+text('ON AIR',200,137,74,'#ffe8fc')+line('M71 151H328',pink,4),'#371434'),
 'loop-arrows':()=>poster(mint,loop+circle(151,111,31,blue)+circle(249,111,31,red)+text('A',151,123,35,milk)+text('B',249,123,35,milk)),
 'marker-doodles':()=>poster('#4964ce',face(193,113,62,gold)+line('M64 44Q40 102 97 119L82 89M97 119L66 124M88 184Q202 157 302 180L130 199M284 114Q363 103 342 154Q333 173 322 156Q301 120 368 97',milk,6)+star(290,51,28,milk,5,.37),blue),
 'mask-rise-verbs':()=>poster('#fbddbe',repeat(3,i=>group(`translate(${i*5} ${42-i*21}) skewX(-15)`,text('rise',220,143,132,red,serif),[.19,.4,1][i]))+rect(0,136,400,89,'#fbddbe')+line('M44 136H358',ink,3)+arrow(202,180,ink,-90,.63)),
 'monument-word':()=>poster('#f89746',circle(210,112,104,gold)+repeat(11,i=>at(200,0,text('BIG',0,144+i*2,152,i===0?ink:i===10?milk:'#b44323'),0,1))+person(197,198,ink,1.13)),
 'notification-stack-letdown':()=>poster('#515593',repeat(3,i=>group('',stack(200,58+i*55,i),.54+i*.23)),'#15172b'),
 'orbit-cards':()=>poster('#2d285b',ring(200,112,82,lilac,1)+ball(200,112,45,pink)+repeat(5,i=>{const a=i*1.257;return at(200+120*Math.cos(a),112+79*Math.sin(a),rect(-34,-19,68,38,milk,14)+circle(-16,0,7,blue)+rect(-3,-3,23,6,ink,3),i*26-45)}),ink),
 'outline-slam-words':()=>poster(blue,repeat(3,i=>`<g stroke="${i===1?gold:milk}" stroke-width="2">${text('SLAM',200,65+i*71,94,i===1?gold:blue)}</g>`)),
 'pass-back-duo':()=>poster('#ead8bd',person(71,173,blue)+person(329,173,red)+line('M76 100Q191 -35 316 89L287 87M316 89L310 59',ink,4)+at(200,107,page(milk,red),13,.8)),
 'phone-feed-proof':()=>poster(lilac,text('10K',128,143,99,ink)+line('M24 145L221 74',red,10)+at(129,-14,phone(rect(153,45,94,102,blue,9)+face(200,95,34)+text('REAL',200,180,24)),11,.84)),
 'price-tag-rain':()=>poster('#82303a',repeat(13,i=>at((i*131)%430,(i*73)%215,path('M-38 -22H23L45 0 23 22H-38Z',[gold,milk,pink][i%3])+circle(27,0,6,ink)+text('$',-7,12,32),i*37))+person(191,185,ink,1.13),red),
 'puzzle-fit':()=>poster('#20264b',repeat(4,i=>at(200,112,path('M0 0H-40C-21 -35 -69 -35 -53 0H-85V-85H0V-53C-35 -69 -35 -21 0 -40Z',[mint,pink,gold,lilac][i]),i*90))),
 'receipt-print':()=>poster('#393f38',rect(70,17,260,42,ink,12)+rect(101,38,198,171,milk)+repeat(11,i=>circle(110+i*18,211,6,'#393f38'))+text('TOTAL',200,79,29,ink,mono)+line('M121 95H279',ink,2)+text('$84.50',200,140,39,ink,mono)+repeat(31,i=>rect(122+i*5,157,i%3+1,29,ink))),
 'road-sign-timer':()=>poster('#69add1',hill+rect(190,116,21,114,'#d6d8c6')+rect(68,34,264,116,milk,12)+rect(74,40,252,104,'#16654a',8)+text('00:15',168,110,50,milk,mono)+arrow(278,92,milk,-45,.95)),
 'role-network-web':()=>poster('#11222a',network(mint,(x,y,i)=>circle(x,y,i===4?42:27,i===4?mint:lilac)+person(x,y,ink,i===4?.58:.34))),
 'roller-shutter':()=>poster(ink,text('GOLD',200,140,100,gold)+repeat(6,i=>rect(0,12*i,400,10,'#575356'))+repeat(6,i=>rect(0,158+i*12,400,10,'#575356'))+star(279,100,24,milk,4,.22)),
 'route-map-journey':()=>poster('#e0eee6',grid(blue)+path('M-15 0H138L192 43 146 101 113 86 74 195 21 184Z M200 214L222 153 276 123 299 49 340 37 401 74V225Z','#8bcd95')+line('M71 145Q170 7 321 77',red,5)+ping(72,145,red)+ping(321,77,red)+at(190,70,path('M-33 8L-11 0 -30 -24 -18 -24 6 -5 35 -2 38 3 0 9 -14 29 -23 30 -15 10Z',ink),-17)),
 'search-rank':()=>poster('#e0dbfa',widget(199,63,294,'Search',milk)+ring(87,60,11,blue,4)+line('M95 68l12 12',blue,4)+rect(68,106,259,14,blue,6)+rect(68,143,204,12,'#aaa4c4',6)+rect(68,178,168,12,'#aaa4c4',6)+star(296,137,58,gold,12,.8)+text('#1',296,152,43)),
 'slot-reel':()=>poster('#390c29',rect(52,40,296,145,red,25)+repeat(3,i=>rect(67+i*91,55,84,115,milk,13)+text('7',109+i*91,147,95,i===1?red:ink))+repeat(12,i=>circle(77+i*22,31,5,gold)),pink),
 'split-flap-stats':()=>poster('#e8e2d3',repeat(4,i=>rect(26+i*89,50,80,125,ink,10)+text('2946'[i],66+i*89,146,97,milk,mono)+rect(26+i*89,110,80,4,'#393837'))),
 'stage-spotlight':()=>poster(ink,group('',path('M121 0L94 183H311L160 0Z',gold),.5)+group('',path('M300 0L85 183H309L327 0Z',milk),.35)+'<ellipse cx="200" cy="184" rx="115" ry="14" fill="#ffd778"/>'+person(200,144,ink,.84)+star(235,75,19,milk,4,.2)),
 'stamp-verdict':()=>poster('#e3d8b6',repeat(9,i=>rect(44,19+i*24,i%3?311:208,6,'#c0b393',3))+at(199,114,rect(-135,-55,270,110,red,14)+rect(-127,-47,254,94,milk,8)+text('PASS',0,29,82,red)+rect(-121,-43,242,86,'url(#dots)'),-14)),
 'sticker-poster':()=>poster(pink,grid(milk)+at(102,95,star(0,0,84,milk,11,.8)+star(0,0,76,blue,11,.8)+text('HEY',0,14,41,milk),-17)+at(282,113,circle(0,0,86,milk)+face(0,0,79),16)+star(194,161,52,mint,5,.51)),
 'sticky-note-wall':()=>poster('#ae8c6c',repeat(6,i=>note(99+i%3*100,62+Math.floor(i/3)*100,[pink,mint,gold,lilac,gold,milk][i],[-9,5,13,8,-6,-11][i],['A','B','C','?!','✓','+'][i]))),
 'team-seats':()=>poster(ink,text('S T U D I O',200,62,34,gold)+repeat(3,i=>at(100+i*100,127,rect(-34,-37,68,69,i===2?mint:lilac,15)+line('M-34 41H34M0 41V71M-26 71H26',milk,6)+text(i===2?'+':'0'+(i+1),0,9,31)))),
 'venn-overlap':()=>poster('#25213f',circle(151,112,84,pink)+circle(249,112,84,blue)+path('M200 44A84 84 0 0 1 200 180A84 84 0 0 1 200 44',lilac)+star(200,112,29,milk,4,.36)),
 'vhs-pause':()=>poster('#311051',circle(192,89,63,pink)+city+repeat(56,i=>rect(0,i*4,400,2,'#1113'))+circle(31,30,7,red)+text('REC',71,36,18,milk,mono)+text('00:03:18',317,207,19,milk,mono)+rect(174,74,17,69,milk)+rect(209,74,17,69,milk),blue),
 'whip-pan-cut':()=>poster('#121037',repeat(54,i=>rect(i*61%330-128,4*i,i%4*75+62,2+i%4,[blue,lilac,mint][i%3]))+at(238,110,arrow(0,0,gold,0,1.9),-9)),
 'widescreen-credits':()=>poster('#df9973',circle(335,77,29,gold)+hill+text('The End',173,129,58,milk,serif)+credits,'#73415b')
};

const looks={
 'editorial-collage':()=>poster('#f8e6cd',rect(68,16,254,192,'url(#dots)')+at(145,121,page(milk,ink),-12,1.45)+circle(248,117,75,red)+person(242,123,ink,1.4)+at(200,104,rect(-73,-12,146,24,gold),-9)),
 'modern-ui-screen-first':()=>poster('#c4c8fd',web(200,116,milk)+rect(87,91,63,82,blue,8)+face(119,126,22)+repeat(3,i=>rect(170,99+i*24,130-i*18,10,i?lilac:ink,4))+cursor(246,127,.75)),
 'hybrid-cinematic-ui':()=>poster('#294877',circle(266,100,47,gold)+city+credits+widget(143,113,171,'▶   01:28',milk)+cursor(193,125,.55),pink),
 'graphic-noir':()=>poster('#dad9d4',circle(230,104,91,red)+person(225,148,ink,2)+repeat(8,i=>at(200,12+i*30,rect(-214,-7,428,15,ink),-19))),
 'graphic-fashion-cel':()=>poster('#efbe86',circle(195,82,66,red)+path('M141 225L185 59 253 84 327 225Z',blue)+path('M187 52L147 73 98 212 176 183 213 119Z',milk)+path('M222 58L294 91 374 183 259 133 220 114Z',ink)+circle(214,51,31,'#b96036')+path('M179 45Q202 -12 250 34L238 63 222 40Z',ink)),
 'live-testimonial':()=>poster('#e1adc3',person(204,139,'#4c3041',1.65)+face(205,90,44,'#f6a16d')+rect(0,192,400,33,ink)+text('“ It all started here. ”',200,215,18,milk,serif)+circle(39,31,8,red)+text('REC',77,38,19,ink,mono),gold),
 'modern-kinetic':()=>poster(gold,group('translate(22) skewX(-12)',text('MOVE',200,110,110)+text('FAST',198,199,103,red))),
 'modern-kinetic.line-cards':()=>poster('#18192b',repeat(3,i=>at(200,54+i*59,widget(0,0,[210,287,173][i],['ONE LINE','ONE THOUGHT','ONE BEAT'][i],[milk,gold,mint][i]),i%2?4:-4))),
 'stage-3d':()=>poster('#473aa7',path('M0 178L400 137V225H0Z','#9885f9')+rect(142,129,114,66,'#b7aafe')+'<ellipse cx="199" cy="129" rx="57" ry="16" fill="#efe8ff"/>'+ball(199,87,47,gold)+ball(287,173,31,pink)+ball(100,170,18,mint))
};


const templates={
 'brand-profile-arc':()=>poster('#242045',rect(85,25,230,175,milk,17)+face(200,82,41)+text('STUDIO',200,155,29)+rect(145,168,110,6,red,3)),
 'bug-hunt-project':()=>poster('#cce1ef',web(183,108,milk)+text('404',182,146,66,red)+ring(239,129,49,ink,9)+line('M273 165l43 43',ink,16)),
 'business-mode-switch':()=>poster(blue,rect(76,52,248,121,mint,61)+circle(259,112,49,ink)+text('ON',145,126,41)),
 'common-ground-match':()=>poster('#523787',at(112,105,rect(-62,-77,124,155,pink,13)+face(0,-8,43),-9)+at(286,111,rect(-62,-77,124,155,mint,13)+face(0,-8,43),9)+star(200,119,44,milk,4,.42)),
 'constellation-network-tip':()=>poster('#080d2c',repeat(60,i=>circle(i*63%400,i*i*43%225,i%2+1,milk))+network(lilac,(x,y)=>star(x,y,18,gold,4,.24)),blue),
 'day-log-diary':()=>poster('#fab654',sun(81,73,31,milk)+hill+city+text('07:30',219,150,72,milk,mono)),
 'first-reply-inbox':()=>poster(mint,rect(90,68,220,130,milk,6)+line('M90 68L200 151 310 68',blue,6)+circle(300,60,37,red)+text(1,300,75,43,milk)),
 'focus-zone-desktop':()=>poster(lilac,web(201,106,ink)+rect(104,88,140,67,mint,6)+text('FOCUS',174,132,30)+cursor(245,135,.68)),
 'meal-map':()=>poster('#ffd66c',repeat(3,i=>at(76+i*124,112,circle(0,0,59,milk)+circle(0,0,45,['#ff7750','#a1c853','#d07d40'][i])+repeat(5,j=>at(0,0,circle(0,-24,9,gold),j*72))+circle(0,0,11,milk)))),
 'momentum-close-cta':()=>poster(ink,repeat(3,i=>arrow(90+i*100,145-i*32,[blue,pink,gold][i],-18,1.1+i*.32))+cursor(284,102)),
 'notebook-stat-intro':()=>poster('#eadcc5',grid('#826040',17)+repeat(7,i=>circle(24,14+32*i,7,ink))+text('84%',209,141,92,blue,serif)+line('M93 167Q235 143 315 166',red,6)),
 'numbered-tip-chapter':()=>poster(red,circle(121,111,78,ink)+text('03',121,138,81,milk)+text('TIP',288,139,82,milk)),
 'origin-story-film':()=>poster('#cfb285',city+repeat(10,i=>rect(i*43,198,26,18,milk,3))+text('1998',205,113,69,milk,serif)),
 'pivot-plan-slider':()=>poster(ink,line('M60 146H340',milk,9)+circle(249,146,22,red)+widget(249,80,139,'PLAN B',gold)),
 'pour-ritual':()=>poster('#ffcc9e',path('M168 0L213 130 204 130 144 0Z','#e88028')+path('M130 98H272L254 200H148Z',milk)+path('M140 123H262L251 195H151Z','#914522')+repeat(5,i=>circle(176+i*14,125+i*47%58,6,gold))),
 'problem-spiral':()=>poster('#222041',line('M197 112C192 75 262 86 236 136C197 211 95 153 124 78C166 -31 349 21 305 150Q267 248 91 211',pink,12)+text('?',86,92,74,milk)),
 'recipe-in-verbs':()=>poster('#e8efbd',at(197,109,text('CHOP',0,-12,78,ink)+text('MIX',0,71,95,red),-7)),
 'say-no-story':()=>poster('#ebd9cb',calendar+at(200,114,rect(-81,-58,162,116,ink,7)+text('NO',0,29,83,red),-12)),
 'skill-loop-explainer':()=>poster(lilac,loop+star(197,111,54,blue,6,.67)+check(197,111,milk)),
 'tasting-notes-label':()=>poster('#461627',ring(200,112,90,gold,2)+ring(200,112,84,gold,1)+text('Nº 5',200,131,66,milk,serif)+text('O A K',200,165,16,gold,serif)),
 'value-list':()=>poster('#fff5d1',repeat(3,i=>at(97,57+i*56,circle(0,0,21,blue)+text(i+1,0,9,26,milk)+rect(38,-7,182-i*30,15,ink,6)))),
 'week-planner-burnout':()=>poster('#4a2546',calendar+repeat(7,i=>at(44+i*52,112,line('M-16 -16L16 16M16 -16L-16 16',red,6))))
};

// Motion studies. Poster art stays independent of any private production using the move.
const wave=(c,amp=1)=>repeat(37,i=>{const h=8+amp*(1+Math.sin(i*.58))*33;return rect(36+i*9,112-h,5,h*2,c,3)});
const streak=(label,c)=>repeat(6,i=>group('',text(label,90+i*25,143,85,c),(i+1)**2/36));
const brush=c=>path('M41 67L311 39 283 49 377 43 350 85 367 91 353 149 39 181 66 165 23 169Z',c);
const moves={
 'glyph-swap':()=>poster(ink,text('a',97,155,144,pink,serif)+arrow(201,118,milk,0,.7)+text('A',305,153,118,mint)),
 'seed-morph':()=>poster('#062e28',circle(68,161,10,mint)+circle(150,139,29,mint)+ball(277,104,77,mint)),
 'spacing-redline':()=>poster('#ffefdd',rect(44,47,96,131,lilac,12)+rect(260,47,96,131,lilac,12)+line('M140 30V195M260 30V195M140 114H260',red,3)+widget(200,114,88,'24 px',red,milk)),
 'state-spec-lerp':()=>poster('#102046',repeat(3,i=>rect(53,32+i*65,104+i*97,38,[blue,lilac,mint][i],12)+text([32,64,96][i],112+i*95,59+i*65,23,ink,mono))),
 'word-rise':()=>poster(blue,text('UP',102,181,63,lilac)+text('UP',197,132,63,milk)+text('UP',292,83,63,gold)),
 'verdict-stamp':()=>poster('#f1e2cd',pageAt()+at(200,109,ring(0,0,81,rustRed,6)+ring(0,0,71,rustRed,2)+rect(-106,-28,212,56,rustRed,5)+text('APPROVED',0,12,35,milk),-13)),
 'brush-box':()=>poster(ink,brush(gold)+at(199,110,text('BOLD',0,24,70,ink),-6)),
 'paint-pour':()=>poster(blue,path('M0 0H400V81Q365 78 361 106C357 218 295 212 292 117S212 70 205 130 139 191 136 111 83 20 74 119 6 199 0 183Z',pink)),
 'grid-fold':()=>poster('#231830',repeat(4,i=>repeat(4,j=>at(112+44*i,30+j*43,rect(0,0,39,36,[mint,lilac,pink,gold][i],4),i<2?-12:12)))),
 'product-cutout':()=>poster('#d4c5fa',grid(milk)+at(200,110,rect(-50,-76,100,162,milk,22)+rect(-42,-69,84,147,blue,17)+rect(-28,-88,56,26,ink,7)+text('POP',0,15,34,gold),14)+star(95,53,25,milk,4,.35)),
 'karaoke-paper-patch':()=>poster('#2a2542',text('sing',103,133,57,milk,serif)+at(262,115,rect(-84,-40,168,80,gold,5)+text('along',0,18,55,ink,serif),-5)),
 'phase-wave':()=>poster('#10283e',wave(mint)+group('translate(18 0)',wave(pink,.6),.75)),
 'odometer':()=>poster(ink,repeat(3,i=>rect(53+100*i,49,94,128,milk,12)+text(i+7,100+i*100,142,94,ink,mono))+line('M51 112H349',ink,3)),
 'score-roll':()=>poster('#0a4944',star(95,108,53,gold,5,.55)+text('+500',254,136,77,milk,mono)),
 'keyword-collapse':()=>poster(milk,arrow(56,112,blue,0,.8)+text('KEY',201,134,65,ink)+arrow(344,112,blue,180,.8)),
 'hand-notation':()=>poster('#faf3d7',text('Note',190,133,70,ink,serif)+line('M262 64C90 21 24 178 179 174S344 37 209 57',red,5)),
 'caption-hug':()=>poster(mint,widget(200,84,242,'AUTO WIDTH',ink,milk)+widget(200,140,113,'TEXT',ink,milk)),
 'sfx-pacer':()=>poster('#151329',wave(lilac,.76)+rect(210,25,6,176,gold)+star(213,112,35,gold,6,.44)),
 'perspective-plane':()=>poster('#291547',repeat(13,i=>line(`M200 20L${i*65-190} 230M0 ${45+i*i*1.4}H400`,pink,1))+ball(200,78,54,lilac)),
 'focus-pull':()=>poster('#26113e',repeat(10,i=>group('',circle(100,118,49+i*3,pink),.09))+ball(263,116,58,gold)+ring(263,116,71,milk,2)),
 'lit-material':()=>poster('#45230b',ball(200,116,88,'#d79953')+star(151,71,43,milk,4,.14),'#e5c4a1'),
 'syllable-wave':()=>poster('#fddeba',repeat(4,i=>text('LA',70+i*87,126+Math.sin(i*1.8)*46,55,[red,ink,blue,ink][i]))),
 'brush-band':()=>poster(milk,brush(blue)+line('M65 143L313 93',mint,9)),
 'echo-stack':()=>poster('#161725',repeat(4,i=>group('',text('ECHO',200,80+i*39,73,lilac),.16+i*.28))),
 'ticker-band':()=>poster(ink,at(200,111,rect(-250,-43,500,86,mint)+text('LIVE   +   LIVE   +   LIVE',0,17,43,ink,mono),-11)),
 'outline-giant':()=>poster(blue,text('Aa',200,172,195,milk).replace('<text ', '<text stroke="#fff8e8" stroke-width="9" ')+text('Aa',200,172,195,blue)),
 'slam':()=>poster(red,burst('#df381b')+at(202,107,text('SLAM',0,34,100,ink),-9)),
 'lyric-card-track':()=>poster('#301836',wave(pink,.5)+at(200,110,rect(-95,-50,190,100,milk,8)+text('Lyrics',0,15,45,ink,serif),-6)),
 'cursor-drive':()=>poster(lilac,line('M38 182C28 43 255 25 211 120S80 88 282 68',blue,6)+cursor(275,58,1.4)),
 'blur-while-moving':()=>poster(ink,streak('GO',mint)),
 'measured-exit':()=>poster('#eff2fc',repeat(14,i=>rect(40+i*24,162,2,i%3?12:25,ink))+rect(121,49,86,86,blue,19)+arrow(269,92)),
 'oversize-arrival':()=>poster(gold,repeat(5,i=>ring(200,112,90-16*i,ink,3))+ball(200,112,62,red)),
 'carry-across-seam':()=>poster(blue,rect(200,0,200,225,pink)+line('M69 112H333',milk,4)+ball(200,112,64,gold))
};
const rustRed='#bb3325';
const pageAt=()=>at(200,112,page(),8,1.65);
const recipes={
 'kinetic-explainer':()=>poster(ink,text('WHY',143,153,96,milk)+at(300,106,text('?',0,51,154,mint),16)),
 'concept-motion':()=>poster('#ebe4d5',repeat(7,i=>circle(60+i*45,140-70*Math.sin(i*.52),13+i*3,[red,blue,ink][i%3]))),
 'modern-ui-tutorial':()=>poster(mint,web(200,112,milk)+rect(88,78,68,84,lilac,6)+rect(170,78,139,31,ink,8)+rect(170,119,95,34,blue,6)+cursor(218,123,.83)),
 'live-testimonial-clip':()=>poster('#efbaa2',person(200,152,ink,1.8)+face(200,91,47)+text('“',74,144,143,milk,serif)+text('”',330,144,143,milk,serif)),
 'editorial-story':()=>poster('#f4e6bf',grid('#957c55')+at(132,108,page(),-12,1.36)+circle(263,102,72,red)+person(264,139,ink,1.46)+rect(191,77,147,18,gold)),
 'lyric-video':()=>poster('#311e53',wave(pink)+widget(200,111,170,'SING IT',milk)),
 'stage-explainer':()=>poster('#162e44',path('M23 230L150 135H250L377 230Z',lilac)+ball(201,120,54,pink)+ball(302,170,25,mint)+ball(98,177,28,gold))
};


// For flash/dip demos the midpoint itself is blank. Show the transition in context, then play the actual clip on hover.
const flash=(c,width)=>poster('#463874',city+path(`M${200-width} 0H${228+width}L${200+width} 225H${172-width}Z`,c)+star(200,112,97,c,8,.32));
const wipe=(c,angle,fill)=>poster(blue,city+at(200,112,rect(0,-260,270,520,c)+fill,angle));
const bars=(c,art)=>poster(ink,wave(c,.83)+art);
const demos={
 'color-parade':()=>poster(ink,repeat(3,i=>at(10+i*126,16,wave([red,mint,blue][i]),0,.32))+repeat(3,i=>text('RGB'[i],75+i*126,162,65,[red,mint,blue][i]))),
 'transition-bloom-flash':()=>poster('#451932',city+ball(200,113,83,pink)+star(175,92,82,milk,10,.46)),
 'transition-color-flash':()=>flash(gold,68),
 'transition-dip-to-black':()=>poster('#ea917c',city+repeat(13,i=>group('',rect(i*31,0,32,225,ink),1-Math.abs(i-6)/7))),
 'transition-dip-to-white':()=>poster('#279377',city+repeat(13,i=>group('',rect(i*31,0,32,225,milk),1-Math.abs(i-6)/7))),
 'transition-exposure-flash':()=>flash(milk,22),
 'transition-underexposure-transition':()=>poster('#fa8e42',circle(99,102,66,gold)+city+group('',rect(200,0,200,225,ink),.8)+text('−2',286,133,56,milk,mono)),
 'audio-ambience':()=>poster('#142640',repeat(6,i=>ring(200,109,30+i*17,mint,2))+wave(lilac,.47)),
 'audio-de-essing':()=>bars(pink,widget(200,111,139,'S S S',milk)+line('M142 144L258 78',red,5)),
 'audio-gate':()=>bars(blue,rect(131,25,8,174,gold)+rect(261,25,8,174,gold)),
 'audio-limiter':()=>bars(mint,line('M31 66H369M31 159H369',red,5)),
 'audio-voice-over':()=>bars(lilac,rect(158,28,84,111,gold,42)+line('M143 99C143 174 257 174 257 99M200 155V193M169 193H231',milk,8)),
 'edit-filler-removal':()=>poster('#fff3d8',text('Um...',196,132,77,ink,serif)+line('M87 152L315 77M92 121L305 114',red,7)),
 'edit-silence-removal':()=>bars(mint,rect(145,0,110,225,ink)+line('M145 112H255',mint,4)+line('M145 49V176M255 49V176',red,6)),
 'pacing-reverse-motion':()=>poster(pink,arrow(98,112,ink,180,1.3)+arrow(200,112,ink,180,1.3)+arrow(302,112,ink,180,1.3)),
 'transition-blur-dissolve':()=>poster('#145986',repeat(14,i=>group('',circle(117+i*11,111,66,i>6?pink:gold),.17))),
 'transition-cross-dissolve':()=>poster(ink,group('',circle(151,111,78,pink),.84)+group('',circle(249,111,78,mint),.73)+line('M62 43L338 181M62 181L338 43',milk,3)),
 'transition-dissolve':()=>poster('#ffc384',city+repeat(110,i=>rect(133+(i*107)%266,(i*31)%225,16,16,milk))),
 'transition-horizontal-blur':()=>poster(ink,repeat(36,i=>rect(22+i*71%145,21+5*i,120+147*Math.sin(i*.08),3,i%2?pink:gold))),
 'transition-smooth-wipe':()=>wipe(gold,21,arrow(87,1,ink)),
 'transition-soft-edge-wipe':()=>wipe(mint,-13,repeat(12,i=>group('',rect(-i*7,-180,8,360,mint),1-i/12))),
 'transition-whip-pan-down':()=>poster(ink,repeat(17,i=>rect(i*24,15+(i*19)%100,12,111,blue))+arrow(201,112,milk,90,2)),
 'transition-whip-tilt':()=>poster(red,group('rotate(-22 200 112)',city)+arrow(192,110,milk,-41,2)),
 'vfx-image-stabilization':()=>poster('#c9c1f3',line('M36 96L74 58 118 159 179 67 227 123 274 111H365',ink,7)+ring(294,111,51,milk,4)),
 'vfx-reverse-playback':()=>poster(blue,path('M195 52L86 112 195 172ZM311 52L202 112 311 172Z',milk)),
 'vfx-stabilization':()=>poster('#292945',grid(lilac)+line('M44 111H356',mint,5)+ring(200,111,76,gold,4)+circle(200,111,14,gold))
};


const splitTrack=(cut)=>poster(ink,rect(30,39,340,68,blue,9)+rect(200,39,170,68,gold,9)+rect(30,114,340,69,blue,9)+rect(cut,114,370-cut,69,gold,9)+group('translate(30 100) scale(.85 .43)',wave(milk))+line(`M200 20V110H${cut}V204`,milk,4));
const cinema={
 'held-performance':()=>poster('#c79368',rect(75,38,247,150,'#fae7b4')+person(198,139,ink,1.3)+line('M23 65V22H76M323 22H377V65M23 159V202H76M323 202H377V159',milk,5)),
 'motivated-reveal':()=>poster('#23455e',circle(272,96,71,gold)+person(268,151,ink)+rect(0,0,139,225,'#1b1b28')+arrow(117,112,milk)),
 'reaction-cut':()=>poster('#ead6bb',person(76,165,ink,2.55)+face(266,111,68)+repeat(3,i=>at(266,111,line('M0 -82V-99',red,7),12+i*20))),
 'cut-on-action':()=>poster(blue,rect(200,0,200,225,red)+repeat(4,i=>group('',circle(62+49*i,152-21*i,37,milk),.15+i*.27))+line('M199 23V202',ink,4)+arrow(312,58,milk,-23,.75)),
 'match-cut':()=>poster('#ffa059',rect(200,0,200,225,ink)+sun(100,112,49,milk)+ring(300,112,51,milk,6)+ring(300,112,39,milk,2)+circle(300,112,9,milk)),
 'j-cut':()=>splitTrack(120),
 'l-cut':()=>splitTrack(279),
 'ui-action-focus':()=>poster('#242449',web(200,112,milk)+widget(185,129,152,'SAVE',blue,milk)+cursor(201,126,.87)+ping(201,126,red)+circle(296,91,25,mint)+check(296,91,ink))
};


const pictures=new Map();
for (const [kind,collection] of Object.entries({style:filmArt,editstyle:edit,look:looks,template:templates,move:moves,recipe:recipes,technique:demos,cinematic:cinema,practice:practices,resource:resources})) {
  for (const [id,paint] of Object.entries(collection)) pictures.set(kind+':'+id,paint);
}
export function thumbnailArt(kind,id) {
  const paint=pictures.get(kind+':'+id);
  return paint ? paint() : null;
}


export const artworkKeys = Object.freeze([...pictures.keys()]);
