import Resolver from '@forge/resolver';
import {executeModule} from '@evmlord/kelft-forge-binding/worker';
import image from './image.mjs';

const resolver = new Resolver();
let moduleImage;
resolver.define('transition', ({payload}) => {
  const {type,data} = payload;
  if (!['show','loaded','error'].includes(type) ||
      (type === 'loaded' && (typeof data !== 'string' || data.length > 255))) throw new Error('Invalid event');
  moduleImage ??= new WebAssembly.Module(Buffer.from(image,'base64'));
  return executeModule(moduleImage,{schemaVersion:'0.2',state:{},event:{type,data}});
});
resolver.define('issueKey', ({context}) => {
  const key = context.extension?.issue?.key;
  if (!key) throw new Error('Open the panel on a Jira issue.');
  return key;
});
export const handler = resolver.getDefinitions();
