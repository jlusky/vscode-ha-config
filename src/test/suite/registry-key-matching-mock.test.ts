import { strict as assert } from "node:assert";
import { TextDocument } from "vscode-languageserver-textdocument";
import { CompletionItem } from "vscode-languageserver-protocol";
import { getLanguageService } from "yaml-language-server/out/src/languageservice/yamlLanguageService";
import { HomeAssistantLanguageService } from "../../language-service/src/haLanguageService";
import { SchemaServiceForIncludes } from "../../language-service/src/schemas/schemaService";
import { HomeAssistantConfiguration } from "../../language-service/src/haConfig/haConfig";

// The registry validators (entities, areas, devices, floors, labels, actions) read keys from
// the parsed YAML, so only real keys count (issue #182)

const completions = (...ids: string[]): CompletionItem[] => ids.map((label) => ({ label }));

class MockFileAccessor {
  async getFileContents(): Promise<string> {
    return "";
  }
  getRelativePath(): string {
    return "";
  }
  getRelativePathAsFileUri(): string {
    return "";
  }
  async getFilesInFolderRelativeFromAsFileUri(): Promise<string[]> {
    return [];
  }
}

const mockConnection = {
  tryConnect: async (): Promise<void> => undefined,
  notifyConfigUpdate: async (): Promise<void> => undefined,
  getAreaCompletions: async () => completions("kitchen", "area"),
  getDeviceCompletions: async () => completions("abc123"),
  getFloorCompletions: async () => completions("ground"),
  getLabelCompletions: async () => completions("security"),
  getDomainCompletions: async (): Promise<CompletionItem[]> => [],
  getEntityCompletions: async (): Promise<CompletionItem[]> => [],
  getServiceCompletions: async (): Promise<CompletionItem[]> => [],
  getHassEntities: async () => ({ "light.kitchen": {}, "light.hall": {} }),
  getHassDevices: async () => ({}),
  getHassEntityRegistry: async () => ({}),
  getHassServices: async () => ({ light: { turn_on: {} } }),
  resolveEntityCompletionDocumentation: async (): Promise<undefined> => undefined,
};

suite("Registry key matching", () => {
  let languageService: HomeAssistantLanguageService;

  setup(async () => {
    languageService = new HomeAssistantLanguageService(
      getLanguageService({
        schemaRequestService: async () => "",
        workspaceContext: null as any,
        telemetry: undefined,
      }),
      new HomeAssistantConfiguration(new MockFileAccessor() as any),
      mockConnection as any,
      [],
      await SchemaServiceForIncludes.create(),
      () => undefined,
      () => undefined,
      { isConfigured: true, autoRenderTemplates: true } as any,
    );
  });

  let version = 0;
  // The registry warnings for the text, as "line:column-column code value"
  async function warnings(text: string): Promise<string[]> {
    const document = TextDocument.create(`file:///registry-${++version}.yaml`, "yaml", 1, text);
    const diagnostics = await languageService.getDiagnostics(document);
    return diagnostics
      .filter((d) => d.source === "home-assistant" && d.code !== "unknown-secret")
      .map((d) => {
        const { start, end } = d.range;
        return `${start.line}:${start.character}-${end.character} ${d.code} ${document.getText(d.range)}`;
      })
      .sort();
  }

  test("finds each kind of reference in its real key", async () => {
    const text = [
      "script:",
      "  example:",
      "    sequence:",
      "      - action: light.missing",
      "        target:",
      "          entity_id: light.missing",
      "          area_id: attic",
      "          device_id: nope",
      "          floor_id: roof",
      "          label_id: nolabel",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), [
      "3:16-29 unknown-action light.missing",
      "5:21-34 unknown-entity light.missing",
      "6:19-24 unknown-area attic",
      "7:21-25 unknown-device nope",
      "8:20-24 unknown-floor roof",
      "9:20-27 unknown-label nolabel",
    ]);
  });

  test("ignores keys that only end in the name, and text inside values", async () => {
    const text = [
      "script:",
      "  example:",
      "    variables:",
      "      label: Garage SLZB (Garage)",
      "      my_label_id: not_a_label",
      "      target_area: attic",
      "      my_entity_id: light.missing",
      "      my_action: light.missing",
      "    sequence:",
      "      - action: notify.notify",
      "        data:",
      "          message: \"Done, area_id: attic, label_id: nolabel\"",
      "          title: \"{{ {'area_id': 'attic'} }}\"",
      "          text: |",
      "            area_id: attic",
      "            entity_id: light.missing",
      "",
    ].join("\n");
    // notify.notify isn't a known action in the mock, so only that is reported
    assert.deepEqual(await warnings(text), ["9:16-29 unknown-action notify.notify"]);
  });

  test("reads flow mappings and lists", async () => {
    const text = [
      "script:",
      "  example:",
      "    sequence:",
      "      - action: light.turn_on",
      "        target: {entity_id: light.missing, area_id: [kitchen, attic], label_id: nolabel}",
      "      - action: light.turn_on",
      "        target:",
      "          entity_id:",
      "            - light.kitchen",
      "            - light.missing",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), [
      "4:28-41 unknown-entity light.missing",
      "4:62-67 unknown-area attic",
      "4:80-87 unknown-label nolabel",
      "9:14-27 unknown-entity light.missing",
    ]);
  });

  test("reports the value, not the key, when the value is part of the key", async () => {
    assert.deepEqual(await warnings("target:\n  area_id: area_id\n"), [
      "1:11-18 unknown-area area_id",
    ]);
  });

  test("checks a comma-separated string as one ID, except for entity_id", async () => {
    const text = [
      "target:",
      "  area_id: kitchen,garag",
      "  entity_id: \"light.kitchen, light.missing\"",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), [
      "1:11-24 unknown-area kitchen,garag",
      "2:29-42 unknown-entity light.missing",
    ]);
  });

  test("skips templates, tags, special values and empty values", async () => {
    const text = [
      "target:",
      "  area_id: \"{{ area_id('light.kitchen') }}\"",
      "  device_id: !input device",
      "  floor_id: all",
      "  label_id: none",
      "  entity_id:",
      "other:",
      "  area_id: ~",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), []);
  });

  test("checks actions only in automation and script actions", async () => {
    const text = [
      "automation:",
      "  - triggers: []",
      "    actions:",
      "      - action: light.missing",
      "views:",
      "  - cards:",
      "      - type: button",
      "        tap_action:",
      "          action: light.missing",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), ["3:16-29 unknown-action light.missing"]);
  });

  test("checks actions in nested steps, but not in variables or service data", async () => {
    const text = [
      "script:",
      "  demo:",
      "    variables:",
      "      sequence:",
      "        action: light.missing",
      "    sequence:",
      "      - variables:",
      "          action: light.missing",
      "      - action: light.turn_on",
      "        data:",
      "          action: light.missing",
      "      - choose:",
      "          - conditions: []",
      "            sequence:",
      "              - action: light.missing",
      "        default:",
      "          - if: []",
      "            then:",
      "              - parallel:",
      "                  - action: light.missing",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), [
      "14:24-37 unknown-action light.missing",
      "19:28-41 unknown-action light.missing",
    ]);
  });

  test("skips a template with commas as a whole", async () => {
    const text =
      "target:\n  entity_id: \"{{ 'light.a, light.missing' if false else 'light.kitchen' }}\"\n";
    assert.deepEqual(await warnings(text), []);
  });

  test("underlines the comma item that's unknown, after a known one", async () => {
    // light.hall exists, and light.ha is its prefix: the warning must be on the second item
    const text = [
      "target:",
      "  entity_id: light.hall, light.ha",
      "other:",
      "  entity_id: \"light.hall, \\u006cight.ha\"",
      "",
    ].join("\n");
    assert.deepEqual(await warnings(text), [
      "1:25-33 unknown-entity light.ha",
      // An escape in the value: the place of each item isn't known, so the whole value
      "3:13-40 unknown-entity \"light.hall, \\u006cight.ha\"",
    ]);
  });

  test("skips a tagged list as a whole", async () => {
    assert.deepEqual(await warnings("target:\n  label_id: !!seq [missing]\n"), []);
  });

  test("reads every document in a multi-document file", async () => {
    assert.deepEqual(await warnings("area_id: attic\n---\narea_id: cellar\n"), [
      "0:9-14 unknown-area attic",
      "2:9-15 unknown-area cellar",
    ]);
  });
});
