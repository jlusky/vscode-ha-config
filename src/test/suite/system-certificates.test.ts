import { strict as assert } from "node:assert";
import { SystemCertificateTrust } from "../../language-service/src/home-assistant/systemCertificates";
import { HaConnection } from "../../language-service/src/home-assistant/haConnection";

// With the useSystemCertificates setting, the language server trusts the operating system's
// CAs, so a Home Assistant with a certificate from an enterprise or home CA connects without
// NODE_USE_SYSTEM_CA

suite("System certificates", () => {
  // A store with the given default and system CAs, whose default list can be set
  function store(defaults: string[], system: string[] | Error) {
    const result = {
      defaults,
      sets: 0,
      systemReads: 0,
      getCACertificates: (type?: string): string[] => {
        if (type === "system") {
          result.systemReads++;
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
    trust.apply(true);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b", "enterprise-root"]);
    // The same setting again changes nothing
    trust.apply(true);
    assert.equal(certs.sets, 1);

    trust.apply(false);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b"]);
    trust.apply(true);
    assert.deepEqual(certs.defaults, ["bundled-a", "bundled-b", "enterprise-root"]);
  });

  test("leaves the CAs alone when off from the start", () => {
    const certs = store(["bundled-a"], ["enterprise-root"]);
    new SystemCertificateTrust(certs).apply(false);
    assert.equal(certs.sets, 0);
  });

  test("changes nothing when the system's CAs are already trusted", () => {
    // As with NODE_USE_SYSTEM_CA=1 or --use-system-ca
    const certs = store(["bundled-a", "enterprise-root"], ["enterprise-root"]);
    new SystemCertificateTrust(certs).apply(true);
    assert.equal(certs.sets, 0);
  });

  test("does nothing on a Node without the functions", () => {
    assert.doesNotThrow(() => new SystemCertificateTrust({}).apply(true));
  });

  test("doesn't read a store again after it couldn't be read", () => {
    const certs = store(["bundled-a"], new Error("store unavailable"));
    const trust = new SystemCertificateTrust(certs);
    trust.apply(true);
    trust.apply(false);
    trust.apply(true);
    assert.equal(certs.systemReads, 1);
    assert.equal(certs.sets, 0);
  });

  suite("Home Assistant connection", () => {
    // A connection whose connecting is only counted, with the certificate settings it applies
    function connection(settings: { useSystemCertificates: boolean; ignoreCertificates: boolean }) {
      const configuration = {
        isConfigured: true,
        token: "token",
        url: "https://homeassistant.local:8123",
        devMockConnection: false,
        ...settings,
      };
      const applied: boolean[] = [];
      const haConnection = new HaConnection(configuration as any, {
        apply: (enabled: boolean) => applied.push(enabled),
      });
      let connects = 0;
      haConnection.tryConnect = async (): Promise<void> => {
        connects++;
      };
      // As after a successful connection with these settings
      (haConnection as any).lastSuccessfulConfig = {
        token: configuration.token,
        url: configuration.url,
        ignoreCertificates: configuration.ignoreCertificates,
        useSystemCertificates: configuration.useSystemCertificates,
        devMockConnection: false,
      };
      const agent = () => (haConnection as any).getHttpsAgent();
      return { configuration, haConnection, applied, agent, connects: () => connects };
    }

    test("reconnects when useSystemCertificates changes, with a new agent for REST calls", async () => {
      const c = connection({ useSystemCertificates: true, ignoreCertificates: false });
      const firstAgent = c.agent();
      assert.deepEqual(c.applied, [true]);
      assert.equal(firstAgent.options.rejectUnauthorized, true);

      await c.haConnection.notifyConfigUpdate();
      assert.equal(c.connects(), 0);
      assert.equal(c.agent(), firstAgent);

      c.configuration.useSystemCertificates = false;
      await c.haConnection.notifyConfigUpdate();
      assert.equal(c.connects(), 1);
      // The old agent's sockets and TLS sessions aren't reused, and the new one applies the
      // setting before it's made
      assert.notEqual(c.agent(), firstAgent);
      assert.deepEqual(c.applied, [true, false]);
    });

    test("checks REST certificates as ignoreCertificates says", () => {
      const c = connection({ useSystemCertificates: true, ignoreCertificates: true });
      assert.equal(c.agent().options.rejectUnauthorized, false);
    });
  });
});
