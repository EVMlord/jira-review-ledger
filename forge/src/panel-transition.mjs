import {executeModule} from '../../packages/kelft-forge/worker.mjs';
import image from './panel-image.mjs';

let module;
export function panelTransition(event) {
  if (!event || !['review','decision','error'].includes(event.type)) throw new Error('Invalid review event');
  let data;
  if (event.type === 'decision') {
    const {status,reason} = event.data ?? {};
    if (!['current','stale','failed','missing'].includes(status) || typeof reason !== 'string' || reason.length > 1024) {
      throw new Error('Invalid decision');
    }
    data = {status,reason};
  }
  module ??= new WebAssembly.Module(Buffer.from(image,'base64'));
  return executeModule(module, {schemaVersion:'0.2',state:{},event:{type:event.type,data}});
}
