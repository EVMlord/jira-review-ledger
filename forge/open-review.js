import {rovo} from '@forge/bridge';

export function explainReview(workflow, commit) {
  const prompt = 'Explain the ' + workflow + ' review for this issue' +
    (commit ? ' at commit ' + commit : '') + '. Cite the checked and current revisions and available run.';
  return rovo.open({type:'forge', agentKey:'acceptance-reviewer', agentName:'Acceptance Reviewer', prompt});
}
