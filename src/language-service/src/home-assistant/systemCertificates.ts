import * as tls from "tls";

/** The parts of node:tls used here, which Node only has from 22.19 and 24.5 */
export type TlsCertificateStore = Partial<
  Pick<typeof tls, "getCACertificates" | "setDefaultCACertificates">
>;

/**
 * Adds the operating system's trusted CAs (the Windows certificate store, the macOS keychain or
 * the Linux system bundle) to the CAs every TLS connection of this process trusts. Node only
 * trusts its own bundled CAs unless it's started with --use-system-ca or NODE_USE_SYSTEM_CA=1,
 * so a Home Assistant with a certificate from an enterprise or home CA, trusted by the system,
 * fails with SELF_SIGNED_CERT_IN_CHAIN.
 *
 * Returns how many CAs were added: 0 when the system's are already trusted, or when this Node
 * can't read them (older than 22.19, or the store can't be read).
 */
export function trustSystemCertificates(store: TlsCertificateStore = tls): number {
  if (
    typeof store.getCACertificates !== "function" ||
    typeof store.setDefaultCACertificates !== "function"
  ) {
    return 0;
  }
  try {
    const trusted = store.getCACertificates("default");
    const known = new Set(trusted);
    // The system store can list a CA more than once (in several of its stores)
    const added = [...new Set(store.getCACertificates("system"))].filter(
      (cert) => !known.has(cert),
    );
    if (added.length > 0) {
      store.setDefaultCACertificates([...trusted, ...added]);
    }
    return added.length;
  } catch (error) {
    console.log("Could not add the system's trusted certificates:", error);
    return 0;
  }
}
