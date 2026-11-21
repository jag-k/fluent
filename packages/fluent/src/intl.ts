import type { Scope } from "@fluent/bundle";
import { FluentDateTime, type FluentFunction, FluentNumber, FluentType, type FluentValue } from "@fluent/bundle";

/**
 * Intl inside messages. Numbers go as numbers (plural rules need them);
 * `number(x, options)` / `date(x, options)` carry `Intl` options from the
 * code, a translation overrides them with `NUMBER()` / `DATETIME()`.
 */
export const number = (value: number, options?: Intl.NumberFormatOptions): FluentNumber => new FluentNumber(value, options);

export const date = (value: Date | number, options?: Intl.DateTimeFormatOptions): FluentDateTime =>
  new FluentDateTime(value instanceof Date ? value.getTime() : value, options);

/** A list joined by the locale (`Intl.ListFormat`): `list(["a", "b"])` → «a и b» in Russian. */
export class FluentList extends FluentType<readonly string[]> {
  constructor(
    value: readonly string[],
    readonly options: Intl.ListFormatOptions = {},
  ) {
    super(value);
  }

  override toString(scope: Scope): string {
    try {
      return new Intl.ListFormat(scope.bundle.locales, this.options).format(this.value);
    } catch (error) {
      scope.reportError(error);
      return this.value.join(", ");
    }
  }
}

export const list = (items: readonly string[], options?: Intl.ListFormatOptions): FluentList => new FluentList(items, options);

const numberOf = (value: FluentValue | undefined): number =>
  value instanceof FluentNumber ? value.value : Number(value instanceof FluentType ? value.valueOf() : value);

/**
 * Functions a layout can turn on by name (`functions: ["RELATIVE"]`):
 * `RELATIVE($n, unit: "minute")` → «через 5 минут» / «5 minutes ago» (`Intl.RelativeTimeFormat`).
 */
export const intlFunctions: Record<string, FluentFunction> = {
  RELATIVE: ([value], named) => {
    const unit = String(named.unit instanceof FluentType ? named.unit.valueOf() : (named.unit ?? "second")) as Intl.RelativeTimeFormatUnit;
    const numeric = String(named.numeric instanceof FluentType ? named.numeric.valueOf() : (named.numeric ?? "always")) as Intl.RelativeTimeFormatNumeric;
    return new RelativeTime(numberOf(value), unit, numeric);
  },
};

class RelativeTime extends FluentType<number> {
  constructor(
    value: number,
    readonly unit: Intl.RelativeTimeFormatUnit,
    readonly numeric: Intl.RelativeTimeFormatNumeric,
  ) {
    super(value);
  }

  override toString(scope: Scope): string {
    return new Intl.RelativeTimeFormat(scope.bundle.locales, { numeric: this.numeric }).format(this.value, this.unit);
  }
}
