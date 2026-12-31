---
name: find-the-cause
description: Find a bug's cause before fixing it.
user-invocable: false
---

Do not change code until you can say why it goes wrong.

1. **Make it happen.** Write the exact steps, what you expected and what happened, with the full error text.
2. **Look at what changed** recently, and where the wrong value first appears. Follow it backwards.
3. **State one cause** in a sentence, then test that sentence with the smallest check. If the check disagrees, drop it and try another.
4. **Fix the cause**, not the symptom. Do not hide an error to make it go quiet.
5. **Prove it:** repeat the steps from 1. Add a test if the project has tests.

After three failed fixes, stop and report what you know and what you do not.
