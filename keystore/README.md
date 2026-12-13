# Android release signing key (encrypted backup)

`tatweer-release.jks.enc` is the release signing keystore for the Tatweer Gym app,
encrypted with AES-256-CBC (PBKDF2, salted) so it can live in the repository
without exposing the key.

- Key alias: `tatweer-release`
- Certificate SHA-256: `54e5b3f0038d3da6dc86b18665395be0e6dcef475b8d7d86843249deb8ccf09a`
- Certificate SHA-1: `150c4bf519417f8408c3978efcdefc5702af7034`
- Certificate DN: `CN=Tatweer SAS, OU=Mobile, O=Tatweer SAS, L=Cairo, ST=Cairo, C=EG`
- Encryption passphrase: the keystore password, kept in the Instinct vault under
  "Tatweer Android release signing key". It is also stored as the GitHub Actions
  secret `ANDROID_KEYSTORE_PASSWORD` for CI.

The file was produced by the `Keystore backup (encrypted)` workflow
(`.github/workflows/keystore-backup.yml`) straight from the Actions secret, so it
is guaranteed to be the same key CI signs with. That workflow also checks the
certificate fingerprint and round-trips the decryption before committing.

## Recovering the keystore

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -in keystore/tatweer-release.jks.enc \
  -out tatweer-release.jks -pass pass:'<keystore password>'
keytool -list -v -keystore tatweer-release.jks -alias tatweer-release \
  -storepass '<keystore password>'
```

The `SHA256:` line in the `keytool` output must read
`54:E5:B3:F0:03:8D:3D:A6:DC:86:B1:86:65:39:5B:E0:E6:DC:EF:47:5B:8D:7D:86:84:32:49:DE:B8:CC:F0:9A`.
If it does, the recovered key is the one that signed the shipped app, and future
builds signed with it will install over the existing app.

## Rules

- Never commit the decrypted `.jks`.
- Every future release must be signed with this key; a different key means every
  installed copy has to be uninstalled before updating.
