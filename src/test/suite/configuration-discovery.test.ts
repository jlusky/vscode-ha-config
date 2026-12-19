import { strict as assert } from "node:assert";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { HomeAssistantConfiguration } from "../../language-service/src/haConfig/haConfig";
import { FolderScanOptions } from "../../language-service/src/fileAccessor";
import { VsCodeFileAccessor } from "../../server/fileAccessor";

// The server's file accessor gives absolute paths. Discovery compared them with relative names, so
// it never found the configuration in the workspace folder and searched every folder instead, for
// minutes on a network drive.
suite("Discovery of the configuration", () => {
  let workspace: string;

  setup(async () => {
    workspace = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "ha-discovery-")));
  });
  teardown(() => fs.rm(workspace, { recursive: true, force: true }));

  const write = async (files: Record<string, string>): Promise<void> => {
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(workspace, name);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, text);
    }
  };

  /** Discovers the files, and gives the path each has in the configuration and the scans made */
  const discover = async () => {
    const scans: { folder: string; options?: FolderScanOptions }[] = [];
    class RecordingFileAccessor extends VsCodeFileAccessor {
      public override getFilesInFolder(folder: string, options?: FolderScanOptions): Promise<string[]> {
        scans.push({ folder, options });
        return super.getFilesInFolder(folder, options);
      }
    }
    const documents = { get: (): undefined => undefined };
    const configuration = new HomeAssistantConfiguration(
      new RecordingFileAccessor(pathToFileURL(workspace).href, documents as any),
    );
    await configuration.discoverFiles();
    const paths = configuration.getAllFiles().map((file) => file.path.replace(/\\/g, "/"));
    return { paths: [...new Set(paths)].sort(), scans };
  };

  test("reads only the workspace folder itself when the configuration is there", async () => {
    await write({
      "configuration.yaml": "sensor: !include sensors.yaml\n",
      "sensors.yaml": "[]\n",
      "custom_components/big/configuration.yaml": "a: 1\n",
    });
    const { paths, scans } = await discover();
    assert.deepEqual(paths, ["configuration.yaml", "configuration.yaml/sensor"]);
    assert.deepEqual(scans, [{ folder: "", options: { topLevelOnly: true } }]);
  });

  test("a copy in a folder that sorts first doesn't replace the configuration", async () => {
    await write({
      "backup/configuration.yaml": "a: 1\n",
      "configuration.yaml": "homeassistant:\n",
    });
    assert.deepEqual((await discover()).paths, ["configuration.yaml"]);
  });

  test("still reads folders that the configuration includes, whatever their name", async () => {
    await write({
      "configuration.yaml": "homeassistant:\n  packages: !include_dir_named www\n",
      "www/deep/garage.yaml": "a: 1\n",
    });
    assert.deepEqual((await discover()).paths, [
      "configuration.yaml",
      "configuration.yaml/homeassistant/packages",
    ]);
  });

  test("finds a configuration in a subfolder, but not one of a custom component", async () => {
    await write({
      "config/configuration.yaml": "script: !include scripts.yaml\n",
      "config/scripts.yaml": "{}\n",
      "a/custom_components/x/configuration.yaml": "a: 1\n",
      "a/node_modules/x/automations.yaml": "[]\n",
    });
    assert.deepEqual((await discover()).paths, ["configuration.yaml", "configuration.yaml/script"]);
  });

  test("finds nothing in a workspace without a configuration", async () => {
    await write({ "notes/todo.yaml": "a: 1\n" });
    assert.deepEqual((await discover()).paths, []);
  });
});
