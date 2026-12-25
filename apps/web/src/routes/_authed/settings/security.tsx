import { createFileRoute } from '@tanstack/react-router';
import { ConnectedApps } from '../../../features/security/connected-apps.tsx';
import { Passkeys } from '../../../features/security/passkeys.tsx';
import { TwoFactor } from '../../../features/security/two-factor.tsx';
import { Trans } from '@lingui/react/macro';

export const Route = createFileRoute('/_authed/settings/security')({
  component: Security,
});

function Security() {
  return (
    <div className="grid gap-8">
      <h1 className="text-xl font-semibold">
        <Trans>Security</Trans>
      </h1>
      <TwoFactor />
      <Passkeys />
      <ConnectedApps />
    </div>
  );
}
