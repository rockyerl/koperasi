import { describe, it, expect } from "vitest";
import { apiSuccess, apiError } from "@/lib/api-response";

describe("API Response Helpers (RFC 9457 & Standard Response)", () => {
  it("should format standard apiSuccess response with 200 status", async () => {
    const data = { id: "123", name: "Test Item" };
    const res = apiSuccess(data);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toEqual(data);
  });

  it("should include pagination metadata when provided to apiSuccess", async () => {
    const data = [{ id: "1" }];
    const meta = { page: 1, pageSize: 10, total: 50 };
    const res = apiSuccess(data, 200, meta);

    const body = await res.json();
    expect(body.meta).toEqual(meta);
  });

  it("should format structured apiError response with request_id and custom status", async () => {
    const message = "Entitas tidak ditemukan";
    const res = apiError(message, "NOT_FOUND", 404, { entityId: "user-999" });
    expect(res.status).toBe(404);

    const body = await res.json();
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.error.message).toBe(message);
    expect(body.error.request_id).toBeDefined();
    expect(body.error.request_id.length).toBeGreaterThan(10);
    expect(body.error.details).toEqual({ entityId: "user-999" });
  });
});
