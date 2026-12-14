// Bridge between the web page and the native Tauri shell.
// No Node, no bundler: the page uses the global Tauri API that the shell
// injects (withGlobalTauri). All file access goes through typed commands.

const T = window.__TAURI__ || {};
const invoke = T.core ? T.core.invoke : () => Promise.reject(new Error('Tauri API missing'));
const listen = T.event ? T.event.listen : () => Promise.resolve(() => {});
export const toFileUrl = T.core && T.core.convertFileSrc ? T.core.convertFileSrc : (p) => p;

export const isDesktop = !!T.core;

/** File-like object backed by a real path on disk. */
export class PathFile {
  constructor(entry) {
    this.path = entry.path;
    this.name = entry.name;
    this.size = entry.size || 0;
    this.ext = entry.ext || (entry.name.split('.').pop() || '').toLowerCase();
    this.type = '';
  }
  async arrayBuffer() {
    return await invoke('read_bytes', { path: this.path });
  }
  async text() {
    const buf = await this.arrayBuffer();
    return new TextDecoder().decode(buf);
  }
  slice() {
    throw new Error('slice() is not available on disk-backed files');
  }
}

export async function engineInfo() {
  return await invoke('engine_info');
}

export async function pickFiles() {
  const list = await invoke('pick_files');
  return (list || []).map((e) => new PathFile(e));
}

export async function scanPaths(paths) {
  const list = await invoke('scan_paths', { paths });
  return (list || []).map((e) => new PathFile(e));
}

export async function runConvert(req) {
  return await invoke('convert', { req });
}

export async function removeTemp(path) {
  return await invoke('remove_temp', { path });
}

export async function pickFolderFiles() {
  const list = await invoke('pick_folder_entries');
  return (list || []).map((e) => new PathFile(e));
}

export async function pickOutputFolder(current) {
  return await invoke('pick_output_folder', { current: current || null });
}

export async function defaultOutputFolder() {
  return await invoke('default_output_dir');
}

export async function probeDuration(path) {
  return await invoke('probe_duration', { path });
}

export async function cancelJob(id) {
  try {
    return await invoke('cancel_job', { id });
  } catch {
    return false;
  }
}

export async function saveCopy(src, suggested) {
  return await invoke('save_copy', { src, suggested });
}

export async function saveBytes(suggested, bytes) {
  // Tauri sends JSON over IPC, so a plain number array is the portable shape.
  return await invoke('save_bytes', { suggested, data: Array.from(bytes) });
}

export async function writeTemp(name, bytes) {
  return await invoke('write_temp_bytes', { name, data: Array.from(bytes) });
}

export async function readBytes(path) {
  return await invoke('read_bytes', { path });
}

export async function fileSize(path) {
  return await invoke('file_size', { path });
}

export async function openFolder(path) {
  return await invoke('open_folder', { path });
}

export function onEngineProgress(fn) {
  return listen('engine-progress', (event) => fn(event.payload));
}

let dropHandler = null;
/** Routes native drag-and-drop to fn(paths, x, y). */
export async function installDropHandler(fn) {
  dropHandler = fn;
  if (!T.webview) return;
  const webview = T.webview.getCurrentWebview();
  await webview.onDragDropEvent((event) => {
    const p = event.payload || {};
    if (p.type === 'drop' && dropHandler) {
      const pos = p.position || {};
      const scale = window.devicePixelRatio || 1;
      dropHandler((p.paths || []).slice(), (pos.x || 0) / scale, (pos.y || 0) / scale);
    }
    if (typeof window.__flicDropHover === 'function') {
      window.__flicDropHover(p.type === 'over' || p.type === 'enter');
    }
  });
}
