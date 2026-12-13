const [origin, appId, fingerprint] = process.argv.slice(2);
const relation = "delegate_permission/common.handle_all_urls";

async function verify() {
  if (!origin || !appId || !fingerprint) {
    throw new Error("Usage: node android/verify-assetlinks.mjs <https-origin> <application-id> <SHA-256-fingerprint>");
  }
  const site = new URL(origin);
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || site.search || site.hash || site.username || site.password) {
    throw new Error("Use the HTTPS origin without credentials, a nonstandard port, a path, a query or a fragment.");
  }

  const certificate = fingerprint.toUpperCase();
  if (!/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(certificate)) {
    throw new Error("Use the colon-separated SHA-256 fingerprint of the certificate that signed the installed app.");
  }

  const statementUrl = new URL("/.well-known/assetlinks.json", site);
  const response = await fetch(statementUrl, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
  if (response.status !== 200) {
    throw new Error(`Expected HTTP 200 from ${statementUrl}, received ${response.status}.`);
  }
  if (!/^application\/json\s*(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error(`Expected application/json from ${statementUrl}.`);
  }

  const statements = await response.json();
  const matches = Array.isArray(statements) && statements.some((statement) => {
    const target = statement?.target;
    return Array.isArray(statement?.relation) && statement.relation.includes(relation) &&
      target?.namespace === "android_app" && target.package_name === appId &&
      Array.isArray(target.sha256_cert_fingerprints) && target.sha256_cert_fingerprints.includes(certificate);
  });
  if (!matches) throw new Error(`No App Links statement matches ${appId} and the supplied certificate.`);
  console.log(`App Links statement verified for ${appId} at ${site.origin}.`);
}

try {
  await verify();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
