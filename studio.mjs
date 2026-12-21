// Only operator-selected installations supply provider adapters. A data folder alone is never executable.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {trusted} from './workspace.mjs';

export async function studioOptions(root) {
  if (!trusted(root)) return {};
  const load = p=>import(pathToFileURL(path.join(root,'tooling',p+'.mjs')));
  const module = p=>load('production-house/'+p);
  const [publish,icons,wave,read,analytics,refresh,calendar,check,move]=await Promise.all([
    load('publish/review-server'),module('server/brand-icons'),module('server/wave-tokens'),
    module('workspace/publishing'),module('workspace/analytics'),module('workspace/analytics-refresh'),
    module('workspace/catalog-view'),module('workspace/recheck'),module('workspace/reschedule')
  ]);
  return {
    publishStudio:{matches:publish.isStudioPath,handle:publish.createStudioHandler()},
    brandIconLoader:icons.loadBrandIcons,uiIconLoader:icons.loadUiIcons,
    waveColorLoader:wave.loadWaveColors,waveMotionLoader:wave.loadWaveMotion,
    recheckRunner:check.runCollector,recheckLock:check.publishLock,rescheduleRunner:move.runRescheduleTool,
    localFileActions:process.platform==='darwin',
    integrations:{...read,...analytics,...refresh,...calendar,...check,...move}
  };
}
