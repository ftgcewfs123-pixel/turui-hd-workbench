# License issuer (owner only)

This CLI signs offline activation codes for 图锐高清工作台. The desktop app
embeds only the Ed25519 **public** key.

The private key is **not** in this repository. Keep it on a private machine.

## Commands

```sh
# Create a new keypair (only needed if rotating keys)
node tools/license-issuer/cli.js keygen --out ./license-private.pem --pub ./license-public.pem

# Issue a 30-day monthly code.
# Prefer the TR1 activation request copied from the app: it includes the
# three component hashes so the code can tolerate one hardware change.
export TURUI_LICENSE_PRIVATE_KEY=/private/path/license-private.pem
node tools/license-issuer/cli.js issue --machine "TR1|XXXXX-XXXXX-XXXXX-XXXXX-XXXXX|<cpu>|<board>|<disk>" --days 30 --tier monthly

# A bare machine code also works, but then only an exact machine-code match
# will activate (no 2-of-3 hardware tolerance).
node tools/license-issuer/cli.js issue --machine XXXXX-XXXXX-XXXXX-XXXXX-XXXXX --days 30 --tier monthly --key /private/path/license-private.pem
```

Send the printed token to the user. They paste it into the Activate dialog.
