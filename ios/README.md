# Native Daybook migration

Native iOS is the primary product target. The web prototype remains intact as a
reference and backup during migration. Keep the existing behavioral specifications
and tests; do not add new web-only application logic.

## First milestone

This is a separate iOS 15+ SwiftUI target, not a web view. Its minimal Diary
preserves verbatim entries, timestamps and identifiers in an atomic local file.
It does not have the existing mobile interpreter, protocol engine, Trigger,
Timeline, Todo, Done, Daily, history migration, or user-configurable encryption.
iOS file protection is used for this prototype; do not mistake it for the final
storage design. Keep existing web backups until import is implemented.

The next milestone is an in-process Rust Librarian and portable event contracts,
with a typed Swift bridge. Port and test the existing mobile domain behavior
before retiring the web application. No local HTTP server or remote backend is
required. Background execution will work with the iOS lifecycle, not a permanent
Linux-style daemon.

## Build and install

GitHub Actions uses a standard macOS runner. XcodeGen creates the Xcode project
from project.yml and xcodebuild produces a device build with signing disabled.
The workflow uploads Daybook.ipa inside the Daybook-unsigned-IPA artifact.
It also attempts native unit tests on an available iPhone simulator.

Download the artifact from the Actions run, extract Daybook.ipa, and use an
appropriate personal-signing installer on Linux (such as iloader, from its
official source) with your own Apple account. Keep credentials local. Free
personal signing expires after seven days. A compiled IPA is not installable
until signed, and an automated build is not proof of on-device behavior.

## Verification status

Source authored for the first native milestone. Apple-platform compilation,
unit-test execution, IPA signing, and physical iPhone installation must be
verified separately. No App Store distribution or paid membership at this stage.
