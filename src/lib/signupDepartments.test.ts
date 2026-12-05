import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { fetchSignupDepartments } from "./portal";

describe("account creation department choices", () => {
  beforeEach(() => rpc.mockReset());

  it("loads department choices through the public registration function", async () => {
    const choices = [{ slug: "ushers", name: "Ushering & Protocol" }];
    rpc.mockResolvedValue({ data: choices, error: null });
    expect(await fetchSignupDepartments()).toEqual(choices);
    expect(rpc).toHaveBeenCalledWith("get_signup_departments");
  });

  it("surfaces a failed request instead of treating it as an empty list", async () => {
    const error = new Error("Connection unavailable");
    rpc.mockResolvedValue({ data: null, error });
    await expect(fetchSignupDepartments()).rejects.toThrow("Connection unavailable");
  });
});