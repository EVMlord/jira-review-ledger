# Review Ledger security policy

Version 1.0 | December 12, 2026

## Report a security issue

Email **buidl@evmlord.dev**, the monitored security contact for Review Ledger for Jira and Review Ledger Judge. Include the affected version, a description, and minimal reproduction steps. Keep credentials, private customer evidence and personal identifiers out of public GitHub issues. Do not send live access tokens; describe the affected operation instead.

## Response and maintenance

The publisher investigates reports, assesses affected installations and data, and coordinates containment and remediation with Atlassian when appropriate. For security incidents and critical vulnerabilities, the publisher notifies Atlassian and affected customers under the applicable Marketplace requirements. The owner confirmed this commitment on December 12, 2026.

Release review includes dependency scans, assessment of whether affected code is reachable, and regression tests for authorization, tenant isolation, signed remote requests and malformed inputs. Functional test success is not a certification or a guarantee that every vulnerability has been detected. Dependency updates and fixes follow Atlassian's [security bug-fix policy](https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/); incident handling follows its [security incident guidelines](https://developer.atlassian.com/platform/marketplace/app-security-incident-management-guidelines/).

## Application controls

Jira and Teamwork Graph reads run under the invoking user's access. Configuration and human acceptance have separate server-side permission checks. Installation storage is separate, and conditional writes guard against stale acceptance. GitHub browsing credentials use encrypted Forge secret storage with expiry and disconnect handling.

The Vercel reviewer validates signed Forge invocation tokens, including issuer, audience, expiry and app identity. It accepts bounded calculation inputs and does not maintain an application database of customer review records. Review history remains in Forge. Fixed HTTPS destinations and the runtime TLS minimum protect outgoing communications. Provider operational logs have their own lifecycle.

See the [privacy policy](PRIVACY.md) for data processing, retention and deletion, and the [release record](docs/marketplace/release.md) for version-specific verification. This policy does not claim an independent penetration-test certification, compliance certification, or customer-selectable data residency.
