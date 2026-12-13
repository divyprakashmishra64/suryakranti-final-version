const { env } = process;
const staging = env.SURYAKRANTI_STAGING_CONFIRM === "disposable-accounts";
const exerciseFriends = process.argv.includes("--exercise-friends");

if (!staging) {
  console.error("Set SURYAKRANTI_STAGING_CONFIRM=disposable-accounts after confirming the local app points to staging.");
  process.exit(2);
}

let origin;
try {
  const url = new URL(env.SURYAKRANTI_STAGING_ORIGIN ?? "http://127.0.0.1:3215");
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error();
  origin = url.origin;
} catch {
  console.error("The staging check only accepts a loopback HTTP app origin, such as http://127.0.0.1:3215.");
  process.exit(2);
}

const SID = "suryakranti-session";

class CheckFailure extends Error {}
function check(condition, label) {
  if (!condition) throw new CheckFailure(label);
}

function rider(letter) {
  const contact = env[`SURYAKRANTI_STAGING_RIDER_${letter}`]?.trim().toLowerCase();
  const password = env[`SURYAKRANTI_STAGING_PASSWORD_${letter}`];
  const points = env[`SURYAKRANTI_STAGING_POINTS_${letter}`] ?? "0";
  check(password && /^(?:\+91\d{10}|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(contact ?? "")
    && /^\d+$/.test(points) && Number.isSafeInteger(Number(points)), `Provide a disposable identifier, password and valid weekly points for rider ${letter}.`);
  return {
    label: `Rider ${letter}`, contact, password, points: Number(points),
    identifier: contact.startsWith("+91") ? { method: "phone", phone: contact } : { method: "email", email: contact },
  };
}

function request(path, { cookie, body, method = "GET" } = {}) {
  return fetch(`${origin}${path}`, {
    method, redirect: "error", signal: AbortSignal.timeout(12_000),
    headers: { Origin: origin, ...(cookie && { Cookie: cookie }), ...(body && { "Content-Type": "application/json" }) },
    ...(body && { body: JSON.stringify(body) }),
  });
}

async function responseAt(response, status, label) {
  check(response.status === status, `${label} returned ${response.status} (expected ${status}).`);
  return status === 200 ? response.json() : undefined;
}

async function verifySignIn(actor) {
  const response = await request("/api/session", {
    method: "POST", body: { role: "rider", identifier: actor.identifier, password: actor.password },
  });
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${SID}=`));
  if (cookie) actor.cookie = cookie.split(";", 1)[0];
  const session = await responseAt(response, 200, `${actor.label} password sign-in`);
  check(cookie && /;\s*HttpOnly(?:;|$)/i.test(cookie) && /;\s*SameSite=lax(?:;|$)/i.test(cookie)
    && /;\s*Secure(?:;|$)/i.test(cookie), `${actor.label} session cookie attributes are incomplete. Use a production build.`);
  check(session.source === "hosted" && session.role === "rider" && !session.needsProfile
    && typeof session.id === "string" && !session.access_token && !session.refresh_token,
  `${actor.label} must have a completed hosted commuter profile and no provider credentials in the response.`);
  actor.id = session.id;
  const restored = await responseAt(await request("/api/session", actor), 200, `${actor.label} session reload`);
  check(restored.mode === "hosted" && restored.session?.id === actor.id, `${actor.label} session did not persist.`);
}

async function board(actor, update, status = 200) {
  return responseAt(await request("/api/leaderboard", {
    cookie: actor.cookie, ...(update && { method: "PATCH", body: update }),
  }), status, `${actor.label} leaderboard ${update?.operation ?? "read"}`);
}

function verifyBoard(state, actor, friend) {
  const members = state.members ?? [];
  check(!!state.inviteCode && members.length === (friend ? 2 : 1)
    && members.some((row) => row.id === actor.id && row.relationship === "self" && row.credits === actor.points),
  `${actor.label} leaderboard snapshot is missing, includes an unexpected account or has incorrect weekly points.`);
  if (!friend) return;
  const row = members.find(({ id, relationship }) => id === friend.id && relationship === "friend");
  check(row?.credits === friend.points && row.name === friend.label && typeof row.cheered === "boolean"
    && Object.keys(row).every((key) => ["id", "relationship", "name", "credits", "cheered"].includes(key)),
  `${actor.label} friend summary is incomplete, includes private fields or has incorrect weekly points.`);
}

const actors = [];
let failed = false;
try {
  const first = rider("A");
  const second = rider("B");
  check(first.contact !== second.contact && first.identifier.method !== second.identifier.method,
    "Use separate disposable riders with one +91 phone and one email to cover both password sign-in methods.");
  actors.push(first, second);

  await responseAt(await request("/api/leaderboard"), 401, "Signed-out leaderboard");
  for (const actor of actors) await verifySignIn(actor);
  check(first.id !== second.id, "The two identifiers belong to the same account. Use separate riders.");

  if (exerciseFriends) {
    const before = await Promise.all(actors.map((actor) => board(actor)));
    check(before.every((state) => state.inviteCode === null && Array.isArray(state.members) && state.members.length === 0),
      "Both disposable riders must be opted out before the friends check can change their profiles.");
    const joined = [];
    for (const actor of actors) {
      actor.cleanupBoard = true;
      const state = await board(actor, { operation: "join", nickname: actor.label });
      verifyBoard(state, actor);
      joined.push(state.inviteCode);
    }

    const [inviteA, inviteB] = joined;
    verifyBoard(await board(second, { operation: "connect", target: inviteA }), second, first);
    verifyBoard(await board(first), first, second);
    const cheered = await board(first, { operation: "cheer", target: second.id, enabled: true });
    check(cheered.members.some((row) => row.id === second.id && row.cheered === true), "Cheer did not persist.");
    const unlinked = await board(second, { operation: "disconnect", target: first.id });
    verifyBoard(unlinked, second);
    const alsoUnlinked = await board(first);
    verifyBoard(alsoUnlinked, first);
    check(unlinked.inviteCode !== inviteB && alsoUnlinked.inviteCode !== inviteA, "Removing the friend did not rotate both invite codes.");
    await board(second, { operation: "connect", target: inviteA }, 422);
  } else {
    for (const actor of actors) await board(actor);
  }
} catch (error) {
  failed = true;
  console.error(error instanceof CheckFailure ? error.message : "Staging check could not reach or interpret a local app response.");
} finally {
  for (const actor of actors) {
    if (!actor.cookie) continue;
    try {
      if (actor.cleanupBoard) {
        const clean = await board(actor, { operation: "leave" });
        check(clean.inviteCode === null && clean.members.length === 0, `${actor.label} is still opted in.`);
      }
    } catch {
      failed = true;
      console.error(`${actor.label} leaderboard cleanup failed. Sign into that staging rider and leave the board.`);
    }
    try {
      const logout = await request("/api/session", { method: "DELETE", cookie: actor.cookie });
      await responseAt(logout, 204, `${actor.label} sign-out`);
      check(logout.headers.getSetCookie().some((value) => value.startsWith(`${SID}=;`) && /Max-Age=0/i.test(value)),
        `${actor.label} sign-out did not clear the session cookie.`);
      await responseAt(await request("/api/session", actor), 401, `${actor.label} session after sign-out`);
    } catch {
      failed = true;
      console.error(`${actor.label} sign-out could not be confirmed. Revoke the disposable rider session from staging if necessary.`);
    }
  }
}

if (failed) process.exitCode = 1;
else console.log(exerciseFriends
  ? "Staging phone and email sign-in, two-account leaderboard lifecycle, and session cleanup passed."
  : "Staging phone and email sign-in, authenticated leaderboard reads, and session cleanup passed.");
