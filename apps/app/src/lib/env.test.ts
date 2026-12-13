import { expect, it } from "vitest";
import { API_URL } from "./env";

it("defaults the API url", () => {
  expect(API_URL).toMatch(/^https?:\/\//);
});
