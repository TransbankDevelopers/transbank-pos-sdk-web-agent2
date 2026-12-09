import path from "node:path";
import ForkTsCheckerWebpackPlugin from "fork-ts-checker-webpack-plugin";
import CopyWebpackPlugin from "copy-webpack-plugin";

export const plugins = [
  new ForkTsCheckerWebpackPlugin({
    logger: "webpack-infrastructure"
  }),
  new CopyWebpackPlugin({
    patterns: [
      {
        from: path.resolve(__dirname, "node_modules/@serialport/bindings-cpp/prebuilds"),
        to: path.resolve(__dirname, ".webpack/prebuilds")
      },
      { from: "src/assets", to: "assets" }
    ]
  })
];
