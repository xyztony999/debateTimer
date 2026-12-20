import React, { Suspense, lazy } from 'react';
import Box from '@mui/material/Box';

// The audit log loads itself only when an administrator opens this area
// (R20 pattern): read-only, self-managed states, unchanged (admin-page
// v2.0 §4.6).
const AuditLogCard = lazy(() => import('./AuditLogCard'));

/** The "Audit log" area: the read-only audit card, as it was. */
export default function AuditArea() {
    return (
        <Box>
            <Suspense fallback={null}>
                <AuditLogCard />
            </Suspense>
        </Box>
    );
}
