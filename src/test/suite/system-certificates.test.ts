import { strict as assert } from "node:assert";
import { SystemCertificateTrust } from "../../language-service/src/home-assistant/systemCertificates";

// With the useSystemCertificates setting, the language server trusts the operating system's
// CAs, so a Home Assistant with a certificate from an enterprise or home CA connects without
// NODE_USE_SYSTEM_CA

suite("System certificates", () => {
  // A store with the given default and system CAs, whose default list can be set
  function store(defaults: string[], system: string[] | Error) {
    const result = {
      defaults,
      sets: 0,
      getCACertificates: (type?: string): string[] => {
        if (type === "system") {
          if (system instanceof Error) {
            throw system;
          }
          return system;
        }
        return result.defaults;
      },
      setDefaultCACertificates: (certs: readonly string[]): void => {
        result.defaults = [...certs];
        result.sets++;
      },
    };
    return result;
  }

  test("adds the system's CAs that aren't trusted yet, and takes them away again", () => {
    const certs = store(
      ["bundled-a", "bundled-b"],
      ["bundled-a", "enterprise-root", "enterprise-root"],
    );
    const trust = new SystemCertificateTrust(certs);
    assert.equal(trust.apply(true), true);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b", "enterprise-root"]);
    // The same setting again changes nothing
    assert.equal(trust.apply(true), false);
    assert.equal(certs.sets, 1);

    assert.equal(trust.apply(false), true);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b"]);
    assert.equal(trust.apply(true), true);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b", "enterprise-root"]);
  });

  test("leaves the CAs alone when off from the start", () => {
    const certs = store(["bundled-a"], ["enterprise-root"]);
    assert.equal(new SystemCertificateTrust(certs).apply(false), false);
    assert.equal(certs.sets, 0);
  });

  test("changes nothing when the system's CAs are already trusted", () => {
    // As with NODE_USE_SYSTEM_CA=1 or --use-system-ca
    const certs = store(["bundled-a", "enterprise-root"], ["enterprise-root"]);
    assert.equal(new SystemCertificateTrust(certs).apply(true), false);
    assert.equal(certs.sets, 0);
  });

  test("does nothing on a Node without the functions, or when the store can't be read", () => {
    assert.equal(new SystemCertificateTrust({}).apply(true), false);
    const certs = store(["bundled-a"], new Error("store unavailable"));
    assert.equal(new SystemCertificateTrust(certs).apply(true), false);
    assert.equal(certs.sets, 0);
  });
});
