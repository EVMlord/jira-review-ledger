// WASI argument and stdout transport for a single browser-events-v1 invocation.
export function executeModule(module, frame) {
  const encode = new TextEncoder();
  const input = encode.encode(JSON.stringify(frame));
  const limit = 1048576;
  if (input.length > limit) throw new Error('Review input exceeds limit');
  const args = [encode.encode('review'), input];
  let instance;
  const memory = () => new Uint8Array(instance.exports.memory.buffer);
  const words = () => new DataView(instance.exports.memory.buffer);
  const put = (address, value) => words().setUint32(address, value, true);
  let length = 0;
  const chunks = [];
  const wasi = {
    args_sizes_get(count, size) {
      put(count, args.length);
      put(size, args.reduce((total, arg) => total + arg.length + 1, 0));
      return 0;
    },
    args_get(table, buffer) {
      for (const arg of args) {
        put(table, buffer);
        memory().set(arg, buffer);
        buffer += arg.length;
        memory()[buffer++] = 0;
        table += 4;
      }
      return 0;
    },
    environ_sizes_get(count, size) { put(count, 0); put(size, 0); return 0; },
    environ_get() { return 0; },
    fd_prestat_get() { return 8; },
    proc_exit(code) { if (code !== 0) throw new Error('Review exited with ' + code); throw completed; },
    fd_write(fd, table, count, written) {
      if (fd !== 1) throw new Error('Unexpected review output');
      let size = 0;
      for (let i = 0; i < count; i++) {
        const pos = words().getUint32(table + i * 8, true);
        const bytes = words().getUint32(table + i * 8 + 4, true);
        if (length + size + bytes > limit || pos + bytes > memory().length) throw new Error('Invalid review output');
        chunks.push(memory().slice(pos, pos + bytes));
        size += bytes;
      }
      put(written, size);
      length += size;
      return 0;
    }
  };
  const completed = Symbol();
  for (const name of ['fd_prestat_dir_name','path_open','fd_read','fd_close','fd_filestat_get','path_readlink','path_create_directory']) {
    wasi[name] = () => 76;
  }
  instance = new WebAssembly.Instance(module, {wasi_snapshot_preview1:wasi});
  try { instance.exports.kelft_dispatch(); }
  catch (error) { if (error !== completed) throw error; }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const result = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
  if (result.schemaVersion !== '0.2' || !Array.isArray(result.commands)) throw new Error('Invalid review transition');
  return result;
}

export async function execute(binary, frame) {
  return executeModule(await WebAssembly.compile(binary), frame);
}

if (typeof self !== 'undefined') self.onmessage = async ({data}) => {
  try { self.postMessage({result:await execute(data.binary, data.input)}); }
  catch (error) {
    const policy = error instanceof WebAssembly.CompileError && /content security policy|unsafe-eval/i.test(error.message);
    self.postMessage({error:policy ? 'The browser script policy blocked WebAssembly compilation.' : 'The review worker could not execute the transition.'});
  }
};
