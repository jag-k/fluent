import { afterEach, describe, expect, test, vi } from "vitest";
import { createTranslator, fetchCatalogue, l10nFrom, type LoadedCatalogue } from "../src/index";

const respond = (body: unknown, status = 200) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

afterEach(() => vi.unstubAllGlobals());

describe("loading a catalogue", () => {
  test("a fetched catalogue: lists it lacks are empty", async () => {
    respond({ locale: "ru", sourceLocale: "en", resources: ["hello = Привет"] });
    const loaded = await fetchCatalogue("/l10n/{catalogue}/{locale}.json", "ui", "ru");
    expect(loaded).toEqual({ locale: "ru", sourceLocale: "en", resources: ["hello = Привет"], fallback: [], functions: [], url: "" });
    expect(createTranslator(l10nFrom(loaded, { sourceLocale: "en" })).byId("hello")).toBe("Привет");
  });

  test("a response that isn't a catalogue rejects with what's wrong", async () => {
    respond({ error: "not found" });
    await expect(fetchCatalogue("/l10n/{catalogue}/{locale}.json", "ui", "ru")).rejects.toThrow("ui/ru: the response isn't a catalogue");
    respond("gone", 404);
    await expect(fetchCatalogue("/l10n/{catalogue}/{locale}.json", "ui", "ru")).rejects.toThrow("ui/ru: HTTP 404");
  });

  test("a broken inlined catalogue: reported, the code's texts shown", () => {
    const errors: string[] = [];
    const l10n = l10nFrom({ resources: "oops" } as unknown as LoadedCatalogue, {
      sourceLocale: "en",
      onError: (where, error) => errors.push(`${where}: ${(error as Error).message}`),
    });
    expect(l10n.locale).toBe("en");
    expect(createTranslator(l10n)("Hello")).toBe("Hello");
    expect(errors).toEqual(["catalogue: not a catalogue, showing the code's texts"]);
  });
});
