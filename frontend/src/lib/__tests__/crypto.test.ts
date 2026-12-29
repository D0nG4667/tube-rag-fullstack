import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptApiKey, encryptApiKey } from "../crypto";

describe("crypto BYOK helpers", () => {
	it("round-trips encrypting and decrypting an API key", async () => {
		const secret = "AIzaSyExampleSecretKey_123456";
		const passphrase = "correct-horse-battery-staple";

		const encrypted = await encryptApiKey(secret, passphrase);
		assert.notEqual(encrypted, secret);
		assert.ok(!encrypted.includes(secret));

		const decrypted = await decryptApiKey(encrypted, passphrase);
		assert.equal(decrypted, secret);
	});

	it("rejects decryption with the wrong passphrase", async () => {
		const encrypted = await encryptApiKey("AIzaSySecret", "right-passphrase");
		await assert.rejects(async () => {
			await decryptApiKey(encrypted, "wrong-passphrase");
		});
	});

	it("generates unique salt and IV on every encryption", async () => {
		const secret = "AIzaSySameKey";
		const passphrase = "same-passphrase";

		const first = await encryptApiKey(secret, passphrase);
		const second = await encryptApiKey(secret, passphrase);
		assert.notEqual(first, second);
		assert.equal(await decryptApiKey(first, passphrase), secret);
		assert.equal(await decryptApiKey(second, passphrase), secret);
	});

	it("handles unicode passphrases and values", async () => {
		const secret = "AIzaSy_مفتاح_اختبار_✓";
		const passphrase = "عبارة-مرور-آمنة-🔑";

		const encrypted = await encryptApiKey(secret, passphrase);
		const decrypted = await decryptApiKey(encrypted, passphrase);
		assert.equal(decrypted, secret);
	});
});
