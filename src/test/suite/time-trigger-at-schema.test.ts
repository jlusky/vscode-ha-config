import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TextDocument } from "vscode-languageserver-textdocument";
import { getLanguageService } from "yaml-language-server";
import { diagnosticText } from "./diagnosticHelpers";

// The forms Home Assistant accepts for a time trigger's `at` (triggers/time.py): a time, an
// input_datetime or sensor entity, either entity with an offset, or a limited template, on
// its own or in a list mixing them (issue #181)
suite("Time trigger at schema", () => {
  const schemaUri = "http://schemas.home-assistant.io/integration-automation";
  const schemaPath = resolve(
    __dirname,
    "../../../src/language-service/src/schemas/json/integration-automation.json",
  );
  const service = getLanguageService({
    schemaRequestService: async () => readFileSync(schemaPath, "utf8"),
    workspaceContext: { resolveRelativePath: (relativePath) => relativePath },
  });
  service.configure({
    validate: true,
    schemas: [{ uri: schemaUri, fileMatch: ["*.yaml"] }],
  });

  let version = 0;
  async function diagnostics(at: string) {
    const text = [
      "- alias: Example",
      "  triggers:",
      "    - trigger: time",
      `      at: ${at}`,
      "  actions: []",
      "",
    ].join("\n");
    const document = TextDocument.create(
      `file:///time-trigger-${++version}.yaml`,
      "yaml",
      1,
      text,
    );
    return (await service.doValidation(document, false)).map(diagnosticText);
  }

  const valid: [string, string][] = [
    ["HH:MM:SS", "\"13:30:00\""],
    ["HH:MM", "\"13:30\""],
    ["a one-digit hour", "\"7:30\""],
    ["a one-digit hour with seconds", "\"7:30:15\""],
    ["an input_datetime entity", "input_datetime.wake_up"],
    ["a sensor entity", "sensor.phone_next_alarm"],
    [
      "an input_datetime entity with an offset",
      "\n        entity_id: input_datetime.example\n        offset: \"+30:00:00\"",
    ],
    [
      "a sensor entity with an offset",
      "\n        entity_id: sensor.phone_next_alarm\n        offset: -00:10:00",
    ],
    ["a template", "\"{{ states('input_datetime.wake_up') }}\""],
    [
      "a list mixing the forms",
      [
        "",
        "        - \"07:00\"",
        "        - input_datetime.wake_up",
        "        - entity_id: input_datetime.example",
        "          offset: \"+00:30:00\"",
        "        - entity_id: sensor.phone_next_alarm",
      ].join("\n"),
    ],
  ];
  for (const [name, at] of valid) {
    test(`accepts ${name}`, async () => {
      assert.deepEqual(await diagnostics(at), []);
    });
  }

  const invalid: [string, string][] = [
    ["an entity from another domain", "light.kitchen"],
    [
      "an entity from another domain with an offset",
      "\n        entity_id: light.kitchen\n        offset: \"00:10:00\"",
    ],
    ["two entities in one string", "\"input_datetime.a, sensor.b\""],
    ["an invalid time", "\"25:00\""],
    ["a three-digit hour", "\"007:30\""],
  ];
  for (const [name, at] of invalid) {
    test(`rejects ${name}`, async () => {
      assert.notDeepEqual(await diagnostics(at), []);
    });
  }
});
