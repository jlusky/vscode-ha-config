import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TextDocument } from "vscode-languageserver-textdocument";
import { getLanguageService } from "yaml-language-server";
import { diagnosticText } from "./diagnosticHelpers";

// Home Assistant accepts `attributes` on every template entity, as a mapping of attribute
// names to templates or as one template that returns all the attributes (issue #168)
suite("Template entity attributes schema", () => {
  const schemaUri = "http://schemas.home-assistant.io/integration-template";
  const schemaPath = resolve(
    __dirname,
    "../../../src/language-service/src/schemas/json/integration-template.json",
  );
  const service = getLanguageService({
    schemaRequestService: async () => readFileSync(schemaPath, "utf8"),
    workspaceContext: { resolveRelativePath: (relativePath) => relativePath },
  });
  service.configure({
    validate: true,
    schemas: [{ uri: schemaUri, fileMatch: ["*.yaml"] }],
  });

  const domains = [
    "alarm_control_panel",
    "binary_sensor",
    "button",
    "cover",
    "event",
    "fan",
    "image",
    "light",
    "lock",
    "number",
    "select",
    "sensor",
    "switch",
    "update",
    "vacuum",
    "weather",
  ];
  let version = 0;

  // The diagnostics on the attributes line and below; a domain's required options are
  // reported on the item above, so they don't count here
  async function attributeDiagnostics(domain: string, attributes: string) {
    const text = `- ${domain}:\n    - name: Example\n      attributes: ${attributes}\n`;
    const document = TextDocument.create(
      `file:///template-attributes-${++version}.yaml`,
      "yaml",
      1,
      text,
    );
    const diagnostics = await service.doValidation(document, false);
    return diagnostics
      .filter((diagnostic) => diagnostic.range.start.line >= 2)
      .map(diagnosticText);
  }

  for (const domain of domains) {
    test(`${domain} accepts a mapping of attribute templates`, async () => {
      assert.deepEqual(
        await attributeDiagnostics(
          domain,
          "\n        summary: \"{{ 'ready' }}\"",
        ),
        [],
      );
    });

    test(`${domain} accepts one template that returns the attributes`, async () => {
      assert.deepEqual(
        await attributeDiagnostics(
          domain,
          ">-\n        {% set label = \"ready\" %}\n        {{ {\"summary\": label} }}",
        ),
        [],
      );
    });
  }

  test("rejects a number for attributes", async () => {
    assert.notDeepEqual(await attributeDiagnostics("sensor", "42"), []);
  });
});
