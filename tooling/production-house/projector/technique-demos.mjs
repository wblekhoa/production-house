// Original geometric schematics: explain mechanics, never impersonate film evidence.
import { leadIcon } from './ui-states.mjs';
import { itemText } from './library-groups.mjs';
import { lang, t } from './i18n.mjs';
export const demoIds = ['held-performance', 'motivated-reveal', 'reaction-cut', 'cut-on-action', 'match-cut', 'j-cut', 'l-cut', 'ui-action-focus'];
export function demoState(id, time) {
  if (!demoIds.includes(id) || !Number.isFinite(time)) throw Error('Invalid demo');
  const t = Math.max(0, Math.min(6, time));
  const ramp = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const boundaries = {'held-performance':[1,3], 'motivated-reveal':[1,4], 'reaction-cut':[3,4.5], 'cut-on-action':[3,5], 'match-cut':[3,3.1], 'j-cut':[2,3], 'l-cut':[3,4], 'ui-action-focus':[1,3.3]}[id];
  return { t, phase: t < boundaries[0] ? 0 : t < boundaries[1] ? 1 : 2,
    reveal: ramp(1, 4), reach: ramp(0, 5), cut: t >= 3,
    pointing: ramp(1, 2), responding: ramp(3, 4),
    picture: t >= 3 ? 'B' : 'A', audio: t >= (id === 'j-cut' ? 2 : 4) ? 'B' : 'A',
    panelOpacity: 1 - ramp(2, 3), chartOpacity: ramp(3.3, 4.3),
  };
}

export function createTechniqueDemo(technique, document, window) {
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const root = el('figure', undefined, 'technique-demo');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 600 260'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', t('Demo of {0}', lang === 'vi' ? technique.title : technique.english));
  const stateLabel = el('p', '', 'demo-state');
  const controls = el('div', undefined, 'demo-controls');
  const play = leadIcon(el('button', t('Play the demo'), 'button'), 'play'); play.type = 'button';
  const range = el('input'); range.type = 'range'; range.min = '0'; range.max = '6'; range.step = '0.01'; range.value = '0'; range.setAttribute('aria-label', t('Demo time'));
  const clock = el('output', '0.0 / 6s');
  controls.append(play, range, clock);
  root.append(svg, stateLabel, controls, el('figcaption', t('Original diagram · 6 seconds · no sound'), 'muted'));
  let animation = null, current = 0, previous = null, disposed = false;
  const draw = (tag, attrs, text) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text !== undefined) n.textContent = text;
    svg.append(n); return n;
  };
  const rect = (x, y, w, h, fill = 'var(--border-color-neutral-subtle)', more = {}) => draw('rect', { x, y, width: w, height: h, rx: 10, fill, ...more });
  const text = (x, y, content, more = {}) => draw('text', { x, y, fill: 'var(--text-color-neutral-default)', 'font-size': 15, 'text-anchor': 'middle', ...more }, content);
  const line = (x1,y1,x2,y2,more={}) => draw('line',{x1,y1,x2,y2,stroke:'var(--text-color-neutral-subtle)','stroke-width':4,'stroke-linecap':'round',...more});
  const person = (x, name, active) => { draw('circle',{cx:x,cy:100,r:27,fill:active?'var(--text-color-neutral-default)':'var(--border-color-neutral-matte)'}); rect(x-32,136,64,57,active?'var(--text-color-neutral-subtle)':'var(--border-color-neutral-subtle)'); text(x,223,name); };
  function render(time) {
    const s = demoState(technique.id, time); current = s.t; svg.replaceChildren();
    range.value = String(s.t); clock.textContent = `${s.t.toFixed(1)} / 6s`;
    stateLabel.textContent = itemText(technique.steps[s.phase]);
    root.dataset.time = s.t.toFixed(2); root.dataset.phase = String(s.phase);
    rect(1,1,598,258,'var(--surface-page-neutral-subtle)');
    if (technique.id === 'held-performance' || technique.id === 'reaction-cut') {
      const reaction = technique.id === 'reaction-cut', b = reaction && s.cut;
      person(b ? 55 : 190, t('A · speaks'), !b); person(b ? 300 : 410, t('B · listens'), b || s.responding > .5);
      if (!reaction) { line(218,150,218+s.pointing*72,150-s.pointing*40); line(421,97,439+s.responding*14,97); text(300,37,t('Camera holds · the action goes on')); }
      else { text(300,37,b?t('Cut to B · A is still heard'):t('Information from A')); if(b) text(300,70,t('… B gets it')); }
    } else if (technique.id === 'motivated-reveal') {
      rect(350-s.reveal*35,80,120,126,'var(--border-color-neutral-matte)'); text(410-s.reveal*35,148,t('Subject'));
      rect(290-s.reveal*235,38,240,187,'var(--text-color-neutral-secondary)'); text(410-s.reveal*235,145,t('Foreground'), {fill:'var(--surface-neutral-default)'});
      text(300,239,t('The camera slides sideways and reveals the subject'));
    } else if (technique.id === 'cut-on-action') {
      const x = 105 + s.reach * 325;
      const scale = s.cut ? 1.25 : 1, screenX = value => (value-300)*scale+300;
      rect(screenX(415),144-40*scale,80*scale,80*scale,'var(--border-color-neutral-matte)'); text(screenX(455),152,t('Object'));
      line(screenX(70),146,screenX(x),146); draw('circle',{cx:screenX(x),cy:146,r:18*scale,fill:'var(--text-color-neutral-default)'});
      text(300,34,s.cut?t('Close shot · same moment of the action'):t('Wide shot · the hand moves in'));
      text(300,245,t('The action is {0}% done · it does not restart', Math.round(s.reach*100)));
    } else if (technique.id === 'match-cut') {
      rect(40,45,520,172,s.cut?'var(--border-color-neutral-subtle)':'var(--surface-neutral-secondary)');
      draw('circle',{cx:300,cy:130,r:65,fill:'var(--surface-neutral-default)',stroke:'var(--text-color-neutral-subtle)','stroke-width':3});
      if(!s.cut) { line(300,130,300,88); line(300,130,330,145); }
      else { draw('circle',{cx:300,cy:130,r:46,fill:'none',stroke:'var(--border-color-neutral-emphasis)','stroke-width':2}); line(392,85,392,181); }
      text(300,242,s.cut?t('Shot B · a plate'):t('Shot A · a clock'));
    } else if (technique.id === 'j-cut' || technique.id === 'l-cut') {
      const audioBoundary = technique.id === 'j-cut' ? 2 : 4;
      text(300,35,t('Seeing {0} · hearing {1}', s.picture, s.audio));
      for (const [y,label,boundary] of [[76,t('Picture'),3],[145,t('Audio'),audioBoundary]]) {
        text(45,y+28,label); rect(90,y,boundary*75,48,'var(--border-color-neutral-subtle)'); rect(90+boundary*75,y,(6-boundary)*75,48,'var(--text-color-neutral-secondary)');
        text(90+boundary*37.5,y+29,'A'); text(90+boundary*75+(6-boundary)*37.5,y+29,'B',{fill:'var(--surface-neutral-default)'});
      }
      line(90+s.t*75,64,90+s.t*75,210,{stroke:'var(--fill-info-default)','stroke-width':2});
      for(const seconds of [0,3,6]) text(90+seconds*75,242,`${seconds}s`);
    } else if (technique.id === 'ui-action-focus') {
      for(let x=30;x<600;x+=25) for(let y=30;y<240;y+=25) draw('circle',{cx:x,cy:y,r:1,fill:'var(--border-color-neutral-matte)'});
      if(s.panelOpacity > 0) {
        rect(160,40,280,182,'var(--surface-neutral-default)',{stroke:'var(--border-color-neutral-matte)',opacity:s.panelOpacity});
        rect(185,65,230,60,'var(--surface-neutral-secondary)',{opacity:s.panelOpacity});
        rect(215,148,170,42,'var(--text-color-neutral-default)',{opacity:s.panelOpacity}); text(300,175,s.t < 2?'Import':t('Closing…'),{fill:'var(--surface-neutral-default)',opacity:s.panelOpacity});
        if(s.t>1 && s.t<2) draw('circle',{cx:365,cy:180,r:12,fill:'none',stroke:'var(--fill-info-default)','stroke-width':3});
      }
      if(s.chartOpacity > 0) { line(190,130,410,130,{opacity:s.chartOpacity}); for(const x of [155,275,395]) rect(x,102,70,56,'var(--border-color-neutral-matte)',{opacity:s.chartOpacity}); }
      text(300,246,s.t<3?t('The panel finishes and closes'):t('The panel is closed, the result appears'));
    }
  }
  function pause() { if(animation !== null) window.cancelAnimationFrame(animation); animation = null; previous = null; play.textContent = current >= 6 ? t('Play again') : t('Play the demo'); }
  function tick(now) {
    if(disposed) return;
    if(previous !== null) render(current + Math.min((now-previous)/1000,.1));
    previous = now;
    if(current >= 6) pause(); else animation = window.requestAnimationFrame(tick);
  }
  play.addEventListener('click', () => { if(animation !== null) { pause(); return; } if(current >= 6) render(0); play.textContent=t('Pause'); animation=window.requestAnimationFrame(tick); });
  range.addEventListener('input', () => { pause(); render(Number(range.value)); play.textContent=current>=6?t('Play again'):t('Play the demo'); });
  render(0);
  return { element: root, dispose() { disposed = true; pause(); }, render };
}
