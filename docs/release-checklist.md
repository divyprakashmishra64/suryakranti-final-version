# Suryakranti release checklist

## Web and backend

1. Back up the release branch and connect it to an HTTPS deployment in the hosting account. Keep staging, showcase, and production credentials in separate environments. Store provider credentials in the host's secret settings.
2. Run the [staging account checks](auth-staging.md) with two disposable commuters. Confirm delivery to an email inbox and an Indian mobile number. Then exercise onboarding, password sign-in, email recovery and the friends leaderboard. Enable public signup and OTP only after those checks pass.
3. Apply the [hosted deployment checklist](hosted-deployment.md) to the approved production project. Confirm callback origins, shared rate limits, error notifications and an isolated backup restore. Run `node scripts/check-deployment.mjs https://your-domain.example hosted` against your actual deployment. This read-only check covers app and auth reachability, access restrictions, PWA assets, and published privacy and support paths. It does not send codes, authenticate accounts or submit records.
4. Verify the operator's Metro, city bus, charging and airport data before publishing live status. Rehearse wheelchair and escort dispatch with station staff, and test n8n against an approved ticket verifier. Payment settlement, GoSmart recharge, rewards fulfilment and certified credits require provider or auditor acceptance.
5. Test camera, GPS, voice, offline sync, and update recovery on a low-end Android device. Repeat with TalkBack, large text and a slow connection. Confirm Sarvam cloud behavior in the deployed environment if enabled.

## Privacy and support

1. Supply the operator name, monitored privacy and support mailboxes, and a published retention policy for the services enabled at launch. Check `/privacy`, `/account-deletion` and `/help` on the public domain. Help opens a draft in the rider's email app when a support contact is configured.
2. Assign an authorized privacy operator to review the deletion queue. Verify the request, revoke sessions, apply the approved retention policy to linked carbon receipts, and confirm deletion with affected processors before closing the case. Keep only the record required for accountability.
3. Rehearse the process with a disposable staging account that has receipts, friendships and assistance records. Confirm its former sessions are inactive, other riders' records are unaffected, and case handling follows the approved retention policy.

## Android and Play Console

Follow the [Android release guide](android-release.md) to verify the website association and build a signed Android App Bundle. The release owner reviews the [listing draft](play-listing.md), provides reviewer access, submits Data safety and account-deletion details, and runs any required closed testing. Use the approved brand assets and identify Suryakranti as an independent app when republishing Metro information.
