# DMA 26 Chat — End-to-end encryption status and safe implementation path

## Current status

End-to-end encryption (E2EE) is **not enabled** for chat messages, attachments, voice notes, or group conversations. HTTPS, Supabase authentication, database Row Level Security, and private storage protect transport and access, but they do not prevent the service/database operator from reading stored message content.

Do not describe DMA 26 Chat as end-to-end encrypted until the full protocol and recovery flow have been implemented and independently reviewed.

## Why this is not a safe one-file change

A real E2EE implementation needs more than encrypting message text with a browser-generated AES key. It must correctly handle:

- Device identity keys and authenticated public-key distribution.
- Session establishment, one-time prekeys, ratcheting and replay protection.
- Multiple devices per account, device revocation and identity-change warnings.
- Group key distribution and key rotation when members join or leave.
- Encrypted attachments, voice notes, metadata minimization and safe file previews.
- Backup/recovery that does not give the server the decryption keys.
- Migration of existing plaintext conversations and clear handling of mixed encrypted/plaintext history.

A custom shared key or homemade ECDH/AES wrapper would risk silent key substitution, lost message history, or a false security claim.

## Evaluated implementation direction

The archived signalapp/libsignal-protocol-javascript repository is explicitly deprecated. The current official libsignal project says use outside Signal is unsupported. It should not be dropped into this browser app as an assumed supported integration.

The Matrix JavaScript SDK provides browser E2EE through the Rust matrix-sdk-crypto WebAssembly bindings. Adopting it would require a Matrix homeserver and a deliberate messaging-architecture migration: account/device mapping, room membership, encrypted event storage, key backup/recovery, and migration or archival of existing Supabase conversations.

References:
- https://github.com/signalapp/libsignal-protocol-javascript
- https://github.com/signalapp/libsignal
- https://github.com/matrix-org/matrix-js-sdk
- https://matrix.org/docs/matrix-concepts/end-to-end-encryption/

## Release gate

Do not enable an E2EE switch or claim E2EE is available until a selected, maintained protocol has been integrated for direct and group chats, attachments have been encrypted before upload, device verification and recovery have been tested, and an independent security review has been completed.