# Contributing to Surf Media Engine

Thanks for your interest in contributing! This document outlines how to get started.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/Bas3line/Surf-Media.git`
3. Create a branch: `git checkout -b feature/your-feature-name`

## Development Setup

### Prerequisites

- Rust 1.75+
- Redis (for caching features)
- libopus (optional, for Opus codec support)

### Building

```bash
# Install dependencies and build
cargo build

# Run tests
cargo test

# Run with logging
RUST_LOG=debug cargo run
```

## Code Style

- Follow standard Rust conventions (`cargo fmt`)
- Run `cargo clippy` before submitting
- Keep functions focused and small
- Add comments for complex logic

## Pull Request Process

1. Update documentation if needed
2. Add tests for new functionality
3. Ensure all tests pass: `cargo test`
4. Ensure code is formatted: `cargo fmt --check`
5. Ensure no clippy warnings: `cargo clippy -- -D warnings`
6. Submit PR with a clear description of changes

## Commit Messages

Use clear, descriptive commit messages:

```
feat: add voice activity detection
fix: resolve memory leak in audio buffer
docs: update configuration guide
refactor: simplify track routing logic
```

## What to Contribute

### Good First Issues
- Documentation improvements
- Test coverage
- Bug fixes with clear reproduction steps

### Feature Ideas
- Additional codec support
- Performance optimizations
- Better error messages
- CLI improvements

## Reporting Bugs

Include:
- Rust version (`rustc --version`)
- OS and version
- Steps to reproduce
- Expected vs actual behavior
- Relevant logs

## Questions?

- Open an issue with the `question` label
- Email: hi@ykira.com
- Discord: https://discord.gg/meets

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
