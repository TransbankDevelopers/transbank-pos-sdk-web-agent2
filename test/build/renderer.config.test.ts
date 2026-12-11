import { describe, it, expect } from "vitest";
import type { RuleSetRule, RuleSetUseItem } from "webpack";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import { rendererConfig } from "../../webpack.renderer.config";

const loaderName = (item: RuleSetUseItem) =>
  typeof item === "string" ? item : (item as { loader?: string }).loader;

const cssRule = () =>
  (rendererConfig.module.rules as RuleSetRule[]).find(
    (rule) => rule.test instanceof RegExp && rule.test.test("styles.css")
  );

describe("renderer webpack config", () => {
  it("extracts stylesheets to a file instead of injecting them at runtime", () => {
    const rule = cssRule();

    expect(rule).toBeDefined();

    const loaders = (rule.use as RuleSetUseItem[]).map(loaderName);

    expect(loaders).toEqual([MiniCssExtractPlugin.loader, "css-loader"]);
  });

  it("emits the extracted stylesheet", () => {
    expect(rendererConfig.plugins.some((plugin) => plugin instanceof MiniCssExtractPlugin)).toBe(
      true
    );
  });
});
