import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LAUNCH_ENVIRONMENTS = ["production", "testing", "staging"] as const;

export type LaunchEnvironment = (typeof LAUNCH_ENVIRONMENTS)[number];

export type LaunchEntry = {
  date: string;
  launched: boolean;
  method: string;
};

export type LaunchSettings = Record<LaunchEnvironment, LaunchEntry[]>;

export type LaunchCall = {
  environment: LaunchEnvironment;
  date: string;
  method: string;
};

export type LaunchHandler = (call: LaunchCall) => void | Promise<void>;

export type LaunchSkipReason =
  | "not launched"
  | "no method"
  | "no date"
  | "before launch date"
  | "no handler";

export type LaunchSkip = {
  environment: LaunchEnvironment;
  method: string;
  reason: LaunchSkipReason;
};

export type LaunchReport = {
  environment: LaunchEnvironment;
  called: string[];
  skipped: LaunchSkip[];
};

const defaultSettingsPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "launch-settings.xml",
);

export function parseLaunchSettings(xml: string): LaunchSettings {
  const source = xml
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const settings = emptySettings();
  const seen = new Set<LaunchEnvironment>();
  const environmentPattern =
    /<environment\b([^>]*)>([\s\S]*?)<\/environment>/g;

  for (const match of source.matchAll(environmentPattern)) {
    const name = attribute(match[1] ?? "", "name");
    if (!isLaunchEnvironment(name)) {
      throw new Error(
        `Unknown launch environment "${name}". Expected production, testing, or staging.`,
      );
    }
    if (seen.has(name)) {
      throw new Error(`Launch environment "${name}" is listed more than once.`);
    }
    seen.add(name);
    settings[name] = parseLaunches(name, match[2] ?? "");
  }

  for (const environment of LAUNCH_ENVIRONMENTS) {
    if (!seen.has(environment)) {
      throw new Error(`Launch settings are missing the ${environment} environment.`);
    }
  }

  return settings;
}

export function loadLaunchSettings(settingsPath = defaultSettingsPath): LaunchSettings {
  return parseLaunchSettings(readFileSync(settingsPath, "utf8"));
}

export function resolveLaunchEnvironment(
  explicit?: string,
  env: NodeJS.ProcessEnv = process.env,
): LaunchEnvironment {
  const fromNode = mapNodeEnv(env.NODE_ENV);
  const raw = (explicit ?? env.LAUNCH_ENV ?? fromNode ?? "testing").trim();
  if (!isLaunchEnvironment(raw)) {
    throw new Error(
      `Unknown launch environment "${raw}". Expected production, testing, or staging.`,
    );
  }
  return raw;
}

export async function runLaunches(
  handlers: Readonly<Record<string, LaunchHandler>> = {},
  options: {
    environment?: string;
    now?: Date;
    xml?: string;
    settingsPath?: string;
    env?: NodeJS.ProcessEnv;
  } = {},
): Promise<LaunchReport> {
  const environment = resolveLaunchEnvironment(options.environment, options.env);
  const settings = options.xml
    ? parseLaunchSettings(options.xml)
    : loadLaunchSettings(options.settingsPath);
  const now = options.now ?? new Date();
  const called: string[] = [];
  const skipped: LaunchSkip[] = [];

  for (const entry of settings[environment]) {
    const reason = skipReason(entry, now);
    if (reason) {
      skipped.push({ environment, method: entry.method, reason });
      continue;
    }

    const handler = handlers[entry.method];
    if (!handler) {
      skipped.push({ environment, method: entry.method, reason: "no handler" });
      continue;
    }

    await handler({
      environment,
      date: entry.date,
      method: entry.method,
    });
    called.push(entry.method);
  }

  return { environment, called, skipped };
}

export function isLaunchEnvironment(value: string): value is LaunchEnvironment {
  return (LAUNCH_ENVIRONMENTS as readonly string[]).includes(value);
}

function emptySettings(): LaunchSettings {
  return { production: [], testing: [], staging: [] };
}

function parseLaunches(environment: LaunchEnvironment, body: string): LaunchEntry[] {
  const launches: LaunchEntry[] = [];
  const launchPattern = /<launch\b([^>]*)\/>|<launch\b([^>]*)>([\s\S]*?)<\/launch>/g;

  for (const match of body.matchAll(launchPattern)) {
    const attrs = match[1] ?? match[2] ?? "";
    const inner = match[3] ?? "";
    const date = field(inner, attrs, "date");
    const launchedText = field(inner, attrs, "launched");
    const method = field(inner, attrs, "method");

    if (launchedText !== "yes" && launchedText !== "no") {
      throw new Error(
        `${environment} launch launched must be yes or no, got "${launchedText}".`,
      );
    }
    assertLaunchDate(environment, date);
    launches.push({
      date,
      launched: launchedText === "yes",
      method,
    });
  }

  return launches;
}

function field(inner: string, attrs: string, name: string): string {
  const element = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(inner);
  if (element) {
    return decodeXml(element[1] ?? "").trim();
  }
  return attribute(attrs, name) ?? "";
}

function attribute(source: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(source);
  return match ? decodeXml(match[1] ?? "").trim() : undefined;
}

function assertLaunchDate(environment: LaunchEnvironment, value: string): void {
  if (value === "") {
    return;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new Error(
      `${environment} launch date must be YYYY-MM-DD or empty, got "${value}".`,
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new Error(`${environment} launch date is not a real calendar date: "${value}".`);
  }
}

function skipReason(entry: LaunchEntry, now: Date): LaunchSkipReason | undefined {
  if (!entry.launched) {
    return "not launched";
  }
  if (entry.method === "") {
    return "no method";
  }
  if (entry.date === "") {
    return "no date";
  }
  if (dayNumber(entry.date) > dayNumberFromDate(now)) {
    return "before launch date";
  }
  return undefined;
}

function dayNumber(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

function dayNumberFromDate(value: Date): number {
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

function mapNodeEnv(nodeEnv: string | undefined): LaunchEnvironment | undefined {
  if (nodeEnv === "production") {
    return "production";
  }
  if (nodeEnv === "staging") {
    return "staging";
  }
  if (nodeEnv === "test" || nodeEnv === "testing") {
    return "testing";
  }
  return undefined;
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const report = await runLaunches();
  console.log(`environment: ${report.environment}`);
  console.log(`called: ${report.called.length === 0 ? "(none)" : report.called.join(", ")}`);
  if (report.skipped.length === 0) {
    console.log("skipped: (none)");
  } else {
    for (const skip of report.skipped) {
      const method = skip.method === "" ? "(none)" : skip.method;
      console.log(`skipped: ${method} (${skip.reason})`);
    }
  }
}
