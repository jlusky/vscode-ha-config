import * as tls from "tls";

/** The parts of node:tls used here, which Node only has from 22.19 and 24.5 */
export type TlsCertificateStore = Partial<
  Pick<typeof tls, "getCACertificates" | "setDefaultCACertificates">
>;

/**
 * Whether every TLS connection of this process also trusts the operating system's CAs (the
 * Windows certificate store, the macOS keychain or the Linux system bundle). Node only trusts
 * its own bundled CAs unless it's started with --use-system-ca or NODE_USE_SYSTEM_CA=1, so a
 * Home Assistant with a certificate from an enterprise or home CA, trusted by the system,
 * fails with SELF_SIGNED_CERT_IN_CHAIN.
 *
 * Turning it off goes back to the CAs Node started with, so it can't take away system CAs
 * that --use-system-ca or NODE_USE_SYSTEM_CA=1 added.
 */
export class SystemCertificateTrust {
  // The CAs Node trusted before this changed anything, read the first time it's needed
  private initial: string[] | undefined;
  private trusted = false;
  // Set when the store couldn't be read, so it isn't tried (and logged) again on every change
  private unavailable = false;

  constructor(private store: TlsCertificateStore = tls) {}

  /**
   * Trusts the system's CAs or stops trusting them. Nothing changes when they already are as
   * asked, when Node can't read the system's CAs (older than 22.19 or 24.5) or when the store
   * couldn't be read before.
   */
  public apply(enabled: boolean): void {
    const store = this.store;
    if (
      enabled === this.trusted ||
      this.unavailable ||
      typeof store.getCACertificates !== "function" ||
      typeof store.setDefaultCACertificates !== "function"
    ) {
      return;
    }
    try {
      this.initial ??= store.getCACertificates("default");
      if (!enabled) {
        store.setDefaultCACertificates(this.initial);
        this.trusted = false;
        return;
      }
      const known = new Set(this.initial);
      // The system store can list a CA more than once (in several of its stores)
      const added = [...new Set(store.getCACertificates("system"))].filter(
        (cert) => !known.has(cert),
      );
      if (added.length > 0) {
        store.setDefaultCACertificates([...this.initial, ...added]);
        console.log(`Trusting ${added.length} more CAs from the system's certificate store`);
      }
      this.trusted = true;
    } catch (error) {
      this.unavailable = true;
      console.log("Could not change the trusted certificates, using Node's own:", error);
    }
  }
}
