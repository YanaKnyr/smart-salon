export const roleRoutes = { client: '/client', master: '/master', admin: '/admin' };

export function accountPath(user, returnTo) {
  if (user.mustChangePassword) return '/change-password';
  if (
    user.role === 'client' &&
    typeof returnTo === 'string' &&
    /^\/client\/(?:book(?:\?service=[1-9]\d{0,9})?|appointments|notifications|profile)$/.test(
      returnTo,
    )
  )
    return returnTo;
  return Object.hasOwn(roleRoutes, user.role) ? roleRoutes[user.role] : '/forbidden';
}
