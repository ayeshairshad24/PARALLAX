module.exports = {
  testDir: "tests/browser",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:3000",
    headless: true,
    launchOptions: process.env.CHROMIUM_PATH
      ? {
          executablePath: process.env.CHROMIUM_PATH,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--no-zygote",
            "--single-process",
            "--disable-dev-shm-usage",
          ],
        }
      : {},
  },
  reporter: [["list"], ["json", { outputFile: "evidence/browser-tests.json" }]],
};
