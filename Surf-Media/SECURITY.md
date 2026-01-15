# Security Policy

## Reporting a Vulnerability

**Do not open public issues for security vulnerabilities.**

Instead, please report security issues privately:

- **Email**: hi@ykira.com
- **Discord**: https://discord.gg/meets

When reporting:
1. Include a detailed description of the vulnerability
2. Provide steps to reproduce if possible
3. Allow reasonable time for a fix before public disclosure

## What to Report

- Authentication/authorization bypasses
- Remote code execution
- Data exposure or leaks
- Denial of service vulnerabilities
- WebRTC security issues
- Credential handling problems

## What Not to Report

- Issues in dependencies (report to the dependency maintainers)
- Issues requiring physical access
- Social engineering attacks
- Issues in out-of-scope components

## Response Timeline

- **Acknowledgment**: Within 48 hours
- **Initial assessment**: Within 1 week
- **Fix timeline**: Depends on severity, typically 30-90 days

## Supported Versions

Only the latest release receives security updates.

| Version | Supported |
|---------|-----------|
| Latest  | Yes       |
| Older   | No        |

## Security Best Practices for Deployment

When deploying Surf Media Engine:

1. **Use TLS**: Always run behind HTTPS/WSS
2. **Set API keys**: Configure `INTERNAL_API_KEY` for authentication
3. **Restrict Redis**: Don't expose Redis publicly
4. **Firewall**: Only expose necessary ports
5. **Update regularly**: Keep dependencies up to date