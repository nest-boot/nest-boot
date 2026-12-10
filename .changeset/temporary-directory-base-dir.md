---
"@nest-boot/temporary-directory": minor
---

Add a `baseDir` module option for the parent directory under the system temp directory. Request roots now use `<tmpdir>/<baseDir>/XXXXXX` with `baseDir` defaulting to `nest-boot`. The shared parent persists after request cleanup.
