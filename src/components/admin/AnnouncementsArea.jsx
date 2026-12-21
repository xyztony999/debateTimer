import React, { Suspense, lazy } from 'react';
import Box from '@mui/material/Box';
import AreaHead from './AreaHead';

// The announcement card loads itself only when an administrator opens this
// area (R21 pattern): it manages its own loading, empty and error states and
// moves over unchanged (admin-page v2.0 §4.7). Its header names the card
// with the same word as the area title (D117 同一东西同名).
const AnnouncementCard = lazy(() => import('./AnnouncementCard'));

/** The "Announcements" area: the notice management card, as it was. */
export default function AnnouncementsArea() {
    return (
        <Box>
            <AreaHead titleKey="admin.nav.announcements" />
            <Suspense fallback={null}>
                <AnnouncementCard />
            </Suspense>
        </Box>
    );
}
