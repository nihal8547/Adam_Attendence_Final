import { describe, it, expect } from "vitest";
import { punchSchema } from "../controllers/attendance.controller";
import { loginSchema } from "../controllers/auth.controller";

describe("Input Validation Schemas", () => {
  it("should validate a valid login payload", () => {
    const validLogin = {
      body: {
        email: "admin@example.com",
        password: "securePassword123"
      }
    };
    const result = loginSchema.safeParse(validLogin);
    expect(result.success).toBe(true);
  });

  it("should reject an invalid email in login payload", () => {
    const invalidLogin = {
      body: {
        email: "not-an-email",
        password: "securePassword123"
      }
    };
    const result = loginSchema.safeParse(invalidLogin);
    expect(result.success).toBe(false);
  });

  it("should validate a valid punch in payload", () => {
    const validPunch = {
      body: {
        type: "PUNCH_IN",
        latitude: 25.2854,
        longitude: 51.5310,
        site: "Main Office Tower"
      }
    };
    const result = punchSchema.safeParse(validPunch);
    expect(result.success).toBe(true);
  });

  it("should reject an invalid attendance type", () => {
    const invalidPunch = {
      body: {
        type: "INVALID_PUNCH_TYPE",
        latitude: 25.2854,
        longitude: 51.5310
      }
    };
    const result = punchSchema.safeParse(invalidPunch);
    expect(result.success).toBe(false);
  });
});
