// MF-PUB-053: a dedicated route is explicit intent, never an empty-video fallback.
export function isLinkedInTextPost(post = {}) {
  return post.platform === 'linkedin' && ['buffer','manual'].includes(post.provider)
    && post.account === 'demo' && post.routeId === 'demo-linkedin-text-en'
    && post.variant === 'en-text';
}
