import { strict as assert } from "node:assert";
import * as http from "node:http";
import { AddressInfo } from "node:net";
import { MarkupContent } from "vscode-languageserver-protocol";
import { TextDocument } from "vscode-languageserver-textdocument";
import { getLanguageService } from "yaml-language-server/out/src/languageservice/yamlLanguageService";
import { HomeAssistantConfiguration } from "../../language-service/src/haConfig/haConfig";
import { HomeAssistantLanguageService } from "../../language-service/src/haLanguageService";
import { HaConnection } from "../../language-service/src/home-assistant/haConnection";
import { SchemaServiceForIncludes } from "../../language-service/src/schemas/schemaService";
import { runtimeNamesInTemplate } from "../../language-service/src/utils/templateNames";

// Hovering a template renders it with Home Assistant's API, without the variables it has when it
// runs. Home Assistant logs an error for a template that needs them, so those aren't sent.
suite("Template hover", () => {
  const blueprint = `variables:
  zone_entity: !input zone_entity
  zone_state: "{{ states[zone_entity].name }}"
conditions:
  - condition: template
    value_template: "{{ state_attr('sun.sun', 'x') | nofilter }}"
icon: "{{ 'mdi:lightbulb' if this.state == 'on' else 'mdi:lightbulb-off' }}"
`;

  let errors: unknown[][];
  let logs: unknown[][];
  let requests: number;
  const originalConsole = globalThis.console;

  setup(() => {
    errors = [];
    logs = [];
    requests = 0;
    // All of console: VS Code's extension host ignores changes to its methods
    globalThis.console = {
      ...originalConsole,
      error: (...args: unknown[]) => void errors.push(args),
      log: (...args: unknown[]) => void logs.push(args),
    };
  });

  teardown(() => {
    globalThis.console = originalConsole;
  });

  // Runs against a server that answers every request with a status and a message: as JSON, or
  // as text when it's a Buffer
  async function withConnection<T>(
    status: number,
    message: string | Buffer,
    run: (connection: HaConnection, configuration: any) => Promise<T>,
  ): Promise<T> {
    const server = http.createServer((_request, response) => {
      requests++;
      const isText = typeof message !== "string";
      response.writeHead(status, { "Content-Type": isText ? "text/plain" : "application/json" });
      response.end(isText ? message : JSON.stringify({ message }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const configuration = {
      isConfigured: true,
      autoRenderTemplates: true,
      token: "token",
      url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    };
    try {
      return await run(new HaConnection(configuration as any), configuration);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }

  async function hover(line: number, message: string | Buffer, status = 400, yaml = blueprint): Promise<string> {
    return withConnection(status, message, async (connection, configuration) => {
      // Only the template API is needed: the registries aren't
      (connection as any).getHassEntities = async (): Promise<any> => undefined;
      (connection as any).getHassServices = async (): Promise<any> => undefined;
      const languageService = new HomeAssistantLanguageService(
        getLanguageService({
          schemaRequestService: async () => "{}",
          workspaceContext: { resolveRelativePath: (relativePath: string) => relativePath } as any,
          telemetry: undefined,
        }),
        new HomeAssistantConfiguration({ getFileContents: () => "" } as any),
        connection,
        [],
        await SchemaServiceForIncludes.create(),
        () => { /* not needed in this test */ },
        () => { /* not needed in this test */ },
        configuration,
      );
      const document = TextDocument.create("file:///config/template-hover.yaml", "yaml", 1, yaml);
      const character = yaml.split("\n")[line].indexOf("{{") + 4;
      const result = await languageService.onHover(document, { line, character });
      assert.ok(result);
      return (result.contents as MarkupContent).value;
    });
  }

  test("a template with the automation's variables says it can't be previewed, without asking Home Assistant", async () => {
    const text = await hover(2, "not used");
    assert.match(text, /can't be previewed here\. It uses zone_entity, which only has a value when it runs/);
    assert.equal(requests, 0);
    assert.deepEqual(errors, []);
  });

  test("a template entity's this isn't sent to Home Assistant", async () => {
    const text = await hover(6, "not used");
    assert.match(text, /can't be previewed here\. It uses this, which only has a value when it runs/);
    assert.equal(requests, 0);
  });

  test("a template that only uses states is rendered by Home Assistant", async () => {
    const text = await hover(5, Buffer.from("above_horizon"), 200);
    assert.match(text, /above_horizon/);
    assert.equal(requests, 1);
  });

  test("a mistake in a template shows Home Assistant's error, without a notification", async () => {
    const text = await hover(5, "Error rendering template: TemplateAssertionError: No filter named 'nofilter'.");
    assert.match(text, /❌ TemplateAssertionError: No filter named 'nofilter'/);
    assert.ok(!text.includes("can't be previewed"), text);
    assert.deepEqual(errors, []);
    assert.ok(logs.some(([first]) => String(first).includes("HTTP 400")));
  });

  // Home Assistant answers a wrong token with text: it isn't what the template renders to
  test("an answer with an error status that isn't JSON shows as an error", async () => {
    const text = await hover(5, Buffer.from("401: Unauthorized"), 401);
    assert.match(text, /❌ HTTP 401: Unauthorized/);
    assert.deepEqual(errors, []);
  });

  test("other failed calls are reported once, with the answer", async () => {
    await withConnection(500, "Nope", (connection) => connection.callApi("get", "error_log"));
    assert.equal(errors.length, 1);
    assert.equal(errors[0].length, 1);
    assert.match(String(errors[0][0]), /Error calling API error_log: .*HTTP 500.*: Nope$/);
  });

  test("finds the names that only have a value at run time", () => {
    const text = `fields:
  brightness:
    selector:
sequence:
  - variables:
      room: kitchen
  - action: weather.get_forecasts
    response_variable: forecast
`;
    const cases: [string, string[]][] = [
      ["{{ states[room].name }}", ["room"]],
      ["{{ brightness + 1 }} {{ forecast['weather.home'] }}", ["brightness", "forecast"]],
      ["{% if trigger.to_state.state == 'on' %}on{% endif %}", ["trigger"]],
      ["{{ repeat.index }}", ["repeat"]],
      // Text, attributes, arguments, comments and the template's own variables don't count
      ["{{ states('room') }} room", []],
      ["{{ state_attr('a.b', 'c').room }}", []],
      ["{{ func(room=1) }}", []],
      ["{# room #}{{ 1 }}", []],
      ["{% set room = 'x' %}{{ room }}", []],
      ["{% for room in ['x'] %}{{ room }}{% endfor %}", []],
      ["{{ func(room == 1) }}", ["room"]],
      ["{{ unknown_name }}", []],
      // Filters and tests don't count, names they're applied to do
      ["{{ unknown_name | room }}", []],
      ["{{ unknown_name is not room }}", []],
      ["{{ room | default(brightness) }}", ["room", "brightness"]],
      // The template's own names count where they aren't defined yet, or not any more
      ["{% set trigger = trigger.id %}{{ trigger }}", ["trigger"]],
      ["{% set trigger = 'local' %}{{ trigger }}", []],
      ["{% for room in room %}{{ room }}{% endfor %}", ["room"]],
      ["{% for room in [1] if room %}{{ room }}{% endfor %}", []],
      ["{% for x in (room if x else []) %}{{ x }}{% endfor %}", ["room"]],
      ["{% for room in [1] %}{{ room }}{% endfor %}{{ room }}", ["room"]],
      ["{% set room %}{{ room }}{% endset %}", ["room"]],
      ["{%- set room -%}x{%- endset -%}{{ room }}", []],
      ["{% set ns = namespace(room=1) %}{% set ns.room = trigger.id %}{{ ns.room }}", ["trigger"]],
      ["{% macro m(room, x=trigger) %}{{ room }}{% endmacro %}{{ m(1) }}", ["trigger"]],
      ["{% from 'tools.jinja' import room %}{{ room() }}", []],
      // A name set in an if counts after it, unless every branch sets it
      ["{% if 1 %}{% set trigger = 1 %}{% endif %}{{ trigger.id }}", ["trigger"]],
      ["{% if 1 %}{% set trigger = 1 %}{{ trigger }}{% endif %}", []],
      ["{% if 1 %}{% set trigger = 1 %}{% else %}{{ trigger.id }}{% endif %}", ["trigger"]],
      ["{% if 1 %}{% set trigger = 1 %}{% elif trigger.id %}x{% endif %}", ["trigger"]],
      ["{% if 1 %}{% set room = 1 %}{% else %}{% set room = 2 %}{% endif %}{{ room }}", []],
      ["{% if 1 %}{% set room = 1 %}{% elif 2 %}{% set room = 2 %}{% endif %}{{ room }}", ["room"]],
      ["{% if 1 %}{% set room = 1 %}{% elif 2 %}{% else %}{% set room = 2 %}{% endif %}{{ room }}", ["room"]],
      ["{% set room = 1 %}{% if 1 %}{% set room = 2 %}{% endif %}{{ room }}", []],
      ["{% for room in [] %}{% else %}{{ room }}{% endfor %}", ["room"]],
      ["{% for x in [1] %}{% if x %}{% set room = 1 %}{% else %}{% set room = 2 %}{% endif %}{{ room }}{% endfor %}", []],
      // Text that looks like a template isn't one
      ["{{ '{{ trigger }}' }}", []],
      ["{{ \"{{ trigger }}\" ~ '%} trigger' }}", []],
      ["{{ '}}' ~ trigger.id }}", ["trigger"]],
      ["{% set x = '%}' ~ trigger.id %}{{ x }}", ["trigger"]],
      ["{{ '{#' }}{{ trigger.id }}{{ '#}' }}", ["trigger"]],
      ["{% raw %}{{ trigger }}{% endraw %}", []],
      ["{%- raw -%}{{ trigger }}{%- endraw -%}{{ room }}", ["room"]],
    ];
    for (const [template, expected] of cases) {
      assert.deepEqual(runtimeNamesInTemplate(template, text), expected, template);
    }
    assert.deepEqual(runtimeNamesInTemplate("{{ trigger.id }}", "a: [unclosed"), ["trigger"]);
  });

  test("a name that only another automation defines doesn't stop the preview", async () => {
    const yaml = `- alias: One
  variables:
    area_id: kitchen
  actions:
    - action: light.turn_on
      data:
        area_id: "{{ area_id }}"
- alias: Two
  actions:
    - action: light.turn_on
      data:
        area_id: "{{ area_id('light.x') }}"
`;
    assert.match(await hover(11, Buffer.from("kitchen"), 200, yaml), /kitchen/);
    assert.equal(requests, 1);
    assert.match(await hover(6, "not used", 400, yaml), /can't be previewed here\. It uses area_id/);
    assert.equal(requests, 1);
  });

  test("a line with templates of two automations counts the names of both", async () => {
    const yaml =
      "[{variables: {area_id: x}, actions: [{x: '{{ area_id }}'}]}, {actions: [{x: '{{ area_id(1) }}'}]}]\n";
    assert.match(await hover(0, "not used", 400, yaml), /can't be previewed here\. It uses area_id/);
    assert.equal(requests, 0);
  });

  test("a comment after a template doesn't make it count other automations' names", async () => {
    const yaml = `- variables: {area_id: x}
  actions: []
- actions:
    - x: "{{ area_id('light.x') }}" # comment
- actions: []
`;
    await hover(3, Buffer.from("kitchen"), 200, yaml);
    assert.equal(requests, 1);
  });

  // Each template is found by its text. All use area_id, a function of Home Assistant, and are
  // named after whether a variable area_id hides it
  function checkNames(yaml: string): void {
    const templates = [...yaml.matchAll(/\{\{ area_id\('(own|other)\d*'\) \}\}/g)];
    assert.ok(templates.length > 0);
    for (const { 0: template, 1: kind, index } of templates) {
      const expected = kind === "own" ? ["area_id"] : [];
      assert.deepEqual(runtimeNamesInTemplate(template, yaml, index + 4), expected, `${template} in\n${yaml}`);
    }
  }

  const automations = `- id: "1"
  trigger_variables:
    area_id: x
  triggers:
    - trigger: template
      value_template: "{{ area_id('own1') }}"
  actions:
    - action: a.b
      data:
        x: "{{ area_id('own2') }}"
- id: "2"
  action:
    - service: a.b
      data:
        x: >
          {{ area_id('other1') }}
- use_blueprint:
    path: x.yaml
    input:
      x: "{{ area_id('other2') }}"
`;
  const scripts = `one:
  fields:
    area_id:
      selector:
  sequence:
    - action: a.b
      data:
        x: "{{ area_id('own1') }}"
two:
  sequence:
    - action: a.b
      data:
        x: "{{ area_id('other1') }}"
three:
  sequence:
    - repeat:
        count: 2
        sequence:
          - action: a.b
            response_variable: area_id
    - action: a.b
      data:
        x: "{{ area_id('own2') }}"
`;
  const templateBlocks = `- triggers: []
  variables:
    area_id: x
  sensor:
    - name: A
      state: "{{ area_id('own1') }}"
- binary_sensor:
    - name: B
      state: "{{ area_id('other1') }}"
`;
  const indent = (yaml: string, spaces: number) => yaml.replace(/^(?=.)/gm, " ".repeat(spaces));
  const integrations =
    `automation:\n${indent(automations, 2)}script:\n${indent(scripts, 2)}` +
    `template:\n${indent(templateBlocks, 2)}automation label:\n${indent(automations, 2)}`;

  test("names count in their own automation, script or template block", () => {
    checkNames(automations);
    checkNames(automations.replace(/\n/g, "\r\n"));
    checkNames(scripts);
    checkNames(templateBlocks);
    // configuration.yaml or a package, and named packages in a file or in configuration.yaml
    checkNames(integrations);
    checkNames(`kitchen:\n${indent(integrations, 2)}`);
    checkNames(`homeassistant:\n  packages:\n    kitchen:\n${indent(integrations, 6)}`);
    // Not a list
    checkNames(`script:
  one:
    fields:
      area_id:
automation:
  actions:
    - variables:
        x: "{{ area_id('other1') }}"
`);
  });

  test("names count in the whole of a file with one automation, script or blueprint", () => {
    const actions = `variables:
  area_id: x
actions:
  sequence:
    - action: a.b
      data:
        x: "{{ area_id('own1') }}"
`;
    checkNames(actions);
    checkNames(`blueprint:\n  name: x\n  domain: automation\n${actions}`);
    checkNames(actions.replace("variables", "fields").replace("actions", "sequence"));
  });

  test("names of the whole document count where the block isn't sure", () => {
    // A list of actions, which is included in an automation
    checkNames(`- variables:
    area_id: x
- action: a.b
  data:
    x: "{{ area_id('own1') }}"
`);
    // Something else in configuration.yaml
    checkNames(`script:
  one:
    fields:
      area_id:
sensor:
  - platform: template
    value_template: "{{ area_id('own1') }}"
`);
    // A syntax error
    checkNames(`${automations.replace("other1", "own3").replace("other2", "own4")}- x: [unclosed\n`);
    assert.deepEqual(runtimeNamesInTemplate("{{ area_id }}", automations), ["area_id"]);
    assert.deepEqual(runtimeNamesInTemplate("{{ area_id }}", "", 0), []);
  });

  test("names that reach a block from elsewhere count", () => {
    // Variables with an anchor, and a template that's used in another automation too
    checkNames(`- variables: &shared
    area_id: x
  actions: []
- variables: *shared
  actions:
    - x: "{{ area_id('own1') }}"
- variables:
    <<: *shared
  actions:
    - x: "{{ area_id('own2') }}"
- actions:
    - &step
      x: "{{ area_id('own3') }}"
    - x: "{{ area_id('other1') }}"
`);
    checkNames(`- variables: &loop
    <<: *loop
    area_id: x
  actions:
    - x: "{{ area_id('own1') }}"
`);
    // Variables that another script gives a script
    checkNames(`one:
  sequence:
    - action: script.turn_on
      target:
        entity_id: script.two
      data:
        variables:
          area_id: x
two:
  sequence:
    - x: "{{ area_id('own1') }}"
three:
  sequence:
    - x: "{{ area_id('other1') }}"
`);
  });

  test("variables count for the scripts a call can target", () => {
    const call = (kind: string, step: string) => checkNames(`x-names:
  - &turn_on script.turn_on
  - &recipient script.two
  - &target
    entity_id: script.two
one:
  sequence:
    - ${step}
      data:
        variables:
          area_id: script.two
two:
  sequence:
    - x: "{{ area_id('${kind}1') }}"
`);
    call("own", "action: script.turn_on\n      target:\n        entity_id: script.two");
    call("own", "service: script.toggle\n      entity_id: script.three, script.two");
    call("own", "action: script.turn_on\n      target:\n        entity_id: [script.three, script.two]");
    // Aliases
    call("own", "action: *turn_on\n      target:\n        entity_id: *recipient");
    call("own", "action: script.turn_on\n      target: *target");
    call("own", "action: script.turn_on\n      target:\n        <<: *target");
    // Not known before it runs
    call("own", "action: script.turn_on\n      target:\n        entity_id: \"{{ 'script.' ~ 'two' }}\"");
    call("own", "action: \"script.{{ 'turn_on' }}\"\n      target:\n        entity_id: script.two");
    call("own", "action: script.turn_on\n      target: !input scripts");
    call("own", "action: script.turn_on\n      target:\n        label_id: x");
    // Another script, also if a variable's value is this one
    call("other", "action: script.turn_on\n      target:\n        entity_id: script.three");
    call("other", "action: light.turn_on\n      target:\n        entity_id: script.two");
  });
});
