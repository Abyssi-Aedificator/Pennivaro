# Repository Guidelines

## Project Structure & Module Organization

Pennivaro is in its initial setup phase. The repository currently contains this guide and the GNU General Public License (GPL-3.0) in `LICENSE`.

- Keep `LICENSE` intact.
- Establish source, test, and asset directories when the project's scope and technology are chosen.
- Organize new files by feature or responsibility and document the resulting structure in the repository README.
- Keep generated files, dependencies, and local configuration out of version control when tooling is introduced.

## Build, Test, and Development Commands

No build system, dependency manager, development server, or test runner is currently configured.

- `git status --short` — review local changes before starting work.
- `git diff` — inspect changes to tracked files before committing.
- Document installation, development, build, and test commands alongside the first implementation.

Use the commands and tooling established by the project once they are available.

## Coding Style & Naming Conventions

Follow the conventions of the selected language and framework. Use descriptive names, consistent indentation, and readable formatting. Keep related logic together and avoid unnecessary abstractions or dependencies. Apply the project's formatter and linter when configured.

## Testing Guidelines

A testing framework and coverage target have yet to be established. When implementation begins, document how to run tests and follow the chosen framework's naming conventions. Test important user workflows, expected behavior, and relevant edge cases. Run available checks before submitting changes.

## Commit & Pull Request Guidelines

The Git history currently contains a single commit, `Initial commit`, so an established commit convention is unavailable.

- Write short, descriptive commit messages in the imperative mood.
- Keep each commit focused on a coherent change.
- Open pull requests with a summary, relevant verification results, and links to related issues when available.
- Include screenshots for changes that affect the user interface.

## Security & Configuration

Never commit credentials, secrets, or personal data. Document required configuration and use example files with placeholder values when appropriate.
