import assert from "node:assert/strict";
import test from "node:test";
import {
  loadLaunchSettings,
  parseLaunchSettings,
  resolveLaunchEnvironment,
  runLaunches,
} from "./launch.ts";

const now = new Date("2026-12-15T18:00:00.000Z");

function settingsXml(rows: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<launchSettings>
  <environment name="production">
    ${rows}
  </environment>
  <environment name="testing">
    <launch><date></date><launched>no</launched><method></method></launch>
  </environment>
  <environment name="staging">
    <launch><date></date><launched>no</launched><method></method></launch>
  </environment>
</launchSettings>`;
}

test("the settings file lists production, testing, and staging with nothing launched", () => {
  const settings = loadLaunchSettings();
  for (const environment of ["production", "testing", "staging"] as const) {
    assert.equal(settings[environment].length, 1);
    assert.equal(settings[environment][0]?.launched, false);
    assert.equal(settings[environment][0]?.method, "");
    assert.equal(settings[environment][0]?.date, "");
  }
});

test("a due launch calls the method named in the settings", async () => {
  const seen: string[] = [];
  const report = await runLaunches(
    {
      budgetForecast: (call) => {
        seen.push(`${call.environment}:${call.method}:${call.date}`);
      },
    },
    {
      environment: "production",
      now,
      xml: settingsXml(`
        <launch>
          <date>2026-12-01</date>
          <launched>yes</launched>
          <method>budgetForecast</method>
        </launch>
      `),
    },
  );

  assert.deepEqual(seen, ["production:budgetForecast:2026-12-01"]);
  assert.deepEqual(report.called, ["budgetForecast"]);
  assert.deepEqual(report.skipped, []);
});

test("launched no, a future date, a missing method, and a missing handler do not call", async () => {
  const report = await runLaunches(
    {},
    {
      environment: "testing",
      now,
      xml: `<?xml version="1.0" encoding="UTF-8"?>
<launchSettings>
  <environment name="production"><launch><date></date><launched>no</launched><method></method></launch></environment>
  <environment name="testing">
    <launch><date>2026-01-01</date><launched>no</launched><method>budgetForecast</method></launch>
    <launch><date>2026-12-20</date><launched>yes</launched><method>budgetForecast</method></launch>
    <launch><date>2026-12-15</date><launched>yes</launched><method></method></launch>
    <launch><date></date><launched>yes</launched><method>budgetForecast</method></launch>
    <launch><date>2026-12-15</date><launched>yes</launched><method>spendingInsights</method></launch>
  </environment>
  <environment name="staging"><launch><date></date><launched>no</launched><method></method></launch></environment>
</launchSettings>`,
    },
  );

  assert.deepEqual(report.called, []);
  assert.deepEqual(
    report.skipped.map((skip) => skip.reason),
    ["not launched", "before launch date", "no method", "no date", "no handler"],
  );
});

test("a launch dated today runs, and attribute form is accepted", async () => {
  const report = await runLaunches(
    { spendingInsights: () => undefined },
    {
      environment: "staging",
      now,
      xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- staging gate -->
<launchSettings>
  <environment name="production"><launch date="" launched="no" method="" /></environment>
  <environment name="testing"><launch date="" launched="no" method="" /></environment>
  <environment name="staging"><launch date="2026-12-15" launched="yes" method="spendingInsights" /></environment>
</launchSettings>`,
    },
  );

  assert.deepEqual(report.called, ["spendingInsights"]);
});

test("LAUNCH_ENV selects the environment ahead of NODE_ENV", () => {
  assert.equal(
    resolveLaunchEnvironment(undefined, { LAUNCH_ENV: "staging", NODE_ENV: "production" }),
    "staging",
  );
  assert.equal(resolveLaunchEnvironment(undefined, { NODE_ENV: "production" }), "production");
  assert.equal(resolveLaunchEnvironment(undefined, { NODE_ENV: "test" }), "testing");
  assert.equal(resolveLaunchEnvironment(undefined, {}), "testing");
});

test("settings reject unknown environments, bad flags, and impossible dates", () => {
  assert.throws(
    () => parseLaunchSettings(settingsXml(`<launch><date>2026-02-31</date><launched>yes</launched><method>budgetForecast</method></launch>`)),
    /not a real calendar date/,
  );
  assert.throws(
    () => parseLaunchSettings(settingsXml(`<launch><date>12/15/2026</date><launched>yes</launched><method>budgetForecast</method></launch>`)),
    /YYYY-MM-DD/,
  );
  assert.throws(
    () => parseLaunchSettings(settingsXml(`<launch><date></date><launched>maybe</launched><method></method></launch>`)),
    /yes or no/,
  );
  assert.throws(
    () =>
      parseLaunchSettings(`<launchSettings><environment name="dev"></environment></launchSettings>`),
    /Unknown launch environment/,
  );
});
