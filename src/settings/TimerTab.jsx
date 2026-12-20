import React from 'react';
import { useTranslation } from 'react-i18next';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import SoundSettingsPanel from '../components/SoundSettingsPanel';

/**
 * The "Timer settings" tab (S-02 PageSpec card C7, moved as it is): alert
 * bells and voice announcements, both device-local preferences that take
 * effect immediately — which is why this tab has no save button (FX-15b).
 */
export default function TimerTab() {
    const { t } = useTranslation();

    return (
        <Stack spacing={3}>
            <Card>
                <CardHeader
                    avatar={<VolumeUpIcon color="primary" />}
                    title={t('settings.soundTitle')}
                    subheader={t('settings.soundDesc')}
                />
                <CardContent>
                    <SoundSettingsPanel />
                </CardContent>
            </Card>
        </Stack>
    );
}
