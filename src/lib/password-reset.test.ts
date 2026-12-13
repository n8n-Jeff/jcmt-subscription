import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  create: vi.fn(),
  findToken: vi.fn(),
  userUpdate: vi.fn(),
  tokenUpdate: vi.fn(),
  sessionDeleteMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("./prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
      update: mocks.userUpdate,
    },
    passwordResetToken: {
      updateMany: mocks.updateMany,
      create: mocks.create,
      findUnique: mocks.findToken,
      update: mocks.tokenUpdate,
    },
    session: {
      deleteMany: mocks.sessionDeleteMany,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./auth", () => ({
  hashPassword: vi.fn(async (p: string) => `hashed:${p}`),
}));

import {
  requestPasswordReset,
  resetPasswordWithToken,
} from "./password-reset";

describe("requestPasswordReset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.APP_URL = "https://app.jcmt.online";
    delete process.env.RESEND_API_KEY;
  });

  it("no-ops for unknown email", async () => {
    mocks.findUnique.mockResolvedValue(null);
    await requestPasswordReset("nobody@example.com");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates a token for a known user", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "u1",
      email: "admin@demo-lending.local",
    });
    mocks.updateMany.mockResolvedValue({ count: 0 });
    mocks.create.mockResolvedValue({});
    await requestPasswordReset("admin@demo-lending.local");
    expect(mocks.create).toHaveBeenCalledOnce();
    const arg = mocks.create.mock.calls[0][0];
    expect(arg.data.userId).toBe("u1");
    expect(arg.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("resetPasswordWithToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (ops: unknown[]) => ops);
  });

  it("rejects short passwords", async () => {
    const r = await resetPasswordWithToken("abc", "short");
    expect(r).toEqual({
      ok: false,
      error: "Password must be at least 8 characters.",
    });
  });

  it("rejects missing/expired tokens", async () => {
    mocks.findToken.mockResolvedValue(null);
    const r = await resetPasswordWithToken("deadbeef", "longenough");
    expect(r.ok).toBe(false);
  });

  it("updates password and clears sessions", async () => {
    mocks.findToken.mockResolvedValue({
      id: "t1",
      userId: "u1",
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    const r = await resetPasswordWithToken("deadbeefcafebabe", "longenough");
    expect(r).toEqual({ ok: true });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });
});
