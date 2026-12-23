// PH-UI-001 · Every button icon exists in the drawn set, so a copy without WAVE never shows a blank control.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {loadUiIcons,uiIconNames} from '../tooling/production-house/server/brand-icons.mjs';

const dir=new URL('../tooling/production-house/projector/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name,dir),'utf8');
const drawn=loadUiIcons();

test('PH-UI-001: every icon set on a button is drawn, named in WAVE when it has one, and styled',()=>{
  const css=read('styles.css'),used=new Set(['close']);
  for(const name of fs.readdirSync(dir).filter(name=>/\.(mjs|html)$/.test(name))) {
    const text=read(name);
    for(const [,key] of text.matchAll(/data-lead="([a-z-]+)"/g)) used.add(key);
    // the key is the last argument: leadIcon(button(…), 'copy')
    for(const line of text.split('\n')) if(line.includes('leadIcon(')||/^\s*\}.*, '[a-z-]+'\)/.test(line)) for(const [,key] of line.matchAll(/\), '([a-z-]+)'\)/g)) if(drawn.has(key)) used.add(key);
  }
  for(const [,key] of css.matchAll(/\[data-lead="([a-z-]+)"\]/g)) used.add(key);
  assert.ok(used.size>=18,[...used].join());
  for(const key of used) {
    assert.match(drawn.get(key)??'',/^<svg .*<path /,key+' has no drawn icon');
    if(key!=='close') assert.ok(css.includes(`[data-lead="${key}"] { --lead: url(/production-house/ui-icons/${key}.svg)`),key+' has no style');
    assert.ok(uiIconNames[key]||['explore','stock'].includes(key),key+' has no WAVE name');
  }
});

test('PH-UI-001: icons are shapes, never text glyphs, and a dialog closes with the shared icon button',()=>{
  for(const [key,svg] of drawn) assert.doesNotMatch(svg,/<text/,key);
  for(const name of fs.readdirSync(dir).filter(name=>name.endsWith('.mjs'))) assert.doesNotMatch(read(name),/button(?:'|\()[^\n]{0,12}t\('Close'\)/,name);
  assert.doesNotMatch(read('index.html'),/<button[^>]*>Close</);
});

test('PH-UI-001: reduced motion survives a browser that lacks a newer selector',()=>{
  // one unknown selector voids its whole list, so ::details-content always stands alone
  for(const [,list] of read('styles.css').replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]*::details-content[^{}]*)\{/g)) assert.doesNotMatch(list.replace(/^\s*@supports.*$/,''),/,/,list.trim());
  assert.match(read('styles.css'),/prefers-reduced-motion: reduce\) \{\s+\*, \*::before, \*::after \{ transition: none !important; animation: none !important;/);
});
