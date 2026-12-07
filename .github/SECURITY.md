# Security Policy

## Reporting a vulnerability

Never open a public issue for a vulnerability. Report it privately: on the repository's **Security** tab, select **Report a vulnerability**, with the details and the steps to reproduce it.

We acknowledge each report, and fix the problem with you before any public disclosure.

## Scope

Kinan is a static teaching page: no server, no accounts, no third-party requests. It keeps the private keys it shows in the browser's local storage, in plain text, on purpose, so a learner can see them. It is not a place for real secrets. Only `main` is supported.

In scope:

- Script injection, or any way to make the page load or run content from another origin.
- Any way for the page to send a key or a message off the device.
- Wrong RSA use that the page would teach as right, such as a weak padding or a wrong length limit.
- A problem in the build or the GitHub Actions workflows, such as a compromised dependency.

Out of scope: someone with access to the device reading the keys in local storage. The page says that it stores them there.
