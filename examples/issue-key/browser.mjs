import {invoke} from '@forge/bridge';
import {mountActionPanel} from '@evmlord/kelft-forge-binding';

mountActionPanel({
  button:document.querySelector('button'), output:document.querySelector('output'),
  startEvent:'show', successEvent:'loaded', retryMessage:'Select Show issue key to retry.',
  transition:(_state,event) => invoke('transition',event),
  actions:{issueKey:() => invoke('issueKey')}
});
