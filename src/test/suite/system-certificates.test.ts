import { strict as assert } from "node:assert";
import { trustSystemCertificates } from "../../language-service/src/home-assistant/systemCertificates";

// The language server trusts the operating system's CAs, so a Home Assistant with a certificate
// from an enterprise or home CA connects without NODE_USE_SYSTEM_CA

suite("System certificates", () => {
  // A store with the given default and system CAs, which records what's set as the default
  function store(defaults: string[], system: string[] | Error) {
    const result = {
      set: undefined as string[] | undefined,
      getCACertificates: (type?: string): string[] => {
        if (type === "system") {
          if (system instanceof Error) {
            throw system;
          }
          return system;
        }
        return defaults;
      },
      setDefaultCACertificates: (certs: readonly string[]): void => {
        result.set = [...certs];
      },
    };
    return result;
  }

  test("adds the system's CAs that aren't trusted yet", () => {
    const certs = store(
      ["bundled-a", "bundled-b"],
      ["bundled-a", "enterprise-root", "enterprise-root"],
    );
    assert.equal(trustSystemCertificates(certs), 1);
    assert.deepEqual(certs.set, ["bundled-a", "bundled-b", "enterprise-root"]);
  });

  test("changes nothing when the system's CAs are already trusted", () => {
    // As with NODE_USE_SYSTEM_CA=1 or --use-system-ca
    const certs = store(["bundled-a", "enterprise-root"], ["enterprise-root"]);
    assert.equal(trustSystemCertificates(certs), 0);
    assert.equal(certs.set, undefined);
  });

  test("does nothing on a Node without the functions, or when the store can't be read", () => {
    assert.equal(trustSystemCertificates({}), 0);
    const certs = store(["bundled-a"], new Error("store unavailable"));
    assert.equal(trustSystemCertificates(certs), 0);
    assert.equal(certs.set, undefined);
  });
});
