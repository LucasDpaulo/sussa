const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

async function startUpdate(root) {
  const windows = process.platform === 'win32';
  const ext = windows ? 'ps1' : 'sh';
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sussa-update-'));
  try {
    for (const file of ['install.' + ext, 'desktop/update.' + ext]) {
      await fs.copyFile(path.join(root, file), path.join(dir, path.basename(file)));
    }
    const script = path.join(dir, 'update.' + ext);
    const args = [script, String(process.pid), process.execPath];
    if (!windows && process.env.APPIMAGE) args.push(process.env.APPIMAGE);
    const commands = windows
      ? [[path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ...args]]
      : [['xdg-terminal-exec'], ['x-terminal-emulator', '-e'], ['gnome-terminal', '--'], ['konsole', '-e'], ['xfce4-terminal', '-x'], ['xterm', '-e']]
        .map(command => [...command, '/bin/bash', ...args]);
    for (const [command, ...argv] of commands) {
      const child = spawn(command, argv, { cwd: os.homedir(), detached: true, stdio: 'ignore' });
      const started = await new Promise(resolve => {
        child.once('error', () => resolve(false));
        child.once('spawn', () => resolve(true));
      });
      if (!started) continue;
      child.unref();
      for (let i = 0; i < 100; i++) {
        try { await fs.access(path.join(dir, 'ready')); return; }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (child.exitCode && child.exitCode !== 0) break;
        await delay(100);
      }
      if (!child.exitCode) throw new Error('O terminal não confirmou a abertura.');
    }
    throw new Error('Nenhum terminal disponível.');
  } catch (error) {
    await fs.rm(dir, { recursive: true, force: true });
    throw error;
  }
}
module.exports = { startUpdate };
