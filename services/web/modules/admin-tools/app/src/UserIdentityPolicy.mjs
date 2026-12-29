/**
 * Return whether an admin may change a user's primary email without breaking
 * the configured external authentication identity.
 */
export function canUpdateEmailForUser(user, authMethods, settings) {
  // LDAP resolves accounts by email on every login.
  if (authMethods.includes('ldap')) return false

  const samlConfig = settings.saml || {}
  const samlUsesEmailAsIdentity =
    samlConfig.attUserId &&
    samlConfig.attEmail &&
    samlConfig.attUserId === samlConfig.attEmail
  if (samlUsesEmailAsIdentity && user.samlIdentifiers?.length) {
    return false
  }

  const oidcConfig = settings.oidc || {}
  const oidcUsesEmailAsIdentity =
    oidcConfig.attUserId === 'email' &&
    user.thirdPartyIdentifiers?.some(
      identity => identity.providerId === oidcConfig.providerId
    )
  if (oidcUsesEmailAsIdentity) return false

  return true
}
