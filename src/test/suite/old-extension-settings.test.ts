import { strict as assert } from "node:assert";
import * as fs from "node:fs/promises";
import * as vscode from "vscode";
import { migrateOldExtensionSettings, MigrationHost } from "../../migration/oldExtensionSettings";

type Level = "globalValue" | "workspaceValue" | "workspaceFolderValue";
type Settings = Partial<Record<Level, Record<string, unknown>>>;

suite("Settings of the original extension", () => {
  const OLD = "vscode-home-assistant";
  const NEW = "vscode-ha-config";
  // Made up, only for this test
  const url = "http://migration-test.invalid:8123";
  const token = "migration-test-token";
  const environment = ["HASS_SERVER", "HASS_TOKEN", "SUPERVISOR_TOKEN"];
  const savedEnvironment: Record<string, string | undefined> = {};

  setup(() => {
    for (const name of environment) {
      savedEnvironment[name] = process.env[name];
      delete process.env[name];
    }
  });
  teardown(() => {
    for (const name of environment) {
      if (savedEnvironment[name] === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = savedEnvironment[name];
      }
    }
  });

  const memento = () => {
    const values = new Map<string, unknown>();
    return {
      get: (key: string) => values.get(key),
      update: async (key: string, value: unknown): Promise<void> => void values.set(key, value),
    };
  };
  const contextWith = (secrets: Record<string, string> = {}) =>
    ({
      globalState: memento(),
      workspaceState: memento(),
      secrets: { get: async (key: string) => secrets[key] },
    }) as unknown as vscode.ExtensionContext;

  const hostWith = (
    settings: Settings,
    options: { enabled?: boolean; failWrites?: boolean; answer?: string; folders?: string[] } = {},
  ) => {
    const host = {
      settings,
      warnings: [] as { message: string; buttons: string[] }[],
      details: "",
      setUps: 0,
      getConfiguration: (section: string) => ({
        inspect: (name: string) => ({
          key: `${section}.${name}`,
          // As VS Code answers for a setting that has a default
          defaultValue: false,
          globalValue: settings.globalValue?.[`${section}.${name}`],
          workspaceValue: settings.workspaceValue?.[`${section}.${name}`],
          workspaceFolderValue: settings.workspaceFolderValue?.[`${section}.${name}`],
        }),
        update: async (name: string, value: unknown, target: unknown): Promise<void> => {
          if (options.failWrites) {
            throw new Error("settings.json has errors");
          }
          assert.equal(target, vscode.ConfigurationTarget.Global);
          (settings.globalValue ??= {})[`${section}.${name}`] = value;
        },
      }),
      rootFolders: () =>
        (options.folders ?? []).map((name) => ({ name, uri: vscode.Uri.file(`/${name}`) })),
      isOldExtensionEnabled: () => options.enabled ?? false,
      showWarning: async (message: string, ...buttons: string[]) => {
        host.warnings.push({ message, buttons });
        return options.answer;
      },
      showDetails: (text: string): void => void (host.details = text),
      setUpConnection: (): void => void (host.setUps += 1),
    };
    return host;
  };
  const migrate = async (
    host: ReturnType<typeof hostWith>,
    context = contextWith(),
  ): Promise<boolean> => {
    const asked = await migrateOldExtensionSettings(context, host as unknown as MigrationHost);
    await new Promise((resolve) => setImmediate(resolve)); // The warning's answer isn't awaited
    return asked;
  };

  test("copies user settings, also false, and keeps the old ones", async () => {
    const host = hostWith({
      globalValue: {
        [`${OLD}.ignoreCertificates`]: true,
        [`${OLD}.disableAutomaticFileAssociation`]: true,
        [`${OLD}.autoRenderTemplates`]: false,
      },
    });
    assert.equal(await migrate(host), false);
    assert.deepEqual(host.settings.globalValue, {
      [`${OLD}.ignoreCertificates`]: true,
      [`${OLD}.disableAutomaticFileAssociation`]: true,
      [`${OLD}.autoRenderTemplates`]: false,
      [`${NEW}.ignoreCertificates`]: true,
      [`${NEW}.disableAutomaticFileAssociation`]: true,
      [`${NEW}.autoRenderTemplates`]: false,
    });
    assert.deepEqual(host.warnings, []);
  });

  test("keeps a new setting that is set, and skips a value of the wrong type", async () => {
    const host = hostWith({
      globalValue: {
        [`${OLD}.ignoreCertificates`]: true,
        [`${NEW}.ignoreCertificates`]: false,
        [`${OLD}.autoRenderTemplates`]: "no",
      },
    });
    await migrate(host);
    assert.equal(host.settings.globalValue?.[`${NEW}.ignoreCertificates`], false);
    assert.equal(host.settings.globalValue?.[`${NEW}.autoRenderTemplates`], undefined);
  });

  test("runs once, so a setting the user removes stays removed", async () => {
    const context = contextWith();
    const host = hostWith(
      {
        globalValue: { [`${OLD}.ignoreCertificates`]: true },
        workspaceValue: { [`${OLD}.autoRenderTemplates`]: false },
      },
      { enabled: true },
    );
    await migrate(host, context);
    delete host.settings.globalValue?.[`${NEW}.ignoreCertificates`];
    assert.equal(await migrate(host, context), false);
    assert.equal(host.settings.globalValue?.[`${NEW}.ignoreCertificates`], undefined);
    assert.equal(host.warnings.length, 1);
  });

  test("checks each workspace, also after the user settings are done", async () => {
    const first = contextWith();
    await migrate(hostWith({}), first);
    const host = hostWith({ workspaceValue: { [`${OLD}.ignoreCertificates`]: true } });
    await migrate(host, { ...first, workspaceState: memento() } as unknown as vscode.ExtensionContext);
    assert.equal(host.warnings.length, 1);
  });

  test("says nothing when there is nothing to move", async () => {
    const host = hostWith({});
    assert.equal(await migrate(host), false);
    assert.deepEqual(host.warnings, []);
  });

  test("warns about a URL and token in the user settings, without copying or showing them", async () => {
    const host = hostWith(
      { globalValue: { [`${OLD}.hostUrl`]: url, [`${OLD}.longLivedAccessToken`]: token } },
      { answer: "Show Details" },
    );
    assert.equal(await migrate(host), true);
    assert.equal(host.settings.globalValue?.[`${NEW}.hostUrl`], undefined);
    assert.equal(host.settings.globalValue?.[`${NEW}.longLivedAccessToken`], undefined);
    assert.deepEqual(host.warnings[0].buttons, ["Set Up Connection", "Show Details"]);
    assert.match(host.details, /out of date/);
    assert.match(host.details, /Manage Home Assistant Authentication/);
    assert.match(host.details, /vscode-home-assistant\.longLivedAccessToken/);
    for (const text of [host.warnings[0].message, host.details]) {
      assert.doesNotMatch(text, /migration-test/); // Part of both the URL and the token
    }
  });

  test("warns when the original extension is enabled, and its button sets up the connection", async () => {
    const host = hostWith({}, { enabled: true, answer: "Set Up Connection" });
    assert.equal(await migrate(host), true);
    assert.equal(host.warnings.length, 1);
    assert.equal(host.setUps, 1);
  });

  test("doesn't ask for a connection that is already set up", async () => {
    const old = { globalValue: { [`${OLD}.hostUrl`]: url, [`${OLD}.longLivedAccessToken`]: token } };
    const stored = hostWith(old, { enabled: true });
    assert.equal(
      await migrate(stored, contextWith({ "home-assistant.url": url, "home-assistant.token": token })),
      false,
    );
    process.env.HASS_SERVER = url;
    process.env.HASS_TOKEN = token;
    const fromEnvironment = hostWith(old, { enabled: true });
    assert.equal(await migrate(fromEnvironment), false);
    assert.deepEqual([...stored.warnings, ...fromEnvironment.warnings], []);
  });

  test("lists workspace settings to rename, and changes none", async () => {
    const workspaceValue = {
      [`${OLD}.ignoreCertificates`]: true,
      [`${OLD}.longLivedAccessToken`]: token,
      [`${OLD}.autoRenderTemplates`]: false,
      [`${NEW}.autoRenderTemplates`]: true,
    };
    const host = hostWith({ workspaceValue: { ...workspaceValue } }, { answer: "Show Details" });
    assert.equal(await migrate(host), false);
    assert.deepEqual(host.settings, { workspaceValue });
    assert.deepEqual(host.warnings[0].buttons, ["Show Details"]);
    assert.match(host.details, /vscode-home-assistant\.ignoreCertificates -> vscode-ha-config\.ignoreCertificates/);
    assert.match(host.details, /out of Git/);
    assert.ok(!host.details.includes("autoRenderTemplates"), "its new setting is there already");
    assert.ok(!host.details.includes(token));
  });

  test("names the folder of a multi-root workspace", async () => {
    const host = hostWith(
      { workspaceFolderValue: { [`${OLD}.ignoreCertificates`]: true } },
      { answer: "Show Details", folders: ["garage"] },
    );
    await migrate(host);
    assert.match(host.details, /the folder garage/);
  });

  test("says which settings couldn't be written", async () => {
    const host = hostWith(
      { globalValue: { [`${OLD}.ignoreCertificates`]: true } },
      { failWrites: true, answer: "Show Details" },
    );
    await migrate(host);
    assert.match(host.details, /couldn't write|COULDN'T BE COPIED/);
    assert.match(host.details, /vscode-home-assistant\.ignoreCertificates/);
  });

  // No extension registers the old settings once the original is uninstalled
  test("VS Code still returns old settings that no extension registers", async function () {
    const folder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(folder);
    const file = vscode.Uri.joinPath(folder.uri, ".vscode", "settings.json").fsPath;
    const original = await fs.readFile(file, "utf8");
    const value = () =>
      vscode.workspace.getConfiguration(OLD).inspect("ignoreCertificates")?.workspaceValue;
    const changed = async (text: string, expected: unknown): Promise<void> => {
      await fs.writeFile(file, text);
      while (value() !== expected) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    try {
      await changed(
        JSON.stringify({ ...JSON.parse(original), [`${OLD}.ignoreCertificates`]: true }),
        true,
      );
    } finally {
      await changed(original, undefined);
    }
  });
});
