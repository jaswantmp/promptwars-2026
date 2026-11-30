import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getApiBaseUrl, mapApiOfferToRecord, offerGuardApi, setClientCsrfToken } from "../api";

describe("OfferGuard typed API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses configured VITE_API_BASE_URL or defaults to http://127.0.0.1:8000", () => {
    expect(getApiBaseUrl()).toMatch(/^https?:\/\/(127\.0\.0\.1|localhost):8000$/);
  });

  it("forwards X-Demo-Role header and parses JSON responses", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ reports: [], blacklist: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const queue = await offerGuardApi.getReviewerQueue("Reviewer");
    expect(queue.reports).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${getApiBaseUrl()}/api/v1/reviewer/queue`);
    expect(init).toBeDefined();
    expect((init!.headers as Record<string, string>)["X-Demo-Role"]).toBe("Reviewer");
  });

  it("throws ApiError with backend detail on non-2xx responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ detail: "Reviewer actions require the 'Reviewer' role." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(offerGuardApi.getReviewerQueue("Candidate")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      message: "Reviewer actions require the 'Reviewer' role.",
    });
  });

  it("maps ApiOfferResponse without exposing raw document text", () => {
    const mapped = mapApiOfferToRecord({
      id: "REC-1234",
      label: "Test",
      fileName: "offer.pdf",
      fileType: "application/pdf",
      fileSize: 1024,
      uploadedAt: "2026-11-29T00:00:00Z",
      updatedAt: "2026-11-29T00:00:00Z",
      uploadedBy: "Candidate",
      senderEmail: "hr@example.com",
      contentHash: "abcdef1234567890",
      companyDomain: "example.com",
      fields: {
        offerId: "OG-1",
        company: "Example",
        candidate: "Test User",
        role: "Engineer",
        fixedPay: 800000,
        variablePay: 200000,
        ctc: 1000000,
        joiningDate: "1 Jul 2026",
        senderDomain: "example.com",
        location: "Bengaluru",
      },
      aiRisk: "Low",
      issuerStatus: "Unverified",
      findings: [],
      comparisons: [],
      fieldDecisions: {},
      confirmation: null,
      verificationHistory: [],
      demoNote: null,
    });
    expect(mapped.id).toBe("REC-1234");
    expect(mapped.fingerprint).toBe("sha256:abcdef123456");
    expect(mapped.documentText).toContain("not exposed");
  });

  it("is an instance of ApiError when constructed", () => {
    const err = new ApiError(503, { detail: "DB down" });
    expect(err.status).toBe(503);
    expect(err.message).toBe("DB down");
  });

  it("supports unified auth login, candidate registration, and demo entry with CSRF & credentials", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          authenticated: false,
          mode: "demo",
          namespace: "demo",
          user: { id: "demo-user", email: "demo@offerguard.demo", name: "Reviewer (Demo)", role: "Reviewer" },
          demoEnabled: true,
          csrfToken: "csrf-123",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const session = await offerGuardApi.auth.enterDemo("Reviewer");
    expect(session.mode).toBe("demo");
    expect(session.user?.role).toBe("Reviewer");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${getApiBaseUrl()}/api/v1/auth/demo`);
    expect(init?.credentials).toBe("include");
  });

  it("attaches X-CSRF-Token on POST mutations and supports login, register, and logout", async () => {
    setClientCsrfToken("csrf-token-xyz");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            authenticated: true,
            mode: "registered",
            namespace: "registered",
            user: { id: "USR-1", email: "user@example.com", name: "User", role: "Candidate" },
            demoEnabled: true,
            csrfToken: "csrf-token-xyz",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    const loginRes = await offerGuardApi.auth.login("user@example.com", "Password123!");
    expect(loginRes.authenticated).toBe(true);
    const regRes = await offerGuardApi.auth.register("User", "user@example.com", "Password123!");
    expect(regRes.user?.role).toBe("Candidate");
    await offerGuardApi.auth.logout();

    const [, init] = fetchMock.mock.calls[2];
    expect((init!.headers as Record<string, string>)["X-CSRF-Token"]).toBe("csrf-token-xyz");
    setClientCsrfToken(null);
  });
});
