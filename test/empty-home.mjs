// Import this before any app module: the style cache path is read from HOME when the module loads, so setting HOME later
// lets the styles synced on this machine decide a result.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const emptyHome=fs.mkdtempSync(path.join(os.tmpdir(),'ph-home-'));
process.env.HOME=process.env.USERPROFILE=emptyHome;
process.on('exit',()=>fs.rmSync(emptyHome,{recursive:true,force:true}));
