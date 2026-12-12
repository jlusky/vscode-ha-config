import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TextDocument } from "vscode-languageserver-textdocument";
import { getLanguageService } from "yaml-language-server";
import { diagnosticText } from "./diagnosticHelpers";

// Home Assistant's set_conversation_response action takes a template or null (issue #180)
suite("set_conversation_response action schema", () => {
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
  async function diagnostics(actions: string) {
    const text = [
      "- alias: Example",
      "  triggers:",
      "    - trigger: conversation",
      "      command: what day is it",
      "  actions:",
      actions,
      "",
    ].join("\n");
    const document = TextDocument.create(
      `file:///conversation-response-${++version}.yaml`,
      "yaml",
      1,
      text,
    );
    return (await service.doValidation(document, false)).map(diagnosticText);
  }

  test("accepts a template", async () => {
    assert.deepEqual(
      await diagnostics(
        "    - set_conversation_response: \"It's {{ now().strftime('%A') }}\"",
      ),
      [],
    );
  });

  test("accepts null, with the common action options", async () => {
    assert.deepEqual(
      await diagnostics(
        [
          "    - alias: No response",
          "      enabled: true",
          "      continue_on_error: true",
          "      set_conversation_response: null",
        ].join("\n"),
      ),
      [],
    );
  });

  test("accepts it inside choose", async () => {
    assert.deepEqual(
      await diagnostics(
        [
          "    - choose:",
          "        - conditions: []",
          "          sequence:",
          "            - set_conversation_response: Done",
        ].join("\n"),
      ),
      [],
    );
  });

  test("still rejects an unknown option", async () => {
    assert.notDeepEqual(
      await diagnostics(
        [
          "    - set_conversation_response: Done",
          "      response_variable: result",
        ].join("\n"),
      ),
      [],
    );
  });
});
