import React, { Suspense } from 'react';

// "Account and security" (S-01-account PageSpec §5.1~5.4, moved as it is):
// two-step verification, my sign-in history, the email card. Downloaded when
// the tab is opened, not with the timer or the sign-in page.
const AccountSecuritySection = React.lazy(() => import('../components/account/AccountSecuritySection'));

/**
 * The "Account & security" tab: every card in it acts immediately (bind,
 * resend, turn off…), so there is no save button here either (FX-15b).
 */
export default function AccountTab() {
    return (
        <Suspense fallback={null}>
            <AccountSecuritySection />
        </Suspense>
    );
}
