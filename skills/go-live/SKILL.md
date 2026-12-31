---
name: go-live
description: Checks before going live, and how to go back.
user-invocable: false
---

Before anything is published, check and report:

1. **What goes live:** the files, the place it goes, and the exact command or clicks.
2. **Works here:** tests or the app run on this computer, with what they printed.
3. **Secrets:** none in the files being published. Settings the live site needs are listed by name, not by value.
4. **Data:** does this change stored data? If so, how it is backed up.
5. **Cost and public reach:** anything that costs money, and who will be able to see it.
6. **How to go back:** the exact steps to return to the version that is live now. If there is no way back, say that clearly.
7. **After:** what to open to see that it worked.

Publishing needs the user's own yes to that exact step, asked after this list is shown. An earlier yes to building is not a yes to publishing.
