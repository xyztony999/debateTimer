import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import {
    getRegistrationSetting,
    updateRegistrationSetting,
} from '../../services/adminService';
import { formatDateTime } from '../../utils/dateTime';
import AreaHead from './AreaHead';

/**
 * The "Site settings" area (admin-page v2.0 §5.2, moved as it was): the
 * open-registration switch with its provenance line. Site-level settings
 * beyond it will land here later; it loads only D-02 S1.
 */
export default function SettingsArea() {
    const { t, i18n } = useTranslation();

    const [registration, setRegistration] = useState(null);
    const [regBusy, setRegBusy] = useState(false);
    const [error, setError] = useState('');

    const refresh = useCallback(async () => {
        const result = await getRegistrationSetting();
        if (!result.success) {
            setError(result.message);
            return;
        }
        setError('');
        setRegistration(result.data);
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // Controlled switch: the checked value only moves after the PUT succeeds,
    // so a failed request springs the toggle back to the stored state.
    const handleRegistrationToggle = async (nextOpen) => {
        setRegBusy(true);
        const result = await updateRegistrationSetting(nextOpen);
        setRegBusy(false);
        if (!result.success) {
            setError(result.message);
            return;
        }
        setRegistration(result.data);
    };

    // Who last moved the registration switch, or that nobody has (the server
    // default is in force). Says nothing when an admin-set value has no time.
    const registrationNote = registration?.source === 'admin' && registration.updatedAt
        ? t('admin.regLastChanged', {
            name: registration.updatedBy || '—',
            time: formatDateTime(registration.updatedAt, i18n.language),
        })
        : registration?.source === 'env'
            ? t('admin.regNeverSet', {
                state: registration.registrationOpen ? t('admin.stateOpen') : t('admin.stateClosed'),
            })
            : '';

    return (
        <Box>
            <AreaHead titleKey="admin.nav.settings" descKey="admin.registrationDesc" />
            {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
            <Card>
                <CardContent>
                    <FormControlLabel
                        control={(
                            <Switch
                                checked={Boolean(registration?.registrationOpen)}
                                disabled={regBusy || !registration}
                                onChange={(e) => handleRegistrationToggle(e.target.checked)}
                            />
                        )}
                        label={registration?.registrationOpen
                            ? t('admin.registrationOn')
                            : t('admin.registrationOff')}
                    />
                    {registrationNote
                        ? (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                {registrationNote}
                            </Typography>
                        )
                        : null}
                </CardContent>
            </Card>
        </Box>
    );
}
