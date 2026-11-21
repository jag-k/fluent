import { describe, expect, test } from "vitest";
import { L10n, L10nState } from "@jag-k/fluent";
import { createLocalized, L10nProvider, renderParts, useL10n } from "../src/index";

type Node = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
const node = (value: unknown) => value as Node;
const flat = (value: unknown): unknown[] => (Array.isArray(value) ? value.flatMap(flat) : [value]);
const children = (value: unknown) => flat(node(value).props.children);

const ru = () =>
  new L10n({
    locale: "ru",
    sourceLocale: "en",
    resources: ["hint = Ничего не нашлось. <link>Открыть <b>подключение</b></link> <i>x</i>", "check = Проверить\n    .title = Найти данные"],
  });

describe("Localized", () => {
  test("named elements take the translation's text; nested; unknown tags stay text", () => {
    const Localized = createLocalized(ru());
    const out = Localized({
      id: "hint",
      text: "Nothing found. <link>Open the <b>connection</b></link>",
      // biome-ignore lint/a11y/useAnchorContent: the link's text comes from the message
      elems: { link: <a href="/admin/connections/rutony" />, b: <b /> },
    });
    const parts = children(out);
    expect(parts[0]).toBe("Ничего не нашлось. ");
    const link = node(parts[1]);
    expect(link.type).toBe("a");
    expect(link.props.href).toBe("/admin/connections/rutony");
    const inside = flat(link.props.children);
    expect(inside[0]).toBe("Открыть ");
    expect(node(inside[1]).type).toBe("b");
    expect(parts.slice(2).join("")).toBe(" <i>x</i>");
  });

  test("the code's text when the locale lacks the message", () => {
    const Localized = createLocalized(ru());
    const out = Localized({ text: "Where the { $app } data is", args: { app: "RutonyChat" } });
    expect(children(out)).toEqual(["Where the RutonyChat data is"]);
  });

  test("attributes go onto the one child, the value becomes its content", () => {
    const Localized = createLocalized(ru());
    const out = Localized({ id: "check", text: "Check\n.title = Find data", children: <button type="button" class="small" /> });
    const button = node(children(out)[0]);
    expect(button.props.title).toBe("Найти данные");
    expect(button.props.class).toBe("small");
    expect(flat(button.props.children)).toEqual(["Проверить"]);
  });

  test("reads the state's current language on every render", () => {
    const state = new L10nState(new L10n({ locale: "en", sourceLocale: "en" }));
    const Localized = createLocalized(state);
    expect(children(Localized({ id: "check", text: "Check" }))).toEqual(["Check"]);
    state.set(ru());
    expect(children(Localized({ id: "check", text: "Check" }))).toEqual(["Проверить"]);
  });

  test("renderParts: an element given no children keeps its own", () => {
    const parts = flat(renderParts([{ element: "key", children: [] }], { key: <kbd>Esc</kbd> }));
    expect(flat(node(parts[0]).props.children)).toEqual(["Esc"]);
  });
});

describe("L10nProvider", () => {
  test("gives useL10n the state's current language", () => {
    const state = new L10nState(ru());
    const out = node(L10nProvider({ state, render: () => <span /> }));
    expect((out.props.value as L10n).locale).toBe("ru");
    expect(node(flat(out.props.children)[0]).type).toBe("span");
    expect(useL10n()).toBeUndefined();
  });
});
