## Summary

Describe the user-visible outcome and why it belongs in the local-only edition.

## Verification

- [ ] `npm run test:audit`
- [ ] `npm run audit:public`
- [ ] Relevant application checks (once the application source is published)

## Public-boundary review

- [ ] No account, cloud-sync, hosted-AI, Electron, credential, or private-roadmap material
- [ ] Any network access is explicit, user-initiated, and documented
- [ ] Existing internal `mindnote` storage identifiers were not renamed without a migration
- [ ] New or changed dependencies and assets have compatible licenses

