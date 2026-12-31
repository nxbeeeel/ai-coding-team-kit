---
name: sign-in-basics
description: Safety basics for sign-in, permissions and private data.
user-invocable: false
---

Use this for anything with accounts, sign-in, personal details, payments or a database.

- Use a well known sign-in service or library. Do not write password handling yourself.
- The server must check who is asking and what they may see on every request. Hiding a button is not protection.
- A person must not reach another person's data by changing an id or a link.
- Secrets and keys stay out of the code, the browser and git. Use environment settings, and check the ignore file.
- Treat everything typed or sent in as untrusted: check it on the server, and never paste it into a database query or a page as it is.
- Collect only the data the feature needs. Keep it out of logs and error messages.
- A change that deletes or reshapes stored data needs a yes and a backup first.

These are basics, not a security audit. Say so, and suggest a proper review before real people's data or money are involved.
