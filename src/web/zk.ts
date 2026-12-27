// Loads the proof code only when a card is made or checked, so the other pages stay light. Checking needs far less of it.
import acvm from '@noir-lang/acvm_js/web/acvm_js_bg.wasm?url';
import abi from '@noir-lang/noirc_abi/web/noirc_abi_wasm_bg.wasm?url';

export const checker = () => import('../core/verify.ts');

async function load() {
  const [{ prove }, points] = await Promise.all([
    import('../core/prove.ts'),
    fetch('/zk/g1.dat').then((r) => r.arrayBuffer()),
    import('@noir-lang/acvm_js').then((m) => m.default(fetch(acvm))),
    import('@noir-lang/noirc_abi').then((m) => m.default(fetch(abi))),
  ]);
  return (...args: Parameters<typeof prove> extends [...infer A, Uint8Array] ? A : never) => prove(...args, new Uint8Array(points));
}
let ready: ReturnType<typeof load> | undefined;
export function maker() {
  ready ??= load();
  ready.catch(() => (ready = undefined));
  return ready;
}
