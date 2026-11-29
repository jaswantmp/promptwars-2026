import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getApiBaseUrl, mapApiOfferToRecord, offerGuardApi } from "../api";

describe("OfferGuard typed API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to http://127.0.0.1:8000", () => {
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:8000");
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
    expect(url).toBe("http://127.0.0.1:8000/api/v1/reviewer/queue");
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
});
