// Keep the resolver discriminator separate from workflow-selection facts.
export const githubRequest = (action, data = {}) => ({...data, workflow:'github', action});
