import * as vscode from "vscode";
import { AuthManager } from "../auth/manager";

const OLD_SECTION = "vscode-home-assistant";
const NEW_SECTION = "vscode-ha-config";
const OLD_EXTENSION_ID = "keesschollaart.vscode-home-assistant";

// The settings both extensions have with the same meaning. All are booleans.
const COPIED_SETTINGS = ["ignoreCertificates", "disableAutomaticFileAssociation", "autoRenderTemplates"];
const CREDENTIAL_SETTINGS = ["hostUrl", "longLivedAccessToken"];

const USER_DONE_KEY = "oldExtensionSettings.userDone";
const WORKSPACE_DONE_KEY = "oldExtensionSettings.workspaceDone";

const SET_UP_CONNECTION = "Set Up Connection";
const SHOW_DETAILS = "Show Details";

/** The parts of VS Code this uses, so that tests can replace them */
export interface MigrationHost {
  getConfiguration(
    section: string,
    scope?: vscode.Uri,
  ): Pick<vscode.WorkspaceConfiguration, "inspect" | "update">;
  /** The folders of a multi-root workspace. In a single folder, its settings are the workspace's. */
  rootFolders(): readonly { name: string; uri: vscode.Uri }[];
  isOldExtensionEnabled(): boolean;
  showWarning(message: string, ...buttons: string[]): Thenable<string | undefined>;
  showDetails(text: string): void;
  setUpConnection(): void;
}

let detailsChannel: vscode.OutputChannel | undefined;

const vscodeHost: MigrationHost = {
  getConfiguration: (section, scope) => vscode.workspace.getConfiguration(section, scope),
  rootFolders: () =>
    vscode.workspace.workspaceFile === undefined ? [] : (vscode.workspace.workspaceFolders ?? []),
  isOldExtensionEnabled: () => vscode.extensions.getExtension(OLD_EXTENSION_ID) !== undefined,
  showWarning: (message, ...buttons) => vscode.window.showWarningMessage(message, ...buttons),
  showDetails: (text) => {
    detailsChannel ??= vscode.window.createOutputChannel("HA Config Migration");
    detailsChannel.clear();
    detailsChannel.append(text);
    detailsChannel.show();
  },
  setUpConnection: () => void vscode.commands.executeCommand("vscode-ha-config.manageAuth"),
};

/** Something the user has to move over themselves */
interface Unmigrated {
  /** For the notification */
  summary: string;
  /** Why it can't be migrated and what to do, for the details */
  details: string[];
}

/**
 * Takes over the settings of the extension this one was forked from. Runs once for the user
 * settings and once for each workspace: otherwise an old value would come back after the user
 * removed the new setting.
 *
 * Copies the user settings that mean the same in both extensions, unless the new one is set.
 * Warns about what it can't copy: the URL and token, and anything in workspace settings. The old
 * settings are never changed.
 * @returns true if the warning asks the user to set up the connection
 */
export async function migrateOldExtensionSettings(
  context: Pick<vscode.ExtensionContext, "globalState" | "workspaceState" | "secrets">,
  host: MigrationHost = vscodeHost,
): Promise<boolean> {
  const unmigrated: Unmigrated[] = [];
  let connection: Unmigrated | undefined;

  if (!context.globalState.get<boolean>(USER_DONE_KEY)) {
    const failed = await copyUserSettings(host);
    if (failed.length > 0) {
      unmigrated.push(describeFailedCopies(failed));
    }
    connection = await findConnection(context as vscode.ExtensionContext, host);
    if (connection) {
      unmigrated.unshift(connection);
    }
    await context.globalState.update(USER_DONE_KEY, true);
  }

  if (!context.workspaceState.get<boolean>(WORKSPACE_DONE_KEY)) {
    const workspaceSettings = findWorkspaceSettings(host);
    if (workspaceSettings) {
      unmigrated.push(workspaceSettings);
    }
    await context.workspaceState.update(WORKSPACE_DONE_KEY, true);
  }

  if (unmigrated.length > 0) {
    // Not awaited: it only resolves when the user answers it
    void warn(host, unmigrated, connection !== undefined);
  }
  return connection !== undefined;
}

/** Copies the user settings, and returns the names of those that couldn't be written */
async function copyUserSettings(host: MigrationHost): Promise<string[]> {
  const failed: string[] = [];
  for (const name of COPIED_SETTINGS) {
    const value = host.getConfiguration(OLD_SECTION).inspect(name)?.globalValue;
    const config = host.getConfiguration(NEW_SECTION);
    if (typeof value !== "boolean" || config.inspect(name)?.globalValue !== undefined) {
      continue;
    }
    try {
      await config.update(name, value, vscode.ConfigurationTarget.Global);
      console.log(`Copied the user setting ${OLD_SECTION}.${name} to ${NEW_SECTION}.${name}`);
    } catch (error) {
      console.error(`Failed to copy the user setting ${OLD_SECTION}.${name}:`, error);
      failed.push(name);
    }
  }
  return failed;
}

function describeFailedCopies(names: string[]): Unmigrated {
  return {
    summary: "Some user settings couldn't be copied.",
    details: [
      "USER SETTINGS THAT COULDN'T BE COPIED",
      "",
      "VS Code couldn't write to your user settings.json. It may have a syntax error or unsaved changes.",
      "",
      "What to do: rename these in your user settings.json:",
      ...names.map(renameLine),
    ],
  };
}

/**
 * The old extension's URL and token, if it may have them and the user has no connection of their
 * own here yet. A connection that only this workspace has doesn't count.
 */
async function findConnection(
  context: vscode.ExtensionContext,
  host: MigrationHost,
): Promise<Unmigrated | undefined> {
  const isSet = async (kind: "url" | "token"): Promise<boolean> =>
    !!(
      AuthManager.getEnvironment(kind) ||
      AuthManager.getUserSetting(kind) ||
      (await AuthManager.getSecret(context, kind))
    );
  if ((await isSet("url")) && (await isSet("token"))) {
    return undefined;
  }

  const config = host.getConfiguration(OLD_SECTION);
  const inSettings = CREDENTIAL_SETTINGS.filter((name) => config.inspect(name)?.globalValue);
  const oldExtensionEnabled = host.isOldExtensionEnabled();
  if (inSettings.length === 0 && !oldExtensionEnabled) {
    return undefined;
  }

  const details = ["HOME ASSISTANT URL AND TOKEN", ""];
  if (inSettings.length > 0) {
    details.push(
      "Your user settings.json still has these settings of the original extension:",
      ...inSettings.map((name) => `  ${OLD_SECTION}.${name}`),
      "They aren't copied because they may be out of date, and a token shouldn't be kept in settings.json, which is plain text.",
    );
  } else {
    details.push(
      "The original extension keeps its URL and token in VS Code's secret storage, which other extensions can't read.",
    );
  }
  details.push(
    "",
    "What to do:",
    "  1. Run \"Home Assistant: Manage Home Assistant Authentication\" from the Command Palette, choose Set Token, and enter your URL and token.",
  );
  if (inSettings.length > 0) {
    details.push("  2. Delete the settings listed above from your user settings.json.");
  }
  if (oldExtensionEnabled) {
    details.push(
      `  ${inSettings.length > 0 ? 3 : 2}. Uninstall the original extension (${OLD_EXTENSION_ID}). With both enabled you get every warning and completion twice.`,
    );
  }
  return {
    summary: "The Home Assistant URL and token can't be moved, so enter them again.",
    details,
  };
}

/** The old settings in workspace and folder settings that have no new equivalent next to them */
function findWorkspaceSettings(host: MigrationHost): Unmigrated | undefined {
  const names = [...COPIED_SETTINGS, ...CREDENTIAL_SETTINGS];
  const isLeft = (name: string, level: "workspaceValue" | "workspaceFolderValue", scope?: vscode.Uri) =>
    host.getConfiguration(OLD_SECTION, scope).inspect(name)?.[level] !== undefined &&
    host.getConfiguration(NEW_SECTION, scope).inspect(name)?.[level] === undefined;

  const places = [
    { label: "the workspace settings", names: names.filter((name) => isLeft(name, "workspaceValue")) },
    ...host.rootFolders().map((folder) => ({
      label: `the settings of the folder ${folder.name}`,
      names: names.filter((name) => isLeft(name, "workspaceFolderValue", folder.uri)),
    })),
  ].filter((place) => place.names.length > 0);
  if (places.length === 0) {
    return undefined;
  }

  const details = [
    "WORKSPACE SETTINGS",
    "",
    "This workspace still has settings of the original extension, which HA Config doesn't read. They aren't changed for you because workspace settings are often shared, for example in Git.",
    "",
    "What to do:",
    ...places.flatMap((place) => [`  Rename these in ${place.label}:`, ...place.names.map(renameLine)]),
  ];
  if (places.some((place) => place.names.some((name) => CREDENTIAL_SETTINGS.includes(name)))) {
    details.push(
      `  HA Config needs both ${NEW_SECTION}.hostUrl and ${NEW_SECTION}.longLivedAccessToken to connect from workspace settings. Keep a file with a token out of Git. To use your own connection instead, delete both.`,
    );
  }
  return {
    summary: "This workspace's settings still use the original extension's names, so they have no effect until you rename them.",
    details,
  };
}

function renameLine(name: string): string {
  return `    ${OLD_SECTION}.${name} -> ${NEW_SECTION}.${name}`;
}

async function warn(host: MigrationHost, unmigrated: Unmigrated[], connection: boolean): Promise<void> {
  const selection = await host.showWarning(
    [
      "HA Config couldn't take over everything from the original Home Assistant extension.",
      ...unmigrated.map(({ summary }) => summary),
    ].join(" "),
    ...(connection ? [SET_UP_CONNECTION, SHOW_DETAILS] : [SHOW_DETAILS]),
  );
  if (selection === SET_UP_CONNECTION) {
    host.setUpConnection();
  } else if (selection === SHOW_DETAILS) {
    host.showDetails(`${unmigrated.map(({ details }) => details.join("\n")).join("\n\n\n")}\n`);
  }
}
