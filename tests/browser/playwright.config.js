import { randomBytes } from "node:crypto";
import process from "node:process";
import { defineConfig } from "@playwright/test";

const port = 4173;
const token = process.env.KIRBY_BROWSER_TOKEN ?? randomBytes(32).toString("hex");
const baseURL = `http://127.0.0.1:${port}`;

process.env.KIRBY_BROWSER_TOKEN = token;

export default defineConfig({
  globalSetup: "./setup.js",
  outputDir: "./test-results",
  testDir: ".",
  testMatch: "*.pw.js",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    extraHTTPHeaders: { "X-Fixture-Token": token },
  },
});
