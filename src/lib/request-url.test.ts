import { describe, expect, it, afterEach } from "vitest";
import { absoluteUrl, isSameOriginPost, safeRedirectPath } from "./request-url";

const ORIGINAL_APP_URL = process.env.APP_URL;

afterEach(() => {
  if (ORIGINAL_APP_URL === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = ORIGINAL_APP_URL;
});

describe("safeRedirectPath", () => {
  it("keeps in-app paths and rejects off-site targets", () => {
    expect(safeRedirectPath("/app/loans")).toBe("/app/loans");
    expect(safeRedirectPath("//evil.example")).toBe("/login");
    expect(safeRedirectPath("https://evil.example")).toBe("/login");
  });
});

describe("absoluteUrl", () => {
  it("ignores a forged forwarded host when APP_URL is set", () => {
    process.env.APP_URL = "https://app.jcmt.online";
    const req = new Request("http://0.0.0.0:3000/api/auth/login", {
      headers: { "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" },
    });
    expect(absoluteUrl("/app", req).href).toBe("https://app.jcmt.online/app");
  });

  it("stays on loopback for local development", () => {
    process.env.APP_URL = "https://app.jcmt.online";
    const req = new Request("http://localhost:3000/api/auth/login", {
      headers: { host: "localhost:3000" },
    });
    expect(absoluteUrl("/app", req).href).toBe("http://localhost:3000/app");
  });
});

describe("isSameOriginPost", () => {
  it("accepts the app origin and rejects another site", () => {
    process.env.APP_URL = "https://app.jcmt.online";
    const ok = new Request("https://app.jcmt.online/api/auth/login", {
      method: "POST",
      headers: {
        host: "app.jcmt.online",
        origin: "https://app.jcmt.online",
      },
    });
    const forged = new Request("https://app.jcmt.online/api/auth/login", {
      method: "POST",
      headers: {
        host: "app.jcmt.online",
        origin: "https://evil.example",
        "x-forwarded-host": "evil.example",
      },
    });
    expect(isSameOriginPost(ok)).toBe(true);
    expect(isSameOriginPost(forged)).toBe(false);
  });
});
