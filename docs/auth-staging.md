# Staging acceptance for authentication and the friends leaderboard

Run this check on a disposable database before inviting real riders. The normal test suite uses synthetic providers. A pass there covers the app’s request handling and database policies. Staging acceptance also covers delivery, the deployed policy configuration, and the exact provider data the app receives.

## Prepare the staging app

1. In the approved staging Supabase project, apply the migrations in the [hosted guide](hosted-deployment.md#supabase). In a separate shell, point the app at that project's HTTPS Supabase URL and publishable key, set `SURYAKRANTI_MODE=hosted`, and start the production build on `127.0.0.1:3215` with `npm run start -- --hostname 127.0.0.1 --port 3215`. Confirm both the app and the Supabase dashboard point to staging. Keep the public showcase separate.
2. Use two tester-controlled identities. Rider A signs in with a `+91` test mobile number and Rider B uses a test email inbox. Keep the credentials in the operator's password manager. If the project permits automatic registration, turn on the signup and channel flags after provider setup. For an invitation-only run, provision the test riders separately and keep public signup off.
3. Enable the approved SMS sender and test an India delivery. For email, use custom SMTP and render `{{ .Token }}` in the Magic Link and Confirm Signup templates. Add the same token to the Reset Password template before enabling `SURYAKRANTI_EMAIL_RECOVERY`. Check the sender and recipient logs for delivery without copying credentials or codes into logs. [Supabase phone login](https://supabase.com/docs/guides/auth/phone-login) · [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Verify code delivery and onboarding in two browser profiles

1. Open `/auth` as a new commuter and choose one-time code for the intended channel. Request one code manually and confirm it arrives at the expected inbox or handset. Verify that a wrong code is rejected and the newest delivered code opens `/onboarding`. If testing resend, wait for the app countdown and the provider's cooldown, then confirm the newest code arrives and the previous code is rejected. Use different attempts when testing expiry and replay.
2. Enter a display name, set a home station, and set a disposable password. Complete onboarding, refresh, sign out, and sign in again with the new password. Confirm the profile survives. Repeat with the other channel in a separate browser profile. An account that was already provisioned should only see onboarding if profile details are missing.
3. In the email profile, use **Forgot password** and manually request a reset code. Check the email, use the newest code to set a new password, and verify the old password and reused code fail. Reset completion should leave you signed out. Use the new password for the remaining checks.
4. Verify the hosted app rejects the demo entry and a commuter cannot sign into the executor workspace. Use a separate approved staff fixture to test the executor path when needed. A phone-only account can sign in with an OTP. Phone-based password recovery and Apple sign-in are separate provider work.

## Verify password sign-in and the actual staging leaderboard

The CLI calls the local app's own session and leaderboard APIs. It sends no SMS or email and prints no credentials, invite codes, IDs, session cookies, or provider responses. Both passwords must already work. The ordinary invocation reads the leaderboards and signs out. With `--exercise-friends`, it verifies the two disposable riders start opted out, then joins them, connects them using an invite, checks both views and the standings, cheers, disconnects, checks old invite rejection, and leaves both boards before signing out. If cleanup fails, the CLI identifies the disposable rider whose board or session needs cleanup. Confirm that staging contains no production profiles before running either version.

In PowerShell, set the values in a disposable terminal and close it after the check. Keep credentials out of the launch command line.

```powershell
$env:SURYAKRANTI_STAGING_CONFIRM = 'disposable-accounts'
$env:SURYAKRANTI_STAGING_ORIGIN = 'http://127.0.0.1:3215'
$env:SURYAKRANTI_STAGING_RIDER_A = Read-Host 'Disposable +91 phone number'
$env:SURYAKRANTI_STAGING_PASSWORD_A = Read-Host 'Rider A password' -MaskInput
$env:SURYAKRANTI_STAGING_RIDER_B = Read-Host 'Disposable email address'
$env:SURYAKRANTI_STAGING_PASSWORD_B = Read-Host 'Rider B password' -MaskInput
node tests/auth-staging-check.mjs --exercise-friends
```

Fresh accounts are expected to have zero weekly points. For a verified staging round, submit controlled synthetic ticket evidence through the authorized staging verifier, then set `SURYAKRANTI_STAGING_POINTS_A` or `SURYAKRANTI_STAGING_POINTS_B` to the independently expected total for the current Monday-to-Sunday India-time week before running the script. Include one held receipt and confirm it does not contribute. A zero-point friendship pass verifies opt-in, privacy boundaries, invites and cheers. Actual credit issuance is a separate acceptance step.

Record the date, tested channels, deployed revision, weekly credit scenario, and pass/fail outcome. Keep personal identifiers, codes and raw provider logs out of the record. If the code does not arrive, check the staging project, provider enablement, sender registration, templates, and provider delivery logs before changing the app flags. The app's send acknowledgement is not a delivery receipt. [Supabase Auth error reference](https://supabase.com/docs/guides/auth/debugging/error-codes)
