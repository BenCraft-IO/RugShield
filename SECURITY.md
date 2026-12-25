# Security
- No seed phrase/private key/password/OTP in ordinary Telegram chat, logs, repo, config, or plaintext DB. Ever. Sensitive wallet ops only secure Mini App flow.
- Telegram login identifies user; it cannot recover keys, export, withdraw, or authorize signing alone.
- Paper default; mainnet signing OFF unless manual/policy_auto + explicit flag + KEK + backup confirmed + policy caps + approval bound to exact params.
- Wallet secrets stored only authenticated-encrypted blobs; KEK separate from DB (KMS/HSM in production).
- Isolated signer, kill switch, audit log, idempotency, no blind retry after ambiguous submission.
- Unknown risk evidence = hard veto; score never overrides. Token identity is chain+address, never symbol.
- Treat third-party skills/bots/providers as untrusted; validate responses, timeouts, sandbox.
