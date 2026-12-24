# structure area spike (docs only)
Rerun: `bash fetch.sh && python3 -I claims.py && python3 -I count_and_check.py`
- fetch.sh: downloads sources to raw/ (gitignored). Needs curl, gh, python3. Installs nothing.
- claims.py: every `(raw: name) "quote"` line in docs/research/sources/structure.md must appear in raw/name.txt.
- count_and_check.py: line counts of the outline drafts (I2) and a loose check of quotes in structure.md (a few false positives from quote pairing).
