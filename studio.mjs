// Every workspace uses bundled social adapters. WAVE artwork is an optional local resource.
import path from 'node:path';
import {APP,trusted} from './workspace.mjs';
import {loadBrandIcons,loadUiIcons,uiIconNames} from './tooling/production-house/server/brand-icons.mjs';

export async function studioOptions(root) {
  const waveRoot=process.env.WAVE_ROOT || (trusted(root)?path.resolve(APP,'../../design-system/wave'):null);
  return {
    localFileActions:trusted(root)&&process.platform==='darwin',
    brandIconLoader:()=>loadBrandIcons({waveRoot}),
    uiIconLoader:()=>new Map([...loadUiIcons(),...loadBrandIcons({waveRoot,names:uiIconNames,category:null})])
  };
}
