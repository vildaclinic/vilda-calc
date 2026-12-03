// The cloud-storage fixtures exercise an account with confirmed access. Entitlement
// verification and denial run independently with signed, account-bound test tokens.
export const fictionalCloudLicense = Object.freeze({hasAccess: () => true, ensureEntitled: async () => true});
