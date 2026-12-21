// Double-click entry point. No pid files, background service registration or shell interpolation.
import {spawn, execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

export {identity as workspaceId} from '../../workspace.mjs';
import {APP as root,identity as workspaceId,workspace as dataRoot} from '../../workspace.mjs';
const url = port => 'http://127.0.0.1:' + port;
async function probe(port, id, timeout = 1200) {
  try {
    const r = await fetch(url(port) + '/__production-house/instance', {
      method:'HEAD', redirect:'manual', signal:AbortSignal.timeout(timeout)
    });
    return r.status === 204 && r.headers.get('x-ph-workspace') === id ? 'ours' : 'busy';
  } catch (err) {
    if (err.cause?.code === 'ECONNREFUSED') return 'free';
    if (err.name === 'TimeoutError') return 'slow';
    return 'busy';
  }
}

export async function launch({workspace = dataRoot(), preferred = 52943} = {}) {
  const id = workspaceId(workspace);
  const ports = [preferred, ...Array.from({length:6}, (_,i) => 54000 + (parseInt(id.slice(0,6),16)+i)%9000)];
  const states = await Promise.all(ports.map(port => probe(port, id)));
  // Catalog hydration can block the Node event loop just after the browser opens.
  // A listening port with no response yet may already belong to this workspace.
  if (!states.includes('ours') && states.includes('slow')) {
    await Promise.all(ports.map(async (port,i)=>{
      if (states[i] === 'slow') states[i] = await probe(port,id,15000);
    }));
  }
  const existing = states.indexOf('ours');
  if (existing >= 0) return url(ports[existing]) + '/production-house';
  if (states.includes('slow')) throw Error('Máy chủ cục bộ đang bận. Thử mở lại sau ít giây.');
  for (const [i, port] of ports.entries()) {
    if (states[i] !== 'free') continue;
    const child = spawn(process.execPath, ['tooling/production-house/cli.mjs','serve','--root',workspace,'--port',String(port)], {
      cwd:root, detached:true, stdio:['ignore','ignore','pipe'], windowsHide:true
    });
    let error = '';
    child.stderr.on('data', data => { error = (error + data).slice(-1000); });
    child.once('error', e => { error = e.message; });
    child.unref();
    for (let n = 0; n < 300; n++) {
      await sleep(100);
      const state = await probe(port,id,15000);
      if (state === 'ours') {
        child.stderr.unref();
        return url(port) + '/production-house';
      }
      if (state === 'busy' || state === 'slow') break;
      if (child.exitCode !== null || child.signalCode) throw Error(error || 'PH dừng khi khởi động.');
    }
    child.stderr.unref();
    if (child.exitCode === null) throw Error('PH chưa phản hồi. Hãy thử lại sau.');
  }
  throw Error('Các cổng cục bộ đều đang bận.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--desktop')) {
      if (process.platform !== 'darwin') throw Error('Use the shortcut in the project folder.');
      const target = resolve(homedir(),'Desktop','Production House.app');
      if (existsSync(target)) throw Error('Desktop đã có Production House.app. Giữ nguyên lối tắt hiện có.');
      const script = resolve(root,'Production House.command');
      const escaped = JSON.stringify(script);
      execFileSync('/usr/bin/osacompile',['-o',target,'-e','do shell script quoted form of '+escaped]);
      console.log(target);
    } else {
      const address = await launch();
      console.log(address);
      if (!process.argv.includes('--no-browser')) {
        if (process.platform === 'win32') execFileSync('rundll32.exe',['url.dll,FileProtocolHandler',address]);
        else execFileSync(process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open',[address]);
      }
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
